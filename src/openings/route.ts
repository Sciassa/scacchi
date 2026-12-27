/** The address of Aperture: whose side, and the moves so far. `#/aperture/bianco/e2e4-e7e5`. */
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';

import type { Color } from './repertoire';

export const SLUG: Readonly<Record<Color, string>> = { white: 'bianco', black: 'nero' };
const colorOf = (slug: string | undefined): Color => (slug === SLUG.black ? 'black' : 'white');

export interface Place {
  /** The three ways, or the training of the repertoire. */
  readonly mode: 'ways' | 'drill';
  readonly color: Color;
  /** The moves from the starting position, in UCI as Lichess writes them (castling: the king onto its rook). */
  readonly path: readonly string[];
}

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

export function placeOf(rest: readonly string[]): Place {
  if (rest[0] === 'repertorio') return { mode: 'drill', color: colorOf(rest[1]), path: [] };
  return { mode: 'ways', color: colorOf(rest[0]), path: cleanPath((rest[1] ?? '').split('-').filter(Boolean)) };
}

/** What follows `aperture` in the address of a position. */
export const restOf = (color: Color, path: readonly string[]): string[] => (path.length > 0 ? [SLUG[color], path.join('-')] : color === 'black' ? [SLUG.black] : []);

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
