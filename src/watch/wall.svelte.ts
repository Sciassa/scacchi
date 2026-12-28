/**
 * Osserva: the list of broadcasts and the round being watched.
 *
 * The list and the round are asked through the queue, one request at a
 * time, with the purpose `watch`: during a live game the queue refuses them.
 * The moves arrive on a stream of PGNs, read in the worker; each PGN
 * replaces one game and nothing else. Leaving the section closes everything.
 */
import { LichessError, pauseLeft, request, requestBody } from '../lichess/http.svelte';
import { openStream, type LiveStream } from '../lichess/stream';
import { allowed } from '../play/assistance.svelte';
import { table } from '../store/db';
import { work } from '../work/client';
import { readTop, type Top } from './broadcasts';
import { merge, readRound, sameGame, swapped, type RoundInfo, type WallGame } from './round';

export type Trouble = '' | 'rate' | 'offline' | 'failed' | 'missing' | 'forbidden';

/**
 * A round of a public broadcast and its moves are given to anyone: they are asked without the token,
 * because with one Lichess would want from that token the permission to read Studies.
 */
const ROUND = { purpose: 'watch', anonymous: true } as const;

export const lobby: {
  status: 'idle' | 'loading' | 'ready';
  trouble: Trouble;
  top: Top | null;
  /** When Lichess gave this list, as `Date.now()`. */
  at: number;
  /** The list on the screen is the one kept from the last visit, while the new one arrives. */
  kept: boolean;
  /** When the request that is waiting now was made; 0 when none is. */
  since: number;
} = $state({ status: 'idle', trouble: '', top: null, at: 0, kept: false, since: 0 });

export const wall: {
  roundId: string;
  status: 'idle' | 'loading' | 'ready';
  trouble: Trouble;
  info: RoundInfo | null;
  /** The games in the order of the wall. */
  order: string[];
  games: Record<string, WallGame>;
  /** The stream of moves: not opened, flowing, or being reopened. */
  stream: 'off' | 'live' | 'down';
  /** How many moves have arrived since the round was opened. */
  moved: number;
  /** The half-move of the large game being looked at; null follows the game. */
  shown: number | null;
  /** When the request that is waiting now was made; 0 when none is. */
  since: number;
} = $state({ roundId: '', status: 'idle', trouble: '', info: null, order: [], games: {}, stream: 'off', moved: 0, shown: null, since: 0 });

/** A stream of PGNs sends nothing between two moves: longer than this without anything, and it is opened again. */
const SILENCE = 90_000;
/** A reconnection that works at once is not worth a word. */
const DOWN_AFTER = 4000;
/** The list is asked again when it is older than this. */
const FRESH = 60_000;
const WAITS = [5000, 15_000, 60_000] as const;

function troubleOf(error: unknown): Trouble {
  if (!(error instanceof LichessError)) return 'failed';
  if (error.kind === 'rate') return 'rate';
  if (error.kind === 'network') return 'offline';
  if (error.status === 404) return 'missing';
  if (error.status === 401 || error.status === 403) return 'forbidden';
  return 'failed';
}
const silent = (error: unknown): boolean => error instanceof LichessError && (error.kind === 'cancelled' || error.kind === 'forbidden' || error.kind === 'auth');

/* ---------- the list ---------- */

let lobbyAbort: AbortController | null = null;
let lobbyRetry: ReturnType<typeof setTimeout> | undefined;
let lobbyMisses = 0;
/** How many screens are showing the list. */
let lobbyHolders = 0;
let lobbyWatch: ReturnType<typeof setInterval> | undefined;

function lobbyLater(trouble: Trouble): void {
  clearTimeout(lobbyRetry);
  lobbyRetry = undefined;
  const again = (): void => {
    lobbyRetry = undefined;
    void loadTop(true);
  };
  if (trouble === 'rate') lobbyRetry = setTimeout(again, pauseLeft() + 500);
  else if (trouble === 'offline' && navigator.onLine) lobbyRetry = setTimeout(again, WAITS[Math.min(lobbyMisses++, WAITS.length - 1)]);
}

/* The last list seen stays in this browser: it is shown at once, with its hour, while the new one arrives. */
const KEPT = 'watch:top';
const kept = () => table<'cache', { key: string; at: number; raw: unknown }>('cache');
const isTop = (value: unknown): value is Top =>
  typeof value === 'object' && value !== null && ['live', 'upcoming', 'recent'].every((group) => Array.isArray((value as Record<string, unknown>)[group]));

async function showKept(): Promise<void> {
  const row = await kept()
    .then((store) => store.get(KEPT))
    .catch(() => undefined);
  // The new list may have arrived first, or a game may have begun.
  if (!row || lobby.top !== null || !isTop(row.raw) || !allowed('watch')) return;
  lobby.top = row.raw;
  lobby.at = row.at;
  lobby.kept = true;
  if (lobby.status === 'idle') lobby.status = 'ready';
}

/**
 * A screen shows the list: it is asked for, and for as long as the screen is
 * there it is never left unasked. A request that was withdrawn or refused
 * under it (the section closed for a moment, the stream of events fell) is
 * made again as soon as it may be. Returns what the screen calls when it goes.
 */
