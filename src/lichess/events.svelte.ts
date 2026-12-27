/**
 * The stream of events of the account: games that start and finish,
 * challenges that arrive and go. Lichess allows one per token: opening a
 * second one closes the first. So when the app is open in two tabs only one
 * of them holds it (a Web Lock decides which), and the other one says so
 * and offers to take over.
 */
import { openStream, type LiveStream } from './stream';

const LOCK = 'scacchi:lichess-events';

export const hub: {
  /** The stream is open and Lichess is answering. */
  live: boolean;
  /** Another tab of this browser holds the stream: nothing can be played here. */
  elsewhere: boolean;
  /** The connection is lost and is being tried again. */
  down: boolean;
  /** This tab is the one that holds the stream, live or not: the others ask it what is going on. */
  holds: boolean;
  /** Lichess refused the stream: why, and what happens next. Empty when it did not. */
  refused: string;
} = $state({ live: false, elsewhere: false, down: false, holds: false, refused: '' });

/** After a refusal that is not about the token the stream is asked again, once a minute. */
const REFUSED_WAIT = 60_000;
let retry: ReturnType<typeof setTimeout> | undefined;

type Listener = (event: { type: string } & Record<string, unknown>) => void;

let wanted = false;
let stream: LiveStream | null = null;
let release: (() => void) | null = null;
let listeners: Listener[] = [];
let waiters: (() => void)[] = [];
let lost: (() => void)[] = [];
let status: ((live: boolean) => void)[] = [];
/** Changes whenever the stream is started or stopped: an old lock request then knows it is stale. */
let epoch = 0;

/** Calls `listener` for every event. Returns a function that removes it. */
export function onEvent(listener: Listener): () => void {
  listeners.push(listener);
  return () => (listeners = listeners.filter((l) => l !== listener));
}

/** Calls `listener` when this tab stops being the one that plays. */
export function onLost(listener: () => void): () => void {
  lost.push(listener);
  return () => (lost = lost.filter((l) => l !== listener));
}

/** Calls `listener`, at once, whenever the stream becomes live or stops being so. */
export function onStatus(listener: (live: boolean) => void): () => void {
  status.push(listener);
  return () => (status = status.filter((l) => l !== listener));
}

function setLive(live: boolean): void {
  if (hub.live === live) return;
  hub.live = live;
  for (const listener of [...status]) listener(live);
}

/** Resolves when the stream is live: a seek must not start before. */
export function whenLive(): Promise<void> {
  return hub.live ? Promise.resolve() : new Promise((resolve) => waiters.push(resolve));
}

function open(): void {
  stream?.close();
  stream = openStream('/api/stream/event', {
    open: () => {
      setLive(true);
      hub.down = false;
      hub.refused = '';
      for (const resolve of waiters.splice(0)) resolve();
    },
    message: (value) => {
      if (value && typeof value === 'object' && typeof (value as { type?: unknown }).type === 'string') {
        for (const listener of [...listeners]) listener(value as Parameters<Listener>[0]);
      }
    },
    down: () => {
      setLive(false);
      hub.down = true;
    },
    // Lichess closes this stream only to make room for another one of the
    // same account: open again, but without fighting over it.
    end: () => {
      setLive(false);
      hub.down = true;
      return true;
    },
    // Neither the token nor too many requests: Lichess itself says no (a fault of its own, for
    // instance). A stream does not try again by itself after that; without it nothing can be
    // played and nothing else opens, so it is said, and asked again every minute.
    refused: (status) => {
      setLive(false);
      hub.down = true;
      hub.refused = `Lichess non apre il collegamento (errore ${status}): finché non lo apre da qui non si gioca. Riprovo da solo ogni minuto.`;
      clearTimeout(retry);
      retry = setTimeout(() => {
        if (wanted && hub.holds) open();
      }, REFUSED_WAIT);
    },
  });
}

function shut(): void {
  clearTimeout(retry);
  stream?.close();
  stream = null;
  setLive(false);
  hub.down = false;
  hub.refused = '';
}

function hold(mine: number): Promise<void> {
  if (mine !== epoch || !wanted) return Promise.resolve();
  hub.elsewhere = false;
  hub.holds = true;
  open();
  return new Promise<void>((resolve) => {
    release = () => {
      release = null;
      resolve();
    };
  });
}

function stolen(mine: number): void {
  if (mine !== epoch) return;
  release = null;
  shut();
  hub.holds = false;
  hub.elsewhere = true;
  for (const listener of [...lost]) listener();
  // In line again: when the other tab closes, this one takes the stream back.
  queue(mine);
}

function queue(mine: number): void {
  navigator.locks.request(LOCK, () => hold(mine)).catch(() => stolen(mine));
}

/** Opens the stream, if no other tab has it. Call when somebody logs in. */
export function startEvents(): void {
  if (wanted) return;
  wanted = true;
  const mine = ++epoch;
  if (!('locks' in navigator)) {
    void hold(mine);
    return;
  }
  navigator.locks
    .request(LOCK, { ifAvailable: true }, (lock) => {
      if (lock) return hold(mine);
      if (mine === epoch) {
        hub.elsewhere = true;
        queue(mine);
      }
      return undefined;
    })
    .catch(() => stolen(mine));
}

/** "Gioca qui": this tab takes the stream from the one that has it. */
export function playHere(): void {
  if (!wanted || !('locks' in navigator)) return;
  const mine = ++epoch;
  navigator.locks.request(LOCK, { steal: true }, () => hold(mine)).catch(() => stolen(mine));
}

/** Closes the stream and lets another tab have it. Call when the user logs out. */
export function stopEvents(): void {
  wanted = false;
  epoch++;
  shut();
  hub.holds = false;
  hub.elsewhere = false;
  release?.();
  waiters = [];
}
