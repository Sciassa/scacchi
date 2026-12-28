/**
 * The games of the player, downloaded from Lichess and kept in this
 * browser. The first fifty come at once and show as they arrive; the rest,
 * up to three hundred, come in the background and give way to anything a
 * game needs; from then on only the new ones are asked for.
 *
 * Where the download arrived is saved after every group of games: a reload,
 * a lost connection or a game that begins in the middle only postpone the
 * rest, and a game is never stored twice (its id is its key).
 */
import { LichessError, pauseLeft, request, requestBody, type Priority } from '../lichess/http.svelte';
import { who } from '../lichess/who.svelte';
import { onDatabaseChange, recall, remember, table } from '../store/db';
import { work } from '../work/client';
import { readGame, summaryOf, type GameSummary, type StoredGame } from './game';

export const FIRST = 50;
export const LIMIT = 300;
const SLOW = 'rapid,classical';
const FAST = 'ultraBullet,bullet,blitz';
/** Everything Rivedi reads of a game. */
export const FIELDS = { clocks: true, evals: true, accuracy: true, opening: true, division: true } as const;

const LIST = 'games:list';
const PREFS = 'scacchi:rivedi';

type Kind = 'slow' | 'fast';
interface Progress {
  /** `createdAt` of the newest and of the oldest game downloaded. */
  newest: number;
  oldest: number;
  count: number;
  /** Nothing older is left to ask for: the limit was reached, or the games ended. */
  complete: boolean;
  /**
   * Games newer than the ones I have that a download, cut in the middle, has not read yet:
   * those created from `since` to `until`. The next run reads them before anything else.
   */
  behind?: { since: number; until: number };
}

function storedFast(): boolean {
  try {
    return (JSON.parse(localStorage.getItem(PREFS) ?? '{}') as { fast?: unknown }).fast === true;
  } catch {
    return false;
  }
}

export const archive: {
  /** The list was read from this browser: an empty one is really empty. */
  ready: boolean;
  /** Newest first. */
  list: GameSummary[];
  /** A download is going on now. */
  importing: boolean;
  /** Why the last download stopped, if it did not finish. */
  problem: '' | 'offline' | 'rate' | 'refused';
  /** Also the games faster than Rapid. Off at the start. */
  fast: boolean;
} = $state({ ready: false, list: [], importing: false, problem: '', fast: storedFast() });

/** Changes whenever the archive becomes somebody else's: what is still running belongs to the old one. */
let epoch = 0;
let running: Promise<void> | null = null;
let current: object | null = null;

const games = () => table<'games', StoredGame>('games');

/** Told whenever games reach the disk, or another owner's archive is opened: the exercises are made from them. */
const onStored: (() => void)[] = [];
export function onGamesStored(listener: () => void): () => void {
  onStored.push(listener);
  return () => void onStored.splice(onStored.indexOf(listener) >>> 0, 1);
}
const tellStored = (): void => {
  for (const listener of [...onStored]) listener();
};

/**
 * The engine in this browser may have analysed a game Lichess has not: whoever
 * runs it says here how to put that analysis back on a game that arrives
 * from Lichess without one.
 */
let enrich: (batch: readonly StoredGame[]) => Promise<readonly StoredGame[]> = (batch) => Promise.resolve(batch);
export function setEnricher(with_: typeof enrich): void {
  enrich = with_;
}

function merge(batch: readonly StoredGame[]): number {
  const byId: Record<string, GameSummary> = {};
  for (const summary of archive.list) byId[summary.id] = summary;
  let fresh = 0;
  for (const game of batch) {
    const had = byId[game.id];
    if (!had) fresh++;
    const summary = summaryOf(game);
    // Analysed here and not by Lichess: the list goes on saying so while the analysis is put back.
    byId[game.id] = !summary.analysed && had?.by ? { ...summary, analysed: true, accuracy: had.accuracy, by: had.by } : summary;
  }
  archive.list = Object.values(byId).sort((a, b) => b.at - a.at);
  return fresh;
}

