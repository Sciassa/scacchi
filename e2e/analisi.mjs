/**
 * The free board: both sides moved by hand, a position or a game pasted,
 * the board turned, Stockfish beside it; and its fair play, with the real
 * engine: during a game the section is closed and no engine exists.
 * The production build, with its Content-Security-Policy.
 *
 *   npm run build && node e2e/analisi.mjs [filter]
 */
import { startFakeLichess } from './fake-lichess.mjs';
import { check, clickMove, failed, grouping, launch, login, measureLayout, openPage, pieces, problems, reportLayout, says, settles, SHOTS, SIZES, sleep, startApp } from './harness.mjs';

const fake = await startFakeLichess();
const app = await startApp(4189);
const BASE = app.base;
const browser = await launch(fake);
const group = grouping(browser, fake);

const hash = (page) => page.evaluate(() => location.hash);
const to = (page, where) => page.evaluate((h) => (location.hash = h), where);
const left = (page) => page.locator('.zone.left.free');
const right = (page) => page.locator('.zone.right.free');
const shown = async (page) => `${await left(page).getAttribute('data-free')}/${await left(page).getAttribute('data-of')}`;
const isAt = (page, wanted, ms = 4000) => settles(async () => (await shown(page)) === wanted, ms);
const moves = async (page) => ((await right(page).locator('.moves').count()) ? (await right(page).locator('.moves').innerText()).replace(/\s+/g, ' ').trim() : '');
const engines = (page) => page.workers().filter((worker) => /stockfish/.test(worker.url())).length;
const engineSays = (page) => page.locator('[data-engine]').getAttribute('data-engine').catch(() => '');
const has = async (page, piece) => (await pieces(page)).includes(piece);
const local = (seen) => seen.requests.filter((url) => !url.startsWith(BASE) && !url.startsWith('data:') && !url.startsWith('blob:'));
/** English piece letters before a square: what the app never writes. */
const ENGLISH = /(^|[\s.…])[NBQK][a-h1-8x]/;

async function demo(options = {}) {
  const opened = await openPage(browser, options);
  await opened.page.goto(`${BASE}?demo#/analisi`);
  await right(opened.page).waitFor();
  return opened;
}

