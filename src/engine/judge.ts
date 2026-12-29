/**
 * The rules Lichess judges a game with, copied from its code, each function
 * naming the file it comes from; and, in a part of its own below, the scale
 * this app judges a move with, which is built on the same probability.
 *
 *   scalachess  core/src/main/scala/eval.scala              WinPercent, winningChances
 *   lila        modules/tree/src/main/Advice.scala          Inaccuracy, Mistake, Blunder
 *   lila        modules/analyse/src/main/AccuracyPercent.scala   accuracy, also by phase
 *   scalalib    Maths                                        means and standard deviation
 *
 * Evaluations are from White's point of view, as Lichess exports them:
 * centipawns, or moves to mate (negative when Black mates).
 * `judge.test.ts` feeds the evaluations of Lichess to these functions and
 * finds the judgments and the accuracies of Lichess again.
 */
import type { Color, JudgmentName, Phase } from '../review/game';

export type Eval = { readonly cp: number } | { readonly mate: number };

/** `Eval.Cp.CEILING`: a mate, and anything beyond ten pawns, counts as ten pawns. */
export const CEILING = 1000;
/** What Lichess took as the evaluation of the starting position before it stored the real one (`Cp.initial`). */
export const INITIAL_CP = 15;

const MULTIPLIER = -0.00368208;

/** `WinPercent.winningChances`: from -1 to 1, for whoever the centipawns are counted for. Not ceiled, as in lila. */
export function winningChances(cp: number): number {
  return Math.max(-1, Math.min(1, 2 / (1 + Math.exp(MULTIPLIER * cp)) - 1));
}

const ceiled = (cp: number): number => Math.max(-CEILING, Math.min(CEILING, cp));

/** `Eval.forceAsCp`: the centipawns of an evaluation, with a mate counted as the ceiling. */
export const asCp = (value: Eval): number => ('mate' in value ? (value.mate > 0 ? CEILING : -CEILING) : value.cp);

/** `WinPercent.fromScore`: from 0 to 100, with the centipawns ceiled. */
export function winPercent(value: Eval): number {
  return 50 + 50 * winningChances(ceiled(asCp(value)));
}

/** An evaluation seen by `color`. */
export function povOf(value: Eval, color: Color): Eval {
  if (color === 'white') return value;
  return 'mate' in value ? { mate: -value.mate } : { cp: -value.cp };
}

/** `CpAdvice.winningChanceJudgements`: how far the chances of who moved must fall. */
export const THRESHOLDS: readonly (readonly [number, JudgmentName])[] = [
  [0.3, 'Blunder'],
  [0.2, 'Mistake'],
  [0.1, 'Inaccuracy'],
];

/** How much the winning chances of `mover` fell with the move, from -2 to 2; null when a mate is involved. */
export function chancesLost(before: Eval, after: Eval, mover: Color): number | null {
  const was = povOf(before, mover);
  const is = povOf(after, mover);
  if ('mate' in was || 'mate' in is) return null;
  return winningChances(was.cp) - winningChances(is.cp);
}

/**
 * `Advice(prev, info)`: the judgment of a move from the evaluations before
 * and after it: `CpAdvice` when both are centipawns, else `MateAdvice`
 * (a mate against who moved appears, or a mate of who moved is lost).
 *
 * Lichess gives a judgment only to a move that was not its first choice
 * (`info.hasVariation`): the caller checks that.
 */
export function advice(before: Eval, after: Eval, mover: Color): JudgmentName | null {
  const prev = povOf(before, mover);
  const next = povOf(after, mover);
  // CpAdvice
  if ('cp' in prev && 'cp' in next) {
    const delta = winningChances(prev.cp) - winningChances(next.cp);
    return THRESHOLDS.find(([limit]) => limit <= delta)?.[1] ?? null;
  }
  // MateAdvice
  const prevCp = 'cp' in prev ? prev.cp : 0;
  const nextCp = 'cp' in next ? next.cp : 0;
  const created = 'cp' in prev && 'mate' in next && next.mate < 0;
  const lost = 'mate' in prev && prev.mate > 0 && ('cp' in next || next.mate < 0);
  if (created) return prevCp < -999 ? 'Inaccuracy' : prevCp < -700 ? 'Mistake' : 'Blunder';
  if (lost) return nextCp > 999 ? 'Inaccuracy' : nextCp > 700 ? 'Mistake' : 'Blunder';
  return null;
}

/* ---------- the scale of this app ---------- */

/**
 * How a move is judged here: by the points of winning probability, out of
 * 100, that it gives up. The probability is the one of Lichess (`winPercent`:
 * ten pawns at most, a mate counted as ten pawns), and the same rule holds
 * with a mate on either side: who lets a mate go and is still nine pawns up
 * has lost a point, not the game. The thresholds are this app's own, chosen
 * by its user; `advice`, above, keeps those of Lichess, against which the
 * engine is measured (`npm run test:engine`).
 */
export type Grade = 'excellent' | 'good' | 'inacc' | 'mistake' | 'blunder';

/** From how many points lost each grade begins; below the first a move is `excellent`. */
export const SCALE: readonly (readonly [number, Grade])[] = [
  [20, 'blunder'],
  [10, 'mistake'],
  [5, 'inacc'],
];
/** Up to this many points lost a move is `excellent`; from there to the first threshold, `good`. */
export const EXCELLENT_WITHIN = 2;
/** From here a move is an error of some kind. */
export const NEGATIVE_FROM = 5;

