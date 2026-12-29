/**
 * Every typical mistake of `ideas.json`, looked at by Stockfish before it is
 * shown to anyone: the move said to be wrong must really lose, and the
 * punishment must work.
 *
 *   node tools/traps.mjs            asks about the mistakes not yet asked about
 *   node tools/traps.mjs --all      asks about all of them again
 *
 * Writes `src/openings/data/traps.json`. A mistake that does not pass goes
 * under `rejected` with its reason, and stays there: `tools/ideas.mjs` then
 * leaves it out of what the app reads, and `ideas.test.ts` refuses a mistake
 * that has not passed here. By hand, when the texts change: half an hour.
 *
 * The measure is the one of the app (`src/engine/judge.ts`): points of
 * winning chances out of 100, from who is to move.
 *   - the wrong move loses at least 10 points against the best move there
 *     (what the app calls an Errore), with the best reply;
 *   - every move of the punishment is within 5 points of the engine's best;
 *   - the move to play instead, where there is one, is within 5 points of
 *     the best.
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';

const DATA = new URL('../src/openings/data/', import.meta.url);
const ENGINE = 'stockfish-19-lite-single';
const NODES = 1_500_000;
/** The wrong move loses at least this much; a move that is right loses at most that. */
export const LOSES = 10;
export const HOLDS = 5;

const ideas = JSON.parse(readFileSync(new URL('ideas.json', DATA), 'utf8'));
let kept = {};
let rejected = {};
try {
  const file = JSON.parse(readFileSync(new URL('traps.json', DATA), 'utf8'));
  if (file.engine === ENGINE && file.nodes === NODES && !process.argv.includes('--all')) {
    kept = file.traps;
    rejected = file.rejected ?? {};
  }
} catch {
  // The first time.
}

/* ---------- the engine, as a process ---------- */
const child = spawn(process.execPath, [fileURLToPath(new URL(`../node_modules/stockfish/bin/${ENGINE}.js`, import.meta.url))], { stdio: ['pipe', 'pipe', 'ignore'] });
const send = (text) => void child.stdin.write(`${text}\n`);
let onLine = () => {};
createInterface({ input: child.stdout }).on('line', (text) => onLine(text));
const until = (wanted, command) =>
  new Promise((resolve) => {
    onLine = (text) => {
      if (text.startsWith(wanted)) resolve(text);
    };
    send(command);
  });
await until('uciok', 'uci');
send('setoption name Hash value 64');
await until('readyok', 'isready');

/** Winning chances out of 100 for who is to move, with the formula of Lichess; a mate is the limit of ten pawns. */
const chances = (score) => {
  const cp = score.mate !== undefined ? (score.mate > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, score.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
};
/** What who is to move can hope for in a position: null when the game is over there. */
async function hope(pos) {
  if (pos.isEnd()) return pos.isCheckmate() ? 0 : 50;
  let last = null;
  const done = new Promise((resolve) => {
    onLine = (text) => {
      const found = /^info .*\bscore (cp|mate) (-?\d+)/.exec(text);
      if (found && !/\b(lowerbound|upperbound)\b/.test(text)) last = found[1] === 'cp' ? { cp: Number(found[2]) } : { mate: Number(found[2]) };
      if (text.startsWith('bestmove')) resolve();
    };
  });
  send('ucinewgame');
  send(`position fen ${makeFen(pos.toSetup())}`);
  send(`go nodes ${NODES}`);
  await done;
  return last ? chances(last) : 50;
}

function played(sans) {
  const pos = Chess.default();
  for (const san of sans) {
    const move = parseSan(pos, san);
    if (!move) throw new Error(`${san} is not legal after ${sans.join(' ')}`);
    pos.play(move);
  }
  return pos;
}
const split = (text) => (text.trim() === '' ? [] : text.trim().split(/\s+/));
const keyOf = (trap) => [trap.line, trap.wrong, trap.punish, trap.right ?? ''].join(' | ');
const round = (n) => Math.round(n * 10) / 10;
const it = (n) => round(Math.max(0, n)).toLocaleString('it-IT');

const traps = {};
const all = { ...ideas.families, ...ideas.courses };
let asked = 0;
for (const [name, idea] of Object.entries(all)) {
  const trap = idea.trap;
  if (!trap) continue;
  const key = keyOf(trap);
  if (kept[name]?.key === key) {
    traps[name] = kept[name];
    continue;
  }
  if (rejected[name]?.key === key) continue;
  asked++;
  const line = split(trap.line);
  const punish = split(trap.punish);
  // What the side that errs could hope for, and what is left of it after the mistake and the best reply.
  const before = await hope(played(line));
  const after = 100 - (await hope(played([...line, trap.wrong])));
  const loss = before - after;
  // Each move of the punishment against the best one there.
  let slack = 0;
  let weakest = '';
  for (let i = 0; i < punish.length; i += 2) {
    const here = [...line, trap.wrong, ...punish.slice(0, i)];
    const best = await hope(played(here));
    const got = 100 - (await hope(played([...here, punish[i]])));
    if (best - got > slack) {
      slack = best - got;
      weakest = punish[i];
    }
  }
  const right = trap.right === undefined ? null : before - (100 - (await hope(played([...line, trap.right]))));
  const reasons = [];
  if (loss < LOSES) reasons.push(`${trap.wrong} perde ${it(loss)} punti, non ${LOSES}`);
  if (slack > HOLDS) reasons.push(`nella punizione ${weakest} restituisce ${it(slack)} punti`);
  if (right !== null && right > HOLDS) reasons.push(`${trap.right}, detta giusta, perde ${it(right)} punti`);
  const ok = reasons.length === 0;
  const said = ok
    ? `la mossa sbagliata perde ${it(loss)} punti di probabilità di vittoria su 100 rispetto alla migliore; la punizione resta entro ${it(slack)} dalla sua scelta${right === null ? '' : `; la mossa giusta ne perde ${it(right)}`}.`
    : `non confermato (${reasons.join('; ')}).`;
  const found = { key, loss: round(loss), slack: round(slack), ...(right === null ? {} : { right: round(right) }), said };
  if (ok) traps[name] = found;
  else rejected[name] = { ...found, say: trap.say };
  console.log(`${ok ? 'ok  ' : 'NO  '} ${name}: ${trap.line} ${trap.wrong}? ${trap.punish} — loss ${round(loss)}, slack ${round(slack)}${right === null ? '' : `, right ${round(right)}`}`);
}
child.kill();

const sorted = (object) => Object.fromEntries(Object.keys(object).sort().map((name) => [name, object[name]]));
// A mistake confirmed now is no longer among the rejected ones, whatever it was before.
for (const name of Object.keys(traps)) delete rejected[name];
writeFileSync(new URL('traps.json', DATA), `${JSON.stringify({ engine: ENGINE, nodes: NODES, loses: LOSES, holds: HOLDS, traps: sorted(traps), rejected: sorted(rejected) }, null, 1)}\n`);
console.log(`${Object.keys(traps).length} mistakes confirmed, ${Object.keys(rejected).length} rejected; ${asked} asked now`);
