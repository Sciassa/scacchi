/**
 * Asking the opening explorer of Lichess: the same position three times
 * (my games, the players of my level, the masters), one request at a time
 * through the queue, each column filling by itself. Answers are kept in the
 * archive for a while: they change little, and a request saved is a request
 * Lichess does not have to answer.
 */
import { LichessError, pauseLeft, request, requestLines, type Priority } from '../lichess/http.svelte';
import { who } from '../lichess/who.svelte';
import { archive, onGamesStored } from '../review/archive.svelte';
import { recall, remember, table } from '../store/db';
import { detachment, groupsAround, mostPlayed, readAnswer, SOURCES, type Answer, type Detachment, type OpeningName, type Source } from './explorer';
import type { Color } from './lines';

const DAY = 86_400_000;
/** How long an answer is believed. Mine also ends when new games of mine are stored. */
const KEEP: Readonly<Record<Source, number>> = { masters: 30 * DAY, level: 30 * DAY, mine: DAY / 2 };
const SPEEDS = 'rapid,classical';

interface Kept {
  readonly key: string;
  readonly at: number;
  readonly raw: unknown;
}
const cache = () => table<'cache', Kept>('cache');
const memory: Record<string, { at: number; answer: Answer }> = {};

/**
 * Since when my own counts may be out of date: the moment my most recent game
 * began. A count asked after it already has that game, and one asked before
 * does not. When the game reached this browser says nothing: the first
 * download goes on for a while, gives way to what I look at, and brings
 * games Lichess had counted long before.
 */
let mineSince = 0;
const STALE = 'openings:mine-since';
void recall<number>(STALE).then((at) => (mineSince = Math.max(mineSince, Math.min(at ?? 0, Date.now()))));
onGamesStored(() => {
  let newest = 0;
  for (const game of archive.list) newest = Math.max(newest, game.at);
  newest = Math.min(newest, Date.now());
  if (newest <= mineSince) return;
  mineSince = newest;
  void remember(STALE, mineSince);
});

/** My rating for the explorer: Rapid, or Classical. Null when Lichess has neither. */
export function myRating(): number | null {
  const ratings = who().ratings;
  return ratings.rapid?.rating ?? ratings.classical?.rating ?? null;
}

/** The rating groups of the middle column. Without a rating of mine: every group. */
export const myGroups = (): number[] => {
  const rating = myRating();
  return rating === null ? [] : groupsAround(rating);
};

const keyOf = (source: Source, color: Color, path: readonly string[]): string => {
  const play = path.join(',');
  if (source === 'masters') return `ex:masters:${play}`;
  if (source === 'level') return `ex:level:${myGroups().join('-')}:${play}`;
  return `ex:mine:${who().id}:${color}:${play}`;
};

const fresh = (source: Source, at: number): boolean => Date.now() - at < KEEP[source] && (source !== 'mine' || at > mineSince);

/**
 * What the masters played from a position, if this visit has already asked or read it: nobody is
 * asked for it. For what is only worth saying when it is there already.
 */
export function mastersHeld(path: readonly string[]): Answer | null {
  const held = memory[keyOf('masters', 'white', path)];
  return held && fresh('masters', held.at) ? held.answer : null;
}

/** What is already known of a position, without asking anybody. */
async function known(source: Source, key: string): Promise<Answer | null> {
  const held = memory[key];
  if (held && fresh(source, held.at)) return held.answer;
  const kept = await cache()
    .then((store) => store.get(key))
    .catch(() => undefined);
  if (!kept || !fresh(source, kept.at)) return null;
  const answer = readAnswer(kept.raw);
  if (answer) memory[key] = { at: kept.at, answer };
  return answer;
}

function keep(key: string, raw: unknown, answer: Answer): void {
  const at = Date.now();
  memory[key] = { at, answer };
  void cache().then((store) => store.put({ key, at, raw }).catch(() => {}));
}

interface AskOptions {
  readonly signal?: AbortSignal;
  readonly priority?: Priority;
  /** My games are counted while they are indexed: each count so far. */
  readonly onPartial?: (answer: Answer) => void;
}

/**
 * One column of one position. Throws a `LichessError` when it cannot be
 * asked; an answer that is not an answer counts as "Lichess does not say".
 */
