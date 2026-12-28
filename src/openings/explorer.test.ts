import { describe, expect, it } from 'vitest';

import { detachment, detachmentSentence, gamesText, groupsAround, mostPlayed, outcomeFor, percent, readAnswer, rowsOf, showsPercent, spanOf, total, type Answer, barShare, shortCount } from './explorer';

const answer = (moves: [string, string, number, number, number][], opening: { eco: string; name: string } | null = null): Answer => {
  const list = moves.map(([uci, san, white, draws, black]) => ({ uci, san, white, draws, black }));
  return { white: list.reduce((n, m) => n + m.white, 0), draws: list.reduce((n, m) => n + m.draws, 0), black: list.reduce((n, m) => n + m.black, 0), moves: list, opening, recent: [] };
};

describe('readAnswer', () => {
  it('reads what the three endpoints answer', () => {
    const read = readAnswer({
      white: 10,
      draws: 2,
      black: 5,
      moves: [{ uci: 'e2e4', san: 'e4', white: 8, draws: 1, black: 3, averageRating: 2400, game: null }, { uci: 7 }, null],
      recentGames: [{ uci: 'e2e4', id: 'abcdefgh', winner: 'white', white: { name: 'io', rating: 1500 }, black: { name: 'lei', rating: 1510 }, year: 2026, month: '2026-03' }, { id: '' }],
      opening: { eco: 'B00', name: "King's Pawn" },
      queuePosition: 0,
    });
    expect(read).toEqual({
      white: 10,
      draws: 2,
      black: 5,
      moves: [{ uci: 'e2e4', san: 'e4', white: 8, draws: 1, black: 3 }],
      opening: { eco: 'B00', name: "King's Pawn" },
      recent: [{ id: 'abcdefgh', uci: 'e2e4', winner: 'white', white: { name: 'io', rating: 1500 }, black: { name: 'lei', rating: 1510 }, month: '2026-03' }],
    });
  });

  it('refuses what is not an answer, and never lets a strange number through', () => {
    expect(readAnswer(null)).toBeNull();
    expect(readAnswer('<html>401</html>')).toBeNull();
    expect(readAnswer({ white: 1 })).toBeNull();
    expect(readAnswer({ white: -3, draws: 'x', black: 1.9, moves: [] })).toMatchObject({ white: 0, draws: 0, black: 1 });
  });
});

describe('my level', () => {
  it('takes the group of my rating and the ones beside it', () => {
    expect(groupsAround(1540)).toEqual([1200, 1400, 1600]);
    expect(groupsAround(1600)).toEqual([1400, 1600, 1800]);
    expect(groupsAround(800)).toEqual([0, 1000]);
    expect(groupsAround(2700)).toEqual([2200, 2500]);
  });

  it('says which ratings they cover', () => {
    expect(spanOf([1200, 1400, 1600])).toBe('1200–1799');
    expect(spanOf([0, 1000])).toBe('fino a 1199');
    expect(spanOf([2200, 2500])).toBe('2200 e oltre');
  });
});

describe('rowsOf', () => {
  const level = answer([
    ['e2e4', 'e4', 60, 5, 50],
    ['d2d4', 'd4', 30, 4, 28],
  ]);
  const masters = answer([
    ['d2d4', 'd4', 400, 500, 300],
    ['e2e4', 'e4', 380, 480, 310],
    ['c2c4', 'c4', 90, 120, 70],
  ]);
  const mine = answer([
    ['b2b3', 'b3', 4, 0, 3],
    ['e2e4', 'e4', 2, 0, 1],
  ]);

  it('puts the same move on the same row in the three columns', () => {
    const rows = rowsOf({ mine, level, masters });
    expect(rows.map((row) => row.san)).toEqual(['e4', 'd4', 'c4', 'b3']);
    expect(rows[0]).toMatchObject({ mine: { white: 2 }, level: { white: 60 }, masters: { white: 380 } });
    expect(rows[2]).toMatchObject({ mine: null, level: null, masters: { white: 90 } });
    expect(rows[3]).toMatchObject({ mine: { white: 4 }, level: null, masters: null });
  });

  it('keeps the rows where they are whichever answer comes first', () => {
    const order = (answers: Parameters<typeof rowsOf>[0]): string => rowsOf(answers).map((row) => row.san).join(' ');
    // A column that fills later never moves a row that is already there above another.
    expect(order({ level })).toBe('e4 d4');
    expect(order({ level, masters })).toBe('e4 d4 c4');
    expect(order({ level, masters, mine })).toBe('e4 d4 c4 b3');
    expect(order({ mine, masters, level })).toBe(order({ level, masters, mine }));
  });

  it('never cuts a move of mine away', () => {
    const many = answer(Array.from({ length: 20 }, (_, i) => [`a${i}`, `m${i}`, 100 - i, 0, 0] as [string, string, number, number, number]));
    const rows = rowsOf({ level: many, mine: answer([['zz', 'Zz', 1, 0, 0]]) }, 12);
    expect(rows).toHaveLength(13);
    expect(rows.at(-1)?.san).toBe('Zz');
  });
});

