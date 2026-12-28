/**
 * Reading the analysis of a game: the one Lichess made, or the one Stockfish
 * made in this browser in the same shape. The rules, each checked on real
 * games (`reading.test.ts`):
 *
 * - `analysis[i]` is the evaluation AFTER move `i`; the one before it is
 *   `analysis[i - 1]`, and before the first move there is none.
 * - `best` and `line` of `analysis[i]` are about the position BEFORE move
 *   `i`: what should have been played. Only the moves Lichess judges have
 *   them; for others Stockfish may have left a `hint`.
 * - Values are from White's point of view: centipawns, or moves to mate.
 * - The analysis is one entry short when the last move gives mate.
 *
 * The label of a move is worked out here, every time the game is read, from
 * those evaluations and with the scale of this app (`engine/judge.ts`): the
 * archive keeps what Lichess or the engine wrote, untouched. Nothing here
 * evaluates a position. Where a number is turned into another (the height of
 * the advantage line), the formula is the one Lichess itself uses to draw
 * its own chart, and says so.
 */
import { gradeOf, INITIAL_CP, isNegative, pointsLost } from '../engine/judge';

import type { Color, Entry, Phase, StoredGame } from './game';

/** An evaluation of Lichess from somebody's point of view: centipawns, or moves to mate. */
export type Eval = { readonly cp: number } | { readonly mate: number };

export type Severity = 'inacc' | 'mistake' | 'blunder';
const WEIGHT: Readonly<Record<Severity, number>> = { inacc: 1, mistake: 2, blunder: 3 };

export const colorAt = (ply: number): Color => (ply % 2 === 0 ? 'white' : 'black');
export const other = (color: Color): Color => (color === 'white' ? 'black' : 'white');

function evalOf(entry: Entry | undefined): Eval | null {
  if (!entry) return null;
  if (entry.mate !== undefined) return { mate: entry.mate };
  if (entry.cp !== undefined) return { cp: entry.cp };
  return null;
}

/** The evaluation after the move at `ply` (0 is White's first), for White. Null if Lichess gave none. */
export const evalAfter = (game: StoredGame, ply: number): Eval | null => evalOf(game.analysis?.[ply]);
/** The evaluation of the position in which the move at `ply` was played, for White. */
export const evalBefore = (game: StoredGame, ply: number): Eval | null => (ply > 0 ? evalOf(game.analysis?.[ply - 1]) : null);

/** The same evaluation, seen by `color`. */
export function seenBy(value: Eval | null, color: Color): Eval | null {
  if (!value || color === 'white') return value;
  return 'mate' in value ? { mate: -value.mate } : { cp: -value.cp };
}

/** Who says what was better in a position: the analysis of Lichess, or Stockfish in this browser. */
export type Source = 'Lichess' | 'Stockfish';

export interface Judgment {
  readonly ply: number;
  readonly color: Color;
  readonly severity: Severity;
  /** The points of winning probability, out of 100, the move gave up. */
  readonly lost: number;
  /** The move that was played, in SAN. */
  readonly san: string;
  /** What was better instead: UCI and SAN. */
  readonly best: string;
  readonly bestSan: string;
  /** The line from the position before the move, beginning with `bestSan`. */
  readonly line: readonly string[];
  /** Whose `best` and `line` are. */
  readonly by: Source;
  /** Evaluations for White, before and after the move. */
  readonly before: Eval | null;
  readonly after: Eval | null;
}

/** What Lichess takes as the evaluation of the starting position (`Cp.initial`): the first move is judged against it. */
const START: Eval = { cp: INITIAL_CP };

/** The evaluation a move is judged against: the one before it, or the start of the game. */
export const standBefore = (game: StoredGame, ply: number): Eval | null => (ply === 0 ? (game.analysis ? START : null) : evalBefore(game, ply));

/**
 * The points of winning probability, out of 100, the move at `ply` gave up
 * for who played it; null where an evaluation is missing.
 */
