/**
 * Every request to Lichess, except the long streams, goes through this queue:
 * one at a time, the most urgent first. Lichess asks for exactly that, and
 * answers 429 to who does otherwise; after a 429 nothing leaves for a minute.
 *
 * Errors never carry the token: only a status and the reason Lichess gave.
 */
import { EXPLORER, LICHESS, TABLEBASE } from './config';
import { readNdjson } from './ndjson';

/**
 * A move goes before any other action of the game, those before everything
 * the person is looking at, and what is fetched in the background comes last.
 * A long read of the background (the games being downloaded) also gives way
 * to what the person is looking at: it is cut with `interrupted`, and
 * whoever asked for it goes on afterwards from where it stopped.
 */
export type Priority = 'move' | 'game' | 'rest' | 'background';
const RANK: Readonly<Record<Priority, number>> = { move: 0, game: 1, rest: 2, background: 3 };

/** Lichess asks to wait a full minute after a 429. */
export const RATE_LIMIT_PAUSE = 60_000;
const TIMEOUT = 10_000;
/** A long answer that says nothing for this long is dead. */
const IDLE_LIMIT = 25_000;
/** A request whose answer stays open holds the queue only until it has left. */
const LONG_START = 1500;
/**
 * Lichess answered a read with a 5xx: it is asked again by itself, after
 * these waits, and whoever shows the wait says so (`hiccups`). After the
 * last one the error goes to who asked.
 */
export const SERVER_WAITS: readonly number[] = [2000, 5000, 15_000];

/** The three hosts of Lichess this app talks to. The token goes to the first two only. */
export type Host = 'lichess' | 'explorer' | 'tablebase';
const ORIGIN: Readonly<Record<Host, string>> = { lichess: LICHESS, explorer: EXPLORER, tablebase: TABLEBASE };
const TAKES_TOKEN: Readonly<Record<Host, boolean>> = { lichess: true, explorer: true, tablebase: false };

export type FailureKind =
  /** The request never got an answer. */
  | 'network'
  /** 429: too many requests. */
  | 'rate'
  /** 401: the token is no longer good. */
  | 'auth'
  /** Lichess said no; `reason` is its own explanation. */
  | 'refused'
  /** The caller withdrew the request. */
  | 'cancelled'
  /** Fair play: it would help during a game. It never left. */
  | 'forbidden'
  /** A long read gave way to something more urgent: ask again from where it stopped. */
  | 'interrupted';

export class LichessError extends Error {
  constructor(
    readonly kind: FailureKind,
    readonly status: number,
    readonly reason = '',
  ) {
    super(`Lichess: ${kind}${status ? ` ${status}` : ''}`);
    this.name = 'LichessError';
  }
}

type Fields = Readonly<Record<string, string | number | boolean | undefined>>;

/**
 * What a request is for. Everything that is not playing says so, and the
 * fair-play gate decides, before it waits and again before it leaves.
 */
export type Purpose = 'play' | 'review' | 'openings' | 'tablebase' | 'eval' | 'puzzles' | 'watch' | 'profile';

let gate: (purpose: Purpose) => boolean = () => true;
/** Who decides what may be asked during a game: `play/assistance`. */
export function setGate(next: (purpose: Purpose) => boolean): void {
  gate = next;
}
/** True if a request for this purpose may leave now. */
export const mayAsk = (purpose: Purpose): boolean => purpose === 'play' || gate(purpose);

export interface RequestOptions {
  readonly method?: 'GET' | 'POST' | 'DELETE';
  readonly host?: Host;
  /** Added to the address. Undefined values are left out. */
  readonly query?: Fields;
  /** Sent as a form, the way Lichess reads parameters. */
  readonly form?: Fields;
  /** Sent as JSON, for the few endpoints that want it. */
  readonly json?: unknown;
  /** Sent as plain text, for the one endpoint that wants it (a list of game ids). */
  readonly text?: string;
  /** What to ask for: JSON by default; PGN and ndjson come back as text. */
  readonly accept?: 'json' | 'ndjson' | 'pgn';
  readonly priority?: Priority;
  /** Milliseconds before giving up. */
  readonly timeout?: number;
  /** Withdraws the request, waiting or in flight. */
  readonly signal?: AbortSignal;
  /** Anything but playing must say what it is for. */
  readonly purpose?: Purpose;
  /**
   * Sent without the token: for what Lichess gives to anyone (the rounds of a
   * public broadcast). With a token it would ask that token for a permission.
   */
  readonly anonymous?: boolean;
  /**
   * A POST that only reads (a game asked by its id): after a 5xx it is asked
   * again like a GET. Never for something that changes anything on Lichess.
   */
  readonly reads?: boolean;
}

