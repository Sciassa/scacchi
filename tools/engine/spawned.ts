/**
 * The same Stockfish the browser runs, as a process of Node: for the checks
 * that need the real engine (agreement with Lichess, famous games, timings).
 * Never part of the app.
 */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

import type { Edition } from '../../src/engine/record';
import type { Evaluator } from '../../src/engine/run';
import { collector, searchCommands, type Found } from '../../src/engine/uci';

const FILES: Readonly<Record<Edition, string>> = {
  lite: fileURLToPath(new URL('../../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url)),
  full: fileURLToPath(new URL('../../node_modules/stockfish/bin/stockfish-19-single.js', import.meta.url)),
};

/** The editions the slow checks run: both, or the one `EDITION` names. */
export const EDITIONS: readonly Edition[] = process.env.EDITION === 'lite' || process.env.EDITION === 'full' ? [process.env.EDITION] : ['lite', 'full'];

export async function spawnedEngine(edition: Edition = 'lite'): Promise<Evaluator> {
  const child = spawn(process.execPath, [FILES[edition]], { stdio: ['pipe', 'pipe', 'ignore'] });
  const send = (text: string): void => void child.stdin.write(`${text}\n`);
  let search: { take(text: string): Found | null | undefined; done(found: Found | null): void } | null = null;
  let ready: (() => void) | null = null;
  createInterface({ input: child.stdout }).on('line', (text) => {
    if (text === 'uciok') {
      send('setoption name Hash value 32');
      send('isready');
    } else if (text === 'readyok') ready?.();
    else if (search) {
      const found = search.take(text);
      if (found === undefined) return;
      const done = search.done;
      search = null;
      done(found);
    }
  });
  child.on('exit', () => search?.done(null));
  await new Promise<void>((resolve) => {
    ready = resolve;
    send('uci');
  });
  return {
    evaluate: (fen, turn, nodes, lines) =>
      new Promise((resolve) => {
        search = { take: collector(turn, nodes).take, done: resolve };
        for (const command of searchCommands(fen, nodes, lines)) send(command);
      }),
    fresh: () => send('ucinewgame'),
    set: (name, value) => send(`setoption name ${name} value ${value}`),
    close: () => void child.kill(),
  };
}
