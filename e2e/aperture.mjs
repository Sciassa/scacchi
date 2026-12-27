/**
 * Aperture against the fake Lichess: the same position three ways (answers
 * in pieces, in another order, for a position already left), where I leave
 * the masters, the repertoire in a Study (changed elsewhere, full, the
 * network falling half way through a write) and its training.
 * The production build, with its Content-Security-Policy; no account.
 *
 *   npm run build && node e2e/aperture.mjs [filter]
 */
import { animatedProps, check, clickMove, failed, grouping, launch, login, measureLayout, openPage, pieces, problems, reportLayout, says, settles, SHOTS, SIZES, sleep, startApp } from './harness.mjs';
import { startFakeLichess } from './fake-lichess.mjs';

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
const book = (page) => page.locator('.ways .book');
const bookText = (page) => book(page).innerText();
const bookState = (page) => zone(page).getAttribute('data-book');
const total = (t) => t.white + t.draws + t.black;
const explorer = (path, query) => fake.sample.answer({ method: 'GET', host: 'explorer', path, query: new URLSearchParams(query), body: '' });
const masters = (play) => explorer('/masters', { play }).json;
const mine = (play, color = 'white') => explorer('/player', { player: fake.account.id, color, play, speeds: 'rapid,classical' }).lines.at(-1);
const asked = (path) => fake.log.filter((entry) => entry.host === 'explorer' && entry.path === path);
const study = () => fake.sample.state.studies;
const chapterLines = () => study().flatMap((s) => s.chapters.map((c) => c.moves));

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

/** A logged-in page on Aperture, the three columns of the first position filled. */
async function start(options = {}) {
  const opened = await openPage(browser, options);
  await login(opened.page, fake, BASE);
  await opened.page.keyboard.press('4');
  await settles(async () => (await hash(opened.page)) === '#/aperture');
  await filled(opened.page);
  return opened;
}

/** Makes the Study of White and waits for it. */
async function makeStudy(page) {
  await settles(async () => (await bookState(page)) === 'none', 8000);
  await book(page).getByRole('button', { name: 'Crea lo Studio del Bianco' }).click();
  await settles(async () => (await bookState(page)) === 'ready' && study().length === 1, 8000);
}

/** Goes to a line and adds it to the repertoire. */
async function addLine(page, moves) {
  await to(page, `#/aperture/bianco/${moves}`);
  await keyIs(page, `white ${moves.replace(/-/g, ',')}`);
  const button = book(page).getByRole('button', { name: 'Aggiungi al repertorio' });
  await settles(async () => (await button.count()) === 1 && (await button.isEnabled()), 8000);
  await button.click();
}

