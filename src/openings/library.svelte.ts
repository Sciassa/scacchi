/**
 * What the catalogue shows besides the catalogue itself: my games by
 * opening, how much each one is played at my level, and the few openings
 * worth a look ("Per te"). Everything is a count: of my games in this
 * browser, or of the games the explorer of Lichess knows.
 */
import { Chess } from 'chessops/chess';
import { parseUci } from 'chessops/util';

import { LichessError } from '../lichess/http.svelte';
import { allGames, onGamesStored } from '../review/archive.svelte';
import { summaryOf, type GameSummary } from '../review/game';
import { onDatabaseChange } from '../store/db';
import { work } from '../work/client';
import { ask } from './ask.svelte';
import { movesText, positionKey, repliesFrom, type Catalogue, type Family, type First, type Side } from './catalogue';
import { total } from './explorer';
import { againstOnes, crossroads, nearOnes, tally, weakOnes, type Crossroads, type LevelMove, type Mine, type Pick, type Played } from './foryou';
import type { Color } from './lines';
import { mapOf, setOf } from './plain';
import { shelves } from './shelf.svelte';

/* ---------- the catalogue ---------- */

let catalogue = $state.raw<Catalogue | null>(null);
let failed = $state(false);
let loading: Promise<Catalogue> | null = null;

/** The catalogue: fetched and built the first time Aperture is entered, in the worker. */
export function openCatalogue(): Promise<Catalogue> {
  loading ??= work('catalogue', {}).then((built) => {
    catalogue = built;
    failed = false;
    return built;
  });
  loading.catch(() => {
    loading = null;
    failed = true;
  });
  return loading;
}

/** The family a Lichess name of an opening belongs to: what comes before the colon. */
export const familyNameOf = (name: string): string => name.split(':')[0]!.trim();

let families = mapOf<string, Family>();
let familiesOf: Catalogue | null = null;
/** A family by its English name. */
export function familyBy(name: string): Family | null {
  if (!catalogue) return null;
  if (familiesOf !== catalogue) {
    families = mapOf(catalogue.families.map((family) => [family.name, family]));
    familiesOf = catalogue;
  }
  return families.get(name) ?? null;
}

/* ---------- my games ---------- */

let played = $state.raw<Played[]>([]);
/** What a row of "Le tue partite" shows, by game. */
let rows = mapOf<string, GameSummary>();
let mine = $state.raw<ReadonlyMap<string, Mine>>(mapOf());
let counted = $state(false);

let counting: Promise<void> | null = null;
/** Counts my stored games by opening. Called again whenever games are stored. */
export function countMine(): Promise<void> {
  counting ??= (async () => {
    const [, games] = await Promise.all([openCatalogue(), allGames().catch(() => [])]);
    const all: Played[] = [];
    const summaries = mapOf<string, GameSummary>();
    for (const game of games) {
      if (!game.opening?.name) continue;
      all.push({ id: game.id, at: game.at, me: game.me, winner: game.winner, family: familyNameOf(game.opening.name), sans: game.sans.slice(0, 24) });
      summaries.set(game.id, summaryOf(game));
    }
    rows = summaries;
    played = all;
    mine = tally(all, (family) => familyBy(family)?.side ?? null);
    counted = true;
  })().finally(() => (counting = null));
  return counting;
}
onGamesStored(() => {
  if (catalogue) void countMine();
});
onDatabaseChange(() => {
  rows = mapOf();
  played = [];
  mine = mapOf();
  counted = false;
  near = [];
  nearFor = '';
  level = mapOf();
  levelState = 'idle';
  if (catalogue) void countMine();
});

/* ---------- how much each opening is played at my level ---------- */

export type LevelState = 'idle' | 'asking' | 'ready' | 'rate' | 'offline' | 'closed' | 'failed';
let level = $state.raw<ReadonlyMap<string, number>>(mapOf());
let levelState = $state<LevelState>('idle');
let asking: AbortController | null = null;

/** The positions asked about: the ones before the moves that make the most played families. */
export const LEVEL_PLACES = 24;

const stateOf = (error: unknown): LevelState => {
  if (!(error instanceof LichessError)) return 'failed';
  if (error.kind === 'rate') return 'rate';
  if (error.kind === 'network') return 'offline';
  if (error.kind === 'forbidden') return 'closed';
  return 'failed';
};

/**
 * Asks the explorer how much each family is played by the players of my
 * level. One answer holds the count of every move from a position, so a few
 * positions cover the list; they are asked one at a time, behind everything
 * else, and kept for thirty days. What cannot be asked now is asked at the
 * next visit: the families without a count simply show no bar.
 */
export async function askLevel(): Promise<void> {
  if (asking) return;
  const book = await openCatalogue();
  const mineCut = (asking = new AbortController());
  levelState = 'asking';
  const places = mapOf<string, { ucis: readonly string[]; families: Family[] }>();
  for (const family of book.families) {
    const ucis = family.root.ucis.slice(0, -1);
    const key = ucis.join(' ');
    const place = places.get(key);
    if (place) place.families.push(family);
    else if (places.size < LEVEL_PLACES) places.set(key, { ucis, families: [family] });
  }
  const counts = mapOf(level);
  try {
    for (const place of places.values()) {
      const answer = await ask('level', 'white', place.ucis, { priority: 'background', signal: mineCut.signal });
      if (mineCut.signal.aborted) return;
      if (!answer) continue;
      for (const family of place.families) {
        const move = answer.moves.find((entry) => entry.uci === family.root.ucis.at(-1));
        if (move && total(move) > 0) counts.set(family.name, total(move));
      }
      level = mapOf(counts);
    }
    levelState = 'ready';
  } catch (error) {
    if (mineCut.signal.aborted) return;
    levelState = stateOf(error);
  } finally {
    if (asking === mineCut) asking = null;
  }
}

