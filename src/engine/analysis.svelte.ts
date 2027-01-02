/**
 * The analyses of the engine: which games wait, which one is being looked
 * at, and what has been found so far. One game at a time. The game on the
 * screen comes first and takes all the engines; the old games analysed while
 * the app is idle take one, and give way.
 *
 * Nothing here decides whether an engine may exist: `pool.ts` asks
 * `assistance` before creating one and before every position. When it may
 * not, the work stops where it is, what was found stays in the archive, and
 * it goes on by itself when it may again.
 */
import { untrack } from 'svelte';

import { who } from '../lichess/who.svelte';
import { allowed } from '../play/assistance.svelte';
import { play, type Game } from '../play/session.svelte';
import { setEnricher, storedGame, storeGame } from '../review/archive.svelte';
import type { StoredGame } from '../review/game';
import { fromLive } from '../review/local';
import { moments } from '../review/reading';
import { rewindTo } from '../review/why';
import { onDatabaseChange, recall, remember, table } from '../store/db';

import { book, clearDesk, dirty, jobs, type Job, type Stage } from './desk';
import { closeEngines, engines, openEngine } from './pool';
import { editionNow, fetchFull, full, lookForFull } from './full.svelte';
import { awaitedOf, editionOf, emptyRecord, ENGINE_VERSION, firstOver, needsEngine, progressOf, recordFor, spotsOf, usable, withEngine, type Edition, type EngineRecord, type Spot } from './record';
import { analyseGame, positionKey, type Hooks } from './run';
import type { Found } from './uci';

export type { Stage } from './desk';

export interface View {
  readonly stage: Stage;
  /** Positions of the first pass done, and how many there are. */
  readonly done: number;
  readonly total: number;
  /** Changes whenever there is something new to read with `recordOf`. */
  readonly tick: number;
  /** Nobody asked for it: one of the games analysed while the app is still. */
  readonly background: boolean;
}

/** What the screens read. The records themselves stay out of it: they are large and change often. */
export const engine: { jobs: Record<string, View>; version: string } = $state({ jobs: {}, version: ENGINE_VERSION });

let running: Job | null = null;
/** Changes when the archive becomes somebody else's: what is running belongs to the old one. */
let epoch = 0;

const records = () => table<'engine', EngineRecord>('engine');
const bookKey = (version: string, fen: string, nodes: number, lines: number): string => `engine:${version}:${nodes}:${lines}:${positionKey(fen)}`;

/** At most ten times a second: the line grows smoothly and the page stays free. */
const PUBLISH_EVERY = 100;
let publishTimer: ReturnType<typeof setTimeout> | undefined;
function show(job: Job): void {
  const { done, total } = progressOf(job.record, job.spots);
  engine.jobs[job.id] = { stage: job.stage, done, total, tick: (engine.jobs[job.id]?.tick ?? 0) + 1, background: job.background };
}
function publish(job: Job, now = false): void {
  if (now) {
    dirty.delete(job);
    return show(job);
  }
  dirty.add(job);
  publishTimer ??= setTimeout(() => {
    publishTimer = undefined;
    for (const waiting of dirty) if (jobs.get(waiting.id) === waiting) show(waiting);
    dirty.clear();
  }, PUBLISH_EVERY);
}

/** The games whose analysis has begun and not ended, by id: what a reload must take up again. */
const OPEN = 'engine:open';
let opening: Promise<void> = Promise.resolve();
function settleOpen(id: string, open: boolean): Promise<void> {
  const mine = epoch;
  opening = opening.then(async () => {
    if (mine !== epoch) return;
    const ids = (await recall<string[]>(OPEN).catch(() => undefined)) ?? [];
    if (ids.includes(id) === open) return;
    await remember(OPEN, open ? [...ids, id] : ids.filter((other) => other !== id)).catch(() => {});
  });
  return opening;
}

/** What the engine has found in a game so far, if it was ever asked. */
export const recordOf = (id: string): EngineRecord | undefined => jobs.get(id)?.record;

/** The game with what the engine has found so far. Reads `engine.jobs`, so a `$derived` follows it. */
export function withAnalysis(game: StoredGame): StoredGame {
  const view = engine.jobs[game.id];
  const job = jobs.get(game.id);
  if (!view || !job) return game;
  return withEngine(game, job.record);
}

/**
 * The moves of a game of which the engine may still say something more
 * (`awaitedOf`), while it is at work on it or about to be; none when it has
 * finished, has failed, or may not work now: then what the numbers say is
 * all there is. Reads `engine.jobs`, so a `$derived` follows it.
 */
export function awaiting(id: string): readonly number[] {
  const view = engine.jobs[id];
  const job = jobs.get(id);
  if (!view || !job || view.stage === 'done' || view.stage === 'failed') return NONE;
  if (view.stage === 'waiting' && !allowed('engine')) return NONE;
  return awaitedOf(job.record, job.spots, job.side);
}
const NONE: readonly number[] = [];

