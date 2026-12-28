import { parseSquare } from 'chessops/util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { timeLeft } from './clock';
import { firePremove, leaveGame, offerDraw, onBoard, play, playMine, resign, setPremove, startDemoGame } from './session.svelte';

const move = (from: string, to: string) => ({ from: parseSquare(from)!, to: parseSquare(to)! });

beforeEach(() => {
  vi.useFakeTimers();
  // The opponent of the demo answers after 900 to 1800 ms, by chance: here always after 1350, so that
  // two seconds hold exactly one answer. Left to chance, two short waits fit in them once in forty runs.
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  play.control = '15+10';
});
afterEach(() => {
  leaveGame();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('demo game', () => {
  it('starts in the middle of the example, with White to move and the clocks running', () => {
    startDemoGame();
    const game = play.game!;
    expect(game.sans).toHaveLength(16);
    expect(game.turn).toBe('white');
    expect(game.me).toBe('white');
    expect(game.clock.running).toBe('white');
    expect(game.clock.remaining.white).toBeLessThan(game.clock.initial);
    expect(game.lost.white).toEqual(['knight', 'pawn']);
    expect(game.lost.black).toEqual(['bishop', 'pawn']);
  });

  it('uses the chosen time', () => {
    play.control = '30+20';
    startDemoGame();
    expect(play.game!.clock.initial).toBe(30 * 60_000);
    expect(play.game!.clock.increment).toBe(20_000);
    play.control = '10+0';
    startDemoGame();
    expect(play.game!.clock.initial).toBe(10 * 60_000);
    expect(play.game!.control.label).toBe('10+0');
  });

  it('refuses moves that are illegal or out of turn', () => {
    startDemoGame();
    expect(playMine(move('a1', 'a8'))).toBeNull();
    expect(playMine(move('c8', 'g4'))).toBeNull();
    expect(play.game!.sans).toHaveLength(16);
  });

  it('answers with the recorded game, tells the screen, and passes the clock', () => {
    startDemoGame();
    const seen: string[] = [];
    onBoard((event) => event.type === 'move' && seen.push(`${event.move.from}-${event.move.to}-${event.kind}`));
    expect(playMine(move('c1', 'g5'))).toBe('good');
    expect(play.game!.turn).toBe('black');
    expect(play.game!.clock.running).toBe('black');
    vi.advanceTimersByTime(2000);
    expect(play.game!.sans.at(-1)).toBe('b5');
    expect(play.game!.turn).toBe('white');
    expect(play.game!.clock.running).toBe('white');
    expect(seen).toEqual([`${parseSquare('b7')}-${parseSquare('b5')}-good`]);
  });

  it('ends on time when a clock runs out', () => {
    startDemoGame();
    const clock = play.game!.clock;
    vi.advanceTimersByTime(timeLeft(clock, 'white', performance.now()) + 50);
    expect(play.game!.ending).toEqual({ winner: 'black', reason: 'time' });
    expect(play.game!.clock.running).toBeNull();
    expect(playMine(move('c1', 'g5'))).toBeNull();
  });

  it('ends when the player resigns, and the opponent no longer answers', () => {
    startDemoGame();
    playMine(move('c1', 'g5'));
    resign();
    expect(play.game!.ending).toEqual({ winner: 'black', reason: 'resign' });
    vi.advanceTimersByTime(5000);
    expect(play.game!.sans).toHaveLength(17);
  });

  it('keeps playing after a draw offer', () => {
    startDemoGame();
    offerDraw();
    expect(play.game!.ending).toBeNull();
  });

  it('reaches the mate of the example when the player follows it', () => {
    startDemoGame();
    const mine = [['c1', 'g5'], ['c3', 'b5'], ['c4', 'b5'], ['e1', 'a1'], ['d1', 'd7'], ['h1', 'd1'], ['b5', 'd7'], ['b3', 'b8'], ['d1', 'd8']] as const;
    let last: string | null = null;
    for (const [from, to] of mine) {
      last = playMine(move(from, to));
      expect(last, `${from}${to}`).not.toBeNull();
      vi.advanceTimersByTime(2000);
    }
    expect(last).toBe('mate');
    expect(play.game!.sans.at(-1)).toBe('Rd8#');
    expect(play.game!.ending).toEqual({ winner: 'white', reason: 'mate' });
  });

  it('keeps one premove, plays it when the turn comes, and only if it is legal', () => {
    startDemoGame();
    const seen: string[] = [];
    onBoard((event) => event.type === 'move' && seen.push(`${event.move.from}-${event.move.to}`));
    // It is our turn: a premove makes no sense.
    setPremove(move('g5', 'f6'));
    expect(play.game!.premove).toBeNull();

    playMine(move('c1', 'g5'));
    setPremove(move('a2', 'a3'));
    setPremove(move('g5', 'f6'));
    expect(play.game!.premove).toEqual(move('g5', 'f6'));
    vi.advanceTimersByTime(2000);
    // The opponent has answered b5: the bishop takes on f6 at once, exactly once.
    expect(play.game!.premove).toBeNull();
    expect(play.game!.sans.at(-1)).toBe('Bxf6');
    expect(seen.at(-1)).toBe(`${parseSquare('g5')}-${parseSquare('f6')}`);
    firePremove();
    expect(play.game!.sans.filter((san) => san === 'Bxf6')).toHaveLength(1);

    vi.advanceTimersByTime(2000);
    const before = play.game!.sans.length;
    // Not legal when the turn comes: it is dropped, and nothing is played.
    playMine(move('a2', 'a3'));
    setPremove(move('a1', 'h8'));
    vi.advanceTimersByTime(2000);
    expect(play.game!.premove).toBeNull();
    expect(play.game!.sans).toHaveLength(before + 2);
    expect(play.game!.turn).toBe('white');
  });

  it('takes the premove back when asked, and with the game', () => {
    startDemoGame();
    playMine(move('c1', 'g5'));
    setPremove(move('g5', 'f6'));
    setPremove(null);
    expect(play.game!.premove).toBeNull();
    vi.advanceTimersByTime(2000);
    expect(play.game!.sans.at(-1)).toBe('b5');
    playMine(move('c3', 'b5'));
    setPremove(move('c4', 'b5'));
    resign();
    expect(play.game!.premove).toBeNull();
  });
});