/** The points of winning probability `mover` gave up with the move, from -100 to 100. */
export function pointsLost(before: Eval, after: Eval, mover: Color): number {
  return winPercent(povOf(before, mover)) - winPercent(povOf(after, mover));
}

/** The grade of a move that lost `points`. */
export function gradeOf(points: number): Grade {
  return SCALE.find(([limit]) => limit <= points)?.[1] ?? (points <= EXCELLENT_WITHIN ? 'excellent' : 'good');
}

/** True for the three grades that say a move was wrong. */
export const isNegative = (grade: Grade): grade is 'inacc' | 'mistake' | 'blunder' => grade === 'inacc' || grade === 'mistake' || grade === 'blunder';

/** `AccuracyPercent.fromWinPercents`: the accuracy of one move, from the win percents of who moved. */
export function moveAccuracy(before: number, after: number): number {
  if (after >= before) return 100;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * (before - after)) + -3.166924740191411;
  return Math.max(0, Math.min(100, raw + 1));
}

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
/** `Maths.standardDeviation`: of the whole population. */
const deviation = (values: readonly number[]): number => {
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / values.length);
};
const squeeze = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

/**
 * `AccuracyPercent.gameAccuracy`: a mean of the volatility-weighted mean and
 * of the harmonic mean of the accuracies of each move.
 *
 * `cps` are the centipawns for White of every position, the first one
 * included (the position before the first move of the list), mates as the
 * ceiling; null where there is no evaluation. `start` is who moves first.
 */
export function gameAccuracy(start: Color, cps: readonly (number | null)[]): Record<Color, number | null> {
  const percents = cps.map((cp) => (cp === null ? null : winPercent({ cp })));
  const size = squeeze(Math.floor((cps.length - 1) / 10), 2, 8);
  const windows: (number | null)[][] = [];
  for (let i = 0; i < Math.min(size, percents.length) - 2; i++) windows.push(percents.slice(0, size));
  for (let i = 0; i + size <= percents.length; i++) windows.push(percents.slice(i, i + size));
  // Scala's `sliding` gives one short window when the list is shorter than the window.
  if (percents.length < size && percents.length > 0) windows.push([...percents]);
  const weights = windows.map((window) => (window.every((value): value is number => value !== null) ? squeeze(deviation(window), 0.5, 12) : null));

  const byColor: Record<Color, { accuracy: number; weight: number }[]> = { white: [], black: [] };
  for (let i = 0; i + 1 < percents.length && i < weights.length; i++) {
    const prev = percents[i];
    const next = percents[i + 1];
    const weight = weights[i];
    const color: Color = (i % 2 === 0) === (start === 'white') ? 'white' : 'black';
    if (prev === null || prev === undefined || next === null || next === undefined || weight === null || weight === undefined) continue;
    const accuracy = color === 'white' ? moveAccuracy(prev, next) : moveAccuracy(100 - prev, 100 - next);
    byColor[color].push({ accuracy, weight });
  }
  const of = (color: Color): number | null => {
    const moves = byColor[color];
    if (moves.length === 0) return null;
    const total = moves.reduce((sum, move) => sum + move.weight, 0);
    if (total === 0) return null;
    const weighted = moves.reduce((sum, move) => sum + move.accuracy * move.weight, 0) / total;
    // `Maths.harmonicMean` never divides by less than one.
    const harmonic = moves.length / moves.reduce((sum, move) => sum + 1 / Math.max(1, move.accuracy), 0);
    return (weighted + harmonic) / 2;
  };
  return { white: of('white'), black: of('black') };
}

const PHASES: readonly Phase[] = ['opening', 'middlegame', 'endgame'];

/**
 * `AccuracyPercent.phaseAccuracies`: the accuracy of each colour in each
 * phase, with `gameAccuracy` on the positions of that phase. `cps[k]` is the
 * position after `k` moves. Nothing without a middlegame, as in lila.
 */
export function phaseAccuracies(division: { readonly middle?: number | undefined; readonly end?: number | undefined } | undefined, cps: readonly (number | null)[]): Record<Color, Partial<Record<Phase, number>>> {
  const result: Record<Color, Partial<Record<Phase, number>>> = { white: {}, black: {} };
  const middle = division?.middle;
  if (middle === undefined) return result;
  const end = division?.end;
  const phaseOf = (ply: number): Phase => (ply < middle ? 'opening' : end !== undefined && end <= ply ? 'endgame' : 'middlegame');
  for (const phase of PHASES) {
    const plies: number[] = [];
    for (let ply = 0; ply < cps.length; ply++) if (phaseOf(ply) === phase || phaseOf(ply + 1) === phase) plies.push(ply);
    if (plies.length === 0) continue;
    const accuracy = gameAccuracy(plies[0]! % 2 === 0 ? 'white' : 'black', plies.map((ply) => cps[ply] ?? null));
    for (const color of ['white', 'black'] as const) {
      const value = accuracy[color];
      if (value !== null) result[color][phase] = value;
    }
  }
  return result;
}

/** `Percent.toInt`: what Lichess exports. */
export const rounded = (value: number): number => Math.round(value);
