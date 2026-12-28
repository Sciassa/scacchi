/**
 * Aperture against the fake Lichess: the catalogue (finding an opening by
 * name, code, moves or position; stars, status and groups; the card; a line
 * studied to the end; the calendar; the old repertoire brought here; the
 * counts of my level), and the same position three ways (answers in pieces,
 * in another order, for a position already left; where I leave the masters).
 * The production build, with its Content-Security-Policy; no account.
 *
 *   npm run build && node e2e/aperture.mjs [filter]
 */
import { animatedProps, check, clickMove, failed, grouping, launch, login, measureLayout, openPage, pieces, piecesOf, problems, reportLayout, says, settles, SHOTS, SIZES, sleep, startApp } from './harness.mjs';
import { startFakeLichess } from './fake-lichess.mjs';
import { Chess } from 'chessops/chess';
import { parseUci } from 'chessops/util';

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

/* ---------- the catalogue ---------- */
const cat = (page) => page.locator('.zone.right.catalogue');
const catIs = (page, name) => cat(page).getAttribute(`data-${name}`);
const catReady = (page, ms = 9000) => settles(async () => (await catIs(page, 'catalogue')) === 'ready', ms);
const rowCount = async (page) => Number(await catIs(page, 'rows'));
const rowsAre = (page, n, ms = 4000) => settles(async () => (await rowCount(page)) === n, ms);
const families = (page) => page.locator('.catalogue .row').evaluateAll((list) => list.map((row) => row.dataset.family));
const field = (page) => page.getByRole('searchbox');
const type = async (page, text) => {
  await field(page).fill(text);
  await sleep(250);
};
const tab = (page, name) => page.locator('.catalogue .tab', { hasText: name }).first();
const tabCount = async (page, name) => Number(await tab(page, name).locator('small').innerText());
const card = (page) => page.locator('.catalogue article.it');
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

