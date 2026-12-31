import { INITIAL_FEN } from 'chessops/fen';
import { describe, expect, it } from 'vitest';

import { EMPTY, firstPly, FRESH, fromItalian, overAt, pgnOf, played, read, sanitize, stepsOf, type Line } from './line';

const line = (...ucis: string[]): Line => ({ start: INITIAL_FEN, ucis });
const move = (l: Line, i: number) => stepsOf(l)[i]!.move;

describe('the line on the free board', () => {
  it('replays the moves by the rules, for both sides, and stops at one that is not legal', () => {
    const steps = stepsOf(line('e2e4', 'e7e5', 'g1f3', 'b8c6'));
    expect(steps.map((step) => step.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(steps[1]!.fenBefore).toBe(steps[0]!.fen);
    expect(stepsOf(line('e2e4', 'e2e4', 'g1f3')).length).toBe(1);
    expect(stepsOf({ start: 'not a position', ucis: ['e2e4'] })).toEqual([]);
  });

  it('castling is the king onto its own rook, as everywhere in the app', () => {
    const castled = stepsOf(line('e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1h1'));
    expect(castled.at(-1)!.san).toBe('O-O');
  });

  it('the move the line already has only goes on; another one cuts what followed', () => {
    const base = line('e2e4', 'e7e5', 'g1f3');
    const same = played(base, 1, move(base, 1));
    expect(same).toEqual({ line: base, at: 2 });
    const other = played(base, 1, move(line('e2e4', 'c7c5'), 1));
    expect(other.line.ucis).toEqual(['e2e4', 'c7c5']);
    expect(other.at).toBe(2);
    // At the end of the line a move is simply added.
    expect(played(base, 3, move(line('e2e4', 'e7e5', 'g1f3', 'b8c6'), 3)).line.ucis).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6']);
  });

  it('says when the game is over, by the rules', () => {
    expect(overAt(INITIAL_FEN)).toBe('');
    expect(overAt(stepsOf(line('f2f3', 'e7e5', 'g2g4', 'd8h4')).at(-1)!.fen)).toBe('Scacco matto.');
    expect(overAt('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBe('Stallo: patta.');
    expect(overAt('7k/8/6K1/8/8/8/8/8 w - - 0 1')).toBe('Patta: nessuno può dare matto.');
  });
});

describe('a position or a game, pasted', () => {
  it('reads a FEN, also without its last fields', () => {
    const whole = read('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3');
    expect(whole).toMatchObject({ moves: 0, line: { start: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', ucis: [] } });
    expect(read('8/8/8/4k3/8/8/4P3/4K3')).toMatchObject({ line: { start: '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1' } });
  });

  it('refuses a position the rules do not allow, and says so', () => {
    // Two white kings.
    expect(read('8/8/8/4k3/8/8/4K3/4K3 w - - 0 1')).toEqual({ error: 'Questa posizione non è possibile secondo le regole.' });
    expect(read('   ')).toEqual({ error: 'Qui non c’è niente da leggere.' });
    expect(read('ciao a tutti')).toHaveProperty('error');
  });

  it('reads a PGN with its headers and comments, and a bare list of moves', () => {
    const pgn = '[Event "Paris"]\n[White "Morphy"]\n\n1. e4 e5 2. Nf3 {the knight} d6 3. d4 Bg4 1-0';
    expect(read(pgn)).toMatchObject({ moves: 6, line: { start: INITIAL_FEN, ucis: ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'd2d4', 'c8g4'] } });
    expect(read('e4 e5 Nf3')).toMatchObject({ moves: 3 });
  });

  it('reads Italian notation too: the knight is C, the king is R', () => {
    expect(fromItalian('1. e4 e5 2. Cf3 Cc6 3. Ac4 Ac5 4. O-O Re7')).toBe('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Ke7');
    expect(fromItalian('7. e8=D+ Txe8')).toBe('7. e8=Q+ Rxe8');
    expect(read('1. e4 e5 2. Cf3 Cc6 3. Ac4 Ac5 4. O-O Re7')).toMatchObject({ moves: 8 });
    // English notation is left alone: there «Re1» is a rook.
    expect(read('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. Re1')).toMatchObject({ moves: 9 });
  });

  it('a game is read as far as its moves are legal', () => {
    expect(read('1. e4 e5 2. Nf3 Nf3 3. d4')).toMatchObject({ moves: 3 });
    expect(read('1. Ke2')).toEqual({ error: 'Non riconosco la prima mossa: «Ke2».' });
  });

  it('a game that starts from a position keeps it', () => {
    const pgn = '[SetUp "1"]\n[FEN "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1"]\n\n1. Kd2 Kd4';
    expect(read(pgn)).toMatchObject({ moves: 2, line: { start: '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1' } });
  });
});

describe('the line as a PGN', () => {
  it('writes the numbers of the moves, and reads itself back', () => {
    const game = line('e2e4', 'e7e5', 'g1f3');
    expect(pgnOf(game)).toBe('1. e4 e5 2. Nf3');
    expect(read(pgnOf(game))).toMatchObject({ line: game });
    expect(pgnOf(EMPTY)).toBe('*');
  });

  it('from a position where Black moves it starts with the three dots, and carries the position', () => {
    const start = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 3 3';
    const game: Line = { start, ucis: ['g8f6', 'f1c4'] };
    expect(pgnOf(game)).toBe(`[SetUp "1"]\n[FEN "${start}"]\n\n3... Nf6 4. Bc4`);
    expect(read(pgnOf(game))).toMatchObject({ line: game });
    expect(firstPly(start)).toBe(5);
    expect(firstPly(INITIAL_FEN)).toBe(0);
  });
});

describe('what is kept between two visits', () => {
  it('comes back as it was', () => {
    const kept = { line: line('e2e4', 'e7e5'), at: 1, orientation: 'black', engine: false };
    expect(sanitize(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  });

  it('anything broken is a fresh board, and a line is kept as far as it replays', () => {
    for (const raw of [null, 'x', {}, { line: { start: 'nonsense', ucis: [] } }, { line: { start: INITIAL_FEN } }]) expect(sanitize(raw)).toEqual(FRESH);
    expect(sanitize({ line: { start: INITIAL_FEN, ucis: ['e2e4', 'e2e4', 7] }, at: 9 })).toEqual({ line: line('e2e4'), at: 1, orientation: 'white', engine: true });
  });
});
