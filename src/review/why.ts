/**
 * What a review acts out on the board, and where it stops by itself. Only
 * what can be counted: the engine's answer to an error, played as far as the
 * material it costs is gone (`material.ts`), and the one line that says what
 * the better move kept. No plans and no intentions.
 */
import { moveNumber, toItalian } from '../board/notation';
import { replay, type Step } from '../board/replay';

import type { Color, StoredGame } from './game';
import { consequenceOf, swingAlong } from './material';
import { heavier, judgments, moments, seenBy, type Judgment } from './reading';
import { signedEval, standing } from './sentence';
import { namedIn } from './summary';

/** A scene never plays more than this many half-moves of the answer. */
export const SCENE_MAX = 4;
/** Without a consequence that can be counted, only the answer and one move more. */
export const SCENE_PLAIN = 2;

/** The moves of a line that the rules allow, from `fen`: an illegal one ends it there. */
export function playable(sans: readonly string[], fen: string): Step[] {
  for (let length = sans.length; length > 0; length--) {
    try {
      return replay(sans.slice(0, length), fen);
    } catch {
      // Shorter, until every move is legal.
    }
  }
  return [];
}

export interface Scene {
  /** The answer to the error, move by move, from the position after it. */
  readonly steps: readonly Step[];
  /** The material the error costs is counted along these moves: they are shown as what they are. */
  readonly certain: boolean;
}

/**
 * What is acted out after an error: the engine's answer (`reply`, from the
 * position after the move) until the count of the pieces is what it will be
 * at the end of the line, four half-moves at most. When nothing can be
 * counted (`certain` false), the first two half-moves and no more.
 */
export function sceneOf(fenBefore: string, played: string, fen: string, reply: readonly string[], mover: Color, certain: boolean): Scene {
  const steps = playable(reply, fen);
  if (!certain) return { steps: steps.slice(0, SCENE_PLAIN), certain: false };
  const sans = steps.map((step) => step.san);
  const whole = swingAlong(fenBefore, [played, ...sans], mover);
  const most = Math.min(SCENE_MAX, steps.length);
  let length = most;
  if (whole) {
    for (let k = 1; k <= most; k++) {
      const so = swingAlong(fenBefore, [played, ...sans.slice(0, k)], mover);
      if (so && so.net === whole.net && so.lost.length === whole.lost.length && so.won.length === whole.won.length) {
        length = k;
        break;
      }
    }
  }
  return { steps: steps.slice(0, length), certain: true };
}

const SAVED: Readonly<Record<string, string>> = { queen: 'La donna è salva', rook: 'La torre è salva', bishop: 'L’alfiere è salvo', knight: 'Il cavallo è salvo', pawn: 'Il pedone è salvo' };
const SAVES: Readonly<Record<string, string>> = { queen: 'Salvava la donna', rook: 'Salvava la torre', bishop: 'Salvava l’alfiere', knight: 'Salvava il cavallo', pawn: 'Salvava il pedone' };

/** «Meglio 27. Af5» for a move of mine; «Per lui era meglio 14… Cf6» for one of the opponent. */
export function betterTitle(judgment: Judgment, me: Color): string {
  const move = `${moveNumber(judgment.ply + 1)}${toItalian(judgment.bestSan)}`;
  return judgment.color === me ? `Meglio ${move}` : `Per lui era meglio ${move}`;
}

/**
 * The one line under the better move: what it keeps, when that can be
 * counted, and where the game stood with it. «L’alfiere è salvo e resti a
 * +3,5.» The value is the one before the error, from the side of `me`.
 *
 * The count is the one the sentence of the error uses (`consequenceOf`): a
 * piece is «salvo» when the move played loses that one piece (with pawns at
 * most) along the engine's answer, and the line of the better move keeps it;
 * «Vince…» when the better move won material the move played did not.
 */
