import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import { describe, expect, it } from 'vitest';

import { replay } from '../board/replay';
import raw from '../demo/sample/games.json';
import { judgeAttempt } from './find';
import { readGame, type StoredGame } from './game';
import { colorAt, judgments, timeSpent } from './reading';
import { clockText, placePhases, plyAt, thinkText, timelineOf, valueAt, xOf, yOf } from './timeline';

const games = (raw as unknown[]).map((game) => readGame(game, '@me')).filter((game): game is StoredGame => game !== null);

describe('the line of the game', () => {
  it('reads every sample game', () => expect(games.length).toBe((raw as unknown[]).length));

  it('has one mark for every error, in its place, and none for the labels that are only words', () => {
    for (const game of games) {
      const line = timelineOf(game);
      const judged = judgments(game);
      const marks = line.marks.filter((mark) => mark.kind !== 'mate');
      expect(marks.map((mark) => [mark.ply, mark.kind])).toEqual(judged.map((j) => [j.ply, j.severity]));
      for (const mark of line.marks) {
        expect(mark.x).toBeGreaterThan(0);
        expect(mark.x).toBeLessThan(1);
        expect(mark.y).toBeGreaterThan(0.05);
        expect(mark.y).toBeLessThan(0.95);
        expect(mark.mine).toBe(colorAt(mark.ply) === game.me);
        expect(plyAt(mark.x, line.plies)).toBe(mark.ply);
      }
      expect(line.marks.some((mark) => mark.kind === 'mate')).toBe(game.status === 'mate');
    }
  });

  it('writes the names of the phases where no symbol and no other word stands', () => {
    let named = 0;
    for (const [wide, high] of [[133, 7.5], [98, 7], [82, 6.5]] as const) {
      for (const game of games) {
        const line = timelineOf(game);
        const placed = placePhases(line, { wide, high, captions: line.line !== null });
        expect(placed.map((phase) => phase.label)).toEqual(line.phases.map((phase) => phase.label));
        for (const phase of placed) {
          const left = phase.x * wide - (phase.end ? 5.6 : 0);
          expect(phase.top).toBeGreaterThanOrEqual(0);
          expect(phase.top + 0.95).toBeLessThanOrEqual(high);
          for (const mark of line.marks) {
            const half = mark.mine ? 0.95 : 0.4;
            const over = Math.abs(mark.x * wide - (left + 2.8)) < half + 2.8 && Math.abs(mark.y * high - (phase.top + 0.475)) < half + 0.475;
            expect(over, `${game.id} ${phase.label} at ${wide}`).toBe(false);
          }
          named++;
        }
      }
    }
    expect(named).toBeGreaterThan(50);
  });

  it('draws one point per evaluated move, from left to right', () => {
    for (const game of games) {
      const { line, area, plies } = timelineOf(game);
      const points = [...line!.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
      const evaluated = Array.from({ length: plies }, (_, ply) => valueAt(game, ply)).filter(Boolean).length;
      expect(points).toHaveLength(evaluated);
      expect(evaluated).toBeGreaterThanOrEqual(plies - 1);
      for (let i = 1; i < points.length; i++) expect(points[i]![0]).toBeGreaterThan(points[i - 1]![0]);
      for (const [x, y] of points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1000);
        expect(y).toBeGreaterThan(5);
        expect(y).toBeLessThan(95);
      }
      expect(area!.startsWith(line!)).toBe(true);
      expect(area!.endsWith('Z')).toBe(true);
    }
  });

  it('puts the line above the middle when I am better and below when the opponent is, whatever my colour', () => {
    for (const game of games) {
      for (const me of ['white', 'black'] as const) {
        const seen = { ...game, me };
        const line = timelineOf(seen);
        // The first point of the path is the first move with a value.
        const first = Array.from({ length: game.sans.length }, (_, ply) => ply).find((ply) => valueAt(game, ply));
        if (first === undefined) continue;
        const value = valueAt(game, first)!;
        const forWhite = 'mate' in value ? value.mate : value.cp;
        const mine = me === 'white' ? forWhite : -forWhite;
        const y = Number(/^M[\d.]+ ([\d.]+)/.exec(line.line!)![1]) / 100;
        if (mine > 0) expect(y).toBeLessThan(0.5);
        if (mine < 0) expect(y).toBeGreaterThan(0.5);
        expect(yOf(value, me)).toBeCloseTo(y, 2);
        expect(yOf(value, 'white') + yOf(value, 'black')).toBeCloseTo(1, 6);
      }
    }
  });

  it('ends at the top or at the bottom when the game ends in mate', () => {
    const mated = games.filter((game) => game.status === 'mate');
    expect(mated.length).toBeGreaterThan(0);
    for (const game of mated) {
      const mark = timelineOf(game).marks.find((m) => m.kind === 'mate')!;
      expect(mark.ply).toBe(game.sans.length - 1);
      // At the top when I gave mate, at the bottom when I was mated.
      if (game.winner === game.me) expect(mark.y).toBeLessThan(0.1);
      else expect(mark.y).toBeGreaterThan(0.9);
    }
  });

  it('has a bar for every move with a time, as tall as the time of Lichess says', () => {
    for (const game of games) {
      const { bars, plies } = timelineOf(game);
      const timed = Array.from({ length: plies }, (_, ply) => timeSpent(game, ply));
      expect(bars.map((bar) => bar.ply)).toEqual(timed.flatMap((value, ply) => (value === null ? [] : [ply])));
      const longest = Math.max(...bars.map((bar) => bar.spent));
      for (const bar of bars) {
        expect(bar.spent).toBe(timed[bar.ply]);
        expect(bar.height).toBeCloseTo(bar.spent / longest, 10);
        expect(bar.mine).toBe(colorAt(bar.ply) === game.me);
      }
      expect(Math.max(...bars.map((bar) => bar.height))).toBe(1);
    }
  });

  it('marks the phases where Lichess puts them, and few move numbers', () => {
    for (const game of games) {
      const line = timelineOf(game);
      const { middle, end } = game.division ?? {};
      const expected = [middle !== undefined && middle < line.plies ? middle / line.plies : null, end !== undefined && end < line.plies ? end / line.plies : null].filter((x) => x !== null);
      expect(line.phases.map((phase) => phase.x)).toEqual(expected);
      expect(line.ticks.length).toBeLessThanOrEqual(16);
      expect(line.ticks.length).toBeGreaterThan(2);
      for (const tick of line.ticks) expect(plyAt(tick.x, line.plies)).toBe((Number(tick.label) - 1) * 2);
    }
  });

  it('draws no advantage without analysis, but keeps the times', () => {
    const { analysis: _analysis, ...bare } = games[0]!;
    const line = timelineOf(bare);
    expect(line.line).toBeNull();
    expect(line.area).toBeNull();
    expect(line.marks.filter((mark) => mark.kind !== 'mate')).toHaveLength(0);
    expect(line.bars.length).toBeGreaterThan(10);
  });

  it('writes times as a clock does', () => {
    expect(xOf(0, 40)).toBeCloseTo(0.0125);
    expect(thinkText(40)).toBe('0,4 s');
    expect(thinkText(1234)).toBe('12 s');
    expect(thinkText(6500)).toBe('1 min 5 s');
    expect(thinkText(12000)).toBe('2 min');
    expect(clockText(52100)).toBe('8:41');
    expect(clockText(700)).toBe('0:07');
    expect(clockText(372000 + 1000)).toBe('1:02:10');
  });
});

