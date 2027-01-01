import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { request, resetQueue, useTransport } from '../lichess/http.svelte';

import { allowed, allowedWith, closedBecause, connectGate, effective, follow, gameFinished, gameStarted, liveGameOn, onEngineStop, setKnown, setSeeking, type Aid } from './assistance.svelte';
import { readTold } from './share.svelte';

const AIDS: readonly Aid[] = ['review', 'openings', 'tablebase', 'eval', 'puzzles', 'watch', 'effects', 'engine'];
const table = (watch: Parameters<typeof allowedWith>[1]): Record<Aid, boolean> =>
  Object.fromEntries(AIDS.map((aid) => [aid, allowedWith(aid, watch)])) as Record<Aid, boolean>;
const all = (value: boolean): Record<Aid, boolean> => Object.fromEntries(AIDS.map((aid) => [aid, value])) as Record<Aid, boolean>;

describe('fair play: what may help, and when', () => {
  it('the public page of a player is not help: it is open in every state, as beside a game on Lichess', () => {
    for (const watch of [
      { known: true, live: ['abcdefgh'], correspondence: [] },
      { known: false, live: [], correspondence: [] },
      { known: true, live: [], correspondence: ['abcdefgh'] },
      { known: true, live: [], correspondence: [], seeking: true },
      { known: true, live: [], correspondence: [] },
    ])
      expect(allowedWith('profile', watch)).toBe(true);
  });

  it('live game, rated or casual: nothing at all', () => {
    expect(table({ known: true, live: ['abcdefgh'], correspondence: [] })).toEqual(all(false));
  });

  it('correspondence only: openings and the rest, but no tablebase and no evaluations', () => {
    expect(table({ known: true, live: [], correspondence: ['abcdefgh'] })).toEqual({
      review: true,
      openings: true,
      puzzles: true,
      watch: true,
      tablebase: false,
      eval: false,
      effects: false,
      engine: false,
    });
  });

  it('looking for a game: everything but the engine', () => {
    expect(table({ known: true, live: [], correspondence: [], seeking: true })).toEqual({ ...all(true), engine: false });
  });

  it('a live game beside a correspondence one: the live rule wins', () => {
    expect(table({ known: true, live: ['a'], correspondence: ['b'] })).toEqual(all(false));
  });

  it('state unknown: the strictest rule', () => {
    expect(table({ known: false, live: [], correspondence: [] })).toEqual(all(false));
  });

  it('no game: everything', () => {
    expect(table({ known: true, live: [], correspondence: [] })).toEqual(all(true));
  });
});

