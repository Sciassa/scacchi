import { Chess } from 'chessops/chess';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import { makeUci } from 'chessops/util';
import { describe, expect, it } from 'vitest';

import { asGood, choices, offered, positive, recaptures, winsMaterial, worthThreeLines, type Played } from './labels';
import type { Found } from './uci';

/** The position after these moves, and the next move of the list as chessops writes it. */
function at(sans: string, index: number): { fen: string; uci: string; previous?: { fen: string; played: string } } {
  const pos = Chess.fromSetup(parseFen(INITIAL_FEN).unwrap()).unwrap();
  const list = sans.split(' ');
  let previous: { fen: string; played: string } | undefined;
  for (let i = 0; i < index; i++) {
    const move = parseSan(pos, list[i]!)!;
    previous = { fen: makeFen(pos.toSetup()), played: makeUci(move) };
    pos.play(move);
  }
  return { fen: makeFen(pos.toSetup()), uci: makeUci(parseSan(pos, list[index]!)!), ...(previous ? { previous } : {}) };
}

const OPERA = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#';

describe('an offer of a piece, read from the rules', () => {
  it('Morphy, Paris 1858: 10.Nxb5 gives a knight for two pawns, 16.Qb8+ a queen for nothing', () => {
    const knight = at(OPERA, 18);
    expect(offered(knight.fen, knight.uci)).toBe(1);
    const queen = at(OPERA, 30);
    expect(offered(queen.fen, queen.uci)).toBe(9);
  });

  it('the exchange sacrifice 13.Rxd7 counts: a rook for a knight', () => {
    const rook = at(OPERA, 24);
    // Rook takes knight (3), rook takes rook (5), rook takes rook (5), queen takes rook (5): White is 2 down.
    expect(offered(rook.fen, rook.uci)).toBe(2);
  });

  it('an even exchange, a protected piece, a quiet move: no offer', () => {
    // 4...Bg4 is protected by nothing but attacked by nothing; 5...Bxf3 is bishop for knight.
    expect(offered(at(OPERA, 5).fen, at(OPERA, 5).uci)).toBe(0);
    expect(offered(at(OPERA, 7).fen, at(OPERA, 7).uci)).toBe(0);
    // 9.Bg5: attacked by nothing.
    expect(offered(at(OPERA, 16).fen, at(OPERA, 16).uci)).toBe(0);
  });

  it('a pawn is not a piece, and a king offers nothing', () => {
    // 9...b5 puts a pawn where it is taken.
    expect(offered(at(OPERA, 17).fen, at(OPERA, 17).uci)).toBe(0);
    expect(offered(at(OPERA, 22).fen, at(OPERA, 22).uci)).toBe(0);
  });

  it('a piece that only a pinned piece attacks is not offered', () => {
    // The black knight on c6 is pinned to its king by the bishop on b5: the queen on d4 is safe from it.
    const fen = 'r1bqkbnr/ppp2ppp/2n5/1B1pp3/8/4P3/PPPP1PPP/RNBQK1NR w KQkq - 0 4';
    expect(offered(fen, 'd1g4')).toBe(9); // g4 is covered by the bishop on c8
    const pinned = '4k3/8/2n5/1B6/8/8/3Q4/4K3 w - - 0 1';
    expect(offered(pinned, 'd2d4')).toBe(0);
    const free = '4k3/8/2n5/8/8/8/3Q4/4K3 w - - 0 1';
    expect(offered(free, 'd2d4')).toBe(9);
  });

  it('a piece that is simply exchanged is not offered, whatever is lost afterwards', () => {
    // Queen to d5 with check: queen takes queen, pawn takes queen, and then the king takes the pawn.
    // A point is lost on that square, but it is a pawn at the end of an exchange of queens.
    const fen = '6k1/R5p1/2K1pqPp/2p5/4Q3/1P6/P7/3q4 b - - 1 46';
    expect(offered(fen, 'd1d5')).toBe(0);
    // Taken by the king, with nothing to take back: a rook for a pawn is an offer.
    expect(offered('7r/6KP/8/8/6k1/8/8/8 b - - 4 66', 'h8h7')).toBe(4);
  });

  it('a piece put where a pawn takes it, though protected, is offered', () => {
    // Knight to d5, attacked by the pawn on e6 and protected by the pawn on e4: a knight for a pawn.
    const fen = '4k3/8/4p3/8/4P3/2N5/8/4K3 w - - 0 1';
    expect(offered(fen, 'c3d5')).toBe(2);
  });
});

