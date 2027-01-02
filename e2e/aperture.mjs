/**
 * Aperture against the fake Lichess. «Le tue aperture» (three places, the
 * openings to begin with, one thing to do); an opening learned one step at a
 * time (the idea, its moves, the answers of the other side, the mistake, a
 * game of trial against the real engine, under fair play); Esplora (boards
 * to look at: search, first moves, the large board, what is mine); the card
 * one level below; what I had before found again in its place; and the same
 * position three ways (answers in pieces, in another order, for a position
 * already left; where I leave the masters).
 * The production build, with its Content-Security-Policy; no account.
 *
 *   npm run build && node e2e/aperture.mjs [filter]
 */
import { animatedProps, check, clickMove, failed, grouping, launch, login, measureLayout, openPage, pieces, piecesOf, problems, reportLayout, says, settles, SHOTS, SIZES, sleep, startApp } from './harness.mjs';
import { startFakeLichess } from './fake-lichess.mjs';
import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSquare, parseUci } from 'chessops/util';

const fake = await startFakeLichess();
const app = await startApp(4183);
const BASE = app.base;
const browser = await launch(fake);
const group = grouping(browser, fake);

const hash = (page) => page.evaluate(() => location.hash);
const to = (page, where) => page.evaluate((h) => (location.hash = h), where);
const zone = (page) => page.locator('.zone.right.ways');
const state = (page, source) => zone(page).getAttribute(`data-${source}`);
const DONE = ['ready', 'empty'];
const filled = (page, ms = 9000) => settles(async () => DONE.includes(await state(page, 'mine')) && DONE.includes(await state(page, 'level')) && DONE.includes(await state(page, 'masters')), ms);
const keyIs = (page, key) => settles(async () => (await zone(page).getAttribute('data-key')) === key, 6000);
/** The columns of this position, and of no other, are filled. */
const filledAt = async (page, key, ms = 9000) => (await keyIs(page, key)) && (await filled(page, ms));
const tail = (n = 8) => fake.log.slice(-n).map((entry) => `${entry.method} ${entry.path}${entry.host === 'explorer' ? entry.query.replace(/&.*/, '') : ''} ${entry.status}`).join(' | ');
const rows = (page) => page.locator('.ways .row').evaluateAll((list) => list.map((row) => row.dataset.uci));
const cell = (page, uci, source) => page.locator(`.ways .row[data-uci="${uci}"] .cell[data-source="${source}"]`);
const head = (page, source) => page.locator(`.ways .col[data-source="${source}"]`).innerText();
const total = (t) => t.white + t.draws + t.black;
const explorer = (path, query) => fake.sample.answer({ method: 'GET', host: 'explorer', path, query: new URLSearchParams(query), body: '' });
const masters = (play) => explorer('/masters', { play }).json;
const mine = (play, color = 'white') => explorer('/player', { player: fake.account.id, color, play, speeds: 'rapid,classical' }).lines.at(-1);
const asked = (path) => fake.log.filter((entry) => entry.host === 'explorer' && entry.path === path);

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

/** Lets the fake clock run in small steps: the streams live in real time and must not look silent. */
async function pass(page, ms) {
  for (let left = ms; left > 0; left -= 2500) {
    await page.clock.runFor(Math.min(2500, left));
    await sleep(120);
  }
}

/** Writes a row of the archive, as an older version of the app would have left it. */
const put = (page, owner, store, row) =>
  page.evaluate(
    async ([name, store, row]) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(store, 'readwrite');
          tx.objectStore(store).put(row);
          tx.oncomplete = () => (db.close(), resolve());
          tx.onerror = () => (db.close(), reject(tx.error));
        };
      }),
    [`scacchi-${owner}`, store, row],
  );
const shelfOf = async (page, owner = fake.account.id) => (await stored(page, owner, 'meta')).find((row) => row.key === 'openings:shelf')?.value ?? null;

/* ---------- the screens of the section ---------- */
const entry = (page) => page.locator('.zone.right.yours');
const course = (page) => page.locator('.zone.right.learn');
const exploring = (page) => page.locator('.zone.right.explore');
const sheet = (page) => page.locator('.zone.right.sheet');
const card = (page) => page.locator('.sheet article.it');
const trying = (page) => page.locator('.zone.right.trial');
const families = (page) => page.locator('.explore .tile').evaluateAll((list) => list.map((tile) => tile.dataset.family));
const field = (page) => page.getByRole('searchbox');
const type = async (page, text) => {
  await field(page).fill(text);
  await sleep(250);
};
/** The catalogue to look at, open. */
const explore = async (page) => {
  await to(page, '#/aperture/esplora');
  await settles(async () => (await exploring(page).getAttribute('data-catalogue').catch(() => '')) === 'ready', 9000);
  await sleep(300);
};
/** The workers of the engine: the page has others (the one that reads the games). */
const engines = (page) => page.workers().filter((worker) => /stockfish/.test(worker.url()));
/** A legal move of the side to move on the large board, as the board itself offers it: the first piece that can move. */
/** A quiet legal move for the side to move, worked out from the pieces on the large board: never a castle, an en passant or a king's move. */
async function anyMove(page, color = 'white') {
  const rows = Array.from({ length: 8 }, () => Array(8).fill(''));
  for (const piece of await pieces(page)) {
    const [what, square] = piece.split('@');
    rows[8 - Number(square[1])]['abcdefgh'.indexOf(square[0])] = what[0] === 'w' ? what[1].toUpperCase() : what[1];
  }
  const board = rows.map((row) => row.reduce((out, cell) => (cell ? out + cell : /\d$/.test(out) ? out.slice(0, -1) + (Number(out.at(-1)) + 1) : out + '1'), '')).join('/');
  const pos = Chess.fromSetup(parseFen(`${board} ${color[0]} - - 0 1`).unwrap()).unwrap();
  let king = '';
  for (const [from, dests] of pos.allDests()) {
    for (const to of dests) {
      if (pos.board.get(from)?.role !== 'king') return makeSquare(from) + makeSquare(to);
      // In check the king may be the only piece that can move: a step of its own, never onto its rook (that is castling).
      if (!king && pos.board.get(to)?.color !== pos.turn) king = makeSquare(from) + makeSquare(to);
    }
  }
  return king;
}
const NAJDORF = 'e2e4-c7c5-g1f3-d7d6-d2d4-c5d4-f3d4-g8f6-b1c3-a7a6';

/* ---------- a line being studied ---------- */
/** The pieces on the board after these moves, written as Lichess writes them. */
const piecesAfter = (ucis) => {
  const pos = Chess.default();
  for (const uci of ucis) pos.play(parseUci(uci));
  return piecesOf(pos);
};
const studying = (page) => page.locator('.zone.right.study');
const studyIs = (page, name) => studying(page).getAttribute(`data-${name}`);
/** Where to click for a move of the line: castling is the king going two squares. */
const squares = (uci) => {
  const castle = { e1h1: 'g1', e1a1: 'c1', e8h8: 'g8', e8a8: 'c8' }[uci];
  return [uci.slice(0, 2), castle ?? uci.slice(2, 4)];
};
/** Plays the line on screen to its end: my moves by hand, the opponent answers by itself. */
async function playLine(page, { slipAt = -1, slip = null } = {}) {
  await settles(async () => ['watch', 'play'].includes(await studyIs(page, 'phase')), 12000);
  if ((await studyIs(page, 'phase')) === 'watch') await studying(page).getByRole('button', { name: 'Tocca a me' }).click();
  await settles(async () => (await studyIs(page, 'phase')) === 'play');
  const line = (await studyIs(page, 'line')).split('-');
  for (let guard = 0; guard < 60; guard++) {
    if ((await studyIs(page, 'phase')) !== 'play') break;
    if ((await studyIs(page, 'turn')) !== 'mine') {
      await sleep(120);
      continue;
    }
    const ply = Number(await studyIs(page, 'ply'));
    if (ply === slipAt && slip) {
      slipAt = -1;
      await clickMove(page, ...squares(slip));
      await settles(async () => Number(await studyIs(page, 'slips')) === 1);
      continue;
    }
    await clickMove(page, ...squares(line[ply]));
    await settles(async () => Number(await studyIs(page, 'ply')) > ply || (await studyIs(page, 'phase')) === 'done', 5000);
  }
  return line;
}

/** A logged-in page on the three ways, the columns of the first position filled. */
async function start(options = {}) {
  const opened = await openPage(browser, options);
  await login(opened.page, fake, BASE);
  await to(opened.page, '#/aperture/bianco');
  await settles(async () => (await hash(opened.page)) === '#/aperture/bianco');
  await filled(opened.page);
  return opened;
}

/** A logged-in page on «Le tue aperture», the catalogue and its texts open. */
async function browse(options = {}) {
  const opened = await openPage(browser, options);
  await login(opened.page, fake, BASE);
  await opened.page.keyboard.press('4');
  await settles(async () => (await hash(opened.page)) === '#/aperture');
  await settles(async () => (await entry(opened.page).getAttribute('data-ready').catch(() => '')) === 'true', 12000);
  return opened;
}

