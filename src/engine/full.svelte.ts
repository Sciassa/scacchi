/**
 * The complete edition of Stockfish: about 99 MB, for a computer. It is
 * downloaded once, by itself, and kept in this browser beside the light one
 * (`public/engine-cache.js`); until it is here the light one analyses, so
 * nobody waits for it. On a phone there is only the light one.
 *
 * Fair play holds for the download as for the engine: it starts only when
 * an engine may exist, and it is cut the moment a game starts, the state
 * becomes unknown or a search for an opponent begins (`onEnginesClosed`).
 * A download that was cut starts again from the beginning, later.
 */
import { allowed } from '../play/assistance.svelte';

import { ENGINE_CACHE, ENGINE_FILES, FULL_BYTES, keepEngine, onEnginesClosed, onFullBroken, onPhone } from './pool';
import type { Edition } from './record';
import { readSettings, saveSettings } from './settings';

export const full: {
  /** What the person wants. On a phone it is not asked. */
  choice: Edition;
  readonly phone: boolean;
  /** Both files are in this browser. */
  kept: boolean;
  /** The download is going on, and how far it is, in bytes. */
  loading: boolean;
  got: number;
  /** Why the download did not happen, and what to do; empty when there is nothing to say. */
  problem: string;
  /** Why the complete engine was given up in this visit, though it is here. */
  fell: string;
} = $state({ choice: readSettings().edition ?? 'full', phone: onPhone(), kept: false, loading: false, got: 0, problem: '', fell: '' });

/** Megabytes, as they are said on the screen. */
export const FULL_MB = Math.round(FULL_BYTES / 1e6);

/**
 * The engine that analyses now: the complete one only when it is wanted, it
 * is here, it has not failed, and the page is answered by the worker that
 * keeps it (after a forced reload it is not: 99 MB would come from the
 * network at every start).
 */
export const editionNow = (): Edition =>
  !full.phone && full.choice === 'full' && full.kept && full.fell === '' && navigator.serviceWorker?.controller != null ? 'full' : 'lite';

const address = (file: string): URL => new URL(file, document.baseURI);

let looked: Promise<void> | null = null;
/** Looks whether the complete edition is already in this browser. */
export function lookForFull(): Promise<void> {
  looked ??= (async () => {
    try {
      if (full.phone || typeof caches === 'undefined') return;
      const cache = await caches.open(ENGINE_CACHE);
      const found = await Promise.all(ENGINE_FILES.full.map((file) => cache.match(address(file).pathname)));
      full.kept = found.every(Boolean);
    } catch {
      // No cache in this browser: the light one, from the network.
    }
  })();
  return looked;
}

let cut: AbortController | null = null;
onEnginesClosed(() => cut?.abort());
onFullBroken(() => {
  full.fell = 'Il motore completo non è partito su questo computer, di solito per la memoria: da adesso analizza il leggero.';
});

class Refused extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

/**
 * Downloads the complete edition, if it is wanted and not here. Safe to call
 * often: one download at a time, and none while no engine may exist.
 */
export async function fetchFull(): Promise<void> {
  if (full.phone || full.choice !== 'full' || full.loading || typeof window === 'undefined') return;
  await lookForFull();
  if (full.kept || full.loading || full.choice !== 'full' || !allowed('engine')) return;
  if (typeof caches === 'undefined') return void (full.problem = 'Questo browser non può tenere da parte il motore completo: resta il leggero.');
  if (!navigator.onLine) return void (full.problem = 'Senza rete il motore completo non si può scaricare: resta il leggero. Riprova quando la rete torna.');
  full.loading = true;
  full.got = 0;
  full.problem = '';
  const mine = (cut = new AbortController());
  try {
    // The page is given to the worker that will answer for these files: without it they would be downloaded at every start.
    await keepEngine();
    if (!navigator.serviceWorker?.controller) throw new Refused(0);
    if (!allowed('engine')) return;
    const parts: { file: string; type: string; chunks: Uint8Array<ArrayBuffer>[] }[] = [];
    let got = 0;
    let said = 0;
    for (const file of ENGINE_FILES.full) {
      const from = address(file);
      // `direct`: the caching worker lets this one through, so that its progress can be read here.
      from.searchParams.set('direct', '1');
      const answer = await fetch(from, { signal: mine.signal, cache: 'no-store' });
      if (!answer.ok || !answer.body) throw new Refused(answer.status);
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      const reader = answer.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value as Uint8Array<ArrayBuffer>);
        got += value.byteLength;
        // The screen is told a few times a second, not at every piece.
        if (Date.now() - said > 250) {
          said = Date.now();
          full.got = got;
        }
      }
      parts.push({ file, type: file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', chunks });
    }
    if (got !== FULL_BYTES) throw new Refused(-1);
    // All of it has arrived: what is left is writing it down here, and there is nothing to cut any more.
    if (cut === mine) cut = null;
    const cache = await caches.open(ENGINE_CACHE);
    for (const part of parts) await cache.put(address(part.file).pathname, new Response(new Blob(part.chunks, { type: part.type }), { headers: { 'content-type': part.type } }));
    full.got = got;
    full.kept = true;
  } catch (error) {
    if (mine.signal.aborted) return;
    full.problem =
      error instanceof Refused
        ? error.status === 0
          ? 'Questo browser non tiene da parte i file del motore (finestra privata?): resta il leggero.'
          : error.status === -1
            ? 'Il motore completo è arrivato a metà: resta il leggero. Riprova.'
            : `Il sito non manda il motore completo (errore ${error.status}): resta il leggero. Riprova tra poco.`
        : error instanceof DOMException && error.name === 'QuotaExceededError'
          ? 'In questo browser non c’è spazio per il motore completo: resta il leggero.'
          : 'Il motore completo non arriva: la rete è caduta. Resta il leggero; riprova quando torna.';
  } finally {
    if (cut === mine) cut = null;
    full.loading = false;
    // Cut, and an engine may exist again already (the game was called off at once): it starts again.
    if (mine.signal.aborted) queueMicrotask(() => void fetchFull());
  }
}

/** The choice in Aspetto. Choosing the complete one starts its download, if it is not here. */
export function chooseEdition(choice: Edition): void {
  full.choice = choice;
  full.problem = '';
  saveSettings({ edition: choice });
  if (choice === 'full') {
    // Asked for again: what went wrong in this visit is tried once more.
    full.fell = '';
    void fetchFull();
  } else cut?.abort();
}