/** Shows the games at once and stores them; resolves when they are on disk. Returns how many were new. */
function keep(batch: readonly StoredGame[]): { fresh: number; stored: Promise<void> } {
  const fresh = merge(batch);
  const list = $state.snapshot(archive.list);
  const stored = Promise.all([games(), enrich(batch)])
    .then(([store, whole]) => store.putAll(whole))
    .then(() => remember(LIST, list))
    .then(tellStored);
  // The list already shows these games: who reads them from the archive waits for them to be there.
  const mine = (storing = Promise.all([storing, stored.catch(() => {})]).then(() => {
    if (storing === mine) storing = Promise.resolve();
  }));
  return { fresh, stored };
}

/** What is being written right now, all of it. */
let storing: Promise<void> = Promise.resolve();

/** The reading of what this browser already has: the last one asked for. Null until the first. */
let reading: Promise<void> | null = null;

/** Reads what this browser already has. Called at start and whenever the owner changes. */
export function openArchive(): Promise<void> {
  const mine = ++epoch;
  // A download for the previous owner goes on by itself and stores nothing more.
  running = null;
  current = null;
  archive.importing = false;
  archive.ready = false;
  archive.list = [];
  archive.problem = '';
  reading = (async () => {
    let list = await recall<GameSummary[]>(LIST);
    if (!Array.isArray(list)) list = (await (await games()).all()).map(summaryOf);
    if (mine !== epoch) return;
    archive.list = [...list].sort((a, b) => b.at - a.at);
    archive.ready = true;
    tellStored();
  })();
  return reading;
}

/**
 * Where a download arrived, written in the order it happened: a later state
 * never loses to an earlier one that took longer to reach the disk.
 */
let saving: Promise<unknown> = Promise.resolve();
function save(kind: Kind, state: Progress, mine: number, after: Promise<unknown> = Promise.resolve()): Promise<unknown> {
  const reached = { ...state };
  saving = Promise.all([saving, after]).then(
    () => (mine === epoch ? remember(`games:import:${kind}`, reached) : undefined),
    () => undefined,
  );
  return saving;
}

/** What one request brought before it ended or was cut: how many games, and the oldest of them. */
interface Tally {
  games: number;
  low: number;
  /** Called after each group of games, before the state is saved. */
  each?: () => void;
}

async function download(kind: Kind, query: Record<string, string | number>, priority: Priority, state: Progress, mine: number, tally: Tally = { games: 0, low: Infinity }): Promise<number> {
  const me = who().id;
  const { lines } = await requestBody(
    `/api/games/user/${me}`,
    (body, beat) =>
      work(
        'games',
        { body, me },
        {
          transfer: [body],
          report: (batch) => {
            beat();
            if (mine !== epoch) return;
            for (const game of batch) {
              state.newest = Math.max(state.newest, game.at);
              state.oldest = state.oldest === 0 ? game.at : Math.min(state.oldest, game.at);
              tally.low = Math.min(tally.low, game.at);
            }
            tally.games += batch.length;
            tally.each?.();
            const { fresh, stored } = keep(batch);
            state.count += fresh;
            // Saved as it goes, once the games themselves are: an interruption starts again from here.
            save(kind, state, mine, stored);
          },
        },
      ),
    { query: { perfType: kind === 'slow' ? SLOW : FAST, ...FIELDS, ...query }, accept: 'ndjson', purpose: 'review', priority },
  );
  return lines;
}

/**
 * After something else needed the queue, the download waits a moment before
 * asking again: Lichess must have seen the request that was cut go away, or
 * it would count two at once.
 */
const RESUME_AFTER = 2500;
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A download that gives way and goes on. The games download by themselves,
 * so what I am looking at (and a game being played) passes before them: the
 * request is cut, what had arrived is saved, and after a moment the rest is
 * asked. Lichess sends the most recent first, so the rest is always what is
 * older than the oldest game that arrived: `ask` gets that moment (Infinity
 * before anything came) and how many games arrived so far.
 * Returns how many lines Lichess sent in all.
 */
async function patiently(kind: Kind, ask: (below: number, got: number) => Record<string, string | number> | null, state: Progress, mine: number, each?: (below: number) => void): Promise<number> {
  let got = 0;
  let below = Infinity;
  for (;;) {
    const query = ask(below, got);
    if (!query) return got;
    const tally: Tally = { games: 0, low: below, each: () => each?.(tally.low) };
    try {
      return got + (await download(kind, query, 'background', state, mine, tally));
    } catch (error) {
      if (!(error instanceof LichessError && error.kind === 'interrupted') || mine !== epoch) throw error;
      // Nothing arrived yet at all: nothing to write down, the first download is still to be done.
      if (state.newest > 0) await save(kind, state, mine);
      await pause(RESUME_AFTER);
      if (mine !== epoch) throw error;
      // Read after the wait: whatever was still on its way from the worker has arrived by now.
      got += tally.games;
      below = tally.low;
    }
  }
}

