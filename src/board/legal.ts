import { castlingSide, type Chess } from 'chessops/chess';
import type { NormalMove, Square } from 'chessops/types';
import { kingCastlesTo, rookCastlesTo } from 'chessops/util';

/** A square the selected piece may go to, as the player sees it. */
export interface Target {
  /** The square to click or drop on. For castling: where the king lands. */
  readonly square: Square;
  /** The move in chessops form (castling is "king takes own rook"). */
  readonly move: NormalMove;
  readonly capture: boolean;
  /** A pawn reaching the last rank: the role still has to be chosen. */
  readonly promotion: boolean;
}

export function targetsFrom(pos: Chess, from: Square): Target[] {
  const piece = pos.board.get(from);
  if (!piece || piece.color !== pos.turn) return [];
  const out: Target[] = [];
  for (const to of pos.dests(from)) {
    const move: NormalMove = { from, to };
    const side = castlingSide(pos, move);
    if (side) {
      out.push({ square: kingCastlesTo(piece.color, side), move, capture: false, promotion: false });
      continue;
    }
    const rank = to >> 3;
    out.push({
      square: to,
      move,
      capture: pos.board.occupied.has(to) || (piece.role === 'pawn' && to === pos.epSquare),
      promotion: piece.role === 'pawn' && (rank === 0 || rank === 7),
    });
  }
  return out;
}

/** What a legal move does to the pieces on the board. */
export interface MovePlan {
  /** Where the moving piece ends up (the king's square when castling). */
  readonly dest: Square;
  /** Square of the captured piece: differs from `dest` for en passant. */
  readonly capture?: Square;
  /** The rook's trip when castling. */
  readonly rook?: { readonly from: Square; readonly to: Square };
}

export function planMove(pos: Chess, move: NormalMove): MovePlan {
  const piece = pos.board.get(move.from);
  if (!piece) throw new Error('No piece on the origin square');
  const side = castlingSide(pos, move);
  if (side) {
    const rookFrom = pos.castles.rook[piece.color][side];
    if (rookFrom === undefined) throw new Error('Castling without a rook');
    return {
      dest: kingCastlesTo(piece.color, side),
      rook: { from: rookFrom, to: rookCastlesTo(piece.color, side) },
    };
  }
  if (piece.role === 'pawn' && move.to === pos.epSquare) {
    return { dest: move.to, capture: move.to + (piece.color === 'white' ? -8 : 8) };
  }
  return pos.board.occupied.has(move.to) ? { dest: move.to, capture: move.to } : { dest: move.to };
}
