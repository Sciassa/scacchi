/**
 * The session of today: at most fifteen positions, in this order: my errors
 * that are due, my new errors, puzzles of Lichess on the themes where I do
 * worse. About ten minutes.
 */
import type { Exercise } from './exercises';
import type { Puzzle } from './puzzles';
import { isDue } from './schedule';

export const SESSION_MAX = 15;
/** New errors in one session: the rest waits, so that tomorrow is not all repetition. */
export const NEW_MAX = 5;
/** Seconds a position takes, more or less: only to say "circa dieci minuti". */
const SECONDS_EACH = 40;

export type Item = { readonly kind: 'error'; readonly exercise: Exercise } | { readonly kind: 'puzzle'; readonly puzzle: Puzzle; readonly angle: string };
export const itemId = (item: Item): string => (item.kind === 'error' ? `e:${item.exercise.id}` : `p:${item.puzzle.id}`);

export interface Plan {
  readonly due: readonly Exercise[];
  readonly fresh: readonly Exercise[];
  /** How many puzzles fill what is left. */
  readonly puzzles: number;
}

/** What today's session holds. `withPuzzles` false: the puzzles cannot be asked (no permission, no network). */
export function planSession(exercises: readonly Exercise[], today: number, withPuzzles = true): Plan {
  const due = exercises
    .filter((e) => e.tries > 0 && isDue(e, today))
    .sort((a, b) => a.due - b.due || a.at - b.at)
    .slice(0, SESSION_MAX);
  const fresh = exercises
    .filter((e) => e.tries === 0)
    .sort((a, b) => b.at - a.at || a.ply - b.ply)
    .slice(0, Math.min(NEW_MAX, SESSION_MAX - due.length));
  return { due, fresh, puzzles: withPuzzles ? SESSION_MAX - due.length - fresh.length : 0 };
}

export const planSize = (plan: Plan): number => plan.due.length + plan.fresh.length + plan.puzzles;

/** The items of a plan, in order, with as many puzzles as there are. */
export function itemsOf(plan: Plan, puzzles: readonly Puzzle[], angle: string): Item[] {
  return [
    ...plan.due.map((exercise): Item => ({ kind: 'error', exercise })),
    ...plan.fresh.map((exercise): Item => ({ kind: 'error', exercise })),
    ...puzzles.slice(0, plan.puzzles).map((puzzle): Item => ({ kind: 'puzzle', puzzle, angle })),
  ];
}

/** "circa 10 minuti": a count of positions turned into time, nothing more. */
export function about(positions: number): string {
  const minutes = Math.max(1, Math.round((positions * SECONDS_EACH) / 60));
  return minutes === 1 ? 'circa un minuto' : `circa ${minutes} minuti`;
}

export interface Tally {
  /** Positions done, and those solved at the first try without help. */
  readonly done: number;
  readonly right: number;
  /** My errors, among those done, that come back tomorrow. */
  readonly tomorrow: number;
}

/** The sentence at the end: what happened, never a mark. */
export function sessionSentence({ done, right, tomorrow }: Tally): string {
  if (done === 0) return 'Nessuna posizione, per oggi.';
  const back = tomorrow === 0 ? 'Domani non torna nessuna posizione.' : tomorrow === 1 ? 'Torna domani 1 posizione.' : `Tornano domani ${tomorrow} posizioni.`;
  return `${right} su ${done}. ${back}`;
}