/**
 * The games played since `since`, down to `until` when a run before this one
 * was cut there. While it lasts the state says what is still unread
 * (`behind`), so that a page closed in the middle leaves no hole: the next
 * run finishes it first.
 */
async function catchUp(kind: Kind, since: number, until: number, state: Progress, mine: number): Promise<void> {
  state.behind = { since, until };
  await patiently(
    kind,
    (below) => ({ since, ...(Math.min(below - 1, until) < Infinity ? { until: Math.min(below - 1, until) } : {}) }),
    state,
    mine,
    (below) => (state.behind = { since, until: Math.min(below - 1, until) }),
  );
  delete state.behind;
}

async function pull(kind: Kind, mine: number): Promise<void> {
  await saving;
  const saved = await recall<Progress>(`games:import:${kind}`);
  const state: Progress = saved ?? { newest: 0, oldest: 0, count: 0, complete: false };
  if (!saved) {
    // The first ones, the most recent. Cut by something more urgent, it goes on below the oldest that arrived.
    const lines = await patiently(kind, (below, got) => (got >= FIRST ? null : below === Infinity ? { max: FIRST } : { until: below - 1, max: FIRST - got }), state, mine);
    if (lines < FIRST) state.complete = true;
  } else {
    // What a run that was cut left unread, then only what was played since the last time.
    const newest = state.newest;
    if (state.behind) await catchUp(kind, state.behind.since, state.behind.until, state, mine);
    if (mine !== epoch) return;
    await catchUp(kind, newest + 1, Infinity, state, mine);
  }
  if (mine !== epoch) return;
  await save(kind, state, mine);

  while (!state.complete && state.count < LIMIT && mine === epoch) {
    const max = LIMIT - state.count;
    try {
      // `state.oldest` moves down as the games arrive: after a cut, the rest is below it.
      const lines = await patiently(kind, (_below, got) => (got >= max ? null : { until: state.oldest - 1, max: max - got }), state, mine);
      if (lines < max || lines === 0) state.complete = true;
    } finally {
      await save(kind, state, mine);
    }
  }
  if (state.count >= LIMIT) state.complete = true;
  await save(kind, state, mine);
}

/*
 * An import that stopped goes on by itself, from where it was: after the
 * minute Lichess asks for with a 429, and after a connection that fell,
 * a little later each time (never a burst). A refusal is not tried again.
 */
const RETRY_AFTER = [5_000, 15_000, 60_000];
const RATE_PAUSE = 61_000;
let retry: ReturnType<typeof setTimeout> | undefined;
let failures = 0;

