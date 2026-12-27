import { Chess } from 'chessops/chess';
import { makeSan, parseSan } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { describe, expect, it } from 'vitest';

import recorded from '../demo/sample/games.json';
import { readGame, resultOf, summaryOf, timeLabel, type StoredGame } from './game';
import { chartHeight, clockAfter, colorAt, drop, evalAfter, evalBefore, evalText, judgments, MAX_MOMENTS, moments, phaseAt, seenBy, timeSpent } from './reading';

/** The games as Lichess exported them, with the sample player in place. */
const RAW = (recorded as unknown as Record<string, unknown>[]).map((game) => JSON.parse(JSON.stringify(game).replaceAll('@me', 'tu')) as Record<string, unknown>);
const GAMES = RAW.map((raw) => readGame(raw, 'tu')!);

interface RawEntry {
  eval?: number;
  mate?: number;
  best?: string;
  variation?: string;
  judgment?: { name: string; comment: string };
}

describe('reading a game of Lichess', () => {
  it('keeps every game of the sample, with the owner on the right side', () => {
    expect(GAMES.every(Boolean)).toBe(true);
    for (const [i, game] of GAMES.entries()) {
      const raw = RAW[i] as { players: Record<string, { user: { id: string } }>; moves: string };
      expect(raw.players[game.me]!.user.id).toBe('tu');
      expect(game.sans).toEqual(raw.moves.split(' '));
    }
  });

  it('refuses what the app cannot show', () => {
    const base = RAW[0]!;
    expect(readGame(base, 'somebody')).toBeNull();
    expect(readGame({ ...base, variant: 'chess960' }, 'tu')).toBeNull();
    expect(readGame({ ...base, variant: 'standard', initialFen: '8/8/8/8/8/8/8/K6k w - - 0 1' }, 'tu')).toBeNull();
    expect(readGame({ ...base, moves: undefined }, 'tu')).toBeNull();
    expect(readGame(null, 'tu')).toBeNull();
    expect(readGame('text', 'tu')).toBeNull();
  });

  it('reads a game against the computer and one never analysed', () => {
    const base = RAW[0] as { players: { white: object; black: object } };
    const vsAi = readGame({ ...base, players: { white: base.players.white, black: { aiLevel: 3 } }, analysis: undefined }, 'tu');
    const mine = (RAW[0] as { players: { white: { user: { id: string } } } }).players.white.user.id === 'tu';
    if (mine) {
      expect(vsAi!.black.ai).toBe(3);
      expect(vsAi!.black.name).toBe('Computer, livello 3');
      expect(vsAi!.analysis).toBeUndefined();
      expect(summaryOf(vsAi!).analysed).toBe(false);
    } else expect(vsAi).toBeNull();
  });

  it('never keeps the English comment of Lichess', () => {
    expect(JSON.stringify(GAMES)).not.toMatch(/was best|Blunder\.|Mistake\.|Inaccuracy\./);
  });

  it('tells how it went for the owner', () => {
    for (const game of GAMES) {
      const result = resultOf(game);
      if (!game.winner) expect(result).toBe('draw');
      else expect(result).toBe(game.winner === game.me ? 'win' : 'loss');
    }
    expect(resultOf({ status: 'aborted', me: 'white' })).toBe('none');
    expect(timeLabel({ initial: 600, increment: 0 })).toBe('10+0');
    expect(timeLabel({ initial: 900, increment: 10 })).toBe('15+10');
    expect(timeLabel({ initial: 30, increment: 0 })).toBe('½+0');
    expect(timeLabel(undefined)).toBe('');
  });
});

