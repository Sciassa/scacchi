/**
 * The sample Lichess as a transport: the request queue asks it instead of
 * the network, and gets real `Response`s. Everything above the transport —
 * queue, fair-play gate, readers, stores, views — is the same code that
 * talks to the real Lichess.
 */
import { EXPLORER, LICHESS, TABLEBASE } from '../lichess/config';
import type { Transport } from '../lichess/http.svelte';
import type { SampleAnswer, SampleHost, SampleLichess } from './lichess';

const HOSTS: Readonly<Record<string, SampleHost>> = { [LICHESS]: 'lichess', [EXPLORER]: 'explorer', [TABLEBASE]: 'tablebase' };

export interface SampleTransportOptions {
  /** Where a request the sample does not answer goes. Without it: 404, and nothing leaves the browser. */
  readonly fallback?: Transport;
  /** Milliseconds before an answer: long enough to see that something was asked. */
  readonly delay?: number;
  /** Milliseconds between two versions of a paced answer, and between two moves of the broadcast. */
  readonly pace?: number;
  readonly movePace?: number;
}

const wait = (ms: number, signal?: AbortSignal | null): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(timer), reject(new DOMException('Aborted', 'AbortError'))), { once: true });
  });

/**
 * A body that arrives in pieces: the first ones at once or `pace` apart,
 * then whatever `more` gives every `pace` milliseconds, for as long as the
 * reader stays (null means "nothing now").
 */
function pieces(first: readonly string[], pace: number, signal: AbortSignal | null | undefined, more?: () => string | null): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new ReadableStream({
    start(controller) {
      signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          try {
            controller.error(new DOMException('Aborted', 'AbortError'));
          } catch {
            // Already closed.
          }
        },
        { once: true },
      );
      const queue = [...first];
      const tick = (): void => {
        if (more) {
          // Everything there is, at once; then one piece at a time.
          if (queue.length > 0) for (const piece of queue.splice(0)) controller.enqueue(encoder.encode(piece));
          else {
            const piece = more();
            if (piece !== null) controller.enqueue(encoder.encode(piece));
          }
        } else {
          controller.enqueue(encoder.encode(queue.shift()!));
          if (queue.length === 0) return controller.close();
        }
        timer = setTimeout(tick, pace);
      };
      if (queue.length === 0 && !more) controller.close();
      else tick();
    },
    cancel() {
      clearTimeout(timer);
    },
  });
}

function responseOf(answer: SampleAnswer, pace: number, signal?: AbortSignal | null): Response {
  const headers = new Headers(answer.headers);
  if (answer.status === 204) return new Response(null, { status: 204, headers });
  if (answer.lines) {
    headers.set('Content-Type', 'application/x-ndjson');
    const lines = answer.lines.map((line) => `${JSON.stringify(line)}\n`);
    return new Response(answer.paced ? pieces(lines, pace, signal) : lines.join(''), { status: answer.status, headers });
  }
  if (answer.text !== undefined) {
    headers.set('Content-Type', answer.type ?? 'text/plain');
    return new Response(answer.text, { status: answer.status, headers });
  }
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(answer.json ?? {}), { status: answer.status, headers });
}

export function sampleTransport(sample: SampleLichess, options: SampleTransportOptions = {}): Transport {
  const { fallback, delay = 90, pace = 900, movePace = 2600 } = options;
  return async (url, init) => {
    const address = new URL(url);
    const host = HOSTS[address.origin];
    const method = (init.method ?? 'GET').toUpperCase();
    const signal = init.signal;
    const body = init.body instanceof URLSearchParams ? init.body.toString() : typeof init.body === 'string' ? init.body : '';

    if (host === 'lichess' && method === 'GET') {
      const live = /^\/api\/stream\/broadcast\/round\/(\w+)\.pgn$/.exec(address.pathname);
      if (live?.[1] === sample.broadcast.roundId) {
        await wait(delay, signal);
        const all = sample.broadcast.boards.map((board) => `${sample.broadcast.pgn(board)}\n\n`);
        const moves = (): string | null => {
          const moved = sample.broadcast.step();
          return moved === null ? null : `${moved}\n\n`;
        };
        return new Response(pieces(all, movePace, signal, moves), { status: 200, headers: { 'Content-Type': 'application/x-chess-pgn' } });
      }
    }

    const answer = host ? sample.answer({ method, host, path: address.pathname, query: address.searchParams, body }) : null;
    if (!answer) {
      if (fallback) return fallback(url, init);
      await wait(delay, signal);
      return new Response(JSON.stringify({ error: 'Not found.' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    }
    await wait(delay, signal);
    return responseOf(answer, pace, signal);
  };
}
