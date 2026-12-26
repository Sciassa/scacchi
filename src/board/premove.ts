/**
 * Where a piece could go if the position allowed it: the squares offered
 * for a premove. Pure geometry, on purpose. During the opponent's turn the
 * board must not hint at what will be possible or good afterwards, so every
 * square the piece could ever reach from where it stands is offered, and
 * the move is tried for real only when the opponent has moved.
 */
import type { Board } from 'chessops/board';
import type { Color, Square } from 'chessops/types';

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const;
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export function premoveSquares(board: Board, from: Square): Square[] {
  const piece = board.get(from);
  if (!piece) return [];
  const file = from & 7;
  const rank = from >> 3;
  const out: Square[] = [];
  const add = (f: number, r: number): void => {
    if (f >= 0 && f < 8 && r >= 0 && r < 8) out.push(r * 8 + f);
  };
  const ray = (steps: readonly (readonly [number, number])[]): void => {
    for (const [df, dr] of steps) for (let n = 1; n < 8; n++) add(file + df * n, rank + dr * n);
  };
  switch (piece.role) {
    case 'pawn': {
      const dir = piece.color === 'white' ? 1 : -1;
      add(file, rank + dir);
      if (rank === (piece.color === 'white' ? 1 : 6)) add(file, rank + 2 * dir);
      add(file - 1, rank + dir);
      add(file + 1, rank + dir);
      break;
    }
    case 'knight':
      for (const [df, dr] of KNIGHT) add(file + df, rank + dr);
      break;
    case 'bishop':
      ray(BISHOP);
      break;
    case 'rook':
      ray(ROOK);
      break;
    case 'queen':
      ray(ROOK);
      ray(BISHOP);
      break;
    case 'king':
      for (const [df, dr] of [...ROOK, ...BISHOP]) add(file + df, rank + dr);
      // Castling, from the starting square: the two squares beside the king's
      // neighbours, as on the real board the king is dropped there.
      if (from === homeKing(piece.color)) {
        add(file + 2, rank);
        add(file - 2, rank);
      }
      break;
  }
  return out;
}

const homeKing = (color: Color): Square => (color === 'white' ? 4 : 60);