describe('the analysis of Lichess', () => {
  it('has the evaluation after each move, and the one before it one place earlier', () => {
    for (const [i, game] of GAMES.entries()) {
      const raw = (RAW[i] as { analysis: RawEntry[] }).analysis;
      expect(evalBefore(game, 0)).toBeNull();
      for (let ply = 0; ply < game.sans.length; ply++) {
        const entry = raw[ply];
        const expected = !entry ? null : entry.mate !== undefined ? { mate: entry.mate } : { cp: entry.eval };
        expect(evalAfter(game, ply)).toEqual(expected);
        if (ply > 0) expect(evalBefore(game, ply)).toEqual(evalAfter(game, ply - 1));
      }
    }
  });

  it('is one entry short exactly when the last move mates', () => {
    for (const game of GAMES) {
      const pos = Chess.default();
      for (const san of game.sans) pos.play(parseSan(pos, san)!);
      expect(game.analysis!.length).toBe(game.sans.length - (pos.isCheckmate() ? 1 : 0));
      if (pos.isCheckmate()) expect(evalAfter(game, game.sans.length - 1)).toBeNull();
    }
  });

  it('gives the judgments of Lichess, move by move, and nothing else', () => {
    let total = 0;
    for (const [i, game] of GAMES.entries()) {
      const raw = (RAW[i] as { analysis: RawEntry[] }).analysis;
      const expected = raw.flatMap((entry, ply) => (entry.judgment ? [{ ply, name: entry.judgment.name }] : []));
      const names = { inacc: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder' };
      expect(judgments(game).map((j) => ({ ply: j.ply, name: names[j.severity] }))).toEqual(expected);
      total += expected.length;
      // The counts Lichess gives for each side are the counts of these judgments.
      for (const color of ['white', 'black'] as const) {
        const mine = judgments(game).filter((j) => j.color === color);
        expect(mine.filter((j) => j.severity === 'blunder')).toHaveLength(game[color].blunder!);
        expect(mine.filter((j) => j.severity === 'mistake')).toHaveLength(game[color].mistake!);
        expect(mine.filter((j) => j.severity === 'inacc')).toHaveLength(game[color].inaccuracy!);
      }
    }
    expect(total).toBeGreaterThan(300);
  });

  it('gives the best move for the position before the judged move, and it opens the line', () => {
    for (const game of GAMES) {
      const pos = Chess.default();
      for (const [ply, san] of game.sans.entries()) {
        const judgment = judgments(game).find((j) => j.ply === ply);
        if (judgment) {
          expect(judgment.color).toBe(pos.turn);
          expect(judgment.san).toBe(san);
          const best = parseUci(judgment.best)!;
          expect(pos.isLegal(best)).toBe(true);
          expect(makeSan(pos, best).replace(/[+#]/, '')).toBe(judgment.bestSan.replace(/[+#]/, ''));
          // The best move is never the move that was played.
          expect(judgment.bestSan).not.toBe(san);
          const line = pos.clone();
          for (const step of judgment.line) line.play(parseSan(line, step)!);
        }
        pos.play(parseSan(pos, san)!);
      }
    }
  });

  it('turns an evaluation around for Black', () => {
    expect(seenBy({ cp: 120 }, 'white')).toEqual({ cp: 120 });
    expect(seenBy({ cp: 120 }, 'black')).toEqual({ cp: -120 });
    expect(seenBy({ mate: -3 }, 'black')).toEqual({ mate: 3 });
    expect(seenBy(null, 'black')).toBeNull();
    expect(colorAt(0)).toBe('white');
    expect(colorAt(7)).toBe('black');
  });
});

describe('the moments of a game', () => {
  it('are the owner’s own errors, three at most, in the order they happened', () => {
    for (const game of GAMES) {
      const found = moments(game);
      const mine = judgments(game).filter((j) => j.color === game.me);
      const errors = mine.filter((j) => j.severity !== 'inacc');
      expect(found.length).toBe(Math.min(MAX_MOMENTS, errors.length > 0 ? errors.length : mine.length));
      expect(found.every((j) => j.color === game.me)).toBe(true);
      expect(found.map((j) => j.ply)).toEqual([...found.map((j) => j.ply)].sort((a, b) => a - b));
      if (errors.length > 0) expect(found.every((j) => j.severity !== 'inacc')).toBe(true);
      // No blunder is left out while a mistake is in.
      const blundersLeftOut = errors.filter((j) => j.severity === 'blunder' && !found.includes(j) && !found.some((f) => f.ply === j.ply));
      if (blundersLeftOut.length > 0) expect(found.every((j) => j.severity === 'blunder')).toBe(true);
    }
  });

  it('prefer, among equals, the one where the evaluation fell further', () => {
    const base = GAMES[0]!;
    const entry = (cp: number, judged = false): StoredGame['analysis'] extends readonly (infer E)[] | undefined ? E : never => ({ cp, ...(judged ? { judgment: 'Blunder' as const, best: 'e2e4', line: ['e4'] } : {}) });
    // White: +50, then four blunders of 100, 600, 300 and 200: the last is beyond ten pawns and counts 50.
    const analysis = [entry(50), entry(50), entry(-50, true), entry(-50), entry(-650, true), entry(-650), entry(-950, true), entry(-950), entry(-1150, true)];
    const game: StoredGame = { ...base, me: 'white', sans: base.sans.slice(0, 9), analysis };
    expect(moments(game).map((j) => j.ply)).toEqual([2, 4, 6]);
    expect(drop(judgments(game)[1]!)).toBe(600);
    // Beyond ten pawns nothing counts more: 950 to 1150 is capped.
    expect(drop(judgments(game)[3]!)).toBe(50);
  });

  it('are none when Lichess found nothing to say about the owner', () => {
    const base = GAMES[0]!;
    expect(moments({ ...base, analysis: base.analysis!.map(({ cp, mate }) => ({ cp, mate })) })).toEqual([]);
    expect(moments({ ...base, analysis: undefined })).toEqual([]);
  });
});

describe('clocks and phases', () => {
  it('give the time spent on a move from the two clocks of who moved', () => {
    for (const game of GAMES) {
      expect(timeSpent(game, 0)).toBeNull();
      expect(timeSpent(game, 1)).toBeNull();
      const increment = game.clock!.increment * 100;
      let spent = 0;
      for (let ply = 2; ply < game.sans.length; ply += 2) {
        const time = timeSpent(game, ply)!;
        expect(time).toBeGreaterThanOrEqual(0);
        expect(time).toBe(Math.max(0, game.clocks![ply - 2]! - game.clocks![ply]! + increment));
        spent += time - increment;
      }
      // All of White's moves together: what the clock lost from the start to the last one.
      const last = game.sans.length - 1 - ((game.sans.length - 1) % 2);
      if (last >= 2) expect(Math.abs(spent - (game.clocks![0]! - clockAfter(game, last)!))).toBeLessThanOrEqual(game.sans.length);
    }
    expect(timeSpent({ ...GAMES[0]!, clocks: undefined }, 4)).toBeNull();
  });

  it('put each move in the phase Lichess divides the game into', () => {
    for (const game of GAMES) {
      const { middle, end } = game.division ?? {};
      expect(phaseAt(game, 0)).toBe('opening');
      if (middle !== undefined) {
        expect(phaseAt(game, middle - 1)).toBe('opening');
        expect(phaseAt(game, middle)).toBe('middlegame');
      }
      // `end` can be the length of the game: the endgame was about to begin.
      if (end !== undefined && end < game.sans.length) {
        expect(phaseAt(game, end)).toBe('endgame');
        expect(phaseAt(game, game.sans.length - 1)).toBe('endgame');
      }
      // A side has an accuracy for a phase only if it played in it.
      for (const color of ['white', 'black'] as const) {
        const played = new Set(game.sans.map((_, ply) => ply).filter((ply) => colorAt(ply) === color).map((ply) => phaseAt(game, ply)));
        for (const phase of Object.keys(game[color].phases ?? {})) expect(played.has(phase as 'opening')).toBe(true);
      }
    }
  });
});

describe('showing an evaluation', () => {
  it('writes it as Lichess does', () => {
    expect(evalText({ cp: 120 })).toBe('+1,2');
    expect(evalText({ cp: -390 })).toBe('−3,9');
    expect(evalText({ cp: 0 })).toBe('0,0');
    expect(evalText({ cp: -3 })).toBe('0,0');
    expect(evalText({ mate: 3 })).toBe('#3');
    expect(evalText({ mate: -2 })).toBe('−#2');
    expect(evalText(null)).toBe('');
  });

  it('draws the line between -1 and 1, level in the middle, with the curve of Lichess', () => {
    expect(chartHeight(null)).toBe(0);
    expect(chartHeight({ cp: 0 })).toBe(0);
    expect(chartHeight({ cp: 100 })).toBeCloseTo(0.182, 2);
    expect(chartHeight({ cp: -100 })).toBeCloseTo(-0.182, 2);
    expect(chartHeight({ cp: 5000 })).toBe(chartHeight({ cp: 1000 }));
    expect(chartHeight({ mate: 1 })).toBeGreaterThan(chartHeight({ mate: 9 }));
    expect(chartHeight({ mate: 9 })).toBeGreaterThan(chartHeight({ cp: 1000 }));
    expect(chartHeight({ mate: -1 })).toBeLessThan(-0.99);
  });
});