export function watchTop(): () => void {
  lobbyHolders++;
  if (lobby.top === null) void showKept();
  void loadTop();
  lobbyWatch ??= setInterval(() => {
    // Nothing in flight, nothing planned, nothing that waits for me: then nobody is asking.
    const unasked = !lobbyAbort && lobbyRetry === undefined && lobby.trouble === '' && (lobby.top === null || lobby.kept);
    if (unasked && allowed('watch')) void loadTop(true);
  }, 1000);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    if (--lobbyHolders > 0) return;
    clearInterval(lobbyWatch);
    lobbyWatch = undefined;
  };
}

/** Asks Lichess which broadcasts there are; `force` asks even when the list is recent. */
export async function loadTop(force = false): Promise<void> {
  if (!allowed('watch')) return;
  if (lobbyAbort) {
    // «Riprova» while a request waits: that one is withdrawn, and this one takes its place.
    if (!force) return;
    lobbyAbort.abort();
    lobbyAbort = null;
  }
  if (!force && lobby.top && !lobby.kept && Date.now() - lobby.at < FRESH) return;
  clearTimeout(lobbyRetry);
  lobbyRetry = undefined;
  if (pauseLeft() > 0) {
    lobby.trouble = 'rate';
    lobby.status = lobby.top ? 'ready' : 'idle';
    lobbyLater('rate');
    return;
  }
  const mine = (lobbyAbort = new AbortController());
  if (!lobby.top) lobby.status = 'loading';
  lobby.since = Date.now();
  try {
    const raw = await request('/api/broadcast/top', { purpose: 'watch', signal: mine.signal });
    if (lobbyAbort !== mine) return;
    lobby.top = readTop(raw);
    lobby.at = Date.now();
    lobby.kept = false;
    lobby.status = 'ready';
    lobby.trouble = '';
    lobbyMisses = 0;
    void kept()
      .then((store) => store.put({ key: KEPT, at: lobby.at, raw: $state.snapshot(lobby.top) }))
      .catch(() => {});
  } catch (error) {
    if (lobbyAbort !== mine) return;
    lobby.status = lobby.top ? 'ready' : 'idle';
    // Withdrawn or refused under a screen that is still there: `watchTop` asks again.
    if (silent(error)) return;
    lobby.trouble = troubleOf(error);
    lobbyLater(lobby.trouble);
  } finally {
    if (lobbyAbort === mine) {
      lobbyAbort = null;
      lobby.since = 0;
    }
  }
}

/* ---------- the round ---------- */

let roundAbort: AbortController | null = null;
let roundRetry: ReturnType<typeof setTimeout> | undefined;
let roundMisses = 0;
let stream: LiveStream | null = null;
let downTimer: ReturnType<typeof setTimeout> | undefined;

function take(games: readonly WallGame[], fromStream: boolean): void {
  for (const next of games) {
    const known = wall.games[next.id];
    const merged = merge(known, next);
    if (sameGame(known, merged) && known!.ucis.length === merged.ucis.length) continue;
    if (fromStream && known && merged.ply > known.ply && known.ply >= 0) wall.moved += merged.ply - known.ply;
    // Only this game changes: whoever shows another one is not told.
    wall.games[next.id] = merged;
    if (!wall.order.includes(next.id)) wall.order.push(next.id);
  }
}

const allOver = (): boolean => wall.order.length > 0 && wall.order.every((id) => wall.games[id]?.result !== '*');

function readInWorker(body: ReadableStream<Uint8Array>, onGames: (games: WallGame[]) => void, beat: () => void): Promise<void> {
  return work(
    'wall',
    { body },
    {
      transfer: [body],
      report: (games) => {
        beat();
        if (games.length > 0) onGames(games);
      },
    },
  ).then(() => undefined);
}

function follow(id: string): void {
  stream?.close();
  const here = (): boolean => wall.roundId === id;
  const mine = (stream = openStream(
    `/api/stream/broadcast/round/${id}.pgn`,
    {
      open: () => {
        if (!here()) return;
        clearTimeout(downTimer);
        wall.stream = 'live';
      },
      message: (games) => {
        if (here()) take(games as WallGame[], true);
      },
      down: () => {
        if (!here()) return;
        // Every game is over and nothing comes any more: there is nothing left to wait for.
        if (allOver()) {
          mine.close();
          if (stream === mine) stream = null;
          wall.stream = 'off';
          return;
        }
        clearTimeout(downTimer);
        downTimer = setTimeout(() => here() && stream === mine && (wall.stream = 'down'), DOWN_AFTER);
      },
      end: () => !allOver(),
      refused: (status) => {
        if (!here()) return;
        if (stream === mine) stream = null;
        clearTimeout(downTimer);
        wall.stream = 'off';
        if (status === 401 || status === 403) wall.trouble = 'forbidden';
      },
    },
    {
      accept: 'application/x-chess-pgn',
      silence: SILENCE,
      anonymous: true,
      gate: () => allowed('watch'),
      // Games are handed over in groups, as they arrive; every piece of the stream is a sign of life.
      read: (body, onMessage, onBeat) => readInWorker(body, onMessage, onBeat),
    },
  ));
}

