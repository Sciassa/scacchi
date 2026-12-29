/**
 * The circle that joins the sections: I play, I review, I train, I play
 * again. And what goes with it: the games that arrive by themselves, the
 * search that finds games, opponents and openings, the mark of the exercises
 * that are due, my data in a file.
 * The production build, with its Content-Security-Policy; no account.
 *
 *   npm run build && node e2e/cerchio.mjs [filter]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import { makeUci, parseUci } from 'chessops/util';

import { startFakeLichess } from './fake-lichess.mjs';
import { check, clickMove, failed, grouping, launch, login, openPage, pieces, piecesOf, problems, ROOT, says, settles, SHOTS, sleep, startApp } from './harness.mjs';

const fake = await startFakeLichess();
const app = await startApp(4186);
const BASE = app.base;
const browser = await launch(fake);
const group = grouping(browser, fake);

const SLOW = ['rapid', 'classical'];
const PROMOTION = { q: 'Donna', r: 'Torre', b: 'Alfiere', n: 'Cavallo' };
const hash = (page) => page.evaluate(() => location.hash);
const to = (page, where) => page.evaluate((h) => (location.hash = h), where);
const gameCalls = () => fake.calls(/GET \/api\/games\/user\//);
const onTable = (page, g) => settles(() => page.locator(`.zone.mine[data-game="${g.id}"]`).isVisible(), 6000);
const run = (page) => page.locator('.zone.right.run');
const phase = (page) => run(page).getAttribute('data-phase');
const itemOf = (page) => run(page).getAttribute('data-item');
const thinking = (page, ms = 9000) => settles(async () => ['think', 'wrong'].includes(await phase(page)), ms);
const forward = (page) => page.locator('.zone.right.run .info .b.main');
const options = (page) => page.locator('dialog[open] [role=option]');
const optionTexts = async (page) => (await options(page).allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
const notice = (page) => page.locator('.notice').innerText().catch(() => '');
const dueMark = (page) => page.locator('nav a[href="#/allenati"]');

/** What a store of the archive holds. */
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

/** A legal move that is not the one asked for, gives no mate and needs no choice of piece. */
/** A move that is refused for certain, whatever the engine thinks: the one I played in the game. */
function refused(exercise) {
  const uci = makeUci(parseSan(Chess.fromSetup(parseFen(exercise.fen).unwrap()).unwrap(), exercise.played));
  return uci.length === 4 ? uci : otherMove(exercise.fen, [exercise.best]);
}

function otherMove(fen, not) {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  for (const [from, dests] of pos.allDests()) {
    for (const dest of dests) {
      const uci = makeUci({ from, to: dest });
      const piece = pos.board.get(from);
      if (not.includes(uci) || (piece.role === 'pawn' && (dest >> 3 === 0 || dest >> 3 === 7)) || piece.role === 'king') continue;
      const next = pos.clone();
      next.play({ from, to: dest });
      if (!next.isCheckmate()) return uci;
    }
  }
  throw new Error(`No other move in ${fen}`);
}

async function openSearch(page) {
  await page.keyboard.press('Control+k');
  await page.locator('dialog[open] input:focus').waitFor();
}
/** Types in the search and waits for the list to follow. */
async function search(page, text) {
  await page.locator('dialog[open] input').fill(text);
  await sleep(150);
}
const choose = (page, text) => options(page).filter({ hasText: text }).first().click();

/**
 * Plays a move of mine with two clicks, once the table says it is my turn and the board takes
 * moves: a click that arrives before is lost, and the game would go on without it.
 */
async function myMove(page, g, uci) {
  const before = g.moves.length;
  const ready = async () => (await page.locator(`.zone.mine.go[data-game="${g.id}"]`).isVisible()) && (await page.locator('.stage .cb.cb-live-input').count()) === 1;
  if (!(await settles(ready, 8000))) throw new Error(`the table was not ready for ${uci}`);
  await clickMove(page, uci.slice(0, 2), uci.slice(2, 4));
  if (!(await settles(() => g.moves.length === before + 1, 8000))) throw new Error(`our move ${uci} did not reach Lichess (moves: ${g.moves.join(' ')})`);
}

/** A short game against somebody, won because they resign. */
async function playShortGame(page, { resign = true } = {}) {
  await page.getByRole('button', { name: 'Cerca avversario' }).click();
  if (!(await settles(() => fake.seeks.size === 1, 6000))) throw new Error('the seek did not reach Lichess');
  const g = fake.pair({ color: 'white' });
  if (!(await onTable(page, g))) throw new Error('the game did not open');
  await myMove(page, g, 'e2e4');
  fake.move(g.id, 'e7e5');
  if (!(await settles(async () => (await page.locator('.moves .mv').count()) === 2, 8000))) throw new Error('the answer e7e5 did not show');
  await myMove(page, g, 'g1f3');
  if (resign) {
    fake.opponent(g.id).resign();
    await settles(() => page.locator('.result').isVisible(), 6000);
  }
  return g;
}

/* ------------------------------------------------------------------ */