export async function ask(source: Source, color: Color, path: readonly string[], options: AskOptions = {}): Promise<Answer | null> {
  const key = keyOf(source, color, path);
  const held = await known(source, key);
  if (held) return held;
  // During the minute Lichess asked for, say so at once instead of waiting in silence.
  if (pauseLeft() > 0) throw new LichessError('rate', 429);
  const common = { host: 'explorer' as const, purpose: 'openings' as const, priority: options.priority ?? 'rest', ...(options.signal ? { signal: options.signal } : {}) };
  const play = path.join(',');
  if (source === 'masters') {
    const raw = await request('/masters', { ...common, query: { play, moves: 12, topGames: 0 } });
    const answer = readAnswer(raw);
    if (answer) keep(key, raw, answer);
    return answer;
  }
  if (source === 'level') {
    const groups = myGroups();
    const raw = await request('/lichess', { ...common, query: { variant: 'standard', play, speeds: SPEEDS, ...(groups.length > 0 ? { ratings: groups.join(',') } : {}), moves: 12, topGames: 0, recentGames: 0 } });
    const answer = readAnswer(raw);
    if (answer) keep(key, raw, answer);
    return answer;
  }
  let last: { raw: unknown; answer: Answer } | null = null;
  await requestLines(
    '/player',
    (raw) => {
      const answer = readAnswer(raw);
      if (!answer) return;
      last = { raw, answer };
      options.onPartial?.(answer);
    },
    { ...common, accept: 'ndjson', query: { player: who().id, color, variant: 'standard', play, speeds: SPEEDS, modes: 'casual,rated', recentGames: 8 } },
  );
  const done = last as { raw: unknown; answer: Answer } | null;
  if (done) keep(key, done.raw, done.answer);
  return done?.answer ?? null;
}

/* ---------- the three columns of the position on screen ---------- */

export type ColumnState =
  | 'loading'
  /** My games are still being counted: what is shown may grow. */
  | 'partial'
  | 'ready'
  /** Lichess answered, and has no game here. */
  | 'empty'
  | 'rate'
  | 'offline'
  /** A live game began: nothing is asked. */
  | 'closed'
  | 'failed';

export interface Column {
  state: ColumnState;
  answer: Answer | null;
}

const blank = (): Column => ({ state: 'loading', answer: null });

export const ways: {
  /** Which position the columns are about: colour and moves. */
  key: string;
  mine: Column;
  level: Column;
  masters: Column;
  /** The name Lichess gives to the opening, from the nearest position that has one. */
  opening: OpeningName | null;
} = $state({ key: '', mine: blank(), level: blank(), masters: blank(), opening: null });

const names: Record<string, OpeningName> = {};
let looking: AbortController | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
/** How many times in a row the network did not answer for this position: the next try waits longer. */
let misses = 0;
const OFFLINE_WAITS = [5000, 15_000, 60_000];
let current: { color: Color; path: readonly string[] } | null = null;

const stateOf = (error: unknown): ColumnState => {
  if (!(error instanceof LichessError)) return 'failed';
  return error.kind === 'rate' ? 'rate' : error.kind === 'network' ? 'offline' : error.kind === 'forbidden' ? 'closed' : 'failed';
};

/** The name of the nearest position along the way that Lichess has named. */
function nameAlong(path: readonly string[]): OpeningName | null {
  for (let n = path.length; n >= 0; n--) {
    const name = names[path.slice(0, n).join(',')];
    if (name) return name;
  }
  return null;
}

function learnName(path: readonly string[], answer: Answer | null): void {
  if (answer?.opening) names[path.join(',')] = answer.opening;
}

/** Names of the positions before this one that the archive already knows: nobody is asked. */
async function recallNames(color: Color, path: readonly string[], signal: AbortSignal): Promise<void> {
  for (let n = path.length; n >= 1 && !nameAlong(path.slice(0, n)); n--) {
    const before = path.slice(0, n);
    for (const source of ['masters', 'level'] as const) learnName(before, await known(source, keyOf(source, color, before)));
    if (signal.aborted) return;
  }
}

