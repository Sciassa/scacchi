// @vitest-environment node
import 'fake-indexeddb/auto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SampleLichess } from '../demo/lichess';
import { sampleTransport } from '../demo/transport';
import { resetQueue, useTransport, type Transport } from '../lichess/http.svelte';
import { connectGate, gameFinished, gameStarted, setKnown } from '../play/assistance.svelte';
import { useDatabase } from '../store/db';
import { gameById, openArchive } from './archive.svelte';
import type { StoredGame } from './game';
import { awaitAnalysis, besideFeatures, checkAgain, GIVE_UP, lichessGameUrl, onAnalysis, POLL, stopWaiting, waiting } from './waiting.svelte';

// These tests are about an account: in the demo the analysis arrives by itself.
vi.mock('../lichess/who.svelte', async (original) => ({ ...(await original<typeof import('../lichess/who.svelte')>()), inDemo: () => false }));

const kept = new Map<string, string>();
globalThis.localStorage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key), clear: () => kept.clear() } as Storage;

let sample: SampleLichess;
let asked: string[] = [];
let owner = 0;
let id = '';

/** A turn of the loop that fake timers leave alone (Node has it; the types of the browser do not). */
const turn = (globalThis as unknown as { setImmediate: (run: () => void) => void }).setImmediate;
const exportsOf = (game: string): number => asked.filter((path) => path === `/api/games/export/_ids:${game}`).length;
/** Lets fake time pass, and the answers (which are real promises) come back. */
async function pass(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1000) {
    await vi.advanceTimersByTimeAsync(Math.min(1000, left));
    // The archive answers through IndexedDB, which takes a good number of turns of the loop.
    for (let i = 0; i < 10; i++) await new Promise<void>((resolve) => turn(resolve));
  }
}

/** "Check again", with the time its answer needs to be stored. */
async function again(): Promise<void> {
  const done = checkAgain();
  await pass(2000);
  await done;
}

beforeEach(async () => {
  asked = [];
  resetQueue();
  connectGate();
  setKnown(true, true);
  sample = new SampleLichess();
  const inner = sampleTransport(sample, { delay: 0 });
  const transport: Transport = (url, init) => {
    asked.push(`${new URL(url).pathname}${typeof init?.body === 'string' ? `:${init.body}` : ''}`);
    return inner(url, init);
  };
  useTransport(transport);
  useDatabase(`waiting-${++owner}`);
  await openArchive();
  id = sample.state.unanalysed[0]!;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  stopWaiting();
  vi.useRealTimers();
  setKnown(true, true);
  useTransport(null);
});

describe('waiting for an analysis of Lichess', () => {
  it('asks for the game every ten seconds and starts by itself when the analysis is there', async () => {
    const arrived: StoredGame[] = [];
    awaitAnalysis({ id, me: 'white' }, (game) => arrived.push(game), false);
    expect(waiting).toMatchObject({ id, state: 'asking' });
    // Half a turn off the beat: each step below ends between two checks, with time for the answer to be stored.
    await pass(POLL / 2);
    expect(exportsOf(id)).toBe(0);
    await pass(POLL);
    expect(exportsOf(id)).toBe(1);
    await pass(POLL);
    expect(exportsOf(id)).toBe(2);
    expect(arrived).toHaveLength(0);

    sample.analyse(id);
    await pass(POLL);
    expect(arrived).toHaveLength(1);
    expect(arrived[0]!.analysis).toBeDefined();
    expect(waiting).toMatchObject({ id: null, state: 'idle' });
    // The archive has it too, and nothing more is asked.
    expect((await gameById(id))!.analysis).toBeDefined();
    const total = exportsOf(id);
    await pass(GIVE_UP);
    expect(exportsOf(id)).toBe(total);
  });

  it('stops asking by itself after three minutes; "check again" asks once', async () => {
    awaitAnalysis({ id, me: 'white' }, () => {}, false);
    await pass(GIVE_UP + POLL / 2);
    expect(waiting).toMatchObject({ id, state: 'late' });
    const total = exportsOf(id);
    expect(total).toBe(GIVE_UP / POLL);
    await pass(GIVE_UP);
    expect(exportsOf(id)).toBe(total);

    await again();
    expect(exportsOf(id)).toBe(total + 1);
    expect(waiting.state).toBe('late');
    sample.analyse(id);
    let told = 0;
    onAnalysis(() => told++);
    await again();
    expect(told).toBe(1);
    expect(waiting.state).toBe('idle');
  });

  it('asks nothing while a game is being played, and goes on afterwards', async () => {
    awaitAnalysis({ id, me: 'white' }, () => {}, false);
    gameStarted('live1234', 'rapid');
    await pass(POLL * 3 + POLL / 2);
    expect(exportsOf(id)).toBe(0);
    expect(waiting.state).toBe('asking');
    gameFinished('live1234');
    await pass(POLL);
    expect(exportsOf(id)).toBe(1);
  });

  it('goes on when the screen of the game is left: the archive learns of the analysis', async () => {
    let told = 0;
    awaitAnalysis({ id, me: 'white' }, () => told++, false);
    onAnalysis(null);
    sample.analyse(id);
    await pass(POLL + POLL / 2);
    expect(told).toBe(0);
    expect(waiting.id).toBeNull();
    expect((await gameById(id))!.analysis).toBeDefined();
  });

  it('opens the game on Lichess from the side of who played it, in a window beside this one', () => {
    expect(lichessGameUrl({ id: 'abcdefgh', me: 'black' })).toBe('https://lichess.org/abcdefgh/black');
    const features = besideFeatures(3440, 1440);
    expect(features).toContain('width=1100');
    expect(features).toContain('left=2340');
    expect(features).toContain('height=1440');
    // A small screen still gets a usable window.
    expect(besideFeatures(1000, 700)).toContain('width=480');
  });
});
