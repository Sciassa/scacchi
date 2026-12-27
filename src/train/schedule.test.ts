import { describe, expect, it } from 'vitest';

import { after, dateOf, dayOf, fresh, inDays, INTERVALS, isDue, NEVER, type Progress } from './schedule';

describe('the calendar of an exercise', () => {
  it('comes back after 1, 3, 7, 16 and 35 days when solved at the first try each time, then is learned', () => {
    let today = 1000;
    let progress: Progress = fresh(today);
    const waits: number[] = [];
    for (let i = 0; i < INTERVALS.length; i++) {
      progress = after(progress, 'right', today);
      waits.push(progress.due - today);
      expect(progress.learned).toBe(false);
      today = progress.due;
    }
    expect(waits).toEqual([1, 3, 7, 16, 35]);
    progress = after(progress, 'right', today);
    expect(progress).toMatchObject({ learned: true, due: NEVER, tries: 6 });
    expect(isDue(progress, today + 10_000)).toBe(false);
  });

  it('starts again from one day after a wrong answer, and then goes on to three', () => {
    let progress = fresh(50);
    for (const day of [50, 51, 54]) progress = after(progress, 'right', day);
    expect(progress.due).toBe(54 + 7);
    progress = after(progress, 'wrong', 61);
    expect(progress.due).toBe(62);
    progress = after(progress, 'right', 62);
    expect(progress.due).toBe(65);
  });

  it('stays where it was after help: the same interval again', () => {
    let progress = fresh(10);
    progress = after(progress, 'right', 10);
    progress = after(progress, 'right', 11);
    expect(progress.due).toBe(14);
    const helped = after(progress, 'helped', 14);
    expect(helped.level).toBe(progress.level);
    expect(helped.due).toBe(14 + 3);
    expect(after(helped, 'right', 17).due).toBe(17 + 7);
    // A new exercise shown with help comes back tomorrow, still new in the calendar.
    expect(after(fresh(10), 'helped', 10)).toMatchObject({ level: 0, due: 11 });
  });

  it('is due from its day on, not before', () => {
    const progress = after(fresh(10), 'right', 10);
    expect(isDue(progress, 10)).toBe(false);
    expect(isDue(progress, 11)).toBe(true);
    expect(isDue(progress, 30)).toBe(true);
    expect(isDue(fresh(10), 10)).toBe(true);
  });
});

describe('days', () => {
  it('are calendar days: one minute before midnight and one after are a day apart', () => {
    expect(dayOf(new Date(2026, 4, 3, 0, 1)) - dayOf(new Date(2026, 4, 2, 23, 59))).toBe(1);
    expect(dayOf(new Date(2026, 4, 2, 0, 0))).toBe(dayOf(new Date(2026, 4, 2, 23, 59, 59)));
  });

  it('stay one apart across the change of the clock, in both directions', () => {
    // Whatever the time zone of the machine: the days around the last Sundays of March and October.
    for (const [month, from] of [[2, 20], [9, 20]] as const) {
      for (let d = from; d < from + 12; d++) {
        expect(dayOf(new Date(2026, month, d + 1, 12)) - dayOf(new Date(2026, month, d, 12))).toBe(1);
        expect(dayOf(new Date(2026, month, d + 1, 0, 30)) - dayOf(new Date(2026, month, d, 23, 30))).toBe(1);
        // An hour that does not exist, or exists twice, still belongs to its date.
        expect(dayOf(new Date(2026, month, d, 2, 30))).toBe(dayOf(new Date(2026, month, d, 12)));
      }
    }
  });

  it('turn back into the same local date', () => {
    const day = dayOf(new Date(2026, 9, 25, 15));
    const date = dateOf(day);
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2026, 9, 25, 0]);
    expect(dayOf(date)).toBe(day);
  });

  it('are said in words', () => {
    expect(inDays(10, 10)).toBe('oggi');
    expect(inDays(11, 10)).toBe('domani');
    expect(inDays(17, 10)).toBe('tra 7 giorni');
  });
});
