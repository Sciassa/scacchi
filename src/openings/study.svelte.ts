/**
 * A line being studied: first I go through it, at my pace, then I play my
 * side of it and the other side answers by itself. It lives here and not in
 * the screen: the screen can be taken away (a game begins) and must find it
 * where it was.
 *
 * A named line is often short ("1. e4 c5"): it is made longer with the
 * moves the masters play most from its end, as the explorer of Lichess
 * counts them. Nothing here says a move is good or bad: a move that is not
 * the one of the line is only "another move".
 */
import { LichessError } from '../lichess/http.svelte';
import { whyNot } from '../lichess/why';
import type { Outcome, Progress } from '../train/schedule';
import { inDays, todayIs } from '../train/schedule';
import { ask } from './ask.svelte';
import { total } from './explorer';
import { library } from './library.svelte';
import { isMine, lineOf, type Color, type Line } from './lines';
import { lineId, setStatus, type DueLine } from './shelf';
import { change, familyOfLine, linesDue, recordLine, shelves } from './shelf.svelte';

/** A line is made longer up to here, and never beyond `LONGEST`. */
export const LONG_ENOUGH = 10;
export const LONGEST = 16;
/** A move is added only if the masters played it at least this many times. */
export const PLAYED_ENOUGH = 50;
/** At most this many lines in one review. */
export const REVIEW_MAX = 10;

export type Phase = 'asking' | 'watch' | 'play' | 'done';

interface Run {
  /** Whose side I play, and the named line: what the calendar remembers. */
  readonly color: Color;
  readonly base: readonly string[];
  /** The line has no place in the calendar: a mistake to punish, played once to see it. */
  readonly loose: boolean;
  /** The opening it is studied for, when it is not the one its moves would say. */
  readonly family: string | null;
  /** The line as it is studied: the named one, and the moves added to it. */
  line: Line;
  /** Why the line could not be made longer, in words. Empty when it was, or when it did not need to be. */
  short: string;
  phase: Phase;
  /** How many moves of the line have been played, in the play. */
  ply: number;
  /** While the line is looked at (`watch`): how many of its moves are on the board. */
  look: number;
  /** In the play, and after it: the moves on the board while I look back; null: where the line stands. */
  back: number | null;
  /** Times I played another move. */
  slips: number;
  /** A move was shown to me. */
  helped: boolean;
  /** The last move I tried was another one: said until I try again. */
  other: boolean;
  outcome: Outcome | null;
  /** Its place in the calendar after this time. */
  next: Progress | null;
}

let run = $state<Run | null>(null);
let cut: AbortController | null = null;

export const study = {
  get run(): Run | null {
    return run;
  },
};

const keyOf = (color: Color, base: readonly string[]): string => `${color} ${lineId(base)}`;

/** The moves the masters play most from the end of a line, one position at a time. */
async function lengthen(color: Color, base: readonly string[], signal: AbortSignal): Promise<{ ucis: string[]; short: string }> {
  const ucis = [...base];
  const target = Math.min(LONGEST, Math.max(base.length + 2, LONG_ENOUGH));
  try {
    while (ucis.length < target) {
      const answer = await ask('masters', color, ucis, { signal });
      const most = answer?.moves[0];
      if (!most || total(most) < PLAYED_ENOUGH || !lineOf([...ucis, most.uci])) break;
      ucis.push(most.uci);
    }
    return { ucis, short: '' };
  } catch (error) {
    if (signal.aborted) return { ucis, short: '' };
    const closed = error instanceof LichessError && error.kind === 'forbidden';
    return { ucis, short: closed ? '' : `${whyNot(error, 'chiedere come prosegue la linea')} La studi fino a qui.` };
  }
}

export interface StudyOptions {
  /** The line is studied as it is: nobody is asked how it goes on. The lines of a course are. */
  readonly exact?: boolean;
  /** How many of its moves are on the board when it is first shown. */
  readonly from?: number;
  /** No place in the calendar. */
  readonly loose?: boolean;
  readonly family?: string;
}

/**
 * Starts the study of a line, or finds again the one that was going on.
 * `seen`: a line that comes back is played at once, without being shown first.
 */
export function beginStudy(color: Color, base: readonly string[], seen = false, options: StudyOptions = {}): void {
  if (run && keyOf(run.color, run.base) === keyOf(color, base) && run.phase !== 'done') return;
  const line = lineOf(base);
  if (!line) return;
  cut?.abort();
  const mine = (cut = new AbortController());
  run = { color, base: [...base], loose: options.loose === true, family: options.family ?? null, line, short: '', phase: 'asking', ply: 0, look: 0, back: null, slips: 0, helped: false, other: false, outcome: null, next: null };
  if (options.exact) {
    run.phase = seen ? 'play' : 'watch';
    run.look = Math.max(0, Math.min(line.ucis.length, options.from ?? 1));
    return;
  }
  void lengthen(color, base, mine.signal).then(({ ucis, short }) => {
    if (mine.signal.aborted || !run) return;
    run.line = lineOf(ucis) ?? line;
    run.short = short;
    run.phase = seen ? 'play' : 'watch';
    // The line stands still on its first move: from there I go on myself.
    run.look = Math.min(1, run.line.ucis.length);
  });
}

/** Is there a move of mine in the line? A line of one move, studied with Black, has none. */
export const playable = (): boolean => run !== null && run.line.ucis.some((_, ply) => isMine(ply, run!.color));