await group('The free board: both sides, by hand, with Stockfish beside', async () => {
  const { page, seen } = await demo();
  check('Analisi is in the bar, the sixth section', (await page.locator('nav a[aria-current=page]').innerText()).trim() === 'Analisi' && (await hash(page)) === '#/analisi');
  check('it opens on the starting position, White to move', (await isAt(page, '0/0')) && (await says(page, 'Muove il Bianco.')));

  await clickMove(page, 'e2', 'e4');
  check('a move of White is made', (await isAt(page, '1/1')) && (await has(page, 'wp@e4')));
  await clickMove(page, 'e7', 'e5');
  check('and then one of Black, by the same hand', (await isAt(page, '2/2')) && (await has(page, 'bp@e5')) && (await says(page, 'Muove il Bianco.')));
  await clickMove(page, 'd7', 'd5');
  await sleep(300);
  check('out of turn nothing moves', (await shown(page)) === '2/2' && (await has(page, 'bp@d7')));
  await clickMove(page, 'g1', 'f3');
  check('the moves are written in Italian', (await isAt(page, '3/3')) && (await moves(page)) === '1. e4 e5 2. Cf3', await moves(page));

  check('Stockfish looks at the position: a number, and in words', (await settles(async () => (await engineSays(page)) === 'done', 40_000)) && /^[+−]?\d+,\d$/.test((await page.locator('[data-value]').innerText()).trim()), await left(page).innerText());
  const choices = await page.locator('.choice .line').allInnerTexts();
  check('three lines, each from the move to play here', choices.length === 3 && choices.every((line) => /^2…/.test(line)), choices.join(' | '));
  check('in Italian notation, never the English one', !ENGLISH.test(choices.join(' ')) && /C|A|T|D/.test(choices.join(' ')), choices.join(' | '));
  check('who looks is said: Stockfish, in this browser', await says(page, 'Analisi di Stockfish, in questo browser'));
  check('one engine, and only one', engines(page) === 1, String(engines(page)));

  const first = (await page.locator('.choice').first().getAttribute('title')).replace('Gioca ', '');
  await page.locator('.choice').first().click();
  check('a line is played with a click: its first move is on the board', (await isAt(page, '4/4')) && (await moves(page)).endsWith(first), `${first} | ${await moves(page)}`);
  check('and Stockfish looks at the new position', await settles(async () => (await engineSays(page)) === 'done' && /^3\. /.test((await page.locator('.choice .line').first().innerText()).trim()), 40_000));

  // Going through the moves, with the keys of the whole app.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  check('← goes back, the line stays', (await isAt(page, '2/4')) && (await has(page, 'wn@g1')));
  await page.keyboard.press('ArrowUp');
  check('↑ is the first position', await isAt(page, '0/4'));
  await page.keyboard.press('ArrowDown');
  check('↓ is the last', await isAt(page, '4/4'));
  await right(page).locator('.moves button').nth(1).click();
  check('a move in the list is a place to go', await isAt(page, '2/4'));
  await clickMove(page, 'g1', 'f3');
  check('the move the line already has only goes on', await isAt(page, '3/4'));
  await page.keyboard.press('ArrowLeft');
  await clickMove(page, 'b1', 'c3');
  check('another move cuts what followed', (await isAt(page, '3/3')) && (await moves(page)) === '1. e4 e5 2. Cc3', await moves(page));

  // The board turns.
  const side = () => page.locator('.stage .cb').getAttribute('data-side');
  await page.getByRole('button', { name: 'Gira' }).click();
  check('«Gira» turns the board', await settles(async () => (await side()) === 'black'));

  // A reload finds everything where it was.
  await page.reload();
  await right(page).waitFor();
  check('after a reload: the same line, the same place, the same side', (await isAt(page, '3/3')) && (await moves(page)) === '1. e4 e5 2. Cc3' && (await settles(async () => (await side()) === 'black')), `${await shown(page)} ${await moves(page)}`);

  // Starting again takes two presses when there is something to lose.
  const clear = page.locator('[data-clear]');
  await clear.click();
  check('«Da capo» asks first', (await settles(async () => (await clear.innerText()).trim() === 'Cancello le mosse?')) && (await shown(page)) === '3/3');
  await clear.click();
  check('and then the board is empty of moves', (await isAt(page, '0/0')) && (await has(page, 'wn@b1')));

  // Stockfish can be switched off.
  await page.getByRole('switch', { name: 'Stockfish' }).click();
  check('switched off, it says so and shows no number', (await says(page, 'Spento: la scacchiera è solo tua.')) && (await page.locator('[data-value]').count()) === 0);
  await clickMove(page, 'd2', 'd4');
  await sleep(600);
  check('and a move asks it nothing', (await page.locator('.choice').count()) === 0);

  check('nothing left the browser', local(seen).length === 0, local(seen).slice(0, 3).join(' '));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('A position or a game, pasted', async () => {
  const { page, seen } = await demo();
  const field = page.locator('#free-paste');
  const open = page.getByRole('button', { name: 'Apri' });
  const said = async () => (await page.locator('#free-said').innerText()).trim();

  check('nothing to open, the button is off', await open.isDisabled());
  await field.fill('1. e4 e5 2. Cf3 Cc6 3. Ac4 Ac5 4. O-O Cf6');
  await open.click();
  check('a game in Italian notation opens at its last move', (await isAt(page, '8/8')) && (await said()) === 'Partita aperta: 8 mosse.' && (await has(page, 'wk@g1')), `${await shown(page)} ${await said()}`);
  check('and is written back the same way', (await moves(page)) === '1. e4 e5 2. Cf3 Cc6 3. Ac4 Ac5 4. O-O Cf6', await moves(page));

  await field.fill('[Event "Parigi"]\n[White "Morphy"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 {un commento} 4. dxe5 1-0');
  await open.click();
  check('a PGN with headers and comments, in English notation', (await isAt(page, '7/7')) && (await moves(page)) === '1. e4 e5 2. Cf3 d6 3. d4 Ag4 4. dxe5', await moves(page));

  await field.fill('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1');
  await open.click();
  check('a FEN opens the position, with no moves', (await isAt(page, '0/0')) && (await said()) === 'Posizione aperta.' && (await pieces(page)).length === 3, (await pieces(page)).join(' '));
  await clickMove(page, 'e1', 'd2');
  check('and the moves from there count from its number', (await isAt(page, '1/1')) && (await moves(page)) === '1. Rd2', await moves(page));

  await field.fill('8/8/8/4k3/8/8/4K3/4K3 w - - 0 1');
  await open.click();
  check('a position the rules do not allow is refused, and it is said', (await settles(async () => (await said()) === 'Questa posizione non è possibile secondo le regole.')) && (await shown(page)) === '1/1', await said());
  await field.fill('ciao a tutti');
  await open.click();
  check('words that are no game are refused too', await settles(async () => /Non riconosco/.test(await said())), await said());

  // A game that ends: the rules say so, and Stockfish is not asked.
  await field.fill('1. f3 e5 2. g4 Dh4#');
  await open.click();
  check('mate is said by the rules, and the board takes no more moves', (await isAt(page, '4/4')) && (await says(page, 'Scacco matto.')) && (await page.locator('.choice').count()) === 0);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('The free board and fair play', async () => {
  const { page, seen } = await openPage(browser);
  await login(page, fake, BASE);
  await page.keyboard.press('6');
  await right(page).waitFor();
  await clickMove(page, 'e2', 'e4');
  check('with an account: the board, and one engine', (await isAt(page, '1/1')) && (await settles(async () => (await engineSays(page)) === 'done' && engines(page) === 1, 40_000)), `${await engineSays(page)} ${engines(page)}`);

  const g = fake.startGame({ color: 'white', source: 'friend', moves: [] });
  check('a real game begins: it takes the screen', await settles(async () => (await hash(page)) === '#/gioca' && (await page.locator(`[data-game="${g.id}"]`).count()) === 1, 8000), await hash(page));
  check('…and no engine is left', await settles(() => engines(page) === 0, 8000), String(engines(page)));
  const hits = app.hits.length;
  await to(page, '#/analisi');
  await sleep(1500);
  check('during the game the free board does not exist: no board to try moves on, no engine born or fetched', (await says(page, 'Torna disponibile a fine partita')) && (await right(page).count()) === 0 && engines(page) === 0 && app.hits.slice(hits).every((path) => !/stockfish/.test(path)), app.hits.slice(hits).join(' '));
  check('the large board does not take a move there', (await page.locator('.stage .cb.cb-live-input').count()) === 0);

  fake.opponent(g.id).resign();
  await settles(async () => (await hash(page)) === '#/gioca' || true);
  await to(page, '#/gioca');
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await to(page, '#/analisi');
  check('after the game the line is found where it was, and Stockfish looks again', (await settles(async () => (await right(page).count()) === 1 && (await shown(page)) === '1/1', 8000)) && (await settles(async () => (await engineSays(page)) === 'done', 40_000)), await shown(page).catch(() => ''));

  // A game by correspondence: the board stays, the engine does not.
  fake.startGame({ color: 'black', speed: 'correspondence', source: 'friend', moves: [] });
  check('a game by correspondence: the engine is closed, and the board says so', (await settles(() => engines(page) === 0, 8000)) && (await says(page, 'Adesso è chiuso')) && (await page.locator('.choice').count()) === 0);
  await clickMove(page, 'e7', 'e5');
  await sleep(1200);
  check('a move there asks no engine', (await isAt(page, '2/2')) && engines(page) === 0);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Sizes', async () => {
  for (const [w, h] of SIZES) {
    const { page, seen } = await openPage(browser, { viewport: { width: w, height: h } });
    await page.goto(`${BASE}?demo#/analisi`);
    await right(page).waitFor();
    await page.locator('#free-paste').fill('1. e4 e5 2. Cf3 Cc6 3. Ac4 Ac5 4. c3 Cf6 5. d4 exd4 6. cxd4 Ab4+ 7. Cc3 Cxe4 8. O-O Axc3 9. d5 Af6 10. Te1 Ce7 11. Txe4 d6 12. Ag5 Axg5 13. Cxg5 h6');
    await page.getByRole('button', { name: 'Apri' }).click();
    await settles(async () => (await engineSays(page)) === 'done', 40_000);
    await sleep(500);
    reportLayout('free board', w, h, await measureLayout(page));
    if (w / h > 1.5) check(`free board ${w}×${h}: everything on one screen`, await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
    if ([[2560, 1080], [1920, 945], [1366, 650], [390, 844]].some(([sw, sh]) => sw === w && sh === h)) await page.screenshot({ path: `${SHOTS}/analisi-${w}x${h}.png`, fullPage: w < 500 });
    check(`free board ${w}×${h}: no errors in the console`, problems(seen).length === 0, problems(seen).join(' | '));
    await page.context().close();
  }
});

await browser.close();
await app.close();
await fake.close();
console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
