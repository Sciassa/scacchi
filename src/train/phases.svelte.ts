/**
 * The exercises a game offers phase by phase (the summary of a review):
 * which of my errors belong to a phase, and which puzzles on a phase I have
 * done from a game. Errors need nothing remembered: they are exercises,
 * with their calendar. Puzzles leave a line here, per game and phase, so
 * that the summary can say they were done.
 */
import type { Phase } from '../review/game';
import { onDatabaseChange, recall, remember } from '../store/db';
import type { Exercise } from './exercises';
import { isDue } from './schedule';
import type { PhaseTheme } from './supply.svelte';

/** The phases as an address names them. */
export const PHASE_WORDS: Readonly<Record<string, Phase>> = { apertura: 'opening', mediogioco: 'middlegame', finale: 'endgame' };
export const wordOf = (phase: Phase): string => Object.keys(PHASE_WORDS).find((word) => PHASE_WORDS[word] === phase)!;

/**
 * My errors of one phase of a game that are exercises: those between two
 * plies (`phasesOf`). `todo`: those still to do today, never tried or due.
 * When there are exercises and nothing to do, they were done: the summary
 * says so.
 */
export function phaseErrors(gameId: string, range: { readonly from: number; readonly to: number } | undefined, all: readonly Exercise[], today: number): { readonly all: Exercise[]; readonly todo: Exercise[] } {
  const mine = range ? all.filter((exercise) => exercise.gameId === gameId && exercise.ply >= range.from && exercise.ply < range.to).sort((a, b) => a.ply - b.ply) : [];
  return { all: mine, todo: mine.filter((exercise) => !exercise.learned && (exercise.tries === 0 || isDue(exercise, today))) };
}

export interface PuzzlesDone {
  readonly right: number;
  readonly total: number;
  /** The local day they were done. */
  readonly day: number;
}

const KEY = 'review:phases';
type Book = Readonly<Record<string, Partial<Record<PhaseTheme, PuzzlesDone>>>>;
let book = $state.raw<Book>({});
let epoch = 0;

/** The puzzles on a phase done from a game, if any were. */
export const puzzlesDone = (gameId: string, theme: PhaseTheme): PuzzlesDone | null => book[gameId]?.[theme] ?? null;

export function notePuzzles(gameId: string, theme: PhaseTheme, done: PuzzlesDone): void {
  book = { ...book, [gameId]: { ...book[gameId], [theme]: done } };
  void remember(KEY, book).catch(() => {});
}

async function openPhases(): Promise<void> {
  const mine = ++epoch;
  book = {};
  const kept = await recall<Book>(KEY).catch(() => undefined);
  if (mine === epoch && kept && typeof kept === 'object') book = kept;
}
onDatabaseChange(() => void openPhases());
