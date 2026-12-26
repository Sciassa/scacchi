import { describe, expect, it } from 'vitest';

import {
  createClock,
  flagged,
  formatClock,
  formatLiveClock,
  pressClock,
  speakClock,
  startClock,
  stopClock,
  timeLeft,
  untilNextSecond,
  untilNextTick,
} from './clock';

const MIN = 60_000;

describe('clock', () => {
  it('does not run until it is started', () => {
    const clock = createClock(15 * MIN, 10_000);
    expect(timeLeft(clock, 'white', 99_999)).toBe(15 * MIN);
    expect(untilNextSecond(clock, 5)).toBeNull();
  });

  it('runs only for the side to move', () => {
    const clock = startClock(createClock(15 * MIN, 10_000), 'white', 1000);
    expect(timeLeft(clock, 'white', 4000)).toBe(15 * MIN - 3000);
    expect(timeLeft(clock, 'black', 4000)).toBe(15 * MIN);
  });

  it('gives the increment to the side that moved and starts the other', () => {
    let clock = startClock(createClock(15 * MIN, 10_000), 'white', 0);
    clock = pressClock(clock, 4000);
    expect(clock.running).toBe('black');
    expect(timeLeft(clock, 'white', 9000)).toBe(15 * MIN - 4000 + 10_000);
    expect(timeLeft(clock, 'black', 9000)).toBe(15 * MIN - 5000);
  });

  it('keeps the times when it stops', () => {
    const clock = stopClock(startClock(createClock(MIN, 0), 'black', 0), 20_000);
    expect(clock.running).toBeNull();
    expect(timeLeft(clock, 'black', 90_000)).toBe(40_000);
  });

  it('never goes below zero, and says who ran out of time', () => {
    const clock = startClock(createClock(5000, 0), 'white', 0);
    expect(flagged(clock, 4999)).toBeNull();
    expect(flagged(clock, 5000)).toBe('white');
    expect(timeLeft(clock, 'white', 60_000)).toBe(0);
  });

  it('knows when the shown second changes', () => {
    const clock = startClock(createClock(10_000, 0, { white: 9_300, black: 10_000 }), 'white', 0);
    expect(untilNextSecond(clock, 0)).toBe(300);
    expect(untilNextSecond(clock, 300)).toBe(1000);
    expect(untilNextSecond(clock, 9_300)).toBeNull();
  });
});

describe('formatClock', () => {
  it('writes minutes and seconds, and hours when there are any', () => {
    expect(formatClock(12 * MIN + 21_000)).toBe('12:21');
    expect(formatClock(7_000)).toBe('0:07');
    expect(formatClock(62 * MIN + 3_000)).toBe('1:02:03');
    expect(formatClock(0)).toBe('0:00');
  });

  it('shows 0:00 only when nothing is left', () => {
    expect(formatClock(1)).toBe('0:01');
    expect(formatClock(-50)).toBe('0:00');
  });
});

describe('the clock of a game', () => {
  it('shows tenths below twenty seconds, and never goes below zero', () => {
    expect(formatLiveClock(10 * MIN)).toBe('10:00');
    expect(formatLiveClock(20_000)).toBe('0:20');
    expect(formatLiveClock(19_999)).toBe('0:19.9');
    expect(formatLiveClock(7_449)).toBe('0:07.4');
    expect(formatLiveClock(99)).toBe('0:00.0');
    expect(formatLiveClock(0)).toBe('0:00.0');
    expect(formatLiveClock(-300)).toBe('0:00.0');
  });

  it('ticks every second, then every tenth', () => {
    const clock = startClock(createClock(30_000, 0), 'white', 0);
    expect(untilNextTick(clock, 0)).toBe(1000);
    expect(untilNextTick(clock, 9_700)).toBe(300);
    // The last second before the tenths ends exactly where they start.
    expect(untilNextTick(clock, 9_999)).toBe(1);
    expect(untilNextTick(clock, 10_000)).toBe(100);
    expect(untilNextTick(clock, 10_030)).toBe(70);
    expect(untilNextTick(clock, 30_000)).toBeNull();
    expect(untilNextTick(stopClock(clock, 5), 5)).toBeNull();
  });
});

describe('speakClock', () => {
  it('reads the time in Italian', () => {
    expect(speakClock(12 * MIN + 21_000)).toBe('12 minuti e 21 secondi');
    expect(speakClock(MIN)).toBe('1 minuto');
    expect(speakClock(1_000)).toBe('1 secondo');
    expect(speakClock(0)).toBe('0 secondi');
    expect(speakClock(3_600_000 + MIN + 1_000)).toBe('1 ora, 1 minuto e 1 secondo');
  });
});
