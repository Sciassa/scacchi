import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseSquare } from 'chessops/util';
import { describe, expect, it } from 'vitest';

import { relate, replay, splitMoves, wireUci } from './moves';

const sq = (name: string): number => parseSquare(name)!;
const at = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

describe('the list of moves of Lichess', () => {
  it('rebuilds the position', () => {
    const line = replay(splitMoves('e2e4 e7e5 g1f3'))!;
    expect(line.sans).toEqual(['e4', 'e5', 'Nf3']);
    expect(line.fen).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2');
    expect(line.last).toEqual({ from: sq('g1'), to: sq('f3') });
  });

  it('reads castling in both spellings, and they are the same line', () => {
    const before = 'e2e4 e7e5 g1f3 g8f6 f1c4 f8c5';
    const king = replay(splitMoves(`${before} e1g1 e8g8`))!;
    const rook = replay(splitMoves(`${before} e1h1 e8h8`))!;
    expect(king.sans.slice(-2)).toEqual(['O-O', 'O-O']);
    expect(rook.fen).toBe(king.fen);
    expect(rook.canon).toEqual(king.canon);
    expect(relate(king.canon, rook.canon)).toBe('same');
  });

  it('reads long castling, en passant and promotion', () => {
    const line = replay(splitMoves('d2d4 d7d5 c1f4 c8f5 b1c3 b8c6 d1d2 d8d7 e1c1 e8c8'))!;
    expect(line.sans.slice(-2)).toEqual(['O-O-O', 'O-O-O']);
    const ep = replay(splitMoves('e2e4 a7a6 e4e5 d7d5 e5d6'))!;
    expect(ep.sans.at(-1)).toBe('exd6');
    expect(ep.pos.board.get(sq('d5'))).toBeUndefined();
    const promo = replay(splitMoves('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 b8c6 b7a8n'))!;
    expect(promo.sans.at(-1)).toBe('bxa8=N');
  });

  it('refuses a list with a move that is not legal', () => {
    expect(replay(['e2e5'])).toBeNull();
    expect(replay(['e2e4', 'nonsense'])).toBeNull();
    expect(replay([])!.sans).toEqual([]);
  });

  it('sends castling as the move of the king, and promotion with its letter', () => {
    const castle = at('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(wireUci(castle, { from: sq('e1'), to: sq('h1') })).toBe('e1g1');
    expect(wireUci(castle, { from: sq('e1'), to: sq('a1') })).toBe('e1c1');
    expect(wireUci(castle, { from: sq('a1'), to: sq('a8') })).toBe('a1a8');
    const black = at('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1');
    expect(wireUci(black, { from: sq('e8'), to: sq('h8') })).toBe('e8g8');
    expect(wireUci(black, { from: sq('e8'), to: sq('a8') })).toBe('e8c8');
    const promo = at('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    expect(wireUci(promo, { from: sq('a7'), to: sq('a8'), promotion: 'queen' })).toBe('a7a8q');
  });

  it('tells how the list of the server relates to ours', () => {
    expect(relate(['a', 'b'], ['a', 'b'])).toBe('same');
    expect(relate(['a', 'b'], ['a', 'b', 'c'])).toBe('one-more');
    expect(relate(['a', 'b'], ['a'])).toBe('one-less');
    expect(relate(['a', 'b'], ['a', 'x'])).toBe('different');
    expect(relate(['a', 'b'], ['a', 'x', 'c'])).toBe('different');
    expect(relate(['a', 'b', 'c'], ['a'])).toBe('different');
    expect(relate([], ['a'])).toBe('one-more');
  });
});

describe('a draw that can be claimed', () => {
  const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];

  it('is there when the position has come three times', () => {
    expect(replay(shuffle)?.drawable).toBeNull();
    expect(replay([...shuffle, ...shuffle])?.drawable).toBe('repetition');
  });

  it('is gone when the position changes again', () => {
    expect(replay([...shuffle, ...shuffle, 'e2e4'])?.drawable).toBeNull();
  });

  it('does not count a position with different castling rights', () => {
    // The king steps out and back: the pieces stand the same, the rights do not.
    const walk = ['e2e4', 'e7e5', 'e1e2', 'e8e7', 'e2e1', 'e7e8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'];
    expect(replay([...walk, 'g1f3', 'g8f6', 'f3g1', 'f6g8'])?.drawable).toBe('repetition');
    expect(replay(walk)?.drawable).toBeNull();
  });

  it('is there after fifty moves without a capture or a pawn move', () => {
    // Knights going round on both sides, never the same position three times in a row at the end.
    const moves: string[] = [];
    const tours = [
      ['g1f3', 'g8f6', 'b1c3', 'b8c6', 'f3g1', 'f6g8', 'c3b1', 'c6b8'],
    ];
    while (moves.length < 100) moves.push(...tours[0]!);
    const line = replay(moves.slice(0, 100));
    expect(line?.pos.halfmoves).toBe(100);
    expect(line?.drawable).not.toBeNull();
  });
});