/** A logged-in page on the catalogue, open and counted. */
async function browse(options = {}) {
  const opened = await openPage(browser, options);
  await login(opened.page, fake, BASE);
  await opened.page.keyboard.press('4');
  await settles(async () => (await hash(opened.page)) === '#/aperture');
  await catReady(opened.page);
  await settles(async () => (await catIs(opened.page, 'counted')) === 'true', 9000);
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
  check('the name of the opening is one Lichess gives for this position', names.includes(await page.locator('.ways .name').innerText()), `${await page.locator('.ways .name').innerText()} / ${names.join(', ')}`);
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


await group('Per te: a card opens from the side its reason is about', async () => {
  const { page, seen } = await browse();
  await settles(async () => (await rowCount(page)) > 0, 6000);
  const sides = [];
  for (const row of await page.locator('.catalogue .row').all()) {
    const reason = await row.locator('.second').innerText();
    await row.locator('.open').click();
    const card = page.locator('.catalogue article.it');
    await settles(async () => (await card.getAttribute('data-family')) === (await row.getAttribute('data-family')));
    const chooser = (await card.innerText()).includes('La sceglie il Bianco.') ? 'white' : 'black';
    const expected = reason.startsWith('La scegli spesso') ? chooser : reason.startsWith('Te l’hanno giocata contro') ? (chooser === 'white' ? 'black' : 'white') : null;
    sides.push({ family: await row.getAttribute('data-family'), side: await card.getAttribute('data-side'), expected, pressed: await card.getByRole('radio', { checked: true }).or(card.locator('[aria-checked="true"], [aria-pressed="true"]')).first().innerText().catch(() => '') });
  }
  check('a card opens from the side its reason is about', sides.length > 0 && sides.every((entry) => entry.expected === null || entry.side === entry.expected), JSON.stringify(sides));
  await page.screenshot({ path: `${SHOTS}/catalogo-per-te-scheda.png` });

  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The catalogue: finding an opening', async () => {
  const { page, seen } = await browse();
  check('key 4 opens the catalogue: every opening Lichess names, in families', (await field(page).getAttribute('placeholder')).includes('3865 aperture') && (await tabCount(page, 'Tutte')) === 149, await field(page).getAttribute('placeholder'));
  const reasons = () => page.locator('.catalogue .row .second').allInnerTexts();
  check('it opens on what my games suggest, each with its reason and its numbers', (await tab(page, 'Per te').getAttribute('aria-pressed')) === 'true' && (await settles(async () => (await rowCount(page)) > 0 && (await reasons()).length > 0, 6000)) && (await reasons()).every((text) => /\d+ partite/.test(text)), (await reasons()).join(' / '));
  await page.screenshot({ path: `${SHOTS}/catalogo-per-te.png` });
  // The reason is under the name and as wide as the row, not squeezed beside the bar.
  const placed = await page.locator('.catalogue .row .open').evaluateAll((list) =>
    list.map((open) => {
      const box = (el) => el.getBoundingClientRect();
      const [name, reason, bar] = ['.nm', '.second', '.pop'].map((selector) => box(open.querySelector(selector)));
      const inner = box(open).width - parseFloat(getComputedStyle(open).paddingLeft) - parseFloat(getComputedStyle(open).paddingRight);
      return { under: reason.top >= name.bottom - 1 && reason.top >= bar.bottom - 1 && Math.abs(reason.left - name.left) < 1, wide: reason.width / inner };
    }),
  );
  check('the reason is under the name, as wide as the row', placed.length > 0 && placed.every((row) => row.under && row.wide > 0.97), JSON.stringify(placed));
  await tab(page, 'Tutte').click();
  check('«Tutte»: the 149 families', await rowsAre(page, 149));
  const counts = await page.locator('.catalogue .row .count').allInnerTexts();
  const exact = await page.locator('.catalogue .row .bar').evaluateAll((list) => list.map((bar) => bar.getAttribute('aria-label')));
  check('beside each bar, the count in short', counts.length > 5 && counts[0] === '1,4 milioni' && counts.every((text) => /^(\d{1,3}|\d\.\d{3}|\d{2,3} mila|1 milione|\d+(,\d)? milioni)$/.test(text)), counts.slice(0, 10).join(' / '));
  check('…and the whole number in the bar itself', exact.length === counts.length && /^1\.368\.125 partite dei maestri$/.test(exact[0]), exact[0]);
  const bars = await page.locator('.catalogue .row .bar i').evaluateAll((list) => list.map((bar) => new DOMMatrixReadOnly(getComputedStyle(bar).transform).a));
  check('…the most played by the masters first, the bar says how much', bars.length > 5 && bars[0] === 1 && bars.every((width, i) => i === 0 || width <= bars[i - 1] + 1e-6), bars.slice(0, 8).join(' '));
  check('…and only the rows in view are drawn', (await page.locator('.catalogue .row').count()) < 40, String(await page.locator('.catalogue .row').count()));
  await page.screenshot({ path: `${SHOTS}/catalogo-tutte.png` });

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('/');
  check('«/» goes to the search', await settles(() => field(page).evaluate((el) => el === document.activeElement)));
  await page.keyboard.type('najdorf');
  check('a name of a variation finds its opening', (await rowsAre(page, 1)) && (await families(page))[0] === 'Sicilian Defense', (await families(page)).join(' '));
  check('…and says how many lines match', /^1 apertura, \d+ linee\.$/.test((await page.locator('.catalogue .from').innerText()).trim()), await page.locator('.catalogue .from').innerText());
  const found = async (text) => {
    await type(page, text);
    return families(page);
  };
  check('an Italian name finds it too', (await found('siciliana'))[0] === 'Sicilian Defense');
  check('…without its accent', (await found('reti')).includes('Réti Opening'), (await families(page)).join(' '));
  check('…and the English one', (await found('caro-kann')).includes('Caro-Kann Defense'), (await families(page)).join(' '));
  check('an ECO code', (await found('B90')).includes('Sicilian Defense'), (await families(page)).join(' '));
  const english = await found('1. e4 c5 2. Nf3');
  const italian = await found('1. e4 c5 2. Cf3');
  check('the moves, in English and in Italian notation', english.length > 0 && english[0] === 'Sicilian Defense' && italian.join() === english.join(), `${english.join(' ')} // ${italian.join(' ')}`);
  check('nothing found is said, with a way back', (await found('zzzz')).length === 0 && (await says(page, 'Nessuna apertura per «zzzz».')));
  await page.locator('.catalogue .none').getByRole('button', { name: 'Azzera' }).click();
  check('«Azzera» brings the list back', await settles(async () => (await field(page).inputValue()) === '' && (await rowCount(page)) === 149));

  const chip = (name) => page.locator('.catalogue .chips').getByRole('button', { name, exact: true });
  await chip('Col Nero').click();
  const black = await rowCount(page);
  await chip('1. d4').click();
  const queen = await rowCount(page);
  check('filters: the answers of Black to 1. d4', black > 0 && black < 149 && queen > 0 && queen < black && (await families(page)).includes('Slav Defense'), `${black} ${queen} ${(await families(page)).slice(0, 5).join(' ')}`);
  await chip('Gambetti').click();
  const gambits = await rowCount(page);
  check('…and among them the gambits', gambits > 0 && gambits < queen && (await families(page)).some((name) => /Gambit/.test(name)), `${gambits} ${(await families(page)).slice(0, 5).join(' ')}`);
  await page.locator('.catalogue .search').getByRole('button', { name: 'Azzera' }).click();
  await rowsAre(page, 149);

  // A move on the board: the list narrows to the openings that pass there.
  await clickMove(page, 'e2', 'e4');
  check('a move on the board narrows the list', await settles(async () => (await catIs(page, 'board')) === 'e2e4' && (await rowCount(page)) < 149 && (await rowCount(page)) > 5), `${await catIs(page, 'board')} ${await rowCount(page)}`);
  await clickMove(page, 'c7', 'c5');
  check('…a second one narrows it more', await settles(async () => (await catIs(page, 'board')) === 'e2e4-c7c5' && (await families(page)).includes('Sicilian Defense') && (await rowCount(page)) <= 8), `${await rowCount(page)} ${(await families(page)).join(' ')}`);
  check('…and it says from which position', (await page.locator('.catalogue .from').innerText()).includes('1. e4 c5'), await page.locator('.catalogue .from').innerText());
  await page.screenshot({ path: `${SHOTS}/catalogo-posizione.png` });
  // The arrows belong to the board while it has the focus (they move its cursor): from anywhere else they walk the moves.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('ArrowLeft');
  check('the left arrow takes a move back', await settles(async () => (await catIs(page, 'board')) === 'e2e4'), await catIs(page, 'board'));
  await page.locator('.catalogue .from').getByRole('button', { name: 'Togli' }).click();
  check('«Togli» goes back to the whole list', await settles(async () => (await page.locator('.catalogue .from').count()) === 0 && (await rowCount(page)) === 149), `${await catIs(page, 'board')} ${await rowCount(page)}`);
  const asked_ = fake.log.filter((entry) => entry.host === 'explorer');
  check('browsing asks Lichess next to nothing: the counts are in the catalogue', asked_.length <= 3 && asked_.every((entry) => entry.path === '/lichess'), asked_.map((entry) => entry.path + entry.query.slice(0, 40)).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The card of an opening', async () => {
  const { page, seen } = await browse();
  await type(page, 'najdorf');
  await page.locator('.catalogue .row .open').first().click();
  check('a row opens its card, and the address says which', await settles(async () => (await hash(page)) === `#/aperture/scheda/${NAJDORF}` && (await catIs(page, 'card')) === NAJDORF), await hash(page));
  check('the Italian name, large, with the English one below', (await card(page).locator('h2').innerText()) === 'Difesa Siciliana' && (await card(page).innerText()).includes('Sicilian Defense') && (await card(page).innerText()).includes('B90'));
  check('the board shows the line', await settles(async () => (await catIs(page, 'board')) === NAJDORF));
  await card(page).locator('.mv button').nth(1).click();
  check('a move of the line takes the board there', await settles(async () => (await catIs(page, 'board')) === 'e2e4-c7c5'), await catIs(page, 'board'));
  await page.keyboard.press('ArrowRight');
  check('…and the arrows walk along it', await settles(async () => (await catIs(page, 'board')) === 'e2e4-c7c5-g1f3'), await catIs(page, 'board'));
  const ideas = await card(page).locator('.ideas').innerText();
  check('the ideas: what White wants, what Black wants, the typical mistake, and who describes it so', /Il Bianco\./.test(ideas) && /Il Nero\./.test(ideas) && /L’errore tipico\./.test(ideas) && (await card(page).locator('.ideas a[href*="wikibooks.org"], .ideas a[href*="wikipedia.org"]').count()) > 0, ideas.slice(0, 200));
  const games = card(page).locator('.games a');
  check('my games with it, each a link to Rivedi', (await games.count()) > 0 && /#\/rivedi\/\w+/.test(await games.first().getAttribute('href')), String(await games.count()));
  check('its variations, only those in view drawn', (await card(page).locator('.lines h3').innerText()).includes('400') && (await card(page).locator('.vars a').count()) < 60, await card(page).locator('.lines h3').innerText());
  await page.screenshot({ path: `${SHOTS}/catalogo-scheda.png` });
  await card(page).getByRole('link', { name: /Io, il mio livello, i maestri/ }).click();
  check('from the card to the three ways, on that position', (await settles(async () => /^#\/aperture\/(bianco|nero)\/e2e4-c7c5-g1f3$/.test(await hash(page)))) && (await filled(page)), await hash(page));
  await page.getByRole('link', { name: 'Catalogo' }).first().click();
  check('…and back to a card of the catalogue', await settles(async () => (await hash(page)).startsWith('#/aperture/scheda/') && (await card(page).count()) === 1), await hash(page));

  // An opening nobody wrote about has no ideas: nothing is made up for it.
  await to(page, '#/aperture/scheda/a2a3');
  check('an opening without a text of ours shows none', (await settles(async () => (await catIs(page, 'card')) === 'a2a3')) && (await card(page).locator('.ideas').count()) === 0);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Stars, how far I am, and groups of mine', async () => {
  const { page, seen } = await browse();
  await to(page, `#/aperture/scheda/${NAJDORF}`);
  await settles(async () => (await catIs(page, 'card')) === NAJDORF);
  const fav = card(page).getByRole('button', { name: 'Preferita' });
  await fav.click();
  check('the star makes it a favourite, from the card too', await settles(async () => (await fav.getAttribute('aria-pressed')) === 'true'));
  await card(page).getByRole('button', { name: 'Da studiare' }).click();
  await to(page, '#/aperture');
  await settles(async () => (await card(page).count()) === 0);
  check('the tabs count it', (await settles(async () => (await tabCount(page, 'Preferite')) === 1)) && (await tabCount(page, 'Da studiare')) === 1, `${await tabCount(page, 'Preferite')} ${await tabCount(page, 'Da studiare')}`);
  await tab(page, 'Da studiare').click();
  check('«Da studiare» lists it', (await rowsAre(page, 1)) && (await families(page))[0] === 'Sicilian Defense');

  // A group of mine.
  await page.locator('.catalogue .tab.add').click();
  const naming = page.getByRole('textbox', { name: 'Nome del gruppo' });
  await naming.fill('Contro 1. e4');
  await naming.press('Enter');
  check('a group of mine is made by naming it', await settles(() => tab(page, 'Contro 1. e4').isVisible()));
  check('…and it says how to fill it', await says(page, '«Contro 1. e4» è vuoto.'));
  await page.locator('.catalogue .tab.add').click();
  await page.getByRole('textbox', { name: 'Nome del gruppo' }).fill('contro 1. e4');
  check('the same name twice is refused, and it says why', await settles(async () => ((await page.locator('.catalogue .problem').count()) === 1 ? (await page.locator('.catalogue .problem').innerText()).length > 5 : false)), await page.locator('.catalogue .problem').innerText().catch(() => 'nothing said'));
  await page.getByRole('textbox', { name: 'Nome del gruppo' }).press('Escape');
  await to(page, `#/aperture/scheda/${NAJDORF}`);
  await settles(async () => (await card(page).count()) === 1);
  await card(page).locator('.groups').getByRole('button', { name: 'Contro 1. e4' }).click();
  await to(page, '#/aperture/scheda/e2e4-c7c6');
  await settles(async () => (await catIs(page, 'card')) === 'e2e4-c7c6');
  await card(page).locator('.groups').getByRole('button', { name: 'Contro 1. e4' }).click();
  await card(page).getByRole('button', { name: 'In corso' }).click();
  await to(page, '#/aperture');
  await tab(page, 'Contro 1. e4').click();
  check('an opening is put in a group from its card; the group lists them', (await rowsAre(page, 2)) && (await families(page)).sort().join() === 'Caro-Kann Defense,Sicilian Defense', (await families(page)).join(' '));
  await page.screenshot({ path: `${SHOTS}/catalogo-gruppo.png` });

  await page.getByRole('button', { name: 'Rinomina il gruppo' }).click();
  await page.getByRole('textbox', { name: 'Nuovo nome del gruppo' }).fill('Risposte a e4');
  await page.getByRole('button', { name: 'Salva' }).click();
  check('a group is renamed', await settles(async () => (await tab(page, 'Risposte a e4').isVisible()) && (await tab(page, 'Contro 1. e4').count()) === 0));

  // What is kept is kept in this browser, for this account.
  const kept = await shelfOf(page);
  check('all of it is kept in this browser, for this account', kept?.stars.join() === 'Sicilian Defense' && kept.status['Sicilian Defense'] === 'todo' && kept.status['Caro-Kann Defense'] === 'doing' && kept.groups.length === 1 && kept.groups[0].members.length === 2, JSON.stringify(kept)?.slice(0, 300));
  await page.reload();
  await catReady(page);
  check('after a reload it is all there', (await settles(async () => (await tabCount(page, 'Preferite')) === 1 && (await tabCount(page, 'In corso')) === 1)) && (await tab(page, 'Risposte a e4').isVisible()));
  check('nothing of this went to Lichess', fake.log.every((entry) => !entry.path.includes('/study')), fake.log.filter((entry) => entry.path.includes('/study')).map((entry) => entry.path).join(' '));

  await tab(page, 'Risposte a e4').click();
  await page.getByRole('button', { name: 'Elimina il gruppo' }).click();
  check('deleting a group asks first', (await says(page, 'Elimino «Risposte a e4»? Le aperture restano nel catalogo.')) && (await tab(page, 'Risposte a e4').isVisible()));
  await page.getByRole('button', { name: 'Elimina davvero' }).click();
  check('…and then it is gone, the openings are not', await settles(async () => (await tab(page, 'Risposte a e4').count()) === 0 && (await tabCount(page, 'Preferite')) === 1 && (await tabCount(page, 'In corso')) === 1));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Studying a line to its end', async () => {
  const { page, seen } = await browse();
  await to(page, '#/aperture/scheda/e2e4-c7c6-d2d4-d7d5');
  await settles(async () => (await catIs(page, 'card')) === 'e2e4-c7c6-d2d4-d7d5');
  check('the card says which side I would study it with', (await card(page).getAttribute('data-side')) === 'black');
  await card(page).getByRole('link', { name: 'Studia questa linea' }).click();
  check('«Studia questa linea» opens the study, and the address says which line', await settles(async () => (await hash(page)) === '#/aperture/studia/nero/e2e4-c7c6-d2d4-d7d5' && (await studying(page).count()) === 1), await hash(page));
  check('first the line is shown', await settles(async () => (await studyIs(page, 'phase')) === 'watch', 12000), await studyIs(page, 'phase'));
  const shown = (await studyIs(page, 'line')).split('-');
  const lengthened = fake.log.filter((entry) => entry.host === 'explorer' && entry.path === '/masters');
  check('the line is made longer with the moves the masters play most, asked one at a time', shown.length > 4 && shown.length <= 16 && shown.slice(0, 4).join('-') === 'e2e4-c7c6-d2d4-d7d5' && lengthened.length >= shown.length - 4 && fake.overlaps === 0, `${shown.join('-')} // ${lengthened.length} asked`);
  check('…and each added move is the one the masters play most there', shown.slice(4).every((uci, i) => masters(shown.slice(0, 4 + i).join(',')).moves[0].uci === uci), shown.join('-'));
  await page.screenshot({ path: `${SHOTS}/catalogo-studio-guarda.png` });

  // It stands still on its first move: from here I go, at my pace.
  const at = () => studyIs(page, 'at').then(Number);
  const reaches = (n) => settles(async () => (await at()) === n, 3000);
  const onBoard = (count, line = shown) => settles(async () => JSON.stringify(await pieces(page)) === JSON.stringify(piecesAfter(line.slice(0, count))), 4000);
  const steps = studying(page).getByRole('group', { name: 'Le mosse della linea' });
  const beside = () => studying(page).locator('.beside').innerText();
  const count = (n) => (String(n).length < 5 ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g, '.'));
  await sleep(1800);
  check('the line stands still on its first move: nothing plays by itself', (await at()) === 1 && (await studyIs(page, 'playing')) === 'false' && (await onBoard(1)));
  check('all the moves of the line are there, each one a button', (await studying(page).locator('.moves button').count()) === shown.length && (await studying(page).locator('.moves [aria-current=step]').innerText()).replace(/\s+/g, ' ').trim() === '1. e4');
  check('«Tocca a me» is there from the start', await studying(page).getByRole('button', { name: 'Tocca a me' }).isEnabled());
  await page.keyboard.press('ArrowRight');
  check('→: the next move of the line', (await reaches(2)) && (await onBoard(2)));
  await page.keyboard.press('ArrowLeft');
  check('←: the move before', (await reaches(1)) && (await onBoard(1)));
  await page.keyboard.press('ArrowUp');
  check('↑: the starting position', (await reaches(0)) && (await onBoard(0)));
  await page.keyboard.press('ArrowDown');
  check('↓: the end of the line', (await reaches(shown.length)) && (await onBoard(shown.length)));
  await page.keyboard.press('Home');
  await reaches(0);
  await studying(page).locator('.moves button').nth(3).click();
  check('a move of the line can be clicked', (await reaches(4)) && (await onBoard(4)));
  check('beside: the move, the name its position has, the other moves that have a name', /2… d5/.test(await beside()) && /Caro-Kann/.test(await beside()) && /Al suo posto si gioca anche/.test(await beside()) && (await studying(page).locator('.alts a').count()) > 0, (await beside()).replace(/\n+/g, ' | ').slice(0, 300));
  await steps.getByRole('button', { name: 'Mossa successiva' }).click();
  await reaches(5);
  // A move added by the masters: how often they played it is known already, from the answer that added it.
  const fifth = masters(shown.slice(0, 4).join(',')).moves[0];
  const games = fifth.white + fifth.draws + fifth.black;
  check('beside: how often the masters played the move, where it is known already', (await beside()).replace(/\s+/g, ' ').includes(`I maestri l’hanno giocata in ${count(games)} partite, secondo Lichess.`), (await beside()).replace(/\n+/g, ' | ').slice(0, 300));
  const askedSoFar = fake.log.length;
  check('below: the ideas of the opening, with who describes it so', /Le idee/.test(await beside()) && /Il Bianco\./.test(await beside()) && (await studying(page).locator('.beside .ideas a').count()) >= 1, (await beside()).slice(-300));
  await steps.getByRole('button', { name: 'Mossa precedente' }).click();
  await reaches(4);

  // «Fai scorrere» plays it; any step by hand is a pause.
  await page.keyboard.press('Home');
  await reaches(0);
  await steps.getByRole('button', { name: 'Fai scorrere' }).click();
  check('«Fai scorrere»: the line plays by itself', (await settles(async () => (await studyIs(page, 'playing')) === 'true')) && (await settles(async () => (await at()) >= 2, 4000)));
  await page.keyboard.press('Space');
  const stopped = await at();
  await sleep(1800);
  check('Spazio stops it where it is', (await studyIs(page, 'playing')) === 'false' && (await at()) === stopped && stopped < shown.length, `${stopped}`);
  await page.keyboard.press('Space');
  await settles(async () => (await at()) > stopped, 3000);
  await page.keyboard.press('ArrowLeft');
  const stepped = await at();
  await sleep(1600);
  check('a step by hand is a pause', (await studyIs(page, 'playing')) === 'false' && (await at()) === stepped);
  await steps.getByRole('button', { name: /Fai scorrere/ }).click();
  check('left to play, it stops at the end of the line', await settles(async () => (await at()) === shown.length && (await studyIs(page, 'playing')) === 'false', 14_000), `${await at()}`);
  // An arrow pressed twenty times in a hurry, and one held down.
  await page.evaluate(() => {
    for (let i = 0; i < 20; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
  });
  check('← twenty times at once: the start, and the board agrees', (await reaches(0)) && (await onBoard(0)));
  for (let i = 0; i < 20; i++) await page.keyboard.down('ArrowRight');
  await page.keyboard.up('ArrowRight');
  check('→ held down: the end of the line, and the board agrees', (await reaches(shown.length)) && (await onBoard(shown.length)));
  check('going through the line asked nothing of Lichess', fake.log.length === askedSoFar, fake.log.slice(askedSoFar).map((e) => e.path).join(' '));

  // My first move is 1... c6. Another one is not «wrong».
  const line = await playLine(page, { slipAt: 1, slip: 'e7e5' });
  check('another move is not called wrong: «In questa linea si gioca altro»', Number(await studyIs(page, 'slips')) === 1);
  check('the line is played to its end: my moves by hand, the opponent answers by itself', (await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000)) && Number(await studyIs(page, 'ply')) === line.length, `${await studyIs(page, 'phase')} ${await studyIs(page, 'ply')}/${line.length}`);
  check('the board is at the end of the line', (await pieces(page)).length > 0);
  check('it says how it went and when it comes back', await says(page, 'Finita, con un inciampo.'), await studying(page).locator('.say').innerText());
  const kept = await shelfOf(page);
  // The line keeps the name it has in the catalogue: the moves added by the masters may change, its place in the calendar must not.
  const progress = kept?.progress.black['e2e4 c7c6 d2d4 d7d5'];
  check('the line is in the calendar, and its opening is «In corso»', line.length > 4 && progress?.tries === 1 && kept.status['Caro-Kann Defense'] === 'doing', JSON.stringify(kept)?.slice(0, 300));
  await page.screenshot({ path: `${SHOTS}/catalogo-studio-finita.png` });

  // Once more, without slips; beside, the other answers the opponent had.
  check('when it is over the whole line can be gone through', (await studying(page).locator('.moves button').count()) === line.length && (await at()) === line.length);
  await page.keyboard.press('ArrowUp');
  check('…from its first position', (await reaches(0)) && (await onBoard(0, line)));
  await page.keyboard.press('End');
  await reaches(line.length);
  await studying(page).getByRole('button', { name: 'Ancora una volta' }).click();
  await settles(async () => (await studyIs(page, 'phase')) === 'play');

  // While I play it again: the moves already made can be looked at, never the ones still to come.
  await settles(async () => (await studyIs(page, 'turn')) === 'mine' && Number(await studyIs(page, 'ply')) === 1, 5000);
  await clickMove(page, ...squares(line[1]));
  await settles(async () => (await studyIs(page, 'turn')) === 'mine' && Number(await studyIs(page, 'ply')) === 3, 5000);
  check('in the play only the moves made are listed', (await studying(page).locator('.moves button').count()) === 3);
  await page.keyboard.press('ArrowLeft');
  check('←: a move already made', (await reaches(2)) && (await onBoard(2, line)) && (await says(page, 'Stai riguardando')));
  check('looking back: «Torna alla linea» takes the place of «Mostrami la mossa»', (await studying(page).getByRole('button', { name: 'Torna alla linea' }).isVisible()) && (await studying(page).getByRole('button', { name: 'Mostrami la mossa' }).count()) === 0);
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'End']) await page.keyboard.press(key);
  check('forward never shows the move still to find', (await reaches(3)) && (await onBoard(3, line)) && Number(await studyIs(page, 'ply')) === 3);
  await page.keyboard.press('ArrowUp');
  await reaches(0);
  await clickMove(page, ...squares(line[3]));
  await sleep(300);
  check('a touch on the board while looking back: the line comes back, nothing is played or counted', (await reaches(3)) && Number(await studyIs(page, 'ply')) === 3 && Number(await studyIs(page, 'slips')) === 0 && (await studyIs(page, 'turn')) === 'mine');
  // «Riguarda la linea»: back to looking, then from the start, and it is not an error.
  await clickMove(page, 'a7', 'a5');
  await settles(async () => Number(await studyIs(page, 'slips')) === 1);
  await studying(page).getByRole('button', { name: 'Riguarda la linea' }).click();
  check('«Riguarda la linea»: the line is looked at again, from its first move', (await settles(async () => (await studyIs(page, 'phase')) === 'watch')) && (await reaches(1)) && (await studying(page).locator('.moves button').count()) === line.length);
  await studying(page).getByRole('button', { name: 'Tocca a me' }).click();
  check('…and then it is played from the start, with nothing counted', (await settles(async () => (await studyIs(page, 'phase')) === 'play')) && Number(await studyIs(page, 'slips')) === 0 && Number(await studyIs(page, 'ply')) <= 1);
  check('while I play, beside: the other answers the opponent had, by name', await settles(async () => (await studying(page).locator('.others, .side').innerText().catch(() => '')).includes('poteva giocare') || (await says(page, 'poteva giocare')), 6000));
  await page.screenshot({ path: `${SHOTS}/catalogo-studio-gioca.png` });
  await playLine(page);
  check('once more, clean: «Senza errori»', (await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000)) && (await says(page, 'Senza errori.')), await studying(page).locator('.say').innerText());
  check('«Mostrami la mossa» was never needed, and is there', (await studying(page).getByRole('button', { name: 'Mostrami la mossa' }).count()) <= 1);
  await studying(page).getByRole('link', { name: 'Torna al catalogo' }).click();
  check('back to the catalogue: the opening is among those under way', (await settles(async () => (await hash(page)) === '#/aperture' || (await hash(page)).startsWith('#/aperture/scheda/'))) && (await catReady(page)), await hash(page));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The old repertoire comes to the catalogue, with its calendar', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  // What the app of before left in this browser: the copy of a Study, its lines and their calendar.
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
  check('before the catalogue is even opened, the bar says a line comes back today', await settles(async () => (await mark.innerText().catch(() => '')).includes('una linea di apertura torna oggi'), 9000), await mark.innerText().catch(() => 'no mark'));
  await page.keyboard.press('3');
  const entrance = page.locator('.today .ways a[data-lines]');
  check('Allenati proposes it beside the errors', (await settles(async () => (await entrance.getAttribute('data-lines').catch(() => '')) === '1', 9000)) && (await entrance.innerText()).includes('1 linea torna oggi'), await entrance.innerText().catch(() => 'no entrance'));
  await page.screenshot({ path: `${SHOTS}/allenati-linee.png` });

  await page.keyboard.press('4');
  await catReady(page);
  check('the catalogue says the lines are here', await says(page, 'Le 2 linee del tuo repertorio sono qui, tra quelle «In corso».'));
  check('their openings are «In corso»', await settles(async () => (await tabCount(page, 'In corso')) === 2), String(await tabCount(page, 'In corso')));
  check('…and the catalogue offers the line of today', (await says(page, 'Oggi torna una linea.')) && (await page.getByRole('link', { name: 'Ripassa' }).isVisible()));
  const kept = await shelfOf(page);
  check('no progress was lost', kept?.lines.length === 2 && kept.progress.white[italian.join(' ')]?.tries === 3 && kept.progress.white[italian.join(' ')]?.level === 2 && kept.status['Italian Game'] === 'doing' && kept.status["Queen's Gambit"] === 'doing', JSON.stringify(kept)?.slice(0, 400));
  check('nothing was asked to Lichess about Studies', fake.log.every((entry) => !entry.path.includes('/study')));

  await page.getByRole('link', { name: 'Ripassa' }).click();
  check('«Ripassa» opens the line of today', await settles(async () => (await hash(page)) === '#/aperture/ripasso' && (await studyIs(page, 'line').catch(() => '')) === italian.join('-'), 9000), `${await hash(page)} ${await studyIs(page, 'line').catch(() => '')}`);
  // The first move is made at once, while the catalogue is still fading: it belongs to the line, not to the catalogue.
  await playLine(page);
  check('played to its end', await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000));
  check('a move made while the catalogue faded was the line\'s, not the catalogue\'s', (await hash(page)) === '#/aperture/ripasso', await hash(page));
  await studying(page).getByRole('button', { name: 'Fine' }).click();
  check('the review ends, and sends to Allenati', (await says(page, 'Una linea ripassata.')) && (await page.getByRole('link', { name: 'Allenati' }).last().isVisible()));
  const after = (await shelfOf(page))?.progress.white[italian.join(' ')];
  check('the line moved on in the calendar: one more try, a later day', after?.tries === 4 && after.level === 3 && after.due > 1, JSON.stringify(after));
  check('the mark on the bar is gone', await settles(async () => !(await mark.innerText()).includes('torna oggi')), await mark.innerText());
  await page.reload();
  await page.keyboard.press('4');
  await catReady(page);
  await sleep(800);
  check('after a reload the lines are not announced again', !(await page.getByText('del tuo repertorio sono qui').count()) && (await tabCount(page, 'In corso')) === 2);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('How much it is played at my level', async () => {
  const { page, seen } = await browse();
  await tab(page, 'Tutte').click();
  await rowsAre(page, 149);
  const before = fake.log.filter((entry) => entry.host === 'explorer').length;
  await page.getByRole('radio', { name: 'Il mio livello' }).click();
  check('the counts of my level are asked only when I choose them', await settles(async () => (await catIs(page, 'level')) === 'ready', 30000), await catIs(page, 'level'));
  const asked_ = fake.log.slice(0).filter((entry) => entry.host === 'explorer').slice(before);
  check('…a few positions, one at a time', asked_.length > 0 && asked_.length <= 24 && asked_.every((entry) => entry.path === '/lichess') && fake.overlaps === 0, `${asked_.length} asked, ${fake.overlaps} together`);
  check('the bars are of my level now, and say so', (await page.locator('.catalogue .row .bar').first().getAttribute('aria-label')).includes('al tuo livello'), await page.locator('.catalogue .row .bar').first().getAttribute('aria-label'));
  await page.screenshot({ path: `${SHOTS}/catalogo-livello.png` });
  await page.reload();
  await catReady(page);
  await tab(page, 'Tutte').click();
  const again_ = fake.log.length;
  await page.getByRole('radio', { name: 'Il mio livello' }).click();
  check('they are kept: asked again, nothing leaves', (await settles(async () => (await catIs(page, 'level')) === 'ready', 9000)) && fake.log.slice(again_).every((entry) => entry.host !== 'explorer'), fake.log.slice(again_).map((entry) => entry.path).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('429 and no network in the catalogue', async () => {
  {
    const { page } = await browse();
    await sleep(1500);
    fake.once(/GET \/lichess/, { status: 429 });
    await page.getByRole('radio', { name: 'Il mio livello' }).click();
    check('429: it says Lichess asks for a minute, and when it can be tried again', (await settles(async () => (await catIs(page, 'level')) === 'rate', 9000)) && (await says(page, 'Troppe richieste: Lichess chiede una pausa di un minuto.')) && (await page.getByRole('button', { name: /Riprova tra/ }).isDisabled()), await catIs(page, 'level'));
    const during = fake.log.filter((entry) => entry.host === 'explorer').length;
    await sleep(1500);
    check('429: nothing more is asked meanwhile', fake.log.filter((entry) => entry.host === 'explorer').length === during);
    check('429: the catalogue stays usable', (await type(page, 'najdorf'), await rowsAre(page, 1)));
    await page.context().close();
  }
  await sleep(500);
  {
    const { page, seen } = await browse();
    await sleep(1500);
    fake.once(/GET \/lichess/, 'drop', 3);
    await page.getByRole('radio', { name: 'Il mio livello' }).click();
    check('no network: it says so, with a way to try again', (await settles(async () => (await catIs(page, 'level')) === 'offline', 12000)) && (await says(page, 'Senza rete non posso chiederlo a Lichess.')), await catIs(page, 'level'));
    fake.rules.length = 0;
    await sleep(600);
    await page.locator('.catalogue .pop-choice').getByRole('button', { name: 'Riprova' }).click();
    check('…and «Riprova» asks again', await settles(async () => (await catIs(page, 'level')) === 'ready', 30000), await catIs(page, 'level'));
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
  check('during a game: the catalogue is a quiet screen', (await says(page, 'Torna disponibile a fine partita')) && (await page.locator('.zone.ways, .zone.catalogue, .zone.study').count()) === 0);
  await to(page, '#/aperture/scheda/e2e4-c7c5');
  await sleep(800);
  check('…its list, its search and its texts were not even loaded', app.hits.slice(hits).every((path) => !/catalogue|ideas/.test(path)), app.hits.slice(hits).join(' '));
  await page.keyboard.press('Control+k');
  await page.keyboard.type('siciliana');
  await sleep(500);
  check('…and Ctrl+K finds no opening', (await page.getByRole('dialog', { name: 'Cerca comandi' }).innerText()).includes('Siciliana') === false, await page.getByRole('dialog', { name: 'Cerca comandi' }).innerText().catch(() => ''));
  await page.keyboard.press('Escape');
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await page.keyboard.press('4');
  check('after the game the catalogue opens', (await settles(async () => (await hash(page)) === '#/aperture')) && (await catReady(page)));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A game begins while I look at openings', async () => {
  const { page, seen } = await start();
  await to(page, '#/aperture/bianco/e2e4-e7e5');
  await filled(page);
  const g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  check('a game begins: it takes the screen', await settles(async () => (await hash(page)) === '#/gioca' && (await page.locator(`[data-game="${g.id}"]`).count()) === 1, 8000), await hash(page));
  check('a game begins: the columns are gone', await settles(async () => (await page.locator('.zone.ways, .zone.catalogue, .zone.study').count()) === 0));
  const mark = fake.log.length;
  await page.keyboard.press('4');
  check('during a game: Aperture is a quiet screen', (await says(page, 'Torna disponibile a fine partita')) && (await page.locator('.zone.ways, .zone.catalogue, .zone.study').count()) === 0);
  for (const where of ['#/aperture', '#/aperture/bianco/e2e4', `#/aperture/scheda/${NAJDORF}`, '#/aperture/studia/nero/e2e4-c7c5', '#/aperture/ripasso', '#/aperture/repertorio/bianco']) {
    await to(page, where);
    await sleep(500);
    check(`during a game: ${where} does not open`, (await page.locator('.zone.ways, .zone.catalogue, .zone.study').count()) === 0 && (await says(page, 'Torna disponibile a fine partita')));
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
  check('429: the columns say Lichess asks for a minute', await settles(async () => (await state(page, 'level')) === 'rate' && (await head(page, 'level')).includes('Troppe richieste: riprovo tra un minuto'), 8000), await head(page, 'level'));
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
  check('demo: the opening has its name', (await page.locator('.ways .name').innerText()) === masters('e2e4,e7e5,g1f3').opening.name, await page.locator('.ways .name').innerText());
  check('demo: it says the numbers of my level are example ones', await says(page, 'Nella demo i numeri del mio livello sono d’esempio.'));
  check('demo: the search for where I leave the masters ends, and says what it found', await settles(async () => ['found', 'none'].includes(await zone(page).getAttribute('data-search')), 15000), await zone(page).getAttribute('data-search'));
  await to(page, '#/aperture');
  check('demo: the catalogue opens, with what the example games suggest', (await catReady(page)) && (await settles(async () => (await catIs(page, 'counted')) === 'true' && (await rowCount(page)) > 0, 9000)), `${await catIs(page, 'counted')} ${await rowCount(page)}`);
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

    // The catalogue: the list, what my games suggest, a card.
    await to(page, '#/aperture');
    await catReady(page);
    await settles(async () => (await catIs(page, 'counted')) === 'true', 9000);
    await look('catalogue', 'catalogo');
    await tab(page, 'Tutte').click();
    await rowsAre(page, 149);
    await look('catalogue, all', 'catalogo-tutte');
    await to(page, `#/aperture/scheda/${NAJDORF}`);
    await settles(async () => (await catIs(page, 'card')) === NAJDORF);
    await look('card', 'catalogo-scheda');
    // Ideas, games and variations are there to read at every size: on a phone they flow with the page.
    const lower = await page.evaluate(() => {
      const tall = (sel) => Math.round(document.querySelector(`.catalogue article.it ${sel}`)?.getBoundingClientRect().height ?? 0);
      const more = document.querySelector('.catalogue article.it .more');
      return { more: more.clientHeight, ideas: tall('.ideas'), vars: tall('.vars'), flows: getComputedStyle(more).overflowY === 'visible' };
    });
    check(`card at ${w}x${h}: the ideas and the variations can be read`, lower.vars >= 100 && (lower.flows ? lower.more >= lower.ideas + lower.vars : lower.more >= 150), JSON.stringify(lower));

    // A line: shown, played, finished.
    await card(page).getByRole('link', { name: 'Studia questa linea' }).click();
    await settles(async () => (await studyIs(page, 'phase')) === 'watch', 12000);
    await look('study, watching', 'catalogo-studio');
    await studying(page).getByRole('button', { name: 'Tocca a me' }).click();
    await settles(async () => (await studyIs(page, 'phase')) === 'play' && (await studyIs(page, 'turn')) === 'mine', 6000);
    const line = (await studyIs(page, 'line')).split('-');
    await clickMove(page, ...squares(line[1]));
    await settles(async () => Number(await studyIs(page, 'ply')) >= 3 && (await studyIs(page, 'turn')) === 'mine', 6000);
    const moving = await animatedProps(page);
    check(`study ${w}×${h}: a move animates transform and opacity only`, moving.every((prop) => prop === 'transform' || prop === 'opacity'), moving.join(' '));
    await look('study, playing', 'catalogo-studio-gioca');
    await playLine(page);
    await settles(async () => (await studyIs(page, 'phase')) === 'done', 8000);
    await look('study, finished', 'catalogo-studio-finita');
    check(`${w}×${h}: no errors in the console`, problems(seen).length === 0, problems(seen).join(' | '));
    await page.context().close();
  }
});

await app.close();
await fake.close();
console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
