import { describe, expect, it } from 'vitest';

import { freshGame, type Game } from '../play/session.svelte';

import { fromLive } from './local';

const ME = { id: 'pietro', name: 'Pietro' };
const live = (more: Partial<Game> = {}): Game =>
  freshGame({
    id: 'abcdefgh',
    me: 'black',
    players: { white: { name: 'Torre_Lenta', rating: 1810 }, black: { name: 'Pietro', rating: 1795, provisional: true } },
    control: { id: '10+0', minutes: 10, increment: 0 } as Game['control'],
    rated: true,
    clock: { remaining: { white: 1000, black: 2000 }, initial: 600_000, increment: 0, running: null, at: 0 },
    opponentId: 'torre_lenta',
    began: 1_700_000_000_000,
    speed: 'rapid',
    status: 'resign',
    sans: ['e4', 'e5', 'Nf3'],
    ending: { winner: 'white', reason: 'resign' },
    ratingDiff: -7,
    ...more,
  });

describe('the game just played, as the archive keeps it', () => {
  it('has what the review needs: who, when, how it ended, the moves', () => {
    expect(fromLive(live(), ME, 1_700_000_600_000)).toEqual({
      id: 'abcdefgh',
      at: 1_700_000_000_000,
      endedAt: 1_700_000_600_000,
      rated: true,
      speed: 'rapid',
      perf: 'rapid',
      status: 'resign',
      winner: 'white',
      white: { id: 'torre_lenta', name: 'Torre_Lenta', rating: 1810 },
      black: { id: 'pietro', name: 'Pietro', rating: 1795, provisional: true, ratingDiff: -7 },
      me: 'black',
      sans: ['e4', 'e5', 'Nf3'],
      clock: { initial: 600, increment: 0 },
    });
  });

  it('knows the computer of Lichess, and a draw', () => {
    const game = fromLive(live({ players: { white: { name: 'Computer, livello 1', rating: null, ai: 1 }, black: { name: 'Pietro', rating: null } }, status: 'draw', ending: { winner: null, reason: 'draw' }, ratingDiff: null }), ME, 5);
    expect(game?.white).toEqual({ id: '', name: 'Computer, livello 1', ai: 1 });
    expect(game?.black).toEqual({ id: 'pietro', name: 'Pietro' });
    expect(game?.winner).toBeUndefined();
  });

  it('is nothing for a game that goes on, was called off, has one move, or is the demo', () => {
    expect(fromLive(live({ ending: null, status: 'started' }), ME, 5)).toBeNull();
    expect(fromLive(live({ status: 'aborted', ending: { winner: null, reason: 'aborted' } }), ME, 5)).toBeNull();
    expect(fromLive(live({ status: 'noStart', ending: { winner: 'white', reason: 'no-start' } }), ME, 5)).toBeNull();
    expect(fromLive(live({ sans: ['e4'] }), ME, 5)).toBeNull();
    expect(fromLive(live({ id: null, began: null, speed: null, status: null }), ME, 5)).toBeNull();
  });
});
