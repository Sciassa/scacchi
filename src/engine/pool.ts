/**
 * The engines: Stockfish, each in a worker of its own. This is the only
 * place where one is created, and it asks `assistance` first, every time,
 * and again before every position. `closeEngines` ends them all at once:
 * `assistance` calls it the moment a game starts, the state becomes unknown
 * or a search for an opponent begins.
 *
 * The file is asked for only here, the first time an engine is needed: a
 * browser that never analyses a game never downloads it.
 */
import { allowed, onEngineStop } from '../play/assistance.svelte';
import type { Color } from '../review/game';

import type { Evaluator } from './run';
import { collector, searchCommands, type Found } from './uci';

const FILE = 'engine/stockfish-19-lite-single.js';
/** Megabytes of hash for each engine. */
const HASH = 32;
/** A download on a slow line, then the start: after this the engine is given up. */
const START_TIMEOUT = 45_000;

interface Running {
  readonly worker: Worker;
  end(): void;
}
const running = new Set<Running>();

/** How many workers of the engine exist now. */
export const engineCount = (): number => running.size;

/** Ends every engine, now. Whoever was waiting for an answer gets none. */
export function closeEngines(): void {
  for (const engine of [...running]) engine.end();
}
onEngineStop(closeEngines);

/** Cores minus two, from one to six; two at most on a phone. */
export function enginesFor(cores: number | undefined, phone: boolean): number {
  const free = Math.max(1, Math.min(6, Math.floor(cores ?? 2) - 2));
  return phone ? Math.min(2, free) : free;
}
export const onPhone = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (max-width: 900px)').matches;
export const engines = (): number => enginesFor(typeof navigator === 'undefined' ? undefined : navigator.hardwareConcurrency, onPhone());

let keeping: Promise<void> | null = null;
/**
 * Asks the browser to keep the engine once downloaded (`public/engine-cache.js`),
 * so that it starts without the network too. Without it everything works the
 * same, with the network.
 */
function keepEngine(): Promise<void> {
  keeping ??= (async () => {
    try {
      if (!('serviceWorker' in navigator)) return;
      const script = new URL('engine-cache.js', document.baseURI);
      if (!(await navigator.serviceWorker.getRegistration(script))) {
        // Without the network there is nothing to register, and trying would only fill the console.
        if (!navigator.onLine) return void (keeping = null);
        await navigator.serviceWorker.register(script);
      }
      // It may never be ready (a browser that refuses it without saying so): the engine does not wait for it.
      await Promise.race([navigator.serviceWorker.ready, new Promise((resolve) => setTimeout(resolve, 3000))]);
      if (navigator.serviceWorker.controller) return;
      // The first time: it takes the page in a moment, and then answers for the engine.
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
        setTimeout(resolve, 1500);
      });
    } catch {
      // Private window, old browser, no network: the engine comes from the network each time.
      keeping = null;
    }
  })();
  return keeping;
}

/** A new engine, ready to be asked; null when none may exist or it does not start. */
export async function openEngine(): Promise<Evaluator | null> {
  if (!allowed('engine') || typeof Worker === 'undefined') return null;
  await keepEngine();
  // The answer may have changed while waiting.
  if (!allowed('engine')) return null;

  let worker: Worker;
  try {
    worker = new Worker(new URL(FILE, document.baseURI));
  } catch {
    return null;
  }
  let closed = false;
  let search: { take(text: string): Found | null | undefined; done(found: Found | null): void } | null = null;
  let started: ((ok: boolean) => void) | null = null;
  const self: Running = {
    worker,
    end() {
      if (closed) return;
      closed = true;
      running.delete(self);
      worker.terminate();
      started?.(false);
      search?.done(null);
      search = null;
    },
  };
  running.add(self);

  worker.onerror = () => self.end();
  worker.onmessage = ({ data }: MessageEvent<unknown>) => {
    if (typeof data !== 'string') return;
    for (const text of data.split('\n')) {
      if (text === 'uciok') {
        worker.postMessage(`setoption name Hash value ${HASH}`);
        worker.postMessage('isready');
      } else if (text === 'readyok') started?.(true);
      else if (search) {
        const found = search.take(text);
        if (found === undefined) continue;
        const done = search.done;
        search = null;
        done(found);
      }
    }
  };

  const ok = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), START_TIMEOUT);
    started = (value) => {
      clearTimeout(timer);
      started = null;
      resolve(value);
    };
    worker.postMessage('uci');
  });
  if (!ok || closed) {
    self.end();
    return null;
  }

  return {
    evaluate(fen: string, turn: Color, nodes: number, lines: number): Promise<Found | null> {
      // Asked again before every position: a game may have started since the last one.
      if (closed || search) return Promise.resolve(null);
      if (!allowed('engine')) {
        self.end();
        return Promise.resolve(null);
      }
      return new Promise((resolve) => {
        search = { take: collector(turn, nodes).take, done: resolve };
        for (const command of searchCommands(fen, nodes, lines)) worker.postMessage(command);
      });
    },
    fresh() {
      if (!closed) worker.postMessage('ucinewgame');
    },
    close: () => self.end(),
  };
}