function roundLater(id: string, trouble: Trouble): void {
  clearTimeout(roundRetry);
  const again = (): void => {
    if (wall.roundId === id && wall.status !== 'ready') void load(id);
  };
  if (trouble === 'rate') roundRetry = setTimeout(again, pauseLeft() + 500);
  else if (trouble === 'offline' && navigator.onLine) roundRetry = setTimeout(again, WAITS[Math.min(roundMisses++, WAITS.length - 1)]);
}

async function load(id: string): Promise<void> {
  if (!allowed('watch')) return roundAgain(id);
  roundAbort?.abort();
  clearTimeout(roundRetry);
  if (pauseLeft() > 0) {
    wall.trouble = 'rate';
    wall.status = 'idle';
    roundLater(id, 'rate');
    return;
  }
  const mine = (roundAbort = new AbortController());
  const here = (): boolean => roundAbort === mine && wall.roundId === id;
  wall.status = 'loading';
  wall.trouble = '';
  wall.since = Date.now();
  try {
    const round = readRound(await request(`/api/broadcast/-/-/${id}`, { ...ROUND, signal: mine.signal }));
    if (!here()) return;
    if (!round) {
      wall.status = 'idle';
      wall.trouble = 'missing';
      return;
    }
    wall.info = round.info;
    wall.order = round.games.map((game) => game.id);
    wall.games = Object.fromEntries(round.games.map((game) => [game.id, game]));
    // The positions are here: the wall is shown now, and the moves fill in as they come.
    wall.status = 'ready';
    wall.since = 0;
    roundMisses = 0;
    if (round.games.length === 0) return;
    if (round.info.finished && !round.info.ongoing) {
      // Nothing will move any more: the moves are read once, through the queue.
      await requestBody(`/api/broadcast/round/${id}.pgn`, (body, beat) => readInWorker(body, (games) => here() && take(games, false), beat), { ...ROUND, accept: 'pgn', signal: mine.signal });
    } else follow(id);
  } catch (error) {
    if (!here()) return;
    wall.since = 0;
    // The positions are there: without the moves the wall is still a wall.
    if (wall.status === 'ready') return;
    wall.status = 'idle';
    if (silent(error)) {
      // Withdrawn or refused under a screen that is still there: asked again as soon as it may be.
      roundAbort = null;
      roundAgain(id);
      return;
    }
    const trouble = troubleOf(error);
    wall.trouble = trouble;
    roundLater(id, trouble);
  }
}

/** A round that nobody is asking for while a screen shows it: asked again, once a second at most. */
function roundAgain(id: string): void {
  clearTimeout(roundRetry);
  roundRetry = setTimeout(() => {
    if (wall.roundId !== id || holders <= 0 || wall.status !== 'idle' || wall.trouble !== '') return;
    if (allowed('watch')) void load(id);
    else roundAgain(id);
  }, 1000);
}

/** How many screens are showing the round: one that is leaving may still be there when the next one arrives. */
let holders = 0;

/**
 * Opens a round on the wall, or joins the one already there. Returns what
 * the screen calls when it goes: the round is closed when nobody shows it.
 */
export function openRound(id: string): () => void {
  if (wall.roundId !== id) {
    closeRound();
    wall.roundId = id;
    void load(id);
  }
  holders++;
  let held = true;
  return () => {
    if (!held || wall.roundId !== id) return;
    held = false;
    if (--holders <= 0) closeRound();
  };
}

/** Asks again for a round that did not come. */
export function retryRound(): void {
  if (wall.roundId && wall.status !== 'ready') void load(wall.roundId);
}

export function closeRound(): void {
  holders = 0;
  roundAbort?.abort();
  roundAbort = null;
  clearTimeout(roundRetry);
  clearTimeout(downTimer);
  stream?.close();
  stream = null;
  roundMisses = 0;
  wall.roundId = '';
  wall.status = 'idle';
  wall.trouble = '';
  wall.info = null;
  wall.order = [];
  wall.games = {};
  wall.stream = 'off';
  wall.moved = 0;
  wall.shown = null;
  wall.since = 0;
}

/** The large game and a small one change places; nothing else on the wall moves. */
export function swapOnWall(big: string, small: string): void {
  wall.order = swapped(wall.order, big, small);
  wall.shown = null;
}

/** Leaving Osserva, or being shut out of it: nothing stays open and nothing stays in the queue. */
export function leaveWatch(): void {
  lobbyAbort?.abort();
  lobbyAbort = null;
  clearTimeout(lobbyRetry);
  lobbyRetry = undefined;
  lobby.since = 0;
  if (lobby.status === 'loading') lobby.status = 'idle';
  // A trouble of before is not of the next visit: that one asks again.
  lobby.trouble = '';
  closeRound();
}

/** The network is back: whatever did not come is asked again at once. */
if (typeof addEventListener === 'function') {
  addEventListener('online', () => {
    if (lobby.trouble === 'offline') void loadTop(true);
    if (wall.roundId && wall.trouble === 'offline') void load(wall.roundId);
  });
}