await group('I play, I review, I train, I play again', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  const g = await playShortGame(page);

  // The game is over: looking at it again comes first.
  const review = page.locator('.zone.mine .next a.b.main');
  check('end of the game: the main action is "Rivedi"', await settles(async () => (await review.innerText().catch(() => '')).trim() === 'Rivedi'), await page.locator('.zone.mine .next').innerText().catch(() => ''));
  check('it leads to this game', (await review.getAttribute('href')) === `#/rivedi/${g.id}`);
  const again = page.getByRole('button', { name: 'Un’altra 10+0' });
  check('"Un’altra 10+0" stays beside it, and is not the main action', (await again.isVisible()) && !(await again.evaluate((el) => el.classList.contains('main'))));
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.zone.mine .next > *')].map((el) => el.getBoundingClientRect()).map((r) => ({ top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left) })));
  check('the two are on one line, "Rivedi" first', boxes.length === 2 && boxes[0].left < boxes[1].left && boxes[0].top < boxes[1].bottom && boxes[1].top < boxes[0].bottom, JSON.stringify(boxes));
  await sleep(600);
  await page.screenshot({ path: `${SHOTS}/cerchio-fine-partita.png` });

  await review.click();
  check('one gesture: the game is in Rivedi', (await settles(async () => (await hash(page)) === `#/rivedi/${g.id}`)) && (await settles(() => page.locator(`[data-review="${g.id}"][data-ready="true"]`).isVisible(), 9000)));
  check('it is analysed here, by itself: nothing to press, no other window', (await settles(async () => /Stockfish analizza la partita|La tua precisione|Troppo breve/.test(await page.locator('.zone.left.review .words').innerText().catch(() => '')), 20_000)) && page.context().pages().length === 1 && (await page.getByText('Analizza su Lichess').count()) === 0, await page.locator('.zone.left.review .words').innerText().catch(() => ''));
  check('the game just played reached the archive by itself', await settles(async () => (await stored(page, fake.account.id, 'games')).some((game) => game.id === g.id), 9000));

  // A game Lichess has analysed, with errors of mine: the end of its review leads to training them.
  await settles(async () => (await stored(page, fake.account.id, 'exercises')).length > 0, 9000);
  const exercises = await stored(page, fake.account.id, 'exercises');
  const count = {};
  for (const row of exercises) count[row.gameId] = (count[row.gameId] ?? 0) + 1;
  const [id, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  await to(page, `#/rivedi/${id}`);
  await settles(() => page.locator(`[data-review="${id}"][data-ready="true"]`).isVisible(), 9000);
  const main = page.locator('.zone.left.review .actions .main');
  for (let i = 0; i < 6 && /momento/.test(await main.innerText()); i++) {
    const before = await page.locator('.zone.left.review').getAttribute('data-ply');
    await main.click();
    await settles(async () => (await page.locator('.zone.left.review').getAttribute('data-ply')) !== before);
  }
  const wanted = n === 1 ? 'Allena questo errore' : `Allena questi ${n} errori`;
  check(`end of the review: "${wanted}"`, await settles(async () => (await main.innerText()).trim() === wanted), await main.innerText());
  check('the number is the number of my errors of this game that are exercises', Number(await main.getAttribute('data-train')) === n);
  await sleep(500);
  await page.screenshot({ path: `${SHOTS}/cerchio-fine-revisione.png` });
  await main.click();
  check('one gesture: Allenati, on the errors of that game', (await settles(async () => (await hash(page)) === `#/allenati/errori/${id}`)) && (await thinking(page)));

  const done = [];
  for (let i = 0; i < n; i++) {
    await thinking(page);
    const item = (await itemOf(page)).slice(2);
    const row = exercises.find((candidate) => candidate.id === item);
    done.push(row);
    await playUci(page, row.best);
    await settles(async () => (await itemOf(page)) !== `e:${row.id}` || (await phase(page)) === 'finished', 8000);
  }
  check('the run holds exactly the errors of that game', done.every((row) => row?.gameId === id) && new Set(done.map((row) => row.id)).size === n, done.map((row) => row?.gameId).join(' '));
  check('end of the session: a sentence, never a mark', await settles(async () => new RegExp(`^${n} su ${n}\\.`).test((await page.locator('.zone.right.run .info .big').innerText().catch(() => '')).trim()), 8000), await page.locator('.zone.right.run .info').innerText().catch(() => ''));
  check('it says which errors these were', await says(page, 'Gli errori di questa partita'));
  check('then the main action is "Gioca"', (await forward(page).innerText()).trim() === 'Gioca' && (await forward(page).getAttribute('href')) === '#/gioca');
  await forward(page).click();
  check('one gesture: Gioca, ready for the next game', (await settles(async () => (await hash(page)) === '#/gioca')) && (await settles(() => page.getByRole('button', { name: 'Un’altra 10+0' }).or(page.getByRole('button', { name: 'Cerca avversario' })).first().isVisible())));
  check('one request at a time, all the way', fake.together === 1, fake.whichTogether.slice(0, 3).join(' | '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

const PUZZLES = JSON.parse(readFileSync(join(ROOT, 'src/demo/sample/puzzles.json'), 'utf8'));
/** The columns of the summary say their points, and offer their exercise, only when the engine has nothing more to add. */
const settledSummary = (page, ms = 180_000) => settles(async () => (await page.locator('.phases[data-settled="true"]').count()) === 1, ms);
const column = (page, name) => page.locator(`section.phase[data-phase="${name}"]`);
/** Plays the solution of a puzzle of Lichess, move by move, waiting for each answer. */
async function solvePuzzle(page, puzzle) {
  const pos = Chess.default();
  for (const san of puzzle.game.pgn.split(' ')) pos.play(parseSan(pos, san));
  const solution = puzzle.puzzle.solution;
  for (let i = 0; i < solution.length; i += 2) {
    await thinking(page);
    await settles(async () => (await pieces(page)).join() === piecesOf(pos).join(), 5000);
    await playUci(page, solution[i]);
    pos.play(parseUci(solution[i]));
    if (i + 1 < solution.length) pos.play(parseUci(solution[i + 1]));
  }
}

await group('The summary by phase: one exercise for each, and back to the summary', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  await settles(async () => (await stored(page, fake.account.id, 'exercises')).length > 0, 9000);
  const exercises = await stored(page, fake.account.id, 'exercises');

  // A game with errors of mine in the middlegame, and none in an endgame it never reached.
  const id = 'demo0002';
  const game = fake.sample.games.raw(id);
  const inMiddle = exercises.filter((row) => row.gameId === id && row.ply >= game.division.middle && row.ply < (game.division.end ?? Infinity));
  const n = inMiddle.length;
  await to(page, `#/rivedi/${id}`);
  await settles(() => page.locator(`[data-review="${id}"][data-ready="true"]`).isVisible(), 9000);
  check('the summary says how it went, phase by phase', (await settledSummary(page)) && (await says(page, 'Com’è andata, fase per fase')));
  const errors = column(page, 'middlegame').locator('[data-exercise]');
  const wanted = n === 1 ? 'Allena questo errore' : `Allena questi ${n} errori`;
  check(`the middlegame offers its own errors, and only those: "${wanted}"`, n > 1 && (await errors.count()) === 1 && (await errors.innerText()).trim() === wanted && (await errors.getAttribute('href')) === `#/allenati/errori/${id}/mediogioco`, `${await errors.innerText().catch(() => '')} ${await errors.getAttribute('href').catch(() => '')}`);
  const opening = column(page, 'opening').locator('[data-exercise]');
  check('the opening offers to go over the opening: the way to learn it, from the position where its name ends', (await opening.count()) === 1 && (await opening.innerText()).trim() === 'Ripassa l’apertura' && (await opening.getAttribute('href')).startsWith('#/aperture/impara/bianco/e2e4-'), await opening.getAttribute('href').catch(() => ''));
  check('a phase that was never reached says so, and offers nothing', /non ci siete arrivati/.test(await column(page, 'endgame').innerText()) && (await column(page, 'endgame').locator('[data-exercise], .points').count()) === 0, await column(page, 'endgame').innerText());
  check('one exercise for each phase at most', (await page.locator('section.phase[data-phase]').evaluateAll((list) => list.map((el) => el.querySelectorAll('[data-exercise]').length))).every((count) => count <= 1));
  // An error of a column is a way to its move.
  const moment = column(page, 'middlegame').locator('[data-moment]').first();
  const ply = Number(await moment.getAttribute('data-moment'));
  await moment.click();
  check('an error of a column leads to its move', await settles(async () => (await hash(page)) === `#/rivedi/${id}/${ply + 1}`), await hash(page));
  await page.keyboard.press('Home');
  await settles(async () => (await hash(page)) === `#/rivedi/${id}`);
  await page.screenshot({ path: `${SHOTS}/cerchio-riepilogo.png` });

  await errors.click();
  check('one gesture: Allenati, on the errors of that phase of that game', (await settles(async () => (await hash(page)) === `#/allenati/errori/${id}/mediogioco`)) && (await thinking(page)));
  const done = [];
  for (let i = 0; i < n; i++) {
    await thinking(page);
    const item = (await itemOf(page)).slice(2);
    const row = exercises.find((candidate) => candidate.id === item);
    done.push(row);
    await playUci(page, row.best);
    await settles(async () => (await itemOf(page)) !== `e:${row.id}` || (await phase(page)) === 'finished', 8000);
  }
  check('the run holds exactly the errors of that phase', (await settles(async () => (await phase(page)) === 'finished', 8000)) && new Set(done.map((row) => row?.id)).size === n && done.every((row) => inMiddle.includes(row)), done.map((row) => `${row?.gameId}/${row?.ply}`).join(' '));
  check('it says which errors these were', await says(page, 'Gli errori del mediogioco'), await run(page).innerText());
  check('then the main action goes back to the summary', (await forward(page).innerText()).trim() === 'Torna al riepilogo' && (await forward(page).getAttribute('href')) === `#/rivedi/${id}`, await forward(page).innerText());
  await forward(page).click();
  check('back on the summary', (await settles(async () => (await hash(page)) === `#/rivedi/${id}`)) && (await settledSummary(page, 20_000)));
  const said = await column(page, 'middlegame').locator('[data-done]').innerText().catch(() => '');
  check('the summary shows they were done, and when they come back', new RegExp(`^${n} errori allenati: tornano domani\\.$`).test(said.trim()) && (await column(page, 'middlegame').locator('[data-exercise]').count()) === 0, said);
  check('the other phases still offer theirs', (await column(page, 'opening').locator('[data-exercise]').count()) === 1);

  // A phase with a low accuracy and no error to train: puzzles of Lichess on that phase.
  const other = ['demo0020', 'demo0032', 'demo0013'].find((candidate) => !fake.sample.state.unanalysed.includes(candidate));
  await to(page, `#/rivedi/${other}`);
  await settles(() => page.locator(`[data-review="${other}"][data-ready="true"]`).isVisible(), 9000);
  await settledSummary(page);
  const puzzles = page.locator('[data-exercise="puzzles"]');
  const theme = (await puzzles.count()) === 1 ? ((await puzzles.getAttribute('href')).includes('/mediogioco/') ? 'middlegame' : 'endgame') : '';
  const word = theme === 'endgame' ? 'finale' : 'mediogioco';
  check('a phase without errors to train and with a low accuracy offers puzzles on that phase', theme !== '' && (await puzzles.innerText()).trim() === `Puzzle sul ${word}` && (await puzzles.getAttribute('href')) === `#/allenati/puzzle/${word}/${other}`, `${other} ${await page.locator('.zone.right.review').innerText()}`);
  await puzzles.click();
  check('one gesture: the puzzles of Lichess on that phase', (await settles(async () => (await hash(page)) === `#/allenati/puzzle/${word}/${other}`)) && (await thinking(page)), await hash(page));
  const asked = fake.calls(new RegExp(`GET /api/puzzle/batch/${theme}`));
  check('Lichess was asked for that theme, a few puzzles', asked.length === 1 && /nb=5\b/.test(asked[0].query), JSON.stringify(asked.map((entry) => [entry.path, entry.query])));
  let solved = 0;
  for (let i = 0; i < 5 && (await phase(page)) !== 'finished'; i++) {
    await thinking(page);
    const item = await itemOf(page);
    const puzzle = PUZZLES.find((candidate) => `p:${candidate.puzzle.id}` === item);
    if (!puzzle?.puzzle.themes.includes(theme)) break;
    await solvePuzzle(page, puzzle);
    await settles(async () => (await itemOf(page)) !== item || (await phase(page)) === 'finished', 9000);
    solved++;
  }
  check('five puzzles of that phase, and the run ends', solved === 5 && (await settles(async () => (await phase(page)) === 'finished', 8000)), `${solved} ${await phase(page)}`);
  check('it says what they were', await says(page, `Puzzle di Lichess sul ${word}`), await run(page).innerText());
  await forward(page).click();
  check('back on the summary of that game', (await settles(async () => (await hash(page)) === `#/rivedi/${other}`)) && (await settledSummary(page, 20_000)));
  const told = await page.locator(`[data-done="${theme}"]`).innerText().catch(() => '');
  check('the summary shows the puzzles were done', /^Puzzle fatti: 5 su 5 al primo colpo\.$/.test(told.trim()) && (await page.locator('[data-exercise="puzzles"]').count()) === 0, told);
  check('one request at a time, all the way', fake.together === 1, fake.whichTogether.slice(0, 3).join(' | '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A game that never began has nothing to review', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  await page.getByRole('button', { name: 'Cerca avversario' }).click();
  await settles(() => fake.seeks.size === 1, 6000);
  const g = fake.pair({ color: 'white' });
  await onTable(page, g);
  await page.getByRole('button', { name: 'Annulla partita' }).click();
  await settles(() => page.locator('.result').isVisible(), 6000);
  check('aborted: no "Rivedi"', (await page.locator('.zone.mine .next a').count()) === 0);
  const again = page.getByRole('button', { name: 'Un’altra 10+0' });
  check('aborted: "Un’altra 10+0" is the main action', (await again.isVisible()) && (await again.evaluate((el) => el.classList.contains('main'))));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The games arrive by themselves, and playing does not wait for them', async () => {
  // Fewer than the 300 the archive keeps, so that the one just played is one more.
  fake.useSample({ games: 200 });
  fake.gamesPerSecond = 60;
  const slow = fake.sample.games.all().filter((game) => SLOW.includes(game.perf)).length;
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  check('first access: the import starts by itself, without opening Rivedi', (await settles(() => gameCalls().length >= 1, 5000)) && (await hash(page)) === '#/gioca');
  // The download is on its way: I look for an opponent at once.
  const at = Date.now();
  await page.getByRole('button', { name: 'Cerca avversario' }).click();
  check('a seek leaves at once, while the games are still arriving', await settles(() => fake.seeks.size === 1, 2500), `${Date.now() - at} ms`);
  check('the download had not finished', (await stored(page, fake.account.id, 'games')).length < slow, String((await stored(page, fake.account.id, 'games')).length));
  const g = fake.pair({ color: 'white' });
  check('the game opens', await onTable(page, g));
  await clickMove(page, 'e2', 'e4');
  await settles(() => g.moves.length === 1, 8000);
  fake.move(g.id, 'e7e5');
  await settles(async () => (await page.locator('.moves .mv').count()) === 2, 8000);
  const before = gameCalls().length;
  const had = (await stored(page, fake.account.id, 'games')).length;
  // Longer than the wait after an interruption: nothing may start again while I play.
  await sleep(7000);
  check('during the game no request for games leaves', gameCalls().length === before, `${gameCalls().length - before} more`);
  check('and nothing more is stored', (await stored(page, fake.account.id, 'games')).length === had);
  check('nothing asks for a problem to be shown', !(await page.getByText('Riprova').count()));
  await clickMove(page, 'g1', 'f3');
  await settles(() => g.moves.length === 3, 8000);
  fake.opponent(g.id).resign();
  await settles(() => page.locator('.result').isVisible(), 6000);
  check('after the game the import goes on by itself', await settles(() => gameCalls().length > before, 9000));
  const all = () => stored(page, fake.account.id, 'games');
  check(`every game arrives, with the one just played (${slow + 1})`, await settles(async () => (await all()).length === slow + 1, 40_000), String((await all()).length));
  const ids = (await all()).map((game) => game.id);
  check('no game twice', new Set(ids).size === ids.length && ids.includes(g.id));
  check('one request at a time, all the way', fake.together === 1, fake.whichTogether.slice(0, 3).join(' | '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Ctrl+K finds games, opponents, openings and sections', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  const slow = fake.sample.games.all().filter((game) => SLOW.includes(game.perf));
  await settles(async () => (await stored(page, fake.account.id, 'games')).length >= slow.length, 15_000);
  const opponentOf = (game) => (game.players.white.user.id === '@me' ? game.players.black.user : game.players.white.user);
  const first = slow[0];
  const them = opponentOf(first);
  const withThem = slow.filter((game) => opponentOf(game).id === them.id);

  await openSearch(page);
  const base = await optionTexts(page);
  check('before typing: the sections and the commands, nothing else', base.some((text) => text.includes('Vai a Rivedi')) && !base.some((text) => /Partita ·|Avversario ·|Apertura ·/.test(text)), base.slice(0, 4).join(' | '));
  check('a line says what else can be found', await says(page, 'Scrivi per trovare anche partite, avversari e aperture.'));
  check('the keys 1 to 6 are written beside the six sections', ['Gioca', 'Rivedi', 'Allenati', 'Aperture', 'Osserva', 'Aspetto'].every((name, i) => base.some((text) => text.includes(`Vai a ${name}`) && text.includes(String(i + 1)))), base.slice(0, 6).join(' | '));

  await search(page, them.name);
  let found = await optionTexts(page);
  check('an opponent: "Sfida", with how many games we played', found.some((text) => text.includes(`Sfida ${them.name}`) && text.includes(`Avversario · ${withThem.length === 1 ? '1 partita' : `${withThem.length} partite`}`)), found.join(' | '));
  check('and the games against them', found.filter((text) => text.includes('Partita ·') && text.includes(them.name)).length === Math.min(6, withThem.length), found.join(' | '));
  await sleep(300);
  await page.screenshot({ path: `${SHOTS}/cerchio-cerca.png` });
  await choose(page, 'Partita ·');
  check('a game: it opens in Rivedi', (await settles(async () => (await hash(page)) === `#/rivedi/${withThem[0].id}`)) && (await settles(() => page.locator(`[data-review="${withThem[0].id}"][data-ready="true"]`).isVisible(), 9000)), await hash(page));

  await openSearch(page);
  await search(page, them.name);
  await choose(page, `Sfida ${them.name}`);
  check('an opponent: Gioca, with the challenge ready and not yet sent', (await settles(async () => (await hash(page)) === '#/gioca')) && (await settles(async () => (await page.locator('input.friend').inputValue().catch(() => '')) === them.name)) && fake.challenges.size === 0, await page.locator('input.friend').inputValue().catch(() => 'no field'));

  const opened = slow.find((game) => game.opening);
  const sameOpening = slow.filter((game) => game.opening?.name === opened.opening.name);
  await openSearch(page);
  await search(page, opened.opening.name);
  found = await optionTexts(page);
  check('an opening, found by the name Lichess gives it, with how many games', found.some((text) => text.includes(`Apertura · ${sameOpening.length === 1 ? '1 partita' : `${sameOpening.length} partite`}`)), found.join(' | '));
  await choose(page, 'Apertura ·');
  const pos = Chess.default();
  const path = sameOpening[0].moves.split(' ').slice(0, sameOpening[0].opening.ply).map((san) => {
    const move = parseSan(pos, san);
    const uci = makeUci(move);
    pos.play(move);
    return uci;
  });
  const side = sameOpening[0].players.white.user?.id === '@me' ? 'bianco' : 'nero';
  check('it opens the way to learn it, from my side', (await settles(async () => (await hash(page)) === `#/aperture/impara/${side}/${path.join('-')}`, 6000)) && (await settles(() => page.locator('.zone.right.learn[data-course]').isVisible(), 9000)), await hash(page));

  await openSearch(page);
  await search(page, 'allen');
  await page.keyboard.press('Enter');
  check('a section, from the keyboard', await settles(async () => (await hash(page)) === '#/allenati'));

  await openSearch(page);
  await search(page, 'zzqq');
  check('nothing found: it says so, and what to try', (await options(page).count()) === 0 && (await says(page, 'Niente per «zzqq».')));
  await page.keyboard.press('Escape');

  // During a game the search knows only the sections.
  const g = fake.startGame({ color: 'white' });
  await onTable(page, g);
  await openSearch(page);
  await search(page, them.name);
  found = await optionTexts(page);
  check('during a game: no games, no opponents, no openings', found.length === 0, found.join(' | '));
  check('and the line that promised them is gone', !(await page.getByText('Scrivi per trovare anche partite').isVisible().catch(() => false)));
  await page.keyboard.press('Escape');
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Ctrl+K in the demo', async () => {
  const { page, seen } = await openPage(browser);
  await page.goto(`${BASE}?demo#/gioca`);
  await settles(async () => (await stored(page, 'demo', 'games')).length > 5, 12_000);
  const game = (await stored(page, 'demo', 'games')).find((candidate) => SLOW.includes(candidate.perf));
  const name = game[game.me === 'white' ? 'black' : 'white'].name;
  await openSearch(page);
  await search(page, name);
  const found = await optionTexts(page);
  check('the example games are found', found.some((text) => text.includes('Partita ·') && text.includes(name)), found.join(' | '));
  check('but nobody can be challenged without an account', !found.some((text) => text.includes('Sfida')));
  await page.keyboard.press('Escape');
  check('nothing left the browser', seen.requests.every((url) => url.startsWith(BASE) || url.startsWith('data:') || url.startsWith('blob:')), seen.requests.filter((url) => !url.startsWith(BASE)).slice(0, 3).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The bar says when exercises are due', async () => {
  const context = await browser.newContext({ viewport: { width: 2560, height: 1080 }, ignoreHTTPSErrors: true, timezoneId: 'Europe/Rome' });
  const seenAll = [];
  const visit = async (time) => {
    for (const old of context.pages()) await old.close();
    const { page, seen } = await openPage(browser, { context });
    seenAll.push(seen);
    await page.clock.install({ time: new Date(time) });
    return page;
  };
  // An evening: one error of mine, not found at the first try. It comes back tomorrow.
  let page = await visit('2027-05-10T21:00:00+02:00');
  await login(page, fake, BASE);
  check('nothing is due at first: no mark', (await settles(async () => (await stored(page, fake.account.id, 'exercises')).length > 0, 12_000)) && !(await dueMark(page).evaluate((el) => el.classList.contains('due'))));
  await to(page, '#/allenati/errori');
  await thinking(page);
  const item = (await itemOf(page)).slice(2);
  const exercise = (await stored(page, fake.account.id, 'exercises')).find((candidate) => candidate.id === item);
  await playUci(page, refused(exercise));
  await settles(async () => (await phase(page)) === 'wrong', 30_000);
  await playUci(page, exercise.best);
  await settles(async () => (await phase(page)) === 'solved');
  await forward(page).click();
  await settles(async () => (await itemOf(page)) !== `e:${exercise.id}`);
  check('the same evening: still no mark, it comes back tomorrow', !(await dueMark(page).evaluate((el) => el.classList.contains('due'))));

  // The next day, opening the app on Gioca.
  page = await visit('2027-05-11T09:00:00+02:00');
  await page.goto(`${BASE}#/gioca`);
  await settles(() => page.locator('nav .account').isVisible(), 8000);
  check('the day after: a mark on Allenati', await settles(() => dueMark(page).evaluate((el) => el.classList.contains('due')), 8000));
  check('it counts one position', (await dueMark(page).getAttribute('data-due')) === '1');
  check('it is drawn, not only announced', await dueMark(page).evaluate((el) => getComputedStyle(el, '::after').content !== 'none' && parseFloat(getComputedStyle(el, '::after').width) >= 5));
  check('and it is said in words for who does not see it', (await dueMark(page).innerText()).replace(/\s+/g, ' ').includes('una posizione torna oggi') || (await dueMark(page).evaluate((el) => el.textContent.replace(/\s+/g, ' '))).includes('una posizione torna oggi'));
  check('no notification was asked for', await page.evaluate(() => typeof Notification === 'undefined' || Notification.permission !== 'granted'));
  await sleep(300);
  await page.screenshot({ path: `${SHOTS}/cerchio-barra.png`, clip: { x: 0, y: 0, width: 420, height: 1080 } });

  // A game begins: the mark waits for the end.
  await settles(() => fake.open('event').length === 1, 6000);
  const g = fake.startGame({ color: 'white' });
  await onTable(page, g);
  check('during a game the mark is not there', await settles(async () => !(await dueMark(page).evaluate((el) => el.classList.contains('due'))), 5000));
  fake.opponent(g.id).resign();
  check('after the game it is back', await settles(() => dueMark(page).evaluate((el) => el.classList.contains('due')), 8000));
  check('no errors in the console', seenAll.every((seen) => problems(seen).length === 0), seenAll.flatMap((seen) => problems(seen)).join(' | '));
  await context.close();
});

await group('My data: to a file, deleted, back from the file', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  const me = fake.account.id;
  await settles(async () => (await stored(page, me, 'exercises')).length > 0, 12_000);
  // Some progress to carry: one error, not found at the first try.
  await to(page, '#/allenati/errori');
  await thinking(page);
  const item = (await itemOf(page)).slice(2);
  const exercise = (await stored(page, me, 'exercises')).find((candidate) => candidate.id === item);
  await playUci(page, refused(exercise));
  await settles(async () => (await phase(page)) === 'wrong', 30_000);
  await playUci(page, exercise.best);
  await settles(async () => (await phase(page)) === 'solved');
  await forward(page).click();
  await settles(async () => (await stored(page, me, 'exercises')).find((candidate) => candidate.id === item).tries === 1);
  const before = await stored(page, me, 'exercises');
  const worked = before.find((candidate) => candidate.id === item);

  // Something about the openings too: a favourite, under way.
  const shelf = async () => (await stored(page, me, 'meta')).find((row) => row.key === 'openings:shelf')?.value ?? null;
  await page.evaluate(() => (location.hash = '#/aperture/scheda/e2e4-c7c5'));
  await settles(() => page.locator('.sheet article.it').isVisible(), 9000);
  await page.locator('.sheet article.it').getByRole('button', { name: 'Preferita' }).click();
  await page.locator('.sheet article.it').getByRole('button', { name: 'In corso' }).click();
  await settles(async () => (await shelf())?.status['Sicilian Defense'] === 'doing');

  await page.keyboard.press('6');
  await settles(async () => (await hash(page)) === '#/aspetto');
  const data = page.locator('.row.data');
  check('Aspetto says where the data are', (await data.innerText()).includes('Esercizi e progressi stanno solo in questo browser.'));
  await sleep(500);
  await page.screenshot({ path: `${SHOTS}/cerchio-dati.png` });

  const [download] = await Promise.all([page.waitForEvent('download'), data.getByRole('button', { name: 'Esporta' }).click()]);
  const today = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  check('export: a file with my name and the day', download.suggestedFilename() === `scacchi-dati-${me}-${today}.json`, download.suggestedFilename());
  const file = join(tmpdir(), `cerchio-${Date.now()}.json`);
  await download.saveAs(file);
  const text = readFileSync(file, 'utf8');
  const backup = JSON.parse(text);
  check('export: it is ours, of this account, with every exercise', backup.kind === 'scacchi-dati' && backup.version === 2 && backup.owner === me && backup.exercises.length === before.length, JSON.stringify({ kind: backup.kind, owner: backup.owner, n: backup.exercises?.length }));
  check('export: with the progress made', backup.exercises.find((row) => row.id === item)?.tries === 1 && backup.exercises.find((row) => row.id === item)?.due === worked.due);
  check('export: with what I keep about the openings', backup.shelf?.stars.join() === 'Sicilian Defense' && backup.shelf.status['Sicilian Defense'] === 'doing', JSON.stringify(backup.shelf)?.slice(0, 200));
  const token = await page.evaluate(() => JSON.parse(localStorage.getItem('scacchi:lichess') ?? '{}').token);
  check('export: the token is not in the file', typeof token === 'string' && token.length > 20 && !text.includes(token) && !text.includes('lio_'));
  check('export: it says what was saved', (await notice(page)).includes(`File salvato: ${before.length} esercizi`), await notice(page));

  // Deleting takes two presses.
  const prefs = await page.evaluate(() => localStorage.getItem('scacchi:aspetto'));
  const erase = data.getByRole('button', { name: /Cancella tutto/ });
  await erase.click();
  check('delete: the first press only asks', (await erase.innerText()).trim() === 'Confermi? Cancella tutto' && (await stored(page, me, 'exercises')).length === before.length);
  const requests = fake.log.length;
  await erase.click();
  check('delete: the second empties this browser', await settles(async () => (await stored(page, me, 'exercises')).length === 0 && (await stored(page, me, 'games')).length === 0, 6000));
  check('delete: what I kept about the openings goes too', (await shelf()) === null, JSON.stringify(await shelf()));
  check('delete: it says what happened, and that Lichess is untouched', (await notice(page)).includes('Su Lichess non è cambiato nulla.'), await notice(page));
  check('delete: nothing was asked of Lichess to do it', fake.log.slice(requests).every((entry) => entry.method === 'GET'), fake.log.slice(requests).map((entry) => `${entry.method} ${entry.path}`).join(' '));
  check('delete: the look and the account stay', (await page.evaluate(() => localStorage.getItem('scacchi:aspetto'))) === prefs && (await page.locator('nav .account').isVisible()));
  check('delete: the mark of the bar and the button are quiet again', (await erase.innerText()).trim() === 'Cancella tutto');

  // Back from the file.
  await data.locator('input[type=file]').setInputFiles(file);
  check('import: every exercise comes back', await settles(async () => (await stored(page, me, 'exercises')).length === before.length, 6000));
  const back = (await stored(page, me, 'exercises')).find((candidate) => candidate.id === item);
  check('import: with its calendar', back.tries === 1 && back.level === worked.level && back.due === worked.due, JSON.stringify(back && { tries: back.tries, level: back.level }));
  check('import: it says what it took', (await notice(page)).includes(`Presi dal file: ${before.length} esercizi`), await notice(page));
  check('import: the favourite and how far I am come back', await settles(async () => (await shelf())?.stars.join() === 'Sicilian Defense' && (await shelf()).status['Sicilian Defense'] === 'doing', 4000), JSON.stringify(await shelf()));
  await data.locator('input[type=file]').setInputFiles(file);
  check('import twice: nothing new, and it says so', await settles(async () => (await notice(page)).includes('Niente di nuovo'), 4000), await notice(page));

  // The games come back from Lichess, and the exercises are not born twice.
  await page.keyboard.press('2');
  await settles(async () => (await stored(page, me, 'games')).length > 5, 15_000);
  await sleep(1500);
  const after = await stored(page, me, 'exercises');
  check('the games come back from Lichess, and no exercise is born twice', after.length === before.length && after.find((candidate) => candidate.id === item).tries === 1, `${after.length} / ${before.length}`);

  // A file of somebody else, and a file that is not ours.
  await page.keyboard.press('6');
  await settles(async () => (await hash(page)) === '#/aspetto');
  const other = join(tmpdir(), `cerchio-altro-${Date.now()}.json`);
  // A file saved before the catalogue: the calendar of the repertoire that lived in a Study.
  const line = 'e2e4 e7e5 g1f3 b8c6 f1b5';
  writeFileSync(other, JSON.stringify({ kind: 'scacchi-dati', version: 1, owner: me, at: Date.now(), exercises: [], repertoire: { white: { [line]: { level: 3, due: 5, learned: false, tries: 4 } }, black: {} } }));
  await data.locator('input[type=file]').setInputFiles(other);
  check('a file saved before the catalogue is still read: its calendar is the calendar of the lines', await settles(async () => (await shelf())?.progress.white[line]?.tries === 4 && (await shelf()).progress.white[line].level === 3 && (await shelf()).stars.length === 1, 4000), `${await notice(page)} ${JSON.stringify((await shelf())?.progress)}`);
  writeFileSync(other, JSON.stringify({ ...backup, owner: 'qualcunaltro', exercises: backup.exercises.map((row) => ({ ...row, tries: 9 })) }));
  await data.locator('input[type=file]').setInputFiles(other);
  check('a file of another account is refused, with the reason', await settles(async () => (await notice(page)).includes('Questo file è di qualcunaltro'), 4000), await notice(page));
  writeFileSync(other, JSON.stringify({ ...backup, owner: '(demo)', exercises: backup.exercises.map((row) => ({ ...row, tries: 9 })) }));
  await data.locator('input[type=file]').setInputFiles(other);
  check('and so is a file of the demo', await settles(async () => (await notice(page)).includes('Questo file viene dalla demo'), 4000), await notice(page));
  check('and nothing changes', (await stored(page, me, 'exercises')).every((row) => row.tries < 9));
  writeFileSync(other, 'non è un file di Scacchi');
  await data.locator('input[type=file]').setInputFiles(other);
  check('a file that is not ours is refused too', await settles(async () => (await notice(page)).includes('Questo file non contiene dati di Scacchi.'), 4000), await notice(page));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('My data in the demo', async () => {
  const { page, seen } = await openPage(browser);
  await page.goto(`${BASE}?demo#/aspetto`);
  await settles(async () => (await stored(page, 'demo', 'exercises')).length > 0, 12_000);
  const data = page.locator('.row.data');
  const [download] = await Promise.all([page.waitForEvent('download'), data.getByRole('button', { name: 'Esporta' }).click()]);
  check('the demo exports its own data', /^scacchi-dati-demo-\d{4}-\d\d-\d\d\.json$/.test(download.suggestedFilename()), download.suggestedFilename());
  check('everything fits the screen without scrolling', await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
  check('nothing left the browser', seen.requests.every((url) => url.startsWith(BASE) || url.startsWith('data:') || url.startsWith('blob:')), seen.requests.filter((url) => !url.startsWith(BASE)).slice(0, 3).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Two accounts in one browser do not mix', async () => {
  const ITALIAN = '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4';
  const leave = async (page) => {
    await page.locator('nav .account').click();
    await settles(async () => (await page.locator('nav .account').innerText()).trim() === 'Esci?');
    await page.locator('nav .account').click();
    await settles(async () => (await page.locator('.go .b.main').innerText()) === 'Accedi con Lichess', 8000);
  };
  const enter = async (page, name) => {
    await page.locator('.go .b.main').click();
    await settles(async () => (await page.locator('nav .account').innerText().catch(() => '')).includes(name), 8000);
    await settles(() => fake.open('event').length === 1, 5000);
  };
  const place = (page) => page.locator('.zone.right.yours .slot[data-slot="white"]').getAttribute('data-course');
  const first = { ...fake.account };
  const { page, seen } = await openPage(browser);
  try {
    // The first: games in the archive, an opening in its place, a friend named in Gioca.
    await login(page, fake, BASE);
    await page.getByRole('radio', { name: /Un amico/ }).click();
    await page.locator('input.friend').fill('amica');
    await to(page, '#/rivedi');
    check('the first account: its games are in its archive', await settles(async () => (await stored(page, 'tester', 'games')).length >= 30, 30_000), String((await stored(page, 'tester', 'games')).length));
    await to(page, ITALIAN);
    await page.getByRole('button', { name: 'Mettila tra le tue aperture' }).click();
    await to(page, '#/aperture');
    check('the first account: the opening is in its place', await settles(async () => (await place(page)) === 'Italian Game', 8000), String(await place(page)));
    const held = (await stored(page, 'tester', 'games')).length;

    // The second, new on Lichess: nothing of the first is shown, anywhere.
    await to(page, '#/gioca');
    await leave(page);
    fake.account.id = 'altra';
    fake.account.username = 'Altra';
    fake.useSample({ games: 0 });
    await enter(page, 'Altra');
    await page.getByRole('radio', { name: /Un amico/ }).click();
    check('the second account: the friend of the first is not suggested', (await page.locator('input.friend').inputValue()) === '', await page.locator('input.friend').inputValue());
    await to(page, '#/rivedi');
    check('the second account: no games, and the screen says what to do', await settles(() => says(page, 'Ancora nessuna partita'), 12_000));
    check('the second account: an archive of its own, empty', (await stored(page, 'altra', 'games')).length === 0);
    await to(page, '#/aperture');
    check('the second account: its three places are empty', await settles(async () => (await place(page)) === '', 8000), String(await place(page)));
    await to(page, '#/allenati/errori');
    check('the second account: no exercises of the first', (await settles(() => says(page, 'Niente da fare, per ora'), 8000)) && (await stored(page, 'altra', 'exercises')).length === 0);

    // Back to the first: everything is where it was.
    await to(page, '#/gioca');
    await leave(page);
    Object.assign(fake.account, first);
    fake.useSample();
    await enter(page, first.username);
    await to(page, '#/aperture');
    check('the first account again: its opening is still in its place', await settles(async () => (await place(page)) === 'Italian Game', 8000), String(await place(page)));
    check('the first account again: its archive is whole', (await stored(page, 'tester', 'games')).length >= held, `${(await stored(page, 'tester', 'games')).length} ${held}`);
    check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  } finally {
    Object.assign(fake.account, first);
  }
});

await browser.close();
await app.close();
await fake.close();
console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
