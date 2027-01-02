/**
 * Allenati against the fake Lichess: the session of today, my errors and
 * their calendar, the puzzles of Lichess and their results, the labels that
 * are earned, the endings with the tablebase, where the time goes.
 * The production build, with its Content-Security-Policy; no account.
 *
 *   npm run build && node e2e/allenati.mjs [filter]
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import { makeSquare, makeUci, parseUci } from 'chessops/util';

import { startFakeLichess } from './fake-lichess.mjs';
import { animatedProps, check, clickMove, failed, grouping, launch, login, measureLayout, openPage, pieces, piecesOf, point, problems, reportLayout, ROOT, says, settles, SHOTS, SIZES, sleep, startApp, gradeAt } from './harness.mjs';

const fake = await startFakeLichess();
const app = await startApp(4182);
const BASE = app.base;
const browser = await launch(fake);
const group = grouping(browser, fake);

const PUZZLES = JSON.parse(readFileSync(join(ROOT, 'src/demo/sample/puzzles.json'), 'utf8'));
const PROMOTION = { q: 'Donna', r: 'Torre', b: 'Alfiere', n: 'Cavallo' };
const SLOW = ['rapid', 'classical', 'correspondence'];
const DAY = 86_400_000;

const hash = (page) => page.evaluate(() => location.hash);
const to = (page, where) => page.evaluate((h) => (location.hash = h), where);
const raw = (id) => fake.sample.games.raw(id);
const sideOfMe = (game) => (game.players.white.user.id === '@me' ? 'white' : 'black');
const today = (page) => page.locator('.zone.right.today[data-today="ready"]');
const proposal = (page) => page.locator('.today .proposal');
const how = (page) => page.locator('.today .how').innerText();
const way = (page, name) => page.locator('.today .ways a', { hasText: name }).innerText();
const zone = (page) => page.locator('.zone.right.run');
const phase = (page) => zone(page).getAttribute('data-phase');
const itemOf = (page) => zone(page).getAttribute('data-item');
const info = (page) => page.locator('.zone.right.run .info').innerText();
const forward = (page) => page.locator('.zone.right.run .info .b.main');
const captions = (page) => page.locator('.zone.left.run .done li p').allInnerTexts();
const thinking = (page, ms = 9000) => settles(async () => ['think', 'wrong'].includes(await phase(page)), ms);
const posted = () => fake.calls(/POST \/api\/puzzle\/batch\//).map((entry) => ({ ...entry, solutions: JSON.parse(entry.body || '{}').solutions ?? [] }));
const postedFor = (id) => posted().filter((entry) => entry.solutions.some((s) => s.id === id));
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const at = (fen) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
const key = (pos) => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ');

/** What a store of the archive holds. Asked only when the app has opened it. */
const stored = (page, owner, store) =>
  page.evaluate(
    async ([name, store]) => {
      if (!(await indexedDB.databases()).some((db) => db.name === name)) return [];
      return new Promise((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains(store)) return db.close(), resolve([]);
          const all = db.transaction(store).objectStore(store).getAll();
          all.onsuccess = () => (db.close(), resolve(all.result));
          all.onerror = () => (db.close(), reject(all.error));
        };
      });
    },
    [`scacchi-${owner}`, store],
  );

async function playUci(page, uci) {
  await clickMove(page, uci.slice(0, 2), uci.slice(2, 4));
  if (uci[4]) await page.locator('.cb-promo').getByRole('button', { name: PROMOTION[uci[4]] }).click();
}

/** Lets the fake clock run in small steps: the streams live in real time and must not look silent. */
async function pass(page, ms) {
  for (let left = ms; left > 0; left -= 2500) {
    await page.clock.runFor(Math.min(2500, left));
    await sleep(120);
  }
}

/** A logged-in page on Allenati, with the proposal of today ready. */
async function start(options = {}) {
  const opened = await openPage(browser, options);
  await login(opened.page, fake, BASE);
  await opened.page.keyboard.press('3');
  await settles(async () => (await hash(opened.page)) === '#/allenati');
  await settles(() => today(opened.page).isVisible(), 9000);
  return opened;
}

/** The rule, written again here: my moves that are an Errore or an Errore grave on the scale of the app (10 points of winning chance or more), with a better move of Lichess, in a game not yet decided. */
const isError = (game, ply) => ['Errore', 'Errore grave'].includes(gradeAt(game.analysis, ply));
function expectedExercises() {
  const ids = new Set();
  for (const id of fake.sample.games.ids) {
    const game = raw(id);
    if (!SLOW.includes(game.perf) || fake.sample.state.unanalysed.includes(id) || !game.analysis) continue;
    const me = sideOfMe(game);
    const pos = Chess.default();
    game.moves.split(' ').forEach((san, ply) => {
      const entry = game.analysis[ply];
      const before = ply > 0 ? game.analysis[ply - 1] : undefined;
      const mine = (ply % 2 === 0) === (me === 'white');
      const open = before && before.mate === undefined && typeof before.eval === 'number' && Math.abs(before.eval) <= 500;
      if (mine && entry?.best && isError(game, ply) && open) ids.add(key(pos));
      pos.play(parseSan(pos, san));
    });
  }
  return ids;
}

/** A legal move that is neither the move asked for nor the one played, gives no mate and needs no choice of piece. */
/**
 * A move that is refused for certain, whatever the engine thinks: the one I
 * played in the game, which is the error itself. Any other move is looked at
 * by the engine, and may turn out to be as good as the best.
 */
function refused(exercise) {
  const uci = makeUci(parseSan(at(exercise.fen), exercise.played));
  return uci.length === 4 ? uci : otherMove(exercise.fen, [exercise.best]);
}

function otherMove(fen, not) {
  const pos = at(fen);
  for (const [from, dests] of pos.allDests()) {
    for (const dest of dests) {
      const move = { from, to: dest };
      const uci = makeUci(move);
      const piece = pos.board.get(from);
      if (not.includes(uci) || (piece.role === 'pawn' && (dest >> 3 === 0 || dest >> 3 === 7)) || piece.role === 'king') continue;
      const next = pos.clone();
      next.play(move);
      if (!next.isCheckmate()) return uci;
    }
  }
  throw new Error(`No other move in ${fen}`);
}

/** The position a puzzle starts from: after every move of its PGN. */
function puzzleStart(puzzle) {
  const pos = Chess.default();
  for (const san of puzzle.game.pgn.split(' ')) pos.play(parseSan(pos, san));
  return pos;
}
const agrees = async (page, pos) => (await pieces(page)).join() === piecesOf(pos).join();
const batchOf = (ids, rating = fake.sample.state.puzzleRating) => ({
  status: 200,
  body: { puzzles: ids.map((id) => PUZZLES.find((p) => p.puzzle.id === id)), glicko: { rating, deviation: 78.42 } },
});

/** Plays the solution of the puzzle on the board, move by move, waiting for each answer. */
async function solve(page, puzzle, { wrongFirst = false } = {}) {
  const pos = puzzleStart(puzzle);
  const solution = puzzle.puzzle.solution;
  for (let i = 0; i < solution.length; i += 2) {
    await thinking(page);
    await settles(() => agrees(page, pos), 5000);
    if (wrongFirst && i === 0) {
      await playUci(page, otherMove(makeFen(pos.toSetup()), [solution[0]]));
      await settles(async () => (await phase(page)) === 'wrong');
      await settles(() => agrees(page, pos), 5000);
    }
    await playUci(page, solution[i]);
    pos.play(parseUci(solution[i]));
    if (i + 1 < solution.length) pos.play(parseUci(solution[i + 1]));
  }
  return settles(async () => (await phase(page)) === 'solved', 6000);
}

/**
 * A logged-in page on the run of puzzles, with exactly these first, in this
 * order: the first batch Lichess gives. `rating` is my puzzle rating there.
 */
