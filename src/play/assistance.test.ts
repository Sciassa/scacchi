import { beforeEach, describe, expect, it } from 'vitest';

import { allowed, allowedWith, gameFinished, gameStarted, liveGameOn, setKnown, type Aid } from './assistance.svelte';

const AIDS: readonly Aid[] = ['engine', 'explorer', 'tablebase', 'effects'];
const table = (watch: Parameters<typeof allowedWith>[1]): Record<Aid, boolean> =>
  Object.fromEntries(AIDS.map((aid) => [aid, allowedWith(aid, watch)])) as Record<Aid, boolean>;

describe('fair play: what may help, and when', () => {
  it('live game, rated or casual: nothing at all', () => {
    expect(table({ known: true, live: ['abcdefgh'], correspondence: [] })).toEqual({
      engine: false,
      explorer: false,
      tablebase: false,
      effects: false,
    });
  });

  it('correspondence only: the opening explorer, and nothing else', () => {
    expect(table({ known: true, live: [], correspondence: ['abcdefgh'] })).toEqual({
      engine: false,
      explorer: true,
      tablebase: false,
      effects: false,
    });
  });

  it('a live game beside a correspondence one: the live rule wins', () => {
    expect(table({ known: true, live: ['a'], correspondence: ['b'] }).explorer).toBe(false);
  });

  it('state unknown: the strictest rule', () => {
    expect(table({ known: false, live: [], correspondence: [] })).toEqual({
      engine: false,
      explorer: false,
      tablebase: false,
      effects: false,
    });
  });

  it('no game: everything', () => {
    expect(table({ known: true, live: [], correspondence: [] })).toEqual({
      engine: true,
      explorer: true,
      tablebase: true,
      effects: true,
    });
  });
});

describe('fair play: the state follows the games', () => {
  beforeEach(() => setKnown(true, true));

  it('closes when a game starts and opens again when it finishes', () => {
    expect(allowed('engine')).toBe(true);
    gameStarted('abcdefgh', 'rapid');
    gameStarted('abcdefgh', 'rapid');
    expect(liveGameOn()).toBe(true);
    expect(AIDS.some(allowed)).toBe(false);
    gameFinished('abcdefgh');
    expect(liveGameOn()).toBe(false);
    expect(AIDS.every(allowed)).toBe(true);
  });

  it('keeps openings for correspondence, until a live game starts beside it', () => {
    gameStarted('corr1234', 'correspondence');
    expect(allowed('explorer')).toBe(true);
    expect(allowed('engine')).toBe(false);
    gameStarted('live5678', 'classical');
    expect(allowed('explorer')).toBe(false);
    gameFinished('live5678');
    expect(allowed('explorer')).toBe(true);
    gameFinished('corr1234');
    expect(allowed('engine')).toBe(true);
  });

  it('closes everything while the stream of events is not there to tell', () => {
    setKnown(false);
    expect(AIDS.some(allowed)).toBe(false);
    expect(liveGameOn()).toBe(true);
    // The stream is back: Lichess sends again the games in progress.
    setKnown(true, true);
    expect(AIDS.every(allowed)).toBe(true);
  });
});