describe('recaptures and forced moves', () => {
  it('knows taking back on the same square', () => {
    const back = at(OPERA, 8); // 5.Qxf3 after 4...Bxf3
    expect(recaptures(back.previous!.fen, back.previous!.played, back.uci)).toBe(true);
    const other = at(OPERA, 18); // 10.Nxb5 after 9...b5: a capture, not a recapture
    expect(recaptures(other.previous!.fen, other.previous!.played, other.uci)).toBe(false);
  });

  it('knows a capture that simply wins material', () => {
    // A rook takes an unprotected bishop.
    expect(winsMaterial('6k1/8/8/8/8/4b3/8/4R1K1 w - - 0 1', 'e1e3')).toBe(true);
    // The bishop is protected by a pawn: rook for bishop wins nothing.
    expect(winsMaterial('6k1/8/8/5p2/4b3/8/8/4R1K1 w - - 0 1', 'e1e4')).toBe(false);
    // Knight for knight, protected: even.
    const even = at(OPERA, 7); // 4...Bxf3
    expect(winsMaterial(even.fen, even.uci)).toBe(false);
    // Not a capture at all.
    expect(winsMaterial(INITIAL_FEN, 'e2e4')).toBe(false);
  });

  it('counts the legal moves', () => {
    expect(choices(INITIAL_FEN)).toBe(20);
    // After 16.Qb8+ Black has one move.
    expect(choices(at(OPERA, 31).fen)).toBe(1);
  });
});

describe('the positive labels', () => {
  const found = (best: string, cp: number, second?: number): Found => ({ eval: { cp }, best, line: [best], depth: 20, nodes: 600_000, ...(second === undefined ? {} : { others: [{ eval: { cp: second }, line: ['a2a3'] }] }) });
  const knight = at(OPERA, 18);
  const move = (more: Partial<Played>): Played => ({ fen: knight.fen, turn: 'white', played: knight.uci, before: found(knight.uci, 300, 60), after: { cp: 300 }, previous: knight.previous, ...more });

  it('Geniale: the first choice, a piece offered, not won anyway, still ahead after', () => {
    expect(positive(move({}))).toBe('brilliant');
  });

  it('not Geniale when the second choice wins anyway, unless the sacrifice mates', () => {
    // With the curve of Lichess 97% are about 9.4 pawns: 960 centipawns are above, 900 below.
    expect(positive(move({ before: found(knight.uci, 990, 960), after: { cp: 990 } }))).toBe('best');
    expect(positive(move({ before: found(knight.uci, 990, 900), after: { cp: 990 } }))).toBe('brilliant');
    expect(positive(move({ before: found(knight.uci, 990, 960), after: { mate: 4 } }))).toBe('brilliant');
  });

  it('not Geniale when the mover is worse after it', () => {
    expect(positive(move({ before: found(knight.uci, -40, -300), after: { cp: -40 } }))).toBe('great');
  });

  it('Geniale within two points of the first choice, no further', () => {
    // From +300 (75.1%) to +280 (73.7%): within two points. To +200 (67.6%): not.
    expect(positive(move({ before: found('c4b5', 300, 60), after: { cp: 280 } }))).toBe('brilliant');
    expect(positive(move({ before: found('c4b5', 300, 60), after: { cp: 200 } }))).toBeNull();
  });

  it('without the second choice nobody knows: only La migliore', () => {
    expect(positive(move({ before: found(knight.uci, 300) }))).toBe('best');
  });

  it('Grande mossa: the first choice, the second ten points behind, not a recapture, not forced', () => {
    const quiet = at(OPERA, 16); // 9.Bg5
    const base: Played = { fen: quiet.fen, turn: 'white', played: quiet.uci, before: found(quiet.uci, 150, 40), after: { cp: 150 }, previous: quiet.previous };
    // +150 is 63.5%, +40 is 53.7%: nine points and a half. +30 is 52.8%: more than ten.
    expect(positive(base)).toBe('best');
    expect(positive({ ...base, before: found(quiet.uci, 150, 30) })).toBe('great');
    const back = at(OPERA, 8);
    expect(positive({ fen: back.fen, turn: 'white', played: back.uci, before: found(back.uci, 100, -300), after: { cp: 100 }, previous: back.previous })).toBe('best');
    const forced = at(OPERA, 31);
    expect(positive({ fen: forced.fen, turn: 'black', played: forced.uci, before: found(forced.uci, 9000, 9000), after: { mate: 1 } })).toBeNull();
  });

  it('for Black the percentages are Black\u2019s', () => {
    const reply = at(OPERA, 19); // 10...cxb5
    // For White +300 before and after: Black has 25%, so nothing brilliant; it is simply the first choice.
    expect(positive({ fen: reply.fen, turn: 'black', played: reply.uci, before: found(reply.uci, 300, 600), after: { cp: 300 }, previous: reply.previous })).toBe('best');
  });

  it('a move that is not the first choice and offers nothing has no label', () => {
    const quiet = at(OPERA, 16);
    expect(positive({ fen: quiet.fen, turn: 'white', played: quiet.uci, before: found('a2a3', 150, 140), after: { cp: 150 } })).toBeNull();
  });
});

