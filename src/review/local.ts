/**
 * The game just played, as the archive keeps a game, made from what the app
 * already knows of it: Rivedi and the analysis start at once, without
 * waiting for Lichess to hand the game back. When the import brings the same
 * game, with the clocks, the opening and the rest, that one takes its place.
 */
import type { Game } from '../play/session.svelte';

import type { Side, StoredGame } from './game';

/** Games that were never really played are not worth a review. */
const NOT_PLAYED = ['aborted', 'noStart', 'created', 'started'];

export function fromLive(game: Game, me: { readonly id: string; readonly name: string }, now: number): StoredGame | null {
  if (!game.id || !game.ending || !game.status || game.began === null || !game.speed) return null;
  if (game.sans.length < 2 || NOT_PLAYED.includes(game.status)) return null;
  const side = (color: 'white' | 'black'): Side => {
    const player = game.players[color];
    const mine = color === game.me;
    if (player.ai !== undefined) return { id: '', name: player.name, ai: player.ai };
    return {
      id: mine ? me.id : (game.opponentId ?? player.name).toLowerCase(),
      name: mine ? me.name : player.name,
      ...(player.rating === null ? {} : { rating: player.rating }),
      ...(player.provisional ? { provisional: true } : {}),
      ...(mine && game.ratingDiff !== null ? { ratingDiff: game.ratingDiff } : {}),
    };
  };
  return {
    id: game.id,
    at: game.began,
    endedAt: now,
    rated: game.rated,
    speed: game.speed,
    perf: game.speed,
    status: game.status,
    ...(game.ending.winner ? { winner: game.ending.winner } : {}),
    white: side('white'),
    black: side('black'),
    me: game.me,
    sans: [...game.sans],
    clock: { initial: Math.round(game.clock.initial / 1000), increment: Math.round(game.clock.increment / 1000) },
  };
}
