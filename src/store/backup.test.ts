import { describe, expect, it } from 'vitest';

import type { Exercise } from '../train/exercises';
import { emptyShelf, setProgress, setStatus, toggleStar } from '../openings/shelf';
import { backupName, further, makeBackup, readBackup } from './backup';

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
    let shelf = setProgress(emptyShelf(), 'white', 'e2e4 e7e5', { level: 2, due: 20_910, learned: false, tries: 3 });
    shelf = setStatus(toggleStar(shelf, 'Ruy Lopez'), 'Ruy Lopez', 'doing');
    const backup = makeBackup('tu', 1_798_000_000_000, [exercise('a'), exercise('b', { last: 20_899 })], shelf);
    expect(backup.version).toBe(2);
    expect(readBackup(JSON.stringify(backup))).toEqual(backup);
  });

  it('a file of before (version 1) is still read: its calendar of the repertoire becomes the calendar of the shelf', () => {
    const old = {
      kind: 'scacchi-dati',
      version: 1,
      owner: 'tu',
      at: 5,
      exercises: [exercise('a')],
      repertoire: { white: { 'e2e4 e7e5 g1f3': { level: 1, due: 5, learned: false, tries: 1 }, 'not moves': { level: 1, due: 5, learned: false, tries: 1 } }, black: 'nothing' },
    };
    const read = readBackup(JSON.stringify(old))!;
    expect(read.version).toBe(2);
    expect(read.exercises.map((row) => row.id)).toEqual(['a']);
    expect(read.shelf).toEqual({ ...emptyShelf(), progress: { white: { 'e2e4 e7e5 g1f3': { level: 1, due: 5, learned: false, tries: 1 } }, black: {} } });
  });

  it('is not taken for one when it is something else', () => {
    expect(readBackup('')).toBeNull();
    expect(readBackup('not json')).toBeNull();
    expect(readBackup('[]')).toBeNull();
    expect(readBackup(JSON.stringify({ kind: 'other', version: 1, owner: 'tu' }))).toBeNull();
    expect(readBackup(JSON.stringify({ kind: 'scacchi-dati', version: 3, owner: 'tu' }))).toBeNull();
    expect(readBackup(JSON.stringify({ kind: 'scacchi-dati', version: 1 }))).toBeNull();
  });

  it('carries my favourite clocks, four at most and only real ones', () => {
    const backup = makeBackup('tu', 1, [], emptyShelf(), ['10+0', '20+10', '3+2']);
    expect(readBackup(JSON.stringify(backup))?.favourites).toEqual(['10+0', '20+10', '3+2']);
    const odd = { ...backup, favourites: ['10+0', '10+0', 'x', 7, '0+0', '181+0', '5+5', '30+0', '15+10', '8+0'] };
    expect(readBackup(JSON.stringify(odd))?.favourites).toEqual(['10+0', '5+5', '30+0', '15+10']);
    // No favourites at all is a choice too, and travels.
    expect(readBackup(JSON.stringify(makeBackup('tu', 1, [], emptyShelf(), [])))?.favourites).toEqual([]);
  });

  it('carries the colours chosen for the pieces, and nothing for «Classico»', () => {
    const backup = makeBackup('tu', 1, [], emptyShelf(), ['10+0'], { light: '#f4e4da', dark: '#5f1a28' });
    expect(readBackup(JSON.stringify(backup))?.pieces).toEqual({ light: '#f4e4da', dark: '#5f1a28' });
    expect('pieces' in makeBackup('tu', 1, [], emptyShelf(), ['10+0'], null)).toBe(false);
    expect(readBackup(JSON.stringify(makeBackup('tu', 1, [], emptyShelf())))?.pieces).toBeUndefined();
    // A file is never trusted: half a pair is no pair, and a tone that is wrong is put right.
    expect(readBackup(JSON.stringify({ ...backup, pieces: { light: '#f4e4da' } }))?.pieces).toBeUndefined();
    expect(readBackup(JSON.stringify({ ...backup, pieces: 'bordeaux' }))?.pieces).toBeUndefined();
    const wrong = readBackup(JSON.stringify({ ...backup, pieces: { light: '#101010', dark: '#fafafa' } }))?.pieces;
    expect(wrong && wrong.light !== '#101010' && wrong.dark !== '#fafafa').toBe(true);
  });

  it('a file written before the favourites existed is read as it was', () => {
    const backup = makeBackup('tu', 1, [exercise('a')], emptyShelf());
    expect('favourites' in backup).toBe(false);
    const read = readBackup(JSON.stringify(backup));
    expect(read?.exercises).toHaveLength(1);
    expect(read?.favourites).toBeUndefined();
  });

  it('leaves out rows that are not exercises, and keeps the others', () => {
    const backup = makeBackup('tu', 1, [exercise('a')], emptyShelf());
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
      shelf: { stars: ['Ruy Lopez', 7], progress: { white: { 'e2e4 e7e5': { level: 1, due: 5, learned: false, tries: 1 }, d2d4: { level: 'x' } }, black: 'nothing' } },
    });
    const read = readBackup(text)!;
    expect(read.exercises.map((row) => row.id)).toEqual(['a']);
    expect(read.shelf.stars).toEqual(['Ruy Lopez']);
    expect(Object.keys(read.shelf.progress.white)).toEqual(['e2e4 e7e5']);
    expect(read.shelf.progress.black).toEqual({});
  });

  it('carries nothing that is not an exercise: unknown fields are dropped', () => {
    const text = JSON.stringify({ ...makeBackup('tu', 1, [], emptyShelf()), exercises: [{ ...exercise('a'), token: 'secret', html: '<b>' }] });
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
  });

  it('names the file after its owner and the day', () => {
    expect(backupName('Tu_96', new Date(2026, 11, 27, 9).getTime())).toBe('scacchi-dati-Tu_96-2026-12-27.json');
    expect(backupName('../x', new Date(2027, 0, 3).getTime())).toBe('scacchi-dati-x-2027-01-03.json');
  });
});
