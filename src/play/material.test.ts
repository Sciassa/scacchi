import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { describe, expect, it } from 'vitest';

import { lostPieces } from './material';

const boardOf = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap().board;

describe('lostPieces', () => {
  it('is empty at the start', () => {
    const board = Chess.default().board;
    expect(lostPieces(board, 'white')).toEqual([]);
    expect(lostPieces(board, 'black')).toEqual([]);
  });

  it('lists what is missing, most valuable first', () => {
    // Morphy's game after 8… c6: each side has lost a minor piece and a pawn.
    const board = boardOf('rn2kb1r/pp2qppp/2p2n2/4p3/2B1P3/1QN5/PPP2PPP/R1B1K2R w KQkq - 0 9');
    expect(lostPieces(board, 'white')).toEqual(['knight', 'pawn']);
    expect(lostPieces(board, 'black')).toEqual(['bishop', 'pawn']);
  });

  it('does not go negative after a promotion', () => {
    const board = boardOf('4k3/8/8/8/8/8/8/QQQ1K3 w - - 0 1');
    expect(lostPieces(board, 'white')).toEqual(['rook', 'rook', 'bishop', 'bishop', 'knight', 'knight', ...Array(8).fill('pawn')]);
  });
});