function tryLater(problem: 'offline' | 'rate' | 'refused' | 'interrupted'): void {
  clearTimeout(retry);
  if (problem === 'refused') return;
  if (problem === 'interrupted') {
    // Something of a game needed the queue. What arrived is kept; the rest is asked again in a moment.
    retry = setTimeout(() => void syncGames(), RETRY_AFTER[0]);
    return;
  }
  // Without network there is nothing to try: the `online` event starts it again.
  if (problem === 'offline' && typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const wait = problem === 'rate' ? RATE_PAUSE : RETRY_AFTER[Math.min(failures, RETRY_AFTER.length - 1)]!;
  failures++;
  retry = setTimeout(() => {
    if (archive.problem === problem) void syncGames();
  }, wait);
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('online', () => {
    if (archive.problem === 'offline') void syncGames();
  });
}

/**
 * Brings the archive up to date. Safe to call often: while one run is going
 * a second call joins it.
 */
export function syncGames(): Promise<void> {
  if (running) return running;
  // Lichess asked for a pause: a request now would only wait in the queue without a word.
  // The reason stays on the screen, and the import starts again when the minute is over.
  const pause = pauseLeft();
  if (pause > 0) {
    archive.problem = 'rate';
    clearTimeout(retry);
    retry = setTimeout(() => {
      if (archive.problem === 'rate') void syncGames();
    }, pause + 1000);
    return Promise.resolve();
  }
  // Never read yet: that comes first. Asked here, before this run exists, because opening the
  // archive lets go of whatever is running.
  if (!reading) void openArchive();
  clearTimeout(retry);
  archive.importing = true;
  archive.problem = '';
  // The run that owns `running`: an archive that changes hands starts another.
  const token = {};
  current = token;
  const mine = epoch;
  const run = (async () => {
    let again: '' | 'offline' | 'rate' | 'refused' | 'interrupted' = '';
    try {
      // What this browser already has is read first: a download counts from there. A call that
      // arrives meanwhile joins this run; two would ask Lichess for the same games twice.
      if (!archive.ready) await reading;
      if (mine !== epoch) return;
      await pull('slow', mine);
      if (archive.fast && mine === epoch) await pull('fast', mine);
      failures = 0;
    } catch (error) {
      const kind = error instanceof LichessError ? error.kind : 'network';
      // During a game nothing is asked: that is not a problem to show.
      if (kind === 'forbidden' || kind === 'cancelled' || kind === 'auth') return;
      // The queue was needed for a game: nothing went wrong, and nothing is shown.
      if (kind === 'interrupted') {
        if (mine === epoch) again = 'interrupted';
        return;
      }
      if (mine === epoch) {
        archive.problem = kind === 'rate' ? 'rate' : kind === 'refused' ? 'refused' : 'offline';
        again = archive.problem;
      }
    } finally {
      if (current === token) {
        archive.importing = false;
        running = null;
        current = null;
        if (again !== '') tryLater(again);
      }
    }
  })();
  running = run;
  return run;
}

/** Includes or leaves out the games faster than Rapid. They are downloaded the first time they are wanted. */
export function setFast(on: boolean): void {
  archive.fast = on;
  try {
    localStorage.setItem(PREFS, JSON.stringify({ fast: on }));
  } catch {
    // The choice lasts for this visit.
  }
  if (on) void syncGames().then(() => (archive.fast ? syncGames() : undefined));
}

/** The games the list shows: without the fast ones unless they were asked for. */
export const isFast = (summary: Pick<GameSummary, 'speed'>): boolean => FAST.toLowerCase().split(',').includes(summary.speed.toLowerCase());
export const shown = (): GameSummary[] => (archive.fast ? archive.list : archive.list.filter((summary) => !isFast(summary)));

/**
 * Asks Lichess for one game again: its analysis may have arrived, or it has just been played.
 *
 * Only a path under `/api/`: a request with a token is preceded by an `OPTIONS`, and Lichess
 * answers that with 404 anywhere else (lila, `HttpRequestHandler` and `HTTPRequest.isApiOrApp`),
 * so `/game/export/{id}` cannot be read from a browser. One id, one line of ndjson; none if
 * Lichess does not have the game.
 */
export async function fetchGame(id: string): Promise<StoredGame | null> {
  const raw = await request('/api/games/export/_ids', { method: 'POST', text: id, query: FIELDS, accept: 'ndjson', purpose: 'review', reads: true });
  const game = readGame(raw, who().id);
  if (game) await keep([game]).stored;
  return game;
}

/** A game from this browser, or from Lichess if it is not here yet. Null if Lichess does not have it. */
export async function gameById(id: string): Promise<StoredGame | null> {
  const stored = await (await games()).get(id);
  if (stored) return stored;
  try {
    return await fetchGame(id);
  } catch (error) {
    // Lichess does not have it. Any other refusal (a fault of its own, a permission) is not «the game is not there».
    if (error instanceof LichessError && error.kind === 'refused' && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

/** A game as this browser has it, without asking anybody. */
export const storedGame = async (id: string): Promise<StoredGame | null> => {
  await storing;
  return (await (await games()).get(id)) ?? null;
};

/**
 * A game that does not come from the download: the one just played, or one
 * the engine has finished analysing. `ifNew` leaves alone a game that is
 * already here, which can only know more.
 */
export async function storeGame(game: StoredGame, ifNew = false): Promise<void> {
  if (ifNew && (await storedGame(game.id))) return;
  await keep([game]).stored;
}

/** Every stored game, whole: for what looks at all of them (exercises, time, openings). */
export const allGames = async (): Promise<StoredGame[]> => {
  await storing;
  return (await games()).all();
};

onDatabaseChange(() => void openArchive());
