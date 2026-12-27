/** Turns a list of SAN moves into positions the board can show. */
import { Chess } from 'chessops/chess';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';
import { isNormal } from 'chessops/types';

export interface Step {
  /** Position before the move. */
  readonly fenBefore: string;
  /** Position after the move. */
  readonly fen: string;
  readonly move: NormalMove;
  readonly san: string;
}

/** Replays SAN moves from a position. Throws on the first illegal one. */
export function replay(sans: readonly string[], fen: string = INITIAL_FEN): Step[] {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  return sans.map((san, i) => {
    const move = parseSan(pos, san);
    if (!move || !isNormal(move)) throw new Error(`Illegal move ${i + 1}: ${san}`);
    const fenBefore = makeFen(pos.toSetup());
    pos.play(move);
    return { fenBefore, fen: makeFen(pos.toSetup()), move, san };
  });
}
