/**
 * The puzzles of Lichess: which theme to ask for, a small stock ready
 * before it is needed, and the results that still have to be told.
 *
 * A result is written in the archive (`outbox`) before anything is sent,
 * and leaves it only when Lichess has answered: if the network falls it
 * waits there and goes later, once. They count on the puzzle rating only if
 * the switch is on.
 */
import { can } from '../lichess/auth.svelte';
import { LichessError, pauseLeft, RATE_LIMIT_PAUSE, request } from '../lichess/http.svelte';
import { inDemo } from '../lichess/who.svelte';
import { onDatabaseChange, recall, remember, table } from '../store/db';
import { readBatch, readPuzzle, type Puzzle } from './puzzles';
import { todayIs } from './schedule';
import { AMONG, angleFor, attempts, DAYS, weakThemes, type ThemeResult } from './weak';

export const BATCH = 15;
const STOCK = 'puzzles:stock';
const CHOICES = 'scacchi:allenati';

interface Waiting {
  readonly id: string;
  readonly at: number;
  readonly angle: string;
  readonly win: boolean;
  readonly rated: boolean;
}
interface Stock {
  readonly angle: string;
  readonly rating: number | null;
  /** As Lichess sent them: read again when taken out. */
  readonly puzzles: readonly unknown[];
}

function storedRated(): boolean {
  try {
    return (JSON.parse(localStorage.getItem(CHOICES) ?? '{}') as { rated?: unknown }).rated === true;
  } catch {
    return false;
  }
}

export const supply: {
  /** 'permission': the token cannot read puzzles. 'closed': fair play. */
  state: 'idle' | 'loading' | 'ready' | 'offline' | 'rate' | 'permission' | 'closed';
  /** The theme asked for: the weakest, or `mix`. */
  angle: string;
  weak: ThemeResult | null;
  /** The themes where I do worse, weakest first: at most three. */
  weakest: ThemeResult[];
  /** Puzzles the dashboard counts in the last thirty days. */
  attempts: number;
  /** My puzzle rating, as the last batch gave it. */
  rating: number | null;
  /** Results not yet told to Lichess. */
  waiting: number;
  /** Results count on my puzzle rating. Off at the start. */
  rated: boolean;
} = $state({ state: 'idle', angle: '', weak: null, weakest: [], attempts: 0, rating: null, waiting: 0, rated: storedRated() });

let stock = $state.raw<Puzzle[]>([]);
let raws: unknown[] = [];
let epoch = 0;
let preparing: Promise<void> | null = null;

const outbox = () => table<'outbox', Waiting>('outbox');
export const puzzlesAllowed = (): boolean => inDemo() || can('puzzle:read', 'puzzle:write');
/** The puzzles ready to be solved, in the order Lichess gave them. */
export const ready = (): readonly Puzzle[] => stock;

export function setRated(on: boolean): void {
  supply.rated = on;
  try {
    localStorage.setItem(CHOICES, JSON.stringify({ rated: on }));
  } catch {
    /* The choice lasts as long as the page. */
  }
}

const idOf = (raw: unknown): string => String((raw as { puzzle?: { id?: unknown } } | null)?.puzzle?.id ?? '');

function keepStock(angle: string, incoming: readonly unknown[], rating: number | null): void {
  const have = raws.map(idOf);
  for (const raw of incoming) {
    if (have.includes(idOf(raw)) || !readPuzzle(raw)) continue;
    have.push(idOf(raw));
    raws.push(raw);
  }
  stock = raws.map(readPuzzle).filter((puzzle): puzzle is Puzzle => puzzle !== null);
  void remember(STOCK, { angle, rating, puzzles: raws } satisfies Stock);
}

let retry: ReturnType<typeof setTimeout> | undefined;

