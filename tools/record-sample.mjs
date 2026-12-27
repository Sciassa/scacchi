/**
 * Records the sample data of the demo from the real Lichess: games with
 * their analysis, puzzles, the masters' openings, evaluations, tablebase
 * answers and one broadcast round. Everything is public, asked without an
 * account, one request at a time, and written to `src/demo/sample/`.
 *
 *   node tools/record-sample.mjs
 *
 * Run by hand, rarely. Answers are kept in `.sample-cache/`, so a second
 * run asks only for what is missing. Names of players are replaced: the
 * games are real, the people are not shown.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';
import { getJson, getLines, get } from './lichess-get.mjs';

const OUT = new URL('../src/demo/sample/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const save = (name, value) => {
  const text = JSON.stringify(value);
  writeFileSync(`${OUT}${name}.json`, text);
  console.log(`${name}.json  ${(text.length / 1024).toFixed(0)} KB`);
};
const LICHESS = 'https://lichess.org';

/* ---------- puzzles, and the games they come from ---------- */

const ANGLES = ['mix', 'fork', 'pin', 'sacrifice', 'mateIn2', 'promotion', 'hangingPiece', 'skewer', 'discoveredAttack', 'mateIn1', 'endgame', 'deflection'];
const puzzles = new Map();
for (const angle of ANGLES) {
  for (const p of getJson(`${LICHESS}/api/puzzle/batch/${angle}?nb=50`).puzzles) puzzles.set(p.puzzle.id, p);
}
console.log(`${puzzles.size} puzzles`);

const slow = [...new Set([...puzzles.values()].filter((p) => ['rapid', 'classical'].includes(p.game.perf.key)).map((p) => p.game.id))];
const exported = [];
for (let i = 0; i < slow.length; i += 250) {
  exported.push(...getLines(`${LICHESS}/api/games/export/_ids?evals=true&clocks=true&accuracy=true&opening=true&division=true`, { body: slow.slice(i, i + 250).join(',') }));
}
console.log(`${exported.length} slow games`);

/** The side that plays "me": the one closest to a club rating. */
const TARGET = 1820;
const usable = exported
  .filter((g) => g.variant === 'standard' && g.rated && g.clock && g.analysis?.length && g.clocks?.length && g.players.white.user && g.players.black.user && g.opening && !g.initialFen)
  .filter((g) => g.moves.split(' ').length >= 30)
  .map((g) => {
    const me = Math.abs(g.players.white.rating - TARGET) <= Math.abs(g.players.black.rating - TARGET) ? 'white' : 'black';
    return { g, me, off: Math.abs(g.players[me].rating - TARGET) };
  })
  .filter((x) => x.off <= 160 && x.g.players[x.me].analysis?.accuracy !== undefined)
  .sort((a, b) => a.off - b.off);

// A believable month of games: both colours, every kind of ending, wins and losses.
const picked = [];
const count = (test) => picked.filter(test).length;
const result = (x) => (!x.g.winner ? 'draw' : x.g.winner === x.me ? 'win' : 'loss');
const LIMIT = { win: 16, loss: 14, draw: 4 };
for (const x of usable) {
  if (picked.length >= 34) break;
  if (count((p) => result(p) === result(x)) >= LIMIT[result(x)]) continue;
  if (count((p) => p.me === x.me) >= 18) continue;
  picked.push(x);
}
console.log(`${picked.length} games picked:`, ['win', 'loss', 'draw'].map((r) => `${r} ${count((p) => result(p) === r)}`).join(', '), `white ${count((p) => p.me === 'white')}`, [...new Set(picked.map((p) => p.g.status))].join(' '));

const NAMES = ['torre_lenta', 'alfiere88', 'pedone_passato', 'gambetto', 'arrocco_lungo', 'donna_d4', 'cavallo_f3', 'en_passant', 'zugzwang7', 'fianchetto', 'siciliana', 'catalana', 'patta_lampo', 'scacco_doppio', 'tempo_perso', 'casa_debole', 'colonna_aperta', 'settima_traversa', 'finale_di_torri', 'pezzo_in_presa', 'mossa_candidata', 'partita_inglese', 'difesa_francese', 'est_indiana', 'ovest_indiana', 'partita_italiana', 'gambetto_di_re', 'ala_di_donna', 'minoranza', 'blocco', 'batteria', 'inchiodatura', 'forchetta', 'adescamento', 'sgombero', 'raggi_x', 'sovraccarico', 'interferenza', 'zwischenzug', 'opposizione'];
const idOf = (i) => `demo${String(i + 1).padStart(4, '0')}`;
const alias = new Map();
const games = picked.map(({ g, me }, i) => {
  alias.set(g.id, idOf(i));
  const other = me === 'white' ? 'black' : 'white';
  const player = (side, user) => {
    const { user: _real, ...rest } = g.players[side];
    return { user, ...rest };
  };
  const { id: _id, players: _players, arenaTour: _a, swissTour: _s, ...rest } = g;
  return {
    id: idOf(i),
    ...rest,
    // `@me` becomes whoever is using the sample; the opponent gets a name that is nobody's.
    players: { [me]: player(me, { name: '@me', id: '@me' }), [other]: player(other, { name: NAMES[i % NAMES.length], id: NAMES[i % NAMES.length] }) },
  };
});
save('games', games);

