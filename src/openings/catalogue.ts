/**
 * The catalogue of the openings: the named openings of Lichess
 * (`lichess-org/chess-openings`, CC0) gathered in families, with how much
 * the masters play each one. Pure: built once from the data in
 * `data/catalogue.json` (in a worker), then only read.
 *
 * A family is the part of a Lichess name before the colon ("Sicilian
 * Defense"); its lines are the openings that carry that name. Nothing here
 * judges an opening: the order is the count of games of the masters.
 */
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import type { Color } from 'chessops/types';
import { parseUci } from 'chessops/util';

import { italianFamily, italianVariation } from './italian';
import { movesText } from './lines';

export { movesText };

/** The file as `tools/openings.mjs` writes it. */
export interface RawCatalogue {
  readonly from: string;
  /** The day the games of the masters were counted. */
  readonly counted: string;
  /** `[eco, name, moves in UCI, games of the masters?]` */
  readonly o: readonly (readonly [string, string, string, number?])[];
}

export interface Opening {
  /** Its moves, joined as an address wants them: `e2e4-c7c5`. Unique. */
  readonly id: string;
  readonly eco: string;
  /** The whole name Lichess gives it. */
  readonly name: string;
  readonly family: string;
  /** What follows the colon; empty for the line that carries only the name of the family. */
  readonly variation: string;
  readonly ucis: readonly string[];
  /** In English notation. */
  readonly sans: readonly string[];
  /** The position after each move (`positionKey`). */
  readonly keys: readonly number[];
  /** Games of the masters that went this way. Null: Lichess has none, and no bar is drawn. */
  readonly masters: number | null;
}

export type First = 'e4' | 'd4' | 'c4' | 'Nf3' | 'other';

export interface Family {
  readonly name: string;
  readonly italian: string;
  /** Sorted by how much they are played, then by length. */
  readonly lines: readonly Opening[];
  /** The line that stands for the family: the one with its bare name, or its shortest. */
  readonly root: Opening;
  /** The most played of its lines. */
  readonly masters: number | null;
  /**
   * The masters' games that stay in the family: the ones that reach its root
   * and do not go on into another family. By this the families are ordered:
   * by the count of the root alone, the names of whole first moves ("Partita
   * di Pedone di Re") would stand before every opening that begins with them.
   */
  readonly own: number | null;
  readonly first: First;
  /** Whose choice it is: who plays the last move of the root. */
  readonly side: Color;
  /** How many of its lines are gambits by name. */
  readonly gambits: number;
}

export interface Catalogue {
  readonly counted: string;
  readonly openings: readonly Opening[];
  readonly families: readonly Family[];
}

/* ---------- positions ---------- */