await group('The same position, three ways', async () => {
  const { page, seen } = await start();
  check('the three ways open on the starting position', (await hash(page)) === '#/aperture/bianco' && (await zone(page).getAttribute('data-key')) === 'white ');
  const lichess = asked('/lichess')[0];
  const player = asked('/player')[0];
  check('my level: Rapid and Classical, the rating groups around my rating', new URLSearchParams(lichess.query).get('ratings') === '1200,1400,1600' && new URLSearchParams(lichess.query).get('speeds') === 'rapid,classical', lichess.query);
  check('my games: my name, my colour, Rapid and Classical', new URLSearchParams(player.query).get('player') === fake.account.id && new URLSearchParams(player.query).get('color') === 'white' && new URLSearchParams(player.query).get('speeds') === 'rapid,classical', player.query);
  check('the token goes to the explorer, which wants it', lichess.auth && player.auth);
  check('one request at a time, over the three hosts', fake.together === 1, String(fake.together));

  // The same move on the same row, with the numbers Lichess gave for it.
  const m = masters('');
  const me = mine('');
  const e4m = m.moves.find((move) => move.uci === 'e2e4');
  const e4i = me.moves.find((move) => move.uci === 'e2e4');
  const share = (part, whole) => `${Math.round((total(part) / total(whole)) * 100)}%`;
  check('the masters: how much a move is played, from their counts', (await cell(page, 'e2e4', 'masters').locator('.top b').innerText()) === share(e4m, m), await cell(page, 'e2e4', 'masters').innerText());
  check('me: the same move on the same row, with my counts', (await cell(page, 'e2e4', 'mine').locator('.top b').innerText()) === share(e4i, me) && (await cell(page, 'e2e4', 'mine').locator('button.count').innerText()) === `${total(e4i)} partite`, await cell(page, 'e2e4', 'mine').innerText());
  check('each column says how many games it counts', (await head(page, 'mine')).includes(`${total(me)} partite`) && (await head(page, 'masters')).includes('partite'), await head(page, 'mine'));
  check('how a move ends is said in words too, not only drawn', /Vince il Bianco \d+%, patta \d+%, vince il Nero \d+%/.test((await cell(page, 'e2e4', 'masters').locator('.ends').getAttribute('aria-label')) ?? ''));
  check('the rating groups are named', await says(page, '1200–1799'));
  await page.screenshot({ path: `${SHOTS}/aperture.png` });

  // A row plays its move: the board, the address, the name of the opening, the way back.
  await page.locator('.ways .row[data-uci="e2e4"] a.move').click();
  check('a row plays its move: the address follows', await settles(async () => (await hash(page)) === '#/aperture/bianco/e2e4'));
  await filledAt(page, 'white e2e4');
  check('the board shows the move', await settles(async () => (await pieces(page)).includes('wp@e4') && !(await pieces(page)).includes('wp@e2')), (await pieces(page)).join(' '));
  const names = [masters('e2e4').opening?.name, explorer('/lichess', { play: 'e2e4', speeds: 'rapid,classical', ratings: '1200,1400,1600' }).json.opening?.name];
  check('the name of the opening is one Lichess gives for this position: said in Italian, with the name of Lichess below', names.includes(await page.locator('.ways .english').innerText()) && (await page.locator('.ways .name').innerText()) === 'Partita di Pedone di Re', `${await page.locator('.ways .name').innerText()} / ${await page.locator('.ways .english').innerText().catch(() => '')} / ${names.join(', ')}`);
  await clickMove(page, 'e7', 'e5');
  check('a move on the board is a step too', await settles(async () => (await hash(page)) === '#/aperture/bianco/e2e4-e7e5'));
  await filledAt(page, 'white e2e4,e7e5');
  check('the way so far is written, in Italian notation', (await page.locator('.ways .path').innerText()).replace(/\s+/g, ' ').trim() === 'Inizio 1. e4 e5', await page.locator('.ways .path').innerText());
  await clickMove(page, 'g1', 'f3');
  await settles(async () => (await hash(page)) === '#/aperture/bianco/e2e4-e7e5-g1f3');
  await filledAt(page, 'white e2e4,e7e5,g1f3');
  check('pieces in Italian: C for the knight', (await page.locator('.ways .path').innerText()).includes('2. Cf3'), await page.locator('.ways .path').innerText());

  // Fewer than five games: the number, not a percentage.
  const here = mine('e2e4,e7e5,g1f3');
  const few = total(here) < 5;
  const firstMine = here.moves[0];
  const shown = await cell(page, firstMine.uci, 'mine').locator('.top b').innerText();
  check('fewer than five games of mine from here: the number, not a percentage', few ? shown === String(total(firstMine)) : shown.endsWith('%'), `${total(here)} games: ${shown}`);
  await to(page, '#/aperture/bianco/e2e4-e7e5-g1f3-b8c6-f1c4');
  await filledAt(page, 'white e2e4,e7e5,g1f3,b8c6,f1c4');
  const deep = mine('e2e4,e7e5,g1f3,b8c6,f1c4');
  const deepShown = deep.moves.length > 0 ? await cell(page, deep.moves[0].uci, 'mine').locator('.top b').innerText() : '';
  check('…and deeper, where they are few, no percentage at all', total(deep) >= 5 || deep.moves.length === 0 || !deepShown.includes('%'), `${total(deep)} games: ${deepShown}`);

  // Every move of mine opens the games in which it was played.
  await to(page, '#/aperture/bianco/e2e4-e7e5');
  await filledAt(page, 'white e2e4,e7e5');
  const from = mine('e2e4,e7e5');
  const played = from.moves[0];
  await cell(page, played.uci, 'mine').locator('button.count').click();
  const games = mine(`e2e4,e7e5,${played.uci}`).recentGames;
  check('a count of mine opens the games behind it', await settles(async () => (await page.locator('.ways .behind li').count()) === games.length && games.length > 0, 8000), `${await page.locator('.ways .behind li').count()} / ${games.length}`);
  const link = await page.locator('.ways .behind li a').first().getAttribute('href');
  check('each game opens in Rivedi, at that move', link === `#/rivedi/${games[0].id}/3`, link);

  // The way back.
  await page.locator('.ways .behind button', { hasText: 'Chiudi' }).click();
  await page.keyboard.press('ArrowLeft');
  check('← goes one move back', await settles(async () => (await hash(page)) === '#/aperture/bianco/e2e4'));
  await page.getByRole('radio', { name: 'Col Nero' }).click();
  check('the other colour: the same position, my games as Black', await settles(async () => (await hash(page)) === '#/aperture/nero/e2e4' && (await zone(page).getAttribute('data-key')) === 'black e2e4'));
  await filledAt(page, 'black e2e4');
  check('the board turns to my side', (await page.locator('.stage .cb').getAttribute('data-side')) === 'black');
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Answers in pieces, in another order, for a position already left', async () => {
  const { page, seen } = await start();
  // The masters answer late, my games arrive in two pieces, far apart.
  fake.pace = 2500;
  fake.once(/GET \/masters/, { wait: 1800 });
  await to(page, '#/aperture/bianco/e2e4');
  await keyIs(page, 'white e2e4');
  check('my level is there first, alone', await settles(async () => (await state(page, 'level')) === 'ready' && (await state(page, 'masters')) === 'loading', 5000), `${await state(page, 'level')} ${await state(page, 'masters')}`);
  const early = await rows(page);
  check('the column still to come says so, and its place is kept', (await head(page, 'masters')).includes('Chiedo a Lichess') && (await page.locator('.ways .col').count()) === 3);
  check('the masters arrive later: no row that was there moves', await settles(async () => (await state(page, 'masters')) === 'ready', 6000) && (await rows(page)).slice(0, early.length).join() === early.join(), `${early.join()} / ${(await rows(page)).join()}`);
  const whole = mine('e2e4');
  check('my games arrive in pieces: what is there is shown, and it says it is still counting', await settles(async () => (await state(page, 'mine')) === 'partial' && (await head(page, 'mine')).includes('sto ancora contando'), 6000), `${await state(page, 'mine')} ${await head(page, 'mine')}`);
  const partial = Number((await head(page, 'mine')).match(/(\d+) partit/)?.[1]);
  const middle = await rows(page);
  check('…then the whole count, without moving the other columns', await settles(async () => (await state(page, 'mine')) === 'ready' && (await head(page, 'mine')).includes(`${total(whole)} partite`), 8000) && partial < total(whole) && (await rows(page)).slice(0, middle.length).join() === middle.join(), `${partial} -> ${await head(page, 'mine')}`);

  // I move on while my games of a position are still arriving: they never land on the new one.
  await to(page, '#/aperture/bianco/d2d4');
  await keyIs(page, 'white d2d4');
  await settles(async () => (await state(page, 'mine')) === 'partial', 6000);
  await to(page, '#/aperture/bianco/c2c4');
  await keyIs(page, 'white c2c4');
  const c4 = mine('c2c4');
  const d4 = mine('d2d4');
  check('the position changed while loading: the columns are those of the new one', await settles(async () => DONE.includes(await state(page, 'mine')), 12000) && (await head(page, 'mine')).includes(total(c4) > 0 ? `${total(c4)} partit` : 'Nessuna partita'), await head(page, 'mine'));
  await sleep(3000);
  check('…and what was asked for the old one never lands here', (await zone(page).getAttribute('data-key')) === 'white c2c4' && (total(c4) === total(d4) || !(await head(page, 'mine')).includes(`${total(d4)} partit`)), await head(page, 'mine'));
  check('still one request at a time', fake.together === 1, fake.whichTogether.join(' / '));

  // An answer kept is not asked again: going back costs nothing.
  fake.pace = 0;
  const before = fake.log.length;
  await to(page, '#/aperture/bianco/e2e4');
  await keyIs(page, 'white e2e4');
  const againFor = () => fake.log.slice(before).filter((entry) => entry.host === 'explorer' && new URLSearchParams(entry.query).get('play') === 'e2e4');
  check('a position already seen fills at once, from the archive', (await filled(page, 3000)) && againFor().length === 0, `${againFor().map((entry) => `${entry.path}?${entry.query}`).join(' ')} // since: ${fake.log.slice(before).map((entry) => `${entry.path}?${(entry.query ?? '').slice(0, 60)} ${entry.status}`).join(' | ')}`);

  // A game played since then: my own counts are asked again, and only mine. (Older games that
  // reach this browser later, as in the first download, do not count: that was the check above.)
  const played = fake.startGame({ color: 'white', moves: ['e2e4', 'e7e5'] });
  await settles(async () => (await page.locator('[data-game]').first().getAttribute('data-game').catch(() => null)) === played.id, 8000);
  fake.finish(played.id, 'resign', 'white');
  const arrived = await settles(async () => (await stored(page, fake.account.id, 'games')).some((game) => game.id === played.id), 15_000);
  const after = fake.log.length;
  await to(page, '#/aperture/bianco/e2e4');
  await keyIs(page, 'white e2e4');
  const askedSince = () => fake.log.slice(after).filter((entry) => entry.host === 'explorer' && new URLSearchParams(entry.query).get('play') === 'e2e4').map((entry) => entry.path);
  check('after a game played since, my counts are asked again, and only mine', arrived && (await settles(() => askedSince().includes('/player'), 8000)) && (await filled(page, 6000)) && askedSince().every((path) => path === '/player'), `${arrived} ${askedSince().join(' ')}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  fake.pace = 400;
});

await group('Where I leave the masters', async () => {
  // My games, as the explorer would count them: 1. e4 e5 and then, most of the times, 2. Dh5.
  const stat = (uci, san, white, draws, black) => ({ uci, san, averageOpponentRating: 1500, performance: 1500, white, draws, black, game: null, opening: null });
  const answer = (moves) => ({ white: moves.reduce((n, mv) => n + mv.white, 0), draws: moves.reduce((n, mv) => n + mv.draws, 0), black: moves.reduce((n, mv) => n + mv.black, 0), moves, recentGames: [], opening: null, queuePosition: 0 });
  fake.once(/GET \/player\?.*play=&/, { status: 200, body: answer([stat('e2e4', 'e4', 6, 1, 3)]) }, 9);
  fake.once(/GET \/player\?.*play=e2e4&/, { status: 200, body: answer([stat('e7e5', 'e5', 4, 1, 3), stat('c7c5', 'c5', 1, 0, 1)]) }, 9);
  fake.once(/GET \/player\?.*play=e2e4,e7e5&/, { status: 200, body: answer([stat('d1h5', 'Qh5', 4, 0, 2), stat('g1f3', 'Nf3', 1, 0, 1)]) }, 9);
  const { page, seen } = await start();
  check('the first move I play often and the masters almost never is looked for, by itself', await settles(async () => (await zone(page).getAttribute('data-search')) === 'found', 12000), await zone(page).getAttribute('data-search'));
  const jump = page.getByRole('link', { name: 'Ti stacchi qui' });
  check('a button jumps there', await settles(() => jump.isVisible()));
  await sleep(700);
  await page.screenshot({ path: `${SHOTS}/aperture-stacco-prima.png` });
  await jump.click();
  check('…to the position before that move', await settles(async () => (await hash(page)) === '#/aperture/bianco/e2e4-e7e5'), await hash(page));
  await filledAt(page, 'white e2e4,e7e5');
  const m = masters('e2e4,e7e5');
  const theirs = m.moves.find((move) => move.uci === 'd1h5');
  check('the masters of the sample almost never play it', (theirs ? total(theirs) : 0) / total(m) < 0.02, `${theirs ? total(theirs) : 0} / ${total(m)}`);
  check('the move is marked on its row', await settles(async () => (await page.locator('.ways .row.off').getAttribute('data-uci')) === 'd1h5' && (await page.locator('.ways .row.off .tag').innerText()) === 'ti stacchi'));
  const sentence = await page.locator('.ways .detach').innerText();
  const count = (n) => (String(n).length < 5 ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g, '.'));
  const expected = theirs ? `I maestri ${total(theirs) === 1 ? '1 volta' : `${count(total(theirs))} volte`} su ${count(total(m))}.` : `I maestri mai, in ${count(total(m))} partite.`;
  check('the sentence is the four counts, and nothing else', sentence.replace(/\s+/g, ' ').trim() === `Ti stacchi qui. Qui giochi Dh5 6 volte su 8. ${expected}`, sentence);
  await page.screenshot({ path: `${SHOTS}/aperture-stacco.png` });
  check('the search asked one position at a time, in the background', fake.together === 1);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('From a game in Rivedi to its opening', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  const id = fake.sample.games.ids.find((g) => fake.sample.games.raw(g).opening?.ply > 2);
  const game = fake.sample.games.raw(id);
  await to(page, `#/rivedi/${id}/0`);
  const link = page.getByRole('link', { name: 'Rivedi l’apertura' });
  check('the summary of a game offers its opening', await settles(() => link.isVisible(), 12000));
  await link.click();
  const mine = game.players.white.user.id === '@me' ? 'white' : 'black';
  check('it opens the three ways on my side', await settles(async () => (await hash(page)).startsWith(`#/aperture/${mine === 'white' ? 'bianco' : 'nero'}/`), 6000), await hash(page));
  const plies = (await hash(page)).split('/')[3].split('-').length;
  check('…at the position where the opening of Lichess ends', plies === game.opening.ply, `${plies} / ${game.opening.ply}`);
  check('…and the columns fill', (await settles(async () => (await zone(page).count()) === 1, 6000)) && (await filled(page)));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});


await group('Le tue aperture: three places, one thing to do', async () => {
  const { page, seen } = await browse();
  check('key 4 opens «Le tue aperture»', (await entry(page).getByRole('heading', { name: 'Le tue aperture' }).isVisible()) && (await says(page, 'Te ne bastano tre: una col Bianco e due col Nero.')));
  const slots = await entry(page).locator('[data-slot]').evaluateAll((list) => list.map((el) => `${el.dataset.slot}:${el.dataset.course}:${el.getAttribute('aria-label')}`));
  check('three places, all empty at the first visit', slots.join(' | ') === 'white::Col Bianco | e4::Col Nero contro 1. e4 | d4::Col Nero contro 1. d4', slots.join(' | '));
  const starters = await entry(page).locator('[data-starter]').evaluateAll((list) => list.map((el) => `${el.closest('[data-slot]').dataset.slot}:${el.dataset.starter}`));
  check('each empty place proposes the openings to begin with', starters.join(' | ') === ["white:Italian Game", "white:London System", "white:Queen's Gambit", "e4:Caro-Kann Defense", "e4:Scandinavian Defense", "e4:Open Game", "d4:Queen's Gambit Declined", "d4:Slav Defense"].join(' | '), starters.join(' | '));
  check('…each with a name in Italian and a sentence', (await entry(page).locator('[data-starter="Italian Game"]').innerText()).startsWith('Partita Italiana') && (await entry(page).locator('[data-starter] .words .soft').count()) === 8, await entry(page).locator('[data-starter="Italian Game"]').innerText());
  check('1… e5 is proposed as one opening, under its own name', (await entry(page).locator('[data-starter="Open Game"] .words b').innerText()) === 'Risposta classica 1… e5');
  check('«Vedi tutte le risposte» is there for the Black places', (await entry(page).getByRole('link', { name: 'Vedi tutte le risposte' }).count()) === 2 && (await entry(page).getByRole('link', { name: 'Vedi tutte le aperture' }).count()) === 1);
  check('nothing pops up to explain: no dialog, no guide', (await page.locator('dialog[open], [role=dialog], [role=tooltip]').count()) === 0);
  check('at most one main action on the whole screen', (await entry(page).locator('.b.primary').count()) <= 1, String(await entry(page).locator('.b.primary').count()));
  check('nothing to review today: the row is not there', (await entry(page).locator('[data-due]').count()) === 0);
  await page.screenshot({ path: `${SHOTS}/aperture-le-tue.png` });

  // A row of my games, if they say something: one line, with the numbers.
  await settles(async () => (await entry(page).locator('[data-hint]').count()) === 1, 9000);
  const hint = (await entry(page).locator('[data-hint]').count()) === 1 ? await entry(page).locator('[data-hint]').innerText() : '';
  check('what my games say is one row, with its numbers', hint === '' || /\d/.test(hint), hint);
  const level = asked('/lichess');
  check('what is asked to Lichess for it: a few positions, one at a time', level.length <= 3 && fake.overlaps === 0, `${level.length} asked, ${fake.overlaps} together`);

  // Passing over an opening shows it on the large board; leaving puts the board back.
  const start = JSON.stringify(piecesAfter([]));
  check('the board shows the starting position', JSON.stringify(await pieces(page)) === start);
  await entry(page).locator('[data-starter="Caro-Kann Defense"]').hover();
  check('over an opening: the large board shows it', await settles(async () => JSON.stringify(await pieces(page)) === JSON.stringify(piecesAfter(['e2e4', 'c7c6'])), 4000), JSON.stringify(await pieces(page)).slice(0, 120));
  check('…from the side that plays it', await page.evaluate(() => document.querySelector('.stage .cb').getAttribute('data-side') === 'black'));
  await entry(page).getByRole('heading', { name: 'Le tue aperture' }).hover();
  check('away from it: the board is as it was', await settles(async () => JSON.stringify(await pieces(page)) === start, 4000));

  await entry(page).getByRole('link', { name: 'Esplora tutte' }).click();
  check('«Esplora tutte» opens the catalogue to look at', await settles(async () => (await hash(page)) === '#/aperture/esplora' && (await exploring(page).getAttribute('data-catalogue')) === 'ready', 9000), await hash(page));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Learning an opening, one step at a time', async () => {
  const { page, seen } = await browse();
  const ITALIAN = 'e2e4-e7e5-g1f3-b8c6-f1c4';
  await entry(page).locator('[data-starter="Italian Game"]').click();
  check('an opening opens on its steps, and the address says which', await settles(async () => (await hash(page)) === `#/aperture/impara/bianco/${ITALIAN}` && (await course(page).getAttribute('data-course')) === 'Italian Game', 9000), await hash(page));
  // The answers of the other side are ordered by my level: one question, and the steps follow.
  await settles(async () => (await course(page).getAttribute('data-steps')) === 'idea moves replies trap try', 9000);
  check('five steps, none done, the first one next', (await course(page).getAttribute('data-steps')) === 'idea moves replies trap try' && (await course(page).getAttribute('data-done')) === '' && (await course(page).getAttribute('data-next')) === 'idea', `${await course(page).getAttribute('data-steps')} / ${await course(page).getAttribute('data-done')}`);
  check('the main action is the next step: «Passo 1 di 5», with its minutes', (await course(page).locator('.now').innerText()).includes('Passo 1 di 5') && /circa \d+ minut/.test(await course(page).locator('.now').innerText()) && (await course(page).locator('.b.primary').count()) === 1 && (await course(page).locator('[data-start]').innerText()) === 'Comincia', await course(page).locator('.now').innerText());
  check('no step is locked: every one is a link', (await course(page).locator('.steps a[data-step]').count()) === 5);
  check('the card of today is one level below: variations, the three ways, my games', (await course(page).locator('[data-variants]').isVisible()) && (await course(page).getByRole('link', { name: /Io, il mio livello, i maestri/ }).isVisible()));
  check('the board shows the opening, from my side', JSON.stringify(await pieces(page)) === JSON.stringify(piecesAfter(ITALIAN.split('-'))));
  await page.screenshot({ path: `${SHOTS}/aperture-impara.png` });

  // 1. The idea: the moves at my pace, with what each side wants.
  const masters_ = asked('/masters').length;
  await course(page).locator('[data-start]').click();
  check('step 1 is the line to look at', await settles(async () => (await hash(page)) === `#/aperture/impara/bianco/${ITALIAN}/idea` && (await studyIs(page, 'phase')) === 'watch', 12000), `${await hash(page)} ${await studyIs(page, 'phase').catch(() => '')}`);
  check('…exactly the moves of the opening: nothing is added from the masters', (await studyIs(page, 'line')) === ITALIAN && asked('/masters').length === masters_, `${await studyIs(page, 'line')} ${asked('/masters').length - masters_}`);
  const beside = () => studying(page).locator('.beside').innerText();
  check('beside it: what White wants and what Black wants', /Il Bianco vuole/.test(await beside()) && /Il Nero/.test(await beside()), (await beside()).slice(0, 300));
  check('…and who describes it so', /Wikibooks|Wikipedia/.test(await beside()), (await beside()).slice(-200));
  await sleep(1500);
  check('nothing plays by itself', (await studyIs(page, 'playing')) === 'false' && Number(await studyIs(page, 'at')) === 1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  check('→ goes on at my pace', await settles(async () => Number(await studyIs(page, 'at')) === 3 && JSON.stringify(await pieces(page)) === JSON.stringify(piecesAfter(ITALIAN.split('-').slice(0, 3))), 4000));
  await page.screenshot({ path: `${SHOTS}/aperture-impara-idea.png` });
  await studying(page).getByRole('button', { name: 'Tocca a me' }).click();

  // 2. The first moves: I make them, the opponent answers; a wrong one is shown and tried again.
  check('step 2 follows by itself: I play the first moves', await settles(async () => (await hash(page)) === `#/aperture/impara/bianco/${ITALIAN}/mosse` && (await studyIs(page, 'phase')) === 'play', 9000), `${await hash(page)} ${await studyIs(page, 'phase').catch(() => '')}`);
  await settles(async () => (await studyIs(page, 'turn')) === 'mine', 6000);
  await clickMove(page, 'd2', 'd4');
  check('a different move: the right one is said and shown', (await settles(async () => Number(await studyIs(page, 'slips')) === 1, 5000)) && (await says(page, 'Qui si gioca 1. e4. Guardala, poi falla tu.')), await studying(page).innerText().then((t) => t.slice(0, 300)));
  check('…and the board is back where it was, for me to try again', await settles(async () => JSON.stringify(await pieces(page)) === JSON.stringify(piecesAfter([])) && (await studyIs(page, 'turn')) === 'mine', 8000));
  await sleep(1200);
  await playLine(page);
  check('played to the end', await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000), await studyIs(page, 'phase'));
  const kept = () => shelfOf(page);
  check('the opening has taken its place, with two steps done', await settles(async () => (await kept())?.slots.white === 'Italian Game' && (await kept()).paths['Italian Game']?.done.join(' ') === 'idea moves', 5000), JSON.stringify((await kept())?.paths));
  check('…and its line has a place in the calendar', (await kept()).progress.white[ITALIAN.replaceAll('-', ' ')]?.tries === 1, JSON.stringify((await kept()).progress.white));
  await page.screenshot({ path: `${SHOTS}/aperture-impara-mosse.png` });

  // 3. If he answers differently: the most played answers, to play.
  await studying(page).getByRole('link', { name: /^Avanti: / }).click();
  check('step 3: an answer of the other side', await settles(async () => (await hash(page)).startsWith(`#/aperture/impara/bianco/${ITALIAN}/risposte`) && (await studying(page).count()) === 1 && ['watch', 'play'].includes(await studyIs(page, 'phase')), 12000), await hash(page));
  const first = await studying(page).locator('header, .head').first().innerText();
  const of = Number(/Risposta 1 di (\d)/.exec(await studying(page).innerText())?.[1] ?? 0);
  check('…one of two or three, counted', of >= 1 && of <= 3, first);
  check('…and it says where the count comes from', /secondo Lichess/.test(await studying(page).locator('[data-note]').innerText()), await studying(page).locator('[data-note]').innerText().catch(() => 'no note'));
  check('the answers were ordered by what my level plays: one question, about the position before', asked('/lichess').some((entry) => entry.query.includes('play=e2e4%2Ce7e5%2Cg1f3%2Cb8c6%2Cf1c4') || entry.query.includes('play=e2e4,e7e5,g1f3,b8c6,f1c4')), asked('/lichess').map((entry) => entry.query).join(' ').slice(0, 300));
  await page.screenshot({ path: `${SHOTS}/aperture-impara-risposte.png` });
  for (let i = 1; i <= of; i++) {
    check(`answer ${i} of ${of} is the one shown`, await settles(async () => (await studying(page).innerText()).includes(`Risposta ${i} di ${of}`), 9000));
    const line = await playLine(page);
    check(`answer ${i}: played to its end, the line longer than the opening by the answer`, (await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000)) && line.length > 5 && line.slice(0, 5).join('-') === ITALIAN, line.join('-'));
    if (i < of) await studying(page).getByRole('link', { name: 'La prossima risposta' }).click();
  }
  check('step 3 is done with the last answer', await settles(async () => (await kept()).paths['Italian Game']?.done.join(' ') === 'idea moves replies', 5000), JSON.stringify((await kept()).paths));

  // 4. The mistake: here it is mine to avoid. I watch it, then I play the right move.
  await studying(page).getByRole('link', { name: /^Avanti: / }).click();
  check('step 4: the mistake to avoid, shown', await settles(async () => (await hash(page)) === `#/aperture/impara/bianco/${ITALIAN}/errore` && (await studyIs(page, 'phase')) === 'watch', 12000), `${await hash(page)} ${await studyIs(page, 'phase').catch(() => '')}`);
  check('…with the words of its source, and the punishment on the board to scroll', (await says(page, 'Dopo 3… Cd4 il pedone e5 sembra regalato, ma è una trappola.')) && (await studyIs(page, 'line')).startsWith('e2e4-e7e5-g1f3-b8c6-f1c4-c6d4-f3e5-d8g5'), await studyIs(page, 'line'));
  await page.screenshot({ path: `${SHOTS}/aperture-impara-errore.png` });
  await studying(page).getByRole('button', { name: 'Tocca a me: gioca la mossa giusta' }).click();
  check('…then it is mine to play, without falling for it', await settles(async () => (await hash(page)) === `#/aperture/impara/bianco/${ITALIAN}/errore/giusta` && (await studyIs(page, 'phase')) === 'play', 9000), await hash(page));
  await playLine(page);
  check('the right move ends the step', (await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000)) && (await settles(async () => (await kept()).paths['Italian Game']?.done.join(' ') === 'idea moves replies trap', 5000)), JSON.stringify((await kept()).paths));
  check('a mistake to avoid has no place in the calendar: only the lines of the opening come back', Object.keys((await kept()).progress.white).every((id) => !id.includes('c6d4')), Object.keys((await kept()).progress.white).join(' | '));

  // 5. Try it: a game against Stockfish, from the end of the line.
  await studying(page).getByRole('link', { name: /^Avanti: / }).click();
  check('step 5: a game from the end of the line', await settles(async () => (await hash(page)) === `#/aperture/impara/bianco/${ITALIAN}/prova` && Number(await trying(page).getAttribute('data-trial').catch(() => -1)) >= 0, 20000), await hash(page));
  check('…and Stockfish answers', await settles(async () => (await trying(page).getAttribute('data-turn')) === 'mine' && Number(await trying(page).getAttribute('data-trial')) >= 1, 30000), `${await trying(page).getAttribute('data-turn')} ${await trying(page).getAttribute('data-trial')}`);
  check('three levels, the lowest chosen; no clock, no score', (await trying(page).getByRole('radio').count()) === 3 && (await trying(page).getAttribute('data-level')) === 'one' && (await page.locator('.clock, .time-column').count()) === 0, await trying(page).getAttribute('data-level'));
  check('it says who chooses the moves, and that nobody judges mine', await says(page, 'Le mosse dell’avversario le sceglie Stockfish, a forza ridotta. Nessuno giudica le tue.'));
  check('one engine, and only one', engines(page).length === 1, String(engines(page).length));
  await page.screenshot({ path: `${SHOTS}/aperture-impara-prova.png` });
  const games = (await stored(page, fake.account.id, 'games')).length;
  const requests = fake.log.length;
  for (let n = 0; n < 5; n++) {
    await settles(async () => (await trying(page).getAttribute('data-turn')) === 'mine' || (await trying(page).getAttribute('data-over')) !== '', 30000);
    if ((await trying(page).getAttribute('data-over')) !== '') break;
    const before = Number(await trying(page).getAttribute('data-trial'));
    // The opponent's piece may still be on its way: the position is read when the board is at rest.
    let move = '';
    await settles(async () => (move = await anyMove(page).catch(() => '')) !== '', 5000);
    if (!move) throw new Error(`no move found among ${(await pieces(page)).join(' ')}`);
    await clickMove(page, move.slice(0, 2), move.slice(2, 4));
    await settles(async () => Number(await trying(page).getAttribute('data-trial')) > before, 6000);
  }
  check('after a few moves of mine the step is done, and I can stop when I want', (await settles(async () => (await trying(page).getAttribute('data-tried')) === 'true', 30000)) && (await trying(page).locator('[data-stop]').innerText()) === 'Basta così', await trying(page).locator('[data-count]').innerText());
  check('the trial asks nothing to Lichess and enters no archive', fake.log.slice(requests).every((entry) => /stream/.test(entry.path)) && (await stored(page, fake.account.id, 'games')).length === games, fake.log.slice(requests).map((entry) => entry.path).join(' '));
  await trying(page).locator('[data-stop]').click();
  check('back on the steps: all done, nothing next', await settles(async () => (await course(page).getAttribute('data-done').catch(() => '')) === 'idea moves replies trap try' && (await course(page).getAttribute('data-next')) === '', 9000), await course(page).getAttribute('data-done').catch(() => 'no course'));
  check('…and the engine is gone with the trial', await settles(() => engines(page).length === 0, 12000), String(engines(page).length));
  await page.screenshot({ path: `${SHOTS}/aperture-impara-finita.png` });

  // Its place among mine.
  await course(page).getByRole('link', { name: 'Le tue aperture' }).click();
  const place = entry(page).locator('[data-slot="white"]');
  check('«Col Bianco» is taken: the name, the steps done, a button', (await settles(async () => (await place.getAttribute('data-course').catch(() => '')) === 'Italian Game', 9000)) && (await place.innerText()).includes('Partita Italiana') && (await place.locator('.bars').getAttribute('aria-label')) === '5 passi fatti su 5', await place.innerText().catch(() => ''));
  check('the other places still propose where to begin', (await entry(page).locator('[data-starter]').count()) === 5);
  check('still one main action at most', (await entry(page).locator('.b.primary').count()) <= 1);
  await page.screenshot({ path: `${SHOTS}/aperture-le-tue-una.png` });
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('From three empty places to the first review, the day after', async () => {
  // The whole way in one browser, in the demo, with the days passing: nothing is put in the archive by hand.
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
  const ITALIAN = 'e2e4-e7e5-g1f3-b8c6-f1c4';
  const ready = (page) => settles(async () => (await entry(page).getAttribute('data-ready').catch(() => '')) === 'true', 15000);
  const lineOf = async (page) => (await shelfOf(page, 'demo'))?.progress.white[ITALIAN.replaceAll('-', ' ')];
  const dayOf = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000;

  // The first evening: nothing is mine yet.
  let page = await visit('2027-05-10T21:30:00+02:00', '#/aperture');
  await ready(page);
  const free = async () => (await Promise.all(['white', 'e4', 'd4'].map((id) => entry(page).locator(`[data-slot="${id}"]`).getAttribute('data-course')))).join('|');
  check('three places, all free, and nothing to review', (await free()) === '||' && (await entry(page).locator('[data-due]').count()) === 0, await free());
  await entry(page).locator('[data-starter="Italian Game"]').click();
  await settles(async () => (await hash(page)) === `#/aperture/impara/bianco/${ITALIAN}`, 9000);
  await settles(async () => (await course(page).getAttribute('data-steps').catch(() => '')) !== null && (await course(page).locator('[data-start]').count()) === 1, 12000);
  await course(page).locator('[data-start]').click();
  await settles(async () => (await studyIs(page, 'phase').catch(() => '')) === 'watch', 12000);
  await studying(page).getByRole('button', { name: 'Tocca a me' }).click();
  await settles(async () => (await hash(page)) === `#/aperture/impara/bianco/${ITALIAN}/mosse` && (await studyIs(page, 'phase')) === 'play', 9000);
  await playLine(page);
  check('the first evening: the line is played to the end', await settles(async () => (await studyIs(page, 'phase')) === 'done', 9000), await studyIs(page, 'phase'));
  await settles(async () => (await lineOf(page))?.tries === 1, 6000);
  const born = await lineOf(page);
  check('…and it comes back tomorrow: one try, the day after in the calendar', born?.tries === 1 && born.due === dayOf('2027-05-10') + 1, JSON.stringify(born && { ...born, due: born.due - dayOf('2027-05-10') }));
  await to(page, '#/aperture');
  await ready(page);
  check('the same evening nothing is to review yet', (await entry(page).locator('[data-due]').count()) === 0);

  // The morning after: the line is back, in Aperture and in Allenati.
  page = await visit('2027-05-11T08:10:00+02:00', '#/aperture');
  await ready(page);
  check('the day after: the place is still taken', (await entry(page).locator('[data-slot="white"]').getAttribute('data-course')) === 'Italian Game');
  check('…and one line comes back today', (await entry(page).locator('[data-due]').getAttribute('data-due').catch(() => '')) === '1');
  await to(page, '#/allenati');
  check('Allenati proposes it with the errors', await settles(async () => (await page.locator('.ways a[data-lines]').getAttribute('data-lines').catch(() => '')) === '1', 12000), await page.locator('.ways').innerText().catch(() => ''));
  await page.locator('.ways a[data-lines]').click();
  check('…and leads to the review of that line', await settles(async () => (await hash(page)) === '#/aperture/ripasso' && (await studyIs(page, 'line').catch(() => '')) === ITALIAN, 12000), `${await hash(page)} ${await studyIs(page, 'line').catch(() => '')}`);
  await playLine(page);
  await settles(async () => (await studyIs(page, 'phase')) === 'done', 9000);
  await studying(page).getByRole('button', { name: 'Fine' }).click();
  check('the first review ends, and says so', await says(page, 'Una linea ripassata.'));
  const after = await lineOf(page);
  check('the line moved on: two tries, and it comes back later than tomorrow', after?.tries === 2 && after.level === born.level + 1 && after.due > dayOf('2027-05-11') + 1, JSON.stringify(after && { ...after, due: after.due - dayOf('2027-05-11') }));
  await to(page, '#/aperture');
  await ready(page);
  check('…and today nothing is left to review', (await entry(page).locator('[data-due]').count()) === 0);
  const requests = seenAll.flatMap((seen) => seen.requests);
  check('nothing left the browser', requests.every((url) => url.startsWith(BASE) || url.startsWith('data:') || url.startsWith('blob:')), requests.filter((url) => !url.startsWith(BASE) && !/^(data|blob):/.test(url)).slice(0, 3).join(' '));
  check('no errors in the console', seenAll.every((seen) => problems(seen).length === 0), seenAll.flatMap((seen) => problems(seen)).join(' | '));
  await context.close();
});

await group('A step without content is not there, and the count follows', async () => {
  const { page, seen } = await browse();
  const stepsAt = async (where) => {
    await to(page, where);
    await settles(async () => (await hash(page)) === where && (await course(page).getAttribute('data-course').catch(() => '')) !== '', 9000);
    await sleep(900);
    return { name: await course(page).getAttribute('data-course'), steps: await course(page).getAttribute('data-steps'), now: await course(page).locator('.now').innerText() };
  };
  const LONDON = await entry(page).locator('[data-starter="London System"]').getAttribute('href');
  const london = await stepsAt(LONDON);
  check('no typical mistake a source describes and Stockfish confirms: four steps, «Passo 1 di 4»', london.name === 'London System' && london.steps === 'idea moves replies try' && london.now.includes('Passo 1 di 4'), JSON.stringify(london));
  // A family no source describes: found by its name, opened from its card.
  await explore(page);
  await type(page, 'canard');
  await exploring(page).locator('.tile[data-family="Canard Opening"]').click();
  await settles(async () => (await course(page).getAttribute('data-course').catch(() => '')) === 'Canard Opening', 9000);
  await sleep(900);
  const canard = { steps: await course(page).getAttribute('data-steps'), now: await course(page).locator('.now').innerText() };
  check('no source for a family: no «L’idea», and no sentence in its place', !canard.steps.includes('idea') && !canard.steps.includes('trap') && canard.now.includes(`Passo 1 di ${canard.steps.split(' ').length}`) && (await says(page, 'Giochi col Bianco.')), JSON.stringify(canard));
  // A step can be opened out of order, and done again.
  await to(page, `${LONDON}/prova`);
  check('a later step opens before the earlier ones', await settles(async () => Number(await trying(page).getAttribute('data-trial').catch(() => -1)) >= 0, 20000));
  await to(page, `${LONDON}/errore`);
  check('a step this opening has not: the steps, not an empty screen', await settles(async () => (await course(page).getAttribute('data-course').catch(() => '')) === 'London System', 9000), await hash(page));
  // An opening is learned from the side that chooses it, whoever's game led here.
  await to(page, '#/aperture/impara/bianco/e2e4-c7c5-g1f3');
  check('moves of the Sicilian reached with White: its course is Black\'s', await settles(async () => (await course(page).getAttribute('data-course').catch(() => '')) === 'Sicilian Defense' && (await says(page, 'Difesa Siciliana')), 9000), await course(page).getAttribute('data-course').catch(() => ''));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The trial and fair play', async () => {
  const { page, seen } = await browse();
  const TRY = '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/prova';
  await to(page, TRY);
  check('the trial starts, with an engine', await settles(async () => (await trying(page).getAttribute('data-turn').catch(() => '')) === 'mine' && engines(page).length === 1, 30000), `${await trying(page).getAttribute('data-turn').catch(() => '')} ${engines(page).length}`);
  const g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  check('a real game begins: it takes the screen', await settles(async () => (await hash(page)) === '#/gioca' && (await page.locator(`[data-game="${g.id}"]`).count()) === 1, 8000), await hash(page));
  check('…and no engine is left', await settles(() => engines(page).length === 0, 8000), String(engines(page).length));
  const hits = app.hits.length;
  await to(page, TRY);
  await sleep(1500);
  check('during the game the trial does not open, and no engine is born or fetched', (await says(page, 'Torna disponibile a fine partita')) && (await trying(page).count()) === 0 && engines(page).length === 0 && app.hits.slice(hits).every((path) => !/stockfish/.test(path)), app.hits.slice(hits).join(' '));
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await to(page, TRY);
  check('after the game the trial starts again from the end of the line', await settles(async () => (await trying(page).getAttribute('data-turn').catch(() => '')) === 'mine' && Number(await trying(page).getAttribute('data-trial')) >= 1, 40000), await trying(page).getAttribute('data-turn').catch(() => ''));
  // A game by correspondence: the openings stay, the engine does not.
  fake.startGame({ color: 'black', speed: 'correspondence', source: 'friend', moves: [] });
  check('a game by correspondence: the engine is closed, and the trial says so', (await settles(() => engines(page).length === 0, 8000)) && (await settles(async () => (await trying(page).getAttribute('data-closed').catch(() => '')) === 'true', 8000)) && (await says(page, 'Stockfish adesso è chiuso: hai una partita in corso.')) && (await trying(page).getByRole('button', { name: /^Riprov/ }).count()) === 0, `${engines(page).length} ${await trying(page).locator('.say').innerText().catch(() => '')}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Esplora: boards to look at', async () => {
  const { page, seen } = await browse();
  await explore(page);
  check('it opens on the openings of 1. e4, the most played first', (await exploring(page).getByRole('button', { name: '1. e4', exact: true }).getAttribute('aria-pressed')) === 'true' && (await families(page)).slice(0, 5).join(' | ') === 'Sicilian Defense | Ruy Lopez | French Defense | Caro-Kann Defense | Italian Game', (await families(page)).slice(0, 6).join(' | '));
  const all = await families(page);
  check('…and nothing of mine is asked for at the entrance: no star, no status, no group', (await exploring(page).locator('.tabs').count()) === 0 && (await exploring(page).locator('[data-mine]').getAttribute('aria-pressed')) === 'false');
  check('every tile is a board with a name in Italian', (await exploring(page).locator('.tile').first().innerText()).startsWith('Difesa Siciliana') && (await exploring(page).locator('.tile .cb').count()) > 0, await exploring(page).locator('.tile').first().innerText());
  check('under the name one word, where a source gives it', (await exploring(page).locator('.tile[data-family="Sicilian Defense"] .tags').innerText()) === 'Vivace' && (await exploring(page).locator('.tile[data-family="Caro-Kann Defense"] .tags').innerText()) === 'Solida, per iniziare', await exploring(page).locator('.tile[data-family="Caro-Kann Defense"] .tags').innerText().catch(() => ''));
  check('only the boards in view are drawn', (await exploring(page).locator('.tile .cb').count()) < all.length, `${await exploring(page).locator('.tile .cb').count()} of ${all.length}`);
  await page.screenshot({ path: `${SHOTS}/aperture-esplora.png` });

  const firsts = {};
  for (const name of ['1. d4', '1. c4', '1. Cf3', 'Altro']) {
    await exploring(page).getByRole('button', { name, exact: true }).click();
    await sleep(250);
    firsts[name] = await families(page);
  }
  const everything = new Set([...all, ...Object.values(firsts).flat()]);
  check('the five first moves share out all 149 families, each once', everything.size === 149 && all.length + Object.values(firsts).flat().length === 149, `${everything.size} / ${all.length + Object.values(firsts).flat().length}`);
  check('…1. d4 begins with the Queen\'s Pawn openings', firsts['1. d4'].includes("Queen's Gambit Declined") && firsts['1. c4'].includes('English Opening') && firsts['1. Cf3'].includes('Réti Opening'), firsts['1. d4'].slice(0, 4).join(' | '));

  // Searching: a name, with or without accents, a code, the moves.
  await type(page, 'najdorf');
  check('a name: the family that has it, and which of its lines', (await families(page)).join() === 'Sicilian Defense' && /Najdorf/.test(await exploring(page).locator('.tile .tags').innerText()), await exploring(page).locator('.tile').innerText().catch(() => ''));
  check('…and the tile leads to that line', (await exploring(page).locator('.tile').getAttribute('href')).includes(`scheda/${NAJDORF.slice(0, 20)}`), await exploring(page).locator('.tile').getAttribute('href'));
  await type(page, 'reti');
  check('without accents', (await families(page)).includes('Réti Opening'), (await families(page)).join(' | '));
  await type(page, 'siciliana');
  check('the Italian name', (await families(page)).includes('Sicilian Defense'));
  await type(page, 'B90');
  check('a code', (await families(page)).join() === 'Sicilian Defense', (await families(page)).join(' | '));
  await type(page, '1. e4 c5');
  check('the moves, in Italian notation too', (await families(page)).includes('Sicilian Defense') && ((await type(page, '1. d4 Cf6 2. c4 g6')), (await families(page)).includes("King's Indian Defense")), (await families(page)).join(' | '));
  await type(page, 'zzzz');
  check('nothing found: it says so, with a way back', (await families(page)).length === 0 && (await exploring(page).getByRole('button', { name: 'Togli i filtri' }).count()) === 1);
  await exploring(page).getByRole('button', { name: 'Togli i filtri' }).click();
  await exploring(page).getByRole('button', { name: '1. e4', exact: true }).click();
  await settles(async () => (await families(page)).includes('Sicilian Defense'));

  // «Solo per iniziare».
  await exploring(page).locator('[data-beginners]').click();
  check('«Solo per iniziare» under 1. e4: the three to begin with', await settles(async () => (await families(page)).join(' | ') === 'Caro-Kann Defense | Scandinavian Defense | Italian Game' || (await families(page)).slice().sort().join(' | ') === 'Caro-Kann Defense | Italian Game | Scandinavian Defense'), (await families(page)).join(' | '));
  await exploring(page).locator('[data-beginners]').click();

  // A move on the large board narrows the list again.
  await clickMove(page, 'e2', 'e4');
  await clickMove(page, 'c7', 'c5');
  check('moves on the large board: only what passes from that position, by another order of moves too', (await settles(async () => (await exploring(page).getAttribute('data-board')) === 'e2e4-c7c5' && (await families(page))[0] === 'Sicilian Defense' && (await families(page)).length < 12 && !(await families(page)).includes('French Defense'), 5000)), `${await exploring(page).getAttribute('data-board')} ${(await families(page)).join(' | ')}`);
  await exploring(page).getByRole('button', { name: 'Togli l’ultima' }).click();
  check('«Togli l’ultima» goes back one move', await settles(async () => (await exploring(page).getAttribute('data-board')) === 'e2e4' && (await families(page)).length > 10));
  await exploring(page).getByRole('button', { name: 'Azzera la scacchiera' }).click();
  await settles(async () => (await exploring(page).getAttribute('data-board')) === '');

  // Over a tile the large board shows the opening.
  await exploring(page).locator('.tile[data-family="French Defense"]').hover();
  check('over a tile: the large board shows it', await settles(async () => JSON.stringify(await pieces(page)) === JSON.stringify(piecesAfter(['e2e4', 'e7e6'])), 4000));
  await exploring(page).getByRole('heading').first().hover();
  check('away: the board is as it was', await settles(async () => JSON.stringify(await pieces(page)) === JSON.stringify(piecesAfter([])), 4000));

  // From the places of Black: only the answers.
  await to(page, '#/aperture/esplora/d4');
  check('«Vedi tutte le risposte» to 1. d4: only Black\'s openings after 1. d4, and it says so', (await settles(async () => (await exploring(page).locator('[data-place]').getAttribute('data-place').catch(() => '')) === 'd4', 6000)) && (await families(page)).includes('Slav Defense') && !(await families(page)).includes("Queen's Gambit") && !(await families(page)).includes('London System'), (await families(page)).slice(0, 6).join(' | '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The card of an opening, one level below', async () => {
  const { page, seen } = await browse();
  await to(page, '#/aperture/impara/nero/e2e4-c7c5');
  await settles(async () => (await course(page).getAttribute('data-course').catch(() => '')) === 'Sicilian Defense', 9000);
  await course(page).locator('[data-variants]').click();
  check('«Tutte le varianti» opens the card', await settles(async () => (await hash(page)) === '#/aperture/scheda/e2e4-c7c5' && (await card(page).getAttribute('data-family').catch(() => '')) === 'Sicilian Defense', 9000), await hash(page));
  check('…with one way back: to the steps of the opening', (await sheet(page).locator('[data-up]').count()) === 1 && (await sheet(page).locator('[data-up]').innerText()).includes('Difesa Siciliana'), await sheet(page).locator('[data-up]').innerText());
  check('the card says which side studies it', (await card(page).getAttribute('data-side')) === 'black');
  const english = (await card(page).locator('.vars a').allInnerTexts()).filter((name) => /\b(Variation|Attack|Defense|Gambit|Line|System|Countergambit|Accepted|Declined|Closed|Open|Modern)\b/.test(name.split('\n')[0]));
  check('every variation is said in Italian: no chess word of its name is left in English', english.length === 0, english.slice(0, 5).join(' | '));
  check('the variations are all there to scroll', (await card(page).locator('.vars a').count()) > 5 && /Varianti\s+\d+/.test(await card(page).locator('.lines').innerText()), `${await card(page).locator('.vars a').count()} ${(await card(page).locator('.lines').innerText()).slice(0, 200)}`);
  await to(page, `#/aperture/scheda/${NAJDORF}`);
  check('a variation has its own card, with its moves', (await settles(async () => (await sheet(page).getAttribute('data-card')) === NAJDORF, 6000)) && (await card(page).innerText()).includes('Variante Najdorf') && (await card(page).locator('.mv button').count()) === 10, (await card(page).innerText()).slice(0, 200));
  await card(page).locator('.mv button').nth(1).click();
  check('a move of the card goes on the board', await settles(async () => JSON.stringify(await pieces(page)) === JSON.stringify(piecesAfter(['e2e4', 'c7c5'])), 4000));
  check('the three ways are one click away', (await card(page).locator('a.ways').getAttribute('href')).startsWith('#/aperture/nero/e2e4-c7c5'), await card(page).locator('a.ways').getAttribute('href'));
  await page.screenshot({ path: `${SHOTS}/aperture-scheda.png` });

  // Stars, how far I am, groups: all still here, and found again under «Le mie».
  await card(page).getByRole('button', { name: 'Preferita' }).click();
  await card(page).getByRole('button', { name: 'Da studiare' }).click();
  check('a star and a status are kept', await settles(async () => (await shelfOf(page))?.stars.join() === 'Sicilian Defense' && (await shelfOf(page)).status['Sicilian Defense'] === 'todo', 5000), JSON.stringify(await shelfOf(page)).slice(0, 200));
  await explore(page);
  await exploring(page).locator('[data-mine]').click();
  const tab = (name) => exploring(page).locator('.tab', { hasText: name }).first();
  check('«Le mie»: what I have begun, starred, marked, and my groups', (await settles(async () => (await exploring(page).locator('.tabs').count()) === 1)) && (await tab('Preferite').locator('small').innerText()) === '1' && (await tab('Da studiare').locator('small').innerText()) === '1', await exploring(page).locator('.tabs').innerText().catch(() => ''));
  await tab('Preferite').click();
  check('«Preferite»: the Sicilian, with its star', (await settles(async () => (await families(page)).join() === 'Sicilian Defense')) && (await exploring(page).locator('.tile .nm svg').count()) === 1, (await families(page)).join(' | '));
  await exploring(page).getByRole('button', { name: 'Gruppo', exact: true }).click();
  await page.keyboard.type('Contro 1. e4');
  await page.keyboard.press('Enter');
  check('a group of mine is made, and is empty', (await settles(async () => (await shelfOf(page))?.groups.length === 1 && (await tab('Contro 1. e4').getAttribute('aria-pressed')) === 'true', 5000)) && (await families(page)).length === 0, JSON.stringify((await shelfOf(page))?.groups));
  check('…an empty group says how to fill it', await says(page, 'scheda'));
  await exploring(page).getByRole('button', { name: 'Gruppo', exact: true }).click();
  await page.keyboard.type('contro 1. E4');
  check('two groups cannot have the same name', (await exploring(page).locator('.problem').innerText().catch(() => '')).length > 0, await exploring(page).locator('.problem').innerText().catch(() => 'nothing said'));
  await page.keyboard.press('Escape');
  await to(page, '#/aperture/scheda/e2e4-c7c5');
  await settles(async () => (await card(page).getAttribute('data-family').catch(() => '')) === 'Sicilian Defense', 6000);
  await card(page).getByRole('group', { name: 'In quali gruppi sta' }).getByRole('button', { name: 'Contro 1. e4' }).click();
  check('the card puts the opening in the group', await settles(async () => (await shelfOf(page)).groups[0].members.join() === 'Sicilian Defense', 5000));
  await explore(page);
  check('«Le mie» is remembered, with the group chosen', (await exploring(page).locator('[data-mine]').getAttribute('aria-pressed')) === 'true' && (await settles(async () => (await families(page)).join() === 'Sicilian Defense')), (await families(page)).join(' | '));
  await exploring(page).getByRole('button', { name: 'Rinomina il gruppo' }).click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Siciliane');
  await page.keyboard.press('Enter');
  check('a group is renamed', await settles(async () => (await shelfOf(page)).groups[0].name === 'Siciliane' && (await tab('Siciliane').count()) === 1, 5000), JSON.stringify((await shelfOf(page)).groups));
  await exploring(page).getByRole('button', { name: 'Elimina il gruppo' }).click();
  check('deleting asks twice', (await shelfOf(page)).groups.length === 1 && (await exploring(page).getByRole('button', { name: 'Elimina davvero' }).isVisible()));
  await exploring(page).getByRole('button', { name: 'Elimina davvero' }).click();
  check('…and then the group is gone, the opening is not', await settles(async () => (await shelfOf(page)).groups.length === 0 && (await shelfOf(page)).stars.join() === 'Sicilian Defense', 5000));

  // A line studied from the card, as before: made longer by the masters, with its place in the calendar.
  await to(page, '#/aperture/scheda/e2e4-c7c6-d2d4-d7d5');
  await settles(async () => (await sheet(page).getAttribute('data-card')) === 'e2e4-c7c6-d2d4-d7d5', 6000);
  await card(page).getByRole('link', { name: 'Studia questa linea' }).click();
  check('«Studia questa linea» opens the study from Black\'s side', await settles(async () => (await hash(page)) === '#/aperture/studia/nero/e2e4-c7c6-d2d4-d7d5' && (await studyIs(page, 'phase').catch(() => '')) === 'watch', 12000), await hash(page));
  const shown = (await studyIs(page, 'line')).split('-');
  check('the line is made longer with the moves the masters play most, one question at a time', shown.length > 4 && shown.length <= 16 && shown.slice(4).every((uci, i) => masters(shown.slice(0, 4 + i).join(',')).moves[0].uci === uci) && fake.overlaps === 0, shown.join('-'));
  await playLine(page, { slipAt: 1, slip: 'e7e5' });
  check('played to the end, a different move is not «wrong»', (await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000)) && Number(await studyIs(page, 'slips')) === 1);
  check('the line is in the calendar', (await shelfOf(page)).progress.black['e2e4 c7c6 d2d4 d7d5']?.tries === 1, JSON.stringify((await shelfOf(page)).progress.black));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('What I was studying is found again, in its place', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  const italian = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];
  const caro = ['e2e4', 'c7c6', 'd2d4', 'd7d5'];
  await settles(async () => (await stored(page, fake.account.id, 'meta')).length >= 0);
  // The shelf as the app of before left it: no places, no steps.
  await put(page, fake.account.id, 'meta', {
    key: 'openings:shelf',
    value: {
      stars: ['French Defense'],
      status: { 'Italian Game': 'doing', 'Caro-Kann Defense': 'known', 'Sicilian Defense': 'todo', "Queen's Gambit": 'doing' },
      groups: [{ id: 'g1', name: 'Da torneo', members: ['Italian Game', 'French Defense'] }],
      lines: [
        { color: 'white', ucis: italian },
        { color: 'black', ucis: caro },
      ],
      progress: { white: { [italian.join(' ')]: { level: 2, due: 1, learned: false, tries: 3 } }, black: { [caro.join(' ')]: { level: 5, due: 99999, learned: true, tries: 6 } } },
    },
  });
  await page.reload();
  await page.keyboard.press('4');
  await settles(async () => (await entry(page).getAttribute('data-ready').catch(() => '')) === 'true', 12000);
  const slot = (id) => entry(page).locator(`[data-slot="${id}"]`);
  check('the opening I was studying with White is in «Col Bianco»', await settles(async () => (await slot('white').getAttribute('data-course')) === 'Italian Game', 6000), await slot('white').getAttribute('data-course'));
  check('…with the progress it deserves: its line was played, so two steps are done', (await slot('white').locator('.bars').getAttribute('aria-label')).startsWith('2 passi fatti su') && (await slot('white').getByRole('link', { name: 'Continua' }).isVisible()), await slot('white').locator('.bars').getAttribute('aria-label'));
  check('the one I knew is in «Col Nero contro 1. e4», finished', (await slot('e4').getAttribute('data-course')) === 'Caro-Kann Defense' && /^(\d) passi fatti su \1$/.test(await slot('e4').locator('.bars').getAttribute('aria-label')) && (await slot('e4').getByRole('link', { name: 'Apri' }).isVisible()), await slot('e4').locator('.bars').getAttribute('aria-label'));
  check('a place nobody has stays free', (await slot('d4').getAttribute('data-course')) === '' && (await slot('d4').locator('[data-starter]').count()) === 2);
  check('the line that comes back today is there to review; the one main action is the next step', (await entry(page).locator('[data-due]').getAttribute('data-due')) === '1' && (await entry(page).getAttribute('data-main')) === 'white' && (await entry(page).locator('.b.primary').count()) === 1 && (await entry(page).locator('[data-slot="white"] .b.primary').innerText()) === 'Continua', `${await entry(page).getAttribute('data-main')}`);
  await page.screenshot({ path: `${SHOTS}/aperture-le-tue-ritrovate.png` });
  const kept = await shelfOf(page);
  check('nothing was taken away: stars, statuses, groups, lines and calendar', kept.stars.join() === 'French Defense' && Object.keys(kept.status).length === 4 && kept.groups[0].members.length === 2 && kept.lines.length === 2 && kept.progress.white[italian.join(' ')].tries === 3 && kept.progress.black[caro.join(' ')].learned === true && kept.settled === true, JSON.stringify(kept).slice(0, 400));

  await explore(page);
  await exploring(page).locator('[data-mine]').click();
  const tab = (name) => exploring(page).locator('.tab', { hasText: name }).first();
  check('«Le mie» finds them all: begun, starred, by status, by group', (await tab('Preferite').locator('small').innerText()) === '1' && (await tab('In corso').locator('small').innerText()) === '2' && (await tab('Le so').locator('small').innerText()) === '1' && (await tab('Da studiare').locator('small').innerText()) === '1' && (await tab('Da torneo').locator('small').innerText()) === '2', await exploring(page).locator('.tabs').innerText());

  // The old addresses lead to the new places.
  for (const [old, now] of [
    ['#/aperture/repertorio/bianco', '.zone.right.yours'],
    ['#/aperture/catalogo', '.zone.right.yours'],
    ['#/aperture/scheda/e2e4-c7c5', '.zone.right.sheet'],
    ['#/aperture/studia/nero/e2e4-c7c5', '.zone.right.study'],
    ['#/aperture/nero/e2e4-c7c5', '.zone.right.ways'],
  ]) {
    await to(page, old);
    check(`${old} still leads somewhere: ${now}`, await settles(async () => (await page.locator(now).count()) === 1, 9000), await hash(page));
  }

  // The review: the line of today, and the calendar moves on.
  await to(page, '#/aperture');
  await entry(page).getByRole('link', { name: 'Ripassa' }).click();
  check('«Ripassa» opens the line of today', await settles(async () => (await hash(page)) === '#/aperture/ripasso' && (await studyIs(page, 'line').catch(() => '')) === italian.join('-'), 9000), `${await hash(page)} ${await studyIs(page, 'line').catch(() => '')}`);
  await playLine(page);
  await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000);
  await studying(page).getByRole('button', { name: 'Fine' }).click();
  check('the review ends, and says so', await says(page, 'Una linea ripassata.'));
  const after = (await shelfOf(page)).progress.white[italian.join(' ')];
  check('the line moved on in the calendar: one more try, a later day', after.tries === 4 && after.level === 3 && after.due > 1, JSON.stringify(after));
  await page.getByRole('link', { name: 'Le tue aperture' }).first().click();
  check('…and nothing is left to review today', (await settles(async () => (await entry(page).getAttribute('data-ready').catch(() => '')) === 'true', 9000)) && (await entry(page).locator('[data-due]').count()) === 0);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The old repertoire comes along, with its calendar', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  // What the app of long before left in this browser: the copy of a Study, its lines and their calendar.
  const italian = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'];
  const gambit = ['d2d4', 'd7d5', 'c2c4'];
  await settles(async () => (await stored(page, fake.account.id, 'meta')).length >= 0);
  await put(page, fake.account.id, 'meta', {
    key: 'repertoire:white',
    value: {
      studyId: 'abcdefgh',
      chapters: [{ id: 'chapter1', name: 'Italiana', lines: [{ ucis: italian, sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] }], branched: false }],
      readAt: 1,
      pending: [{ ucis: gambit, sans: ['d4', 'd5', 'c4'] }],
      progress: { [italian.join(' ')]: { level: 2, due: 1, learned: false, tries: 3 } },
    },
  });
  await page.reload();
  const mark = page.locator('nav[aria-label="Sezioni"] li[data-id="allenati"]');
  check('before Aperture is even opened, the bar says a line comes back today', await settles(async () => (await mark.innerText().catch(() => '')).includes('una linea di apertura torna oggi'), 9000), await mark.innerText().catch(() => 'no mark'));
  await page.keyboard.press('3');
  const entrance = page.locator('.today .ways a[data-lines]');
  check('Allenati proposes it beside the errors', (await settles(async () => (await entrance.getAttribute('data-lines').catch(() => '')) === '1', 9000)) && (await entrance.innerText()).includes('1 linea torna oggi'), await entrance.innerText().catch(() => ''));
  await page.screenshot({ path: `${SHOTS}/allenati-linee.png` });

  await page.keyboard.press('4');
  await settles(async () => (await entry(page).getAttribute('data-ready').catch(() => '')) === 'true', 12000);
  check('it says the lines are here', await says(page, 'Le 2 linee del tuo repertorio sono qui, tra le tue aperture.'));
  check('the one I had played has the place of White, two steps done', (await settles(async () => (await entry(page).locator('[data-slot="white"]').getAttribute('data-course')) === 'Italian Game', 6000)) && (await entry(page).locator('[data-slot="white"] .bars').getAttribute('aria-label')).startsWith('2 passi fatti su'), await entry(page).locator('[data-slot="white"]').getAttribute('data-course'));
  const kept = await shelfOf(page);
  check('no progress was lost', kept?.lines.length === 2 && kept.progress.white[italian.join(' ')]?.tries === 3 && kept.progress.white[italian.join(' ')]?.level === 2 && kept.status['Italian Game'] === 'doing' && kept.status["Queen's Gambit"] === 'doing', JSON.stringify(kept).slice(0, 400));
  check('nothing was asked to Lichess about Studies', fake.log.every((entry) => !entry.path.includes('/study')));
  check('the line of today is offered', (await entry(page).locator('[data-due]').getAttribute('data-due')) === '1');
  await page.reload();
  await page.keyboard.press('4');
  await settles(async () => (await entry(page).getAttribute('data-ready').catch(() => '')) === 'true', 12000);
  await sleep(800);
  check('after a reload the lines are not announced again, and the place is still taken', !(await page.getByText('del tuo repertorio sono qui').count()) && (await entry(page).locator('[data-slot="white"]').getAttribute('data-course')) === 'Italian Game');
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Names in Italian, and the way from a game to its opening', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  const id = fake.sample.games.ids.find((g) => /Sicilian|Italian|French|Caro-Kann|Queen's Gambit/.test(fake.sample.games.raw(g).opening?.name ?? ''));
  const game = fake.sample.games.raw(id);
  await to(page, `#/rivedi/${id}/0`);
  const said = page.locator('.opening').first();
  check('Rivedi says the opening in Italian', (await settles(async () => (await said.count()) === 1 && /Siciliana|Italiana|Francese|Caro-Kann|Gambetto di Donna/.test(await said.innerText()), 12000)) && !(await said.innerText()).includes(game.opening.name.split(':')[0]), `${await said.innerText().catch(() => '')} / ${game.opening.name}`);
  await page.keyboard.press('Control+k');
  await page.keyboard.type(game.opening.name.split(':')[0].split(' ')[0].toLowerCase());
  await sleep(600);
  const found = await page.getByRole('dialog', { name: 'Cerca comandi' }).innerText();
  check('Ctrl+K says it in Italian too', /Siciliana|Italiana|Francese|Caro-Kann|Gambetto di Donna/.test(found), found.slice(0, 300));
  await page.keyboard.press('Escape');
  await to(page, '#/aperture/bianco/e2e4-c7c5');
  await filled(page);
  check('the three ways say the opening in Italian, the name of Lichess below', (await page.locator('.ways .name').innerText()) === 'Difesa Siciliana' && (await page.locator('.ways .english').innerText()) === 'Sicilian Defense', `${await page.locator('.ways .name').innerText()} / ${await page.locator('.ways .english').innerText().catch(() => '')}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The catalogue does not arrive, Lichess does not answer', async () => {
  {
    const { page } = await openPage(browser);
    await login(page, fake, BASE);
    // The catalogue is built by the worker, or in the page where a worker cannot start: the server refuses both files.
    app.refuse = /assets\/(catalogue|worker)/;
    const before = app.hits.length;
    await page.keyboard.press('4');
    check('the catalogue does not arrive: the screen says so, and how to try again', await settles(() => page.getByText('Il catalogo delle aperture non è arrivato. Ricarica la pagina per riprovare.').isVisible(), 15000), `${(await page.locator('.zone.right').first().innerText()).slice(0, 160)} // ${app.hits.slice(before).join(' ')} // before: ${app.hits.slice(0, before).filter((path) => /catalogue|ideas|worker/.test(path)).join(' ')}`);
    app.refuse = null;
    await page.context().close();
  }
  await sleep(500);
  {
    // The answers of my level cannot be asked: the step uses the masters' count of the catalogue, and says so.
    const { page, seen } = await browse();
    await sleep(1500);
    fake.once(/GET \/lichess/, { status: 429 });
    await to(page, '#/aperture/impara/nero/e2e4-c7c6/risposte');
    check('429 on the question about my level: the step opens all the same', await settles(async () => (await studying(page).count()) === 1 && ['watch', 'play'].includes(await studyIs(page, 'phase')), 12000), await hash(page));
    check('…and says the answers are the masters\'', /più giocate dai maestri, secondo Lichess/.test(await studying(page).locator('[data-note]').innerText()), await studying(page).locator('[data-note]').innerText().catch(() => ''));
    const during = asked('/lichess').length;
    await sleep(1500);
    check('…nothing more is asked meanwhile', asked('/lichess').length === during && fake.overlaps === 0);
    check('no errors in the console', problems(seen, { network: true }).filter((line) => !/Failed to load resource|ERR_/.test(line)).length === 0, problems(seen).join(' | '));
  }
});

