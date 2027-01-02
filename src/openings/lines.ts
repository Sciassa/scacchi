/**
 * A line of moves from the starting position: what an opening is, here.
 * The same line has the same id wherever it is written, so a calendar or a
 * file from another browser finds it again.
 */
import { Chess } from 'chessops/chess';
import { makeSan } from 'chessops/san';
import { parseUci } from 'chessops/util';

import { moveNumber, toItalian } from '../board/notation';

export type Color = 'white' | 'black';
export const COLOR_NAME: Readonly<Record<Color, string>> = { white: 'Bianco', black: 'Nero' };

export interface Line {
  /** The moves in UCI, joined by spaces. */
  readonly id: string;
  readonly ucis: readonly string[];
  /** In English notation. */
  readonly sans: readonly string[];
}

/** A line from its moves in UCI. Null if a move is not legal. */
export function lineOf(ucis: readonly string[]): Line | null {
  const pos = Chess.default();
  const sans: string[] = [];
  for (const uci of ucis) {
    const move = parseUci(uci);
    if (!move || !pos.isLegal(move)) return null;
    sans.push(makeSan(pos, move));
    pos.play(move);
  }
  return { id: ucis.join(' '), ucis: [...ucis], sans };
}

/** Does `line` begin with `start`? */
export const startsWith = (line: readonly string[], start: readonly string[]): boolean => start.length <= line.length && start.every((uci, i) => line[i] === uci);

/** The moves of a line as they are read here: "1. e4 e5 2. Cf3". From `from` on: "2… Cc6 3. Ab5". */
export function movesText(sans: readonly string[], from = 0): string {
  return sans
    .map((san, i) => (i % 2 === 0 || i === from ? `${moveNumber(i + 1)}${toItalian(san)}` : toItalian(san)))
    .slice(from)
    .join(' ');
}

/** Which plies of a line are mine to play. */
export const isMine = (ply: number, color: Color): boolean => (ply % 2 === 0) === (color === 'white');

/** Does a line ask anything of who plays `color`? */
export const asks = (ucis: readonly string[], color: Color): boolean => ucis.length >= (color === 'white' ? 1 : 2);
