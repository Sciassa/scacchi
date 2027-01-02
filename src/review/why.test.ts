import { describe, expect, it } from 'vitest';

import { replay } from '../board/replay';
import recorded from '../demo/sample/games.json';

import { readGame, type StoredGame } from './game';
import { heavier, judgmentAt, judgments, moments } from './reading';
import { headlineOf, namedIn } from './summary';
import { HOP_MS, insteadLine, nextMoment, playable, REWIND_MS, rewindLength, rewindTimes, rewindTo, SCENE_MAX, sceneOf } from './why';

const GAMES = (recorded as unknown as Record<string, unknown>[]).map((raw) => readGame(JSON.parse(JSON.stringify(raw).replaceAll('@me', 'tu')) as Record<string, unknown>, 'tu')!);
const game = (id: string): StoredGame => GAMES.find((found) => found.id === id)!;

describe('the scene after an error', () => {
  // demo0002, 27. Dd3: the bishop on g6 is left to the pawn, and the queen takes back a pawn only.
  const g = game('demo0002');
  const steps = replay(g.sans);
  const at = 52;
  const step = steps[at]!;

  it('is the move the brief names', () => {
    expect(step.san).toBe('Qd3');
    expect(judgmentAt(g, at)?.severity).toBe('blunder');
  });

  it('plays the answer as far as the pieces are counted, and no further', () => {
    const scene = sceneOf(step.fenBefore, step.san, step.fen, ['hxg6', 'Qxg6+', 'Kh8', 'Qh6+', 'Kg8', 'Qg6+'], 'white', true);
    expect(scene.certain).toBe(true);
    expect(scene.steps.map((one) => one.san)).toEqual(['hxg6', 'Qxg6+']);
  });

  it('never plays more than four half-moves', () => {
    // A line that never comes to rest within its length: everything is shown up to the limit.
    const scene = sceneOf(step.fenBefore, step.san, step.fen, ['hxg6', 'Qxg6+', 'Kh8', 'Qh6+', 'Kg8', 'Qg6+'], 'white', true);
    expect(scene.steps.length).toBeLessThanOrEqual(SCENE_MAX);
    for (const one of GAMES.slice(0, 12)) {
      const all = replay(one.sans);
      for (const judgment of judgments(one)) {
        const here = all[judgment.ply]!;
        const rest = all.slice(judgment.ply + 1, judgment.ply + 7).map((next) => next.san);
        expect(sceneOf(here.fenBefore, here.san, here.fen, rest, judgment.color, true).steps.length).toBeLessThanOrEqual(SCENE_MAX);
      }
    }
  });

  it('without a count, the answer and one move more', () => {
    const scene = sceneOf(step.fenBefore, step.san, step.fen, ['hxg6', 'Qxg6+', 'Kh8'], 'white', false);
    expect(scene.certain).toBe(false);
    expect(scene.steps.map((one) => one.san)).toEqual(['hxg6', 'Qxg6+']);
  });

  it('a move the rules do not allow ends the line before it', () => {
    expect(playable(['hxg6', 'Qa8', 'Kh8'], step.fen).map((one) => one.san)).toEqual(['hxg6']);
    expect(playable(['Qa8'], step.fen)).toEqual([]);
    expect(sceneOf(step.fenBefore, step.san, step.fen, [], 'white', true).steps).toEqual([]);
  });
});

describe('the line under the better move', () => {
  const g = game('demo0002');
  const steps = replay(g.sans);
  const at = 52;
  const judgment = judgmentAt(g, at)!;

  it('says the piece that is saved and where the game stays', () => {
    expect(insteadLine(judgment, 'white', steps[at]!.fenBefore, ['hxg6', 'Qxg6+'])).toBe('L’alfiere è salvo e resti a +3,5.');
  });

  it('only the value when nothing can be counted', () => {
    expect(insteadLine(judgment, 'white', steps[at]!.fenBefore, [])).toBe('Resti a +3,5.');
    // In the middle of an exchange the count is not one to compare with.
    expect(insteadLine(judgment, 'white', steps[at]!.fenBefore, ['hxg6', 'Qxg6+'], true)).toBe('Resti a +3,5.');
  });

  it('for a move of the opponent speaks of what was, from my side', () => {
    expect(insteadLine(judgment, 'black', steps[at]!.fenBefore, ['hxg6', 'Qxg6+'])).toBe('Salvava l’alfiere e restavi a −3,5.');
  });

  it('every line of every sample game is one of the known shapes', () => {
    const shape = /^((La donna è salva|La torre è salva|L’alfiere è salvo|Il cavallo è salvo|Il pedone è salvo|Salvava (la donna|la torre|l’alfiere|il cavallo|il pedone)|Vince(va)? [a-z ]+) e )?(la partita rest(a|ava) pari|rest(i|avi) a [+−]\d+,\d|(hai|avevi|l’avversario ha|aveva) matto in \d+)\.$/i;
    let said = 0;
    for (const one of GAMES) {
      const all = replay(one.sans);
      for (const found of judgments(one)) {
        const here = all[found.ply]!;
        const rest = all.slice(found.ply + 1, found.ply + 7).map((next) => next.san);
        const line = insteadLine(found, one.me, here.fenBefore, rest, (one.sans[found.ply - 1] ?? '').includes('x'));
        if (!line) continue;
        said++;
        expect(line, `${one.id} ${found.ply}`).toMatch(shape);
      }
    }
    expect(said).toBeGreaterThan(300);
  });
});

