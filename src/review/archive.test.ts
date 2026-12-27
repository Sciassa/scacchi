// @vitest-environment node
import 'fake-indexeddb/auto';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SampleLichess } from '../demo/lichess';
import { sampleTransport } from '../demo/transport';
import { resetQueue, slot, useTransport, type Transport } from '../lichess/http.svelte';
import { connectGate, gameFinished, gameStarted, setKnown } from '../play/assistance.svelte';
import { database, useDatabase } from '../store/db';
import { allGames, archive, fetchGame, FIRST, gameById, LIMIT, openArchive, setFast, shown, syncGames } from './archive.svelte';

// Node has no localStorage: a small one is enough for the one choice kept there.
const kept = new Map<string, string>();
globalThis.localStorage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key), clear: () => kept.clear() } as Storage;

/** Every request that left. */
let asked: URL[] = [];
let sample: SampleLichess;
/** If set, the next answer to a matching request breaks after this many lines. */
let cut: { match: RegExp; after: number } | null = null;
let hold: Promise<void> | null = null;
let owner = 0;

function install(games: number): void {
  sample = new SampleLichess({ games });
  const inner = sampleTransport(sample, { delay: 0 });
  const transport: Transport = async (url, init) => {
    asked.push(new URL(url));
    const response = await inner(url, init);
    const breaking = cut && cut.match.test(url) ? cut : null;
    if (!breaking && !hold) return response;
    if (breaking) cut = null;
    const waiting = hold;
    const lines = (await response.text()).split('\n').filter(Boolean);
    const encoder = new TextEncoder();
    let sent = 0;
    return new Response(
      new ReadableStream({
        async pull(controller) {
          if (init.signal?.aborted) return controller.error(new DOMException('Aborted', 'AbortError'));
          if (breaking && sent === breaking.after) return controller.error(new TypeError('network error'));
          if (sent === lines.length) return controller.close();
          // One line at a time, slowly enough for something else to happen in between.
          if (waiting && sent === 20) await waiting;
          if (init.signal?.aborted) return controller.error(new DOMException('Aborted', 'AbortError'));
          controller.enqueue(encoder.encode(`${lines[sent++]}\n`));
        },
      }),
      { status: 200 },
    );
  };
  useTransport(transport);
}

const queries = (): string[] => asked.filter((url) => url.pathname.startsWith('/api/games/user/')).map((url) => ['max', 'since', 'until', 'perfType'].filter((key) => url.searchParams.has(key)).map((key) => `${key}=${key === 'since' || key === 'until' ? 'T' : url.searchParams.get(key)}`).join('&'));
const settled = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

beforeEach(async () => {
  asked = [];
  cut = null;
  hold = null;
  resetQueue();
  connectGate();
  setKnown(true, true);
  localStorage.clear();
  archive.fast = false;
  useDatabase(`test-${++owner}`);
  await openArchive();
});
afterEach(() => {
  setKnown(true, true);
  useTransport(null);
});

