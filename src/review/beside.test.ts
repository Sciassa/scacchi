import { makeUci } from 'chessops/util';
import { describe, expect, it } from 'vitest';

import { replay } from '../board/replay';
import { arrange, asideOf, asksFor, knownFirst, offerInWords, positionAfter, type Aside, type Looked } from './beside';

/** Morphy against the Duke of Brunswick and Count Isouard, Paris 1858. */
const OPERA = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' ');
const steps = replay(OPERA);
const looked = (ply: number): Looked => ({ ply, fenBefore: steps[ply]!.fenBefore, fen: steps[ply]!.fen, san: steps[ply]!.san, uci: makeUci(steps[ply]!.move) });
const from = (ply: number, count: number): string[] => OPERA.slice(ply, ply + count);

describe('what is asked for a move that is not an error', () => {
  it('a mate asks nothing, and neither does an error: that has its own lines', () => {
    expect(asksFor('mate', looked(32))).toEqual([]);
    for (const verdict of ['blunder', 'mistake', 'inacc'] as const) expect(asksFor(verdict, looked(17))).toEqual([]);
  });

  it('La migliore, Da manuale, the only move and a move nobody judged: how it goes on', () => {
    for (const verdict of ['best', 'book', 'only', null] as const) {
      const asks = asksFor(verdict, looked(4));
      expect(asks.map((ask) => ask.id)).toEqual(['after']);
      expect(asks[0]).toMatchObject({ ask: steps[4]!.fen, fen: steps[4]!.fen, ply: 5, lead: [] });
    }
  });

  it('Ottima and Buona: the first choice that was there, then how it goes on', () => {
    for (const verdict of ['excellent', 'good'] as const) {
      const asks = asksFor(verdict, looked(6));
      expect(asks.map((ask) => ask.id)).toEqual(['first', 'after']);
      expect(asks[0]).toMatchObject({ ask: steps[6]!.fenBefore, fen: steps[6]!.fenBefore, ply: 6 });
    }
    // The analysis already names a better move: the engine is not asked for it again.
    expect(asksFor('good', looked(6), null, { line: ['Nc3'], by: 'Lichess' }).map((ask) => ask.id)).toEqual(['after']);
  });

  it('Grande mossa: how it goes on, and the second choice the sentence compares it with', () => {
    const asks = asksFor('great', looked(12), { kind: 'great', first: true, second: 'Nc3', gap: 14 });
    expect(asks.map((ask) => ask.id)).toEqual(['after', 'second']);
    expect(asks[1]).toMatchObject({ fen: steps[12]!.fenBefore, ply: 12, lead: ['Nc3'], ask: positionAfter(steps[12]!.fenBefore, 'Nc3') });
    // No second choice was kept: only how it goes on.
    expect(asksFor('great', looked(12), { kind: 'great', first: true }).map((ask) => ask.id)).toEqual(['after']);
  });

  it('Geniale: the offer accepted, by the cheapest piece that can take, then how it goes on', () => {
    // 10. Nxb5: the knight can be taken by the pawn on c6.
    const asks = asksFor('brilliant', looked(18), { kind: 'brilliant', first: true });
    expect(asks.map((ask) => ask.id)).toEqual(['accepted', 'after']);
    expect(asks[0]).toMatchObject({ fen: steps[18]!.fen, ply: 19, lead: ['cxb5'], ask: steps[19]!.fen });
    // 16. Qb8+: the queen is taken by the knight.
    expect(asksFor('brilliant', looked(30), { kind: 'brilliant', first: true })[0]).toMatchObject({ lead: ['Nxb8'], ask: steps[31]!.fen });
  });
});

describe('the lines shown', () => {
  it('the offer accepted says what is given and what is taken, counted on the board', () => {
    const ask = asksFor('brilliant', looked(18), { kind: 'brilliant', first: true })[0]!;
    const aside = asideOf(ask, from(20, 6), looked(18), 'white', true)!;
    expect(aside).toMatchObject({ id: 'accepted', name: 'Se accetta l’offerta', by: 'Stockfish', fen: steps[18]!.fen, ply: 19 });
    expect(aside.sans).toEqual(['cxb5', 'Bxb5+', 'Nbd7', 'O-O-O', 'Rd8', 'Rxd7']);
    // Every move of the line is legal from where it starts.
    expect(() => replay(aside.sans, aside.fen)).not.toThrow();
    expect(aside.note).toMatch(/^Dai un cavallo e prendi /);
  });

  it('a queen given for mate says so', () => {
    expect(offerInWords(looked(30), ['Nxb8', 'Rd8#'], 'white', true)).toBe('Dai la donna, poi è scacco matto.');
    expect(offerInWords(looked(30), ['Nxb8', 'Rd8#'], 'white', false)).toBe('Dà la donna, poi è scacco matto.');
  });

  it('the other side of the board reads it from its side', () => {
    const ask = asksFor('brilliant', looked(18), { kind: 'brilliant', first: true })[0]!;
    expect(asideOf(ask, from(20, 3), looked(18), 'white', false)?.name).toBe('Se accetti l’offerta');
  });

  it('a first choice that is the move played is no other choice: nothing is shown', () => {
    const ask = asksFor('good', looked(6))[0]!;
    expect(asideOf(ask, ['dxe5', 'Bxf3'], looked(6), 'white', true)).toBeNull();
    expect(asideOf(ask, ['Nc3', 'Nf6'], looked(6), 'white', true)).toMatchObject({ id: 'first', name: 'La prima scelta', sans: ['Nc3', 'Nf6'], ply: 6 });
    expect(asideOf(ask, [], looked(6), 'white', true)).toBeNull();
  });

  it('a better move the analysis gave is shown as its own, with who gave it', () => {
    expect(knownFirst({ line: ['Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Bd3', 'c5'], by: 'Lichess' }, looked(6), true)).toMatchObject({ id: 'first', by: 'Lichess', fen: steps[6]!.fenBefore, sans: ['Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'] });
  });

  it('when the engine itself takes the piece offered, «Come continua» is not shown twice', () => {
    const line = (id: Aside['id'], sans: string[]): Aside => ({ id, name: id, by: 'Stockfish', fen: steps[18]!.fen, ply: 19, sans });
    expect(arrange([line('accepted', ['cxb5', 'Bxb5+']), line('after', ['cxb5', 'Bxb5+', 'Nbd7'])]).map((aside) => aside.id)).toEqual(['accepted']);
    expect(arrange([line('accepted', ['cxb5', 'Bxb5+']), line('after', ['Qb4+', 'Nc3'])]).map((aside) => aside.id)).toEqual(['accepted', 'after']);
  });
});
