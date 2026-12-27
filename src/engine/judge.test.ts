import { describe, expect, it } from 'vitest';

import recorded from '../demo/sample/games.json';
import { advice, asCp, chancesLost, gameAccuracy, INITIAL_CP, moveAccuracy, phaseAccuracies, rounded, winningChances, winPercent, type Eval } from './judge';

interface RawEntry {
  eval?: number;
  mate?: number;
  best?: string;
  judgment?: { name: string };
}
interface RawSide {
  analysis: { accuracy: number; phases?: Record<string, number> };
}
interface RawGame {
  id: string;
  moves: string;
  status: string;
  analysis: RawEntry[];
  division?: { middle?: number; end?: number };
  players: { white: RawSide; black: RawSide };
}
/** Games Lichess analysed, exactly as it exported them. */
const games = Object.values(recorded as unknown as Record<string, RawGame>).filter((game) => Array.isArray(game.analysis));
const read = (entry: RawEntry): Eval | null => (entry.mate !== undefined ? { mate: entry.mate } : entry.eval !== undefined ? { cp: entry.eval } : null);
/** The centipawns of every position, the first one included, as `gameAccuracy` of lila takes them. */
const cpsOf = (game: RawGame): (number | null)[] => [INITIAL_CP, ...game.analysis.map((entry) => { const value = read(entry); return value ? asCp(value) : null; })];

describe('the winning chances of Lichess', () => {
  it('are the curve of scalachess', () => {
    expect(winningChances(0)).toBe(0);
    expect(winningChances(100)).toBeCloseTo(0.1820, 3);
    expect(winningChances(-100)).toBeCloseTo(-0.1820, 3);
    expect(winningChances(1000)).toBeCloseTo(0.9508, 3);
    expect(winPercent({ cp: 0 })).toBe(50);
    // Past ten pawns, and with a mate, the percent stays where ten pawns put it.
    expect(winPercent({ cp: 4000 })).toBe(winPercent({ cp: 1000 }));
    expect(winPercent({ mate: 3 })).toBe(winPercent({ cp: 1000 }));
    expect(winPercent({ mate: -1 })).toBe(winPercent({ cp: -1000 }));
  });
});

describe('the judgment of a move', () => {
  it('follows how far the chances of who moved fell: 0.1, 0.2, 0.3', () => {
    // From level: 0.1 is lost at about 55 centipawns, 0.2 at 110, 0.3 at 168.
    expect(advice({ cp: 0 }, { cp: -50 }, 'white')).toBeNull();
    expect(advice({ cp: 0 }, { cp: -60 }, 'white')).toBe('Inaccuracy');
    expect(advice({ cp: 0 }, { cp: -115 }, 'white')).toBe('Mistake');
    expect(advice({ cp: 0 }, { cp: -175 }, 'white')).toBe('Blunder');
    // The same fall, seen by Black, is a move of Black that lets White gain.
    expect(advice({ cp: 0 }, { cp: 175 }, 'black')).toBe('Blunder');
    expect(advice({ cp: 0 }, { cp: 175 }, 'white')).toBeNull();
    expect(chancesLost({ cp: 0 }, { cp: 175 }, 'black')).toBeCloseTo(0.312, 2);
    // Far ahead, the same centipawns cost much less.
    expect(advice({ cp: 900 }, { cp: 725 }, 'white')).toBeNull();
  });

  it('has its own rules when a mate appears or is lost', () => {
    // A mate against who moved is now forced: a blunder, unless the game was lost anyway.
    expect(advice({ cp: 30 }, { mate: -4 }, 'white')).toBe('Blunder');
    expect(advice({ cp: -750 }, { mate: -4 }, 'white')).toBe('Mistake');
    expect(advice({ cp: -1200 }, { mate: -4 }, 'white')).toBe('Inaccuracy');
    expect(advice({ cp: -30 }, { mate: 4 }, 'black')).toBe('Blunder');
    // A forced mate was there and is gone: a blunder, unless the game is still won.
    expect(advice({ mate: 3 }, { cp: 120 }, 'white')).toBe('Blunder');
    expect(advice({ mate: 3 }, { cp: 800 }, 'white')).toBe('Mistake');
    expect(advice({ mate: 3 }, { cp: 1500 }, 'white')).toBe('Inaccuracy');
    expect(advice({ mate: 3 }, { mate: -2 }, 'white')).toBe('Blunder');
    // A slower mate is not judged; nor is finding a mate, or staying mated.
    expect(advice({ mate: 3 }, { mate: 6 }, 'white')).toBeNull();
    expect(advice({ cp: 200 }, { mate: 5 }, 'white')).toBeNull();
    expect(advice({ mate: -3 }, { mate: -2 }, 'white')).toBeNull();
  });

  it('given the evaluations of Lichess, is the judgment of Lichess, move by move', () => {
    let judged = 0;
    let onlyOurs = 0;
    for (const game of games) {
      game.analysis.forEach((entry, ply) => {
        const after = read(entry);
        const before = ply === 0 ? { cp: INITIAL_CP } : read(game.analysis[ply - 1]!);
        if (!after || !before) return;
        const ours = advice(before, after, ply % 2 === 0 ? 'white' : 'black');
        const theirs = entry.judgment?.name ?? null;
        if (theirs) {
          judged++;
          expect(ours, `${game.id} move ${ply + 1}`).toBe(theirs);
        } else if (ours) onlyOurs++;
      });
    }
    expect(judged).toBeGreaterThan(600);
    // Lichess does not judge a move that was its own first choice, whatever the numbers say
    // (`info.hasVariation`): those are the only ones the formula alone would add.
    expect(onlyOurs).toBeLessThan(judged / 100);
  });
});

describe('accuracy', () => {
  it('of a move is 100 when nothing was lost and falls with the win percent', () => {
    expect(moveAccuracy(50, 50)).toBe(100);
    expect(moveAccuracy(50, 60)).toBe(100);
    expect(moveAccuracy(60, 50)).toBeCloseTo(64.6, 0);
    expect(moveAccuracy(100, 0)).toBe(0);
  });

  it('of a game, given the evaluations of Lichess, is the number Lichess exports', () => {
    let sides = 0;
    for (const game of games) {
      const accuracy = gameAccuracy('white', cpsOf(game));
      for (const color of ['white', 'black'] as const) {
        sides++;
        expect(rounded(accuracy[color]!), `${game.id} ${color}`).toBe(game.players[color].analysis.accuracy);
      }
    }
    expect(sides).toBeGreaterThanOrEqual(60);
  });

  it('by phase too', () => {
    let phases = 0;
    for (const game of games) {
      const ours = phaseAccuracies(game.division, cpsOf(game));
      for (const color of ['white', 'black'] as const) {
        for (const [phase, theirs] of Object.entries(game.players[color].analysis.phases ?? {})) {
          phases++;
          expect(rounded((ours[color] as Record<string, number>)[phase]!), `${game.id} ${color} ${phase}`).toBe(theirs);
        }
      }
    }
    expect(phases).toBeGreaterThan(150);
  });

  it('says nothing by phase when Lichess gives no division', () => {
    expect(phaseAccuracies(undefined, [15, 20, 30, 10])).toEqual({ white: {}, black: {} });
    expect(phaseAccuracies({}, [15, 20, 30, 10])).toEqual({ white: {}, black: {} });
  });

  it('is null for a side that never moved', () => {
    expect(gameAccuracy('white', [15, 30])).toEqual({ white: 100, black: null });
    expect(gameAccuracy('white', [15])).toEqual({ white: null, black: null });
  });
});
