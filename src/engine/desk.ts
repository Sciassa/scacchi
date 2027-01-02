/**
 * What the analysis keeps beside what the screens read: the jobs with their
 * records, the positions of the opening already searched, and what changed
 * since the screens were last told. Plain maps on purpose: the records are
 * large and change at every position, and nothing here is drawn.
 */
import type { Color } from '../review/game';

import type { EngineRecord, Spot } from './record';
import type { Found } from './uci';

export type Stage =
  /** In line: another game first, or the engine may not run right now. */
  | 'waiting'
  /** The first pass: the line of the advantage is being drawn. */
  | 'first'
  /** The second pass: everything is on the screen, some of it is being looked at again. */
  | 'second'
  | 'done'
  /** The engine did not start, or stopped answering. */
  | 'failed';

export interface Job {
  readonly id: string;
  readonly sans: readonly string[];
  readonly spots: readonly Spot[];
  record: EngineRecord;
  /** False for a game Lichess has analysed: only the labels are looked for. */
  readonly judge: boolean;
  /** The side of who reviews: where Grande mossa is looked for. */
  readonly side: Color;
  /** Positions to look at before the others: the answers to my moments, from the decisive one (`run.ts`, `first`). */
  readonly first: readonly number[];
  background: boolean;
  /** Something more urgent is waiting: stop at the next position. */
  yield: boolean;
  stage: Stage;
}

export const jobs = new Map<string, Job>();
export const book = new Map<string, Found>();
export const dirty = new Set<Job>();

export function clearDesk(): void {
  jobs.clear();
  book.clear();
  dirty.clear();
}
