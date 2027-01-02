/**
 * «Ultimamente lasci pezzi indifesi.» One sentence before a game, from my
 * last games that have been judged already. Pure: it reads what is stored
 * (the moves, the judgments, the better lines, the clocks) and the rules of
 * the game. No request and no engine is needed to say it.
 *
 * A flaw is a fact about one of my errors (Errore, Errore grave), counted
 * once for each game it appears in:
 *
 * - `hung`: after my move the other side can take a piece of mine and come
 *   out at least two points ahead (the same count of exchanges the
 *   sentences of Rivedi use; a pawn is not a piece), and no exchange was
 *   under way;
 * - `missed`: the better line won at least two points of material, my move
 *   took nothing, and it is not counted as `hung` already;
 * - `mate`: before my move I had a forced mate, after it I had none;
 * - `time`: I made the error with less than a tenth of my time left;
 * - a phase: most of my errors of that game are in it.
 *
 * A flaw is named only if it is in at least five games and clearly the most
 * frequent of its family: what goes wrong (`hung`, `missed`, `mate`), or
 * when (`time`, the phases). What goes wrong is said before when. Otherwise
 * nothing is said at all.
 */
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';

import { replay } from '../board/replay';
import type { Phase, StoredGame } from './game';
import { exchange } from '../engine/labels';
import { swingAlong } from './material';
import { clockAfter, evalAfter, judgments, phaseAt, seenBy, standBefore } from './reading';

export type Flaw = 'hung' | 'missed' | 'mate' | 'time' | Phase;

/** How many of my last judged games are looked at. */
export const LAST_GAMES = 20;
/** A flaw is named from this many games. */
export const MIN_GAMES = 5;
/** And only with this many games more than the next flaw of its family. */
export const CLEAR = 2;
/** A piece, or the exchange: what «pezzi» means here, in points. A pawn is not one. */
export const PIECE = 2;
/** Little time: under a tenth of what the clock started with. */
export const LOW_TIME = 0.1;

const WHAT: readonly Flaw[] = ['hung', 'missed', 'mate'];
const WHEN: readonly Flaw[] = ['time', 'opening', 'middlegame', 'endgame'];

export const FLAW_SENTENCE: Readonly<Record<Flaw, string>> = {
  hung: 'Ultimamente lasci pezzi indifesi.',
  missed: 'Ultimamente non prendi ciò che potresti vincere.',
  mate: 'Ultimamente ti sfuggono dei matti.',
  time: 'Ultimamente sbagli quando ti resta poco tempo.',
  opening: 'Ultimamente sbagli soprattutto in apertura.',
  middlegame: 'Ultimamente sbagli soprattutto nel mediogioco.',
  endgame: 'Ultimamente sbagli soprattutto nel finale.',
};

/** A game that has been judged from its first move to its last. */
export const judged = (game: StoredGame): boolean => game.analysis !== undefined && game.analysis.length > 0 && !game.partial;

const positionOf = (fen: string): Chess | null => {
  const setup = parseFen(fen);
  if (setup.isErr) return null;
  const made = Chess.fromSetup(setup.value);
  return made.isErr ? null : made.value;
};

/**
 * The most the side to move wins by taking one of the other side's pieces
 * (a pawn is not a piece) and playing out the exchange on its square.
 */
function pieceInTake(pos: Chess): number {
  let most = 0;
  const theirs = pos.board[pos.turn === 'white' ? 'black' : 'white'].diff(pos.board.pawn).diff(pos.board.king);
  for (const square of theirs) most = Math.max(most, exchange(pos, square));
  return most;
}

