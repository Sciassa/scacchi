/**
 * The two passes over a game. Whoever calls gives the engines (workers in the
 * browser, the same engine in Node for the tests) and is told of every
 * position as it arrives.
 *
 * The first pass goes through the game from the first move, in short runs of
 * consecutive positions: each engine takes the next run, so the part already
 * analysed grows from left to right and each engine still works on a
 * stretch of one game, where what it has just searched helps the next search.
 * The second pass looks deeper where a judgment could change. A last pass
 * asks for three lines where a positive label could be earned (`labels.ts`).
 *
 * Everything is asked by nodes, never by time, and every run of positions
 * starts from an engine with an empty memory: the same game gives the same
 * analysis on any machine, however many engines share it. It can be stopped
 * at any position and taken up again from the record.
 */
import type { Color } from '../review/game';

import { againOf, asked, firstOver, FIRST_NODES, SECOND_NODES, wideOf, type EngineRecord, type Spot } from './record';
import type { Found } from './uci';

export interface Evaluator {
  /** Null when the engine was closed, or could not answer. */
  evaluate(fen: string, turn: Color, nodes: number, lines: number): Promise<Found | null>;
  /** A new game: what the engine remembers of the last one is of no use. */
  fresh(): void;
  /** A setting of the engine by its UCI name: only what makes it a weaker opponent in a game to try (`openings/trial`). */
  set?(name: string, value: number): void;
  close(): void;
}

export interface Hooks {
  /** How many engines at most. */
  readonly engines: number;
  /** A new engine, or null when none may exist now. */
  open(): Promise<Evaluator | null>;
  /** Asked before every position: fair play, and whoever wants to stop. */
  may(): boolean;
  /** Told after every position. */
  progress(record: EngineRecord): void;
  /** Asked to keep the record: after every position, so that a reload loses nothing but what was in flight. */
  save(record: EngineRecord): Promise<void>;
  /** Positions the engine has already been asked in other games, with the same nodes and lines: the opening. */
  known?(fen: string, nodes: number, lines: number): Promise<Found | undefined>;
  learn?(fen: string, nodes: number, lines: number, found: Found): void;
}

export interface Options {
  /** False for a game Lichess has analysed: no second pass, only what the labels need. */
  readonly judge?: boolean;
  /** Whose moves are looked at for Grande mossa; null for both sides. */
  readonly side?: Color | null;
  /**
   * Positions wanted before the others, the most wanted first: the answers to
   * the moments of a game that is open. Only the order of the runs changes,
   * never what a run is made of: what is found is the same.
   */
  readonly first?: readonly number[];
}

type Pass = 'first' | 'second' | 'third';
/** How many lines are asked for where a positive label could be earned. */
export const LABEL_LINES = 3;

/** Positions each engine takes at a time in the first pass. */
export const RUN = 6;
/** The first moves come back game after game: these are remembered. */
export const OPENING_PLIES = 16;

/** The part of a position that makes it the same position: no move counters. */
export const positionKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

/**
 * Goes on with `record` as far as it is allowed, and returns it: `done` when
 * both passes are over. Never throws for an engine that stops answering.
 */
export async function analyseGame(spots: readonly Spot[], record: EngineRecord, hooks: Hooks, options: Options = {}): Promise<EngineRecord> {
  const { judge = true, side = null, first = [] } = options;
  let current = record;
  const set = (pass: Pass, at: number, found: Found): void => {
    const list = [...(current[pass] ?? spots.map(() => null))];
    list[at] = found;
    current = { ...current, [pass]: list };
    hooks.progress(current);
  };

  /** Shares `runs` among the engines: each takes the next one not yet taken. */
  const share = async (runs: readonly (readonly number[])[], work: (engine: Evaluator, at: number) => Promise<boolean>): Promise<void> => {
    let next = 0;
    let stopped = false;
    const worker = async (): Promise<void> => {
      if (!hooks.may()) return;
      const engine = await hooks.open();
      if (!engine) return;
      try {
        while (!stopped && next < runs.length) {
          const run = runs[next++]!;
          // Each run starts from an engine that remembers nothing: what it finds depends on the
          // run alone, not on which engine took it or on what that engine had searched before.
          engine.fresh();
          for (const at of run) {
            if (stopped || !hooks.may() || !(await work(engine, at))) {
              stopped = true;
              return;
            }
            await hooks.save(current);
          }
        }
      } finally {
        engine.close();
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(hooks.engines, runs.length)) }, worker));
  };

  /** One position: from the memory of the opening if it is there, from the engine otherwise. */
  const search = async (engine: Evaluator, pass: Pass, at: number, nodes: number, lines: number): Promise<boolean> => {
    const spot = spots[at]!;
    const opening = at <= OPENING_PLIES;
    const found = (opening ? await hooks.known?.(spot.fen, nodes, lines) : undefined) ?? (await engine.evaluate(spot.fen, spot.turn, nodes, lines));
    if (!found) return false;
    if (opening) hooks.learn?.(spot.fen, nodes, lines, found);
    set(pass, at, found);
    return true;
  };

  if (!firstOver(current, spots)) {
    const todo = asked(spots).filter((at) => !current.first[at]);
    const runs: number[][] = [];
    for (const at of todo) {
      const last = runs.at(-1);
      if (last && last.length < RUN && last.at(-1) === at - 1) last.push(at);
      else runs.push([at]);
    }
    if (first.length > 0) {
      // The runs are the ones they would be anyway, each from an engine that remembers nothing: taken in another order they find the same.
      const rank = (run: readonly number[]): number => {
        const found = first.findIndex((at) => run.includes(at));
        return found < 0 ? first.length : found;
      };
      runs.sort((a, b) => rank(a) - rank(b) || a[0]! - b[0]!);
    }
    await share(runs, (engine, at) => search(engine, 'first', at, FIRST_NODES, 1));
    if (!firstOver(current, spots)) return current;
  }

  if (!current.done) {
    if (!current.again) {
      // A game Lichess has judged needs no second look: its judgments are the ones shown.
      current = { ...current, again: judge ? againOf(current, spots) : [] };
      hooks.progress(current);
      await hooks.save(current);
    }
    const left = current.again!.filter((at) => !current.second[at]);
    if (left.length > 0) {
      // One position at a time: they are far apart, and the engines share them evenly.
      await share(left.map((at) => [at]), (engine, at) => search(engine, 'second', at, SECOND_NODES, 1));
      if (current.again!.some((at) => !current.second[at])) return current;
    }
    current = { ...current, done: true };
    hooks.progress(current);
    await hooks.save(current);
  }

  // The positive labels: three lines where one could be earned.
  if (!current.labelled) {
    if (!current.wide) {
      current = { ...current, wide: wideOf(current, spots, side) };
      hooks.progress(current);
      await hooks.save(current);
    }
    const left = current.wide!.filter((at) => !current.third?.[at]);
    if (left.length > 0) {
      await share(left.map((at) => [at]), (engine, at) => search(engine, 'third', at, SECOND_NODES, LABEL_LINES));
      if (current.wide!.some((at) => !current.third?.[at])) return current;
    }
    current = { ...current, labelled: true };
    hooks.progress(current);
    await hooks.save(current);
  }
  return current;
}