describe('numbers', () => {
  it('shows a percentage only from five games on', () => {
    expect(showsPercent(4)).toBe(false);
    expect(showsPercent(5)).toBe(true);
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBe(0);
    expect(gamesText(1)).toBe('1 partita');
    expect(gamesText(1240)).toBe('1240 partite');
    expect(gamesText(1_240_500)).toBe('1.240.500 partite');
  });

  it('reads an outcome from my side', () => {
    expect(outcomeFor({ white: 5, draws: 2, black: 1 }, 'white')).toEqual({ wins: 5, draws: 2, losses: 1 });
    expect(outcomeFor({ white: 5, draws: 2, black: 1 }, 'black')).toEqual({ wins: 1, draws: 2, losses: 5 });
  });
});

describe('detachment', () => {
  const masters = answer([
    ['g1f3', 'Nf3', 900, 1100, 700],
    ['f1c4', 'Bc4', 300, 350, 250],
    ['d1h5', 'Qh5', 2, 0, 1],
  ]);

  it('is the move I play often and the masters almost never', () => {
    const mine = answer([
      ['d1h5', 'Qh5', 6, 1, 5],
      ['g1f3', 'Nf3', 2, 0, 1],
    ]);
    const found = detachment(mine, masters);
    expect(found).toEqual({ uci: 'd1h5', san: 'Qh5', mine: 12, mineOf: 15, masters: 3, mastersOf: total(masters) });
    expect(detachmentSentence(found!, 'Dh5')).toBe('Qui giochi Dh5 12 volte su 15. I maestri 3 volte su 3603.');
  });

  it('says nothing when I play what the masters play', () => {
    expect(detachment(answer([['g1f3', 'Nf3', 6, 1, 5]]), masters)).toBeNull();
  });

  it('says nothing on too few games, of mine or of the masters', () => {
    expect(detachment(answer([['d1h5', 'Qh5', 1, 0, 1]]), masters)).toBeNull();
    expect(detachment(answer([['d1h5', 'Qh5', 6, 1, 5]]), answer([['g1f3', 'Nf3', 30, 30, 30]]))).toBeNull();
    expect(detachment(null, masters)).toBeNull();
  });

  it('needs the move to be a real habit: a third of my games from there', () => {
    const scattered = answer([
      ['d1h5', 'Qh5', 2, 0, 1],
      ['g1f3', 'Nf3', 2, 0, 1],
      ['f1c4', 'Bc4', 1, 1, 1],
      ['b1c3', 'Nc3', 1, 1, 1],
    ]);
    expect(mostPlayed(scattered)?.san).toBe('Qh5');
    expect(detachment(scattered, masters)).toBeNull();
  });

  it('says "never" when the masters have not played it at all', () => {
    const found = detachment(answer([['h2h4', 'h4', 3, 0, 1]]), masters);
    expect(detachmentSentence(found!, 'h4')).toBe('Qui giochi h4 4 volte su 4. I maestri mai, in 3603 partite.');
  });
});

describe('a count beside its bar', () => {
  it('is said in a few characters', () => {
    expect([0, 23, 231, 999].map(shortCount)).toEqual(['0', '23', '231', '999']);
    expect([1000, 4105, 9999].map(shortCount)).toEqual(['1.000', '4.105', '9.999']);
    expect([10_000, 51_234, 111_624, 627_286, 999_400].map(shortCount)).toEqual(['10 mila', '51 mila', '112 mila', '627 mila', '999 mila']);
    expect([999_600, 1_000_000, 1_049_000, 1_070_515, 1_368_125, 2_000_000, 12_340_000].map(shortCount)).toEqual(['1 milione', '1 milione', '1 milione', '1,1 milioni', '1,4 milioni', '2 milioni', '12,3 milioni']);
  });

  it('the bar tells the played openings apart', () => {
    const most = 1_368_125;
    expect(barShare(most, most)).toBe(1);
    expect(barShare(0, most)).toBe(0);
    expect(barShare(5, 0)).toBe(0);
    // As long as the count, 51 and 112 thousand would be 4% and 8% of the bar: here they are a fifth and nearly a third.
    expect(barShare(51_000, most)).toBeCloseTo(0.193, 3);
    expect(barShare(112_000, most)).toBeCloseTo(0.286, 3);
    expect(barShare(627_286, most)).toBeCloseTo(0.677, 3);
    // More games, a longer bar: always.
    const counts = [2, 23, 231, 1135, 4105, 11_637, 42_784, 111_624, 627_286, most];
    const shares = counts.map((count) => barShare(count, most));
    expect([...shares].sort((a, b) => a - b)).toEqual(shares);
  });
});
