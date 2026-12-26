import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connectSession, LichessError, pauseLeft, reasonOf, request, resetQueue } from './http.svelte';

interface Call {
  readonly url: string;
  readonly init: RequestInit;
  answer: (status: number, body?: unknown) => void;
  fail: () => void;
}

let calls: Call[];

const json = (status: number, body: unknown): Response =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  resetQueue();
  connectSession({ token: () => 'lio_test', unauthorized: () => {} });
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit) => {
      return new Promise<Response>((resolve, reject) => {
        const call: Call = {
          url,
          init,
          answer: (status, body = { ok: true }) => resolve(json(status, body)),
          fail: () => reject(new TypeError('Failed to fetch')),
        };
        init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        calls.push(call);
      });
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const flush = async (): Promise<void> => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};

describe('the queue of requests to Lichess', () => {
  it('sends one request at a time, with the token and a form', async () => {
    const first = request('/api/account');
    const second = request('/api/board/seek', { method: 'POST', form: { rated: true, time: 10, increment: 0 } });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://lichess.org/api/account');
    expect(new Headers(calls[0]!.init.headers).get('authorization')).toBe('Bearer lio_test');

    calls[0]!.answer(200, { id: 'me' });
    await expect(first).resolves.toEqual({ id: 'me' });
    await flush();
    expect(calls).toHaveLength(2);
    expect(String(calls[1]!.init.body)).toBe('rated=true&time=10&increment=0');
    calls[1]!.answer(200);
    await second;
  });

  it('lets a move pass before everything that is waiting', async () => {
    const order: string[] = [];
    void request('/api/board/game/g/draw/yes', { method: 'POST', priority: 'game' }).then(() => order.push('first'));
    void request('/api/account/playing').then(() => order.push('rest'));
    void request('/api/board/game/g/resign', { method: 'POST', priority: 'game' }).then(() => order.push('game'));
    void request('/api/board/game/g/move/e2e4', { method: 'POST', priority: 'move' }).then(() => order.push('move'));
    for (let i = 0; i < 4; i++) {
      expect(calls).toHaveLength(i + 1);
      calls[i]!.answer(200);
      await flush();
    }
    expect(order).toEqual(['first', 'move', 'game', 'rest']);
  });

  it('drops a read in flight when a move arrives, and asks it again afterwards', async () => {
    const read = request('/api/account');
    const move = request('/api/board/game/g/move/e2e4', { method: 'POST', priority: 'move' });
    await flush();
    expect(calls.map((c) => c.url.replace('https://lichess.org', ''))).toEqual([
      '/api/account',
      '/api/board/game/g/move/e2e4',
    ]);
    calls[1]!.answer(200);
    await move;
    await flush();
    expect(calls[2]!.url).toBe('https://lichess.org/api/account');
    calls[2]!.answer(200, { id: 'me' });
    await expect(read).resolves.toEqual({ id: 'me' });
  });

  it('after a 429 sends nothing for a full minute', async () => {
    const refused = request('/api/board/seek', { method: 'POST' });
    calls[0]!.answer(429, { error: 'Too many requests' });
    await expect(refused).rejects.toMatchObject({ kind: 'rate', status: 429 });
    expect(pauseLeft()).toBe(60_000);

    const later = request('/api/account');
    await vi.advanceTimersByTimeAsync(59_000);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_100);
    expect(calls).toHaveLength(2);
    calls[1]!.answer(200, {});
    await later;
  });

  it('tells apart a refusal, an expired token and a network that is down', async () => {
    const unauthorized = vi.fn();
    connectSession({ token: () => 'lio_test', unauthorized });

    const refused = request('/api/board/game/g/move/e2e5', { method: 'POST', priority: 'move' });
    calls[0]!.answer(400, { error: 'Not your turn, or game already over' });
    await expect(refused).rejects.toMatchObject({ kind: 'refused', status: 400, reason: 'Not your turn, or game already over' });
    await flush();

    const expired = request('/api/account');
    calls[1]!.answer(401, { error: 'No such token' });
    await expect(expired).rejects.toMatchObject({ kind: 'auth' });
    expect(unauthorized).toHaveBeenCalledOnce();
    await flush();

    const down = request('/api/account');
    calls[2]!.fail();
    await expect(down).rejects.toMatchObject({ kind: 'network', status: 0 });
  });

  it('gives up on a request that never answers, and goes on with the next', async () => {
    const stuck = request('/api/account', { timeout: 4000 });
    const next = request('/api/account/playing');
    const failed = expect(stuck).rejects.toBeInstanceOf(LichessError);
    await vi.advanceTimersByTimeAsync(4001);
    await failed;
    await flush();
    expect(calls).toHaveLength(2);
    calls[1]!.answer(200, {});
    await next;
  });

  it('never puts the token in an error', async () => {
    const refused = request('/api/account');
    calls[0]!.answer(500, 'boom');
    const error = await refused.then(
      () => null,
      (e: LichessError) => e,
    );
    expect(error).toBeInstanceOf(LichessError);
    expect(`${error?.message} ${error?.reason} ${error?.stack}`).not.toContain('lio_test');
  });

  it('reads the reason of a refusal in every shape Lichess uses', () => {
    expect(reasonOf({ error: 'Not your turn' })).toBe('Not your turn');
    expect(reasonOf({ error: { time: ['Invalid time'], rated: ['No'] } })).toBe('Invalid time No');
    expect(reasonOf('plain text')).toBe('plain text');
    expect(reasonOf(null)).toBe('');
  });
});
