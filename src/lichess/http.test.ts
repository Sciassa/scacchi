import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connectSession, hiccups, inFlight, LichessError, longPost, LongPostRefused, pauseLeft, reasonOf, request, requestLines, resetQueue, SERVER_WAITS } from './http.svelte';

interface Call {
  readonly url: string;
  readonly init: RequestInit;
  answer: (status: number, body?: unknown) => void;
  /** Answers 200 with a body that stays open. */
  open: () => ReadableStreamDefaultController<Uint8Array>;
  fail: () => void;
}

const line = (value: unknown): Uint8Array => new TextEncoder().encode(`${JSON.stringify(value)}\n`);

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
          open: () => {
            let controller!: ReadableStreamDefaultController<Uint8Array>;
            const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
            init.signal?.addEventListener('abort', () => {
              try {
                controller.error(new DOMException('aborted', 'AbortError'));
              } catch {
                // already closed
              }
            });
            resolve(new Response(body, { status: 200 }));
            return controller;
          },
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

    // What belongs to a game waits for the minute to end; nothing leaves before.
    const later = request('/api/board/game/g/resign', { method: 'POST', priority: 'game' });
    await vi.advanceTimersByTimeAsync(59_000);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_100);
    expect(calls).toHaveLength(2);
    calls[1]!.answer(200, {});
    await later;
  });

  it('during the minute after a 429 a request that is not of a game is told at once', async () => {
    const refused = request('/api/board/seek', { method: 'POST' });
    calls[0]!.answer(429, { error: 'Too many requests' });
    await expect(refused).rejects.toMatchObject({ kind: 'rate' });

    await expect(request('/api/account')).rejects.toMatchObject({ kind: 'rate', status: 429 });
    await expect(request('/api/games/user/me', { priority: 'background' })).rejects.toMatchObject({ kind: 'rate', status: 429 });
    expect(calls).toHaveLength(1);
    // When the minute is over the same request leaves as usual.
    await vi.advanceTimersByTimeAsync(60_100);
    const after = request('/api/account');
    expect(calls).toHaveLength(2);
    calls[1]!.answer(200, {});
    await after;
  });

  it('a 429 tells at once whoever was waiting for its turn, but keeps a move for later', async () => {
    // A POST is never cut short by a move: its answer is the 429.
    const first = request('/api/puzzle/batch/mix', { method: 'POST' });
    const waiting = request('/api/puzzle/dashboard/30');
    const move = request('/api/board/game/g/move/e2e4', { method: 'POST', priority: 'move' });
    const told = expect(waiting).rejects.toMatchObject({ kind: 'rate', status: 429 });
    calls[0]!.answer(429, { error: 'Too many requests' });
    await expect(first).rejects.toMatchObject({ kind: 'rate' });
    await told;
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(60_100);
    expect(calls).toHaveLength(2);
    expect(path(calls[1]!)).toBe('/api/board/game/g/move/e2e4');
    calls[1]!.answer(200);
    await move;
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

const path = (call: Call): string => call.url.replace('https://lichess.org', '');

describe('more than one host, and requests that can be withdrawn', () => {
  it('sends the token to Lichess and to the explorer, never to the tablebase', async () => {
    void request('/api/account');
    void request('/player', { host: 'explorer', query: { player: 'me', color: 'white', fen: undefined, speeds: 'rapid,classical' } });
    void request('/standard', { host: 'tablebase', query: { fen: '8/8/8/8/8/2k5/2p5/2K5 w - - 0 1' } });
    for (let i = 0; i < 3; i++) {
      calls[i]!.answer(200, {});
      await flush();
    }
    expect(calls.map((c) => c.url)).toEqual([
      'https://lichess.org/api/account',
      'https://explorer.lichess.org/player?player=me&color=white&speeds=rapid%2Cclassical',
      'https://tablebase.lichess.org/standard?fen=8%2F8%2F8%2F8%2F8%2F2k5%2F2p5%2F2K5+w+-+-+0+1',
    ]);
    const tokens = calls.map((c) => new Headers(c.init.headers).get('authorization'));
    expect(tokens).toEqual(['Bearer lio_test', 'Bearer lio_test', null]);
  });

  it('a 401 from the explorer does not log the person out', async () => {
    const unauthorized = vi.fn();
    connectSession({ token: () => 'lio_test', unauthorized });
    const refused = request('/player', { host: 'explorer' });
    calls[0]!.answer(401, {});
    await expect(refused).rejects.toMatchObject({ kind: 'auth' });
    expect(unauthorized).not.toHaveBeenCalled();
  });

  it('withdraws a request that is waiting, and one that is in flight', async () => {
    const stop = new AbortController();
    const first = request('/api/account', { signal: stop.signal });
    const second = request('/api/account/playing', { signal: stop.signal });
    const third = request('/api/games/user/me');
    const failed = Promise.all([expect(first).rejects.toMatchObject({ kind: 'cancelled' }), expect(second).rejects.toMatchObject({ kind: 'cancelled' })]);
    stop.abort();
    await failed;
    await flush();
    expect(calls.map(path)).toEqual(['/api/account', '/api/games/user/me']);
    calls[1]!.answer(200, []);
    await third;
  });

  it('what is fetched in the background waits for everything else', async () => {
    const order: string[] = [];
    void request('/api/account').then(() => order.push('first'));
    void request('/api/games/user/me', { priority: 'background' }).then(() => order.push('background'));
    void request('/api/puzzle/dashboard/30').then(() => order.push('rest'));
    for (let i = 0; i < 3; i++) {
      calls[i]!.answer(200, {});
      await flush();
    }
    expect(order).toEqual(['first', 'rest', 'background']);
  });

  it('reads a long answer line by line, and holds the queue until it ends', async () => {
    const seen: unknown[] = [];
    const list = requestLines('/player', (value) => seen.push(value), { query: { max: 50 } });
    const next = request('/api/account');
    expect(new Headers(calls[0]!.init.headers).get('accept')).toBe('application/x-ndjson');
    const body = calls[0]!.open();
    body.enqueue(line({ id: 'a' }));
    await flush();
    expect(seen).toEqual([{ id: 'a' }]);
    expect(calls).toHaveLength(1);
    body.enqueue(line({ id: 'b' }));
    body.close();
    await list;
    expect(seen).toEqual([{ id: 'a' }, { id: 'b' }]);
    await flush();
    expect(calls).toHaveLength(2);
    calls[1]!.answer(200, {});
    await next;
  });

  it('a long answer gives way to a move, and says it was interrupted', async () => {
    const seen: unknown[] = [];
    const list = requestLines('/api/games/user/me', (value) => seen.push(value));
    const body = calls[0]!.open();
    body.enqueue(line({ id: 'a' }));
    await flush();
    const cut = expect(list).rejects.toMatchObject({ kind: 'interrupted' });
    const move = request('/api/board/game/g/move/e2e4', { method: 'POST', priority: 'move' });
    await cut;
    await flush();
    expect(path(calls[1]!)).toBe('/api/board/game/g/move/e2e4');
    calls[1]!.answer(200);
    await move;
    expect(seen).toEqual([{ id: 'a' }]);
    // Nothing is asked again by itself: whoever asked knows where it stopped.
    await flush();
    expect(calls).toHaveLength(2);
  });

  it('a long read of the background gives way to what I am looking at, and says it was interrupted', async () => {
    const seen: unknown[] = [];
    const games = requestLines('/api/games/user/me', (value) => seen.push(value), { priority: 'background' });
    const body = calls[0]!.open();
    body.enqueue(line({ id: 'a' }));
    await flush();
    expect(inFlight()).toMatchObject({ purpose: 'play', long: true, background: true });
    const cut = expect(games).rejects.toMatchObject({ kind: 'interrupted' });
    const top = request('/api/broadcast/top', { purpose: 'watch' });
    await cut;
    await flush();
    // The list is asked at once, alone: still one request at a time.
    expect(calls).toHaveLength(2);
    expect(path(calls[1]!)).toBe('/api/broadcast/top');
    expect(inFlight()).toMatchObject({ purpose: 'watch', long: false, background: false });
    calls[1]!.answer(200, {});
    await top;
    // What had arrived is kept by whoever asked; nothing is asked again by the queue itself.
    expect(seen).toEqual([{ id: 'a' }]);
    await flush();
    expect(calls).toHaveLength(2);
    expect(inFlight()).toBeNull();
  });

  it('…also before Lichess has begun to answer it', async () => {
    const games = requestLines('/api/games/user/me', () => {}, { priority: 'background' });
    const cut = expect(games).rejects.toMatchObject({ kind: 'interrupted' });
    const top = request('/api/broadcast/top');
    await cut;
    await flush();
    expect(path(calls[1]!)).toBe('/api/broadcast/top');
    calls[1]!.answer(200, {});
    await top;
  });

  it('only that: a short request of the background, and a long read I am looking at, are waited for', async () => {
    const order: string[] = [];
    void request('/lichess', { host: 'explorer', priority: 'background' }).then(() => order.push('count'));
    void request('/api/broadcast/top').then(() => order.push('top'));
    await flush();
    expect(calls).toHaveLength(1);
    calls[0]!.answer(200, {});
    await flush();
    calls[1]!.answer(200, {});
    await flush();
    expect(order).toEqual(['count', 'top']);

    const mine = requestLines('/player', () => {}, { host: 'explorer' });
    const body = calls[2]!.open();
    const next = request('/api/broadcast/top');
    await flush();
    expect(calls).toHaveLength(3);
    body.close();
    await mine;
    await flush();
    calls[3]!.answer(200, {});
    await next;
    // And the background never cuts the background.
    const games = requestLines('/api/games/user/me', () => {}, { priority: 'background' });
    const games2 = calls[4]!.open();
    const count = request('/lichess', { host: 'explorer', priority: 'background' });
    await flush();
    expect(calls).toHaveLength(5);
    games2.close();
    await games;
    await flush();
    calls[5]!.answer(200, {});
    await count;
  });

  it('a long answer that goes silent is dropped', async () => {
    const list = requestLines('/api/games/user/me', () => {});
    calls[0]!.open();
    const failed = expect(list).rejects.toMatchObject({ kind: 'network' });
    await vi.advanceTimersByTimeAsync(25_100);
    await failed;
  });
});

describe('an error of Lichess itself (5xx) on a read', () => {
  it('is asked again by itself after 2 seconds, and meanwhile it is said', async () => {
    expect(SERVER_WAITS).toEqual([2000, 5000, 15_000]);
    const top = request('/api/broadcast/top', { purpose: 'watch' });
    calls[0]!.answer(502, 'Bad Gateway');
    await flush();
    expect(hiccups.watch).toMatchObject({ status: 502, attempt: 1 });
    expect(hiccups.watch!.again - Date.now()).toBe(2000);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1990);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(20);
    expect(calls).toHaveLength(2);
    expect(path(calls[1]!)).toBe('/api/broadcast/top');
    expect(hiccups.watch).toBeUndefined();
    calls[1]!.answer(200, { ok: 1 });
    await expect(top).resolves.toEqual({ ok: 1 });
  });

  it('three times: after 2, 5 and 15 seconds; the fourth error goes to who asked', async () => {
    const top = request('/api/broadcast/top', { purpose: 'watch' });
    const failed = expect(top).rejects.toMatchObject({ kind: 'refused', status: 503 });
    for (const [at, wait] of SERVER_WAITS.entries()) {
      calls[at]!.answer(503, 'Unavailable');
      await flush();
      expect(hiccups.watch).toMatchObject({ status: 503, attempt: at + 1 });
      await vi.advanceTimersByTimeAsync(wait - 10);
      expect(calls).toHaveLength(at + 1);
      await vi.advanceTimersByTimeAsync(20);
      expect(calls).toHaveLength(at + 2);
    }
    calls[3]!.answer(503, 'Unavailable');
    await failed;
    expect(hiccups.watch).toBeUndefined();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toHaveLength(4);
  });

  it('while it waits the queue goes on with the others, one at a time', async () => {
    const top = request('/api/broadcast/top', { purpose: 'watch' });
    calls[0]!.answer(502, '');
    await flush();
    const other = request('/api/account');
    await flush();
    expect(path(calls[1]!)).toBe('/api/account');
    // The wait ends while the other one is in flight: it takes its turn, it does not overlap.
    await vi.advanceTimersByTimeAsync(2100);
    expect(calls).toHaveLength(2);
    calls[1]!.answer(200, {});
    await other;
    await flush();
    expect(path(calls[2]!)).toBe('/api/broadcast/top');
    calls[2]!.answer(200, {});
    await top;
  });

  it('a move, an action of a game and anything that changes something are never asked twice', async () => {
    const move = request('/api/board/game/g/move/e2e4', { method: 'POST', priority: 'move' });
    calls[0]!.answer(502, '');
    await expect(move).rejects.toMatchObject({ kind: 'refused', status: 502 });
    await flush();
    const result = request('/api/puzzle/batch/mix', { method: 'POST', json: { solutions: [] }, purpose: 'puzzles' });
    calls[1]!.answer(500, '');
    await expect(result).rejects.toMatchObject({ kind: 'refused', status: 500 });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(calls).toHaveLength(2);
    // A POST that only reads says so, and is asked again like a GET.
    const game = request('/api/games/export/_ids', { method: 'POST', text: 'abcdefgh', purpose: 'review', reads: true });
    calls[2]!.answer(502, '');
    await flush();
    expect(hiccups.review).toMatchObject({ status: 502 });
    await vi.advanceTimersByTimeAsync(2010);
    calls[3]!.answer(200, {});
    await game;
  });

  it('withdrawn while it waits, it is never asked again', async () => {
    const abort = new AbortController();
    const top = request('/api/broadcast/top', { purpose: 'watch', signal: abort.signal });
    calls[0]!.answer(502, '');
    await flush();
    const gone = expect(top).rejects.toMatchObject({ kind: 'cancelled' });
    abort.abort();
    await gone;
    expect(hiccups.watch).toBeUndefined();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(calls).toHaveLength(1);
  });

  it('a 4xx is a refusal: told at once, never asked again', async () => {
    const top = request('/api/broadcast/top', { purpose: 'watch' });
    calls[0]!.answer(404, { error: 'Not found' });
    await expect(top).rejects.toMatchObject({ kind: 'refused', status: 404 });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(calls).toHaveLength(1);
  });
});

describe('a request whose answer stays open', () => {
  const seek = (): ReturnType<typeof longPost> => longPost('/api/board/seek', { rated: true, time: 10, increment: 0 });

  it('holds the queue only while it leaves, not while Lichess is silent', async () => {
    const post = seek();
    const next = request('/api/account');
    await flush();
    expect(calls.map(path)).toEqual(['/api/board/seek']);
    expect(String(calls[0]!.init.body)).toBe('rated=true&time=10&increment=0');
    await vi.advanceTimersByTimeAsync(1600);
    expect(calls.map(path)).toEqual(['/api/board/seek', '/api/account']);
    calls[1]!.answer(200, {});
    await next;
    // Ten seconds later Lichess says its first word.
    await vi.advanceTimersByTimeAsync(8400);
    const body = calls[0]!.open();
    await post.started;
    body.close();
    await expect(post.done).resolves.toBe('ended');
  });

  it('is cancelled at once, before Lichess has said anything, and frees the queue', async () => {
    const post = seek();
    const next = request('/api/challenge/ai', { method: 'POST', priority: 'game' });
    await flush();
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(300);
    post.cancel();
    await expect(post.started).rejects.toBeInstanceOf(LongPostRefused);
    await expect(post.done).resolves.toBe('cancelled');
    expect(calls[0]!.init.signal!.aborted).toBe(true);
    await flush();
    expect(calls.map(path)).toEqual(['/api/board/seek', '/api/challenge/ai']);
    calls[1]!.answer(200, { id: 'g' });
    await next;
  });

  it('cancelled while still waiting for its turn, it never leaves', async () => {
    const first = request('/api/account');
    const post = seek();
    post.cancel();
    calls[0]!.answer(200, {});
    await first;
    await expect(post.done).resolves.toBe('cancelled');
    await flush();
    expect(calls).toHaveLength(1);
  });

  it('does not wait behind a long read: the read gives way and says it was interrupted', async () => {
    const seen: unknown[] = [];
    const list = requestLines('/api/games/user/me', (value) => seen.push(value), { priority: 'background' });
    const body = calls[0]!.open();
    body.enqueue(line({ id: 'a' }));
    await flush();
    const cut = expect(list).rejects.toMatchObject({ kind: 'interrupted' });
    const post = seek();
    await cut;
    await flush();
    expect(seen).toEqual([{ id: 'a' }]);
    expect(path(calls[1]!)).toBe('/api/board/seek');
    post.cancel();
    await expect(post.done).resolves.toBe('cancelled');
  });

  it('a quick refusal is told with its reason', async () => {
    const post = seek();
    await flush();
    calls[0]!.answer(400, { error: 'Invalid time control' });
    await expect(post.started).rejects.toMatchObject({ status: 400, reason: 'Invalid time control' });
    await expect(post.done).resolves.toBe('broken');
  });

  it('a 429 stops everything for a minute', async () => {
    const post = seek();
    await flush();
    calls[0]!.answer(429, { error: 'Too many requests' });
    await expect(post.started).rejects.toMatchObject({ status: 429 });
    expect(pauseLeft()).toBe(60_000);
    await expect(seek().started).rejects.toMatchObject({ status: 429 });
    expect(calls).toHaveLength(1);
  });

  it('passes on what Lichess says, and ends when Lichess closes', async () => {
    const seen: unknown[] = [];
    const post = longPost('/api/challenge/amica', { keepAliveStream: true }, (value) => seen.push(value));
    await flush();
    const body = calls[0]!.open();
    await post.started;
    body.enqueue(line({ id: 'abc' }));
    body.enqueue(line({ done: 'accepted' }));
    body.close();
    await expect(post.done).resolves.toBe('ended');
    expect(seen).toEqual([{ id: 'abc' }, { done: 'accepted' }]);
  });
});
