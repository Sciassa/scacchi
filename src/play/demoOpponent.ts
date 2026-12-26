/**
 * The opponent of the demo game. It follows the recorded game as long as the
 * player does, then plays simply: mate if there is one, otherwise the most
 * valuable capture, otherwise anything. It is the other side of the board,
 * never a help for the player.
 */
import type { Chess } from 'chessops/chess';
import { parseSan } from 'chessops/san';
import type { NormalMove, Role } from 'chessops/types';
import { isNormal } from 'chessops/types';

const VALUE: Readonly<Record<Role, number>> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };

/** Every legal move of the side to move. Pawns reaching the last rank become queens. */
export function legalMoves(pos: Chess): NormalMove[] {
  const moves: NormalMove[] = [];
  for (const [from, dests] of pos.allDests()) {
    for (const to of dests) {
      const promotes = pos.board.get(from)?.role === 'pawn' && (to < 8 || to >= 56);
      moves.push(promotes ? { from, to, promotion: 'queen' } : { from, to });
    }
  }
  return moves;
}

/**
 * The reply to the position. `played` are the moves so far and `script` the
 * recorded game, both in English SAN. Returns undefined when there is no legal move.
 */
export function demoReply(
  pos: Chess,
  played: readonly string[],
  script: readonly string[],
  random: () => number = Math.random,
): NormalMove | undefined {
  const next = script[played.length];
  if (next && played.every((san, i) => san === script[i])) {
    const move = parseSan(pos, next);
    if (move && isNormal(move)) return move;
  }

  const moves = legalMoves(pos);
  if (moves.length === 0) return undefined;
  const us = pos.turn;
  let best: NormalMove[] = [];
  let bestScore = -1;
  for (const move of moves) {
    const after = pos.clone();
    after.play(move);
    if (after.isCheckmate()) return move;
    const taken = pos.board.get(move.to);
    // In chessops castling is "king takes own rook": that is not a capture.
    const score = taken && taken.color !== us ? VALUE[taken.role] : 0;
    if (score > bestScore) {
      best = [move];
      bestScore = score;
    } else if (score === bestScore) {
      best.push(move);
    }
  }
  return best[Math.min(best.length - 1, Math.floor(random() * best.length))];
}
