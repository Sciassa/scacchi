/**
 * Where I do worse at puzzles, from the dashboard of Lichess for the last
 * thirty days: the themes with at least ten attempts, ordered by the share
 * solved at the first try. A count of Lichess divided by another: nothing
 * of ours.
 */
import { themeName } from './themes';

export const DAYS = 30;
export const ENOUGH = 10;

export interface ThemeResult {
  readonly key: string;
  readonly name: string;
  /** Attempts and how many were solved at the first try. */
  readonly nb: number;
  readonly firstWins: number;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The themes of a dashboard with enough attempts, weakest first. */
export function weakThemes(dashboard: unknown): ThemeResult[] {
  const themes = isObject(dashboard) && isObject(dashboard.themes) ? dashboard.themes : {};
  const found: ThemeResult[] = [];
  for (const [key, value] of Object.entries(themes)) {
    if (!isObject(value) || !isObject(value.results)) continue;
    const { nb, firstWins } = value.results;
    if (typeof nb !== 'number' || typeof firstWins !== 'number' || nb < ENOUGH || key === 'mix') continue;
    found.push({ key, name: themeName(key, typeof value.theme === 'string' ? value.theme : undefined), nb, firstWins });
  }
  // The lowest share first; between equals, the one tried more often.
  return found.sort((a, b) => a.firstWins * b.nb - b.firstWins * a.nb || b.nb - a.nb);
}

/** Among how many of the weakest themes the puzzles are taken, one per day. */
export const AMONG = 3;

/**
 * The angle to ask puzzles for: one of the three weakest themes, a
 * different one each day (`turn`), so that the theme of a puzzle is not
 * known before solving it. `mix` when the dashboard says too little.
 */
export function angleFor(dashboard: unknown, turn = 0): { angle: string; weak: ThemeResult | null } {
  const weakest = weakThemes(dashboard).slice(0, AMONG);
  const weak = weakest[Math.abs(turn) % Math.max(1, weakest.length)];
  return weak ? { angle: weak.key, weak } : { angle: 'mix', weak: null };
}

/** How many puzzles the dashboard counts in all: shown when it has too few. */
export function attempts(dashboard: unknown): number {
  const global = isObject(dashboard) && isObject(dashboard.global) ? dashboard.global : {};
  return typeof global.nb === 'number' ? global.nb : 0;
}