describe('where the rewind stops', () => {
  it('on the heaviest error the sentence of the summary names; if it names none, on my heaviest error', () => {
    let named = 0;
    for (const one of GAMES) {
      const stop = rewindTo(one);
      const said = namedIn(one);
      if (said.length > 0) {
        named++;
        // The sentence and «Qui.» never speak of different moves.
        expect(said).toContain(stop!.ply);
        const among = said.map((ply) => judgmentAt(one, ply)!).sort(heavier);
        expect(stop!.ply).toBe(among[0]!.ply);
        expect(stop!.mine).toBe(among[0]!.color === one.me);
        // And the sentence writes that move, by its number.
        expect(headlineOf(one)).toMatch(new RegExp(`(?<!\\d)${Math.floor(stop!.ply / 2) + 1}(?!\\d)`));
        continue;
      }
      const worst = [...moments(one)].sort(heavier)[0];
      if (worst) expect(stop).toEqual({ ply: worst.ply, mine: true });
      else if (stop) {
        expect(stop.mine).toBe(false);
        expect(judgmentAt(one, stop.ply)?.color).not.toBe(one.me);
      }
    }
    expect(named).toBeGreaterThan(5);
  });

  it('demo0002: the sentence speaks of moves 27 and 32, and the game goes back to 32', () => {
    const g = game('demo0002');
    expect(namedIn(g)).toEqual([52, 62]);
    expect(rewindTo(g)).toEqual({ ply: 62, mine: true });
  });

  it('then my other moments in the order of the game, none twice', () => {
    const plies = [44, 52, 62];
    const seen = new Set<number>([62]);
    const walked: number[] = [];
    for (let at = 62, next = nextMoment(plies, at, (ply) => seen.has(ply)); next !== null; next = nextMoment(plies, at, (ply) => seen.has(ply))) {
      walked.push(next);
      seen.add(next);
      at = next;
    }
    expect(walked).toEqual([44, 52]);
    // Always the first one not seen, wherever one is in the game; never the move one is on.
    expect(nextMoment(plies, 50, () => false)).toBe(44);
    expect(nextMoment(plies, 44, () => false)).toBe(52);
    expect(nextMoment(plies, 70, (ply) => ply === 44)).toBe(52);
    expect(nextMoment(plies, 52, () => true)).toBeNull();
  });

  it('without errors of mine, on the heaviest of the opponent', () => {
    const g = game('demo0002');
    // The same game with my judgments taken away: what is left are the opponent's.
    const analysis = g.analysis!.map((entry, ply) => (ply % 2 === (g.me === 'white' ? 0 : 1) ? { ...entry, judgment: undefined, best: undefined, variation: undefined } : entry));
    const theirs = { ...g, analysis } as unknown as StoredGame;
    const stop = rewindTo(theirs);
    if (moments(theirs).length === 0 && stop) expect(stop.mine).toBe(false);
  });

  it('nowhere when nobody made an error', () => {
    const g = game('demo0002');
    const clean = { ...g, analysis: g.analysis!.map(() => ({ cp: 20 })) } as unknown as StoredGame;
    expect(rewindTo(clean)).toBeNull();
  });
});

describe('the times of a rewind', () => {
  it('never longer than 2.4 seconds, and a short way back takes less', () => {
    expect(rewindLength(80)).toBe(REWIND_MS);
    expect(rewindLength(3)).toBe(3 * HOP_MS);
    expect(rewindLength(0)).toBe(0);
    expect(rewindTimes(0)).toEqual([]);
  });

  it('starts at once, goes back in order, and slows towards the end', () => {
    for (const count of [1, 2, 7, 30, 90]) {
      const times = rewindTimes(count);
      expect(times).toHaveLength(count);
      expect(times[0]).toBe(0);
      for (let i = 1; i < count; i++) expect(times[i]!).toBeGreaterThanOrEqual(times[i - 1]!);
      expect(times[count - 1]!).toBeLessThan(rewindLength(count));
      if (count > 4) expect(rewindLength(count) - times[count - 1]!).toBeGreaterThan(times[1]! - times[0]!);
    }
  });
});
