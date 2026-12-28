/**
 * Builds the catalogue of the openings: the 3,865 named openings of
 * `lichess-org/chess-openings` (CC0) and, for each, how many games of the
 * masters went that way, from the opening explorer of Lichess.
 *
 *   node tools/openings.mjs
 *
 * Run by hand, rarely. Everything is public and asked without an account,
 * one request at a time; the answers are kept in `.sample-cache/`, so a run
 * that was stopped goes on from where it was, and after a 429 it waits a
 * minute by itself.
 *
 * The count of an opening is read in the answer for the position before its
 * last move: that answer lists every move played from there with its games,
 * so the openings that differ by their last move share one request (about
 * 2,450 for the whole list). An opening whose last move the masters never
 * played has no count: the app then shows no bar, not an empty one.
 *
 * Written to `src/openings/data/catalogue.json` as
 *   { from, counted, o: [[eco, name, "e2e4 c7c5 …", masters?], …] }
 * with the moves in UCI as chessops writes them (castling: the king onto its
 * own rook), sorted by ECO code and then by name.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Chess } from 'chessops/chess';
import { parseSan } from 'chessops/san';
import { makeUci } from 'chessops/util';
import { get, getJson } from './lichess-get.mjs';

const NAMES = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master';
const EXPLORER = 'https://explorer.lichess.org/masters';
const OUT = new URL('../src/openings/data/', import.meta.url).pathname;

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** The same request again after a 429, a minute later: never a burst. */
function patiently(ask) {
  for (;;) {
    try {
      return ask();
    } catch (error) {
      if (!/^429 /.test(error.message)) throw error;
      console.log('429: waiting a minute');
      sleep(61_000);
    }
  }
}

/* ---------- the names ---------- */

/** "1. e4 c5 2. Nf3" as the moves in UCI, and as the explorer writes them (castling as the king's two steps). */
function line(pgn, name) {
  const pos = Chess.default();
  const ours = [];
  const theirs = [];
  for (const san of pgn.split(/\s+/).filter((word) => word && !/^\d+\.+$/.test(word))) {
    const move = parseSan(pos, san);
    if (!move) throw new Error(`${name}: ${san} is not legal in ${pgn}`);
    const uci = makeUci(move);
    const castles = pos.board.get(move.from)?.role === 'king' && pos.board.get(move.to)?.color === pos.turn;
    ours.push(uci);
    theirs.push(castles ? uci.slice(0, 2) + (uci[2] === 'h' ? 'g' : 'c') + uci[3] : uci);
    pos.play(move);
  }
  return { ours, theirs };
}

const openings = [];
for (const file of ['a', 'b', 'c', 'd', 'e']) {
  const text = patiently(() => get(`${NAMES}/${file}.tsv`, { accept: 'text/plain' }));
  for (const row of text.split('\n').slice(1)) {
    if (!row.trim()) continue;
    const [eco, name, pgn] = row.split('\t');
    openings.push({ eco, name, ...line(pgn, name) });
  }
}
openings.sort((a, b) => (a.eco < b.eco ? -1 : a.eco > b.eco ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
const families = new Set(openings.map((opening) => opening.name.split(':')[0]));
console.log(`${openings.length} openings in ${families.size} families`);

/* ---------- the games of the masters ---------- */

const parents = [...new Set(openings.map((opening) => opening.theirs.slice(0, -1).join(',')))];
const answers = new Map();
parents.forEach((play, at) => {
  // Every move played from there, not only the first twelve.
  answers.set(play, patiently(() => getJson(`${EXPLORER}?play=${play}&moves=50&topGames=0`)));
  if ((at + 1) % 100 === 0) console.log(`${at + 1} of ${parents.length} positions asked`);
});

let counted = 0;
const rows = openings.map((opening) => {
  const answer = answers.get(opening.theirs.slice(0, -1).join(','));
  const last = opening.theirs.at(-1);
  const move = answer?.moves.find((candidate) => candidate.uci === last);
  const games = move ? move.white + move.draws + move.black : 0;
  if (games > 0) counted++;
  return games > 0 ? [opening.eco, opening.name, opening.ours.join(' '), games] : [opening.eco, opening.name, opening.ours.join(' ')];
});
console.log(`${counted} of ${rows.length} openings have games of the masters`);

mkdirSync(OUT, { recursive: true });
const text = JSON.stringify({ from: 'lichess-org/chess-openings (CC0) and the masters database of the Lichess opening explorer', counted: new Date().toISOString().slice(0, 10), o: rows });
writeFileSync(`${OUT}catalogue.json`, text);
console.log(`catalogue.json  ${(text.length / 1024).toFixed(0)} KB`);
