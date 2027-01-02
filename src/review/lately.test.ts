/**
 * The sentence before a game: what each flaw is, when one is named, and
 * where it is trained. The flaws are worked out again here for the games of
 * the sample, apart from the code the app uses, from the raw data.
 */
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { describe, expect, it } from 'vitest';

import { replay } from '../board/replay';
import recorded from '../demo/sample/games.json';
import { exchange } from '../engine/labels';
import { readGame, type StoredGame } from './game';
import { CLEAR, FLAW_SENTENCE, flawsOf, judged, LAST_GAMES, lastJudged, lately, LOW_TIME, MIN_GAMES, nameFlaw, PIECE, remedyOf, type Flaw } from './lately';
import { judgments, phaseAt } from './reading';

const GAMES = (recorded as unknown as Record<string, unknown>[]).map((game) => readGame(JSON.parse(JSON.stringify(game).replaceAll('@me', 'tu')) as Record<string, unknown>, 'tu')!);
const FLAWS: readonly Flaw[] = ['hung', 'missed', 'mate', 'time', 'opening', 'middlegame', 'endgame'];
const set = (...flaws: Flaw[]): ReadonlySet<Flaw> => new Set(flaws);
const each = (rows: readonly (readonly Flaw[])[]): { id: string; flaws: ReadonlySet<Flaw> }[] => rows.map((flaws, i) => ({ id: `g${i}`, flaws: set(...flaws) }));
const times = <T>(n: number, value: T): T[] => Array.from({ length: n }, () => value);

describe('which games are looked at', () => {
  it('only games judged from the first move to the last, the most recent twenty', () => {
    const last = lastJudged(GAMES);
    expect(last.length).toBe(Math.min(LAST_GAMES, GAMES.filter(judged).length));
    expect(last.every(judged)).toBe(true);
    for (let i = 1; i < last.length; i++) expect(last[i - 1]!.at).toBeGreaterThanOrEqual(last[i]!.at);
    const older = GAMES.filter((game) => !last.includes(game));
    for (const game of older) expect(game.at).toBeLessThanOrEqual(last.at(-1)!.at);
  });

  it('a game without an analysis, or with half of one, is not looked at', () => {
    const game = GAMES[0]!;
    const bare: StoredGame = { ...game, analysis: undefined };
    const half: StoredGame = { ...game, partial: true };
    expect(judged(game)).toBe(true);
    expect(judged(bare)).toBe(false);
    expect(judged(half)).toBe(false);
    expect(lately(times(30, bare))).toBeNull();
  });
});