/** The flaws of one game: each at most once, whatever the number of errors. */
export function flawsOf(game: StoredGame): ReadonlySet<Flaw> {
  const found = new Set<Flaw>();
  const mine = judgments(game).filter((judgment) => judgment.color === game.me && judgment.severity !== 'inacc');
  if (mine.length === 0) return found;
  let steps: ReturnType<typeof replay>;
  try {
    steps = replay(game.sans);
  } catch {
    return found;
  }
  const phases: Record<Phase, number> = { opening: 0, middlegame: 0, endgame: 0 };
  for (const error of mine) {
    const step = steps[error.ply];
    if (!step) continue;
    phases[phaseAt(game, error.ply)]++;

    // In the middle of an exchange what stands to be taken is not what my move left there.
    const exchanging = (game.sans[error.ply - 1] ?? '').includes('x');
    const after = positionOf(step.fen);
    const hung = !exchanging && after !== null && !after.isEnd() && pieceInTake(after) >= PIECE;
    if (hung) found.add('hung');
    else {
      // What the better line won, counted where the board comes to rest, against a move of mine that took nothing.
      const better = swingAlong(step.fenBefore, error.line, game.me);
      if (better && better.net >= PIECE && !error.san.includes('x')) found.add('missed');
    }

    const before = seenBy(standBefore(game, error.ply), game.me);
    const then = seenBy(evalAfter(game, error.ply), game.me);
    if (before && 'mate' in before && before.mate > 0 && then && !('mate' in then && then.mate > 0)) found.add('mate');

    const left = clockAfter(game, error.ply);
    const whole = (game.clock?.initial ?? 0) * 100;
    if (left !== null && whole > 0 && left < whole * LOW_TIME) found.add('time');
  }
  // The phase most of my errors of this game are in: more than in the other two together.
  for (const phase of ['opening', 'middlegame', 'endgame'] as const) {
    if (phases[phase] * 2 > mine.length) found.add(phase);
  }
  return found;
}

export interface Lately {
  readonly flaw: Flaw;
  /** In how many of the games looked at. Never shown: it decides, it is not a score. */
  readonly games: number;
  /** The games it was seen in, most recent first. */
  readonly seen: readonly string[];
}

/** Of a family of flaws, the one that is in enough games and clearly ahead of the others; or none. */
function clearest(family: readonly Flaw[], seen: ReadonlyMap<Flaw, string[]>): Lately | null {
  const ranked = family.map((flaw) => ({ flaw, games: seen.get(flaw) ?? [] })).sort((a, b) => b.games.length - a.games.length);
  const [first, second] = ranked;
  if (!first || first.games.length < MIN_GAMES) return null;
  if (second && first.games.length - second.games.length < CLEAR) return null;
  return { flaw: first.flaw, games: first.games.length, seen: first.games };
}

/** My last games that have been judged, most recent first: the ones looked at. */
export const lastJudged = (games: readonly StoredGame[]): StoredGame[] =>
  games
    .filter(judged)
    .sort((a, b) => b.at - a.at)
    .slice(0, LAST_GAMES);

/** The one flaw to name, from the flaws of each game looked at (`flawsOf`), most recent first. */
export function nameFlaw(each: readonly { readonly id: string; readonly flaws: ReadonlySet<Flaw> }[]): Lately | null {
  const seen = new Map<Flaw, string[]>();
  for (const game of each) {
    for (const flaw of game.flaws) seen.set(flaw, [...(seen.get(flaw) ?? []), game.id]);
  }
  return clearest(WHAT, seen) ?? clearest(WHEN, seen);
}

/**
 * The one flaw to name, from every game stored: my last `LAST_GAMES` that
 * have been judged. Null when there is nothing clear to say.
 */
export const lately = (games: readonly StoredGame[]): Lately | null => nameFlaw(lastJudged(games).map((game) => ({ id: game.id, flaws: flawsOf(game) })));

/**
 * Where a flaw is trained: an exercise Allenati (or Aperture) has already.
 * `needs` is what `assistance` must allow for the link to be there.
 *
 * What goes wrong on the board is trained on the positions where it went
 * wrong, my own errors; if none of them waits, on the puzzles of the day.
 * A phase is trained with the puzzles of Lichess on that phase; the opening
 * with my openings; the time is not an exercise, it is looked at.
 */
export interface Remedy {
  readonly section: 'allenati' | 'aperture';
  readonly rest: string;
  readonly text: string;
  readonly needs: 'review' | 'puzzles' | 'openings';
}
const TRAIN = 'Allenalo in 3 minuti';
export function remedyOf(flaw: Flaw, errorsWaiting: boolean): Remedy {
  if (flaw === 'time') return { section: 'allenati', rest: 'tempo', text: 'Guarda dove perdi tempo', needs: 'review' };
  if (flaw === 'opening') return { section: 'aperture', rest: '', text: 'Ripassa le tue aperture', needs: 'openings' };
  if (flaw === 'middlegame') return { section: 'allenati', rest: 'puzzle/mediogioco', text: TRAIN, needs: 'puzzles' };
  if (flaw === 'endgame') return { section: 'allenati', rest: 'puzzle/finale', text: TRAIN, needs: 'puzzles' };
  return errorsWaiting ? { section: 'allenati', rest: 'errori', text: TRAIN, needs: 'review' } : { section: 'allenati', rest: 'puzzle', text: TRAIN, needs: 'puzzles' };
}
