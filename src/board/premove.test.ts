import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSquare, parseSquare } from 'chessops/util';
import { describe, expect, it } from 'vitest';

import { premoveSquares } from './premove';

const from = (fen: string, square: string): string[] =>
  premoveSquares(Chess.fromSetup(parseFen(fen).unwrap()).unwrap().board, parseSquare(square)!)
    .map(makeSquare)
    .sort();

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('squares offered for a premove', () => {
  it('offers a pawn its advances and both captures, whatever stands there', () => {
    expect(from(START, 'e2')).toEqual(['d3', 'e3', 'e4', 'f3']);
    expect(from(START, 'e7')).toEqual(['d6', 'e5', 'e6', 'f6']);
    expect(from(START, 'a2')).toEqual(['a3', 'a4', 'b3']);
  });

  it('lets pieces through whatever is in their way: nothing is revealed', () => {
    expect(from(START, 'a1')).toHaveLength(14);
    expect(from(START, 'c1')).toEqual(['a3', 'b2', 'd2', 'e3', 'f4', 'g5', 'h6']);
    expect(from(START, 'd1')).toHaveLength(21);
    expect(from(START, 'g1')).toEqual(['e2', 'f3', 'h3']);
  });

  it('offers the king its neighbours and, from home, the castling squares', () => {
    expect(from(START, 'e1')).toEqual(['c1', 'd1', 'd2', 'e2', 'f1', 'f2', 'g1']);
    expect(from('4k3/8/8/8/3K4/8/8/8 w - - 0 1', 'd4')).toHaveLength(8);
  });

  it('offers nothing from an empty square', () => {
    expect(from(START, 'e4')).toEqual([]);
  });
});