interface Job {
  readonly url: string;
  readonly init: RequestInit;
  readonly host: Host;
  readonly anonymous: boolean;
  readonly timeout: number;
  readonly rank: number;
  readonly purpose: Purpose;
  readonly signal: AbortSignal | undefined;
  /** Each line of an ndjson answer, as it arrives. The job lasts until the answer ends. */
  /** Reads the answer itself, while it arrives; `beat` says that something came. */
  readonly onBody?: (body: ReadableStream<Uint8Array>, beat: () => void) => Promise<unknown>;
  /** Work of the caller's own that must hold the queue while it runs. */
  readonly work?: () => Promise<unknown>;
  readonly resolve: (value: unknown) => void;
  readonly reject: (error: unknown) => void;
  /** Asked again by itself after a 5xx. */
  readonly again?: boolean;
  /** How many times Lichess has answered it with a 5xx. */
  tries?: number;
}

interface Session {
  /** The token of the person logged in, or null. */
  token: () => string | null;
  /** Lichess no longer accepts the token. */
  unauthorized: () => void;
}

/** When the pause after a 429 ends, as `Date.now()`: 0 when there is none. Shown to the user. */
export const traffic = $state({ pausedUntil: 0 });

export type Transport = (url: string, init: RequestInit) => Promise<Response>;
const network: Transport = (url, init) => fetch(url, init);
let transport: Transport = network;

/**
 * Who answers the requests: the network, or (for the demo) recorded answers
 * with the same shape. Everything above this line is the same code for both.
 */
export function useTransport(next: Transport | null): void {
  transport = next ?? network;
}
export const send: Transport = (url, init) => transport(url, init);

let session: Session = { token: () => null, unauthorized: () => {} };
const queue: Job[] = [];
let active: { job: Job; abort: AbortController; preempted: boolean; since: number } | null = null;
/** Requests Lichess answered with a 5xx, waiting to be asked again. */
const sleeping: { job: Job; timer: ReturnType<typeof setTimeout> }[] = [];
/** Takes a request out of those that sleep; false when it was not among them. */
function wakeUp(job: Job): boolean {
  const at = sleeping.findIndex((entry) => entry.job === job);
  if (at === -1) return false;
  clearTimeout(sleeping[at]!.timer);
  sleeping.splice(at, 1);
  return true;
}

/**
 * What Lichess answered with an error and is about to be asked again, by
 * purpose: the status, and when (`Date.now()`). A screen that waits reads it
 * to say what is going on.
 */
export const hiccups: Partial<Record<Purpose, { status: number; again: number; attempt: number }>> = $state({});
const hiccupOf: Partial<Record<Purpose, Job>> = {};
function forgetHiccup(job: Job): void {
  if (hiccupOf[job.purpose] !== job) return;
  delete hiccupOf[job.purpose];
  delete hiccups[job.purpose];
}

/** What the queue is doing right now, for whoever waits behind it: null when nothing is in flight. */
export function inFlight(): { purpose: Purpose; long: boolean; background: boolean; for: number } | null {
  if (!active) return null;
  return { purpose: active.job.purpose, long: active.job.onBody !== undefined, background: active.job.rank === RANK.background, for: performance.now() - active.since };
}
let resumeAt = 0;
let wake: ReturnType<typeof setTimeout> | undefined;

export function connectSession(next: Session): void {
  session = next;
}

