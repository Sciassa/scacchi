import { describe, expect, it } from 'vitest';

import type { Exercise } from '../train/exercises';
import { backupName, further, makeBackup, mergeCalendar, readBackup } from './backup';

const exercise = (id: string, over: Partial<Exercise> = {}): Exercise => ({
  id,
  fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
  best: 'g8f6',
  bestSan: 'Nf6',
  line: ['Nf6', 'd3'],
  played: 'h6',
  severity: 'mistake',
  me: 'black',
  gameId: 'abcd1234',
  ply: 5,
  opponent: 'rivale',
  at: 1_790_000_000_000,
  level: 1,
  due: 20_900,
  learned: false,
  tries: 2,
  ...over,
});

describe('the file of "I miei dati"', () => {
  it('comes back as it was written', () => {
    const backup = makeBackup('tu', 1_798_000_000_000, [exercise('a'), exercise('b', { last: 20_899 })], {
      white: { 'e2e4-e7e5': { level: 2, due: 20_910, learned: false, tries: 3 } },
      black: {},
    });
    expect(readBackup(JSON.stringify(backup))).toEqual(backup);
  });

  it('is not taken for one when it is something else', () => {
    expect(readBackup('')).toBeNull();
    expect(readBackup('not json')).toBeNull();
    expect(readBackup('[]')).toBeNull();
    expect(readBackup(JSON.stringify({ kind: 'other', version: 1, owner: 'tu' }))).toBeNull();
    expect(readBackup(JSON.stringify({ kind: 'scacchi-dati', version: 2, owner: 'tu' }))).toBeNull();
    expect(readBackup(JSON.stringify({ kind: 'scacchi-dati', version: 1 }))).toBeNull();
  });

  it('leaves out rows that are not exercises, and keeps the others', () => {
    const backup = makeBackup('tu', 1, [exercise('a')], { white: {}, black: {} });
    const text = JSON.stringify({
      ...backup,
      exercises: [
        exercise('a'),
        { ...exercise('b'), tries: -1 },
        { ...exercise('c'), severity: 'brilliant' },
        { ...exercise('d'), line: 'Nf6' },
        { ...exercise('e'), fen: 7 },
        null,
        'x',
      ],
      repertoire: { white: { good: { level: 1, due: 5, learned: false, tries: 1 }, bad: { level: 'x' } }, black: 'nothing' },
    });
    const read = readBackup(text)!;
    expect(read.exercises.map((row) => row.id)).toEqual(['a']);
    expect(Object.keys(read.repertoire.white)).toEqual(['good']);
    expect(read.repertoire.black).toEqual({});
  });

  it('carries nothing that is not an exercise: unknown fields are dropped', () => {
    const text = JSON.stringify({ ...makeBackup('tu', 1, [], { white: {}, black: {} }), exercises: [{ ...exercise('a'), token: 'secret', html: '<b>' }] });
    const [row] = readBackup(text)!.exercises;
    expect(row).toEqual(exercise('a'));
  });

  it('of two places in the calendar keeps the one tried more', () => {
    const early = { level: 0, due: 10, learned: false, tries: 1 };
    const late = { level: 3, due: 40, learned: false, tries: 4 };
    expect(further(undefined, early)).toBe(true);
    expect(further(early, late)).toBe(true);
    expect(further(late, early)).toBe(false);
    expect(further(late, late)).toBe(false);
    expect(mergeCalendar({ a: late, b: early }, { a: early, b: late, c: early })).toEqual({ merged: { a: late, b: late, c: early }, taken: 2 });
  });

  it('names the file after its owner and the day', () => {
    expect(backupName('Tu_96', new Date(2026, 11, 27, 9).getTime())).toBe('scacchi-dati-Tu_96-2026-12-27.json');
    expect(backupName('../x', new Date(2027, 0, 3).getTime())).toBe('scacchi-dati-x-2027-01-03.json');
  });
});