/**
 * What the engine found in the position after the move `ply` of a game it
 * is looking at, or has just looked at: how the other side answers. Null
 * when it is not at hand: then the position is asked by itself (`probe`).
 */
export function replyTo(id: string, ply: number): Found | null {
  const record = jobs.get(id)?.record;
  return record?.second[ply + 1] ?? record?.first[ply + 1] ?? null;
}

/** True when nobody has analysed this game yet: the engine has to judge it. */
export const needsAnalysis = (game: StoredGame): boolean => game.analysis === undefined && game.sans.length >= 2;
export { needsEngine };

/**
 * In a game Lichess has judged the moments are known before the engine starts:
 * the positions after them (how the other side answers, the scene of «Rivedi
 * il perché») are looked at first, from the move the game goes back to.
 */
function urgentOf(game: StoredGame, count: number): number[] {
  const plies = [rewindTo(game)?.ply, ...moments(game).map((moment) => moment.ply)];
  return [...new Set(plies.filter((ply): ply is number => ply !== undefined).map((ply) => ply + 1))].filter((at) => at < count);
}

/**
 * Asks for the analysis of a finished game. Asking twice is the same as
 * asking once; a game asked for from the screen goes before the ones
 * analysed in the background.
 */
export function analyse(game: StoredGame, background = false): void {
  if (!needsEngine(game)) return;
  const known = jobs.get(game.id);
  if (known && known.stage !== 'failed') {
    if (!background && known.background) {
      known.background = false;
      publish(known, true);
    }
    void pump();
    return;
  }
  let spots: Spot[];
  try {
    spots = spotsOf(game.sans);
  } catch {
    return;
  }
  const judge = game.analysis === undefined || game.by === 'stockfish';
  const job: Job = { id: game.id, sans: game.sans, spots, record: emptyRecord(game.id, game.sans, Date.now()), judge, side: game.me, first: judge ? [] : urgentOf(game, spots.length), background, yield: false, stage: 'waiting' };
  jobs.set(game.id, job);
  publish(job, true);
  const mine = epoch;
  void (async () => {
    // What was found before a reload, or before a game interrupted it.
    const saved = await (await records()).get(game.id).catch(() => undefined);
    if (mine !== epoch || jobs.get(game.id) !== job) return;
    if (usable(saved, game.sans)) job.record = saved;
    if (job.record.labelled) {
      job.stage = 'done';
      // Found before, but the game as it is now does not carry it (Lichess has analysed it since).
      void keepFound(job, mine);
    } else void settleOpen(job.id, true);
    publish(job, true);
    void pump();
  })();
}

let quiet = true;
/**
 * Whether games may be analysed in the background, with nobody asking
 * (`old.svelte.ts`). Switched off, the one being analysed stops at its next
 * position and waits, with what it has found kept.
 */
export function allowBackground(on: boolean): void {
  quiet = on;
  if (!on && running?.background) running.yield = true;
  if (on) void pump();
}

/** True while a game is being analysed, or waits its turn. */
export const engineBusy = (): boolean => Object.values(engine.jobs).some((view) => view.stage === 'first' || view.stage === 'second' || (view.stage === 'waiting' && !view.background));

function next(): Job | null {
  const waiting = [...jobs.values()].filter((job) => job.stage === 'waiting');
  // The last game asked for from the screen is the one being looked at.
  return waiting.filter((job) => !job.background).at(-1) ?? (quiet ? waiting.find((job) => job.background) : undefined) ?? null;
}

/** Starts the next analysis, if one may start. */
export async function pump(): Promise<void> {
  // Which edition this browser holds must be known before a game is handed to one. Right after a reload
  // it is not yet: asked too early the answer was «the light one», and a game the complete edition had
  // begun started again from its first move. A look in the cache, no request; nothing below waits again
  // before `running` is set, so two calls cannot start two games.
  await lookForFull();
  if (running) {
    // A game on the screen does not wait behind one analysed in the background.
    if (running.background && next()?.background === false) running.yield = true;
    return;
  }
  if (!allowed('engine')) return;
  const job = next();
  if (!job) return;
  running = job;
  const mine = epoch;
  job.yield = false;
  // One engine for a game, from start to end: the one that began it, or the one in use now.
  job.record = recordFor(job.record, job.sans, editionNow(), Date.now());
  const edition = editionOf(job.record.version) ?? 'lite';
  job.stage = firstOver(job.record, job.spots) ? 'second' : 'first';
  publish(job, true);
  const store = await records();
  let record = job.record;
  try {
    record = await analyseGame(job.spots, job.record, hooksOf(job, edition, mine, store), { judge: job.judge, side: job.side, first: job.first });
  } catch {
    // An engine that breaks is an analysis that stops: it is said below.
  }
  if (mine !== epoch) return;
  job.record = record;
  // What is final goes into the game itself: the judgments first, the labels when they come.
  if (record.done) await keepFound(job, mine);
  if (mine !== epoch) return;
  if (record.labelled) {
    job.stage = 'done';
    void settleOpen(job.id, false);
  } else {
    // Stopped by fair play or by a more urgent game: it waits. So does a game the complete engine
    // could not finish: the light one takes it, from the start. Otherwise the engine itself gave up.
    const fallen = edition === 'full' && full.fell !== '';
    job.stage = job.yield || fallen || !allowed('engine') ? 'waiting' : 'failed';
  }
  publish(job, true);
  running = null;
  void pump();
}