describe('the first download', () => {
  it('brings the last fifty first, then the others up to three hundred, each once', async () => {
    install(340);
    await syncGames();
    await settled();
    expect(queries()).toEqual([`max=${FIRST}&perfType=rapid,classical`, `max=${LIMIT - FIRST}&until=T&perfType=rapid,classical`]);
    expect(archive.list).toHaveLength(LIMIT);
    expect(new Set(archive.list.map((game) => game.id)).size).toBe(LIMIT);
    expect(await (await database()).table('games').count()).toBe(LIMIT);
    // Newest first, and exactly the newest three hundred of the player.
    expect(archive.list.map((game) => game.id)).toEqual(sample.games.ids.slice(0, LIMIT));
    expect(archive.importing).toBe(false);
    expect(archive.problem).toBe('');
  });

  it('asked twice while the archive is still being read, downloads once', async () => {
    install(340);
    // A new owner: the archive is read again, and the list is opened before that is done.
    useDatabase(`test-${++owner}`);
    const first = syncGames();
    const second = syncGames();
    expect(second).toBe(first);
    await first;
    await settled();
    expect(queries()).toEqual([`max=${FIRST}&perfType=rapid,classical`, `max=${LIMIT - FIRST}&until=T&perfType=rapid,classical`]);
    expect(archive.list).toHaveLength(LIMIT);
    expect(await (await database()).table('games').count()).toBe(LIMIT);
  });

  it('after a cut that came while the archive was still being read, goes on from where it was', async () => {
    install(340);
    cut = { match: /max=50/, after: 20 };
    useDatabase(`test-${++owner}`);
    const first = syncGames();
    void syncGames();
    await first;
    await settled();
    expect(archive.problem).toBe('offline');
    asked = [];
    await syncGames();
    await settled();
    // Never the first fifty again: only what is newer, then what is older than the oldest it has.
    expect(queries()).toEqual(['since=T&perfType=rapid,classical', `max=${LIMIT - 20}&until=T&perfType=rapid,classical`]);
    expect(archive.list).toHaveLength(LIMIT);
    expect(new Set(archive.list.map((game) => game.id)).size).toBe(LIMIT);
  });

  it('asks for the analysis, the clocks, the accuracy, the opening and the phases', async () => {
    install(10);
    await syncGames();
    const url = asked[0]!;
    for (const field of ['clocks', 'evals', 'accuracy', 'opening', 'division']) expect(url.searchParams.get(field)).toBe('true');
    expect(url.pathname).toBe('/api/games/user/tu');
    const stored = await allGames();
    expect(stored).toHaveLength(10);
    expect(stored.filter((game) => game.analysis).length).toBe(8);
    expect(stored.every((game) => game.clocks && game.opening)).toBe(true);
  });

  it('stops asking when the player has fewer games than that', async () => {
    install(34);
    await syncGames();
    await settled();
    expect(queries()).toEqual([`max=${FIRST}&perfType=rapid,classical`]);
    expect(archive.list).toHaveLength(34);
    asked = [];
    await syncGames();
    expect(queries()).toEqual(['since=T&perfType=rapid,classical']);
    expect(archive.list).toHaveLength(34);
  });

  it('shows the first games while the others are still arriving', async () => {
    install(120);
    let release = (): void => {};
    hold = new Promise((resolve) => (release = resolve));
    const run = syncGames();
    await settled();
    // Twenty lines of the first answer arrived, the rest is held back.
    expect(archive.importing).toBe(true);
    expect(archive.list.length).toBeGreaterThanOrEqual(12);
    expect(archive.list.length).toBeLessThan(FIRST);
    hold = null;
    release();
    await run;
    await settled();
    expect(archive.list).toHaveLength(120);
  });
});

describe('an interrupted download', () => {
  it('goes on from where it stopped when the connection falls, without doubles', async () => {
    install(300);
    cut = { match: /until=/, after: 97 };
    await syncGames();
    await settled();
    expect(archive.problem).toBe('offline');
    const had = archive.list.length;
    expect(had).toBeGreaterThanOrEqual(FIRST + 84);
    expect(had).toBeLessThanOrEqual(FIRST + 97);

    asked = [];
    await syncGames();
    await settled();
    expect(archive.problem).toBe('');
    expect(queries()).toEqual(['since=T&perfType=rapid,classical', `max=${LIMIT - had}&until=T&perfType=rapid,classical`]);
    expect(archive.list).toHaveLength(300);
    expect(archive.list.map((game) => game.id)).toEqual(sample.games.ids);
    expect(await (await database()).table('games').count()).toBe(300);
  });

  it('goes on after a reload of the page', async () => {
    install(300);
    cut = { match: /until=/, after: 60 };
    await syncGames();
    await settled();
    const had = archive.list.length;
    // A new page: nothing in memory, everything from the browser's store.
    archive.list = [];
    await openArchive();
    expect(archive.list).toHaveLength(had);
    asked = [];
    await syncGames();
    await settled();
    expect(queries()[1]).toBe(`max=${LIMIT - had}&until=T&perfType=rapid,classical`);
    expect(archive.list).toHaveLength(300);
    expect(new Set(archive.list.map((game) => game.id)).size).toBe(300);
  });

  it('gives way to a move and then finishes by itself', async () => {
    install(300);
    let release = (): void => {};
    hold = new Promise((resolve) => (release = resolve));
    const run = syncGames();
    await settled();
    hold = null;
    release();
    await settled();
    // The background part is on its way: a move needs the queue.
    let moved = false;
    for (let i = 0; i < 200 && !queries().some((query) => query.includes('until')); i++) await settled();
    await slot(async () => void (moved = true), 'move');
    await run;
    await settled();
    expect(moved).toBe(true);
    expect(archive.list).toHaveLength(300);
    expect(new Set(archive.list.map((game) => game.id)).size).toBe(300);
    expect(archive.problem).toBe('');
  });

  it('says that Lichess asked for a pause', async () => {
    sample = new SampleLichess();
    useTransport(async (url) => (asked.push(new URL(url)), new Response('{"error":"Too many requests"}', { status: 429 })));
    await syncGames();
    expect(archive.problem).toBe('rate');
    expect(asked).toHaveLength(1);
    expect(archive.importing).toBe(false);
  });

  it('asked again during that pause, sends nothing and keeps the reason on the screen', async () => {
    install(30);
    useTransport(async (url) => (asked.push(new URL(url)), new Response('{"error":"Too many requests"}', { status: 429 })));
    await syncGames();
    const sent = asked.length;
    // Rivedi opens while the minute is still running.
    await syncGames();
    await settled();
    expect(asked.length).toBe(sent);
    expect(archive.problem).toBe('rate');
    expect(archive.importing).toBe(false);
  });
});

