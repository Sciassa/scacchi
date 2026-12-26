/**
 * Every request to Lichess, except the long streams, goes through this queue:
 * one at a time, the most urgent first. Lichess asks for exactly that, and
 * answers 429 to who does otherwise; after a 429 nothing leaves for a minute.
 *
 * Errors never carry the token: only a status and the reason Lichess gave.
 */
import { LICHESS } from './config';

/** A move goes before any other action of the game, and those before everything else. */
export type Priority = 'move' | 'game' | 'rest';
const RANK: Readonly<Record<Priority, number>> = { move: 0, game: 1, rest: 2 };

/** Lichess asks to wait a full minute after a 429. */
export const RATE_LIMIT_PAUSE = 60_000;
const TIMEOUT = 10_000;

export type FailureKind =
  /** The request never got an answer. */
  | 'network'
  /** 429: too many requests. */
  | 'rate'
  /** 401: the token is no longer good. */
  | 'auth'
  /** Lichess said no; `reason` is its own explanation. */
  | 'refused';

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

export interface RequestOptions {
  readonly method?: 'GET' | 'POST' | 'DELETE';
  /** Sent as a form, the way Lichess reads parameters. */
  readonly form?: Readonly<Record<string, string | number | boolean>>;
  readonly priority?: Priority;
  /** Milliseconds before giving up. */
  readonly timeout?: number;
}

interface Job extends Required<Pick<RequestOptions, 'method' | 'timeout'>> {
  readonly path: string;
  readonly form: RequestOptions['form'];
  readonly rank: number;
  /** Work of the caller's own that must hold the queue while it runs. */
  readonly work?: () => Promise<unknown>;
  readonly resolve: (value: unknown) => void;
  readonly reject: (error: unknown) => void;
}

interface Session {
  /** The token of the person logged in, or null. */
  token: () => string | null;
  /** Lichess no longer accepts the token. */
  unauthorized: () => void;
}

/** When the pause after a 429 ends, as `Date.now()`: 0 when there is none. Shown to the user. */
export const traffic = $state({ pausedUntil: 0 });

let session: Session = { token: () => null, unauthorized: () => {} };
const queue: Job[] = [];
let active: { job: Job; abort: AbortController; preempted: boolean } | null = null;
let resumeAt = 0;
let wake: ReturnType<typeof setTimeout> | undefined;

export function connectSession(next: Session): void {
  session = next;
}

/** Headers for a stream, which does not go through the queue. */
export function authorization(): Record<string, string> {
  const token = session.token();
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
}

export function request<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const priority = options.priority ?? 'rest';
    queue.push({
      path,
      method: options.method ?? 'GET',
      form: options.form,
      timeout: options.timeout ?? TIMEOUT,
      rank: RANK[priority],
      resolve: resolve as (value: unknown) => void,
      reject,
    });
    // A move never waits for something less important: a read still in
    // flight is dropped and asked again afterwards.
    if (priority === 'move' && active && active.job.rank === RANK.rest && active.job.method === 'GET') {
      active.preempted = true;
      active.abort.abort();
    }
    pump();
  });
}

/**
 * Runs something of the caller's own in the queue: the start of a long
 * answer (a seek, a challenge kept alive) is a request like the others, and
 * must not overlap one.
 */
export function slot<T>(work: () => Promise<T>, priority: Priority = 'rest'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    queue.push({
      path: '',
      method: 'POST',
      form: undefined,
      timeout: TIMEOUT,
      rank: RANK[priority],
      work,
      resolve: resolve as (value: unknown) => void,
      reject,
    });
    pump();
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
  const entry = (active = { job, abort, preempted: false });
  const timer = setTimeout(() => abort.abort(), job.timeout);
  if (job.work) {
    clearTimeout(timer);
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
  try {
    const form = job.form && new URLSearchParams(Object.entries(job.form).map(([k, v]) => [k, String(v)]));
    const response = await fetch(LICHESS + job.path, {
      method: job.method,
      headers: { Accept: 'application/json', ...authorization() },
      ...(form ? { body: form } : {}),
      signal: abort.signal,
    });
    if (response.status === 429) {
      startPause();
      job.reject(new LichessError('rate', 429));
    } else if (response.status === 401) {
      job.reject(new LichessError('auth', 401));
      session.unauthorized();
    } else if (response.ok) {
      job.resolve(response.status === 204 ? undefined : await readBody(response));
    } else {
      job.reject(new LichessError('refused', response.status, reasonOf(await readBody(response))));
    }
  } catch {
    if (entry.preempted) queue.unshift(job);
    else job.reject(new LichessError('network', 0));
  } finally {
    clearTimeout(timer);
    active = null;
    pump();
  }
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
  clearTimeout(wake);
}
