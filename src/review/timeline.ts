/**
 * The whole game on one line: where the advantage stood after every move,
 * the moves that were judged, and how long each move took. Geometry only:
 * every height comes straight from a number of the analysis (its
 * evaluations through the curve of Lichess's own chart, the clocks).
 *
 * The line is read from the side of who reviews the game: up is my
 * advantage, down the opponent's, also when I played Black.
 */
import type { Color, StoredGame } from './game';
import { chartHeight, colorAt, evalAfter, timeSpent, verdictAt, type Eval, type Severity } from './reading';

export interface Mark {
  readonly ply: number;
  /** Both from 0 to 1, in the box of the chart. */
  readonly x: number;
  readonly y: number;
  readonly kind: Severity | 'mate' | 'brilliant' | 'great';
  readonly mine: boolean;
}

export interface Bar {
  readonly ply: number;
  readonly x: number;
  /** From 0 to 1: the longest think of the game is 1. */
  readonly height: number;
  /** Centiseconds. */
  readonly spent: number;
  readonly mine: boolean;
}

export interface Timeline {
  readonly plies: number;
  /** SVG paths in a box 1000 wide and 100 high; null without analysis. */
  readonly line: string | null;
  readonly area: string | null;
  readonly marks: readonly Mark[];
  readonly bars: readonly Bar[];
  /** Where Lichess makes the middlegame and the endgame begin. */
  readonly phases: readonly { readonly x: number; readonly label: string }[];
  /** Move numbers, sparse enough to be read. */
  readonly ticks: readonly { readonly x: number; readonly label: string }[];
}

/** The middle of the slot of a move, from 0 to 1. */
export const xOf = (ply: number, plies: number): number => (plies <= 0 ? 0 : (ply + 0.5) / plies);
/** The move whose slot holds a point of the line. */
export const plyAt = (x: number, plies: number): number => Math.max(0, Math.min(plies - 1, Math.floor(x * plies)));

/** The top of the chart is `me` winning. The line never touches the edges. */
export const yOf = (value: Eval, me: Color): number => 0.5 - (me === 'white' ? 1 : -1) * chartHeight(value) * 0.44;

/** The verdicts that leave a sign on the line. Ottima, Buona, Da manuale, the only move and La migliore are words beside the board, and nothing here. */
const MARKED: readonly string[] = ['mate', 'brilliant', 'great', 'blunder', 'mistake', 'inacc'];

/**
 * The evaluation after the move at `ply`. For the last move of a game ended
 * by mate Lichess gives none: there the rules say who has won.
 */
export function valueAt(game: StoredGame, ply: number): Eval | null {
  const given = evalAfter(game, ply);
  if (given) return given;
  if (game.analysis && ply === game.sans.length - 1 && game.status === 'mate' && game.winner) return { mate: game.winner === 'white' ? 0.0001 : -0.0001 };
  return null;
}

const STEPS = [1, 2, 5, 10, 20, 50];
const round = (n: number): string => (Math.round(n * 100) / 100).toString();

/** `forced`: for each move, whether it was the only legal one (`forcedMoves`): such a move carries no sign. */
export function timelineOf(game: StoredGame, maxTicks = 16, forced: readonly boolean[] = []): Timeline {
  const plies = game.sans.length;
  const points: { x: number; y: number }[] = [];
  if (game.analysis) {
    for (let ply = 0; ply < plies; ply++) {
      const value = valueAt(game, ply);
      if (value) points.push({ x: xOf(ply, plies), y: yOf(value, game.me) });
    }
  }
  const drawn = points.length > 1;
  const line = drawn ? points.map((p, i) => `${i === 0 ? 'M' : 'L'}${round(p.x * 1000)} ${round(p.y * 100)}`).join('') : null;
  const area = drawn ? `${line}L${round(points[points.length - 1]!.x * 1000)} 100L${round(points[0]!.x * 1000)} 100Z` : null;

  const marks: Mark[] = [];
  for (let ply = 0; ply < plies; ply++) {
    const kind = verdictAt(game, ply, forced[ply]);
    if (!kind || !MARKED.includes(kind)) continue;
    const value = valueAt(game, ply);
    marks.push({ ply, x: xOf(ply, plies), y: value ? yOf(value, game.me) : 0.5, kind: kind as Mark['kind'], mine: colorAt(ply) === game.me });
  }

  const spent = Array.from({ length: plies }, (_, ply) => timeSpent(game, ply));
  const longest = Math.max(0, ...spent.map((value) => value ?? 0));
  const bars: Bar[] = [];
  spent.forEach((value, ply) => {
    if (value === null || longest === 0) return;
    bars.push({ ply, x: xOf(ply, plies), height: value / longest, spent: value, mine: colorAt(ply) === game.me });
  });

  const phases: { x: number; label: string }[] = [];
  const { middle, end } = game.division ?? {};
  if (middle !== undefined && middle > 0 && middle < plies) phases.push({ x: middle / plies, label: 'Mediogioco' });
  if (end !== undefined && end > 0 && end < plies) phases.push({ x: end / plies, label: 'Finale' });

  const moves = Math.ceil(plies / 2);
  const step = STEPS.find((candidate) => moves / candidate <= maxTicks) ?? 100;
  const ticks: { x: number; label: string }[] = [];
  for (let move = step === 1 ? 1 : step; move <= moves; move += step) ticks.push({ x: xOf((move - 1) * 2, plies), label: String(move) });

  return { plies, line, area, marks, bars, phases, ticks };
}

