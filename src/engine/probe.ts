/**
 * One position, asked from a screen: a move tried in «Trova la mossa», the
 * reply to an error, a position moved by hand in «Prova qui». An engine of
 * its own answers them one at a time, opened at the first question and
 * closed a little after the last: nothing here goes on by itself.
 *
 * Fair play is the same as for the games: `assistance` is asked before the
 * question is taken and again before it goes to the engine, and the engine
 * is one of the pool's, so it ends with all the others the moment a game
 * starts.
 */
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';

import { allowed } from '../play/assistance.svelte';

import { editionNow } from './full.svelte';
import { asGood } from './labels';
import { openEngine } from './pool';
import { FIRST_NODES, sanLine, SECOND_NODES } from './record';
import type { Evaluator } from './run';
import type { Found } from './uci';

/** How long the engine stays after its last answer, in case another question follows. */
const LINGER = 8_000;
/** Answers kept for the questions that come back: a move tried twice, a step undone. */
const KEPT = 300;

let engine: Evaluator | null = null;
let closing: ReturnType<typeof setTimeout> | undefined;
let queue: Promise<unknown> = Promise.resolve();
const known = new Map<string, Found>();

function rest(): void {
  clearTimeout(closing);
  closing = setTimeout(() => {
    engine?.close();
    engine = null;
  }, LINGER);
}

/** True when the game is over in this position, or it is no position at all: nothing to ask. */
function over(fen: string): boolean {
  const setup = parseFen(fen);
  if (setup.isErr) return true;
  const pos = Chess.fromSetup(setup.value);
  return pos.isErr || pos.value.isEnd();
}

/**
 * What the engine finds in a position, by nodes like everything else. Null
 * when no engine may exist, when it did not start, or when the game is over
 * there.
 */
export function probe(fen: string, nodes: number = FIRST_NODES, lines = 1): Promise<Found | null> {
  if (!allowed('engine') || over(fen)) return Promise.resolve(null);
  const key = `${nodes}:${lines}:${fen}`;
  const had = known.get(key);
  if (had) return Promise.resolve(had);
  const asked = queue.then(async (): Promise<Found | null> => {
    if (!allowed('engine')) return null;
    const again = known.get(key);
    if (again) return again;
    clearTimeout(closing);
    // The engine in use; if the complete ones are all at work on a game, or it does not start, the light one answers.
    const wanted = editionNow();
    engine ??= (await openEngine(wanted, 'probe')) ?? (wanted === 'full' ? await openEngine('lite', 'probe') : null);
    if (!engine) return null;
    const found = await engine.evaluate(fen, fen.split(' ')[1] === 'b' ? 'black' : 'white', nodes, lines);
    if (!found) {
      // Closed under it (a game has started), or broken: the next question opens another, if one may exist.
      engine.close();
      engine = null;
      return null;
    }
    if (known.size >= KEPT) known.delete(known.keys().next().value!);
    known.set(key, found);
    rest();
    return found;
  });
  queue = asked.catch(() => null);
  return asked.catch(() => null);
}

export interface Opinion {
  /** Within 2 points of the engine's own choice: as good. */
  readonly fine: boolean;
  /** The position after the move, and how the engine answers it, in SAN. */
  readonly fen: string;
  readonly reply: readonly string[];
}

/**
 * What the engine thinks of a move that is not the one given as best: the
 * position before it and the one after it, looked at with the nodes of the
 * second pass. Null when no engine may exist or it gave no answer.
 */
export async function opinionOf(fenBefore: string, uci: string): Promise<Opinion | null> {
  const setup = parseFen(fenBefore);
  if (setup.isErr) return null;
  const made = Chess.fromSetup(setup.value);
  const move = parseUci(uci);
  if (made.isErr || !move) return null;
  const pos = made.value;
  const mover = pos.turn;
  if (!pos.isLegal(move)) return null;
  pos.play(move);
  const fen = makeFen(pos.toSetup());
  const before = await probe(fenBefore, SECOND_NODES);
  if (!before) return null;
  // A draw by the rules needs no engine: it is worth nothing to either side.
  if (pos.isEnd()) return { fine: asGood(before.eval, pos.isCheckmate() ? { mate: mover === 'white' ? 1 : -1 } : { cp: 0 }, mover), fen, reply: [] };
  const after = await probe(fen, SECOND_NODES);
  if (!after) return null;
  return { fine: asGood(before.eval, after.eval, mover), fen, reply: sanLine(fen, after.line, 6) };
}
