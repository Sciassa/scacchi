/**
 * Training the repertoire: the app plays the other side's moves, I answer.
 * Only what I get wrong is repeated, with the intervals of my errors
 * (`train/schedule.ts`); a line known at the first meeting is left alone.
 */
import { after, fresh, INTERVALS, NEVER, type Outcome, type Progress } from '../train/schedule';
import { asks, type Color, type Line } from './repertoire';

/** At most this many lines in one go. */
export const DRILL_MAX = 10;

export type LineProgress = Readonly<Record<string, Progress>>;

/** What an attempt does to a line. Right at the very first meeting: known, and it does not come back by itself. */
export function afterLine(progress: Progress | undefined, outcome: Outcome, today: number): Progress {
  if ((!progress || progress.tries === 0) && outcome === 'right') return { level: INTERVALS.length, due: NEVER, learned: true, tries: 1 };
  return after(progress ?? fresh(today), outcome, today);
}

export interface DrillPlan {
  /** Got wrong before, and due today. */
  readonly due: readonly Line[];
  /** Never met. */
  readonly fresh: readonly Line[];
  readonly lines: readonly Line[];
}

/** The lines of today: the ones I got wrong and are due, then the ones never met. `all`: everything again, by my choice. */
export function planDrill(lines: readonly Line[], progress: LineProgress, color: Color, today: number, all = false): DrillPlan {
  const mine = lines.filter((line) => asks(line, color));
  const due = mine.filter((line) => {
    const p = progress[line.id];
    return p !== undefined && p.tries > 0 && !p.learned && p.due <= today;
  });
  const unseen = mine.filter((line) => (progress[line.id]?.tries ?? 0) === 0);
  const rest = all ? mine.filter((line) => !due.includes(line) && !unseen.includes(line)) : [];
  return { due, fresh: unseen, lines: [...due, ...unseen, ...rest].slice(0, all ? mine.length : DRILL_MAX) };
}

/** When the next wrong line comes back: the nearest day, or null. */
export function nextDue(lines: readonly Line[], progress: LineProgress, today: number): number | null {
  let nearest: number | null = null;
  for (const line of lines) {
    const p = progress[line.id];
    if (!p || p.learned || p.tries === 0 || p.due <= today) continue;
    if (nearest === null || p.due < nearest) nearest = p.due;
  }
  return nearest;
}

/** Which plies of a line are mine to play. */
export const isMine = (ply: number, color: Color): boolean => (ply % 2 === 0) === (color === 'white');
