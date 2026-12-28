/**
 * A stream of Lichess that stays open whatever happens. If nothing arrives
 * for 15 seconds (Lichess sends an empty line every 7) the connection is
 * considered dead: it is closed and opened again after 1, 2, 4, 8 and then
 * 10 seconds. When the network comes back, or the tab is shown again, the
 * wait is skipped.
 *
 * Streams do not go through the queue of requests: Lichess allows them
 * beside it.
 */
import { addressOf, authorization, pauseLeft, reportUnauthorized, send, startPause } from './http.svelte';
import { readNdjson } from './ndjson';

export const SILENCE_LIMIT = 15_000;
const WAITS = [1000, 2000, 4000, 8000] as const;
const LONGEST_WAIT = 10_000;

/** How long to wait before the n-th attempt in a row (the first is 0). */
export const retryDelay = (attempt: number): number => WAITS[attempt] ?? LONGEST_WAIT;

export interface StreamHandlers {
  /** Lichess answered: the stream is live. Called again after every reconnection. */
  open?: () => void;
  message: (value: unknown) => void;
  /** The connection was lost, or went silent. A new attempt is on its way. */
  down?: () => void;
  /** Lichess closed the stream itself. Return true to open it again. */
  end?: () => boolean;
  /** Lichess refused the stream (for instance 404): it is not tried again. */
  refused?: (status: number) => void;
}

export interface LiveStream {
  close(): void;
}

export interface StreamOptions {
  /** What is asked for: ndjson unless said otherwise. */
  readonly accept?: string;
  /** How the body is read: `onMessage` for each thing that arrives, `onBeat` for every sign of life. */
  readonly read?: (body: ReadableStream<Uint8Array>, onMessage: (value: unknown) => void, onBeat: () => void) => Promise<void>;
  /** How long a silence means a dead connection. Streams that send no empty lines need more patience. */
  readonly silence?: number;
  /** Asked before every connection, the first and each one after: false closes the stream for good (`refused(0)`). */
  readonly gate?: () => boolean;
  /** Opened without the token: for what Lichess gives to anyone. */
  readonly anonymous?: boolean;
}

export function openStream(path: string, handlers: StreamHandlers, options: StreamOptions = {}): LiveStream {
  const silence = options.silence ?? SILENCE_LIMIT;
  const read = options.read ?? readNdjson;
  let closed = false;
  let attempt = 0;
  let abort: AbortController | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let lastBeat = 0;
  let live = false;

  const beat = (): void => {
    lastBeat = performance.now();
    clearTimeout(watchdog);
    watchdog = setTimeout(() => abort?.abort(), silence);
  };

  const again = (): void => {
    if (closed) return;
    clearTimeout(watchdog);
    clearTimeout(retry);
    abort = null;
    const wait = Math.max(retryDelay(attempt), pauseLeft());
    attempt++;
    retry = setTimeout(connect, wait);
  };

  async function connect(): Promise<void> {
    if (closed) return;
    clearTimeout(retry);
    retry = undefined;
    if (options.gate && !options.gate()) {
      close();
      handlers.refused?.(0);
      return;
    }
    const mine = (abort = new AbortController());
    live = false;
    beat();
    try {
      const response = await send(addressOf(path), {
        headers: { Accept: options.accept ?? 'application/x-ndjson', ...(options.anonymous ? {} : authorization()) },
        signal: mine.signal,
      });
      if (closed || abort !== mine) return;
      if (response.status === 401 && !options.anonymous) {
        close();
        reportUnauthorized();
        return;
      }
      if (response.status === 429) {
        startPause();
        handlers.down?.();
        again();
        return;
      }
      if (!response.ok || !response.body) {
        close();
        handlers.refused?.(response.status);
        return;
      }
      live = true;
      attempt = 0;
      beat();
      handlers.open?.();
      await read(
        response.body,
        (value) => {
          if (!closed && abort === mine) handlers.message(value);
        },
        beat,
      );
      if (closed || abort !== mine) return;
      // The server said goodbye. Whoever asked decides whether that is the end.
      live = false;
      if (handlers.end?.()) again();
      else close();
    } catch {
      if (closed || abort !== mine) return;
      live = false;
      handlers.down?.();
      again();
    }
  }

  /** The network is back, or the tab is in front again: no reason to wait. */
  const hurry = (): void => {
    if (closed || document.visibilityState === 'hidden') return;
    if (retry !== undefined) {
      attempt = 0;
      void connect();
    } else if (live && performance.now() - lastBeat > silence) {
      // Timers sleep with the computer: the silence was not noticed in time.
      abort?.abort();
    }
  };

  function close(): void {
    if (closed) return;
    closed = true;
    clearTimeout(retry);
    clearTimeout(watchdog);
    removeEventListener('online', hurry);
    document.removeEventListener('visibilitychange', hurry);
    abort?.abort();
    abort = null;
  }

  addEventListener('online', hurry);
  document.addEventListener('visibilitychange', hurry);
  void connect();
  return { close };
}
