/**
 * When an exercise comes back. Five intervals, in calendar days of the
 * player: right at the first try moves on to the next one, wrong starts
 * again from one day, helped stays where it was. After the last interval
 * the exercise is learned.
 *
 * Days are local calendar days, counted from the date (never from hours):
 * an exercise falls due at local midnight, also across a change of the clock.
 */
export const INTERVALS = [1, 3, 7, 16, 35] as const;

export type Outcome = 'right' | 'wrong' | 'helped';

export interface Progress {
  /** How many intervals have been passed: the next right answer waits `INTERVALS[level]` days. */
  readonly level: number;
  /** The local day (see `dayOf`) from which it is due. */
  readonly due: number;
  /** Solved after the last interval: it does not come back by itself. */
  readonly learned: boolean;
  /** How many times it has been attempted. 0: new. */
  readonly tries: number;
}

/** Never due again: larger than any day, and still a number an index can hold. */
export const NEVER = 9_999_999;

/** The number of the local calendar day of `date`: consecutive days differ by exactly one. */
export const dayOf = (date: Date): number => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);

/** The local day it is now. */
export const todayIs = (): number => dayOf(new Date());

/** The local date of a day number, at midnight. */
export function dateOf(day: number): Date {
  const utc = new Date(day * 86_400_000);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
}

/** A new exercise: due at once. */
export const fresh = (today: number): Progress => ({ level: 0, due: today, learned: false, tries: 0 });

export const isDue = (progress: Progress, today: number): boolean => !progress.learned && progress.due <= today;

/** What an attempt does to the calendar of an exercise. */
export function after(progress: Progress, outcome: Outcome, today: number): Progress {
  const tries = progress.tries + 1;
  if (outcome === 'wrong') return { level: 1, due: today + INTERVALS[0], learned: false, tries };
  if (outcome === 'helped') return { level: progress.level, due: today + INTERVALS[Math.max(0, progress.level - 1)]!, learned: false, tries };
  if (progress.level >= INTERVALS.length) return { level: progress.level, due: NEVER, learned: true, tries };
  return { level: progress.level + 1, due: today + INTERVALS[progress.level]!, learned: false, tries };
}

/** "domani", "tra 3 giorni": how far a day is, in words. */
export function inDays(day: number, today: number): string {
  const away = day - today;
  if (away <= 0) return 'oggi';
  if (away === 1) return 'domani';
  return `tra ${away} giorni`;
}
