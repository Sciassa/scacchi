import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import { describe, expect, it } from 'vitest';

import { demoReply, legalMoves } from './demoOpponent';

const at = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

describe('demoReply', () => {
  it('follows the recorded game while the player does', () => {
    const pos = Chess.default();
    pos.play(parseSan(pos, 'e4')!);
    const move = demoReply(pos, ['e4'], ['e4', 'e5', 'Nf3']);
    expect(makeSan(pos, move!)).toBe('e5');
  });

  it('leaves the recorded game as soon as the player does', () => {
    const pos = Chess.default();
    pos.play(parseSan(pos, 'd4')!);
    const move = demoReply(pos, ['d4'], ['e4', 'e5'], () => 0);
    expect(move).toBeDefined();
    expect(pos.isLegal(move!)).toBe(true);
  });

  it('gives mate when it can', () => {
    const pos = at('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1');
    expect(makeSan(pos, demoReply(pos, [], [])!)).toBe('Ra8#');
  });

  it('takes the most valuable piece otherwise', () => {
    const pos = at('4k3/8/8/3q4/2P1p3/8/8/4K3 w - - 0 1');
    expect(makeSan(pos, demoReply(pos, [], [])!)).toBe('cxd5');
  });

  it('always returns a legal move, and none when the game is over', () => {
    const pos = at('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
    for (let i = 0; i < 20; i++) {
      const move = demoReply(pos, [], [], () => i / 20);
      expect(pos.isLegal(move!)).toBe(true);
    }
    expect(demoReply(at('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), [], [])).toBeUndefined();
  });

  it('does not mistake castling for a capture', () => {
    const pos = at('4k3/8/8/8/8/8/7p/R3K2R w KQ - 0 1');
    const scores = legalMoves(pos).filter((m) => pos.board.get(m.to)?.color === 'white');
    expect(scores.length).toBeGreaterThan(0);
    // The only real capture on the board is the pawn on h2.
    expect(makeSan(pos, demoReply(pos, [], [], () => 0)!)).toBe('Rxh2');
  });

  it('promotes to a queen', () => {
    const pos = at('8/P6k/8/8/8/8/8/4K3 w - - 0 1');
    expect(legalMoves(pos)).toContainEqual({ from: 48, to: 56, promotion: 'queen' });
  });
});
