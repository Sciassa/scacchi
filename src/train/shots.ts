/** The pictures of an item of a run: as it waits, with no hint, and as it was solved. */
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import type { Color, NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';

import type { Item } from './session';

export interface Shot {
  readonly fen: string;
  readonly move?: NormalMove | undefined;
  readonly orientation: Color;
}

export const sideOf = (item: Item): Color => (item.kind === 'error' ? item.exercise.me : item.puzzle.me);

/** The position as it is given: for a puzzle, before the opponent's last move. Nothing is marked. */
export const waiting = (item: Item): Shot => ({ fen: item.kind === 'error' ? item.exercise.fen : item.puzzle.fen, orientation: sideOf(item) });

/** The position after the solution, with its last move marked. */
export function solved(item: Item): Shot {
  const start = item.kind === 'error' ? item.exercise.fen : item.puzzle.start;
  const moves = item.kind === 'error' ? [item.exercise.best] : item.puzzle.solution;
  const pos = Chess.fromSetup(parseFen(start).unwrap()).unwrap();
  let last: NormalMove | undefined;
  for (const uci of moves) {
    const move = parseUci(uci);
    if (!move || !('from' in move) || !pos.isLegal(move)) break;
    pos.play(move);
    last = move;
  }
  return { fen: makeFen(pos.toSetup()), move: last, orientation: sideOf(item) };
}