describe('the flaws of a game', () => {
  it('each is a fact of one of my errors, found again here from the position', () => {
    let seen = 0;
    for (const game of GAMES) {
      const flaws = flawsOf(game);
      const steps = replay(game.sans);
      const mine = judgments(game).filter((judgment) => judgment.color === game.me && judgment.severity !== 'inacc');
      if (mine.length === 0) expect(flaws.size, game.id).toBe(0);

      // A piece left to take: after one of my errors the other side wins two points or more by taking a piece.
      const hung = mine.some((error) => {
        if ((game.sans[error.ply - 1] ?? '').includes('x')) return false;
        const pos = Chess.fromSetup(parseFen(steps[error.ply]!.fen).unwrap()).unwrap();
        if (pos.isEnd()) return false;
        let most = 0;
        for (const square of pos.board[game.me]) {
          const role = pos.board.get(square)!.role;
          if (role !== 'pawn' && role !== 'king') most = Math.max(most, exchange(pos, square));
        }
        return most >= PIECE;
      });
      expect(flaws.has('hung'), `${game.id} hung`).toBe(hung);

      // Little time: an error made with less than a tenth of the clock.
      const whole = (game.clock?.initial ?? 0) * 100;
      const hurried = mine.some((error) => game.clocks?.[error.ply] !== undefined && whole > 0 && game.clocks[error.ply]! < whole * LOW_TIME);
      expect(flaws.has('time'), `${game.id} time`).toBe(hurried);

      // A phase: more than half of my errors of the game.
      for (const phase of ['opening', 'middlegame', 'endgame'] as const) {
        const there = mine.filter((error) => phaseAt(game, error.ply) === phase).length;
        expect(flaws.has(phase), `${game.id} ${phase}`).toBe(there * 2 > mine.length);
      }
      seen += flaws.size;
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('a game is counted once for a flaw, however many errors show it', () => {
    for (const game of GAMES) for (const flaw of flawsOf(game)) expect(FLAWS).toContain(flaw);
  });

  it('never more than one phase for a game', () => {
    for (const game of GAMES) {
      const phases = [...flawsOf(game)].filter((flaw) => flaw === 'opening' || flaw === 'middlegame' || flaw === 'endgame');
      expect(phases.length, game.id).toBeLessThanOrEqual(1);
    }
  });
});

describe('when a flaw is named', () => {
  it('in at least five games', () => {
    expect(nameFlaw(each(times(MIN_GAMES - 1, ['hung'])))).toBeNull();
    expect(nameFlaw(each(times(MIN_GAMES, ['hung'])))?.flaw).toBe('hung');
  });

  it('and clearly the most frequent of its kind: two games ahead of the next', () => {
    const level = each([...times(6, ['hung'] as Flaw[]), ...times(6, ['missed'] as Flaw[])]);
    expect(nameFlaw(level)).toBeNull();
    const close = each([...times(6, ['hung'] as Flaw[]), ...times(6 - CLEAR + 1, ['missed'] as Flaw[])]);
    expect(nameFlaw(close)).toBeNull();
    const clear = each([...times(6, ['hung'] as Flaw[]), ...times(6 - CLEAR, ['missed'] as Flaw[])]);
    expect(nameFlaw(clear)?.flaw).toBe('hung');
  });

  it('what goes wrong is said before when it goes wrong', () => {
    const both = each(times(8, ['hung', 'middlegame'] as Flaw[]));
    expect(nameFlaw(both)?.flaw).toBe('hung');
    const when = each([...times(4, ['hung', 'endgame'] as Flaw[]), ...times(4, ['missed', 'endgame'] as Flaw[])]);
    expect(nameFlaw(when)?.flaw).toBe('endgame');
  });

  it('it changes when the flaw goes down: the same games, five newer ones without it', () => {
    const before = each(times(6, ['mate'] as Flaw[]));
    expect(nameFlaw(before)?.flaw).toBe('mate');
    // The rule sees twenty games: with sixteen clean ones in front, only four of the old ones are left.
    const clean: StoredGame = { ...GAMES[0]!, analysis: GAMES[0]!.analysis!.map(() => ({ eval: 20 })) } as StoredGame;
    expect(flawsOf(clean).size).toBe(0);
    expect(nameFlaw(each([...times(16, [] as Flaw[]), ...times(4, ['mate'] as Flaw[])]))).toBeNull();
  });

  it('it remembers the games it was seen in, and says no number', () => {
    const found = nameFlaw(each(times(7, ['time'] as Flaw[])));
    expect(found?.games).toBe(7);
    expect(found?.seen).toEqual(['g0', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6']);
    for (const flaw of FLAWS) {
      expect(FLAW_SENTENCE[flaw]).toMatch(/^Ultimamente .+\.$/);
      expect(FLAW_SENTENCE[flaw]).not.toMatch(/\d|%/);
    }
  });

  it('the games of the sample: one flaw, the one counted by hand here', () => {
    const last = lastJudged(GAMES);
    const count = (flaw: Flaw): number => last.filter((game) => flawsOf(game).has(flaw)).length;
    const found = lately(GAMES);
    const what = (['hung', 'missed', 'mate'] as const).map((flaw) => ({ flaw, n: count(flaw) })).sort((a, b) => b.n - a.n);
    const when = (['time', 'opening', 'middlegame', 'endgame'] as const).map((flaw) => ({ flaw, n: count(flaw) })).sort((a, b) => b.n - a.n);
    const first = [what, when].map((family) => (family[0]!.n >= MIN_GAMES && family[0]!.n - family[1]!.n >= CLEAR ? family[0]!.flaw : null)).find((flaw) => flaw !== null) ?? null;
    expect(found?.flaw ?? null).toBe(first);
    // As recorded: pieces left to take and pieces not taken are level, so the phase is what is said.
    expect(found?.flaw).toBe('middlegame');
  });
});

describe('where it is trained', () => {
  it('every flaw has an exercise that exists, and what assistance must allow for it', () => {
    for (const flaw of FLAWS) {
      for (const waiting of [true, false]) {
        const remedy = remedyOf(flaw, waiting);
        expect(remedy.text.length).toBeGreaterThan(5);
        expect(['review', 'puzzles', 'openings']).toContain(remedy.needs);
        expect(`${remedy.section}/${remedy.rest}`).toMatch(/^(allenati\/(errori|puzzle|puzzle\/mediogioco|puzzle\/finale|tempo)|aperture\/)$/);
      }
    }
  });

  it('what goes wrong on the board: my own errors, or the puzzles if none of them waits', () => {
    expect(remedyOf('hung', true)).toMatchObject({ section: 'allenati', rest: 'errori', needs: 'review' });
    expect(remedyOf('hung', false)).toMatchObject({ section: 'allenati', rest: 'puzzle', needs: 'puzzles' });
    expect(remedyOf('endgame', true)).toMatchObject({ rest: 'puzzle/finale', needs: 'puzzles' });
    expect(remedyOf('time', true)).toMatchObject({ rest: 'tempo', text: 'Guarda dove perdi tempo' });
    expect(remedyOf('opening', true)).toMatchObject({ section: 'aperture', needs: 'openings' });
  });
});
