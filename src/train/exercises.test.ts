import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import { describe, expect, it } from 'vitest';

import recorded from '../demo/sample/games.json';
import { readGame, type StoredGame } from '../review/game';
import { exercisesOf, newExercises, OPEN_WITHIN, positionKey, regrade, type Exercise } from './exercises';

interface RawEntry { eval?: number; mate?: number; best?: string; variation?: string; judgment?: { name: string } }
const RAW = (recorded as unknown as Record<string, unknown>[]).map((game) => JSON.parse(JSON.stringify(game).replaceAll('@me', 'tu')) as { id: string; moves: string; analysis?: RawEntry[] });
const GAMES = RAW.map((raw) => readGame(raw, 'tu')!);

const percent = (entry: RawEntry): number => {
  const cp = entry.mate !== undefined ? Math.sign(entry.mate) * 1000 : Math.max(-1000, Math.min(1000, entry.eval!));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
};
const lost = (before: RawEntry, after: RawEntry, me: 'white' | 'black'): number => (me === 'white' ? 1 : -1) * (percent(before) - percent(after));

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
    // An Errore or an Errore grave: 10 points of winning probability given up, and a better move from Lichess.
    if (!mine || !entry || !before || !entry.best || lost(before, entry, game.me) < 10) return;
    if (!before || before.mate !== undefined || before.eval === undefined || Math.abs(before.eval) > OPEN_WITHIN) return;
    const key = fen.split(' ').slice(0, 4).join(' ');
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ fen, best: entry.best, ply });
  });
  return out;
}

describe('from my errors to exercises', () => {
  it('takes exactly my Errori and Errori gravi with a better move, in games not yet decided', () => {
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
        const raw = RAW[GAMES.indexOf(game)]!.analysis!;
        expect(exercise.severity).toBe(lost(raw[exercise.ply - 1]!, raw[exercise.ply]!, game.me) >= 20 ? 'blunder' : 'mistake');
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

describe('exercises made with the labels of before', () => {
  const made = newExercises(GAMES, new Set(), 100);
  /** As the app of before made them: the gravity Lichess gave. */
  const old = made.map((exercise): Exercise => {
    const raw = RAW.find((game) => game.id === exercise.gameId)!.analysis![exercise.ply]!;
    return { ...exercise, severity: raw.judgment!.name === 'Blunder' ? 'blunder' : 'mistake' };
  });

  it('take the gravity of today and keep id, calendar and results', () => {
    const started = old.map((exercise, i): Exercise => ({ ...exercise, level: (i % 5) + 1, due: 200 + i, tries: i + 1, last: 150, learned: i % 7 === 0 }));
    const { changed, gone } = regrade(started, GAMES);
    expect(gone).toEqual([]);
    // In the sample some Errori gravi of Lichess are Errori on the scale of the app: there is something to change.
    expect(changed.length).toBeGreaterThan(5);
    for (const next of changed) {
      const before = started.find((exercise) => exercise.id === next.id)!;
      expect(next.severity).not.toBe(before.severity);
      expect(next.severity).toBe(made.find((exercise) => exercise.id === next.id)!.severity);
      expect({ ...next, severity: before.severity }).toEqual(before);
    }
    // Once is enough: what is already right is not touched again.
    const after = started.map((exercise) => changed.find((next) => next.id === exercise.id) ?? exercise);
    expect(regrade(after, GAMES)).toEqual({ changed: [], gone: [] });
    expect(after.map(({ severity: _severity, ...rest }) => rest)).toEqual(started.map(({ severity: _severity, ...rest }) => rest));
  });

  it('one that is no longer an error goes only if it was never attempted', () => {
    const game = GAMES.find((found) => exercisesOf(found, 100).length > 0)!;
    const [first] = exercisesOf(game, 100);
    // The same game, with the fall of that move taken away: the move gives up nothing now.
    const analysis = game.analysis!.map((entry, ply) => (ply === first!.ply ? { ...game.analysis![ply - 1]!, best: entry.best, line: entry.line } : entry));
    const milder = { ...game, analysis };
    expect(regrade([first!], [milder])).toEqual({ changed: [], gone: [first!.id] });
    expect(regrade([{ ...first!, tries: 2, level: 2, due: 300 }], [milder])).toEqual({ changed: [], gone: [] });
    // A game that is not in this browser any more says nothing about its exercises.
    expect(regrade([first!], [])).toEqual({ changed: [], gone: [] });
    // Nor does a game whose move there is another one.
    expect(regrade([{ ...first!, played: 'Zz9' }], [milder])).toEqual({ changed: [], gone: [] });
  });
});