await group('The same position, three ways', async () => {
  const { page, seen } = await start();
  check('key 4 opens Aperture, on the starting position', (await hash(page)) === '#/aperture' && (await zone(page).getAttribute('data-key')) === 'white ');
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
  check('a position already seen fills at once, from the archive', (await filled(page, 3000)) && againFor().length === 0, againFor().map((entry) => entry.path).join(' '));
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

await group('The repertoire lives in a Study on Lichess', async () => {
  const { page, seen } = await start();
  await settles(async () => (await bookState(page)) === 'none', 8000);
  check('no Study yet: it says where the repertoire lives, and makes nothing by itself', (await bookText(page)).includes('vive in uno Studio privato su Lichess') && fake.calls(/POST \/api\/study/).length === 0 && study().length === 0, await bookText(page));
  check('the Studies of mine were looked up, to find one made elsewhere', fake.calls(new RegExp(`GET /api/study/by/${fake.account.id}`)).length >= 1);
  await makeStudy(page);
  const made = fake.calls(/POST \/api\/study$/)[0];
  const form = new URLSearchParams(made.body);
  check('after my yes: one Study, private, that nobody else can use', form.get('visibility') === 'private' && form.get('name') === 'Scacchi: repertorio Bianco' && form.get('cloneable') === 'nobody' && form.get('shareable') === 'nobody' && form.get('chat') === 'nobody', made.body);

  // A line, added with one gesture from the three ways.
  await addLine(page, 'e2e4-e7e5-g1f3');
  check('a line is added with one gesture', await settles(async () => (await bookText(page)).includes('Questa linea è nel repertorio.') && chapterLines().includes('1. e4 e5 2. Nf3'), 8000), `${await bookText(page)} / ${chapterLines().join(' | ')}`);
  check('the Study was read again before writing', fake.calls(/GET \/api\/study\/\w{8}\.pgn/).length >= 2);
  check('the first line goes into the chapter Lichess made with the Study', study()[0].chapters.length === 1 && fake.calls(/POST \/api\/study\/\w+\/\w+\/moves/).length === 1);
  await addLine(page, 'd2d4-d7d5');
  await settles(() => chapterLines().includes('1. d4 d5'), 8000);
  const imported = fake.calls(/POST \/api\/study\/\w+\/import-pgn/)[0];
  check('another line is a new chapter, named after the opening, on my side', study()[0].chapters.length === 2 && new URLSearchParams(imported?.body).get('orientation') === 'white' && new URLSearchParams(imported?.body).get('name') === masters('d2d4,d7d5').opening.name, imported?.body);
  await addLine(page, 'e2e4-e7e5-g1f3-b8c6');
  check('a line made longer stays in its chapter', await settles(() => chapterLines().includes('1. e4 e5 2. Nf3 Nc6') && study()[0].chapters.length === 2, 8000), chapterLines().join(' | '));
  await to(page, '#/aperture');
  await filled(page);
  check('the moves of the repertoire are marked on their rows', await settles(async () => (await page.locator('.ways .row[data-uci="e2e4"] .mark').count()) === 1 && (await page.locator('.ways .row[data-uci="d2d4"] .mark').count()) === 1 && (await page.locator('.ways .row[data-uci="c2c4"] .mark').count()) === 0));
  check('it says how many lines there are, and links the Study on Lichess', (await bookText(page)).includes('2 linee nel repertorio del Bianco') && (await book(page).getByRole('link', { name: 'Apri lo Studio su Lichess' }).getAttribute('href')) === `https://lichess.org/study/${study()[0].id}`, await bookText(page));
  const kept = (await stored(page, fake.account.id, 'meta')).find((row) => row.key === 'repertoire:white');
  check('a copy is kept here, to use it without the network', kept?.value?.studyId === study()[0].id && kept.value.chapters.length === 2, JSON.stringify(kept?.value?.chapters?.map((c) => c.lines.length)));
  await page.screenshot({ path: `${SHOTS}/aperture-repertorio.png` });

  // The Study changed on Lichess, from another place.
  const s = study()[0];
  s.chapters = s.chapters.filter((c) => c.moves !== '1. d4 d5');
  s.chapters.push({ id: 'elsewher', name: 'English', orientation: 'white', moves: '1. c4 e5' });
  s.updatedAt += 1000;
  const writes = () => fake.calls(/POST \/api\/study\//).length;
  const before = writes();
  await addLine(page, 'g1f3-d7d5');
  check('changed elsewhere: nothing is written, the difference is shown and I am asked', await settles(async () => (await bookText(page)).includes('Lo Studio è cambiato su Lichess.'), 8000) && writes() === before, `${await bookText(page)} // ${tail()}`);
  const asked_ = (await bookText(page)).replace(/\s+/g, ' ');
  check('what is new there, and what is no longer there, move by move', asked_.includes('Là c’è in più: 1. c4 e5') && asked_.includes('Là non c’è più: 1. d4 d5'), asked_);
  await page.screenshot({ path: `${SHOTS}/aperture-cambiato.png` });
  await book(page).getByRole('button', { name: 'Lascia stare' }).click();
  await sleep(600);
  check('"Lascia stare": nothing is written', writes() === before && !chapterLines().includes('1. Nf3 d5'));
  await book(page).getByRole('button', { name: 'Aggiungi al repertorio' }).click();
  await settles(async () => (await bookText(page)).includes('Lo Studio è cambiato su Lichess.'), 8000);
  await book(page).getByRole('button', { name: 'Prendi da Lichess e aggiungi' }).click();
  check('"Prendi da Lichess e aggiungi": the version of Lichess, plus my line', await settles(() => chapterLines().includes('1. Nf3 d5'), 8000) && chapterLines().includes('1. c4 e5') && !chapterLines().includes('1. d4 d5'), chapterLines().join(' | '));
  check('nothing was ever deleted on Lichess', fake.calls(/DELETE /).filter((entry) => entry.path.includes('/study/')).length === 0 && study()[0].chapters.length === 3);
  await to(page, '#/aperture');
  await filled(page);
  check('the copy here is now the Study: the line that is gone is no longer marked', await settles(async () => (await page.locator('.ways .row[data-uci="c2c4"] .mark').count()) === 1 && (await page.locator('.ways .row[data-uci="d2d4"] .mark').count()) === 0));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A full Study, and a write cut half way', async () => {
  const { page, seen } = await start();
  await makeStudy(page);
  await addLine(page, 'e2e4-e7e5');
  await settles(() => chapterLines().includes('1. e4 e5'), 8000);

  // The network falls before the write arrives.
  fake.once(/POST \/api\/study\/\w+\/import-pgn/, 'drop');
  await addLine(page, 'd2d4-d7d5');
  check('the write never arrived: the line waits here, and it says so', await settles(async () => (await bookText(page)).includes('1 linea aspetta di essere scritta su Lichess.'), 12000) && !chapterLines().includes('1. d4 d5'), await bookText(page));
  check('…and it is part of the repertoire all the same', (await bookText(page)).includes('Questa linea è nel repertorio.'));
  // A browser sends a cut request again by itself, and the fake keeps cutting it for a moment: let that pass.
  await sleep(500);
  await book(page).getByRole('button', { name: 'Riprova' }).click();
  check('"Riprova": written, once', await settles(async () => chapterLines().filter((moves) => moves === '1. d4 d5').length === 1 && !(await bookText(page)).includes('aspetta'), 8000), `${chapterLines().join(' | ')} // ${await bookText(page)} // ${tail()}`);

  // The write arrives, the answer does not: trying again must not write it twice.
  fake.once(/POST \/api\/study\/\w+\/import-pgn/, 'dropAfter');
  await addLine(page, 'c2c4-e7e5');
  check('the answer was lost: here the line waits', await settles(async () => fake.calls(/POST \/api\/study\/\w+\/import-pgn/).length > 2 && (await bookText(page)).includes('1 linea aspetta di essere scritta su Lichess.'), 12000), await bookText(page));
  check('…though Lichess has it', chapterLines().filter((moves) => moves === '1. c4 e5').length === 1, `${chapterLines().join(' | ')} // ${tail()}`);
  await sleep(500);
  const imports = fake.calls(/POST \/api\/study\/\w+\/import-pgn/).length;
  await book(page).getByRole('button', { name: 'Riprova' }).click();
  check('"Riprova" reads the Study first: the line is there, and is not written twice', await settles(async () => !(await bookText(page)).includes('aspetta'), 8000) && chapterLines().filter((moves) => moves === '1. c4 e5').length === 1 && fake.calls(/POST \/api\/study\/\w+\/import-pgn/).length === imports, chapterLines().join(' | '));

  // 64 chapters: the limit of Lichess.
  const s = study()[0];
  for (let i = s.chapters.length; i < 64; i++) s.chapters.push({ id: `full${String(i).padStart(4, '0')}`, name: `Pieno ${i}`, orientation: 'white', moves: '1. b3 b6' });
  const writes = fake.calls(/POST \/api\/study\//).length;
  await addLine(page, 'g1f3-g8f6');
  // The Study changed (I filled it from here): the question comes first.
  await settles(async () => (await bookText(page)).includes('Lo Studio è cambiato su Lichess.'), 8000);
  await book(page).getByRole('button', { name: 'Prendi da Lichess e aggiungi' }).click();
  check('64 chapters: it says there is no room, and why', await settles(async () => (await bookText(page)).includes('Lo Studio ha già 64 capitoli'), 8000) && fake.calls(/POST \/api\/study\//).length === writes && study()[0].chapters.length === 64, await bookText(page));
  await page.screenshot({ path: `${SHOTS}/aperture-pieno.png` });
  await addLine(page, 'e2e4-e7e5-g1f3');
  check('64 chapters: a line can still be made longer in its own chapter', await settles(() => chapterLines().includes('1. e4 e5 2. Nf3'), 8000) && study()[0].chapters.length === 64, chapterLines().slice(0, 4).join(' | '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The Study was deleted on Lichess', async () => {
  const { page, seen } = await start();
  await makeStudy(page);
  await addLine(page, 'e2e4-e7e5');
  await settles(() => chapterLines().includes('1. e4 e5'), 8000);
  const old = study()[0].id;
  // Deleted there, by me, from the site.
  fake.sample.state.studies.length = 0;
  await addLine(page, 'd2d4-d7d5');
  check('the Study is gone: it says so, and the lines stay here', await settles(async () => (await bookText(page)).includes('Lo Studio non c’è più su Lichess. Le linee restano qui.'), 8000), await bookText(page));
  check('…and nothing is made by itself', study().length === 0 && fake.calls(/POST \/api\/study$/).length === 1);
  await to(page, '#/aperture');
  await filledAt(page, 'white ');
  check('the line kept here is still marked', (await page.locator('.ways .row[data-uci="e2e4"] .mark').count()) === 1);
  await book(page).getByRole('button', { name: 'Crea di nuovo lo Studio' }).click();
  // The line I was adding when the Study turned out to be gone was kept here too, and goes into the new one.
  check('after my yes: a new Study, with the lines kept here', await settles(() => study().length === 1 && study()[0].id !== old && chapterLines().includes('1. e4 e5') && chapterLines().includes('1. d4 d5'), 8000), chapterLines().join(' | '));
  check('…and the screen is back to normal', await settles(async () => (await bookText(page)).includes('2 linee nel repertorio del Bianco') && !(await bookText(page)).includes('non c’è più'), 8000), await bookText(page));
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

await group('Training the repertoire', async () => {
  // In the demo, with the clock of the page: the days must pass.
  const context = await browser.newContext({ viewport: { width: 2560, height: 1080 }, ignoreHTTPSErrors: true, timezoneId: 'Europe/Rome', reducedMotion: 'reduce' });
  const visit = async (time, where) => {
    const { page, seen } = await openPage(browser, { context });
    await page.clock.install({ time: new Date(time) });
    await page.goto(`${BASE}?demo${where}`);
    return { page, seen };
  };
  const drill = (page) => page.locator('.zone.right.drill');
  const phase = (page) => drill(page).getAttribute('data-drill');
  const text = (page) => page.locator('.drill .info').innerText();

  const first = await visit('2027-03-27T10:00:00+01:00', '#/aperture');
  let page = first.page;
  await filled(page);
  await settles(async () => (await bookState(page)) === 'none', 8000);
  await book(page).getByRole('button', { name: 'Crea lo Studio del Bianco' }).click();
  await settles(async () => (await bookState(page)) === 'ready', 8000);
  for (const moves of ['e2e4-e7e5-g1f3-b8c6-f1c4', 'd2d4-d7d5-c2c4']) {
    await addLine(page, moves);
    await settles(async () => (await bookText(page)).includes('Questa linea è nel repertorio.'), 8000);
  }
  check('in the demo the Study is an example one, and nothing leaves the browser', fake.log.length === 0, fake.log.map((entry) => entry.path).join(' '));
  await book(page).getByRole('link', { name: 'Allena il repertorio' }).click();
  check('"Allena il repertorio" opens the training', await settles(async () => (await hash(page)) === '#/aperture/repertorio/bianco' && (await phase(page)) === 'mine', 8000), `${await hash(page)} ${await phase(page)}`);
  check('two lines never met: both are in the run', (await page.locator('.zone.left.drill .ticks li').count()) === 2);

  // The first line, right all the way: the app plays Black's moves.
  await clickMove(page, 'e2', 'e4');
  check('the app plays the other side, I answer', await settles(async () => (await drill(page).getAttribute('data-ply')) === '2' && (await phase(page)) === 'mine', 6000), await drill(page).getAttribute('data-ply'));
  await clickMove(page, 'g1', 'f3');
  await settles(async () => (await drill(page).getAttribute('data-ply')) === '4' && (await phase(page)) === 'mine', 6000);
  await clickMove(page, 'f1', 'c4');
  check('a line right at the first meeting: on to the next by itself', await settles(async () => (await page.locator('.zone.left.drill .ticks li.right').count()) === 1 && (await drill(page).getAttribute('data-ply')) === '0' && (await phase(page)) === 'mine', 6000), `${(await text(page)).replace(/\s+/g, ' ')} ply ${await drill(page).getAttribute('data-ply')} ${await phase(page)} ${await page.locator('.zone.left.drill .ticks').innerHTML()}`);

  // The second: another move of my repertoire is not an error; a move outside it is.
  await clickMove(page, 'e2', 'e4');
  check('another move of my own repertoire is not an error, but not this line', (await says(page, 'Anche questa è nel tuo repertorio. Qui però alleno un’altra linea.')) && (await drill(page).getAttribute('data-ply')) === '0');
  await clickMove(page, 'g1', 'f3');
  check('a move that is not in the repertoire: it says so, without calling it a bad move', await says(page, 'Nel tuo repertorio qui c’è un’altra mossa.'));
  await clickMove(page, 'd2', 'd4');
  await settles(async () => (await drill(page).getAttribute('data-ply')) === '2' && (await phase(page)) === 'mine', 6000);
  await page.screenshot({ path: `${SHOTS}/aperture-allena.png` });
  await clickMove(page, 'c2', 'c4');
  check('the line got wrong waits for me, and says when it comes back', await settles(async () => (await phase(page)) === 'over' && (await text(page)).includes('Torna domani.'), 6000), await text(page));
  await page.locator('.drill .info .b.main').click();
  check('at the end a concrete sentence, never a mark', await settles(async () => (await phase(page)) === 'finished' && (await text(page)).replace(/\s+/g, ' ').includes('1 su 2. Torna domani 1 linea.'), 6000), await text(page));
  check('the end of the run leads to Gioca', (await page.locator('.drill .info .b.main').innerText()).trim() === 'Gioca' && (await page.locator('.drill .info .b.main').getAttribute('href')) === '#/gioca');
  await page.screenshot({ path: `${SHOTS}/aperture-allena-fine.png` });
  check('no errors in the console', problems(first.seen).length === 0, problems(first.seen).join(' | '));
  await page.close();

  // The same day: nothing to repeat. The line known at once does not come back by itself.
  ({ page } = await visit('2027-03-27T18:00:00+01:00', '#/aperture/repertorio/bianco'));
  check('the same day: nothing to repeat, and it says when the next comes back', await settles(async () => (await text(page)).includes('Niente da ripassare, oggi.') && (await text(page)).includes('La prossima domani.'), 8000), await text(page));
  check('I can go through all of them all the same', (await page.locator('.drill .info .b.main').innerText()).trim() === 'Ripassa tutte le 2 linee');
  await page.close();

  // The day after, across the change of the clock: only the line I got wrong.
  ({ page } = await visit('2027-03-28T09:00:00+02:00', '#/aperture/repertorio/bianco'));
  check('the day after: only the line I got wrong is back', await settles(async () => (await phase(page)) === 'mine' && (await page.locator('.zone.left.drill .ticks li').count()) === 1, 8000), await text(page));
  await clickMove(page, 'd2', 'd4');
  await settles(async () => (await drill(page).getAttribute('data-ply')) === '2' && (await phase(page)) === 'mine', 6000);
  await page.locator('.drill .info .quiet', { hasText: 'Mostrami la mossa' }).click();
  check('"Mostrami la mossa" plays the move of the repertoire, and the line counts as helped', await settles(async () => (await phase(page)) === 'over' && (await text(page)).includes('Con aiuto. Torna domani.') && (await pieces(page)).includes('wp@c4'), 6000), await text(page));
  await page.locator('.drill .info .b.main').click();
  await settles(async () => (await phase(page)) === 'finished', 6000);
  check('with help the line does not move on: it is back tomorrow', (await text(page)).replace(/\s+/g, ' ').includes('0 su 1. Torna domani 1 linea.'), await text(page));
  await page.close();
  await context.close();
});

await group('A token without the permissions for Studies', async () => {
  const token = fake.issueToken(['board:play', 'challenge:read', 'challenge:write']);
  const { context, page, seen } = await openPage(browser);
  await context.addInitScript(([k, value]) => localStorage.setItem(k, value), ['scacchi:lichess', JSON.stringify({ token, me: { id: fake.account.id, username: fake.account.username, ratings: { rapid: { rating: 1512, provisional: false } } } })]);
  await page.goto(`${BASE}#/aperture`);
  check('old token: the three ways work, they need no new permission', await filled(page), `${await state(page, 'mine')} ${await state(page, 'level')} ${await state(page, 'masters')}`);
  check('old token: one line says what the permission is for, and offers to log in again', (await says(page, 'Il repertorio vive nei tuoi Studi su Lichess: serve il permesso di leggerli e scriverli.')) && (await book(page).getByRole('button', { name: 'Accedi di nuovo' }).count()) === 1);
  check('old token: no Study is asked to Lichess', fake.calls(/\/api\/study/).length === 0);
  await page.keyboard.press('1');
  check('old token: Gioca works as before', await settles(async () => (await hash(page)) === '#/gioca' && (await page.locator('.go .b.main').innerText()).includes('Cerca avversario')));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A game begins while I look at openings', async () => {
  const { page, seen } = await start();
  await to(page, '#/aperture/bianco/e2e4-e7e5');
  await filled(page);
  const g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  check('a game begins: it takes the screen', await settles(async () => (await hash(page)) === '#/gioca' && (await page.locator(`[data-game="${g.id}"]`).count()) === 1, 8000), await hash(page));
  check('a game begins: the columns are gone', await settles(async () => (await page.locator('.zone.ways, .zone.drill').count()) === 0));
  const mark = fake.log.length;
  await page.keyboard.press('4');
  check('during a game: Aperture is a quiet screen', (await says(page, 'Torna disponibile a fine partita')) && (await page.locator('.zone.ways, .zone.drill').count()) === 0);
  for (const where of ['#/aperture/bianco/e2e4', '#/aperture/repertorio/bianco']) {
    await to(page, where);
    await sleep(500);
    check(`during a game: ${where} does not open`, (await page.locator('.zone.ways, .zone.drill').count()) === 0 && (await says(page, 'Torna disponibile a fine partita')));
  }
  check('during a game: no opening and no Study is asked', fake.log.slice(mark).every((entry) => entry.host !== 'explorer' && !entry.path.includes('/study')), fake.log.slice(mark).map((entry) => entry.path).join(' '));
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
  await page.keyboard.press('4');
  await settles(async () => (await hash(page)) === '#/aperture');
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
  await page.keyboard.press('4');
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
  check('demo: no request leaves the browser', fake.log.length === 0, fake.log.map((entry) => entry.path).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Sizes', async () => {
  for (const [w, h] of SIZES) {
    const { page, seen } = await openPage(browser, { viewport: { width: w, height: h } });
    await page.goto(`${BASE}?demo#/aperture/bianco/e2e4-e7e5-g1f3`);
    await filled(page);
    await settles(async () => ['found', 'none'].includes(await zone(page).getAttribute('data-search')), 15000);
    await sleep(900);
    reportLayout('ways', w, h, await measureLayout(page));
    const wide = w / h > 1.5;
    if (wide) check(`ways ${w}×${h}: everything on one screen`, await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
    const shot = [2560, 1720, 1366, 390].includes(w) && [1080, 768, 844].includes(h);
    if (shot) await page.screenshot({ path: `${SHOTS}/aperture-${w}x${h}.png`, fullPage: w < 500 });

    // A step: the board moves a piece, nothing else moves.
    await page.locator('.ways .row a.move').first().click();
    await sleep(120);
    const props = await animatedProps(page);
    check(`ways ${w}×${h}: a step animates transform and opacity only`, props.every((prop) => prop === 'transform' || prop === 'opacity'), props.join(' '));
    await filled(page);

    // The repertoire and its training.
    await settles(async () => ['none', 'ready'].includes(await bookState(page)), 8000);
    if ((await bookState(page)) === 'none') {
      await book(page).getByRole('button', { name: 'Crea lo Studio del Bianco' }).click();
      await settles(async () => (await bookState(page)) === 'ready', 8000);
    }
    await book(page).getByRole('button', { name: 'Aggiungi al repertorio' }).click();
    await settles(async () => (await bookText(page)).includes('Questa linea è nel repertorio.'), 8000);
    await sleep(400);
    reportLayout('ways, with a repertoire', w, h, await measureLayout(page));
    await to(page, '#/aperture/repertorio/bianco');
    await settles(async () => (await page.locator('.zone.right.drill').getAttribute('data-drill')) === 'mine', 8000);
    await sleep(1000);
    reportLayout('drill', w, h, await measureLayout(page));
    if (wide) check(`drill ${w}×${h}: everything on one screen`, await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
    if (shot) await page.screenshot({ path: `${SHOTS}/aperture-allena-${w}x${h}.png`, fullPage: w < 500 });
    check(`${w}×${h}: no errors in the console`, problems(seen).length === 0, problems(seen).join(' | '));
    await page.context().close();
  }
});

await browser.close();
await app.close();
await fake.close();
console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