/** Headers for a request to a host: the token never goes where it is not needed. */
export function authorization(host: Host = 'lichess'): Record<string, string> {
  const token = TAKES_TOKEN[host] ? session.token() : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function reportUnauthorized(): void {
  session.unauthorized();
}

/** Milliseconds still to wait after a 429. */
export const pauseLeft = (): number => Math.max(0, resumeAt - performance.now());

export function startPause(ms = RATE_LIMIT_PAUSE): void {
  resumeAt = Math.max(resumeAt, performance.now() + ms);
  traffic.pausedUntil = Date.now() + pauseLeft();
  // What was waiting for its turn is told at once, so that whoever asked can say why and ask
  // again later, instead of waiting a minute without a word. A move or an action of a game
  // stays in the queue and leaves when the minute is over.
  for (let i = queue.length - 1; i >= 0; i--) {
    const job = queue[i]!;
    if (job.rank <= RANK.game) continue;
    queue.splice(i, 1);
    job.reject(new LichessError('rate', 429));
  }
}

const encode = (fields: Fields): URLSearchParams =>
  new URLSearchParams(
    Object.entries(fields)
      .filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
      .map(([k, v]) => [k, String(v)]),
  );

const ACCEPT = { json: 'application/json', ndjson: 'application/x-ndjson', pgn: 'application/x-chess-pgn' } as const;

/** The address of a request, for the queue and for the streams beside it. */
export function addressOf(path: string, host: Host = 'lichess', query?: Fields): string {
  const search = query ? encode(query).toString() : '';
  return ORIGIN[host] + path + (search ? (path.includes('?') ? '&' : '?') + search : '');
}

function jobOf(path: string, options: RequestOptions, rest: Pick<Job, 'resolve' | 'reject' | 'onBody'>): Job {
  const host = options.host ?? 'lichess';
  const body = options.json !== undefined ? JSON.stringify(options.json) : options.text !== undefined ? options.text : options.form ? encode(options.form) : undefined;
  return {
    url: addressOf(path, host, options.query),
    host,
    anonymous: options.anonymous === true,
    init: {
      method: options.method ?? 'GET',
      headers: {
        Accept: ACCEPT[options.accept ?? (rest.onBody ? 'ndjson' : 'json')],
        ...(options.json !== undefined ? { 'Content-Type': 'application/json' } : options.text !== undefined ? { 'Content-Type': 'text/plain' } : {}),
      },
      ...(body !== undefined ? { body } : {}),
    },
    timeout: options.timeout ?? TIMEOUT,
    rank: RANK[options.priority ?? 'rest'],
    purpose: options.purpose ?? 'play',
    signal: options.signal,
    // Only a read, and only of a section: a move, an action of a game, the account at login have their own way.
    again: ((options.method ?? 'GET') === 'GET' || options.reads === true) && (options.purpose ?? 'play') !== 'play',
    ...rest,
  };
}

/** The reason a request may not wait in the queue now, or null. */
function refusal(job: Job): LichessError | null {
  if (!mayAsk(job.purpose)) return new LichessError('forbidden', 0);
  if (job.signal?.aborted) return new LichessError('cancelled', 0);
  // During the minute after a 429 a request that is not of a game is told at once, like those
  // that were waiting when it came: whoever asked says why, instead of a minute of silence.
  if (job.rank > RANK.game && pauseLeft() > 0) return new LichessError('rate', 429);
  return null;
}

function enqueue(job: Job): void {
  const no = refusal(job);
  if (no) return job.reject(no);
  job.signal?.addEventListener(
    'abort',
    () => {
      const at = queue.indexOf(job);
      if (at !== -1) {
        queue.splice(at, 1);
        job.reject(new LichessError('cancelled', 0));
      } else if (active?.job === job) active.abort.abort();
      else if (wakeUp(job)) {
        forgetHiccup(job);
        job.reject(new LichessError('cancelled', 0));
      }
    },
    { once: true },
  );
  place(job);
}

/** Puts a request in the queue, and makes room for it if what is in flight must give way. */
function place(job: Job): void {
  queue.push(job);
  if (active && !active.job.work && active.job.init.method === 'GET') {
    // What happens in a game never waits for a read: one still in flight
    // gives way, and is asked again afterwards.
    // The start of a seek or a challenge (`work`) only cuts a long read, which could hold the
    // queue for many seconds: a short answer is about to arrive anyway.
    const forGame = job.rank <= RANK.game && active.job.rank >= RANK.rest && (!job.work || active.job.onBody !== undefined);
    // What the person is looking at never waits for a long read of the background: the games
    // being downloaded give way, and go on afterwards from where they were.
    const forSight = job.rank === RANK.rest && active.job.rank === RANK.background && active.job.onBody !== undefined;
    if (forGame || forSight) {
      active.preempted = true;
      active.abort.abort();
    }
  }
  pump();
}

/**
 * Lichess answered with a 5xx: the request leaves the queue, which goes on
 * with the others, and comes back by itself after the wait.
 */
function snooze(job: Job, status: number): void {
  const wait = SERVER_WAITS[job.tries ?? 0]!;
  job.tries = (job.tries ?? 0) + 1;
  // Said only for what somebody is waiting for: a download of the background tries again without a word.
  if (job.rank < RANK.background) {
    hiccupOf[job.purpose] = job;
    hiccups[job.purpose] = { status, again: Date.now() + wait, attempt: job.tries };
  }
  const timer = setTimeout(() => {
    wakeUp(job);
    forgetHiccup(job);
    const no = refusal(job);
    if (no) job.reject(no);
    else place(job);
  }, wait);
  sleeping.push({ job, timer });
}

export function request<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  return new Promise<T>((resolve, reject) => enqueue(jobOf(path, options, { resolve: resolve as (value: unknown) => void, reject })));
}