/* ---------- puzzles ---------- */

const WANTED = ['sacrifice', 'mateIn1', 'mateIn2', 'mateIn3', 'promotion', 'fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'deflection', 'endgame', 'middlegame', 'opening'];
const chosen = new Map();
for (const theme of WANTED) {
  let n = 0;
  for (const p of puzzles.values()) {
    if (n >= 9) break;
    if (!p.puzzle.themes.includes(theme)) continue;
    if (!chosen.has(p.puzzle.id)) chosen.set(p.puzzle.id, p);
    n++;
  }
}
const samplePuzzles = [...chosen.values()].map((p, i) => ({
  game: {
    id: alias.get(p.game.id) ?? `pzl${String(i).padStart(5, '0')}`,
    perf: p.game.perf,
    rated: p.game.rated,
    players: p.game.players.map((player, n) => ({ name: NAMES[(i * 2 + n) % NAMES.length], id: NAMES[(i * 2 + n) % NAMES.length], color: player.color, rating: player.rating })),
    pgn: p.game.pgn,
    clock: p.game.clock,
  },
  puzzle: p.puzzle,
}));
save('puzzles', samplePuzzles);

/* ---------- openings of the masters, and evaluations ---------- */

const START = Chess.default();
const linesOf = (game, plies) => {
  const pos = START.clone();
  const ucis = [];
  for (const san of game.moves.split(' ').slice(0, plies)) {
    const move = parseSan(pos, san);
    ucis.push(makeUci(move));
    pos.play(move);
  }
  return ucis;
};
const trimOpening = (a) => ({
  white: a.white,
  draws: a.draws,
  black: a.black,
  moves: a.moves.slice(0, 10).map((m) => ({ uci: m.uci, san: m.san, averageRating: m.averageRating, white: m.white, draws: m.draws, black: m.black, opening: m.opening })),
  opening: a.opening,
});
const masters = {};
const askMasters = (play) => {
  const key = play.join(',');
  if (!(key in masters)) masters[key] = trimOpening(getJson(`https://explorer.lichess.org/masters?play=${key}&moves=10&topGames=0`));
  return masters[key];
};
const total = (a) => a.white + a.draws + a.black;
for (const game of games) {
  const line = linesOf(game, 12);
  for (let n = 0; n <= line.length; n++) {
    const answer = askMasters(line.slice(0, n));
    // The first moves can also be explored sideways, a little.
    if (n <= 3) for (const m of answer.moves.slice(0, n <= 1 ? 4 : 2)) askMasters([...line.slice(0, n), m.uci]);
    if (total(answer) === 0) break;
  }
}
save('masters', masters);

const evals = {};
for (const game of games) {
  const pos = START.clone();
  const line = linesOf(game, 8);
  for (let n = 0; n <= line.length; n++) {
    if (n > 0) pos.play(parseUci(line[n - 1]));
    const fen = makeFen(pos.toSetup());
    const key = fen.split(' ').slice(0, 4).join(' ');
    if (key in evals) continue;
    const answer = getJson(`${LICHESS}/api/cloud-eval?fen=${encodeURIComponent(fen)}`);
    evals[key] = answer ? { depth: answer.depth, knodes: answer.knodes, pvs: answer.pvs } : null;
  }
}
save('evals', evals);

/* ---------- tablebase ---------- */

export const ENDGAMES = [
  { id: 'opposizione', fen: '8/8/8/3k4/8/8/3PK3/8 w - - 0 1' },
  { id: 'quadrato', fen: '8/8/8/8/P4k2/8/8/K7 w - - 0 1' },
  { id: 'lucena', fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1' },
  { id: 'philidor', fen: '3k4/R7/8/3PK3/8/8/8/1r6 b - - 0 1' },
  { id: 'donna-pedone', fen: 'K7/1Q6/8/8/8/8/4pk2/8 w - - 0 1' },
];
const tablebase = {};
const keyOf = (fen) => fen.split(' ').slice(0, 4).join(' ');
const trimTable = (a) => ({
  category: a.category,
  dtz: a.dtz,
  dtm: a.dtm,
  ...(a.checkmate ? { checkmate: true } : {}),
  ...(a.stalemate ? { stalemate: true } : {}),
  ...(a.insufficient_material ? { insufficient_material: true } : {}),
  moves: a.moves.map((m) => ({ uci: m.uci, san: m.san, category: m.category, dtz: m.dtz, dtm: m.dtm, ...(m.zeroing ? { zeroing: true } : {}), ...(m.checkmate ? { checkmate: true } : {}), ...(m.stalemate ? { stalemate: true } : {}), ...(m.insufficient_material ? { insufficient_material: true } : {}) })),
});
const askTable = (fen) => {
  const key = keyOf(fen);
  if (!(key in tablebase)) tablebase[key] = trimTable(getJson(`https://tablebase.lichess.org/standard?fen=${encodeURIComponent(fen)}`));
  return tablebase[key];
};
const after = (fen, uci) => {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  pos.play(parseUci(uci));
  return makeFen(pos.toSetup());
};
const pieces = (fen) => fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
/**
 * From a position where the trainee moves. First the whole best line, to
 * the end or for forty moves each: who plays well must never fall out of
 * what was recorded. Then, with what is left of the budget, the other moves
 * of the trainee and the best answer to each, starting from the first
 * positions of the line.
 */
function explore(fen, budget) {
  let asked = 0;
  const ask = (at) => {
    if (!(keyOf(at) in tablebase)) asked++;
    return askTable(at);
  };
  const line = [];
  let at = fen;
  for (let move = 0; move < 40 && asked < budget; move++) {
    const mine = ask(at);
    if (mine.moves.length === 0) break;
    line.push(at);
    const theirs = after(at, mine.moves[0].uci);
    const reply = ask(theirs);
    if (reply.moves.length === 0) break;
    at = after(theirs, reply.moves[0].uci);
  }
  for (const position of line) {
    for (const move of askTable(position).moves.slice(1)) {
      if (asked >= budget) return;
      const theirs = after(position, move.uci);
      const reply = ask(theirs);
      if (reply.moves.length === 0) continue;
      ask(after(theirs, reply.moves[0].uci));
    }
  }
}
for (const endgame of ENDGAMES) {
  const root = askTable(endgame.fen);
  const good = root.moves.filter((m) => m.category === root.moves[0].category).length;
  console.log(`${endgame.id}: ${root.category}, ${good} of ${root.moves.length} moves keep it, dtm ${root.dtm}`);
  explore(endgame.fen, 150);
}
// The endings that came up in the sample games, from the first position with seven pieces or fewer.
const fromGames = [];
for (const game of games) {
  const pos = START.clone();
  const sans = game.moves.split(' ');
  for (let ply = 0; ply < sans.length; ply++) {
    pos.play(parseSan(pos, sans[ply]));
    const fen = makeFen(pos.toSetup());
    if (pieces(fen) > 7) continue;
    if (sans.length - ply < 6) break;
    const me = game.players.white.user.id === '@me' ? 'white' : 'black';
    // Start where it is my turn.
    if (pos.turn !== me) continue;
    fromGames.push({ game: game.id, ply: ply + 1, fen });
    explore(fen, 40);
    break;
  }
}
console.log(`${fromGames.length} endings from the games`);
save('tablebase', tablebase);

/* ---------- a broadcast round ---------- */

const top = getJson(`${LICHESS}/api/broadcast/top`);
const tourOf = (entry) => ({ tour: { id: entry.tour.id, name: entry.tour.name, slug: entry.tour.slug, createdAt: entry.tour.createdAt, dates: entry.tour.dates, info: entry.tour.info, tier: entry.tour.tier, url: entry.tour.url }, round: entry.round, ...(entry.group ? { group: entry.group } : {}) });
// A finished round with many boards, from one of the tournaments on now: all the games are whole.
let best = null;
for (const entry of top.active.slice(0, 5)) {
  const tour = getJson(`${LICHESS}/api/broadcast/${entry.tour.id}`);
  const finished = tour.rounds.filter((round) => round.finished);
  if (finished.length === 0) continue;
  const last = finished.at(-1);
  const round = getJson(`${LICHESS}/api/broadcast/-/-/${last.id}`);
  if (!best || round.games.length > best.round.games.length) best = { entry: { ...entry, round: last }, round };
  if (round.games.length >= 24) break;
}
const pgn = get(`${LICHESS}/api/broadcast/round/${best.entry.round.id}.pgn`, { accept: 'application/x-chess-pgn' });
const roundGames = pgn.split(/\n\n\n+/).filter((text) => text.trim()).slice(0, 32);
console.log(`broadcast: ${best.entry.tour.name}, ${best.round.games.length} boards, ${roundGames.length} kept`);
save('broadcast', {
  top: { active: top.active.slice(0, 4).map(tourOf), upcoming: [], past: { currentPage: 1, maxPerPage: 20, currentPageResults: top.past.currentPageResults.slice(0, 6).map(tourOf), previousPage: null, nextPage: null } },
  round: { round: best.round.round, tour: tourOf(best.entry).tour, study: best.round.study, games: best.round.games.slice(0, 32), photos: {} },
  pgn: roundGames,
});