await group('A game going on before Aperture is ever opened: not even the list is loaded', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  const g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  await settles(async () => (await page.locator(`[data-game="${g.id}"]`).count()) === 1, 8000);
  const hits = app.hits.length;
  await page.keyboard.press('4');
  check('during a game: Aperture is a quiet screen', (await says(page, 'Torna disponibile a fine partita')) && (await page.locator('.zone.ways, .zone.yours, .zone.learn, .zone.explore, .zone.sheet, .zone.trial, .zone.study').count()) === 0);
  await to(page, '#/aperture/scheda/e2e4-c7c5');
  await sleep(800);
  check('…its list, its search and its texts were not even loaded', app.hits.slice(hits).every((path) => !/catalogue|ideas|stockfish/.test(path)), app.hits.slice(hits).join(' '));
  await page.keyboard.press('Control+k');
  await page.keyboard.type('siciliana');
  await sleep(500);
  check('…and Ctrl+K finds no opening', (await page.getByRole('dialog', { name: 'Cerca comandi' }).innerText()).includes('Siciliana') === false, await page.getByRole('dialog', { name: 'Cerca comandi' }).innerText().catch(() => ''));
  await page.keyboard.press('Escape');
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await page.keyboard.press('4');
  check('after the game «Le tue aperture» opens', (await settles(async () => (await hash(page)) === '#/aperture')) && (await settles(async () => (await entry(page).getAttribute('data-ready').catch(() => '')) === 'true', 12000)));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A game begins while I look at openings', async () => {
  const { page, seen } = await start();
  await to(page, '#/aperture/bianco/e2e4-e7e5');
  await filled(page);
  const g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  check('a game begins: it takes the screen', await settles(async () => (await hash(page)) === '#/gioca' && (await page.locator(`[data-game="${g.id}"]`).count()) === 1, 8000), await hash(page));
  check('a game begins: the columns are gone', await settles(async () => (await page.locator('.zone.ways, .zone.yours, .zone.learn, .zone.explore, .zone.sheet, .zone.trial, .zone.study').count()) === 0), await page.locator('.zone').evaluateAll((list) => list.map((el) => el.className).join(' | ')));
  const mark = fake.log.length;
  await page.keyboard.press('4');
  check('during a game: Aperture is a quiet screen', (await says(page, 'Torna disponibile a fine partita')) && (await page.locator('.zone.ways, .zone.yours, .zone.learn, .zone.explore, .zone.sheet, .zone.trial, .zone.study').count()) === 0);
  for (const where of ['#/aperture', '#/aperture/esplora', '#/aperture/impara/nero/e2e4-c7c5', '#/aperture/impara/nero/e2e4-c7c5/idea', '#/aperture/impara/nero/e2e4-c7c5/prova', '#/aperture/bianco/e2e4', `#/aperture/scheda/${NAJDORF}`, '#/aperture/studia/nero/e2e4-c7c5', '#/aperture/ripasso']) {
    await to(page, where);
    await sleep(500);
    check(`during a game: ${where} does not open`, (await page.locator('.zone.ways, .zone.yours, .zone.learn, .zone.explore, .zone.sheet, .zone.trial, .zone.study').count()) === 0 && (await says(page, 'Torna disponibile a fine partita')));
  }
  check('during a game: no opening is asked', fake.log.slice(mark).every((entry) => entry.host !== 'explorer'), fake.log.slice(mark).map((entry) => entry.path).join(' '));
  await page.getByRole('link', { name: 'Torna alla partita' }).click();
  await settles(async () => (await page.locator(`[data-game="${g.id}"]`).count()) === 1);
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await to(page, '#/aperture/bianco/e2e4-e7e5');
  check('after the game: the openings are back, where they were', (await keyIs(page, 'white e2e4,e7e5')) && (await filled(page)));

  // A game by correspondence, started on the site: openings are allowed.
  fake.startGame({ color: 'black', speed: 'correspondence', source: 'friend', moves: [] });
  await sleep(800);
  const explorer_ = fake.log.filter((entry) => entry.host === 'explorer').length;
  await to(page, '#/aperture/bianco/e2e4-c7c5');
  check('correspondence only: the openings stay open, and are asked', (await keyIs(page, 'white e2e4,c7c5')) && (await filled(page)) && fake.log.filter((entry) => entry.host === 'explorer').length > explorer_);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});


