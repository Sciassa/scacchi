import { describe, expect, it } from 'vitest';

import { afterLine, isMine, nextDue, planDrill } from './drill';
import { allLines, asks, changed, changes, CHAPTERS_MAX, continuations, holds, lineOf, movesText, pgnOf, planWrite, readStudy, studyName, written, type Chapter } from './repertoire';
import { NEVER } from '../train/schedule';

const chapter = (id: string, name: string, moves: string): string =>
  [`[Event "Scacchi: repertorio Bianco: ${name}"]`, '[Result "*"]', '[Variant "Standard"]', `[ChapterName "${name}"]`, `[ChapterURL "https://lichess.org/study/AbCdEfGh/${id}"]`, '', `${moves} *`].join('\n');

const italian = lineOf(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'])!;
const spanish = lineOf(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'])!;

describe('readStudy', () => {
  it('reads the chapters of a study exported by Lichess, with their ids', () => {
    const study = readStudy([chapter('chap0001', 'Italiana', '1. e4 e5 2. Nf3 Nc6 3. Bc4'), chapter('chap0002', 'Vuoto', '')].join('\n\n\n'));
    expect(study.map((c) => [c.id, c.name, c.lines.length])).toEqual([
      ['chap0001', 'Italiana', 1],
      ['chap0002', 'Vuoto', 0],
    ]);
    expect(study[0]!.lines[0]).toEqual(italian);
  });

  it('turns variations into lines, and skips comments', () => {
    const [read] = readStudy(chapter('chap0001', 'Aperta', '1. e4 e5 (1... c5 2. Nf3 { la Siciliana } d6) 2. Nf3 Nc6 3. Bc4 (3. Bb5 a6) 3... Bc5'));
    expect(read!.lines.map((line) => line.id).sort()).toEqual(['e2e4 c7c5 g1f3 d7d6', 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5'].sort());
  });

  it('stops a line at a move that is not legal, and keeps a chapter from another position without lines', () => {
    expect(readStudy(chapter('chap0001', 'Rotta', '1. e4 e5 2. Ke3'))[0]!.lines.map((l) => l.id)).toEqual(['e2e4 e7e5']);
    const other = chapter('chap0002', 'Finale', '1. Kd2').replace('[Variant', '[FEN "8/8/8/8/8/3k4/8/3K4 w - - 0 1"]\n[SetUp "1"]\n[Variant');
    expect(readStudy(other)[0]).toMatchObject({ id: 'chap0002', lines: [] });
  });
});

describe('what the repertoire knows', () => {
  const lines = [italian, spanish, lineOf(['d2d4', 'd7d5'])!];

  it('holds a way that is a line or the beginning of one', () => {
    expect(holds(lines, ['e2e4', 'e7e5'])).toBe(true);
    expect(holds(lines, ['e2e4', 'c7c5'])).toBe(false);
    expect(holds(lines, [...italian.ucis, 'f8c5'])).toBe(false);
  });

  it('lists the moves it has after a way, each once', () => {
    expect(continuations(lines, [])).toEqual(['e2e4', 'd2d4']);
    expect(continuations(lines, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])).toEqual(['f1c4', 'f1b5']);
    expect(continuations(lines, ['c2c4'])).toEqual([]);
  });

  it('writes the moves as a PGN and reads them in Italian', () => {
    expect(pgnOf(italian.sans)).toBe('1. e4 e5 2. Nf3 Nc6 3. Bc4 *');
    expect(pgnOf([])).toBe('*');
    expect(movesText(italian.sans)).toBe('1. e4 e5 2. Cf3 Cc6 3. Ac4');
    expect(movesText(italian.sans, 3)).toBe('2… Cc6 3. Ac4');
  });

  it('names the study of a colour', () => {
    expect(studyName('white')).toBe('Scacchi: repertorio Bianco');
    expect(studyName('black')).toBe('Scacchi: repertorio Nero');
  });
});

describe('planWrite', () => {
  const first: Chapter = { id: 'chap0000', name: 'Chapter 1', lines: [] };
  const short: Chapter = { id: 'chap0001', name: 'Italiana', lines: [lineOf(['e2e4', 'e7e5', 'g1f3'])!] };
  const tree: Chapter = { id: 'chap0002', name: 'Con varianti', lines: [lineOf(['d2d4', 'd7d5'])!, lineOf(['d2d4', 'g8f6'])!] };

  it('writes nothing when the way is already there', () => {
    expect(planWrite([short], lineOf(['e2e4', 'e7e5'])!, 'x')).toEqual({ kind: 'already' });
  });

  it('uses the empty first chapter of a new study', () => {
    expect(planWrite([first], italian, 'Italiana')).toEqual({ kind: 'extend', chapterId: 'chap0000', pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 *' });
  });

  it('makes a line longer in its own chapter, the longest one that begins it', () => {
    const shorter: Chapter = { id: 'chap0009', name: 'e4', lines: [lineOf(['e2e4'])!] };
    expect(planWrite([first, shorter, short], italian, 'Italiana')).toMatchObject({ kind: 'extend', chapterId: 'chap0001' });
  });

  it('never rewrites a chapter with variations: a new chapter instead', () => {
    expect(planWrite([tree], lineOf(['d2d4', 'd7d5', 'c2c4'])!, 'Gambetto di donna')).toEqual({ kind: 'add', name: 'Gambetto di donna', pgn: '1. d4 d5 2. c4 *' });
  });

  it('says when there is no room for a new chapter, but can still make a line longer', () => {
    const full = Array.from({ length: CHAPTERS_MAX }, (_, i): Chapter => ({ id: `c${String(i).padStart(7, '0')}`, name: `n${i}`, lines: [i === 0 ? short.lines[0]! : lineOf(['d2d4'])!] }));
    expect(planWrite(full, lineOf(['c2c4'])!, 'Inglese')).toEqual({ kind: 'full' });
    expect(planWrite(full, italian, 'Italiana')).toMatchObject({ kind: 'extend' });
  });

  it('gives the copy of the study as it will read', () => {
    const write = planWrite([tree], italian, 'Italiana');
    expect(written([tree], write, italian, 'chapNEW1').map((c) => c.id)).toEqual(['chap0002', 'chapNEW1']);
    const longer = planWrite([short], italian, 'Italiana');
    expect(allLines(written([short], longer, italian, '')).map((l) => l.id)).toEqual([italian.id]);
  });
});

describe('changes', () => {
  it('says what is new on Lichess and what is no longer there', () => {
    const copy: Chapter[] = [{ id: 'a', name: 'a', lines: [italian] }];
    const study: Chapter[] = [{ id: 'a', name: 'a', lines: [spanish] }];
    const change = changes(copy, study);
    expect(change.added.map((l) => l.id)).toEqual([spanish.id]);
    expect(change.gone.map((l) => l.id)).toEqual([italian.id]);
    expect(changed(change)).toBe(true);
    expect(changed(changes(copy, [{ id: 'other', name: 'renamed', lines: [italian] }]))).toBe(false);
  });
});

describe('the drill', () => {
  const lines = [italian, spanish, lineOf(['e2e4'])!];

  it('asks only where there is a move of mine', () => {
    expect(asks(lineOf(['e2e4'])!, 'white')).toBe(true);
    expect(asks(lineOf(['e2e4'])!, 'black')).toBe(false);
    expect([0, 1, 2].map((ply) => isMine(ply, 'white'))).toEqual([true, false, true]);
    expect([0, 1, 2].map((ply) => isMine(ply, 'black'))).toEqual([false, true, false]);
  });

  it('leaves alone a line known at the first meeting', () => {
    expect(afterLine(undefined, 'right', 100)).toEqual({ level: 5, due: NEVER, learned: true, tries: 1 });
  });

  it('brings back a line I got wrong after 1, 3, 7, 16 and 35 days', () => {
    let p = afterLine(undefined, 'wrong', 100);
    expect(p).toMatchObject({ due: 101, learned: false });
    const days: number[] = [];
    let today = p.due;
    for (let i = 0; i < 5 && !p.learned; i++) {
      p = afterLine(p, 'right', today);
      days.push(p.due - today);
      today = p.due;
    }
    expect(days.slice(0, 4)).toEqual([3, 7, 16, 35]);
    expect(afterLine(p, 'right', today).learned).toBe(true);
  });

  it('plans the wrong ones that are due, then the ones never met', () => {
    const progress = { [italian.id]: afterLine(undefined, 'wrong', 99), [spanish.id]: afterLine(undefined, 'right', 99) };
    expect(planDrill(lines, progress, 'white', 100).lines.map((l) => l.id)).toEqual([italian.id, 'e2e4']);
    expect(planDrill(lines, progress, 'white', 99).lines.map((l) => l.id)).toEqual(['e2e4']);
    expect(planDrill(lines, progress, 'black', 100).lines.map((l) => l.id)).toEqual([italian.id]);
    expect(planDrill(lines, progress, 'white', 100, true).lines).toHaveLength(3);
    expect(nextDue(lines, progress, 99)).toBe(100);
    expect(nextDue(lines, progress, 100)).toBeNull();
  });
});

describe('the address', async () => {
  const { cleanPath, pathOf, placeOf, restOf, positionAt } = await import('./route');

  it('reads the side and the moves, and writes them back', () => {
    expect(placeOf([])).toEqual({ mode: 'ways', color: 'white', path: [] });
    expect(placeOf(['nero', 'e2e4-c7c5'])).toEqual({ mode: 'ways', color: 'black', path: ['e2e4', 'c7c5'] });
    expect(placeOf(['repertorio', 'nero'])).toEqual({ mode: 'drill', color: 'black', path: [] });
    expect(restOf('white', [])).toEqual([]);
    expect(restOf('black', [])).toEqual(['nero']);
    expect(restOf('white', ['e2e4', 'c7c5'])).toEqual(['bianco', 'e2e4-c7c5']);
  });

  it('stops at a move that is not legal, and writes castling as Lichess does', () => {
    expect(cleanPath(['e2e4', 'e7e5', 'e4e5', 'g1f3'])).toEqual(['e2e4', 'e7e5']);
    const castled = cleanPath(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1g1']);
    expect(castled.at(-1)).toBe('e1h1');
    expect(positionAt(castled).fen.startsWith('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq')).toBe(true);
  });

  it('turns the first moves of a game into an address: from Rivedi to the opening', () => {
    const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6'];
    expect(pathOf(sans, 3)).toEqual(['e2e4', 'e7e5', 'g1f3']);
    expect(pathOf(sans, 7)).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1h1']);
    expect(pathOf(sans, 0)).toEqual([]);
    expect(pathOf(sans, 99)).toHaveLength(8);
    expect(pathOf(['e4', 'Qh7'], 5)).toEqual(['e2e4']);
    // The address made from it is read back the same.
    expect(placeOf(restOf('black', pathOf(sans, 7))).path).toEqual(pathOf(sans, 7));
  });
});