describe('later visits', () => {
  it('ask only for what was played since, and put it on top', async () => {
    install(60);
    await syncGames();
    await settled();
    expect(archive.list).toHaveLength(60);
    const newest = sample.games.all()[0]!;
    sample.games.add({ ...newest, id: 'justnow1', createdAt: newest.createdAt + 60_000, lastMoveAt: newest.lastMoveAt + 60_000 });
    asked = [];
    await syncGames();
    await settled();
    expect(queries()).toEqual(['since=T&perfType=rapid,classical']);
    expect(Number(asked[0]!.searchParams.get('since'))).toBe(newest.createdAt + 1);
    expect(archive.list).toHaveLength(61);
    expect(archive.list[0]!.id).toBe('justnow1');
    expect(archive.list[0]!.analysed).toBe(false);
  });

  it('join a download that is already going on', async () => {
    install(60);
    const first = syncGames();
    const second = syncGames();
    expect(second).toBe(first);
    await first;
    await settled();
    expect(queries()).toHaveLength(2);
  });
});

describe('fair play', () => {
  it('asks nothing while a game is being played, and says nothing is wrong', async () => {
    install(60);
    gameStarted('abcd1234', 'live');
    await syncGames();
    expect(asked).toHaveLength(0);
    expect(archive.problem).toBe('');
    gameFinished('abcd1234');
    await syncGames();
    await settled();
    expect(archive.list).toHaveLength(60);
  });

  it('drops the download when a game begins in the middle of it', async () => {
    install(300);
    let release = (): void => {};
    hold = new Promise((resolve) => (release = resolve));
    const run = syncGames();
    await settled();
    gameStarted('abcd1234', 'live');
    hold = null;
    release();
    await run;
    await settled();
    expect(archive.list.length).toBeLessThan(FIRST);
    expect(archive.problem).toBe('');
    const before = asked.length;
    await syncGames();
    expect(asked).toHaveLength(before);
  });
});

describe('one game', () => {
  it('is read from the browser, or asked to Lichess when it is not there', async () => {
    install(34);
    const id = sample.games.ids[5]!;
    const game = await gameById(id);
    expect(game!.id).toBe(id);
    // Only a path under `/api/`: Lichess answers the preflight of any other with 404.
    expect(asked.map((url) => url.pathname)).toEqual(['/api/games/export/_ids']);
    expect(await gameById(id)).toEqual(game);
    expect(asked).toHaveLength(1);
    expect(archive.list.map((summary) => summary.id)).toEqual([id]);
    expect(await gameById('nothere0')).toBeNull();
  });

  it('gains its analysis when Lichess has made it', async () => {
    install(34);
    const id = sample.state.unanalysed[0]!;
    expect((await gameById(id))!.analysis).toBeUndefined();
    expect(archive.list[0]!.analysed).toBe(false);
    sample.analyse(id);
    const after = await fetchGame(id);
    expect(after!.analysis!.length).toBeGreaterThan(10);
    expect(archive.list[0]!.analysed).toBe(true);
    expect((await gameById(id))!.analysis).toBeDefined();
  });
});

describe('faster games', () => {
  it('are left out until asked for, then downloaded on their own', async () => {
    install(34);
    await syncGames();
    await settled();
    expect(queries()).toEqual([`max=${FIRST}&perfType=rapid,classical`]);
    asked = [];
    setFast(true);
    await settled();
    await syncGames();
    await settled();
    expect(queries().some((query) => query === `max=${FIRST}&perfType=ultraBullet,bullet,blitz`)).toBe(true);
    expect(JSON.parse(localStorage.getItem('scacchi:rivedi')!)).toEqual({ fast: true });
    // The sample player has none: the list is the same.
    expect(shown()).toHaveLength(34);
    setFast(false);
    expect(shown()).toHaveLength(34);
  });
});
