/**
 * "Find the move": the position before a judged move, and what the player
 * tries in it. The only right answer is the move Lichess gave as best; a
 * move that mates at once is right by the rules. Nothing else is judged:
 * any other move is simply not the one Lichess prefers.
 */
import type { Chess } from 'chessops/chess';
import { makeSan } from 'chessops/san';
import type { NormalMove } from 'chessops/types';

export type Attempt =
  /** The move of Lichess. */
  | 'best'
  /** Not the move of Lichess, but it is checkmate. */
  | 'mate'
  /** The very move played in the game. */
  | 'played'
  | 'other';

const bare = (san: string): string => san.replace(/[+#?!]/g, '');

/** `pos` is the position before the move and is not changed. */
export function judgeAttempt(pos: Chess, move: NormalMove, bestSan: string, playedSan?: string): Attempt {
  const san = bare(makeSan(pos, move));
  if (san === bare(bestSan)) return 'best';
  const after = pos.clone();
  after.play(move);
  if (after.isCheckmate()) return 'mate';
  return playedSan !== undefined && san === bare(playedSan) ? 'played' : 'other';
}
