/**
 * The list of moves Lichess sends is the truth of a game. These functions
 * turn it into a position and back, and deal with the one trap of the
 * format: castling. Lichess writes it as the king's own move ("e1g1") but
 * may also write "king takes its rook" ("e1h1"), which is how chessops
 * thinks. Both are read; the first is what we send.
 */
import { castlingSide, Chess, normalizeMove } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeSanAndPlay } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import { kingCastlesTo, makeUci, parseUci } from 'chessops/util';

export interface Line {
  readonly pos: Chess;
  /** English SAN of every move. */
  readonly sans: readonly string[];
  /** Every move in one spelling (chessops's), so two lines can be compared. */
  readonly canon: readonly string[];
  readonly fen: string;
  /** The last move, in chessops form. */
  readonly last: NormalMove | undefined;
}

/** Splits the `moves` field of a game state. */
export const splitMoves = (moves: string): string[] => moves.split(' ').filter(Boolean);

/** Replays a game from the start. Null when a move is not legal: the list is not to be trusted. */
export function replay(ucis: readonly string[]): Line | null {
  const pos = Chess.default();
  const sans: string[] = [];
  const canon: string[] = [];
  let last: NormalMove | undefined;
  for (const uci of ucis) {
    const parsed = parseUci(uci);
    if (!parsed || !('from' in parsed)) return null;
    const move = normalizeMove(pos, parsed) as NormalMove;
    if (!pos.isLegal(move)) return null;
    canon.push(makeUci(move));
    sans.push(makeSanAndPlay(pos, move));
    last = move;
  }
  return { pos, sans, canon, fen: makeFen(pos.toSetup()), last };
}

/** A move as Lichess wants it: castling as the king's two squares, promotion as a last letter. */
export function wireUci(pos: Chess, move: NormalMove): string {
  const side = castlingSide(pos, move);
  return side ? makeUci({ from: move.from, to: kingCastlesTo(pos.turn, side) }) : makeUci(move);
}

/** How a list of moves relates to the one we have. */
export type Relation =
  | 'same'
  /** Ours plus exactly one move. */
  | 'one-more'
  /** Ours without its last move. */
  | 'one-less'
  | 'different';

export function relate(ours: readonly string[], theirs: readonly string[]): Relation {
  const shared = Math.min(ours.length, theirs.length);
  for (let i = 0; i < shared; i++) if (ours[i] !== theirs[i]) return 'different';
  if (theirs.length === ours.length) return 'same';
  if (theirs.length === ours.length + 1) return 'one-more';
  if (theirs.length === ours.length - 1) return 'one-less';
  return 'different';
}
