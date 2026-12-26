/** Pieces taken so far, read from the position. Allowed during a live game. */
import type { Board } from 'chessops/board';
import type { Color, Role } from 'chessops/types';

const START: Readonly<Record<Exclude<Role, 'king'>, number>> = { queen: 1, rook: 2, bishop: 2, knight: 2, pawn: 8 };
const ORDER = ['queen', 'rook', 'bishop', 'knight', 'pawn'] as const;

/**
 * The pieces of `color` that are no longer on the board, most valuable first.
 * A promoted pawn counts as a lost pawn; extra pieces from promotion are ignored.
 */
export function lostPieces(board: Board, color: Color): Role[] {
  return ORDER.flatMap((role) => {
    const missing = Math.max(0, START[role] - board.pieces(color, role).size());
    return Array<Role>(missing).fill(role);
  });
}