function fnv(text: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

/** A number for a position: pieces, turn, castling rights and a real en passant. Two ways to the same position give the same one. */
export function positionKey(pos: Chess): number {
  const epd = makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');
  return (fnv(epd, 2166136261) & 0x1fffff) * 4294967296 + fnv(epd, 40389);
}

/* ---------- building ---------- */

const GAMBIT = /gambit/i;
export const isGambit = (opening: Opening): boolean => GAMBIT.test(opening.name);

const FIRSTS: readonly First[] = ['e4', 'd4', 'c4', 'Nf3'];
const firstOf = (opening: Opening): First => FIRSTS.find((san) => san === opening.sans[0]) ?? 'other';

const byGames = (a: { masters: number | null }, b: { masters: number | null }): number => (b.masters ?? -1) - (a.masters ?? -1);

/** One row of the file as an opening. Null if a move of it is not legal. */
export function openingOf(row: readonly [string, string, string, number?]): Opening | null {
  const [eco, name, moves, games] = row;
  const ucis = moves.split(' ').filter(Boolean);
  const pos = Chess.default();
  const sans: string[] = [];
  const keys: number[] = [];
  for (const uci of ucis) {
    const move = parseUci(uci);
    if (!move || !pos.isLegal(move)) return null;
    sans.push(makeSan(pos, move));
    pos.play(move);
    keys.push(positionKey(pos));
  }
  if (ucis.length === 0) return null;
  const colon = name.indexOf(':');
  return {
    id: ucis.join('-'),
    eco,
    name,
    family: colon < 0 ? name : name.slice(0, colon),
    variation: colon < 0 ? '' : name.slice(colon + 1).trim(),
    ucis,
    sans,
    keys,
    masters: typeof games === 'number' && games > 0 ? games : null,
  };
}

/** The whole catalogue from the file: the heavy part, done in a worker. */
const extends_ = (line: readonly string[], of: readonly string[]): boolean => line.length > of.length && of.every((uci, i) => line[i] === uci);

/**
 * The games of a family's root that do not go on into another family: its
 * count less the counts of the families that begin right after it (the ones
 * whose root continues its root, with no other family's root in between).
 * A position can be reached by more than one order of moves, so the result
 * is a measure to order by, not a number to show.
 */
function ownGames(family: Family, all: readonly Family[]): number | null {
  const games = family.root.masters;
  if (games === null) return null;
  const below = all.filter((other) => other !== family && extends_(other.root.ucis, family.root.ucis));
  const next = below.filter((other) => !below.some((between) => between !== other && extends_(other.root.ucis, between.root.ucis)));
  return Math.max(0, games - next.reduce((sum, other) => sum + (other.root.masters ?? 0), 0));
}

export function buildCatalogue(raw: RawCatalogue): Catalogue {
  const openings = raw.o.map(openingOf).filter((opening): opening is Opening => opening !== null);
  const groups = new Map<string, Opening[]>();
  for (const opening of openings) {
    const lines = groups.get(opening.family);
    if (lines) lines.push(opening);
    else groups.set(opening.family, [opening]);
  }
  const families: Family[] = [];
  for (const [name, all] of groups) {
    const lines = [...all].sort((a, b) => byGames(a, b) || a.ucis.length - b.ucis.length || (a.name < b.name ? -1 : 1));
    const bare = all.filter((line) => line.variation === '').sort((a, b) => byGames(a, b) || a.ucis.length - b.ucis.length)[0];
    const root = bare ?? [...all].sort((a, b) => a.ucis.length - b.ucis.length || byGames(a, b))[0]!;
    families.push({
      name,
      italian: italianFamily(name),
      lines,
      root,
      masters: lines[0]!.masters,
      own: null,
      first: firstOf(root),
      side: root.ucis.length % 2 === 1 ? 'white' : 'black',
      gambits: all.filter(isGambit).length,
    });
  }
  const counted = families.map((family) => ({ ...family, own: ownGames(family, families) }));
  counted.sort((a, b) => (b.own ?? -1) - (a.own ?? -1) || byGames(a, b) || (a.italian < b.italian ? -1 : 1));
  return { counted: raw.counted, openings, families: counted };
}

/* ---------- names and notation ---------- */

/** Without accents, capitals or the kinds of apostrophe: what a search compares. */
export const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’`´]/g, "'")
    .toLowerCase();

/** The name of a line as it is shown: the Italian one where there is one. */
export const variationName = (opening: Opening): string => (opening.variation === '' ? 'Linea principale' : italianVariation(opening.variation));

/**
 * The name of a line in the list of its family. Lichess gives the family's own name to more than
 * one line (1. e4 c5, then 1. e4 c5 2. Nf3…): past the root, each says how far it goes.
 */
export const lineName = (opening: Opening, root: Opening): string =>
  opening.variation === '' && opening !== root && opening.sans.length > 0 ? `Linea principale, fino a ${movesText(opening.sans, opening.sans.length - 1)}` : variationName(opening);

/* ---------- finding ---------- */

export type Side = 'both' | Color;

export interface Filter {
  /** A name, an ECO code or moves. */
  readonly query?: string;
  readonly side?: Side;
  readonly first?: First | null;
  readonly gambits?: boolean;
  /** Only what passes through this position (`positionKey`). */
  readonly position?: number | null;
  /** Only these families, by their English name. */
  readonly among?: ReadonlySet<string> | null;
}

export interface Hit {
  readonly family: Family;
  /** The lines of the family that answer the search; all of them when the search is about the family. */
  readonly lines: readonly Opening[];
  /** True when only some lines answered: the row names them. */
  readonly narrowed: boolean;
}

const ECO = /^[a-e]\d{0,2}$/i;
const NUMBER = /^\d+\.(\.\.)?/;
const SAN = /^(o-o(-o)?|0-0(-0)?|[kqrbncatd]?[a-h]?[1-8]?x?[a-h][1-8](=?[qrbncatd])?)[+#!?]*$/i;
const ITALIAN: Readonly<Record<string, string>> = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' };

/** A move as it is compared: no check, capture or promotion signs. */
const bare = (san: string): string => san.replace(/[+#!?x=]/g, '').replace(/0/g, 'O');
const inItalian = (san: string): string => san.replace(/[NBRQK]/g, (piece) => ITALIAN[piece]!);

/** The moves a query spells, or null when it is not moves. "1. e4 c5", "1.e4 c5 2.Cf3", "e4 e5 Nf3". */
export function movesOf(query: string): string[] | null {
  const words = query
    .trim()
    .replace(/(\d+\.+)/g, '$1 ')
    .split(/\s+/)
    .filter(Boolean);
  const moves: string[] = [];
  for (const word of words) {
    if (NUMBER.test(word) && word.replace(NUMBER, '') === '') continue;
    if (!SAN.test(word)) return null;
    moves.push(word);
  }
  // A lone letter and digit such as "b3" is a move; a lone "e4" too. A word such as "re" is not.
  return moves.length > 0 ? moves : null;
}

/** Does a line begin with these moves? In English or in Italian notation, capitals or not. */
function beginsWith(opening: Opening, moves: readonly string[]): boolean {
  if (moves.length > opening.sans.length) return false;
  return moves.every((typed, at) => {
    const san = bare(opening.sans[at]!);
    const asked = bare(typed);
    return asked.toLowerCase() === san.toLowerCase() || asked.toLowerCase() === inItalian(san).toLowerCase();
  });
}

function matcher(query: string): ((opening: Opening, family: Family) => boolean) | null {
  const text = query.trim();
  if (text === '') return null;
  const moves = movesOf(text);
  if (moves && !(moves.length === 1 && ECO.test(text) && text.length === 3)) return (opening) => beginsWith(opening, moves);
  if (ECO.test(text) && text.length >= 2) {
    const code = text.toUpperCase();
    return (opening) => opening.eco.startsWith(code);
  }
  const words = fold(text).split(/\s+/).filter(Boolean);
  return (opening, family) => {
    const hay = fold(`${opening.name} ${family.italian} ${opening.variation === '' ? '' : italianVariation(opening.variation)} ${opening.eco}`);
    return words.every((word) => hay.includes(word));
  };
}

/** The families that answer, the most played first, each with the lines that answered. */
export function find(catalogue: Catalogue, filter: Filter = {}): Hit[] {
  const matches = matcher(filter.query ?? '');
  const hits: Hit[] = [];
  for (const family of catalogue.families) {
    if (filter.among && !filter.among.has(family.name)) continue;
    if (filter.side && filter.side !== 'both' && family.side !== filter.side) continue;
    if (filter.first && family.first !== filter.first) continue;
    let lines = family.lines;
    if (filter.gambits) lines = lines.filter(isGambit);
    if (filter.position != null) lines = lines.filter((line) => line.keys.includes(filter.position!));
    if (matches) lines = lines.filter((line) => matches(line, family));
    if (lines.length === 0) continue;
    hits.push({ family, lines, narrowed: lines.length < family.lines.length });
  }
  return hits;
}

/** How many lines a search found, in words: "53 linee", "1 linea". */
export const linesText = (n: number): string => (n === 1 ? '1 linea' : `${n.toLocaleString('it-IT')} linee`);

/** The second line of a row: the lines that answered by name when they are few, else their count. */
export function rowText(hit: Hit): string {
  if (!hit.narrowed) return `${hit.family.name} · ${linesText(hit.lines.length)}`;
  const names = [...new Set(hit.lines.map(variationName))];
  if (names.length <= 2) return names.join(', ');
  return `${names.slice(0, 2).join(', ')} e altre ${names.length - 2}`;
}

/* ---------- from a position ---------- */

/** The positions a line of moves passes through, as the catalogue names them; it stops at a move that is not legal. */
export function keysOfLine(ucis: readonly string[]): number[] {
  const pos = Chess.default();
  const keys: number[] = [];
  for (const uci of ucis) {
    const move = parseUci(uci);
    if (!move || !pos.isLegal(move)) break;
    pos.play(move);
    keys.push(positionKey(pos));
  }
  return keys;
}

/** The named opening a line of moves has reached: the longest line of the catalogue it passes through. */
export function deepest(catalogue: Catalogue, keys: readonly number[]): Opening | null {
  const index = lastKeys(catalogue);
  for (let at = keys.length - 1; at >= 0; at--) {
    const found = index.get(keys[at]!);
    if (found) return found;
  }
  return null;
}

const LAST = new WeakMap<Catalogue, Map<number, Opening>>();
/** For each position that ends a named line, that line (the most played, when two orders of moves end there). */
function lastKeys(catalogue: Catalogue): Map<number, Opening> {
  let index = LAST.get(catalogue);
  if (index) return index;
  index = new Map();
  for (const opening of catalogue.openings) {
    const key = opening.keys.at(-1)!;
    const held = index.get(key);
    if (!held || (opening.masters ?? -1) > (held.masters ?? -1)) index.set(key, opening);
  }
  LAST.set(catalogue, index);
  return index;
}

const BY_ID = new WeakMap<Catalogue, Map<string, Opening>>();
/** An opening by its moves, as an address writes them (`e2e4-c7c5`). */
export function openingById(catalogue: Catalogue, id: string): Opening | null {
  let index = BY_ID.get(catalogue);
  if (!index) BY_ID.set(catalogue, (index = new Map(catalogue.openings.map((opening) => [opening.id, opening]))));
  return index.get(id) ?? null;
}

/** The whole name of a line in Italian where there is one: "Difesa Siciliana: Variante Najdorf". */
export const italianName = (opening: Opening): string => (opening.variation === '' ? italianFamily(opening.family) : `${italianFamily(opening.family)}: ${italianVariation(opening.variation)}`);

/** The opening that ends exactly on this position, if it has a name. */
export const namedAt = (catalogue: Catalogue, key: number): Opening | null => lastKeys(catalogue).get(key) ?? null;

export interface Reply {
  readonly uci: string;
  readonly san: string;
  /** The named opening this move leads to: the one that ends there, or the most played that passes there. */
  readonly opening: Opening;
  readonly masters: number | null;
}

const NEXT = new WeakMap<Catalogue, Map<number, Reply[]>>();
/** The moves the catalogue knows from a position, each with the opening it leads to: the most played first. */
export function repliesFrom(catalogue: Catalogue, key: number): readonly Reply[] {
  let index = NEXT.get(catalogue);
  if (!index) {
    index = new Map();
    const start = positionKey(Chess.default());
    for (const opening of catalogue.openings) {
      for (let at = 0; at < opening.ucis.length; at++) {
        const from = at === 0 ? start : opening.keys[at - 1]!;
        let replies = index.get(from);
        if (!replies) index.set(from, (replies = []));
        const uci = opening.ucis[at]!;
        const ends = at === opening.ucis.length - 1;
        const held = replies.findIndex((reply) => reply.uci === uci);
        const better = (old: Reply): boolean => {
          const oldEnds = old.opening.keys.at(-1) === opening.keys[at];
          if (ends !== oldEnds) return ends;
          return (opening.masters ?? -1) > (old.opening.masters ?? -1);
        };
        if (held < 0) replies.push({ uci, san: opening.sans[at]!, opening, masters: ends ? opening.masters : null });
        else if (better(replies[held]!)) replies[held] = { uci, san: opening.sans[at]!, opening, masters: ends ? opening.masters : replies[held]!.masters };
      }
    }
    for (const replies of index.values()) replies.sort((a, b) => byGames(a.opening, b.opening));
    NEXT.set(catalogue, index);
  }
  return index.get(key) ?? [];
}

/** The start of the game, as a key. */
export const START_KEY = positionKey(Chess.default());