/**
 * A long ndjson answer (a list of games, statistics still being computed),
 * read line by line while it arrives. It holds the queue until it ends; if a
 * game needs the queue it is cut with `interrupted`, and whoever asked
 * decides where to start again.
 */
export function requestLines(path: string, onLine: (value: unknown) => void, options: RequestOptions = {}): Promise<void> {
  return requestBody(path, (body, beat) => readNdjson(body, onLine, beat), options);
}

/**
 * The same, for whoever reads the answer in its own way: a worker that
 * parses it off the main thread, a stream of PGN. `consume` gets the body as
 * it arrives and must call `beat` whenever something came, or the request is
 * dropped after a long silence.
 */
export function requestBody<T>(path: string, consume: (body: ReadableStream<Uint8Array>, beat: () => void) => Promise<T>, options: RequestOptions = {}): Promise<T> {
  return new Promise<T>((resolve, reject) => enqueue(jobOf(path, options, { resolve: resolve as (value: unknown) => void, reject, onBody: consume })));
}

/**
 * Runs something of the caller's own in the queue: the start of a long
 * answer (a seek, a challenge kept alive) is a request like the others, and
 * must not overlap one.
 */
export function slot<T>(work: () => Promise<T>, priority: Priority = 'rest'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    enqueue({
      url: '',
      host: 'lichess',
      anonymous: false,
      init: { method: 'POST' },
      timeout: TIMEOUT,
      rank: RANK[priority],
      purpose: 'play',
      signal: undefined,
      work,
      resolve: resolve as (value: unknown) => void,
      reject,
    });
  });
}

function pump(): void {
  if (active || queue.length === 0) return;
  const wait = pauseLeft();
  if (wait > 0) {
    clearTimeout(wake);
    wake = setTimeout(pump, wait + 5);
    return;
  }
  let next = 0;
  for (let i = 1; i < queue.length; i++) if (queue[i]!.rank < queue[next]!.rank) next = i;
  void run(queue.splice(next, 1)[0]!);
}

async function run(job: Job): Promise<void> {
  const abort = new AbortController();
  const entry = (active = { job, abort, preempted: false, since: performance.now() });
  if (job.work) {
    try {
      job.resolve(await job.work());
    } catch (error) {
      job.reject(error);
    } finally {
      active = null;
      pump();
    }
    return;
  }
  let timer = setTimeout(() => abort.abort(), job.timeout);
  try {
    // A game may have started while this waited for its turn.
    if (!mayAsk(job.purpose)) throw new LichessError('forbidden', 0);
    const response = await send(job.url, { ...job.init, headers: { ...(job.init.headers as Record<string, string>), ...(job.anonymous ? {} : authorization(job.host)) }, signal: abort.signal });
    if (response.status === 429) {
      startPause();
      job.reject(new LichessError('rate', 429));
    } else if (response.status === 401 && !job.anonymous) {
      job.reject(new LichessError('auth', 401));
      // Only Lichess itself decides that the token is dead.
      if (job.host === 'lichess') session.unauthorized();
    } else if (response.status >= 500 && job.again && job.rank >= RANK.rest && (job.tries ?? 0) < SERVER_WAITS.length) {
      // An error of Lichess itself, on a read: it is asked again in a moment, and meanwhile the queue goes on.
      void response.body?.cancel().catch(() => {});
      snooze(job, response.status);
    } else if (!response.ok) {
      job.reject(new LichessError('refused', response.status, reasonOf(await readBody(response))));
    } else if (job.onBody && response.body) {
      // From here on the limit is on silence, not on the whole answer.
      const beat = (): void => {
        clearTimeout(timer);
        timer = setTimeout(() => abort.abort(), IDLE_LIMIT);
      };
      beat();
      job.resolve(await job.onBody(response.body, beat));
    } else {
      job.resolve(response.status === 204 ? undefined : await readBody(response));
    }
  } catch {
    if (!mayAsk(job.purpose)) job.reject(new LichessError('forbidden', 0));
    else if (job.signal?.aborted) job.reject(new LichessError('cancelled', 0));
    else if (entry.preempted && job.onBody) job.reject(new LichessError('interrupted', 0));
    else if (entry.preempted) queue.unshift(job);
    else job.reject(new LichessError('network', 0));
  } finally {
    clearTimeout(timer);
    active = null;
    pump();
  }
}