export function insteadLine(judgment: Judgment, me: Color, fenBefore: string, reply: readonly string[], afterCapture = false): string {
  const mine = judgment.color === me;
  const before = standing(seenBy(judgment.before, me));
  let value = '';
  if (before) {
    const number = signedEval(seenBy(judgment.before, me));
    if (before.kind === 'level') value = mine ? 'la partita resta pari' : 'la partita restava pari';
    else if (before.kind === 'mating') value = mine ? `hai matto in ${before.moves}` : `avevi matto in ${before.moves}`;
    else if (before.kind === 'mated') value = mine ? `l’avversario ha matto in ${before.moves}` : `aveva matto in ${before.moves}`;
    else value = mine ? `resti a ${number}` : `restavi a ${number}`;
  }
  let fact = '';
  const consequence = reply.length > 0 ? consequenceOf(fenBefore, judgment.san, reply, judgment.line, judgment.color, afterCapture) : {};
  if (consequence.loses) {
    const played = swingAlong(fenBefore, [judgment.san, ...reply], judgment.color);
    const better = swingAlong(fenBefore, judgment.line, judgment.color);
    const heavy = played?.lost.filter((role) => role !== 'pawn') ?? [];
    const one = heavy.length === 1 ? heavy[0]! : played?.lost.length === 1 ? played.lost[0]! : null;
    // Saved: along the better line a piece of that kind is not among what goes.
    if (one && better && !better.lost.includes(one)) fact = (mine ? SAVED : SAVES)[one] ?? '';
  } else if (consequence.gains) {
    fact = `${mine ? 'Vince' : 'Vinceva'} ${consequence.gains}`;
  }
  if (!fact) return value ? `${value[0]!.toUpperCase()}${value.slice(1)}.` : '';
  return value ? `${fact} e ${value}.` : `${fact}.`;
}

/**
 * Where the rewind of a game stops, and «Vai alla mossa decisiva» leads: if
 * the sentence of the summary names errors, the heaviest of those (so the two
 * never speak of different moves); otherwise my heaviest error; without errors
 * of mine, the heaviest of the opponent; null when neither made one.
 */
export function rewindTo(game: StoredGame): { ply: number; mine: boolean } | null {
  const all = judgments(game);
  const named = namedIn(game);
  const said = all.filter((judgment) => named.includes(judgment.ply)).sort(heavier)[0];
  if (said) return { ply: said.ply, mine: said.color === game.me };
  const worst = [...moments(game)].sort(heavier)[0];
  if (worst) return { ply: worst.ply, mine: true };
  const theirs = all.filter((judgment) => judgment.color !== game.me);
  const errors = theirs.filter((judgment) => judgment.severity !== 'inacc');
  const other = [...(errors.length > 0 ? errors : theirs)].sort(heavier)[0];
  return other ? { ply: other.ply, mine: false } : null;
}

/**
 * The moment «Prossimo momento» leads to: the first of my moments, in the
 * order of the game, that has not been seen in this visit and is not the one
 * on the board. Null when all have been seen.
 */
export function nextMoment(plies: readonly number[], at: number, seen: (ply: number) => boolean): number | null {
  return plies.find((ply) => ply !== at && !seen(ply)) ?? null;
}

/** The longest a rewind takes, at the normal pace. */
export const REWIND_MS = 2400;
/** A hop back is never slower than this: a short way back does not take the whole time. */
export const HOP_MS = 240;

/** How long the rewind of `count` moves takes. */
export const rewindLength = (count: number, total = REWIND_MS): number => Math.min(total, Math.max(0, count) * HOP_MS);

/**
 * When each move is taken back, in milliseconds from the start: `count`
 * moves in `total` at most, quickly at first and slower towards the end,
 * where the eye has to find the position again. The last one ends with the whole.
 */
export function rewindTimes(count: number, total = REWIND_MS): number[] {
  if (count <= 0) return [];
  const whole = rewindLength(count, total);
  return Array.from({ length: count }, (_, i) => Math.round(whole * (i / count) ** 1.7));
}