export function lostAt(game: StoredGame, ply: number): number | null {
  const before = standBefore(game, ply);
  const after = evalAfter(game, ply);
  return before && after ? pointsLost(before, after, colorAt(ply)) : null;
}

/**
 * What was better than the move at `ply`, if anybody said: the analysis of
 * the game (Lichess gives it for the moves it judges, never for its own
 * first choice), or else Stockfish, which may have left a hint.
 */
export function betterAt(game: StoredGame, ply: number): { readonly best: string; readonly line: readonly string[]; readonly by: Source } | null {
  const entry = game.analysis?.[ply];
  if (entry?.best && entry.line?.length) return { best: entry.best, line: entry.line, by: game.by === 'stockfish' ? 'Stockfish' : 'Lichess' };
  const hint = game.hints?.[ply];
  return hint && hint.line.length > 0 ? { best: hint.best, line: hint.line, by: 'Stockfish' } : null;
}

/**
 * The move at `ply` as an error, if it is one: it gave up 5 points or more
 * and a better move is known. Without a better move there is no error: the
 * move was the first choice of who analysed the game, and a first choice is
 * never called wrong.
 */
export function judgmentAt(game: StoredGame, ply: number): Judgment | null {
  const lost = lostAt(game, ply);
  if (lost === null) return null;
  const grade = gradeOf(lost);
  if (!isNegative(grade)) return null;
  const better = betterAt(game, ply);
  if (!better) return null;
  return { ply, color: colorAt(ply), severity: grade, lost, san: game.sans[ply]!, best: better.best, bestSan: better.line[0]!, line: better.line, by: better.by, before: standBefore(game, ply), after: evalAfter(game, ply) };
}

export function judgments(game: StoredGame): Judgment[] {
  const found: Judgment[] = [];
  for (let ply = 0; ply < (game.analysis?.length ?? 0); ply++) {
    const judgment = judgmentAt(game, ply);
    if (judgment) found.push(judgment);
  }
  return found;
}

/**
 * What is said of a move, the strongest first: this is the order in which
 * one label wins over another.
 *
 *   mate       the move ends the game
 *   only       there was one legal move: nothing else is said of it
 *   brilliant  Geniale, from the engine (`engine/labels.ts`)
 *   great      Grande mossa, from the engine
 *   blunder    20 points or more given up
 *   mistake    from 10
 *   inacc      from 5
 *   book       still in the opening Lichess names for the game
 *   best       the engine's first choice
 *   excellent  up to 2 points given up
 *   good       up to 5
 *
 * Null when nothing can be said: no analysis there, or a move that gave up
 * 5 points and for which nobody has a better one.
 */
export type Verdict = 'mate' | 'only' | 'brilliant' | 'great' | Severity | 'book' | 'best' | 'excellent' | 'good';

/** `forced`: the position before the move had one legal move (the caller knows the position). */
export function verdictAt(game: StoredGame, ply: number, forced = false): Verdict | null {
  if (ply < 0 || ply >= game.sans.length) return null;
  if (ply === game.sans.length - 1 && game.status === 'mate') return 'mate';
  if (!game.analysis) return null;
  if (forced) return 'only';
  const praise = game.labels?.[ply]?.kind;
  if (praise === 'brilliant' || praise === 'great') return praise;
  const lost = lostAt(game, ply);
  const grade = lost === null ? null : gradeOf(lost);
  if (grade && isNegative(grade)) {
    if (betterAt(game, ply)) return grade;
    // Lost on the numbers, but it was the first choice of who analysed: it is never called wrong.
    return praise === 'best' ? 'best' : null;
  }
  if (ply < (game.opening?.ply ?? 0)) return 'book';
  if (praise === 'best') return 'best';
  return grade;
}

/** How many moves of `color` are of each kind of error. */
export function errorsCount(game: StoredGame, color: Color): Record<Severity, number> {
  const count: Record<Severity, number> = { inacc: 0, mistake: 0, blunder: 0 };
  for (const judgment of judgments(game)) if (judgment.color === color) count[judgment.severity]++;
  return count;
}