async function puzzlePage(ids, { rating, rated = false } = {}) {
  if (rating !== undefined) fake.sample.state.puzzleRating = rating;
  fake.once(/GET \/api\/puzzle\/batch\//, batchOf(ids));
  const opened = await start();
  if (rated) await opened.page.getByRole('switch', { name: 'I puzzle contano sul mio punteggio' }).click();
  await to(opened.page, '#/allenati/puzzle');
  await settles(async () => (await itemOf(opened.page)) === `p:${ids[0]}`, 9000);
  return opened;
}
const byId = (id) => PUZZLES.find((p) => p.puzzle.id === id);

await group('Today', async () => {
  const { page, seen } = await start();
  const text = await proposal(page).innerText();
  const size = Number(/(\d+)\s+posizion/.exec(text)?.[1]);
  check('one proposal: the session of today, at most 15 positions, about ten minutes', size > 0 && size <= 15 && /circa \d+ minuti/.test(text), text.slice(0, 120));
  check('one button: Comincia', (await page.locator('.today .b.main').innerText()).trim() === 'Comincia' && (await page.locator('.today .b.main').count()) === 1);
  check('the ways in (errors, puzzles, endings, the lines of my openings) and where the time goes, below and quieter', (await page.locator('.today .ways a').allInnerTexts()).map((t) => t.split('\n')[0]).join() === 'I miei errori,Le mie aperture,Puzzle di Lichess,Finali perfetti,Dove perdo tempo', (await page.locator('.today .ways a').allInnerTexts()).join('|'));
  check('new errors of mine first, then puzzles of Lichess', await settles(async () => /5 errori nuovi, 10 puzzle di Lichess/.test(await how(page)), 9000), await how(page));
  check('the dashboard of the last 30 days is asked once', fake.calls(/GET \/api\/puzzle\/dashboard\/30$/).length === 1);
  const batch = fake.calls(/GET \/api\/puzzle\/batch\//);
  check('puzzles come in one batch of 15', batch.length === 1 && /nb=15/.test(batch[0].query), batch.map((b) => b.path + b.query).join(' '));
  check('on a theme where I do worse, and it says so', ['deflection', 'pin', 'endgame'].includes(batch[0].path.split('/').pop()) && (await way(page, 'Puzzle di Lichess')).includes('sui temi dove rendi meno'), batch[0].path);
  check('the rated switch is off at the beginning', (await page.getByRole('switch', { name: 'I puzzle contano sul mio punteggio' }).getAttribute('aria-checked')) === 'false');
  check('my puzzle rating comes from Lichess', (await page.locator('.today .rated').innerText()).includes(String(fake.sample.state.puzzleRating)));
  check('the weakest themes, with the counts of Lichess', /Deviazione\s+7 su 19 al primo colpo/.test((await page.locator('.today .themes').innerText()).replace(/\n/g, ' ')), await page.locator('.today .themes').innerText());
  check('no streak, no medals, no coins', !/serie|medagli|monet|trofe/i.test(await page.locator('main, body').first().innerText()));
  await page.screenshot({ path: `${SHOTS}/allenati-oggi.png` });
  check('one request at a time', fake.overlaps === 0 && fake.together <= 1);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('My errors become exercises', async () => {
  const { page, seen } = await start();
  const expected = expectedExercises();
  await settles(async () => (await stored(page, fake.account.id, 'exercises')).length >= expected.size, 9000);
  const rows = await stored(page, fake.account.id, 'exercises');
  const ids = new Set(rows.map((row) => row.id));
  check(`the exercises are exactly my errors that count (${expected.size})`, sameSet(ids, expected), `${ids.size} stored, ${expected.size} expected`);
  check('no position twice', ids.size === rows.length);
  const wrong = rows.filter((row) => {
    const game = raw(row.gameId);
    const entry = game.analysis[row.ply];
    const mine = (row.ply % 2 === 0) === (sideOfMe(game) === 'white');
    return !mine || entry.best !== row.best || !isError(game, row.ply) || row.severity !== (gradeAt(game.analysis, row.ply) === 'Errore grave' ? 'blunder' : 'mistake');
  });
  check('each one: an Errore or Errore grave of mine on the scale of the app, with the move Lichess gave', wrong.length === 0, wrong.slice(0, 3).map((row) => `${row.gameId}/${row.ply}`).join(' '));
  check('each one leads to its game', rows.every((row) => fake.sample.games.ids.includes(row.gameId)));
  check('the way in counts them', (await way(page, 'I miei errori')).includes(`0 in scadenza · ${rows.length} nuovi`), await way(page, 'I miei errori'));

  // One of them, on the board.
  await to(page, '#/allenati/errori');
  await thinking(page);
  const id = (await itemOf(page)).slice(2);
  const row = rows.find((candidate) => candidate.id === id);
  check('the position is the one before my error, from my side', (await agrees(page, at(row.fen))) && (await page.locator('.stage .cb').getAttribute('data-side')) === row.me);
  check('it says whose move it is and where it comes from, and no more', new RegExp(`Dalla tua partita contro ${row.opponent}\\s+Trova la mossa di Lichess\\.\\s+Muove il ${row.me === 'white' ? 'Bianco' : 'Nero'}\\.\\s+Mostrami la mossa$`).test((await info(page)).trim()), await info(page));
  const playedUci = makeUci(parseSan(at(row.fen), row.played));
  if (playedUci.length === 4) {
    await playUci(page, playedUci);
    check('the move of the game again: it says so', await says(page, 'È la mossa che hai giocato in partita. Lichess ne preferisce un’altra.'), `${row.played} ${playedUci} | ${await info(page)}`);
  }
  // Another move: the engine looks at it, here. It has better, or it finds it as good: never "wrong".
  await playUci(page, otherMove(row.fen, [row.best, playedUci]));
  check('another move: Stockfish looks at it, and says so', await settles(async () => ['looking', 'wrong', 'solved'].includes(await phase(page))), await phase(page));
  await settles(async () => ['wrong', 'solved'].includes(await phase(page)), 30_000);
  const opinion = await phase(page);
  check('another move: never "wrong", it is better or as good according to Stockfish', (opinion === 'wrong' ? await says(page, 'C’è di meglio: per Stockfish questa mossa perde più di 2 punti di probabilità di vittoria.') : await says(page, 'Va bene anche questa.')) && !/sbagliat/i.test(await info(page)), `${opinion} | ${await info(page)}`);
  if (opinion === 'wrong') {
    check('the board goes back to the position', await settles(() => agrees(page, at(row.fen))));
    check('beside it, how Stockfish answers that move', (await page.locator('.info .answer').isVisible()) && /Stockfish risponde \S+\./.test(await info(page)), await info(page));
    await playUci(page, row.best);
    check('the move of Lichess ends it', await settles(async () => (await phase(page)) === 'solved'));
    check('it is the move of Lichess: La migliore, even after other tries', (await page.locator('.info h2.label').innerText()).includes('La migliore'));
  } else {
    check('as good as the best: it ends it, and says by how much', (await says(page, 'Per Stockfish vale quanto la sua scelta, entro 2 punti di probabilità di vittoria.')));
  }
  check('but not at the first try: it waits for me', (await forward(page).innerText()).trim() === 'Avanti');
  check('it says what Lichess played and what I had played', (await info(page)).replace(/\s+/g, ' ').includes('In partita avevi giocato') && (await says(page, 'Torna domani.')));
  check('it leads to the game it comes from', (await page.locator('.info a', { hasText: 'Apri la partita' }).getAttribute('href')) === `#/rivedi/${row.gameId}/${row.ply + 1}`);
  await forward(page).click();
  await settles(async () => (await itemOf(page)) !== `e:${row.id}`);
  check('done: it is on the left, with when it comes back', await settles(async () => (await captions(page))[0]?.replace(/\s+/g, ' ').includes('Non al primo colpo · torna domani')), (await captions(page)).join(' | '));
  const after = (await stored(page, fake.account.id, 'exercises')).find((candidate) => candidate.id === row.id);
  check('wrong: it starts again from one day', after.level === 1 && after.due === row.due + 1 && after.tries === 1, JSON.stringify({ level: after.level, due: after.due - row.due }));

  // The best move at the first try earns the label.
  await thinking(page);
  const nextId = (await itemOf(page)).slice(2);
  const next = rows.find((candidate) => candidate.id === nextId);
  await playUci(page, next.best);
  check('the move of Lichess at the first try: La migliore', await settles(async () => (await page.locator('.info h2.label').innerText().catch(() => '')).includes('La migliore'), 2500));
  check('and the row moves on by itself', await settles(async () => (await itemOf(page)) !== `e:${next.id}`, 6000));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Exercises come back on the right day', async () => {
  // Rome, the night the clocks go forward: 28 March 2027, 02:00 becomes 03:00.
  const context = await browser.newContext({ viewport: { width: 2560, height: 1080 }, ignoreHTTPSErrors: true, timezoneId: 'Europe/Rome' });
  const seenAll = [];
  const visit = async (time, where) => {
    for (const old of context.pages()) await old.close();
    const { page, seen } = await openPage(browser, { context });
    seenAll.push(seen);
    await page.clock.install({ time: new Date(time) });
    await page.goto(`${BASE}?demo${where}`);
    return page;
  };
  const dayOf = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DAY;
  const dueCount = async (page) => Number(/(\d+) in scadenza/.exec(await way(page, 'I miei errori'))?.[1]);
  const rowOf = async (page, id) => (await stored(page, 'demo', 'exercises')).find((row) => row.id === id);
  const current = async (page) => rowOf(page, (await itemOf(page)).slice(2));

  // The evening of the 27th: three exercises, one right, one wrong, one with help.
  let page = await visit('2027-03-27T22:30:00+01:00', '#/allenati/errori');
  await thinking(page);
  const d0 = dayOf('2027-03-27');
  const a = await current(page);
  check('a new exercise is due the day it is born', a.due === d0 && a.level === 0 && a.tries === 0, JSON.stringify(a && { due: a.due - d0, level: a.level }));
  await playUci(page, a.best);
  await settles(async () => (await itemOf(page)) !== `e:${a.id}`, 7000);
  await thinking(page);
  const b = await current(page);
  await playUci(page, refused(b));
  await settles(async () => (await phase(page)) === 'wrong', 30_000);
  await playUci(page, b.best);
  await settles(async () => (await phase(page)) === 'solved');
  await forward(page).click();
  await settles(async () => (await itemOf(page)) !== `e:${b.id}`);
  await thinking(page);
  const c = await current(page);
  await page.locator('.info .quiet', { hasText: 'Mostrami la mossa' }).click();
  check('with help: the board plays the move of Lichess', (await settles(async () => (await phase(page)) === 'shown')) && (await says(page, 'Ecco la mossa.')));
  await forward(page).click();
  await settles(async () => (await itemOf(page)) !== `e:${c.id}`);
  const shape = async (row) => {
    const now = await rowOf(page, row.id);
    return `${now.level}/${now.due - d0}`;
  };
  await settles(async () => (await shape(c)) !== '0/0');
  check('right at the first try: one step on, back in 1 day', (await shape(a)) === '1/1', await shape(a));
  check('wrong: from one again, back in 1 day', (await shape(b)) === '1/1', await shape(b));
  check('with help: it stays where it was, back in 1 day', (await shape(c)) === '0/1', await shape(c));
  check('the left column says it', (await captions(page)).map((t) => t.replace(/\s+/g, ' ').trim()).join(' | ') === 'Con aiuto · torna domani | Non al primo colpo · torna domani | Al primo colpo · torna domani', (await captions(page)).join(' | '));

  // The same evening nothing is due; twenty minutes after midnight all three are.
  page = await visit('2027-03-27T23:50:00+01:00', '#/allenati');
  await settles(() => today(page).isVisible(), 9000);
  check('the same evening: nothing is due', (await dueCount(page)) === 0, await way(page, 'I miei errori'));
  check('the week shows what comes back tomorrow', (await page.locator('.today .week li').nth(1).innerText()).replace(/\s+/g, ' ').trim() === '3 dom', await page.locator('.today .week').innerText());
  page = await visit('2027-03-28T00:20:00+01:00', '#/allenati');
  await settles(() => today(page).isVisible(), 9000);
  check('after local midnight: the three are due', (await dueCount(page)) === 3, await way(page, 'I miei errori'));
  check('the session of today starts from them', /3 errori che tornano, 5 errori nuovi, 7 puzzle di Lichess/.test(await how(page)), await how(page));
  await to(page, '#/allenati/errori');
  await thinking(page);
  const firstDue = (await itemOf(page)).slice(2);
  check('the run starts from an exercise that is due', [a.id, b.id, c.id].includes(firstDue));
  if (firstDue === c.id) {
    // The helped one comes first: shown again, it stays where it is and comes back tomorrow.
    await page.locator('.info .quiet', { hasText: 'Mostrami la mossa' }).click();
    await settles(async () => (await phase(page)) === 'shown');
    await forward(page).click();
    await settles(async () => (await itemOf(page)) !== `e:${firstDue}`);
    await thinking(page);
  }
  // One of the two at level 1, right again: three days. It is 00:20 of the day the clocks change.
  const threeId = (await itemOf(page)).slice(2);
  const three = [a, b].find((row) => row.id === threeId);
  await playUci(page, three.best);
  await settles(async () => (await itemOf(page)) !== `e:${three.id}`, 7000);
  const d1 = dayOf('2027-03-28');
  await settles(async () => (await rowOf(page, three.id)).due > d1);
  const stepped = await rowOf(page, three.id);
  check('right again: the next interval is 3 days', stepped.level === 2 && stepped.due === d1 + 3, JSON.stringify({ level: stepped.level, due: stepped.due - d1 }));

  // The evening of the 28th, summer time by now: a day lasted 23 hours, the calendar does not care.
  const leftDue = (await stored(page, 'demo', 'exercises')).filter((row) => row.tries > 0 && row.due <= d1).length;
  page = await visit('2027-03-28T23:40:00+02:00', '#/allenati');
  await settles(() => today(page).isVisible(), 9000);
  check('the evening of the day the clocks changed: the same day still', (await dueCount(page)) === leftDue, `${await dueCount(page)} / ${leftDue}`);
  // 23 hours and 45 minutes after 00:20 winter time it is the 29th: one more day has begun.
  page = await visit('2027-03-29T00:10:00+02:00', '#/allenati');
  await settles(() => today(page).isVisible(), 9000);
  const due29 = (await stored(page, 'demo', 'exercises')).filter((row) => row.tries > 0 && row.due <= d1 + 1).length;
  check('ten past midnight of the 29th: what was for the 29th is due', (await dueCount(page)) === due29 && due29 >= leftDue, `${await dueCount(page)} / ${due29}`);

  // The one with three days: not on the 30th at 23:50, yes ten minutes later. 72 hours after it was solved would be 01:20.
  page = await visit('2027-03-30T23:50:00+02:00', '#/allenati');
  await settles(() => today(page).isVisible(), 9000);
  const before = await dueCount(page);
  const expectedBefore = (await stored(page, 'demo', 'exercises')).filter((row) => row.tries > 0 && row.due <= d1 + 2).length;
  check('three days: not yet on the evening of the third', before === expectedBefore, `${before} / ${expectedBefore}`);
  // Midnight passes with the app open: it notices when I look at it again.
  await page.clock.setSystemTime(new Date('2027-03-31T00:05:00+02:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  check('three days: due at local midnight, with the app left open', await settles(async () => (await dueCount(page)) === before + 1), `${await dueCount(page)} / ${before + 1}`);
  check('no errors in the console', seenAll.every((seen) => problems(seen).length === 0), seenAll.flatMap((seen) => problems(seen)).join(' | '));
  check('the demo asked nothing to the fake Lichess', fake.log.length === 0, String(fake.log.length));
});

await group('The session of today, in order', async () => {
  // Without movement: every step is immediate, which is also what reduced motion asks.
  const { page, seen } = await start({ reducedMotion: 'reduce' });
  await page.locator('.today .b.main').click();
  await settles(async () => (await hash(page)) === '#/allenati/sessione');
  await thinking(page);
  const total = await page.locator('.zone.left.run .ticks li').count();
  check('15 positions', total === 15 && (await page.locator('.zone.left.run .count').innerText()).replace(/\s+/g, ' ').trim() === '1 di 15');
  check('the next two are already there, without a word about them', (await page.locator('.zone.right.run .next li').count()) === 2 && (await page.locator('.zone.right.run .next').innerText()).trim() === 'Poi');
  const kinds = [];
  const themesShown = [];
  for (let i = 0; i < total; i++) {
    await settles(async () => ['think', 'wrong'].includes(await phase(page)), 9000);
    const item = await itemOf(page);
    kinds.push(item[0]);
    if (item[0] === 'p') {
      const puzzle = byId(item.slice(2));
      // During the exercise the theme is a hint: not a word of it.
      const text = await info(page);
      if (/Temi|Inchiodatura|Deviazione|Sacrificio|Matto in|Forchetta|Finale|Mediogioco/.test(text)) themesShown.push(text);
      const pos = puzzleStart(puzzle);
      if (!(await agrees(page, pos)) || (await page.locator('.stage .cb').getAttribute('data-side')) !== pos.turn || !text.includes(pos.turn === 'white' ? 'Muove il Bianco.' : 'Muove il Nero.')) themesShown.push(`side ${puzzle.puzzle.id}`);
    }
    // The help shows one move of mine at a time: a long puzzle asks for it again.
    for (let asked = 0; asked < 8 && (await phase(page)) !== 'shown'; asked++) {
      await settles(async () => ['think', 'wrong', 'shown'].includes(await phase(page)), 9000);
      if ((await phase(page)) === 'shown') break;
      await page.locator('.info .quiet', { hasText: 'Mostrami la mossa' }).click();
      await sleep(60);
    }
    await forward(page).click();
    await settles(async () => (await itemOf(page)) !== item || (await phase(page)) === 'finished');
  }
  check('first my errors, then the puzzles of Lichess', kinds.join('') === 'eeeeepppppppppp', kinds.join(''));
  check('every puzzle starts after the last move of its PGN, from the side that solves, with no theme in sight', themesShown.length === 0, themesShown.join(' | ').slice(0, 200));
  check('the end: a sentence, never a mark', await settles(async () => /^0 su 15\.\s+Tornano domani 5 posizioni\.?$/.test((await page.locator('.info .big').innerText()).trim() + ' ' + (await page.locator('.info .then').innerText()).trim()), 5000), await info(page));
  check('then the main action is Gioca', (await forward(page).innerText()).trim() === 'Gioca' && (await forward(page).getAttribute('href')) === '#/gioca');
  await page.screenshot({ path: `${SHOTS}/allenati-fine.png` });
  await settles(() => posted().flatMap((entry) => entry.solutions).length >= 10, 8000);
  const solutions = posted().flatMap((entry) => entry.solutions);
  check('shown, not solved: the puzzles are told to Lichess as not won, and not rated', solutions.length === 10 && solutions.every((s) => s.win === false && s.rated === false), JSON.stringify(solutions).slice(0, 200));
  check('one request at a time', fake.overlaps === 0 && fake.together <= 1, `${fake.overlaps} ${fake.whichTogether.join(' | ')}`.slice(0, 300));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Puzzles of Lichess and their results', async () => {
  const promotes = PUZZLES.find((p) => p.puzzle.solution.at(-1).length === 5 && p.puzzle.solution.length <= 5);
  const plain = PUZZLES.filter((p) => !p.puzzle.themes.includes('sacrifice') && !p.puzzle.themes.some((t) => /^mate/i.test(t)) && p.puzzle.solution.length <= 4 && p !== promotes);
  const ids = [plain[0].puzzle.id, plain[1].puzzle.id, promotes.puzzle.id, plain[2].puzzle.id, plain[3].puzzle.id, plain[4].puzzle.id];
  const { page, seen, context } = await puzzlePage(ids);
  const rating = fake.sample.state.puzzleRating;

  // The first: the last move of the PGN is played on the board, then it is my move.
  const first = byId(ids[0]);
  const start0 = puzzleStart(first);
  await thinking(page);
  check('the opponent’s last move is played, and then it is my side to move', (await settles(() => agrees(page, start0))) && (await page.locator('.stage .cb').getAttribute('data-side')) === start0.turn);
  check('it says who moves, and nothing about the theme', (await info(page)).includes(start0.turn === 'white' ? 'Muove il Bianco.' : 'Muove il Nero.') && !(await info(page)).includes('Temi'));
  check('solved at the first try', await solve(page, first));
  check('after it, the themes as Lichess names them, and that it does not count', (await says(page, 'Temi secondo Lichess')) && (await says(page, 'Non conta sul tuo punteggio puzzle.')));
  await settles(async () => (await itemOf(page)) === `p:${ids[1]}`, 7000);
  check('the result goes to Lichess: won, not rated', await settles(() => postedFor(ids[0]).some((entry) => entry.status === 200), 6000), JSON.stringify(posted().map((entry) => entry.solutions)));
  const sent = postedFor(ids[0])[0]?.solutions.find((s) => s.id === ids[0]);
  check('exactly {id, win, rated}', JSON.stringify(sent) === JSON.stringify({ id: ids[0], win: true, rated: false }), JSON.stringify(sent));
  check('my puzzle rating did not move', fake.sample.state.puzzleRating === rating && fake.sample.state.rounds.length === 1);

  // The second: another move first.
  const second = byId(ids[1]);
  check('another move, then the solution', await solve(page, second, { wrongFirst: true }));
  check('not at the first try: it waits for me', (await forward(page).innerText()).trim() === 'Avanti' && (await page.locator('.info h2.label').count()) === 0);
  await page.keyboard.press('Enter');
  await settles(async () => (await itemOf(page)) === `p:${ids[2]}`);
  check('told as not won', await settles(() => postedFor(ids[1]).some((entry) => entry.status === 200 && entry.solutions.find((s) => s.id === ids[1]).win === false), 6000));

  // A promotion: the piece is asked, and it is part of the move.
  check('a solution that ends with a promotion', await solve(page, promotes));
  await settles(async () => (await itemOf(page)) === `p:${ids[3]}`, 7000);
  check('the promotion counts as solved', await settles(() => postedFor(ids[2]).some((entry) => entry.solutions.find((s) => s.id === ids[2]).win === true), 6000));

  // The network falls: the result waits, and leaves once when it is back.
  await context.setOffline(true);
  check('offline: the puzzle is solved all the same', await solve(page, byId(ids[3])));
  await settles(async () => (await itemOf(page)) === `p:${ids[4]}`, 7000);
  await sleep(600);
  check('offline: nothing reached Lichess', postedFor(ids[3]).every((entry) => entry.status !== 200) && fake.sample.state.rounds.every((round) => round.id !== ids[3]));
  check('offline: the result waits in the archive', (await stored(page, fake.account.id, 'outbox')).map((row) => row.id).join() === ids[3]);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  check('online again: it leaves by itself', await settles(() => fake.sample.state.rounds.some((round) => round.id === ids[3]), 8000));
  check('and the archive forgets it', await settles(async () => (await stored(page, fake.account.id, 'outbox')).length === 0, 5000));

  // Lichess gets the result but the answer is lost: asked again, counted once.
  fake.once(/POST \/api\/puzzle\/batch\//, 'dropAfter');
  check('answer lost: the puzzle is solved', await solve(page, byId(ids[4])));
  await settles(async () => (await itemOf(page)) === `p:${ids[5]}`, 7000);
  await settles(() => fake.sample.state.rounds.some((round) => round.id === ids[4]), 6000);
  await sleep(400);
  check('answer lost: the result is kept, because nobody said it arrived', (await stored(page, fake.account.id, 'outbox')).map((row) => row.id).join() === ids[4]);
  check('the next result takes it along', (await solve(page, byId(ids[5]))) && (await settles(async () => (await stored(page, fake.account.id, 'outbox')).length === 0, 9000)));
  const rounds = fake.sample.state.rounds.map((round) => round.id);
  check('every puzzle is counted by Lichess once', ids.every((id) => rounds.filter((r) => r === id).length === 1) && rounds.length === ids.length, rounds.join(' '));
  check('nothing was rated', fake.sample.state.rounds.every((round) => round.rated === false) && fake.sample.state.puzzleRating === rating);

  check('the switch stayed off: nothing in this browser says rated', await page.evaluate(() => JSON.parse(localStorage.getItem('scacchi:allenati') ?? '{}').rated !== true));
  check('one request at a time', fake.overlaps === 0 && fake.together <= 1);
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Puzzles that count on my rating', async () => {
  const plain = PUZZLES.filter((p) => !p.puzzle.themes.includes('sacrifice') && !p.puzzle.themes.some((t) => /^mate/i.test(t)) && p.puzzle.solution.length <= 4);
  const ids = [plain[0].puzzle.id, plain[1].puzzle.id];
  const rating = fake.sample.state.puzzleRating;
  const { page, seen } = await puzzlePage(ids, { rated: true });
  check('the switch is remembered', await page.evaluate(() => JSON.parse(localStorage.getItem('scacchi:allenati') ?? '{}').rated === true));
  await solve(page, byId(ids[0]));
  check('rated: it says so', await says(page, 'Conta sul tuo punteggio puzzle.'));
  check('rated: Lichess counts it', await settles(() => fake.sample.state.rounds.some((round) => round.id === ids[0] && round.rated === true) && fake.sample.state.puzzleRating === rating + 9, 8000), String(fake.sample.state.puzzleRating));
  await to(page, '#/allenati');
  check('rated: the new rating is shown', await settles(async () => (await page.locator('.today .rated').innerText()).includes(String(rating + 9))), await page.locator('.today .rated').innerText());
  await page.reload();
  await settles(() => today(page).isVisible(), 9000);
  check('rated: the switch is still on after a reload', (await page.getByRole('switch', { name: 'I puzzle contano sul mio punteggio' }).getAttribute('aria-checked')) === 'true');
  check('one request at a time', fake.overlaps === 0 && fake.together <= 1);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The labels are earned', async () => {
  const rating = fake.sample.state.puzzleRating;
  const sacrifice = PUZZLES.find((p) => p.puzzle.themes.includes('sacrifice') && p.puzzle.solution.length <= 5 && p.puzzle.rating < rating + 200);
  const mate = PUZZLES.find((p) => p.puzzle.themes.some((t) => /^mateIn/.test(t)) && !p.puzzle.themes.includes('sacrifice') && p.puzzle.rating < rating + 200);
  const plain = PUZZLES.filter((p) => !p.puzzle.themes.includes('sacrifice') && !p.puzzle.themes.some((t) => /mate/i.test(t)) && p.puzzle.solution.length <= 4 && p.puzzle.rating < rating + 200);
  const other = PUZZLES.find((p) => p.puzzle.themes.includes('sacrifice') && p !== sacrifice && !p.puzzle.themes.some((t) => /mate/i.test(t)) && p.puzzle.solution.length <= 5);
  const label = (page, name) => settles(async () => (await page.locator('.info h2.label').innerText().catch(() => '')).replace(/\s+/g, ' ').includes(name), 3000);
  const seenAll = [];

  let { page, seen } = await puzzlePage([sacrifice.puzzle.id, mate.puzzle.id, plain[0].puzzle.id, other.puzzle.id, plain[1].puzzle.id]);
  seenAll.push(seen);
  await solve(page, sacrifice);
  check('a puzzle Lichess marks as a sacrifice, at the first try: Geniale, on the last move', await label(page, 'Geniale'), await info(page));
  const props = new Set(await animatedProps(page));
  await settles(async () => (await itemOf(page)) === `p:${mate.puzzle.id}`, 9000);
  for (const prop of await animatedProps(page)) props.add(prop);
  check('a done position carries its label on the left', (await page.locator('.zone.left.run .done li .earned').count()) === 1);

  await solve(page, mate);
  check('a solution that ends with mate: Scacco matto', await label(page, 'Scacco matto'), await info(page));
  await settles(async () => (await itemOf(page)) === `p:${plain[0].puzzle.id}`, 9000);

  await solve(page, plain[0]);
  check('an ordinary puzzle at the first try: solved, and no label', (await page.locator('.info h2.label').count()) === 0 && (await says(page, 'Risolto.')));
  await settles(async () => (await itemOf(page)) === `p:${other.puzzle.id}`, 7000);

  await solve(page, other, { wrongFirst: true });
  check('a sacrifice not at the first try: no label', (await page.locator('.info h2.label').count()) === 0 && (await says(page, 'Risolto.')));
  check('everything that moved changed only transform and opacity', [...props].every((prop) => prop === 'transform' || prop === 'opacity'), [...props].join(' '));
  await page.context().close();

  // 200 points above my rating, as Lichess gives it with the batch.
  const hard = plain[4];
  ({ page, seen } = await puzzlePage([hard.puzzle.id, plain[5].puzzle.id], { rating: hard.puzzle.rating - 200 }));
  seenAll.push(seen);
  await solve(page, hard);
  check('a puzzle 200 points above my puzzle rating, at the first try: Grande mossa', await label(page, 'Grande mossa'), await info(page));
  await page.context().close();
  fake.reset();
  ({ page, seen } = await puzzlePage([plain[6].puzzle.id, plain[7].puzzle.id], { rating: plain[6].puzzle.rating - 199 }));
  seenAll.push(seen);
  await solve(page, plain[6]);
  check('199 points above: no label', (await page.locator('.info h2.label').count()) === 0 && (await says(page, 'Risolto.')));
  await page.context().close();
  fake.reset();

  // A different move that mates at once is right: the rules say so.
  let twoMates = null;
  for (const puzzle of PUZZLES) {
    const pos = puzzleStart(puzzle);
    const solution = puzzle.puzzle.solution;
    for (let i = 0; i < solution.length && !twoMates; i += 2) {
      for (const [from, dests] of pos.allDests()) {
        for (const dest of dests) {
          const uci = makeSquare(from) + makeSquare(dest);
          if (uci === solution[i].slice(0, 4) || pos.board.get(from).role === 'pawn' || pos.board.get(from).role === 'king') continue;
          const next = pos.clone();
          next.play({ from, to: dest });
          if (next.isCheckmate() && !twoMates) twoMates = { puzzle, at: i, uci };
        }
      }
      pos.play(parseUci(solution[i]));
      if (i + 1 < solution.length) pos.play(parseUci(solution[i + 1]));
    }
    if (twoMates) break;
  }
  if (twoMates) {
    ({ page, seen } = await puzzlePage([twoMates.puzzle.puzzle.id, plain[8].puzzle.id]));
    seenAll.push(seen);
    const pos = puzzleStart(twoMates.puzzle);
    for (let i = 0; i < twoMates.at; i += 2) {
      await thinking(page);
      await settles(() => agrees(page, pos), 5000);
      await playUci(page, twoMates.puzzle.puzzle.solution[i]);
      pos.play(parseUci(twoMates.puzzle.puzzle.solution[i]));
      pos.play(parseUci(twoMates.puzzle.puzzle.solution[i + 1]));
    }
    await thinking(page);
    await settles(() => agrees(page, pos), 5000);
    await playUci(page, twoMates.uci);
    check(`another move that mates at once is right (${twoMates.puzzle.puzzle.id}, ${twoMates.uci})`, await settles(async () => (await phase(page)) === 'solved', 5000), await info(page));
    check('and Lichess is told it was solved', await settles(() => postedFor(twoMates.puzzle.puzzle.id).some((entry) => entry.solutions.find((s) => s.id === twoMates.puzzle.puzzle.id).win === true), 9000));
  } else {
    console.log('  (no sample puzzle has two mating moves: covered by the unit test)');
  }
  check('no errors in the console', seenAll.every((one) => problems(one).length === 0), seenAll.flatMap((one) => problems(one)).join(' | '));
});

await group('Perfect endings', async () => {
  const { page, seen } = await start();
  await page.locator('.today .ways a', { hasText: 'Finali perfetti' }).click();
  const ending = page.locator('.zone.right.endings');
  const says_ = () => page.locator('.endings .says').innerText();
  check('it opens on the first famous position', await settles(async () => (await ending.getAttribute('data-ending')) === 'opposizione' && (await ending.getAttribute('data-status')) === 'ready', 9000));
  check('five famous positions', (await page.locator('.zone.left.endings nav').first().locator('a b').allInnerTexts()).join() === 'L’opposizione,La regola del quadrato,Lucena,Philidor,Donna contro pedone');
  // They are read from the archive, which answers a moment after the screen is there.
  check('and endings that came up in my games, each leading to its game', await settles(async () => (await page.locator('.zone.left.endings nav.games a').count()) > 0, 9000));
  const fen = '8/8/8/3k4/8/8/3PK3/8 w - - 0 1';
  const table = (f) => fake.sample.answer({ method: 'GET', host: 'tablebase', path: '/standard', query: new URLSearchParams({ fen: f }), body: '' }).json;
  const asked = fake.calls(/GET \/standard/).filter((entry) => entry.host === 'tablebase');
  check('the tablebase is asked, without the token', asked.length === 1 && asked[0].auth === false, JSON.stringify(asked.map((entry) => entry.auth)));
  const root = table(fen);
  check('what the tablebase says, in words', (await says_()).includes('Tocca al Bianco, e vince'), await says_());

  // Every square a piece can go to carries the result of that move: the category of Lichess, turned round.
  const TURNED = { loss: 'win', win: 'loss', draw: 'draw', 'cursed-win': 'draw', 'blessed-loss': 'draw', 'maybe-loss': 'win', 'maybe-win': 'loss' };
  const e2 = await point(page, 'e2');
  await page.mouse.click(e2.x, e2.y);
  await settles(async () => (await page.locator('.cb-sq[data-v]').count()) > 0);
  const marks = await page.evaluate(() => {
    const board = document.querySelector('.stage .cb');
    const box = board.getBoundingClientRect();
    const flipped = board.dataset.side === 'black';
    return Object.fromEntries(
      [...document.querySelectorAll('.cb-sq[data-v]')].map((sq) => {
        const r = sq.getBoundingClientRect();
        const col = Math.floor(((r.left + r.width / 2 - box.left) / box.width) * 8);
        const row = Math.floor(((r.top + r.height / 2 - box.top) / box.height) * 8);
        return ['abcdefgh'[flipped ? 7 - col : col] + (flipped ? row + 1 : 8 - row), sq.dataset.v];
      }),
    );
  });
  const expected = Object.fromEntries(root.moves.filter((m) => m.uci.startsWith('e2')).map((m) => [m.uci.slice(2, 4), TURNED[m.category]]));
  check('the marks are the categories of Lichess turned round: its loss is my win', JSON.stringify(Object.entries(marks).sort()) === JSON.stringify(Object.entries(expected).sort()), `${JSON.stringify(marks)} / ${JSON.stringify(expected)}`);
  check('one move wins and the others draw', Object.values(expected).filter((v) => v === 'win').length === 1 && Object.values(expected).includes('draw'));
  check('a mark is a sign, not only a colour', await page.evaluate(() => [...document.querySelectorAll('.cb-sq[data-v]')].every((sq) => ['+', '=', '−'].includes(getComputedStyle(sq, '::after').content.replace(/"/g, '')))));
  await page.screenshot({ path: `${SHOTS}/allenati-finali.png` });

  // The move that keeps the win, and the best defence answers: the first move of the tablebase.
  const winning = root.moves.find((m) => m.uci.startsWith('e2') && m.category === 'loss');
  // The king is already chosen: its square is enough.
  const target = await point(page, winning.uci.slice(2, 4));
  await page.mouse.click(target.x, target.y);
  const pos = at(fen);
  pos.play(parseUci(winning.uci));
  const reply = table(makeFen(pos.toSetup())).moves[0];
  pos.play(parseUci(reply.uci));
  check('the opponent answers with the best defence of the tablebase', await settles(async () => (await ending.getAttribute('data-turn')) === 'mine' && (await agrees(page, pos)), 8000), (await pieces(page)).join(' '));
  check('it says what my move did, by the tablebase', (await says_()).includes('tiene la vittoria'), await says_());

  // A move that throws the win away is said as it is.
  await page.getByRole('button', { name: 'Ricomincia' }).click();
  await settles(async () => agrees(page, at(fen)));
  const drawing = root.moves.find((m) => m.uci.startsWith('e2') && m.category === 'draw');
  await playUci(page, drawing.uci);
  check('a move that lets the win go: it says so', await settles(async () => (await says_()).includes('la vittoria diventa patta'), 8000), await says_());
  await settles(async () => (await ending.getAttribute('data-turn')) === 'mine' && (await ending.getAttribute('data-status')) === 'ready', 8000);
  await page.getByRole('button', { name: 'Indietro' }).click();
  check('Indietro takes my move back', await settles(async () => agrees(page, at(fen))));
  const calls = fake.calls(/GET \/standard/).length;
  await page.getByRole('button', { name: 'Ricomincia' }).isDisabled();
  await playUci(page, winning.uci);
  await settles(async () => (await ending.getAttribute('data-turn')) === 'mine' && (await agrees(page, pos)), 8000);
  check('a position already asked is not asked again', fake.calls(/GET \/standard/).length === calls, `${fake.calls(/GET \/standard/).length} / ${calls}`);

  // An ending of mine.
  await page.locator('.zone.left.endings nav.games a').first().click();
  check('an ending from my games opens and leads to its game', (await settles(async () => /^g-\w+/.test((await ending.getAttribute('data-ending')) ?? '') && ['ready', 'unknown'].includes(await ending.getAttribute('data-status')), 8000)) && (await page.locator('.endings .says a', { hasText: 'Apri la partita' }).count()) === 1, await ending.getAttribute('data-ending'));
  check('one request at a time, on the three hosts', fake.overlaps === 0 && fake.together <= 1);
  check('no errors in the console', problems(seen).filter((p) => !p.includes('404')).length === 0, problems(seen).join(' | '));
});

await group('Where the time goes', async () => {
  const { page, seen } = await start();
  await page.locator('.today .ways a', { hasText: 'Dove perdo tempo' }).click();
  const time = page.locator('.zone.right.time');
  check('three questions', (await settles(async () => (await time.getAttribute('data-time')) === 'ready', 9000)) && (await page.locator('.time .ask').allInnerTexts()).slice(0, 3).join(' | ') === 'In quale fase spendi il tempo, e in quale sbagli? | Gli errori arrivano in fretta o dopo aver pensato? | Quante partite perdi per il tempo?', (await page.locator('.time .ask').allInnerTexts()).join(' | '));
  // Counted again here from the games of the sample.
  const games = fake.sample.games.ids.map(raw).filter((game) => SLOW.includes(game.perf) && !fake.sample.state.unanalysed.includes(game.id) && game.analysis && game.clocks?.length);
  let errors = 0;
  for (const game of games) {
    const me = sideOfMe(game);
    game.analysis.forEach((entry, ply) => {
      if ((ply % 2 === 0) === (me === 'white') && entry.best && isError(game, ply)) errors++;
    });
  }
  const lost = games.filter((game) => game.winner && game.winner !== sideOfMe(game));
  const flagged = lost.filter((game) => game.status === 'outoftime');
  check(`on the analysed games only (${games.length})`, (await page.locator('.time .over').innerText()).includes(`Su ${games.length} partite analizzate.`), await page.locator('.time .over').innerText());
  const perPhase = (await page.locator('.time table .num').allInnerTexts()).map(Number);
  check(`the errors per phase are my Errori and Errori gravi on the scale of the app (${errors})`, perPhase.reduce((sum, n) => sum + n, 0) === errors, perPhase.join('+'));
  const pace = (await page.locator('.time .split').first().locator('b').allInnerTexts()).map(Number);
  check('in a hurry or after thinking: the same errors, split in two', pace[0] + pace[1] === errors, pace.join('+'));
  const losses = (await page.locator('.time .split').nth(1).locator('b').allInnerTexts()).map(Number);
  check(`losses on time by the status of Lichess (${flagged.length} of ${lost.length})`, losses[0] === flagged.length && losses[1] === lost.length, losses.join('/'));
  const shares = (await page.locator('.time table td:first-of-type .val').allInnerTexts()).map((t) => parseInt(t, 10));
  check('the time per phase adds up to everything', Math.abs(shares.reduce((sum, n) => sum + n, 0) - 100) <= 1, shares.join('+'));

  // Every number opens the moves it was counted from.
  await page.locator('.time .split button').first().click();
  check('a number opens its moves', await settles(async () => (await page.locator('.time .from nav a').count()) === pace[0]), `${await page.locator('.time .from nav a').count()} / ${pace[0]}`);
  const href = await page.locator('.time .from nav a').first().getAttribute('href');
  check('each one leads to its move in Rivedi', /^#\/rivedi\/\w{8}\/\d+$/.test(href), href);
  await page.locator('.time .split').nth(1).locator('button').nth(1).click();
  check('the losses open their games', await settles(async () => (await page.locator('.time .from nav a').count()) === lost.length));
  await page.screenshot({ path: `${SHOTS}/allenati-tempo.png` });
  await page.locator('.time .from nav a').first().click();
  check('and the game opens', await settles(async () => (await hash(page)).startsWith('#/rivedi/')), await hash(page));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Fewer than 20 analysed games', async () => {
  // Lichess has analysed only a handful.
  const analysed = fake.sample.games.ids.filter((id) => raw(id).analysis && SLOW.includes(raw(id).perf));
  fake.sample.state.unanalysed = analysed.slice(7);
  const { page, seen } = await start();
  await to(page, '#/allenati/tempo');
  check('it says how many are missing, and counts nothing', (await says(page, 'Servono 20 partite analizzate.')) && (await says(page, 'Per ora ce ne sono 7: ne mancano 13.')) && (await page.locator('.time table, .time .split').count()) === 0);
  check('and where to get them', (await page.locator('.time a', { hasText: 'Apri le partite in Rivedi' }).getAttribute('href')) === '#/rivedi');
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A token without the permissions for puzzles', async () => {
  const token = fake.issueToken(['board:play', 'challenge:read', 'challenge:write']);
  const { context, page, seen } = await openPage(browser);
  await context.addInitScript(([k, value]) => localStorage.setItem(k, value), ['scacchi:lichess', JSON.stringify({ token, me: { id: fake.account.id, username: fake.account.username, ratings: { rapid: { rating: 1512, provisional: false } } } })]);
  await page.goto(`${BASE}#/allenati`);
  await settles(() => today(page).isVisible(), 9000);
  check('old token: my errors are there all the same', await settles(async () => /5 errori nuovi\.$/.test((await how(page)).trim()), 9000), await how(page));
  check('old token: one line says what the permission is for, and offers to log in again', (await says(page, 'Per i puzzle di Lichess serve un permesso in più: leggere i tuoi puzzle e registrarne i risultati.')) && (await page.getByRole('button', { name: 'Accedi di nuovo' }).count()) === 1);
  check('old token: no puzzle is asked to Lichess', fake.calls(/\/api\/puzzle\//).length === 0);
  check('old token: the switch for the rating is not there', (await page.getByRole('switch', { name: 'I puzzle contano sul mio punteggio' }).count()) === 0);
  await page.locator('.today .b.main').click();
  await thinking(page);
  check('old token: the session is my errors only', (await page.locator('.zone.left.run .ticks li').count()) === 5 && (await itemOf(page)).startsWith('e:'));
  await to(page, '#/allenati/finali');
  check('old token: the endings work, they need no permission', await settles(async () => (await page.locator('.zone.right.endings').getAttribute('data-status')) === 'ready', 9000));
  await to(page, '#/allenati');
  await settles(() => today(page).isVisible());
  const before = fake.authorizeRequests.length;
  await page.getByRole('button', { name: 'Accedi di nuovo' }).click();
  check('old token: logging in again asks for the puzzle permissions, and then puzzles arrive', (await settles(() => fake.authorizeRequests.length === before + 1 && /puzzle:read/.test(fake.authorizeRequests.at(-1).scope) && /puzzle:write/.test(fake.authorizeRequests.at(-1).scope), 8000)) && (await settles(() => fake.calls(/GET \/api\/puzzle\/batch\//).length === 1, 12_000)), fake.authorizeRequests.at(-1)?.scope);
  check('no errors of the app in the console', problems(seen).filter((p) => !p.includes('403')).length === 0, problems(seen).join(' | '));
});

await group('A game begins while I train', async () => {
  const { page, seen } = await start();
  await to(page, '#/allenati/sessione');
  await thinking(page);
  const item = await itemOf(page);
  const g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  check('a game begins: it takes the screen', await settles(async () => (await hash(page)) === '#/gioca' && (await page.locator(`[data-game="${g.id}"]`).count()) === 1, 8000), await hash(page));
  check('a game begins: the exercise is gone', await settles(async () => (await page.locator('.zone.run, .zone.today').count()) === 0));
  const mark = fake.log.length;
  await page.keyboard.press('3');
  check('during a game: Allenati is a quiet screen', (await says(page, 'Torna disponibile a fine partita')) && (await page.locator('.zone.run, .zone.today, .zone.endings, .zone.time').count()) === 0);
  await page.screenshot({ path: `${SHOTS}/allenati-chiusa.png` });
  for (const where of ['#/allenati/sessione', '#/allenati/puzzle', '#/allenati/finali/lucena', '#/allenati/tempo']) {
    await to(page, where);
    await sleep(500);
    check(`during a game: ${where} does not open`, (await page.locator('.zone.run, .zone.endings, .zone.time').count()) === 0 && (await says(page, 'Torna disponibile a fine partita')));
  }
  check('during a game: no puzzle, no tablebase, no games are asked', fake.log.slice(mark).every((entry) => !/puzzle|standard|games\/user|game\/export/.test(entry.path)), fake.log.slice(mark).map((entry) => entry.path).join(' '));
  await page.getByRole('link', { name: 'Torna alla partita' }).click();
  await settles(async () => (await page.locator(`[data-game="${g.id}"]`).count()) === 1);
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await to(page, '#/allenati/sessione');
  check('after the game: the run goes on from where it was', (await thinking(page)) && (await itemOf(page)) === item, await itemOf(page));

  // A game by correspondence, started on the site: the tablebase closes, the rest stays.
  const corr = fake.startGame({ color: 'black', speed: 'correspondence', source: 'friend', moves: [] });
  await sleep(800);
  check('correspondence only: no game takes the screen, and my errors stay open', (await hash(page)) === '#/allenati/sessione' && ['think', 'wrong', 'lead'].includes(await phase(page)), await hash(page));
  const tb = fake.calls(/GET \/standard/).length;
  await to(page, '#/allenati/finali/lucena');
  check('correspondence only: the endings are closed, for every position', (await says(page, 'Hai una partita per corrispondenza in corso')) && (await settles(async () => (await page.locator('.zone.right.endings').getAttribute('data-status')) === 'closed')));
  await sleep(500);
  check('correspondence only: the tablebase is not asked', fake.calls(/GET \/standard/).length === tb);
  await to(page, '#/allenati');
  check('correspondence only: the way in says it', await settles(async () => (await way(page, 'Finali perfetti')).includes('chiusi finché giochi per corrispondenza'), 5000));
  void corr;
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('429 and no network in Allenati', async () => {
  // The first access, and Lichess says "too many requests" to the first thing asked, the games
  // (they are asked at login now): everything waits a minute, puzzles and tablebase included.
  fake.once(/GET \/api\/games\/user\//, { status: 429 });
  fake.keepAlive = 100;
  const { page, seen, context } = await openPage(browser);
  await page.clock.install();
  await login(page, fake, BASE);
  // The games are read behind whatever I look at, and give way to it: Allenati is opened once
  // Lichess has answered them, or its «too many requests» would go to a request already let go.
  await settles(() => fake.log.some((entry) => /^\/api\/games\/user\//.test(entry.path) && entry.status === 429), 8000);
  await page.keyboard.press('3');
  await settles(() => today(page).isVisible(), 9000);
  check('429: it says Lichess asks for a minute, and what happens then', await says(page, 'Troppe richieste: Lichess chiede una pausa di un minuto. Poi leggo le tue partite, da solo.'), await proposal(page).innerText());
  check('429: the puzzles say it too', (await way(page, 'Puzzle di Lichess')).includes('Lichess chiede una pausa di un minuto'), await way(page, 'Puzzle di Lichess'));
  check('429: meanwhile I can play', (await page.locator('.today .b.main').innerText()).trim() === 'Gioca');
  await page.screenshot({ path: `${SHOTS}/allenati-429.png` });
  const plain = () => fake.log.filter((entry) => !/stream/.test(entry.path)).length;
  const before = plain();
  await to(page, '#/allenati/puzzle');
  check('429: the run of puzzles says why it is empty', (await says(page, 'Una pausa di un minuto.')) && (await says(page, 'Troppe richieste: Lichess chiede di aspettare.')), await page.locator('.zone.right').last().innerText());
  await to(page, '#/allenati/finali/lucena');
  check('429: the tablebase waits too, and says so', await says(page, 'Troppe richieste: Lichess chiede di aspettare.'), await page.locator('.endings .says').innerText());
  await to(page, '#/allenati');
  // The clock of the page also runs by itself while the checks above wait: 45 seconds more are still inside the minute.
  await pass(page, 45_000);
  check('429: nothing at all is asked for a minute', plain() === before, fake.log.filter((entry) => !/stream/.test(entry.path)).slice(before).map((entry) => `${entry.method} ${entry.host}${entry.path}`).join(' '));
  await pass(page, 20_000);
  check('429: then the games arrive by themselves, and the puzzles after them', await settles(async () => /5 errori nuovi, 10 puzzle di Lichess/.test(await how(page).catch(() => '')), 12_000), await proposal(page).innerText());
  check('429: one request at a time, also when it starts again', fake.overlaps === 0 && fake.together <= 1);

  // Without network: my errors are in this browser.
  await to(page, '#/allenati/errori');
  await thinking(page);
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  const id = (await itemOf(page)).slice(2);
  const row = (await stored(page, fake.account.id, 'exercises')).find((candidate) => candidate.id === id);
  await playUci(page, row.best);
  await pass(page, 4000);
  check('offline: an error of mine is solved and remembered', (await settles(async () => (await itemOf(page)) !== `e:${id}`, 7000)) && (await settles(async () => (await stored(page, fake.account.id, 'exercises')).find((candidate) => candidate.id === id).tries === 1)));
  await to(page, '#/allenati/finali/philidor');
  check('offline: the tablebase says it does not answer, with one button to try again', (await says(page, 'La tablebase non risponde.')) && (await page.getByRole('button', { name: 'Riprova' }).count()) === 1, await page.locator('.endings .says').innerText());
  const tries = fake.calls(/GET \/standard/).length;
  await pass(page, 20_000);
  check('offline: no burst of requests', fake.calls(/GET \/standard/).length === tries);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.getByRole('button', { name: 'Riprova' }).click();
  check('online again: Riprova asks and the tablebase answers', await settles(async () => (await page.locator('.zone.right.endings').getAttribute('data-status')) === 'ready', 9000));
  check('one request at a time', fake.overlaps === 0 && fake.together <= 1);
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Allenati in the demo, without an account', async () => {
  const { page, seen } = await openPage(browser);
  await page.goto(`${BASE}?demo#/allenati`);
  await settles(() => today(page).isVisible(), 9000);
  check('demo: the session of today is there', /15\s+posizioni/.test(await proposal(page).innerText()), (await proposal(page).innerText()).slice(0, 80));
  check('demo: it says the puzzle numbers are an example', await says(page, 'Nella demo sono numeri d’esempio.'));
  await page.locator('.today .b.main').click();
  await thinking(page);
  const id = (await itemOf(page)).slice(2);
  const row = (await stored(page, 'demo', 'exercises')).find((candidate) => candidate.id === id);
  await playUci(page, row.best);
  check('demo: an exercise is solved', await settles(async () => (await itemOf(page)) !== `e:${id}`, 7000));
  await to(page, '#/allenati/puzzle');
  await settles(async () => (await itemOf(page))?.startsWith('p:'), 9000);
  const puzzle = byId((await itemOf(page)).slice(2));
  check('demo: a puzzle is solved', await solve(page, puzzle));
  await to(page, '#/allenati/finali/lucena');
  check('demo: the tablebase answers for the recorded positions', await settles(async () => (await page.locator('.zone.right.endings').getAttribute('data-status')) === 'ready', 9000));
  await to(page, '#/allenati/tempo');
  check('demo: where the time goes', await settles(async () => (await page.locator('.zone.right.time').getAttribute('data-time')) === 'ready', 9000));
  check('demo: nothing left the browser', seen.requests.every((url) => url.startsWith(BASE) || url.startsWith('data:') || url.startsWith('blob:')), seen.requests.filter((url) => !url.startsWith(BASE)).slice(0, 3).join(' '));
  check('demo: the fake Lichess was never asked', fake.log.length === 0, String(fake.log.length));
  check('demo: no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Sizes', async () => {
  for (const [w, h] of SIZES) {
    const { page, seen, context } = await openPage(browser, { viewport: { width: w, height: h } });
    await page.goto(`${BASE}?demo#/allenati`);
    await settles(() => today(page).isVisible(), 9000);
    await settles(async () => (await page.locator('.today').getAttribute('data-puzzles')) === 'ready', 9000);
    await sleep(700);
    reportLayout('today', w, h, await measureLayout(page));
    const wide = w / h > 1.5;
    if (wide) check(`today ${w}×${h}: everything on one screen`, await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
    const shot = [2560, 1720, 1366, 390].includes(w) && [1080, 768, 844].includes(h);
    if (shot) await page.screenshot({ path: `${SHOTS}/allenati-oggi-${w}x${h}.png`, fullPage: w < 500 });

    await to(page, '#/allenati/sessione');
    await thinking(page);
    await sleep(700);
    reportLayout('run', w, h, await measureLayout(page));
    if (wide) check(`run ${w}×${h}: everything on one screen`, await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
    await page.locator('.info .quiet', { hasText: 'Mostrami la mossa' }).click();
    await settles(async () => (await phase(page)) === 'shown');
    await sleep(500);
    reportLayout('run, shown', w, h, await measureLayout(page));
    if (shot) await page.screenshot({ path: `${SHOTS}/allenati-esercizio-${w}x${h}.png`, fullPage: w < 500 });
    await forward(page).click();
    await sleep(180);
    const props = await animatedProps(page);
    check(`run ${w}×${h}: the row moves on with transform and opacity only`, props.every((prop) => prop === 'transform' || prop === 'opacity'), props.join(' '));
    await thinking(page);
    await sleep(700);
    reportLayout('run, second', w, h, await measureLayout(page));

    await to(page, '#/allenati/finali');
    await settles(async () => (await page.locator('.zone.right.endings').getAttribute('data-status')) === 'ready', 9000);
    await sleep(700);
    reportLayout('endings', w, h, await measureLayout(page));
    if (shot) await page.screenshot({ path: `${SHOTS}/allenati-finali-${w}x${h}.png`, fullPage: w < 500 });

    await to(page, '#/allenati/tempo');
    await settles(async () => (await page.locator('.zone.right.time').getAttribute('data-time')) === 'ready', 9000);
    // The board travels to the left and the zones of the endings fade away: measured when both are done.
    await sleep(1000);
    reportLayout('time', w, h, await measureLayout(page));
    await page.locator('.time .split button').first().click();
    await sleep(700);
    reportLayout('time, a number opened', w, h, await measureLayout(page));
    if (wide && h >= 1000) check(`time ${w}×${h}: everything on one screen`, await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
    if (shot) await page.screenshot({ path: `${SHOTS}/allenati-tempo-${w}x${h}.png`, fullPage: w < 500 });
    check(`${w}×${h}: no errors in the console`, problems(seen).length === 0, problems(seen).join(' | '));
    await context.close();
  }
});

await browser.close();
await app.close();
await fake.close();

console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
