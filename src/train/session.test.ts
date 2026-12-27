import { describe, expect, it } from 'vitest';

import type { Exercise } from './exercises';
import type { Puzzle } from './puzzles';
import { after, fresh } from './schedule';
import { about, itemsOf, NEW_MAX, planSession, planSize, SESSION_MAX, sessionSentence } from './session';

const exercise = (id: string, over: Partial<Exercise> = {}): Exercise => ({ id, fen: id, best: 'e2e4', bestSan: 'e4', line: ['e4'], played: 'd4', severity: 'mistake', me: 'white', gameId: 'g', ply: 10, opponent: 'x', at: 1000, ...fresh(100), ...over });
const seen = (id: string, due: number, at = 1000): Exercise => ({ ...exercise(id, { at }), ...after(fresh(0), 'wrong', due - 1) });
const puzzles = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}` }) as Puzzle);

describe('the session of today', () => {
  it('puts due errors first, then new ones, then puzzles, up to fifteen', () => {
    const all = [exercise('n1', { at: 5 }), seen('d1', 100), exercise('n2', { at: 9 }), seen('d2', 98), seen('later', 101)];
    const plan = planSession(all, 100);
    expect(plan.due.map((e) => e.id)).toEqual(['d2', 'd1']);
    expect(plan.fresh.map((e) => e.id)).toEqual(['n2', 'n1']);
    expect(plan.puzzles).toBe(SESSION_MAX - 4);
    expect(planSize(plan)).toBe(SESSION_MAX);
    const items = itemsOf(plan, puzzles, 'pin');
    expect(items.map((item) => (item.kind === 'error' ? item.exercise.id : item.puzzle.id))).toEqual(['d2', 'd1', 'n2', 'n1', ...puzzles.slice(0, 11).map((p) => p.id)]);
    expect(items.at(-1)).toMatchObject({ kind: 'puzzle', angle: 'pin' });
  });

  it('never goes over fifteen, and takes few new errors at a time', () => {
    const many = [...Array.from({ length: 30 }, (_, i) => seen(`d${i}`, 100 - i)), ...Array.from({ length: 30 }, (_, i) => exercise(`n${i}`))];
    const full = planSession(many, 100);
    expect(full).toMatchObject({ puzzles: 0 });
    expect(full.due).toHaveLength(SESSION_MAX);
    expect(full.fresh).toHaveLength(0);
    // The longest overdue come first.
    expect(full.due[0]!.id).toBe('d29');
    const fresh = planSession(many.slice(30), 100);
    expect(fresh.fresh).toHaveLength(NEW_MAX);
    expect(fresh.puzzles).toBe(SESSION_MAX - NEW_MAX);
  });

  it('leaves out learned exercises and those not due yet', () => {
    const learned = { ...exercise('l'), tries: 6, learned: true, due: 9_999_999 };
    expect(planSession([learned, seen('later', 105)], 100)).toMatchObject({ due: [], fresh: [], puzzles: SESSION_MAX });
  });

  it('without puzzles it is only my errors, and with fewer puzzles than asked it is shorter', () => {
    const plan = planSession([seen('d1', 100)], 100, false);
    expect(planSize(plan)).toBe(1);
    expect(itemsOf(planSession([seen('d1', 100)], 100), puzzles.slice(0, 3), 'mix')).toHaveLength(4);
  });

  it('says how long it takes and how it went, in plain words', () => {
    expect(about(15)).toBe('circa 10 minuti');
    expect(about(1)).toBe('circa un minuto');
    expect(sessionSentence({ done: 15, right: 12, tomorrow: 3 })).toBe('12 su 15. Tornano domani 3 posizioni.');
    expect(sessionSentence({ done: 15, right: 15, tomorrow: 1 })).toBe('15 su 15. Torna domani 1 posizione.');
    expect(sessionSentence({ done: 4, right: 2, tomorrow: 0 })).toBe('2 su 4. Domani non torna nessuna posizione.');
    expect(sessionSentence({ done: 0, right: 0, tomorrow: 0 })).toBe('Nessuna posizione, per oggi.');
  });
});