describe('another move than the best', () => {
  it('is as good within two points of winning chances, for who moves', () => {
    // +300 is 75.1% for White; +280 is 73.7%, +200 is 67.6%.
    expect(asGood({ cp: 300 }, { cp: 280 }, 'white')).toBe(true);
    expect(asGood({ cp: 300 }, { cp: 200 }, 'white')).toBe(false);
    expect(asGood({ cp: -300 }, { cp: -280 }, 'black')).toBe(true);
    expect(asGood({ cp: -300 }, { cp: -200 }, 'black')).toBe(false);
    // A mate found either way; a mate missed.
    expect(asGood({ mate: 3 }, { mate: 5 }, 'white')).toBe(true);
    expect(asGood({ mate: 3 }, { cp: 500 }, 'white')).toBe(false);
  });
});

describe('where three lines are asked for', () => {
  const knight = at(OPERA, 18);
  const quiet = at(OPERA, 16);
  it('an offer that is the first choice, or near it, for either side', () => {
    expect(worthThreeLines({ fen: knight.fen, played: knight.uci, turn: 'white', previous: knight.previous }, knight.uci, null, 'black')).toBe(true);
    expect(worthThreeLines({ fen: knight.fen, played: knight.uci, turn: 'white', previous: knight.previous }, 'c4b5', 0.05, 'black')).toBe(true);
    expect(worthThreeLines({ fen: knight.fen, played: knight.uci, turn: 'white', previous: knight.previous }, 'c4b5', 0.2, 'black')).toBe(false);
  });
  it('a first choice of the side that is reviewed, unless forced or a recapture', () => {
    expect(worthThreeLines({ fen: quiet.fen, played: quiet.uci, turn: 'white', previous: quiet.previous }, quiet.uci, null, 'white')).toBe(true);
    expect(worthThreeLines({ fen: quiet.fen, played: quiet.uci, turn: 'white', previous: quiet.previous }, quiet.uci, null, 'black')).toBe(false);
    expect(worthThreeLines({ fen: quiet.fen, played: quiet.uci, turn: 'white', previous: quiet.previous }, quiet.uci, null, null)).toBe(true);
    expect(worthThreeLines({ fen: quiet.fen, played: quiet.uci, turn: 'white', previous: quiet.previous }, 'a2a3', 0, 'white')).toBe(false);
    const back = at(OPERA, 8);
    expect(worthThreeLines({ fen: back.fen, played: back.uci, turn: 'white', previous: back.previous }, back.uci, null, 'white')).toBe(false);
  });
});
