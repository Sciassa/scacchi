/** The addresses of Aperture: my openings, one being learned, the catalogue to look through, a card, the three ways, a line being studied. */
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';

import type { Color } from './lines';

export const SLUG: Readonly<Record<Color, string>> = { white: 'bianco', black: 'nero' };
const colorOf = (slug: string | undefined): Color => (slug === SLUG.black ? 'black' : 'white');

export type Place =
  /** The entrance: the three openings of mine. */
  | { readonly mode: 'mine'; readonly color: Color; readonly path: readonly string[] }
  /** The catalogue to look through; `only`: what it starts narrowed to (`bianco`, `e4`, `d4`, `mie`). */
  | { readonly mode: 'explore'; readonly color: Color; readonly path: readonly string[]; readonly only: string }
  /** An opening being learned: its steps, or one of them (`step`, and for the answers which one). */
  | { readonly mode: 'learn'; readonly color: Color; readonly path: readonly string[]; readonly step: string; readonly part: string }
  /** The card of an opening (its moves): its variations, my games, the three ways. */
  | { readonly mode: 'card'; readonly color: Color; readonly path: readonly string[] }
  /** The same position three ways: me, my level, the masters. */
  | { readonly mode: 'ways'; readonly color: Color; readonly path: readonly string[] }
  /** One line, studied: `color` is the side I play. */
  | { readonly mode: 'study'; readonly color: Color; readonly path: readonly string[] }
  /** The lines that come back today, one after the other. */
  | { readonly mode: 'review'; readonly color: Color; readonly path: readonly string[] };

/** The moves of an address that are legal, one after the other, written the one way. */
export function cleanPath(ucis: readonly string[]): string[] {
  const pos = Chess.default();
  const path: string[] = [];
  for (const uci of ucis) {
    const parsed = parseUci(uci);
    if (!parsed || !('from' in parsed) || !pos.isLegal(parsed)) break;
    const move = normalizeMove(pos, parsed) as NormalMove;
    path.push(makeUci(move));
    pos.play(move);
  }
  return path;
}

const movesIn = (part: string | undefined): string[] => cleanPath((part ?? '').split('-').filter(Boolean));

/** What the catalogue can start narrowed to: the answers for one of my three places, or what I keep. */
export const ONLY = ['bianco', 'e4', 'd4', 'mie'] as const;

/**
 * `#/aperture` are my openings; `#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4` one being
 * learned and `…/mosse` one of its steps; `#/aperture/esplora` the catalogue to look through;
 * `#/aperture/scheda/e2e4-c7c5` the card of an opening; `#/aperture/bianco/e2e4-e7e5` the three
 * ways; `#/aperture/studia/nero/e2e4-c7c5` a line being studied; `#/aperture/ripasso` the lines
 * of today. The addresses of before lead where their things are now: the catalogue was the
 * entrance, the card is still a card, the old repertoire leads to my openings.
 */
export function placeOf(rest: readonly string[]): Place {
  const mine: Place = { mode: 'mine', color: 'white', path: [] };
  if (rest[0] === 'esplora') return { mode: 'explore', color: 'white', path: [], only: ONLY.find((only) => only === rest[1]) ?? '' };
  if (rest[0] === 'scheda') {
    const path = movesIn(rest[1]);
    return path.length > 0 ? { mode: 'card', color: 'white', path } : { mode: 'explore', color: 'white', path: [], only: '' };
  }
  if (rest[0] === 'impara') {
    const path = movesIn(rest[2]);
    return path.length > 0 ? { mode: 'learn', color: colorOf(rest[1]), path, step: rest[3] ?? '', part: rest[4] ?? '' } : mine;
  }
  if (rest[0] === 'studia') {
    const path = movesIn(rest[2]);
    return path.length > 0 ? { mode: 'study', color: colorOf(rest[1]), path } : mine;
  }
  if (rest[0] === 'ripasso') return { mode: 'review', color: 'white', path: [] };
  if (rest[0] === SLUG.white || rest[0] === SLUG.black) return { mode: 'ways', color: colorOf(rest[0]), path: movesIn(rest[1]) };
  return mine;
}

/** What follows `aperture` in the address of a position seen three ways. */
export const restOf = (color: Color, path: readonly string[]): string[] => (path.length > 0 ? [SLUG[color], path.join('-')] : [SLUG[color]]);
/** What follows `aperture` for the card of an opening, and for a line being studied. */
export const cardRest = (ucis: readonly string[]): string[] => (ucis.length > 0 ? ['scheda', ucis.join('-')] : ['esplora']);
/** The catalogue to look through, narrowed or not. */
export const exploreRest = (only: (typeof ONLY)[number] | '' = ''): string[] => (only ? ['esplora', only] : ['esplora']);
/** An opening to learn, from moves that belong to it: the screen finds the course. */
export const learnRest = (color: Color, ucis: readonly string[]): string[] => (ucis.length > 0 ? ['impara', SLUG[color], ucis.join('-')] : []);
export const studyRest = (color: Color, ucis: readonly string[]): string[] => ['studia', SLUG[color], ucis.join('-')];

/** The position after the moves, and the last one. */
export function positionAt(path: readonly string[]): { pos: Chess; fen: string; last: NormalMove | undefined } {
  const pos = Chess.default();
  let last: NormalMove | undefined;
  for (const uci of path) {
    const move = parseUci(uci);
    if (!move || !('from' in move) || !pos.isLegal(move)) break;
    pos.play(move);
    last = move;
  }
  return { pos, fen: makeFen(pos.toSetup()), last };
}

/** The same move as Lichess writes it. */
export const uciOf = (pos: Chess, move: NormalMove): string => makeUci(normalizeMove(pos, move));

/** The first moves of a game, as an address wants them: from a game in Rivedi to its opening here. */
export function pathOf(sans: readonly string[], plies: number): string[] {
  const pos = Chess.default();
  const path: string[] = [];
  for (const san of sans.slice(0, Math.max(0, plies))) {
    const move = parseSan(pos, san);
    if (!move || !('from' in move)) break;
    path.push(uciOf(pos, move));
    pos.play(move);
  }
  return path;
}
