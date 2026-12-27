/**
 * Reading the analysis Lichess made of a game. The rules, each checked on
 * real games (`reading.test.ts`):
 *
 * - `analysis[i]` is the evaluation AFTER move `i`; the one before it is
 *   `analysis[i - 1]`, and before the first move there is none.
 * - `best` and `line` of `analysis[i]` are about the position BEFORE move
 *   `i`: what should have been played. Only judged moves have them.
 * - Values are from White's point of view: centipawns, or moves to mate.
 * - The analysis is one entry short when the last move gives mate.
 *
 * Nothing here evaluates a position. Where a number is turned into another
 * (the height of the advantage line), the formula is the one Lichess itself
 * uses to draw its own chart, and says so.
 */
import type { Color, Entry, Phase, StoredGame } from './game';

/** An evaluation of Lichess from somebody's point of view: centipawns, or moves to mate. */
export type Eval = { readonly cp: number } | { readonly mate: number };

export type Severity = 'inacc' | 'mistake' | 'blunder';
const SEVERITY: Readonly<Record<string, Severity>> = { Inaccuracy: 'inacc', Mistake: 'mistake', Blunder: 'blunder' };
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

export interface Judgment {
  readonly ply: number;
  readonly color: Color;
  readonly severity: Severity;
  /** The move that was played, in SAN. */
  readonly san: string;
  /** What Lichess would have played instead: UCI and SAN. */
  readonly best: string;
  readonly bestSan: string;
  /** The line of Lichess from the position before the move, beginning with `bestSan`. */
  readonly line: readonly string[];
  /** Evaluations for White, before and after the move. */
  readonly before: Eval | null;
  readonly after: Eval | null;
}

/** The judgment of Lichess on the move at `ply`, if it has one. */
export function judgmentAt(game: StoredGame, ply: number): Judgment | null {
  const entry = game.analysis?.[ply];
  const severity = entry?.judgment ? SEVERITY[entry.judgment] : undefined;
  if (!entry || !severity || !entry.best || !entry.line?.length) return null;
  return { ply, color: colorAt(ply), severity, san: game.sans[ply]!, best: entry.best, bestSan: entry.line[0]!, line: entry.line, before: evalBefore(game, ply), after: evalAfter(game, ply) };
}

export function judgments(game: StoredGame): Judgment[] {
  const found: Judgment[] = [];
  for (let ply = 0; ply < (game.analysis?.length ?? 0); ply++) {
    const judgment = judgmentAt(game, ply);
    if (judgment) found.push(judgment);
  }
  return found;
}

/** A mate counts as ten pawns when two evaluations have to be compared. */
const CAP = 1000;
const capped = (value: Eval | null): number | null => (value === null ? null : 'mate' in value ? Math.sign(value.mate) * CAP : Math.max(-CAP, Math.min(CAP, value.cp)));

/**
 * How much the evaluation of Lichess fell for who moved, in centipawns, with
 * a mate counted as ten pawns. Only to put the moments in order.
 */
export function drop(judgment: Judgment): number {
  const before = capped(seenBy(judgment.before, judgment.color));
  const after = capped(seenBy(judgment.after, judgment.color));
  return before === null || after === null ? 0 : before - after;
}

export const MAX_MOMENTS = 3;

/**
 * The moments worth looking at: the owner's own mistakes and blunders (the
 * inaccuracies only when there is nothing worse), the heaviest first by the
 * judgment of Lichess and then by how far the evaluation fell; at most
 * three, given back in the order they happened.
 */
export function moments(game: StoredGame): Judgment[] {
  const mine = judgments(game).filter((judgment) => judgment.color === game.me);
  const errors = mine.filter((judgment) => judgment.severity !== 'inacc');
  const pool = errors.length > 0 ? errors : mine;
  return [...pool]
    .sort((a, b) => WEIGHT[b.severity] - WEIGHT[a.severity] || drop(b) - drop(a) || a.ply - b.ply)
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
