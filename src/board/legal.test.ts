import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseSquare } from 'chessops/util';
import { describe, expect, it } from 'vitest';

import { planMove, targetsFrom } from './legal';

const at = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
const sq = (name: string): number => parseSquare(name)!;

describe('targetsFrom', () => {
  it('lists nothing for the side not to move or for an empty square', () => {
    const pos = Chess.default();
    expect(targetsFrom(pos, sq('e7'))).toEqual([]);
    expect(targetsFrom(pos, sq('e4'))).toEqual([]);
  });

  it('offers castling on the square where the king lands', () => {
    const pos = at('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const targets = targetsFrom(pos, sq('e1'));
    const short = targets.find((t) => t.square === sq('g1'));
    const long = targets.find((t) => t.square === sq('c1'));
    expect(short?.move).toEqual({ from: sq('e1'), to: sq('h1') });
    expect(long?.move).toEqual({ from: sq('e1'), to: sq('a1') });
    expect(targets.some((t) => t.square === sq('h1') || t.square === sq('a1'))).toBe(false);
  });

  it('marks captures, en passant included', () => {
    const pos = at('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    const targets = targetsFrom(pos, sq('e5'));
    expect(targets.find((t) => t.square === sq('d6'))?.capture).toBe(true);
    expect(targets.find((t) => t.square === sq('e6'))?.capture).toBe(false);
  });

  it('marks promotions', () => {
    const pos = at('3r4/4P3/8/8/8/8/k7/4K3 w - - 0 1');
    const targets = targetsFrom(pos, sq('e7'));
    expect(targets.map((t) => t.promotion)).toEqual([true, true]);
    expect(targets.find((t) => t.square === sq('d8'))?.capture).toBe(true);
  });
});

describe('planMove', () => {
  it('moves the rook when castling', () => {
    const pos = at('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1');
    expect(planMove(pos, { from: sq('e8'), to: sq('a8') })).toEqual({
      dest: sq('c8'),
      rook: { from: sq('a8'), to: sq('d8') },
    });
  });

  it('finds the pawn captured en passant', () => {
    const pos = at('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    expect(planMove(pos, { from: sq('e5'), to: sq('d6') })).toEqual({ dest: sq('d6'), capture: sq('d5') });
  });

  it('tells quiet moves from captures', () => {
    const pos = at('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1');
    expect(planMove(pos, { from: sq('e4'), to: sq('e5') })).toEqual({ dest: sq('e5') });
    expect(planMove(pos, { from: sq('e4'), to: sq('d5') })).toEqual({ dest: sq('d5'), capture: sq('d5') });
  });
});