function failed(error: unknown): void {
  const kind = error instanceof LichessError ? error.kind : 'network';
  supply.state = kind === 'forbidden' ? 'closed' : kind === 'rate' ? 'rate' : kind === 'auth' || (kind === 'refused' && !puzzlesAllowed()) ? 'permission' : 'offline';
  // After the minute Lichess asked for, once: whoever wanted puzzles still wants them.
  clearTimeout(retry);
  if (supply.state === 'rate') {
    retry = setTimeout(() => {
      if (supply.state === 'rate') void prepare();
    }, RATE_LIMIT_PAUSE + 1000);
  }
}

/**
 * Makes sure a theme is chosen and at least `want` puzzles are ready.
 * One at a time; safe to call often.
 */
export function prepare(want = BATCH): Promise<void> {
  if (preparing) return preparing;
  const mine = epoch;
  const run = async (): Promise<void> => {
    if (!puzzlesAllowed()) return void (supply.state = 'permission');
    if (stock.length >= want && supply.angle) return void (supply.state = 'ready');
    // During the minute Lichess asked for (of the puzzles or of anything else, the games at login
    // for one) nothing is queued: it is said at once, and asked again when the minute is over.
    const pause = pauseLeft();
    if (pause > 0) {
      if (supply.state !== 'rate') {
        supply.state = 'rate';
        clearTimeout(retry);
        retry = setTimeout(() => {
          if (supply.state === 'rate') void prepare();
        }, pause + 1000);
      }
      return;
    }
    supply.state = 'loading';
    try {
      if (!supply.angle) {
        const dashboard = await request(`/api/puzzle/dashboard/${DAYS}`, { purpose: 'puzzles' });
        if (mine !== epoch) return;
        const chosen = angleFor(dashboard, todayIs());
        supply.attempts = attempts(dashboard);
        supply.weakest = weakThemes(dashboard).slice(0, AMONG);
        supply.weak = chosen.weak;
        // What was kept from another theme is still good to solve, but new ones follow the weakness of today.
        supply.angle = chosen.angle;
      }
      if (stock.length < want) {
        const batch = await request(`/api/puzzle/batch/${supply.angle}`, { query: { nb: BATCH }, purpose: 'puzzles' });
        if (mine !== epoch) return;
        const read = readBatch(batch);
        if (read.rating !== null) supply.rating = read.rating;
        keepStock(supply.angle, Array.isArray((batch as { puzzles?: unknown }).puzzles) ? (batch as { puzzles: unknown[] }).puzzles : [], supply.rating);
      }
      supply.state = 'ready';
    } catch (error) {
      if (mine === epoch) failed(error);
    }
  };
  preparing = run().finally(() => (preparing = null));
  return preparing;
}

/* ---------- the puzzles of one theme, asked for by name ---------- */

/** How many puzzles an exercise on one phase of a game holds. */
export const THEMED = 5;
/** The themes that can be asked for by name: the phases of a game, as Lichess calls them. */
export const PHASE_THEMES = ['middlegame', 'endgame'] as const;
export type PhaseTheme = (typeof PHASE_THEMES)[number];

/**
 * Puzzles of a theme I chose myself (the phase of a game where I did
 * badly), kept apart from the stock of the day: the theme of the day stays
 * hidden, this one I know. Their results go to Lichess like the others.
 */
let themed = $state.raw<{ theme: string; puzzles: Puzzle[] }>({ theme: '', puzzles: [] });
export const themedOnes = (theme: string): readonly Puzzle[] => (themed.theme === theme ? themed.puzzles : []);

let themedAsk: Promise<void> | null = null;
/** Makes sure the puzzles of `theme` are here. One at a time; safe to call often. */
export function prepareTheme(theme: PhaseTheme): Promise<void> {
  if (themedAsk) return themedAsk;
  const mine = epoch;
  const run = async (): Promise<void> => {
    if (!puzzlesAllowed()) return void (supply.state = 'permission');
    if (themed.theme === theme && themed.puzzles.length > 0) return void (supply.state = 'ready');
    // During the minute Lichess asked for nothing is queued: it is said at once.
    if (pauseLeft() > 0) return void (supply.state = 'rate');
    supply.state = 'loading';
    try {
      const batch = await request(`/api/puzzle/batch/${theme}`, { query: { nb: THEMED }, purpose: 'puzzles' });
      if (mine !== epoch) return;
      const read = readBatch(batch);
      if (read.rating !== null) supply.rating = read.rating;
      themed = { theme, puzzles: read.puzzles.slice(0, THEMED) };
      supply.state = 'ready';
    } catch (error) {
      if (mine === epoch) failed(error);
    }
  };
  themedAsk = run().finally(() => (themedAsk = null));
  return themedAsk;
}

