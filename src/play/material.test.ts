import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { describe, expect, it } from 'vitest';

import { aheadBy, leadInWords, leadOf, lostPieces, materialAt, pointsOn } from './material';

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

describe('who is ahead on material', () => {
  it('is level at the start', () => {
    const board = Chess.default().board;
    expect(pointsOn(board, 'white')).toBe(39);
    expect(leadOf(board)).toBe(0);
    expect(leadInWords(materialAt('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 'white')).toBe('');
  });

  it('counts 1, 3, 3, 5, 9 on the pieces that stand on the board', () => {
    // White has a knight and a pawn more than Black has a bishop: 3 + 1 − 3.
    expect(leadOf(boardOf('4k3/8/8/8/8/8/P7/N3K3 w - - 0 1'))).toBe(4);
    expect(leadOf(boardOf('4k3/8/8/2b5/8/8/P7/N3K3 w - - 0 1'))).toBe(1);
    expect(leadOf(boardOf('r3k3/8/8/8/8/8/8/4K2Q w - - 0 1'))).toBe(4);
    expect(leadOf(boardOf('r2qk3/8/8/8/8/8/8/4K3 w - - 0 1'))).toBe(-14);
  });

  it('a promotion comes back into the count', () => {
    // Eight pawns were lost and one of them is a queen now: the pieces taken say eight pawns, the points say a queen.
    const material = materialAt('4k3/8/8/8/8/8/8/Q3K3 w - - 0 1');
    expect(material.lost.white.filter((role) => role === 'pawn')).toHaveLength(8);
    expect(material.lead).toBe(9);
    // Two queens against one: nine points, whatever was taken on the way.
    expect(materialAt('3qk3/8/8/8/8/8/8/QQ2K3 w - - 0 1').lead).toBe(9);
  });

  it('is shown on one side only, and on none when level', () => {
    const material = materialAt('4k3/8/8/2b5/8/8/8/R3K3 w - - 0 1');
    expect(aheadBy(material, 'white')).toBe(2);
    expect(aheadBy(material, 'black')).toBe(0);
    const level = materialAt('4k3/8/8/2b5/8/8/8/N3K3 w - - 0 1');
    expect([aheadBy(level, 'white'), aheadBy(level, 'black')]).toEqual([0, 0]);
  });

  it('is said from my side in my game, by colour between two others', () => {
    const material = materialAt('4k3/8/8/8/8/8/8/N3K3 w - - 0 1');
    expect(leadInWords(material, 'white')).toBe('Sei avanti di 3 punti di materiale');
    expect(leadInWords(material, 'black')).toBe('L’avversario è avanti di 3 punti di materiale');
    expect(leadInWords(material)).toBe('Il Bianco è avanti di 3 punti di materiale');
    expect(leadInWords(materialAt('4k3/p7/8/8/8/8/8/4K3 w - - 0 1'), 'white')).toBe('L’avversario è avanti di 1 punto di materiale');
  });

  it('a position that cannot be read is level, with nothing taken', () => {
    expect(materialAt('not a position')).toEqual({ lost: { white: [], black: [] }, lead: 0 });
  });
});
