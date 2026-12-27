import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import { describe, expect, it } from 'vitest';

import recorded from '../demo/sample/games.json';
import { readGame, type StoredGame } from '../review/game';
import { exercisesOf, newExercises, OPEN_WITHIN, positionKey } from './exercises';

interface RawEntry { eval?: number; mate?: number; best?: string; variation?: string; judgment?: { name: string } }
const RAW = (recorded as unknown as Record<string, unknown>[]).map((game) => JSON.parse(JSON.stringify(game).replaceAll('@me', 'tu')) as { id: string; moves: string; analysis?: RawEntry[] });
const GAMES = RAW.map((raw) => readGame(raw, 'tu')!);

/** What the rule says, worked out again from the raw data of Lichess, without the code under test. */
function expected(raw: (typeof RAW)[number], game: StoredGame): { fen: string; best: string; ply: number }[] {
  if (!raw.analysis) return [];
  const out: { fen: string; best: string; ply: number }[] = [];
  const pos = Chess.default();
  const seen = new Set<string>();
  raw.moves.split(' ').forEach((san, ply) => {
    const fen = makeFen(pos.toSetup());
    const mine = pos.turn === game.me;
    const entry = raw.analysis![ply];
    const before = raw.analysis![ply - 1];
    pos.play(parseSan(pos, san)!);
    if (!mine || !entry?.judgment || !['Mistake', 'Blunder'].includes(entry.judgment.name) || !entry.best) return;
    if (!before || before.mate !== undefined || before.eval === undefined || Math.abs(before.eval) > OPEN_WITHIN) return;
    const key = fen.split(' ').slice(0, 4).join(' ');
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ fen, best: entry.best, ply });
  });
  return out;
}

describe('from my errors to exercises', () => {
  it('takes exactly my Mistakes and Blunders with a best move, in games not yet decided', () => {
    let total = 0;
    for (const [i, game] of GAMES.entries()) {
      const got = exercisesOf(game, 100).map((exercise) => ({ fen: exercise.fen, best: exercise.best, ply: exercise.ply }));
      expect(got, game.id).toEqual(expected(RAW[i]!, game));
      total += got.length;
    }
    expect(total).toBeGreaterThan(20);
  });

  it('leaves out what the rule leaves out: inaccuracies, the opponent, decided games, forced mates', () => {
    let inaccuracies = 0;
    let theirs = 0;
    let decided = 0;
    for (const [i, game] of GAMES.entries()) {
      const taken = new Set(exercisesOf(game, 100).map((exercise) => exercise.ply));
      RAW[i]!.analysis?.forEach((entry, ply) => {
        if (!entry.judgment) return;
        const mine = (ply % 2 === 0) === (game.me === 'white');
        const before = RAW[i]!.analysis![ply - 1];
        if (!mine) {
          theirs++;
          expect(taken.has(ply)).toBe(false);
        } else if (entry.judgment.name === 'Inaccuracy') {
          inaccuracies++;
          expect(taken.has(ply)).toBe(false);
        } else if (before && (before.mate !== undefined || Math.abs(before.eval ?? 0) > OPEN_WITHIN)) {
          decided++;
          expect(taken.has(ply)).toBe(false);
        }
      });
    }
    // The sample has all three kinds: the test would say nothing otherwise.
    expect(inaccuracies).toBeGreaterThan(0);
    expect(theirs).toBeGreaterThan(0);
    expect(decided).toBeGreaterThan(0);
  });

  it('every exercise is my move, its solution is legal there, and it knows its game', () => {
    for (const game of GAMES) {
      for (const exercise of exercisesOf(game, 100)) {
        expect(exercise.fen.split(' ')[1]).toBe(game.me === 'white' ? 'w' : 'b');
        expect(exercise).toMatchObject({ gameId: game.id, me: game.me, level: 0, due: 100, tries: 0, learned: false });
        expect(game.sans[exercise.ply]).toBe(exercise.played);
        expect(exercise.bestSan).not.toBe(exercise.played);
        expect(exercise.line[0]).toBe(exercise.bestSan);
      }
    }
  });

  it('gives no exercise without the analysis of Lichess', () => {
    const game = GAMES.find((g) => g.analysis)!;
    expect(exercisesOf({ ...game, analysis: undefined }, 100)).toEqual([]);
  });

  it('never makes the same position twice, within a game or across games', () => {
    const all = newExercises(GAMES, new Set(), 100);
    expect(new Set(all.map((exercise) => exercise.id)).size).toBe(all.length);
    // The same games again add nothing.
    expect(newExercises(GAMES, new Set(all.map((exercise) => exercise.id)), 100)).toEqual([]);
    // A copy of a game under another id adds nothing either.
    const copy = { ...GAMES.find((g) => exercisesOf(g, 100).length > 0)!, id: 'copy0001' };
    expect(newExercises([...GAMES, copy], new Set(), 100)).toHaveLength(all.length);
  });

  it('the key of a position ignores the move counters only', () => {
    expect(positionKey('8/8/8/3k4/8/8/3PK3/8 w - - 12 40')).toBe(positionKey('8/8/8/3k4/8/8/3PK3/8 w - - 0 1'));
    expect(positionKey('8/8/8/3k4/8/8/3PK3/8 w - - 0 1')).not.toBe(positionKey('8/8/8/3k4/8/8/3PK3/8 b - - 0 1'));
  });
});
