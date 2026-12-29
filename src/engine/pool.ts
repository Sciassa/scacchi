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

import type { Edition } from './record';
import type { Evaluator } from './run';
import { collector, searchCommands, type Found } from './uci';

/** The two files of each edition, as the build serves them: the script a worker is made of, and what it loads. */
export const ENGINE_FILES: Readonly<Record<Edition, readonly [script: string, wasm: string]>> = {
  lite: ['engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm'],
  full: ['engine/stockfish-19-single.js', 'engine/stockfish-19-single.wasm'],
};
/** The bytes of the complete edition, script and module: what its download counts up to. `tools/engine-check.mjs` compares it with the files. */
export const FULL_BYTES = 99_197_314;
/** Where `public/engine-cache.js` keeps the files. */
export const ENGINE_CACHE = 'scacchi-engine-19-lite';
/** Megabytes of hash for each engine. */
const HASH = 32;
/** A download on a slow line, then the start: after this the engine is given up. */
const START_TIMEOUT = 45_000;

/** What an engine is for: the analysis of a game, or a question on one position (`probe.ts`). */
export type Role = 'analysis' | 'probe';
interface Running {
  readonly worker: Worker;
  readonly edition: Edition;
  readonly role: Role;
  end(): void;
}
const running = new Set<Running>();

/** How many workers of the engine exist now. */
export const engineCount = (): number => running.size;

const closing = new Set<() => void>();
/** Whatever else must stop when no engine may exist: the download of the complete edition. */
export function onEnginesClosed(stop: () => void): void {
  closing.add(stop);
}

/** Ends every engine, now. Whoever was waiting for an answer gets none. */
export function closeEngines(): void {
  for (const engine of [...running]) engine.end();
  for (const stop of closing) stop();
}
onEngineStop(closeEngines);

let broke: () => void = () => {};
/** Called when a complete engine does not start, or dies at work: the app then goes back to the light one. */
export function onFullBroken(tell: () => void): void {
  broke = tell;
}

/** Cores minus two, from one to six; two at most on a phone. */
export function enginesFor(cores: number | undefined, phone: boolean): number {
  const free = Math.max(1, Math.min(6, Math.floor(cores ?? 2) - 2));
  return phone ? Math.min(2, free) : free;
}
export const onPhone = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (max-width: 900px)').matches;
/**
 * How many complete engines at once. Each takes about 520 MB, against 176
 * for the light one: three at most, two with 8 GB or with a browser that
 * does not say how much memory there is, one with less. Never more than the
 * cores allow.
 */
export function fullEnginesFor(cores: number | undefined, memory: number | undefined): number {
  const byMemory = memory === undefined ? 2 : memory > 8 ? 3 : memory >= 8 ? 2 : 1;
  return Math.min(enginesFor(cores, false), byMemory);
}
const memoryOf = (): number | undefined => {
  const memory = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { deviceMemory?: unknown }).deviceMemory;
  return typeof memory === 'number' ? memory : undefined;
};
export const engines = (edition: Edition = 'lite'): number => {
  const cores = typeof navigator === 'undefined' ? undefined : navigator.hardwareConcurrency;
  return edition === 'full' ? fullEnginesFor(cores, memoryOf()) : enginesFor(cores, onPhone());
};

let keeping: Promise<void> | null = null;
/**
 * Asks the browser to keep the engine once downloaded (`public/engine-cache.js`),
 * so that it starts without the network too. Without it everything works the
 * same, with the network.
 */
export function keepEngine(): Promise<void> {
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

/**
 * A new engine, ready to be asked; null when none may exist or it does not
 * start. A complete engine that does not start, or that dies while it works
 * (memory, most of the time), is told to `onFullBroken`.
 */
export async function openEngine(edition: Edition = 'lite', role: Role = 'analysis'): Promise<Evaluator | null> {
  if (!allowed('engine') || typeof Worker === 'undefined') return null;
  await keepEngine();
  // The answer may have changed while waiting.
  if (!allowed('engine')) return null;
  // Never more complete engines than the memory allows: one that only answers a question makes room for the analysis.
  if (edition === 'full') {
    const others = [...running].filter((engine) => engine.edition === 'full');
    if (others.length >= engines('full')) {
      const idle = others.find((engine) => engine.role === 'probe');
      if (role === 'probe' || !idle) return null;
      idle.end();
    }
  }

  let worker: Worker;
  try {
    worker = new Worker(new URL(ENGINE_FILES[edition][0], document.baseURI));
  } catch {
    if (edition === 'full') broke();
    return null;
  }
  let closed = false;
  let search: { take(text: string): Found | null | undefined; done(found: Found | null): void } | null = null;
  let started: ((ok: boolean) => void) | null = null;
  const self: Running = {
    worker,
    edition,
    role,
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

  worker.onerror = () => {
    const alive = !closed;
    self.end();
    if (alive && edition === 'full') broke();
  };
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
    // Not ended from outside (a game, a search): it did not start by itself.
    if (!closed && edition === 'full' && allowed('engine')) broke();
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
    set(name: string, value: number) {
      if (!closed && !search) worker.postMessage(`setoption name ${name} value ${value}`);
    },
    close: () => self.end(),
  };
}