describe('fair play: the state follows the games', () => {
  beforeEach(() => {
    setKnown(true, true);
    setSeeking(false);
    onEngineStop(() => {});
  });

  it('ends the engine the moment a game starts, the state is unknown or a search begins, and not when they end', () => {
    let stops = 0;
    onEngineStop(() => stops++);
    expect(allowed('engine')).toBe(true);

    setSeeking(true);
    expect(stops).toBe(1);
    expect(allowed('engine')).toBe(false);
    expect(allowed('review')).toBe(true);
    setSeeking(false);
    expect(stops).toBe(1);
    expect(allowed('engine')).toBe(true);

    gameStarted('abcdefgh', 'rapid');
    expect(stops).toBe(2);
    expect(allowed('engine')).toBe(false);
    gameFinished('abcdefgh');
    expect(stops).toBe(2);
    expect(allowed('engine')).toBe(true);

    gameStarted('corr1234', 'correspondence');
    expect(stops).toBe(3);
    expect(allowed('engine')).toBe(false);
    gameFinished('corr1234');

    setKnown(false);
    expect(stops).toBe(4);
    expect(allowed('engine')).toBe(false);
    setKnown(true);
    expect(stops).toBe(4);
    expect(allowed('engine')).toBe(true);
  });

  it('closes when a game starts and opens again when it finishes', () => {
    expect(allowed('tablebase')).toBe(true);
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
    expect(allowed('openings')).toBe(true);
    expect(allowed('tablebase')).toBe(false);
    gameStarted('live5678', 'classical');
    expect(allowed('openings')).toBe(false);
    gameFinished('live5678');
    expect(allowed('openings')).toBe(true);
    gameFinished('corr1234');
    expect(allowed('tablebase')).toBe(true);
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

describe('fair play: a tab that does not hold the stream of events', () => {
  const none = { known: true, live: [], correspondence: [] };
  beforeEach(() => {
    follow(null);
    setKnown(true, true);
    setSeeking(false);
    onEngineStop(() => {});
  });
  afterEach(() => follow(null));

  it('what a tab knows by itself counts before what it is told', () => {
    const own = { known: true, live: ['abcdefgh'], correspondence: [] };
    expect(effective(own, none)).toBe(own);
    expect(effective({ ...none, known: false }, null)).toEqual({ ...none, known: false });
    expect(effective({ ...none, known: false }, { known: true, live: ['x'], correspondence: [] }).live).toEqual(['x']);
    // A search of either tab keeps the engine closed.
    expect(effective({ ...none, known: false, seeking: true }, none).seeking).toBe(true);
    expect(effective({ ...none, known: false }, { ...none, seeking: true }).seeking).toBe(true);
  });

  it('stays closed until the tab that holds the stream has spoken', () => {
    setKnown(false);
    expect(AIDS.some(allowed)).toBe(false);
    expect(closedBecause()).toBe('unknown');
    follow(none);
    expect(AIDS.every(allowed)).toBe(true);
    expect(closedBecause()).toBe('');
  });

  it('a game played in the other tab closes everything here and ends the engine at once', () => {
    let stops = 0;
    onEngineStop(() => stops++);
    setKnown(false);
    stops = 0;
    follow(none);
    expect(stops).toBe(0);
    expect(allowed('engine')).toBe(true);
    follow({ known: true, live: ['abcdefgh'], correspondence: [] });
    expect(stops).toBe(1);
    expect(AIDS.some(allowed)).toBe(false);
    expect(closedBecause()).toBe('game');
    expect(liveGameOn()).toBe(true);
    // A search there: only the engine closes. The other tab not knowing: everything does.
    follow({ ...none, seeking: true });
    expect(stops).toBe(2);
    expect(allowed('engine')).toBe(false);
    expect(allowed('review')).toBe(true);
    follow({ ...none, known: false });
    expect(stops).toBe(3);
    expect(AIDS.some(allowed)).toBe(false);
    follow(none);
    expect(AIDS.every(allowed)).toBe(true);
  });

  it('when the other tab goes away nothing is known until this one hears from Lichess', () => {
    setKnown(false);
    follow(none);
    expect(allowed('engine')).toBe(true);
    follow(null);
    expect(AIDS.some(allowed)).toBe(false);
    setKnown(true, true);
    expect(AIDS.every(allowed)).toBe(true);
  });

  it('reads only what has the right shape', () => {
    expect(readTold({ type: 'watch', watch: { known: true, live: ['a'], correspondence: [], seeking: true }, guard: true })).toEqual({ type: 'watch', watch: { known: true, live: ['a'], correspondence: [], seeking: true }, guard: true });
    expect(readTold({ type: 'watch', watch: { known: true, live: [], correspondence: [] } })).toEqual({ type: 'watch', watch: { known: true, live: [], correspondence: [], seeking: false }, guard: false });
    for (const wrong of [null, 'watch', { type: 'ask' }, { type: 'watch' }, { type: 'watch', watch: { known: 'yes', live: [], correspondence: [] } }, { type: 'watch', watch: { known: true, live: [1], correspondence: [] } }, { type: 'watch', watch: { known: true, live: [] } }]) {
      expect(readTold(wrong)).toBeNull();
    }
  });
});

describe('fair play: the queue asks before every request', () => {
  const sent: string[] = [];
  let pending: ((r: Response) => void)[] = [];
  const PURPOSES = ['review', 'openings', 'tablebase', 'eval', 'puzzles', 'watch'] as const;

  beforeEach(() => {
    resetQueue();
    connectGate();
    setKnown(true, true);
    sent.length = 0;
    pending = [];
    useTransport((url, init) => {
      sent.push(url);
      return new Promise<Response>((resolve, reject) => {
        pending.push(resolve);
        init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    });
  });
  afterEach(() => useTransport(null));

  const settle = async (): Promise<void> => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };

  it.each(PURPOSES)('during a live game a request for "%s" never leaves', async (purpose) => {
    gameStarted('live1234', 'rapid');
    await expect(request('/anything', { purpose })).rejects.toMatchObject({ kind: 'forbidden' });
    expect(sent).toEqual([]);
  });

  it.each(PURPOSES)('with the state unknown a request for "%s" never leaves', async (purpose) => {
    setKnown(false);
    await expect(request('/anything', { purpose })).rejects.toMatchObject({ kind: 'forbidden' });
    expect(sent).toEqual([]);
  });

  it('playing itself is never held back', async () => {
    gameStarted('live1234', 'rapid');
    void request('/api/board/game/live1234/move/e2e4', { method: 'POST', priority: 'move' });
    await settle();
    expect(sent).toEqual(['https://lichess.org/api/board/game/live1234/move/e2e4']);
  });

  it('correspondence only: openings leave, tablebase and evaluations do not', async () => {
    gameStarted('corr1234', 'correspondence');
    await expect(request('/standard', { host: 'tablebase', purpose: 'tablebase' })).rejects.toMatchObject({ kind: 'forbidden' });
    await expect(request('/api/cloud-eval', { purpose: 'eval' })).rejects.toMatchObject({ kind: 'forbidden' });
    void request('/masters', { host: 'explorer', purpose: 'openings' });
    await settle();
    expect(sent).toEqual(['https://explorer.lichess.org/masters']);
  });

  it('a game that starts stops what waits and what is in flight', async () => {
    const flying = request('/api/games/user/me', { purpose: 'review' });
    const waiting = request('/masters', { host: 'explorer', purpose: 'openings' });
    const account = request('/api/account');
    await settle();
    expect(sent).toHaveLength(1);
    const stopped = Promise.all([expect(flying).rejects.toMatchObject({ kind: 'forbidden' }), expect(waiting).rejects.toMatchObject({ kind: 'forbidden' })]);
    gameStarted('live1234', 'rapid');
    await stopped;
    await settle();
    // Only what does not help goes on.
    expect(sent).toEqual(['https://lichess.org/api/games/user/me', 'https://lichess.org/api/account']);
    pending[1]!(new Response('{}', { status: 200 }));
    await account;
  });

  it('opens again when the game is over', async () => {
    gameStarted('live1234', 'rapid');
    gameFinished('live1234');
    void request('/api/games/user/me', { purpose: 'review' });
    await settle();
    expect(sent).toHaveLength(1);
  });
});
