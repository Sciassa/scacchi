import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connectSession, resetQueue } from './http.svelte';
import { openStream, retryDelay } from './stream';

interface Call {
  readonly url: string;
  readonly signal: AbortSignal;
  /** Lichess answers 200 and the body starts. */
  accept: () => ReadableStreamDefaultController<Uint8Array>;
  answer: (status: number) => void;
  fail: () => void;
}

let calls: Call[];
let wake: Record<string, () => void>;
const line = (value: unknown): Uint8Array => new TextEncoder().encode(`${JSON.stringify(value)}\n`);
const EMPTY = new TextEncoder().encode('\n');
const tick = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  wake = {};
  resetQueue();
  connectSession({ token: () => 'lio_test', unauthorized: () => {} });
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    addEventListener: (name: string, fn: () => void) => (wake[name] = fn),
    removeEventListener: () => {},
  });
  vi.stubGlobal('addEventListener', (name: string, fn: () => void) => (wake[name] = fn));
  vi.stubGlobal('removeEventListener', () => {});
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit) => {
      return new Promise<Response>((resolve, reject) => {
        const signal = init.signal!;
        let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
        signal.addEventListener('abort', () => {
          const error = new DOMException('aborted', 'AbortError');
          reject(error);
          try {
            controller?.error(error);
          } catch {
            // Already closed.
          }
        });
        calls.push({
          url,
          signal,
          accept: () => {
            const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
            resolve(new Response(body, { status: 200 }));
            return controller!;
          },
          answer: (status) => resolve(new Response('{}', { status })),
          fail: () => reject(new TypeError('Failed to fetch')),
        });
      });
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a stream that stays open', () => {
  it('delivers what arrives, and says when it is live', async () => {
    const got: unknown[] = [];
    const open = vi.fn();
    const stream = openStream('/api/stream/event', { open, message: (v) => got.push(v) });
    expect(calls[0]!.url).toBe('https://lichess.org/api/stream/event');
    const body = calls[0]!.accept();
    await tick(0);
    expect(open).toHaveBeenCalledOnce();
    body.enqueue(line({ type: 'gameStart' }));
    body.enqueue(EMPTY);
    await tick(0);
    expect(got).toEqual([{ type: 'gameStart' }]);
    stream.close();
    expect(calls[0]!.signal.aborted).toBe(true);
  });

  it('survives on the empty lines, and reopens after 15 seconds of silence', async () => {
    const down = vi.fn();
    const stream = openStream('/api/stream/event', { message: () => {}, down });
    const body = calls[0]!.accept();
    await tick(0);
    // An empty line every 7 seconds, as Lichess sends them: nothing happens.
    for (let i = 0; i < 5; i++) {
      await tick(7000);
      body.enqueue(EMPTY);
    }
    await tick(0);
    expect(calls).toHaveLength(1);
    expect(down).not.toHaveBeenCalled();

    // Then nothing at all. The connection is still open: only the clock can tell.
    await tick(14_900);
    expect(calls).toHaveLength(1);
    await tick(200);
    expect(calls[0]!.signal.aborted).toBe(true);
    expect(down).toHaveBeenCalledOnce();
    await tick(1000);
    expect(calls).toHaveLength(2);
    stream.close();
  });

  it('waits 1, 2, 4, 8 and then 10 seconds between attempts', async () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(retryDelay)).toEqual([1000, 2000, 4000, 8000, 10_000, 10_000, 10_000]);
    const stream = openStream('/api/board/game/stream/abc', { message: () => {} });
    const waits = [1000, 2000, 4000, 8000, 10_000, 10_000];
    for (let i = 0; i < waits.length; i++) {
      calls[i]!.fail();
      await tick(waits[i]! - 50);
      expect(calls).toHaveLength(i + 1);
      await tick(60);
      expect(calls).toHaveLength(i + 2);
    }
    // Once it works the count starts again.
    calls.at(-1)!.accept();
    await tick(0);
    calls.at(-1)!.signal.dispatchEvent(new Event('abort'));
    stream.close();
  });

  it('skips the wait when the network comes back', async () => {
    const stream = openStream('/api/stream/event', { message: () => {} });
    calls[0]!.fail();
    await tick(0);
    await tick(1000);
    calls[1]!.fail();
    await tick(100);
    expect(calls).toHaveLength(2);
    wake.online!();
    await tick(0);
    expect(calls).toHaveLength(3);
    stream.close();
  });

  it('asks who opened it what to do when Lichess closes it', async () => {
    const stay = openStream('/api/stream/event', { message: () => {}, end: () => true });
    calls[0]!.accept().close();
    await tick(1000);
    expect(calls).toHaveLength(2);
    stay.close();

    const over = openStream('/api/board/game/stream/abc', { message: () => {}, end: () => false });
    calls[2]!.accept().close();
    await tick(30_000);
    expect(calls).toHaveLength(3);
    over.close();
  });

  it('does not insist when Lichess refuses, and reports a dead token', async () => {
    const refused = vi.fn();
    openStream('/api/board/game/stream/nope', { message: () => {}, refused });
    calls[0]!.answer(404);
    await tick(30_000);
    expect(refused).toHaveBeenCalledWith(404);
    expect(calls).toHaveLength(1);

    const unauthorized = vi.fn();
    connectSession({ token: () => 'lio_test', unauthorized });
    openStream('/api/stream/event', { message: () => {} });
    calls[1]!.answer(401);
    await tick(30_000);
    expect(unauthorized).toHaveBeenCalledOnce();
    expect(calls).toHaveLength(2);
  });

  it('waits a full minute after a 429', async () => {
    const stream = openStream('/api/stream/event', { message: () => {} });
    calls[0]!.answer(429);
    await tick(59_000);
    expect(calls).toHaveLength(1);
    await tick(1100);
    expect(calls).toHaveLength(2);
    stream.close();
  });
  it('reads something other than ndjson, with its own patience', async () => {
    // A broadcast sends whole PGNs and may be silent for a long while between two moves.
    const got: unknown[] = [];
    const read = async (body: ReadableStream<Uint8Array>, onMessage: (value: unknown) => void, onBeat: () => void): Promise<void> => {
      const reader = body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        onBeat();
        onMessage(new TextDecoder().decode(value));
      }
    };
    const stream = openStream('/api/stream/broadcast/round/abcdefgh.pgn', { message: (v) => got.push(v) }, { accept: 'application/x-chess-pgn', read, silence: 120_000 });
    expect((vi.mocked(fetch).mock.calls[0]![1] as { headers: Record<string, string> }).headers.Accept).toBe('application/x-chess-pgn');
    const body = calls[0]!.accept();
    await tick(0);
    body.enqueue(new TextEncoder().encode('1. e4 *'));
    await tick(0);
    expect(got).toEqual(['1. e4 *']);
    // A minute and a half without a move: still the same connection.
    await tick(90_000);
    expect(calls).toHaveLength(1);
    await tick(31_000);
    expect(calls[0]!.signal.aborted).toBe(true);
    stream.close();
  });

  it('asks the gate before every connection, and stops for good when it says no', async () => {
    let allowed = true;
    const refused = vi.fn();
    const stream = openStream('/api/stream/broadcast/round/abcdefgh.pgn', { message: () => {}, refused }, { gate: () => allowed });
    expect(calls).toHaveLength(1);
    calls[0]!.fail();
    await tick(0);
    // A game began meanwhile: the stream is not opened again.
    allowed = false;
    await tick(1000);
    expect(calls).toHaveLength(1);
    expect(refused).toHaveBeenCalledWith(0);
    await tick(60_000);
    expect(calls).toHaveLength(1);
    stream.close();

    const never = openStream('/api/stream/broadcast/round/abcdefgh.pgn', { message: () => {}, refused }, { gate: () => false });
    expect(calls).toHaveLength(1);
    never.close();
  });
});