/** "12 s", "1 min 5 s", "0,4 s": a time of thought, from centiseconds. */
export function thinkText(centis: number): string {
  if (centis < 100) return `${(centis / 100).toFixed(1).replace('.', ',')} s`;
  const seconds = Math.round(centis / 100);
  if (seconds < 60) return `${seconds} s`;
  const rest = seconds % 60;
  return rest === 0 ? `${Math.floor(seconds / 60)} min` : `${Math.floor(seconds / 60)} min ${rest} s`;
}

/** "8:41", "0:07", "1:02:10": what a clock showed, from centiseconds. */
export function clockText(centis: number): string {
  const total = Math.max(0, Math.floor(centis / 100));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** Room the words of the line take, in rem: the names of the two sides, the name of a phase, a line of text. */
const SIDE_WORDS = 11.5;
const PHASE_WORDS = 5.6;
const TEXT = 0.95;

/**
 * Where the name of each phase is written, in rem from the top of the
 * picture: on the first line if it is free, else on the last, else on the
 * first free one in between; `end` when it stands before its line. Free of the names of the two sides, of the other
 * phase and of the symbols, which are drawn over the words.
 */
export function placePhases(
  line: Pick<Timeline, 'phases' | 'marks'>,
  room: { readonly wide: number; readonly high: number; readonly captions: boolean },
): { readonly x: number; readonly label: string; readonly end: boolean; readonly top: number }[] {
  type Box = readonly [left: number, right: number, top: number, bottom: number];
  const last = Math.max(0, room.high - TEXT - 0.2);
  const taken: Box[] = line.marks.map((mark) => {
    const half = mark.mine ? 0.95 : 0.4;
    const [x, y] = [mark.x * room.wide, mark.y * room.high];
    return [x - half, x + half, y - half, y + half];
  });
  if (room.captions) taken.push([0, SIDE_WORDS, 0, TEXT], [0, SIDE_WORDS, last, room.high]);
  const rows = [0, last];
  for (let top = TEXT + 0.2; top < last - TEXT; top += TEXT + 0.2) rows.push(top);
  return line.phases.map((phase) => {
    const at = phase.x * room.wide;
    // After its line, or before it near the right edge; the other side when the first has no free place.
    const sides = (phase.x <= 0.85 ? [false, true] : [true, false]).filter((end) => (end ? at >= PHASE_WORDS : at + PHASE_WORDS <= room.wide));
    const places = (sides.length > 0 ? sides : [phase.x > 0.5]).flatMap((end) => rows.map((top) => ({ end, top })));
    const boxAt = ({ end, top }: { end: boolean; top: number }): Box => [end ? at - PHASE_WORDS : at, end ? at : at + PHASE_WORDS, top, top + TEXT];
    const meets = (place: { end: boolean; top: number }): number => {
      const box = boxAt(place);
      return taken.filter((other) => box[0] < other[1] && box[1] > other[0] && box[2] < other[3] && box[3] > other[2]).length;
    };
    const best = places.reduce((found, place) => (meets(place) < meets(found) ? place : found));
    taken.push(boxAt(best));
    return { x: phase.x, label: phase.label, ...best };
  });
}