await group('429 and no network in Aperture', async () => {
  fake.keepAlive = 100;
  const { page, seen } = await openPage(browser);
  await page.clock.install();
  await login(page, fake, BASE);
  fake.once(/GET \/lichess/, { status: 429 });
  await to(page, '#/aperture/bianco');
  await settles(async () => (await hash(page)) === '#/aperture/bianco');
  check('429: the columns say Lichess asks for a minute', await settles(async () => (await state(page, 'level')) === 'rate' && (await head(page, 'level')).includes('In pausa'), 8000), await head(page, 'level'));
  check('429: and why is said once, where the moves would be', await says(page, 'Troppe richieste: Lichess chiede una pausa di un minuto. Poi i conti arrivano da soli.'));
  check('429: every column waits, none is asked meanwhile', await settles(async () => (await state(page, 'masters')) === 'rate' && (await state(page, 'mine')) === 'rate'), `${await state(page, 'masters')} ${await state(page, 'mine')}`);
  await page.screenshot({ path: `${SHOTS}/aperture-429.png` });
  const during = () => fake.log.filter((entry) => !/stream/.test(entry.path)).length;
  const before = during();
  await to(page, '#/aperture/bianco/e2e4');
  await keyIs(page, 'white e2e4');
  await pass(page, 40_000);
  check('429: no request at all for the minute, whatever I open', during() === before, fake.log.slice(-4).map((entry) => entry.path).join(' '));
  await pass(page, 30_000);
  check('429: after the minute the columns fill by themselves', await filled(page, 12000), `${await state(page, 'mine')} ${await state(page, 'level')} ${await state(page, 'masters')}`);

  // The network is gone for one answer.
  fake.once(/GET \/masters/, 'drop');
  await to(page, '#/aperture/bianco/d2d4');
  await keyIs(page, 'white d2d4');
  check('no network: the column says so, the others are there', await settles(async () => (await state(page, 'masters')) === 'offline' && (await head(page, 'masters')).includes('Senza rete: riprovo da solo'), 12000), await head(page, 'masters'));
  // The fake keeps cutting that request for 150 ms of real time: the five seconds of the page must not pass
  // inside them, or the second try fails too and the third comes after fifteen.
  await sleep(500);
  await pass(page, 7000);
  check('…and it does: a few seconds later the column is full', await filled(page, 12000), `${await state(page, 'masters')} // ${tail(12)}`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('No network in Aperture: what fails is not asked again at once', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  const cutOnes = () => fake.log.filter((entry) => entry.host === 'explorer' && entry.path === '/masters' && entry.status === 0).length;
  const base = cutOnes();
  // The masters do not answer at all, for the column and for the search of where I leave them.
  fake.once(/GET \/masters/, 'drop', 400);
  await to(page, '#/aperture/bianco');
  check('the masters do not answer: the column says so', await settles(async () => (await state(page, 'masters')) === 'offline' && (await head(page, 'masters')).includes('Senza rete: riprovo da solo'), 12000), await head(page, 'masters').catch(() => ''));
  await sleep(2000);
  const cut = cutOnes() - base;
  // One for the column and one for the search, each sent once more by the browser itself at most.
  check(`…and nobody asks again at once: ${cut} requests cut in two seconds`, cut >= 1 && cut <= 4, tail(12));
  fake.rules.length = 0;
  check('the network is back: a few seconds later the column is full', await filled(page, 15000), `${await state(page, 'masters')} // ${tail(12)}`);
  check('…and the search goes on with the columns', await settles(() => fake.log.some((entry) => entry.host === 'explorer' && entry.path === '/masters' && entry.status === 200 && /play=[a-h]/.test(entry.query)), 15000), tail(12));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Aperture in the demo, without an account', async () => {
  const { page, seen } = await openPage(browser);
  await page.goto(`${BASE}?demo#/aperture/bianco/e2e4-e7e5-g1f3`);
  check('demo: the three columns fill', await filled(page));
  check('demo: the opening has its name, in Italian with the one of Lichess below', (await page.locator('.ways .english').innerText().catch(() => page.locator('.ways .name').innerText())) === masters('e2e4,e7e5,g1f3').opening.name, await page.locator('.ways .name').innerText());
  check('demo: it says the numbers of my level are example ones', await says(page, 'Nella demo i numeri del mio livello sono d’esempio.'));
  check('demo: the search for where I leave the masters ends, and says what it found', await settles(async () => ['found', 'none'].includes(await zone(page).getAttribute('data-search')), 15000), await zone(page).getAttribute('data-search'));
  await to(page, '#/aperture');
  check('demo: «Le tue aperture» opens, three places free', (await settles(async () => (await entry(page).getAttribute('data-ready').catch(() => '')) === 'true', 12000)) && (await entry(page).locator('[data-starter]').count()) === 8);
  await to(page, '#/aperture/impara/nero/e2e4-c7c6/risposte');
  check('demo: an answer of the other side says where its count comes from', (await settles(async () => (await studying(page).locator('[data-note]').count()) === 1, 12000)) && /più giocate dai maestri|Nella demo i numeri del tuo livello sono d’esempio\./.test(await studying(page).locator('[data-note]').innerText()), await studying(page).locator('[data-note]').innerText().catch(() => ''));
  await to(page, '#/aperture/impara/nero/e2e4-c7c6/prova');
  check('demo: the trial plays, without an account', await settles(async () => (await trying(page).getAttribute('data-turn').catch(() => '')) === 'mine' && Number(await trying(page).getAttribute('data-trial')) >= 1, 40000), await trying(page).getAttribute('data-turn').catch(() => ''));
  await to(page, '#/aperture/studia/bianco/e2e4-e7e5-g1f3-b8c6-f1c4');
  await playLine(page);
  check('demo: a line is studied to its end', await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000), await studyIs(page, 'phase'));
  check('demo: what I keep is kept for the demo, not for an account', (await shelfOf(page, 'demo'))?.status['Italian Game'] === 'doing', JSON.stringify(await shelfOf(page, 'demo'))?.slice(0, 200));
  check('demo: no request leaves the browser', fake.log.length === 0, fake.log.map((entry) => entry.path).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Sizes', async () => {
  for (const [w, h] of SIZES) {
    const { page, seen } = await openPage(browser, { viewport: { width: w, height: h } });
    const wide = w / h > 1.5;
    const shot = [[2560, 1080], [3440, 1440], [1920, 1080], [1720, 1080], [1366, 768], [390, 844]].some(([sw, sh]) => sw === w && sh === h);
    const oneScreen = async (name) => {
      if (wide) check(`${name} ${w}×${h}: everything on one screen`, await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
    };
    const look = async (name, file) => {
      await sleep(700);
      reportLayout(name, w, h, await measureLayout(page));
      await oneScreen(name);
      if (shot) await page.screenshot({ path: `${SHOTS}/${file}-${w}x${h}.png`, fullPage: w < 500 });
    };

    // The three ways.
    await page.goto(`${BASE}?demo#/aperture/bianco/e2e4-e7e5-g1f3`);
    await filled(page);
    await settles(async () => ['found', 'none'].includes(await zone(page).getAttribute('data-search')), 15000);
    await look('ways', 'aperture');
    // A step: the board moves a piece, nothing else moves.
    await page.locator('.ways .row a.move').first().click();
    await sleep(120);
    const props = await animatedProps(page);
    check(`ways ${w}×${h}: a step animates transform and opacity only`, props.every((prop) => prop === 'transform' || prop === 'opacity'), props.join(' '));
    await filled(page);

    // The entrance, an opening and its steps, the catalogue to look at, a card.
    await to(page, '#/aperture');
    await settles(async () => (await entry(page).getAttribute('data-ready').catch(() => '')) === 'true', 12000);
    await look('le tue aperture', 'aperture-le-tue');
    await to(page, '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4');
    await settles(async () => (await course(page).getAttribute('data-steps').catch(() => '')) === 'idea moves replies trap try', 12000);
    await look('course', 'aperture-impara');
    await to(page, '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/idea');
    await settles(async () => (await studyIs(page, 'phase').catch(() => '')) === 'watch', 12000);
    await look('course, the idea', 'aperture-impara-idea');
    await to(page, '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/risposte');
    await settles(async () => (await studying(page).locator('[data-note]').count()) === 1, 12000);
    await look('course, an answer', 'aperture-impara-risposte');
    await to(page, '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/errore');
    await settles(async () => (await studying(page).locator('[data-note]').count()) === 1 && (await studyIs(page, 'phase')) === 'watch', 12000);
    await look('course, the mistake', 'aperture-impara-errore');
    await to(page, '#/aperture/impara/bianco/e2e4-e7e5-g1f3-b8c6-f1c4/prova');
    await settles(async () => (await trying(page).getAttribute('data-turn').catch(() => '')) === 'mine', 40000);
    await look('course, the trial', 'aperture-impara-prova');
    await explore(page);
    await look('explore', 'aperture-esplora');
    // On a laptop the boards are smaller, so that more than two stand side by side.
    if (w === 1366 || w === 1536) {
      const across = await exploring(page).locator('.grid').evaluate((el) => {
        const tiles = [...el.querySelectorAll('.tile')].map((tile) => tile.getBoundingClientRect());
        return tiles.filter((box) => Math.abs(box.top - tiles[0].top) < 2).length;
      });
      check(`explore ${w}×${h}: at least three boards side by side`, across >= 3, String(across));
    }
    // Scrolling the boards moves nothing but the list: no animation of anything else starts.
    await exploring(page).locator('.grid').evaluate((el) => el.scrollBy(0, 600));
    await sleep(200);
    const scrolling = await animatedProps(page);
    check(`explore ${w}×${h}: scrolling animates transform and opacity only`, scrolling.every((prop) => prop === 'transform' || prop === 'opacity'), scrolling.join(' '));
    await exploring(page).locator('[data-mine]').click();
    await sleep(300);
    await look('explore, mine and empty', 'aperture-esplora-mie');
    await exploring(page).locator('[data-mine]').click();
    await to(page, `#/aperture/scheda/${NAJDORF}`);
    await settles(async () => (await sheet(page).getAttribute('data-card').catch(() => '')) === NAJDORF, 9000);
    await look('card', 'aperture-scheda');
    // Ideas, games and variations are there to read at every size: on a phone they flow with the page.
    const lower = await page.evaluate(() => {
      const tall = (sel) => Math.round(document.querySelector(`.sheet article.it ${sel}`)?.getBoundingClientRect().height ?? 0);
      const more = document.querySelector('.sheet article.it .more');
      return { more: more.clientHeight, ideas: tall('.ideas'), vars: tall('.vars'), flows: getComputedStyle(more).overflowY === 'visible' };
    });
    check(`card at ${w}x${h}: the ideas and the variations can be read`, lower.vars >= 100 && (lower.flows ? lower.more >= lower.ideas + lower.vars : lower.more >= 150), JSON.stringify(lower));

    // A line: shown, played, finished.
    await card(page).getByRole('link', { name: 'Studia questa linea' }).click();
    await settles(async () => (await studyIs(page, 'phase')) === 'watch', 12000);
    await look('study, watching', 'aperture-studio');
    await studying(page).getByRole('button', { name: 'Tocca a me' }).click();
    await settles(async () => (await studyIs(page, 'phase')) === 'play' && (await studyIs(page, 'turn')) === 'mine', 6000);
    const line = (await studyIs(page, 'line')).split('-');
    await clickMove(page, ...squares(line[1]));
    await settles(async () => Number(await studyIs(page, 'ply')) >= 3 && (await studyIs(page, 'turn')) === 'mine', 6000);
    const moving = await animatedProps(page);
    check(`study ${w}×${h}: a move animates transform and opacity only`, moving.every((prop) => prop === 'transform' || prop === 'opacity'), moving.join(' '));
    await look('study, playing', 'aperture-studio-gioca');
    await playLine(page);
    await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000);
    await look('study, finished', 'aperture-studio-finita');
    check(`${w}×${h}: no errors in the console`, problems(seen).length === 0, problems(seen).join(' | '));
    await page.context().close();
  }
});

await app.close();
await fake.close();
console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