function fromTheStart(now: Run): void {
  now.phase = 'play';
  now.ply = 0;
  now.back = null;
  now.slips = 0;
  now.helped = false;
  now.other = false;
  now.outcome = null;
  now.next = null;
}

/** «Tocca a me»: the line has been looked at, now it is played, from its first move. */
export function watched(): void {
  if (!run || run.phase !== 'watch') return;
  fromTheStart(run);
}

/**
 * «Riguarda la linea»: back to looking at it. Then it is played again from
 * its first move, and what was tried before does not count: looking is not
 * an error.
 */
export function rewatch(): void {
  if (!run || run.phase === 'asking') return;
  run.phase = 'watch';
  run.look = Math.min(1, run.line.ucis.length);
  run.back = null;
  run.other = false;
}

/**
 * The step of a course says whether the line is looked at or played: coming
 * to «Gioca le prime mosse» from «L'idea» the same line goes from one to the other.
 */
export function align(seen: boolean): void {
  if (!run || run.phase === 'asking' || run.phase === 'done') return;
  if (seen && run.phase === 'watch') fromTheStart(run);
  else if (!seen && run.phase === 'play') rewatch();
}

/** How many moves of the line are on the board now. */
export function onBoard(): number {
  if (!run) return 0;
  if (run.phase === 'asking') return run.base.length;
  if (run.phase === 'watch') return run.look;
  return run.back ?? run.ply;
}

/** How far the board may go: the whole line while it is looked at, in the play only what has been played. */
export function reach(): number {
  if (!run) return 0;
  return run.phase === 'play' ? run.ply : run.phase === 'asking' ? run.base.length : run.line.ucis.length;
}

/** Puts that many moves of the line on the board: never one that has not been played yet. */
export function lookAt(count: number): void {
  if (!run || run.phase === 'asking') return;
  const at = Math.max(0, Math.min(reach(), Math.round(count)));
  if (run.phase === 'watch') run.look = at;
  else run.back = at >= run.ply ? null : at;
}

/** Whose move it is on the board of the study: mine, the other side's, or nobody's (also while I look back). */
export function turn(): 'mine' | 'theirs' | null {
  if (!run || run.phase !== 'play' || run.back !== null || run.ply >= run.line.ucis.length) return null;
  return isMine(run.ply, run.color) ? 'mine' : 'theirs';
}

function finishIfOver(): void {
  if (!run || run.ply < run.line.ucis.length) return;
  run.outcome = run.slips > 0 ? 'wrong' : run.helped ? 'helped' : 'right';
  run.next = run.loose ? null : recordLine(run.color, run.base, run.outcome);
  run.phase = 'done';
  // An opening I have studied a line of is one I am working on, unless I said otherwise.
  const book = library.catalogue;
  const family = run.family ?? (book ? familyOfLine(book, run.base) : null);
  if (family && shelves.now.status[family] === undefined) change((shelf) => setStatus(shelf, family, 'doing'));
}

/** I played a move: is it the one of the line? */
export function tryMove(uci: string): boolean {
  if (turn() !== 'mine' || !run) return false;
  if (run.line.ucis[run.ply] !== uci) {
    run.slips++;
    run.other = true;
    return false;
  }
  run.other = false;
  run.ply++;
  finishIfOver();
  return true;
}

/** The other side's move goes on the board. */
export function reply(): void {
  if (turn() !== 'theirs' || !run) return;
  run.ply++;
  finishIfOver();
}

/** "Mostrami la mossa": my move is played for me, and the line counts as helped. */
export function showMove(): void {
  if (turn() !== 'mine' || !run) return;
  run.helped = true;
  run.other = false;
  run.ply++;
  finishIfOver();
}

/** The same line again, without watching it first. */
export function again(): void {
  if (run) fromTheStart(run);
}

export function leaveStudy(): void {
  cut?.abort();
  cut = null;
  run = null;
}

/** How a line ended, and when it comes back: the calendar is the one of Allenati. */
export function endSentence(outcome: Outcome, slips: number, next: Progress, today = todayIs()): string {
  const back = next.learned ? 'Non torna più da sola: la sai.' : `La rivedi ${inDays(next.due, today)}.`;
  if (outcome === 'right') return `Senza errori. ${back}`;
  if (outcome === 'helped') return `Finita, con un aiuto. ${back}`;
  return `Finita, con ${slips === 1 ? 'un inciampo' : `${slips} inciampi`}. ${back}`;
}

/* ---------- the lines of today, one after the other ---------- */

let queue = $state.raw<DueLine[]>([]);
let at = $state(0);
/** Has today been looked at? Before that nobody can say that no line comes back. */
let begun = $state(false);

export const review = {
  get lines(): readonly DueLine[] {
    return queue;
  },
  get at(): number {
    return at;
  },
  get current(): DueLine | null {
    return queue[at] ?? null;
  },
  get over(): boolean {
    return queue.length > 0 && at >= queue.length;
  },
  get begun(): boolean {
    return begun;
  },
};

/** Starts the review of the lines due today, or finds again the one that was going on. */
export function beginReview(): void {
  if (queue.length > 0 && at < queue.length) return;
  queue = linesDue().slice(0, REVIEW_MAX);
  at = 0;
  begun = true;
}

/** On to the next line of the review. */
export function nextLine(): void {
  if (at < queue.length) at++;
  leaveStudy();
}

export function leaveReview(): void {
  queue = [];
  at = 0;
  begun = false;
  leaveStudy();
}