let flushing: Promise<void> | null = null;
/** Tells Lichess the results that wait. Each one leaves the archive only after Lichess has answered. */
export function flush(): Promise<void> {
  if (flushing) return flushing;
  const mine = epoch;
  const run = async (): Promise<void> => {
    const box = await outbox();
    const rows = (await box.all()).sort((a, b) => a.at - b.at);
    if (mine !== epoch) return;
    supply.waiting = rows.length;
    if (rows.length === 0 || !puzzlesAllowed()) return;
    const angles = rows.map((row) => row.angle).filter((angle, i, list) => list.indexOf(angle) === i);
    for (const angle of angles) {
      const group = rows.filter((row) => row.angle === angle);
      try {
        const answer = await request(`/api/puzzle/batch/${angle}`, { method: 'POST', json: { solutions: group.map(({ id, win, rated }) => ({ id, win, rated })) }, purpose: 'puzzles' });
        // Lichess answers with my puzzle rating as it is now.
        const rating = readBatch(answer).rating;
        if (rating !== null && mine === epoch) supply.rating = rating;
      } catch (error) {
        // Lichess will never take these (a theme it no longer has): do not ask for ever.
        if (!(error instanceof LichessError && error.kind === 'refused' && error.status === 404)) return;
      }
      for (const row of group) await box.delete(row.id);
      if (mine !== epoch) return;
      supply.waiting -= group.length;
    }
  };
  flushing = run()
    .catch(() => {})
    .finally(() => (flushing = null));
  return flushing;
}

/** A puzzle is done: out of the stock, its result written down and sent. */
export async function finish(puzzle: Puzzle, angle: string, win: boolean): Promise<void> {
  raws = raws.filter((raw) => idOf(raw) !== puzzle.id);
  stock = stock.filter((kept) => kept.id !== puzzle.id);
  if (themed.puzzles.some((kept) => kept.id === puzzle.id)) themed = { theme: themed.theme, puzzles: themed.puzzles.filter((kept) => kept.id !== puzzle.id) };
  void remember(STOCK, { angle: supply.angle, rating: supply.rating, puzzles: raws } satisfies Stock);
  try {
    await (await outbox()).put({ id: puzzle.id, at: Date.now(), angle, win, rated: supply.rated });
    supply.waiting++;
  } catch {
    /* No room to remember it: it is told now or never. */
  }
  // A result sent while another is in flight waits for the next turn.
  await flushing;
  await flush();
}

/** Reads what this browser has. Called at start and whenever the owner changes. */
export async function openSupply(): Promise<void> {
  const mine = ++epoch;
  clearTimeout(retry);
  preparing = null;
  flushing = null;
  stock = [];
  raws = [];
  themed = { theme: '', puzzles: [] };
  themedAsk = null;
  Object.assign(supply, { state: 'idle', angle: '', weak: null, weakest: [], attempts: 0, rating: null, waiting: 0 });
  const kept = await recall<Stock>(STOCK).catch(() => undefined);
  if (mine !== epoch) return;
  if (kept && Array.isArray(kept.puzzles)) {
    raws = [...kept.puzzles];
    stock = raws.map(readPuzzle).filter((puzzle): puzzle is Puzzle => puzzle !== null);
    supply.rating = typeof kept.rating === 'number' ? kept.rating : null;
  }
  supply.waiting = await outbox()
    .then((box) => box.count())
    .catch(() => 0);
}

onDatabaseChange(() => void openSupply());
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void flush();
    if (supply.state === 'offline') void prepare();
  });
}
