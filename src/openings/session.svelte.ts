/**
 * A run through the repertoire. It lives here and not in the screen: the
 * screen can be taken away (a game begins) and must find the run where it was.
 */
import type { Outcome } from '../train/schedule';
import { todayIs } from '../train/schedule';
import { books, linesOf, recordLine } from './book.svelte';
import { planDrill } from './drill';
import type { Color, Line } from './repertoire';

export interface LineDone {
  readonly line: Line;
  readonly outcome: Outcome;
}

let color = $state<Color | null>(null);
let lines = $state.raw<Line[]>([]);
let done = $state.raw<LineDone[]>([]);

export const drill = {
  get color(): Color | null {
    return color;
  },
  get lines(): readonly Line[] {
    return lines;
  },
  get done(): readonly LineDone[] {
    return done;
  },
  get current(): Line | null {
    return lines[done.length] ?? null;
  },
  get finished(): boolean {
    return color !== null && lines.length > 0 && done.length >= lines.length;
  },
};

/** Starts a run: the lines I got wrong and are due, then the ones never met. `all`: every line, by my choice. */
export function beginDrill(side: Color, all = false): void {
  color = side;
  lines = [...planDrill(linesOf(side), books[side].progress, side, todayIs(), all).lines];
  done = [];
}

/** The line on the board is over: its place in the calendar, and on to the next. */
export function closeLine(outcome: Outcome): void {
  const line = lines[done.length];
  if (!line || !color) return;
  recordLine(color, line.id, outcome);
  done = [...done, { line, outcome }];
}

export function leaveDrill(): void {
  color = null;
  lines = [];
  done = [];
}