/** Writes what the engine has found into the game, as the archive has it now. A game Lichess analysed keeps its analysis. */
async function keepFound(job: Job, mine: number): Promise<void> {
  // The game may know more than when it was asked for (the import brought it): take it as it is now.
  const latest = await storedGame(job.id).catch(() => null);
  if (mine !== epoch || !latest) return;
  const lichess = latest.analysis !== undefined && !latest.by;
  const base = lichess ? latest : { ...latest, analysis: undefined, by: undefined, partial: undefined, labels: undefined, hints: undefined };
  const merged = withEngine(base, job.record);
  if (merged !== base) await storeGame(merged).catch(() => {});
}

function hooksOf(job: Job, edition: Edition, mine: number, store: Awaited<ReturnType<typeof records>>): Hooks {
  const version = job.record.version;
  return {
    engines: job.background ? 1 : engines(edition),
    open: () => openEngine(edition),
    may: () => mine === epoch && !job.yield && allowed('engine'),
    progress: (current) => {
      if (mine !== epoch) return;
      job.record = current;
      if (job.stage === 'first' && firstOver(current, job.spots)) {
        job.stage = 'second';
        return publish(job, true);
      }
      publish(job);
    },
    save: async (current) => {
      if (mine === epoch) await store.put(current).catch(() => {});
    },
    known: async (fen, nodes, lines) => {
      const key = bookKey(version, fen, nodes, lines);
      if (book.has(key)) return book.get(key);
      const row = await (await table<'cache', { key: string; at: number; found: Found }>('cache')).get(key).catch(() => undefined);
      if (row) book.set(key, row.found);
      return row?.found;
    },
    learn: (fen, nodes, lines, found) => {
      const key = bookKey(version, fen, nodes, lines);
      if (book.has(key)) return;
      book.set(key, found);
      void table<'cache', { key: string; at: number; found: Found }>('cache').then((cache) => cache.put({ key, at: Date.now(), found })).catch(() => {});
    },
  };
}

/** Forgets what is being done: the archive is another's, or was emptied. */
function reset(): void {
  epoch++;
  closeEngines();
  clearDesk();
  running = null;
  engine.jobs = {};
}

/**
 * The game just played goes into the archive as the app knows it, and waits
 * for its analysis: it starts by itself as soon as Lichess says that no game
 * is going on, while the result is still on the screen.
 */
async function played(game: Game): Promise<void> {
  const me = who();
  const local = fromLive(game, { id: me.id, name: me.username }, Date.now());
  if (!local) return;
  const mine = epoch;
  await storeGame(local, true).catch(() => {});
  if (mine !== epoch) return;
  analyse((await storedGame(local.id).catch(() => null)) ?? local);
}

/**
 * The analyses a reload, or the end of the day, left unfinished: they go on
 * from where they were, by themselves, as soon as an engine may exist. Only
 * the archive is read here.
 */
async function resume(): Promise<void> {
  const mine = epoch;
  const left = (await recall<string[]>(OPEN).catch(() => undefined)) ?? [];
  const store = await records();
  for (const id of left) {
    const [record, game] = await Promise.all([store.get(id).catch(() => undefined), storedGame(id).catch(() => null)]);
    if (mine !== epoch) return;
    if (game && needsEngine(game) && record && !record.labelled && usable(record, game.sans)) analyse(game);
    else void settleOpen(id, false);
  }
}

let started = false;
/** Call once: puts the analysis back on the games that arrive, and takes the work up again whenever it may. */
export function startEngine(): () => void {
  if (started) return () => {};
  started = true;
  onDatabaseChange(() => {
    reset();
    void resume();
  });
  void resume();
  setEnricher(async (batch) => {
    const store = await records();
    return Promise.all(
      batch.map(async (game) => {
        if (!needsEngine(game)) return game;
        const record = await store.get(game.id).catch(() => undefined);
        return record?.done ? withEngine(game, record) : game;
      }),
    );
  });
  return $effect.root(() => {
    $effect(() => {
      if (allowed('engine')) untrack(() => void pump());
    });
    // The complete edition comes by itself, when an engine may exist: at the start, and again after a game cut its download.
    $effect(() => {
      if (allowed('engine')) untrack(() => void fetchFull());
    });
    // It has arrived, or it has failed: whatever waits goes on with the engine there is now.
    $effect(() => {
      void full.kept;
      void full.fell;
      untrack(() => void pump());
    });
    $effect(() => {
      const game = play.game;
      if (!game?.id || !game.ending || !game.status) return;
      untrack(() => void played(game));
    });
  });
}
