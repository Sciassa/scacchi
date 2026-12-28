/** The addresses of Aperture: the catalogue, a card, the three ways, a line being studied. */
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';

import type { Color } from './lines';

export const SLUG: Readonly<Record<Color, string>> = { white: 'bianco', black: 'nero' };
const colorOf = (slug: string | undefined): Color => (slug === SLUG.black ? 'black' : 'white');

export type Place =
  /** The catalogue, with the opening whose card is open (its moves), if any. */
  | { readonly mode: 'catalogue'; readonly color: Color; readonly path: readonly string[] }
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

/**
 * `#/aperture` is the catalogue and `#/aperture/scheda/e2e4-c7c5` the card of an opening;
 * `#/aperture/bianco/e2e4-e7e5` the three ways; `#/aperture/studia/nero/e2e4-c7c5` a line being
 * studied; `#/aperture/ripasso` the lines of today. The address of the old repertoire leads to the catalogue.
 */
export function placeOf(rest: readonly string[]): Place {
  if (rest[0] === 'scheda') return { mode: 'catalogue', color: 'white', path: movesIn(rest[1]) };
  if (rest[0] === 'studia') {
    const path = movesIn(rest[2]);
    return path.length > 0 ? { mode: 'study', color: colorOf(rest[1]), path } : { mode: 'catalogue', color: 'white', path: [] };
  }
  if (rest[0] === 'ripasso') return { mode: 'review', color: 'white', path: [] };
  if (rest[0] === SLUG.white || rest[0] === SLUG.black) return { mode: 'ways', color: colorOf(rest[0]), path: movesIn(rest[1]) };
  return { mode: 'catalogue', color: 'white', path: [] };
}

/** What follows `aperture` in the address of a position seen three ways. */
export const restOf = (color: Color, path: readonly string[]): string[] => (path.length > 0 ? [SLUG[color], path.join('-')] : [SLUG[color]]);
/** What follows `aperture` for the card of an opening, and for a line being studied. */
export const cardRest = (ucis: readonly string[]): string[] => (ucis.length > 0 ? ['scheda', ucis.join('-')] : []);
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
