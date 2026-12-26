/**
 * A chess clock as plain data. Times are in milliseconds; `now` is always
 * passed in (from `performance.now()`), so nothing here depends on the real
 * clock and everything can be tested.
 */
import type { Color } from 'chessops/types';
import { opposite } from 'chessops/util';

export interface Clock {
  /** Time each side had at the moment `at`. */
  readonly remaining: Readonly<Record<Color, number>>;
  /** Starting time: the level a time column is full at. */
  readonly initial: number;
  /** Added to a side's time after each of its moves. */
  readonly increment: number;
  /** Whose time is running. Null: the clock is stopped. */
  readonly running: Color | null;
  readonly at: number;
}

export function createClock(initial: number, increment: number, remaining?: Readonly<Record<Color, number>>): Clock {
  return { remaining: remaining ?? { white: initial, black: initial }, initial, increment, running: null, at: 0 };
}

/** Time a side has left right now. Never negative. */
export function timeLeft(clock: Clock, color: Color, now: number): number {
  const spent = clock.running === color ? now - clock.at : 0;
  return Math.max(0, clock.remaining[color] - spent);
}

const settled = (clock: Clock, now: number): Record<Color, number> => ({
  white: timeLeft(clock, 'white', now),
  black: timeLeft(clock, 'black', now),
});

export function startClock(clock: Clock, color: Color, now: number): Clock {
  return { ...clock, remaining: settled(clock, now), running: color, at: now };
}

export function stopClock(clock: Clock, now: number): Clock {
  return { ...clock, remaining: settled(clock, now), running: null, at: now };
}

/** The side whose time is running has moved: it gets its increment and the other side starts. */
export function pressClock(clock: Clock, now: number): Clock {
  const mover = clock.running;
  if (!mover) return clock;
  const remaining = settled(clock, now);
  remaining[mover] += clock.increment;
  return { ...clock, remaining, running: opposite(mover), at: now };
}

/** The side that has run out of time, if any. */
export function flagged(clock: Clock, now: number): Color | null {
  return clock.running && timeLeft(clock, clock.running, now) <= 0 ? clock.running : null;
}

/** Whole seconds shown for a time: 0:00 only when nothing is left. */
const shownSeconds = (ms: number): number => Math.ceil(Math.max(0, ms) / 1000);

/** Milliseconds until the time shown for the running side changes. */
export function untilNextSecond(clock: Clock, now: number): number | null {
  if (!clock.running) return null;
  const left = timeLeft(clock, clock.running, now);
  if (left <= 0) return null;
  const rest = left % 1000;
  return rest === 0 ? 1000 : rest;
}

/** Below this much time the clock also shows tenths of a second. */
export const TENTHS_BELOW = 20_000;

/** Milliseconds until what the clock shows for the running side changes: a second, or a tenth when time is short. */
export function untilNextTick(clock: Clock, now: number): number | null {
  if (!clock.running) return null;
  const left = timeLeft(clock, clock.running, now);
  if (left <= 0) return null;
  if (left > TENTHS_BELOW) return Math.min(untilNextSecond(clock, now) ?? 1000, left - TENTHS_BELOW);
  const rest = left % 100;
  return rest === 0 ? 100 : rest;
}

const two = (n: number): string => String(n).padStart(2, '0');

/** "12:21", "0:07", "1:02:03". */
export function formatClock(ms: number): string {
  const total = shownSeconds(ms);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** The clock of a game: as `formatClock`, with tenths below twenty seconds ("0:07.4"). */
export function formatLiveClock(ms: number): string {
  if (ms >= TENTHS_BELOW) return formatClock(ms);
  const tenths = Math.floor(Math.max(0, ms) / 100);
  return `0:${two(Math.floor(tenths / 10))}.${tenths % 10}`;
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The same time in words, for screen readers: "12 minuti e 21 secondi". */
export function speakClock(ms: number): string {
  const total = shownSeconds(ms);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts = [
    h > 0 ? count(h, 'ora', 'ore') : '',
    m > 0 ? count(m, 'minuto', 'minuti') : '',
    s > 0 || total === 0 ? count(s, 'secondo', 'secondi') : '',
  ].filter(Boolean);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : parts[0]!;
}