describe('find the move', () => {
  const at = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  const move = (pos: Chess, san: string): NormalMove => parseSan(pos, san) as NormalMove;

  it('accepts the move of Lichess for every judged move of the sample, and only that', () => {
    let judged = 0;
    for (const game of games) {
      const steps = replay(game.sans);
      for (const judgment of judgments(game)) {
        const pos = at(steps[judgment.ply]!.fenBefore);
        expect(judgeAttempt(pos, move(pos, judgment.bestSan), judgment.bestSan, judgment.san)).toBe('best');
        const again = judgeAttempt(pos, steps[judgment.ply]!.move, judgment.bestSan, judgment.san);
        expect(again === 'played' || again === 'mate').toBe(true);
        judged++;
      }
    }
    expect(judged).toBeGreaterThan(300);
  });

  it('takes a checkmate even when Lichess had another one in mind', () => {
    // White mates with Qh7 or with Qg7.
    const pos = at('6k1/5ppp/8/8/8/8/5PPP/1Q4K1 w - - 0 1');
    const mating = at('7k/8/5KQ1/8/8/8/8/8 w - - 0 1');
    expect(judgeAttempt(mating, move(mating, 'Qg7#'), 'Qh6+', 'Kf7')).toBe('mate');
    expect(judgeAttempt(pos, move(pos, 'Qb8#'), 'Qb8#')).toBe('best');
    expect(judgeAttempt(pos, move(pos, 'h3'), 'Qb8#', 'h3')).toBe('played');
    expect(judgeAttempt(pos, move(pos, 'g3'), 'Qb8#', 'h3')).toBe('other');
  });

  it('knows castling and promotion as the same move however they are written', () => {
    const castle = at('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(judgeAttempt(castle, { from: 4, to: 7 }, 'O-O')).toBe('best');
    expect(judgeAttempt(castle, { from: 4, to: 0 }, 'O-O-O+')).toBe('best');
    const promote = at('8/4P3/8/8/8/k7/8/K7 w - - 0 1');
    expect(judgeAttempt(promote, { from: 52, to: 60, promotion: 'queen' }, 'e8=Q')).toBe('best');
    expect(judgeAttempt(promote, { from: 52, to: 60, promotion: 'rook' }, 'e8=Q', 'e8=R')).toBe('played');
  });
});