/* ---------- Per te ---------- */

let near = $state.raw<Pick[]>([]);
/** The crossroads the last answer was for: asked again only when they change. */
let nearFor = '';

function levelMoves(book: Catalogue, place: Crossroads, moves: readonly { uci: string; san: string; games: number }[]): LevelMove[] {
  const pos = Chess.default();
  for (const uci of place.ucis) {
    const move = parseUci(uci);
    if (!move || !pos.isLegal(move)) return [];
    pos.play(move);
  }
  const replies = repliesFrom(book, positionKey(pos));
  return moves.map((move) => ({ san: move.san, games: move.games, family: replies.find((reply) => reply.uci === move.uci)?.opening.family ?? null }));
}

/**
 * Rule 3 needs the explorer: what my level plays from the places I reach
 * most. At most three positions, behind everything else. If it cannot be
 * asked the rule says nothing, and the other two do not wait for it.
 */
export async function askNear(signal?: AbortSignal): Promise<void> {
  const book = await openCatalogue();
  await countMine();
  const places = crossroads(played, mine, (family) => {
    const found = familyBy(family);
    return found ? { ucis: found.root.ucis, sans: found.root.sans, side: found.side } : null;
  });
  const key = places.map((place) => `${place.color} ${place.ucis.join(' ')} ${place.games}`).join('|');
  if (key === nearFor) return;
  const answered: Parameters<typeof nearOnes>[0][number][] = [];
  for (const place of places) {
    const answer = await ask('level', place.color, place.ucis, { priority: 'background', ...(signal ? { signal } : {}) }).catch(() => null);
    if (signal?.aborted) return;
    if (!answer) continue;
    const moves = levelMoves(
      book,
      place,
      answer.moves.map((move) => ({ uci: move.uci, san: move.san, games: total(move) })),
    );
    answered.push({ at: place, total: total(answer), moves, italian: (family) => familyBy(family)?.italian ?? family, said: movesText(place.sans) });
  }
  near = nearOnes(answered);
  if (answered.length === places.length) nearFor = key;
}

/** My games with a family, the most recent first, as a list shows them. */
export const gamesOf = (family: string): GameSummary[] => (mine.get(family)?.ids ?? []).map((id) => rows.get(id)).filter((row): row is GameSummary => row !== undefined);

/** The openings worth a look, each with its reason in numbers: at most three for each rule, each family once. */
export function picks(): Pick[] {
  const now = shelves.now;
  const studied = (family: string): boolean => now.status[family] !== undefined || now.stars.includes(family);
  const seen = setOf<string>();
  const out: Pick[] = [];
  for (const pick of [...weakOnes(mine), ...againstOnes(mine, studied), ...near]) {
    if (seen.has(pick.family) || !familyBy(pick.family)) continue;
    seen.add(pick.family);
    out.push(pick);
  }
  return out;
}

export const library = {
  get catalogue(): Catalogue | null {
    return catalogue;
  },
  /** The catalogue could not be fetched. */
  get failed(): boolean {
    return failed;
  },
  /** My games by family. */
  get mine(): ReadonlyMap<string, Mine> {
    return mine;
  },
  /** My games have been counted: an opening without a row has really none. */
  get counted(): boolean {
    return counted;
  },
  /** How many of my games have an opening Lichess names. */
  get games(): number {
    return played.length;
  },
  get level(): ReadonlyMap<string, number> {
    return level;
  },
  get levelState(): LevelState {
    return levelState;
  },
};

/** Nothing of the catalogue stays in the queue: leaving the section, or being shut out of it. */
export function leaveLibrary(): void {
  asking?.abort();
  asking = null;
  if (levelState === 'asking') levelState = 'idle';
}

/* ---------- what the screen was showing: here, so that a screen taken away and put back finds it ---------- */

export type Popularity = 'masters' | 'level';

export const browsing: {
  query: string;
  side: Side;
  first: First | null;
  gambits: boolean;
  /** `foryou`, `all`, `stars`, a status, or `g:` and the id of a group. */
  tab: string;
  /** The moves made by hand on the board: the list shows what passes through that position. */
  moves: readonly string[];
  /** What the board shows: the moves made by hand, or the line of the card. */
  board: 'hand' | 'card';
  /** How many moves of the card's line are on the board, and of which line: another line starts from its end. */
  step: number;
  stepOf: string;
  /** The side I look from, and would study with; null: the one the rules below choose. */
  as: Color | null;
  popularity: Popularity;
} = $state({ query: '', side: 'both', first: null, gambits: false, tab: 'foryou', moves: [], board: 'card', step: 0, stepOf: '', as: null, popularity: 'masters' });

/**
 * The side I would study a family with. The side that chooses it; the other
 * one when my games say I meet it more than I choose it (a count, nothing more).
 */
export function sideFor(family: Family): Color {
  const row = mine.get(family.name);
  const other: Color = family.side === 'white' ? 'black' : 'white';
  return row && row.met.games > row.chosen.games ? other : family.side;
}