/** Shows a position: the three columns are asked again, and whatever was asked for the one before is withdrawn. */
export function look(color: Color, path: readonly string[], retrying = false): void {
  const key = `${color} ${path.join(',')}`;
  if (key === ways.key && looking) return;
  if (!retrying) misses = 0;
  looking?.abort();
  if (retry) clearTimeout(retry);
  retry = null;
  const mine = new AbortController();
  looking = mine;
  current = { color, path };
  ways.key = key;
  ways.mine = blank();
  ways.level = blank();
  ways.masters = blank();
  ways.opening = nameAlong(path);
  const here = (): boolean => looking === mine && !mine.signal.aborted;

  void recallNames(color, path, mine.signal).then(() => {
    if (here()) ways.opening = nameAlong(path);
  });
  const fill = (source: Source): Promise<void> =>
    ask(source, color, path, {
      signal: mine.signal,
      onPartial: (answer) => {
        if (here()) ways[source] = { state: 'partial', answer };
      },
    }).then(
      (answer) => {
        if (!here()) return;
        ways[source] = { state: answer && (answer.moves.length > 0 || answer.white + answer.draws + answer.black > 0) ? 'ready' : 'empty', answer };
        learnName(path, answer);
        ways.opening = nameAlong(path);
      },
      (error: unknown) => {
        if (!here() || (error instanceof LichessError && error.kind === 'cancelled')) return;
        const state = stateOf(error);
        ways[source] = { state, answer: ways[source].answer };
        // Lichess asked for a minute: what is still in the queue waits too, and says so.
        if (state === 'rate') for (const other of SOURCES) if (ways[other].state === 'loading') ways[other] = { state: 'rate', answer: null };
        // After the minute Lichess asked for, the columns fill by themselves.
        if (state === 'rate' && !retry) retry = setTimeout(again, Math.max(pauseLeft(), 1000) + 1000);
        // The network did not answer: tried again by itself, less and less often. With no network at all, its return is awaited.
        if (state === 'offline' && !retry && (typeof navigator === 'undefined' || navigator.onLine)) retry = setTimeout(again, OFFLINE_WAITS[Math.min(misses++, OFFLINE_WAITS.length - 1)]);
      },
    );
  // The quick ones first: counting my games may take a while, and holds the queue while it lasts.
  void fill('level');
  void fill('masters');
  void fill('mine');
}

/** Asks again what did not arrive: after a pause, when the network is back, when a game ends. */
export function again(): void {
  if (!current) return;
  const { color, path } = current;
  looking?.abort();
  looking = null;
  look(color, path, true);
  // The search that the same pause or the same missing network stopped starts again with the columns, at their pace.
  if (search.state === 'idle') void findDetachment(color);
}

/** Leaves the explorer: nothing stays in the queue. */
export function leave(): void {
  looking?.abort();
  looking = null;
  current = null;
  if (retry) clearTimeout(retry);
  retry = null;
  ways.key = '';
  stopSearch();
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    if (current && SOURCES_DOWN()) again();
  });
}
const SOURCES_DOWN = (): boolean => [ways.mine, ways.level, ways.masters].some((column) => column.state === 'offline');

/* ---------- the games behind a move of mine ---------- */

/** The games of mine that reached a position, the most recent ones as the explorer lists them. */
export async function gamesAt(color: Color, path: readonly string[], signal?: AbortSignal): Promise<Answer | null> {
  return ask('mine', color, path, signal ? { signal } : {});
}

/* ---------- where I leave the masters ---------- */

/** How far along my own most played way the search goes, in half moves. */
export const SEARCH_PLIES = 24;

export interface Found {
  readonly path: readonly string[];
  readonly detachment: Detachment;
}

export const search: {
  /** For which colour and account the search was made. */
  key: string;
  state: 'idle' | 'looking' | 'found' | 'none';
  found: Found | null;
} = $state({ key: '', state: 'idle', found: null });

let searching: AbortController | null = null;

function stopSearch(): void {
  // Whether a search is going on is asked to `searching`, not to `search.state`: this is also called
  // while a screen is taken away, and there Svelte answers with the state of a moment before. Reading
  // it, a search just begun was cut and left «looking» for ever.
  const going = searching !== null;
  searching?.abort();
  searching = null;
  if (going) {
    search.state = 'idle';
    search.key = '';
  }
}

/**
 * Walks the way I play most, from the first move, and stops at the first
 * move of mine that I play often and the masters almost never. Asked in the
 * background, one position at a time; what was already asked is not asked again.
 */
export async function findDetachment(color: Color): Promise<void> {
  const key = `${who().id} ${color} ${mineSince}`;
  if (search.key === key && search.state !== 'idle') return;
  stopSearch();
  const mine = new AbortController();
  searching = mine;
  search.key = key;
  search.state = 'looking';
  search.found = null;
  const options = { signal: mine.signal, priority: 'background' as const };
  const path: string[] = [];
  try {
    for (let ply = 0; ply < SEARCH_PLIES; ply++) {
      const played = await ask('mine', color, path, options);
      if (mine.signal.aborted) return;
      const myTurn = (ply % 2 === 0) === (color === 'white');
      if (myTurn) {
        const masters = await ask('masters', color, path, options);
        if (mine.signal.aborted) return;
        const found = detachment(played, masters);
        if (found) {
          search.found = { path: [...path], detachment: found };
          search.state = 'found';
          return;
        }
      }
      const next = mostPlayed(played);
      if (!next) break;
      path.push(next.uci);
    }
    search.state = 'none';
  } catch {
    // Not now (a pause, no network, a game): the button simply is not there. It is tried again when the
    // columns are (`again`) or at the next visit, never at once: that would be a burst of requests.
    if (!mine.signal.aborted) {
      search.state = 'idle';
      search.key = '';
    }
  } finally {
    if (searching === mine) searching = null;
  }
}
