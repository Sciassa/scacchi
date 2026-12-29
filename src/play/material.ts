/**
 * Material, read from the position: the pieces taken so far and who is ahead
 * on points. Counting pieces is not help: it is what anyone sees on the board,
 * and what Lichess shows during a game. Nothing here asks anybody anything.
 */
import type { Board } from 'chessops/board';
import { parseFen } from 'chessops/fen';
import type { Color, Role } from 'chessops/types';

const START: Readonly<Record<Exclude<Role, 'king'>, number>> = { queen: 1, rook: 2, bishop: 2, knight: 2, pawn: 8 };
const ORDER = ['queen', 'rook', 'bishop', 'knight', 'pawn'] as const;

/** What a piece is worth, as it is taught: 1, 3, 3, 5, 9. */
export const WORTH: Readonly<Record<Role, number>> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };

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

/** The points of `color` that stand on the board. Counted on what is there, not on what was taken: a promotion counts. */
export const pointsOn = (board: Board, color: Color): number => ORDER.reduce((sum, role) => sum + WORTH[role] * board.pieces(color, role).size(), 0);

/** By how many points White is ahead; negative when Black is. */
export const leadOf = (board: Board): number => pointsOn(board, 'white') - pointsOn(board, 'black');

export interface Material {
  readonly lost: Readonly<Record<Color, readonly Role[]>>;
  /** Points White is ahead by; negative for Black; 0 when level. */
  readonly lead: number;
}

export const LEVEL: Material = { lost: { white: [], black: [] }, lead: 0 };

export function materialOn(board: Board): Material {
  return { lost: { white: lostPieces(board, 'white'), black: lostPieces(board, 'black') }, lead: leadOf(board) };
}

/** The material of a position given as FEN; level, with nothing taken, if it cannot be read. */
export function materialAt(fen: string): Material {
  const setup = parseFen(fen);
  return setup.isOk ? materialOn(setup.value.board) : LEVEL;
}

/** The points `color` is ahead by, 0 when it is not. */
export const aheadBy = (material: Material, color: Color): number => Math.max(0, color === 'white' ? material.lead : -material.lead);

const points = (n: number): string => (n === 1 ? '1 punto' : `${n} punti`);

/**
 * The lead in words, for who does not see it: from my side in my own game
 * ("sei avanti di 3 punti di materiale"), by the name of the colour in a game
 * between two others. Empty when the material is level.
 */
export function leadInWords(material: Material, me?: Color): string {
  if (material.lead === 0) return '';
  const ahead: Color = material.lead > 0 ? 'white' : 'black';
  const by = points(Math.abs(material.lead));
  if (me === undefined) return `Il ${ahead === 'white' ? 'Bianco' : 'Nero'} è avanti di ${by} di materiale`;
  return ahead === me ? `Sei avanti di ${by} di materiale` : `L’avversario è avanti di ${by} di materiale`;
}
