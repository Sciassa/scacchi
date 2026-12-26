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
import { LICHESS } from './config';
import { authorization, pauseLeft, reportUnauthorized, slot, startPause } from './http.svelte';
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

export function openStream(path: string, handlers: StreamHandlers): LiveStream {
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
    watchdog = setTimeout(() => abort?.abort(), SILENCE_LIMIT);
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
    const mine = (abort = new AbortController());
    live = false;
    beat();
    try {
      const response = await fetch(LICHESS + path, {
        headers: { Accept: 'application/x-ndjson', ...authorization() },
        signal: mine.signal,
      });
      if (closed || abort !== mine) return;
      if (response.status === 401) {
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
      await readNdjson(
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
    } else if (live && performance.now() - lastBeat > SILENCE_LIMIT) {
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

/**
 * A POST whose answer stays open: a seek, or a challenge kept alive. It is
 * never repeated by itself. Closing it is how the request is withdrawn.
 */
export interface LongPost {
  /** How it ended: Lichess closed it, we cancelled, or it broke. */
  readonly done: Promise<'ended' | 'cancelled' | 'broken'>;
  cancel(): void;
}

export class LongPostRefused extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(`Lichess refused: ${status}`);
  }
}

/**
 * Resolves when Lichess has accepted the request and the answer is flowing;
 * rejects with `LongPostRefused` when it says no.
 */
export async function longPost(
  path: string,
  form: Readonly<Record<string, string | number | boolean>>,
  onValue: (value: unknown) => void = () => {},
): Promise<LongPost> {
  const wait = pauseLeft();
  if (wait > 0) throw new LongPostRefused(429, '');
  const abort = new AbortController();
  let cancelled = false;
  let response: Response;
  try {
    // Until Lichess starts answering this is a request like any other: it takes its turn.
    response = await slot(() =>
      fetch(LICHESS + path, {
        method: 'POST',
        headers: { Accept: 'application/x-ndjson', ...authorization() },
        body: new URLSearchParams(Object.entries(form).map(([k, v]) => [k, String(v)])),
        signal: abort.signal,
      }),
    );
  } catch {
    throw new LongPostRefused(0, '');
  }
  if (response.status === 429) startPause();
  if (response.status === 401) reportUnauthorized();
  if (!response.ok || !response.body) {
    const reason = await response.json().then(
      (body: { error?: unknown }) => (typeof body.error === 'string' ? body.error : JSON.stringify(body.error ?? '')),
      () => '',
    );
    throw new LongPostRefused(response.status, reason);
  }
  const done = readNdjson(response.body, onValue).then(
    (): 'ended' | 'cancelled' => (cancelled ? 'cancelled' : 'ended'),
    (): 'broken' | 'cancelled' => (cancelled ? 'cancelled' : 'broken'),
  );
  return {
    done,
    cancel: () => {
      cancelled = true;
      abort.abort();
    },
  };
}