/** A mate counts as ten pawns when two evaluations have to be compared. */
const CAP = 1000;
const capped = (value: Eval | null): number | null => (value === null ? null : 'mate' in value ? Math.sign(value.mate) * CAP : Math.max(-CAP, Math.min(CAP, value.cp)));

/**
 * How much the evaluation fell for who moved, in centipawns, with a mate
 * counted as ten pawns. Only to put two moments of the same weight in order.
 */
export function drop(judgment: Judgment): number {
  const before = capped(seenBy(judgment.before, judgment.color));
  const after = capped(seenBy(judgment.after, judgment.color));
  return before === null || after === null ? 0 : before - after;
}

export const MAX_MOMENTS = 3;

/**
 * The moments worth looking at: the owner's own mistakes and blunders (the
 * inaccuracies only when there is nothing worse), the heaviest first by
 * their label and then by the points they gave up; at most three, given
 * back in the order they happened.
 */
/** The heavier error first: by label, then by the points it gave up, then by the fall of the evaluation. */
export const heavier = (a: Judgment, b: Judgment): number => WEIGHT[b.severity] - WEIGHT[a.severity] || b.lost - a.lost || drop(b) - drop(a) || a.ply - b.ply;

export function moments(game: StoredGame): Judgment[] {
  const mine = judgments(game).filter((judgment) => judgment.color === game.me);
  const errors = mine.filter((judgment) => judgment.severity !== 'inacc');
  const pool = errors.length > 0 ? errors : mine;
  return [...pool]
    .sort(heavier)
    .slice(0, MAX_MOMENTS)
    .sort((a, b) => a.ply - b.ply);
}

/** The phase Lichess puts the move at `ply` in. */
export function phaseAt(game: StoredGame, ply: number): Phase {
  const { middle, end } = game.division ?? {};
  if (end !== undefined && ply >= end) return 'endgame';
  if (middle !== undefined && ply >= middle) return 'middlegame';
  return 'opening';
}

/**
 * Centiseconds spent on the move at `ply`, from the clocks of Lichess: what
 * the mover had after their previous move, less what they have now, plus the
 * increment received in between. Null for the first move of each side (the
 * clock does not run yet) and for games without clocks.
 */
export function timeSpent(game: StoredGame, ply: number): number | null {
  const clocks = game.clocks;
  if (!clocks || ply < 2 || clocks[ply] === undefined || clocks[ply - 2] === undefined) return null;
  return Math.max(0, clocks[ply - 2]! - clocks[ply]! + (game.clock?.increment ?? 0) * 100);
}

/** Centiseconds the mover had left after the move at `ply`. */
export const clockAfter = (game: StoredGame, ply: number): number | null => game.clocks?.[ply] ?? null;

/**
 * Where the advantage line stands for an evaluation: from -1 (Black is
 * winning) to 1 (White is winning). This is the curve Lichess draws its own
 * chart with (lila, `winningChances`), not a judgment of ours.
 */
export function chartHeight(value: Eval | null): number {
  if (value === null) return 0;
  const cp = 'mate' in value ? Math.sign(value.mate) * (21 - Math.min(10, Math.abs(value.mate))) * 100 : Math.max(-1000, Math.min(1000, value.cp));
  return 2 / (1 + Math.exp(-0.00368208 * cp)) - 1;
}

/** "+1,2", "−3,9", "0,0": an evaluation in pawns, for White, as Lichess writes it. */
export function evalText(value: Eval | null): string {
  if (value === null) return '';
  if ('mate' in value) return value.mate === 0 ? '#' : `${value.mate > 0 ? '' : '−'}#${Math.abs(value.mate)}`;
  const pawns = Math.abs(value.cp) / 100;
  const text = pawns.toFixed(1).replace('.', ',');
  return value.cp === 0 || text === '0,0' ? '0,0' : `${value.cp > 0 ? '+' : '−'}${text}`;
}
