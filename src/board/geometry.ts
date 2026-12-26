import type { Color, Square } from 'chessops/types';

/** A cell in screen space: column 0 is the left edge, row 0 the top edge. */
export interface Cell {
  readonly col: number;
  readonly row: number;
}

/** Where a square is drawn for the given orientation. */
export function cellOf(square: Square, orientation: Color): Cell {
  const file = square & 7;
  const rank = square >> 3;
  return orientation === 'white'
    ? { col: file, row: 7 - rank }
    : { col: 7 - file, row: rank };
}

/** The square drawn at a screen cell. */
export function squareAt(cell: Cell, orientation: Color): Square {
  return orientation === 'white'
    ? (7 - cell.row) * 8 + cell.col
    : cell.row * 8 + (7 - cell.col);
}

/** Index of a cell in the row-major grid the board is built from. */
export const cellIndex = (cell: Cell): number => cell.row * 8 + cell.col;

/** Cell under a point, given the board rectangle. Null when outside. */
export function cellFromPoint(
  x: number,
  y: number,
  rect: { left: number; top: number; width: number; height: number },
): Cell | null {
  const col = Math.floor(((x - rect.left) / rect.width) * 8);
  const row = Math.floor(((y - rect.top) / rect.height) * 8);
  return col >= 0 && col < 8 && row >= 0 && row < 8 ? { col, row } : null;
}

/** King-move distance from a cell to every cell of the grid (row-major). */
export function ringDistances(origin: Cell): number[] {
  return Array.from({ length: 64 }, (_, i) =>
    Math.max(Math.abs((i & 7) - origin.col), Math.abs((i >> 3) - origin.row)),
  );
}

/** A dark square has odd parity in screen space, whatever the orientation. */
export const isDarkCell = (cell: Cell): boolean => (cell.col + cell.row) % 2 === 1;