/**
 * A game has started: whatever could help and has not left yet never
 * leaves, and what is in flight is dropped.
 */
export function dropForbidden(): void {
  for (let i = queue.length - 1; i >= 0; i--) {
    const job = queue[i]!;
    if (mayAsk(job.purpose)) continue;
    queue.splice(i, 1);
    job.reject(new LichessError('forbidden', 0));
  }
  if (active && !mayAsk(active.job.purpose)) active.abort.abort();
  for (const { job } of [...sleeping]) {
    if (mayAsk(job.purpose)) continue;
    wakeUp(job);
    forgetHiccup(job);
    job.reject(new LichessError('forbidden', 0));
  }
}

/* ---------- a request whose answer stays open ---------- */

/**
 * A POST whose answer stays open: a seek, or a challenge kept alive. It is
 * never repeated by itself. Closing it is how the request is withdrawn, and
 * that can be done at any moment, also before Lichess has said a word.
 */
export interface LongPost {
  /** Lichess accepted the request and the answer is flowing; rejects with `LongPostRefused`. */
  readonly started: Promise<void>;
  /** How it ended: Lichess closed it, we cancelled, or it broke. */
  readonly done: Promise<'ended' | 'cancelled' | 'broken'>;
  cancel(): void;
}

export class LongPostRefused extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(`Lichess refused: ${status}`);
  }
}

export function longPost(path: string, form: Fields, onValue: (value: unknown) => void = () => {}): LongPost {
  const abort = new AbortController();
  let cancelled = false;
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));

  const answer = (async (): Promise<Response> => {
    if (pauseLeft() > 0) throw new LongPostRefused(429, '');
    let response: Response | undefined;
    // Lichess may take seconds to say its first word (ten, for a seek). The
    // request takes its turn in the queue, and holds it only until it has
    // left: after that it lives beside the queue, as a stream does.
    await slot(async () => {
      if (cancelled) return;
      const sent = send(addressOf(path), {
        method: 'POST',
        headers: { Accept: ACCEPT.ndjson, ...authorization() },
        body: encode(form),
        signal: abort.signal,
      }).then(
        (r) => void (response = r),
        () => {},
      );
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([sent, released, new Promise((resolve) => (timer = setTimeout(resolve, LONG_START)))]);
      clearTimeout(timer);
      void sent.then(release);
      // Looking for a game is part of playing: a download in progress gives way to it, as to a move.
    }, 'game');
    await released;
    if (cancelled || !response) throw new LongPostRefused(0, '');
    if (response.status === 429) startPause();
    if (response.status === 401) reportUnauthorized();
    if (!response.ok || !response.body) throw new LongPostRefused(response.status, reasonOf(await readBody(response)));
    return response;
  })();

  const started = answer.then(() => {});
  const done = answer.then(
    (response) =>
      readNdjson(response.body!, onValue).then(
        (): 'ended' | 'cancelled' => (cancelled ? 'cancelled' : 'ended'),
        (): 'broken' | 'cancelled' => (cancelled ? 'cancelled' : 'broken'),
      ),
    (): 'broken' | 'cancelled' => (cancelled ? 'cancelled' : 'broken'),
  );
  // Whoever cancels does not wait for these.
  started.catch(() => {});
  return {
    started,
    done,
    cancel: () => {
      cancelled = true;
      abort.abort();
      release();
    },
  };
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** The `error` of a refusal, which Lichess sends as text or as an object of texts. */
export function reasonOf(body: unknown): string {
  if (typeof body === 'string') return body.slice(0, 300);
  if (!body || typeof body !== 'object') return '';
  const error = (body as { error?: unknown }).error;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') return Object.values(error).flat().join(' ').slice(0, 300);
  return '';
}

/** Only for tests: forgets everything. */
export function resetQueue(): void {
  queue.length = 0;
  active = null;
  resumeAt = 0;
  traffic.pausedUntil = 0;
  gate = () => true;
  clearTimeout(wake);
  for (const { timer } of sleeping) clearTimeout(timer);
  sleeping.length = 0;
  for (const purpose of Object.keys(hiccups) as Purpose[]) {
    delete hiccups[purpose];
    delete hiccupOf[purpose];
  }
}
