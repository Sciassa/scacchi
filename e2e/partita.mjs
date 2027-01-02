/**
 * Games against the fake Lichess: from looking for an opponent to the end,
 * with everything that can go wrong on the way. The production build, with
 * its Content-Security-Policy; no account, no real network.
 *
 *   npm run build && node e2e/partita.mjs [filter]
 */
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Chess, normalizeMove } from 'chessops/chess';
import { parseUci } from 'chessops/util';

import { startFakeLichess } from './fake-lichess.mjs';
import { check, chosenClock, clickMove, dragMove, failed, launch, measureLayout, openPage, pieces, pickClock, piecesOf, point, problems, reportLayout, says, settles, SHOTS, SIZES, sleep, startApp, leaveLichess } from './harness.mjs';

const only = process.argv[2];
const fake = await startFakeLichess();
const app = await startApp(4176);
const BASE = app.base;
const browser = await launch(fake);

async function group(name, run) {
  if (only && !name.toLowerCase().includes(only.toLowerCase())) return;
  console.log(`\n# ${name}`);
  fake.reset();
  try {
    await run();
  } catch (error) {
    check(`${name}: ran to the end`, false, String(error?.stack ?? error).split('\n').slice(0, 5).join(' | '));
    const page = browser.contexts().flatMap((c) => c.pages())[0];
    if (page) await page.screenshot({ path: `${SHOTS}/failed-${name.slice(0, 24).replace(/\W+/g, '-')}.png` }).catch(() => {});
  }
  // A group that stopped half way must not leave its tabs to disturb the next one.
  for (const context of browser.contexts()) await context.close().catch(() => {});
}

const mainButton = (page) => page.locator('.go .b.main');
const text = (page, selector) => page.locator(selector).first().innerText();

/** Counts what cannot be seen from outside: timers still pending, sounds asked for, wake locks. */
const spy = () => {
  const live = new Set();
  const stacks = new Map();
  const { setTimeout: st, clearTimeout: ct, setInterval: si, clearInterval: ci } = window;
  const drop = (id) => live.delete(id);
  window.setTimeout = (fn, ms, ...rest) => {
    const id = st(() => {
      drop(id);
      fn(...rest);
    }, ms);
    live.add(id);
    stacks.set(id, `${ms} ${new Error().stack.split('\n').slice(2, 5).join(' < ')}`);
    return id;
  };
  window.setInterval = (fn, ms, ...rest) => {
    const id = si(fn, ms, ...rest);
    live.add(id);
    stacks.set(id, `every ${ms} ${new Error().stack.split('\n').slice(2, 5).join(' < ')}`);
    return id;
  };
  window.__pending = () => [...live].map((id) => stacks.get(id));
  window.clearTimeout = (id) => (drop(id), ct(id));
  window.clearInterval = (id) => (drop(id), ci(id));
  window.__timers = () => live.size;
  window.__sounds = 0;
  if (window.AudioContext) {
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      window.__sounds++;
      return create.call(this);
    };
  }
  window.__wake = 0;
  window.__awake = 0;
  if (navigator.wakeLock) {
    const ask = navigator.wakeLock.request.bind(navigator.wakeLock);
    navigator.wakeLock.request = async (type) => {
      window.__wake++;
      const lock = await ask(type);
      window.__awake++;
      lock.addEventListener('release', () => window.__awake--);
      return lock;
    };
  }
};

/** A logged-in page on Gioca, with the stream of events open. */
async function start({ init, ...options } = {}) {
  const opened = await openPage(browser, options);
  const { page } = opened;
  if (init) await page.addInitScript(init);
  await page.goto(`${BASE}#/gioca`);
  await mainButton(page).click();
  await settles(() => page.locator('nav .account').isVisible(), 8000);
  await settles(() => fake.open('event').length === 1, 5000);
  return opened;
}

const game = () => [...fake.games.values()].at(-1);
/**
 * The screen shows this game: not the one before it, whose screen may still be on its way out.
 * Without a game on the fake Lichess it is the demo.
 */
const onTable = (page, g) => settles(() => page.locator(`.zone.mine[data-game="${(g ?? game())?.id ?? 'demo'}"]`).isVisible(), 6000);
const position = (moves) => {
  const pos = Chess.default();
  for (const uci of moves) pos.play(normalizeMove(pos, parseUci(uci)));
  return pos;
};
/** True when the board shows exactly the position Lichess has. */
const agrees = (page, g = game()) => settles(async () => JSON.stringify(await pieces(page)) === JSON.stringify(piecesOf(position(g.moves))), 5000);
const moveCalls = () => fake.calls(/POST \/api\/board\/game\/\w+\/move\//);

const PROMOTION = { q: 'Donna', r: 'Torre', b: 'Alfiere', n: 'Cavallo' };
/** Plays our move (two clicks, or a drag) and waits for Lichess to have it. */
/** Records what happens on the board, for the report of a move that got lost. */
const trace = (page) =>
  page.evaluate(() => {
    if (window.__trace) return;
    const lines = (window.__trace = []);
    const host = document.querySelector('.stage .cb');
    const log = (what) => lines.push(`${Math.round(performance.now())} ${what}`) > 80 && lines.shift();
    new MutationObserver((records) => {
      let added = 0;
      let removed = 0;
      for (const r of records) {
        if (r.type === 'childList') {
          added += r.addedNodes.length;
          removed += r.removedNodes.length;
        } else if (r.target === host) log(`host ${r.attributeName}=${host.getAttribute(r.attributeName)}`);
        else if (r.target.classList?.contains('cb-sq') && r.oldValue !== r.target.className) log(`square ${r.oldValue} -> ${r.target.className}`);
      }
      if (added || removed) log(`nodes +${added} -${removed}`);
    }).observe(host, { attributes: true, attributeFilter: ['class', 'data-side', 'role'], attributeOldValue: true, subtree: true, childList: true });
    addEventListener('pointerdown', (e) => log(`down ${Math.round(e.clientX)},${Math.round(e.clientY)} on ${e.target.tagName}.${String(e.target.className).slice(0, 30)}`), true);
    new MutationObserver(() => log(`zones ${[...document.querySelectorAll('.zone')].map((z) => z.className.replace('zone ', '').replace(/svelte-\w+/g, '').trim()).join(',')}`)).observe(document.querySelector('main'), { childList: true, subtree: false });
  });

async function mine(page, uci, { drag = false, g = game() } = {}) {
  const before = g.moves.length;
  await trace(page);
  await page.evaluate((move) => window.__trace.push(`${Math.round(performance.now())} --- ${move}`), uci);
  await (drag ? dragMove : clickMove)(page, uci.slice(0, 2), uci.slice(2, 4));
  if (uci[4]) await page.locator('.cb-promo').getByRole('button', { name: PROMOTION[uci[4]] }).click();
  const ok = await settles(() => g.moves.length === before + 1, 8000);
  if (!ok) {
    const state = await page
      .evaluate(() => ({
        marks: [...document.querySelectorAll('.stage .cb-sq')].filter((el) => el.className.trim() !== 'cb-sq' && !/^cb-sq (light|dark)$/.test(el.className.trim())).map((el) => el.className).slice(0, 6),
        shown: document.querySelectorAll('.moves .mv').length,
        side: document.querySelector('.stage .cb')?.getAttribute('data-side'),
        right: document.querySelector('.zone.right')?.innerText.replace(/\n+/g, ' | ').slice(0, 300),
        notice: document.querySelector('.notice')?.innerText,
        trace: window.__trace?.slice(-40),
      }))
      .catch((e) => String(e));
    const last = fake.log.slice(-8).map((e) => `${e.method} ${e.path} ${e.status ?? ''}`);
    throw new Error(`our move ${uci} did not reach Lichess (moves: ${g.moves.join(' ')}; status ${g.status}; ${JSON.stringify(state)}; last calls: ${last.join(', ')})`);
  }
}
/** The opponent plays, and the list of moves shows it. */
async function theirs(page, uci, g = game()) {
  fake.move(g.id, uci);
  const ok = await settles(async () => (await page.locator('.moves .mv').count()) === g.moves.length, 8000);
  if (!ok) throw new Error(`their move ${uci} did not reach the screen`);
}
/** Plays a whole line: our moves on the board, theirs from Lichess. */
async function playLine(page, line, color, g = game()) {
  for (let i = g.moves.length; i < line.length; i++) {
    if ((i % 2 === 0) === (color === 'white')) await mine(page, line[i], { drag: i % 4 < 2, g });
    else await theirs(page, line[i], g);
  }
}
const seekButton = (page) => page.getByRole('button', { name: 'Cerca avversario' });
/** Looks for an opponent and gets one. */
async function paired(page, options = {}) {
  await seekButton(page).click();
  if (!(await settles(() => fake.seeks.size === 1, 6000))) throw new Error('the seek did not reach Lichess');
  const g = fake.pair(options);
  if (!(await onTable(page, g))) throw new Error('the game did not open');
  return g;
}
const title = (page) => page.title();
const digits = (page, side) => page.locator(`.zone.${side} .clock`).evaluate((el) => el.textContent.replace(/\s/g, ''));
const result = (page) => page.locator('.result').innerText();
/** Everything a secret could hide in. */
const leaks = (seen, secrets) => {
  const haystack = [...seen.console, ...seen.errors, ...seen.requests.filter((u) => !u.includes('/api/token') && !u.includes('?code=')), ...seen.urls.filter((u) => !u.includes('?code='))].join('\n');
  return secrets.filter((s) => s && haystack.includes(s));
};
const token = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('scacchi:lichess') ?? '{}').token);
const elsewhere = (seen) => seen.requests.filter((u) => !u.startsWith(BASE) && !u.startsWith('https://lichess.org/') && !u.startsWith('data:'));

// White castles short, takes en passant, promotes and mates; Black castles long.
const GAME_WHITE = ['e2e4', 'd7d5', 'e4e5', 'f7f5', 'e5f6', 'b8c6', 'f6g7', 'c8f5', 'g7h8q', 'd8d7', 'g1f3', 'e8c8', 'f1e2', 'e7e6', 'e1g1', 'a7a6', 'b1c3', 'f8e7', 'c3b5', 'c6b8', 'b5a7'];
// Black takes en passant, promotes, castles long and mates; White castles short.
const GAME_BLACK = ['h2h3', 'e7e5', 'a2a3', 'e5e4', 'd2d4', 'e4d3', 'g1f3', 'd3c2', 'd1d2', 'c2b1q', 'e2e3', 'b8c6', 'f1e2', 'd7d6', 'e1g1', 'c8f5', 'g1h1', 'd8d7', 'h1g1', 'e8c8', 'g1h1', 'b1b2', 'f3e5', 'f5e4', 'f1g1', 'd7h3'];
const sent = (g) => moveCalls().filter((c) => c.path.includes(`/${g.id}/`)).map((c) => c.path.split('/').at(-1));


/* ------------------------------------------------------------------ */

await group('Rapid 10+0 as White and as Black, from the seek to mate', async () => {
  const { context, page, seen } = await start();
  await page.addInitScript(() => {});
  check('10+0 is the first time and the chosen one', (await page.locator('.clocks [role=radio]').first().innerText()).startsWith('10+0') && (await page.locator('.clocks .mode[data-speed="Rapid"] [aria-checked=true]').innerText()).startsWith('10+0') && (await chosenClock(page)) === '10+0');
  check('no "3 giorni" for now', !(await page.getByText('3 giorni').count()));
  check('rated is the default kind of game', (await page.getByRole('radiogroup', { name: 'Tipo di partita' }).getByRole('radio', { checked: true }).innerText()).trim() === 'Classificata');
  await page.screenshot({ path: `${SHOTS}/lichess-scelta.png` });

  await seekButton(page).click();
  check('seek: it reaches Lichess', await settles(() => fake.seeks.size === 1, 6000));
  const seek = fake.lastSeek;
  check('seek: rated, 10 minutes, no increment, no colour and no rating range', seek.rated === true && seek.time === 10 && seek.increment === 0 && seek.color === null && seek.ratingRange === null, JSON.stringify({ ...seek, stream: undefined }));
  const order = fake.log.map((e) => `${e.method} ${e.path}`);
  check('seek: the stream of events was open first', order.indexOf('GET /api/stream/event') >= 0 && order.indexOf('GET /api/stream/event') < order.indexOf('POST /api/board/seek'));
  check('seek: the screen says what it is looking for', await says(page, 'Cerco un avversario per una 10+0 classificata'));
  check('seek: "Annulla" is in evidence', await page.getByRole('button', { name: 'Annulla' }).isVisible());
  check('seek: the time passes on screen', await settles(async () => /0:0[1-9]/.test(await text(page, '.elapsed')), 4000));
  check('seek: the tab says so', (await title(page)).startsWith('Cerco un avversario'), await title(page));
  await page.screenshot({ path: `${SHOTS}/lichess-ricerca.png` });

  let g = fake.pair({ color: 'white' });
  check('found: the game opens', await onTable(page));
  check('found: the tab says it is our turn', await settles(async () => (await title(page)).startsWith('Tocca a te')), await title(page));
  check('found: the icon of the tab is marked', (await page.locator('link[rel=icon]').getAttribute('href')).includes('icon-turn'));
  check('found: the seek is closed, not cancelled', fake.seeks.size === 0 && fake.seeksCancelled === 0 && fake.open('seek').length === 0);
  check('found: White at the bottom', (await page.locator('.stage .cb').getAttribute('data-side')) === 'white');
  check('found: the opponent and the kind of game are named', (await says(page, 'Rivale')) && (await says(page, '10+0 classificata')));
  check('before the first moves: the game can be called off', await page.getByRole('button', { name: 'Annulla partita' }).isVisible());
  check('before the first moves: the countdown for the first move', await says(page, 'secondi per la prima mossa'));
  await sleep(1300);
  check('before the first moves: both clocks stand still', (await digits(page, 'mine')) === '10:00' && (await digits(page, 'them')) === '10:00');
  await page.screenshot({ path: `${SHOTS}/lichess-inizio.png` });

  await mine(page, GAME_WHITE[0]);
  await sleep(1200);
  check('after one move: the clocks still stand', (await digits(page, 'mine')) === '10:00' && (await digits(page, 'them')) === '10:00');
  check('after one move: the tab no longer calls', (await title(page)).startsWith('Partita trovata') && (await page.locator('link[rel=icon]').getAttribute('href')) === './icon.svg', await title(page));
  await theirs(page, GAME_WHITE[1]);
  check('after two moves: resigning takes the place of calling off', (await page.getByRole('button', { name: 'Abbandona' }).isVisible()) && !(await page.getByRole('button', { name: 'Annulla partita' }).count()));
  check('after two moves: our clock runs', await settles(async () => (await digits(page, 'mine')) !== '10:00', 3000));
  check('after two moves: theirs does not', (await digits(page, 'them')) === '10:00');

  await playLine(page, GAME_WHITE, 'white');
  check('White: the board ends where Lichess does', await agrees(page, g));
  check('White: every move was sent once, in its plain form', JSON.stringify(sent(g)) === JSON.stringify(GAME_WHITE.filter((_, i) => i % 2 === 0)), sent(g).join(' '));
  check('White: en passant, promotion and short castling among them', sent(g).includes('e5f6') && sent(g).includes('g7h8q') && sent(g).includes('e1g1'));
  check('White: the game is over on Lichess, by mate', g.status === 'mate' && g.winner === 'white');
  check('White: "Hai vinto", by checkmate', await settles(async () => /Hai vinto[\s\S]*Scacco matto/.test(await result(page))), await result(page).catch(() => ''));
  check('White: the rating change is shown', await settles(async () => (await result(page)).includes('+7 punti')), await result(page));
  check('White: the list of moves is in Italian notation', (await page.locator('.moves').innerText()).includes('Ca7#') && (await page.locator('.moves').innerText()).includes('O-O-O'));
  check('White: the stream of the game is closed', await settles(() => fake.open('game').length === 0));
  check('White: the tab is quiet again', await settles(async () => (await title(page)) === 'Gioca · Scacchi'), await title(page));
  const again = page.getByRole('button', { name: 'Un’altra 10+0' });
  const reviewIt = page.locator('.zone.mine .next a.b.main');
  check('end: the main action is "Rivedi", on this game', (await reviewIt.innerText()).trim() === 'Rivedi' && (await reviewIt.getAttribute('href')) === `#/rivedi/${g.id}`);
  check('end: another 10+0 stays beside it', (await again.isVisible()) && !(await again.evaluate((el) => el.classList.contains('main'))));
  check('end: rematch, change of time and Lichess are at hand', (await page.getByRole('button', { name: 'Rivincita' }).isVisible()) && (await page.getByRole('button', { name: 'Cambia tempo' }).isVisible()));
  const link = page.getByRole('link', { name: 'Apri su Lichess' });
  check('end: the link goes to the game on Lichess, in a new window', (await link.getAttribute('href')) === `https://lichess.org/${g.id}/white` && (await link.getAttribute('target')) === '_blank' && (await link.getAttribute('rel')).includes('noopener'));
  await sleep(700);
  await page.screenshot({ path: `${SHOTS}/lichess-fine.png` });

  // Another one, with the same choices: this time as Black, and Lichess writes castling as "king takes rook".
  fake.castlingAsRook = true;
  await again.click();
  check('another: a new seek with the same choices', await settles(() => fake.seeks.size === 1, 6000) && fake.lastSeek !== seek && fake.lastSeek.rated && fake.lastSeek.time === 10 && fake.lastSeek.increment === 0);
  g = fake.pair({ color: 'black' });
  check('Black: the game opens', await onTable(page));
  check('Black: Black at the bottom', await settles(async () => (await page.locator('.stage .cb').getAttribute('data-side')) === 'black'), `${await page.locator('.stage .cb').getAttribute('data-side')} ${await page.locator('.zone.mine').count()} ${JSON.stringify(await page.evaluate(() => document.querySelector('.zone.mine .self')?.innerText))}`);
  check('Black: the tab says a game was found, not that it is our turn', await settles(async () => (await title(page)).startsWith('Partita trovata')), await title(page));
  check('Black: the opponent has the countdown for the first move', await says(page, 'L’avversario ha'));
  await playLine(page, GAME_BLACK, 'black', g);
  check('Black: the board ends where Lichess does', await agrees(page, g));
  check('Black: Lichess wrote castling as king takes rook, and we read it', g.moves.includes('e1h1') && g.moves.includes('e8a8'));
  check('Black: we sent long castling as the two squares of the king', sent(g).includes('e8c8') && !sent(g).includes('e8a8'), sent(g).join(' '));
  check('Black: every move was sent once', JSON.stringify(sent(g)) === JSON.stringify(GAME_BLACK.filter((_, i) => i % 2 === 1)), sent(g).join(' '));
  check('Black: "Hai vinto", by checkmate', await settles(async () => /Hai vinto[\s\S]*Scacco matto/.test(await result(page))), await result(page).catch(() => ''));

  check('one request at a time, for two whole games', fake.overlaps === 0, String(fake.overlaps));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  check('the token is nowhere in the console or in an address', leaks(seen, [await token(page)]).length === 0);
  check('nothing was asked outside the app and Lichess', elsewhere(seen).length === 0, elsewhere(seen).join(' '));
  await context.close();
});

await group('Premove: legal, illegal, cancelled, promotion', async () => {
  const { context, page, seen } = await start();
  let g = await paired(page, { color: 'white' });
  await mine(page, 'e2e4');
  // During the opponent's turn: one move, chosen in advance.
  await clickMove(page, 'd2', 'd4');
  check('premove: two squares are marked, in their own way', await settles(async () => (await page.locator('.cb-sq.pre').count()) === 2));
  check('premove: nothing is sent yet', sent(g).length === 1);
  await page.screenshot({ path: `${SHOTS}/lichess-premove.png` });
  // Another choice replaces it: there is only one.
  await clickMove(page, 'g1', 'f3');
  check('premove: a new choice replaces the old one', await settles(async () => (await page.locator('.cb-sq.pre').count()) === 2));
  await theirs(page, 'e7e5');
  check('premove: it is played as soon as the opponent moves', await settles(() => g.moves.length === 3 && g.moves[2] === 'g1f3', 4000), g.moves.join(' '));
  check('premove: played once', sent(g).filter((m) => m === 'g1f3').length === 1 && sent(g).length === 2);
  check('premove: the marks are gone', await settles(async () => (await page.locator('.cb-sq.pre').count()) === 0));
  check('premove: the board agrees with Lichess', await agrees(page, g));

  // A move that will not be legal: the queen cannot jump to d8.
  await dragMove(page, 'd1', 'd8');
  check('illegal premove: marked all the same, nothing is revealed', await settles(async () => (await page.locator('.cb-sq.pre').count()) === 2));
  await theirs(page, 'b8c6');
  await sleep(600);
  check('illegal premove: nothing is sent', sent(g).length === 2 && g.moves.length === 4);
  check('illegal premove: it is dropped, and it is our turn', (await page.locator('.cb-sq.pre').count()) === 0 && g.pos.turn === 'white');

  // Cancelled with the right button, with Esc, and by clicking elsewhere.
  await mine(page, 'd2d4');
  await clickMove(page, 'f1', 'c4');
  await settles(async () => (await page.locator('.cb-sq.pre').count()) === 2);
  const at = await point(page, 'a5');
  await page.mouse.click(at.x, at.y, { button: 'right' });
  check('cancelled: the right button takes the premove back', await settles(async () => (await page.locator('.cb-sq.pre').count()) === 0));
  await clickMove(page, 'f1', 'c4');
  await settles(async () => (await page.locator('.cb-sq.pre').count()) === 2);
  await page.keyboard.press('Escape');
  check('cancelled: Esc takes the premove back', await settles(async () => (await page.locator('.cb-sq.pre').count()) === 0));
  await clickMove(page, 'f1', 'c4');
  await settles(async () => (await page.locator('.cb-sq.pre').count()) === 2);
  await page.mouse.click(at.x, at.y);
  check('cancelled: a click on an empty square takes the premove back', await settles(async () => (await page.locator('.cb-sq.pre').count()) === 0));
  await theirs(page, 'e5d4');
  await sleep(600);
  check('cancelled: nothing is played when the opponent moves', sent(g).length === 3 && g.moves.length === 6);
  check('cancelled: the board agrees with Lichess', await agrees(page, g));

  // A premove that promotes: to a queen, without asking.
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1);
  await page.getByRole('button', { name: 'Un’altra 10+0' }).click();
  await settles(() => fake.seeks.size === 1, 6000);
  g = fake.pair({ color: 'white', moves: GAME_WHITE.slice(0, 7) });
  await settles(async () => (await page.locator('.moves .mv').count()) === 7, 6000);
  await clickMove(page, 'g7', 'h8');
  check('promotion: the premove is marked, and no piece is asked', await settles(async () => (await page.locator('.cb-sq.pre').count()) === 2) && (await page.locator('.cb-promo').count()) === 0);
  await theirs(page, 'c8f5', g);
  check('promotion: the pawn becomes a queen as soon as it can', await settles(() => g.moves[8] === 'g7h8q', 4000), g.moves.join(' '));
  check('promotion: the board agrees with Lichess', await agrees(page, g));

  // A piece chosen while the opponent thinks stays chosen when the move arrives.
  const knight = await point(page, 'g1');
  await page.mouse.click(knight.x, knight.y);
  check('chosen early: its squares are offered', await settles(async () => (await page.locator('.cb-sq.dot').count()) === 3));
  await theirs(page, 'd8d7', g);
  check('chosen early: still chosen after the opponent has moved', await settles(async () => (await page.locator('.cb-sq.dot').count()) === 3) && sent(g).length === 1, `${await page.locator('.cb-sq.dot').count()} ${sent(g).join(' ')}`);
  const f3 = await point(page, 'f3');
  await page.mouse.click(f3.x, f3.y);
  check('chosen early: one click plays it', await settles(() => g.moves[10] === 'g1f3', 4000), g.moves.join(' '));
  check('chosen early: the board agrees with Lichess', await agrees(page, g));
  check('one request at a time', fake.overlaps === 0);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('The network falls before, during and after a move', async () => {
  const { context, page, seen } = await start();
  const g = await paired(page, { color: 'white' });
  await mine(page, 'e2e4');
  await theirs(page, 'e7e5');

  // During: the request leaves, and the connection breaks before Lichess acts on it.
  let streams = fake.calls(/GET \/api\/board\/game\/stream/).length;
  fake.latency = 220;
  fake.once(/POST \/api\/board\/game\/\w+\/move\//, 'drop');
  await clickMove(page, 'g1', 'f3');
  check('lost on the way: the move arrives in the end', await settles(() => g.moves.length === 3, 12_000), g.moves.join(' '));
  check('lost on the way: the game was looked at again before sending it again', fake.calls(/GET \/api\/board\/game\/stream/).length === streams + 1);
  check('lost on the way: it is on Lichess once', g.moves.filter((m) => m === 'g1f3').length === 1);
  await theirs(page, 'b8c6');

  // After: Lichess plays the move, and the answer never comes back.
  fake.once(/POST \/api\/board\/game\/\w+\/move\//, 'dropAfter');
  await clickMove(page, 'f1', 'c4');
  check('answer lost: the move is on Lichess', await settles(() => g.moves.length === 5, 6000));
  await sleep(1500);
  check('answer lost: the move is on Lichess once, and nothing else was played', g.moves.length === 5 && g.moves.filter((m) => m === 'f1c4').length === 1, g.moves.join(' '));
  check('answer lost: the board agrees with Lichess', await agrees(page, g));
  check('answer lost: no refusal is shown', !(await page.getByText('non ha accettato').count()));
  await theirs(page, 'g8f6');

  // After, and the browser sends the request again by itself: Lichess now refuses a move it has played.
  fake.latency = 0;
  fake.once(/POST \/api\/board\/game\/\w+\/move\//, 'playedButRefused');
  await clickMove(page, 'b1', 'c3');
  check('played but refused: the move is on Lichess', await settles(() => g.moves.length === 7, 6000));
  await sleep(1200);
  check('played but refused: the piece stays where it is', (await agrees(page, g)) && (await pieces(page)).includes('wn@c3'));
  check('played but refused: no refusal is shown, because there was none', !(await page.getByText('non ha accettato').count()));
  await theirs(page, 'f8c5');

  // Before: there is no network at all when the move is made.
  await context.setOffline(true);
  fake.cut('game');
  fake.cut('event');
  await clickMove(page, 'd2', 'd3');
  check('offline: the piece has moved all the same', await settles(async () => (await pieces(page)).includes('wp@d3')));
  check('offline: a small clear notice', await says(page, 'Connessione persa, sto riprovando'));
  const shown = await digits(page, 'them');
  await page.screenshot({ path: `${SHOTS}/lichess-senza-rete.png` });
  check('offline: nothing reached Lichess', g.moves.length === 8);
  await sleep(2500);
  check('offline: the clock keeps running on screen', (await digits(page, 'them')) !== shown || (await digits(page, 'mine')) !== '10:00');
  await context.setOffline(false);
  check('back online: the move arrives, once', await settles(() => g.moves.length === 9 && g.moves[8] === 'd2d3', 15_000), g.moves.join(' '));
  check('back online: the notice goes away', await settles(async () => !(await page.getByText('Connessione persa').count()), 6000));
  await sleep(800);
  check('back online: no move twice on Lichess', new Set(g.moves).size === g.moves.length);
  check('back online: the board agrees with Lichess', await agrees(page, g));
  await theirs(page, 'd7d6');
  await mine(page, 'e1g1');
  check('the game goes on as if nothing had happened', g.moves.length === 11 && (await agrees(page, g)));
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('A move Lichess refuses comes back', async () => {
  const { context, page, seen } = await start();
  const g = await paired(page, { color: 'white' });
  await mine(page, 'e2e4');
  await theirs(page, 'e7e5');
  fake.once(/POST \/api\/board\/game\/\w+\/move\//, { status: 400, body: { error: 'Not your turn, or game already over' } });
  await clickMove(page, 'g1', 'f3');
  check('refused: the player is told why', await says(page, 'Lichess non ha accettato la mossa: non è il tuo turno'));
  check('refused: the piece is back where Lichess has it', await agrees(page, g));
  check('refused: the list of moves is the one of Lichess', (await page.locator('.moves .mv').count()) === 2);
  await mine(page, 'g1f3');
  check('refused: the same move can be played again', g.moves[2] === 'g1f3' && (await agrees(page, g)));
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('A stream of the game that hangs is opened again', async () => {
  const { context, page, seen } = await start();
  fake.keepAlive = 1000;
  const g = await paired(page, { color: 'white' });
  await mine(page, 'e2e4');
  const opened = fake.calls(/GET \/api\/board\/game\/stream/).length;
  const at = Date.now();
  fake.stall('game');
  // The opponent moves, and nothing tells us.
  fake.move(g.id, 'e7e5');
  const back = await settles(async () => (await page.locator('.moves .mv').count()) === 2, 21_000);
  check('hung stream: opened again within 20 seconds', back && Date.now() - at <= 20_000, `${Date.now() - at} ms`);
  check('hung stream: one new connection, the old one closed', fake.calls(/GET \/api\/board\/game\/stream/).length === opened + 1 && fake.open('game').length === 1);
  check('hung stream: the board has the move that was missed', await agrees(page, g));
  await mine(page, 'g1f3');
  check('hung stream: the game goes on', g.moves.length === 3);
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('The page is reloaded, closed and reopened in the middle of a game', async () => {
  const { context, page, seen } = await start();
  const g = await paired(page, { color: 'black', time: { white: 421_000, black: 337_000 } });
  await playLine(page, GAME_BLACK.slice(0, 9), 'black', g);
  await page.reload();
  check('reload: the game comes back by itself', await onTable(page));
  check('reload: Black at the bottom', (await page.locator('.stage .cb').getAttribute('data-side')) === 'black');
  check('reload: the position is the one of Lichess', await agrees(page, g));
  check('reload: the moves are all there', await settles(async () => (await page.locator('.moves .mv').count()) === 9));
  const near = (shown, ms) => {
    const [m, s] = shown.split(':').map(Number);
    return Math.abs((m * 60 + s) * 1000 - ms) <= 1500;
  };
  let clocks = fake.clock(g.id);
  check('reload: the clocks are the ones of Lichess', near(await digits(page, 'mine'), clocks.black) && near(await digits(page, 'them'), clocks.white), `${await digits(page, 'mine')} ${await digits(page, 'them')} / ${JSON.stringify(clocks)}`);
  check('reload: nothing was sent again', sent(g).length === 4);
  await mine(page, GAME_BLACK[9], { g });
  check('reload: the game goes on, promotion included', g.moves[9] === 'c2b1q' && (await agrees(page, g)));

  // The tab is closed and another one is opened, as after a restart of the browser.
  await page.close();
  const second = await openPage(browser, { context });
  await second.page.goto(`${BASE}#/aspetto`);
  check('reopened: the game takes the screen, whatever the address was', await onTable(second.page));
  check('reopened: we are in Gioca', second.page.url().endsWith('#/gioca'));
  check('reopened: the position is the one of Lichess', await agrees(second.page, g));
  clocks = fake.clock(g.id);
  check('reopened: the clocks are the ones of Lichess', near(await digits(second.page, 'mine'), clocks.black) && near(await digits(second.page, 'them'), clocks.white));
  check('reopened: one stream of events, one of the game', await settles(() => fake.open('event').length === 1 && fake.open('game').length === 1));
  check('no errors in the console', problems(seen).length === 0 && problems(second.seen).length === 0, [...problems(seen), ...problems(second.seen)].join(' | '));
  await context.close();
});

await group('429 while looking for an opponent and during a game', async () => {
  const { context, page, seen } = await start();
  await page.clock.install();
  const plain = () => fake.log.filter((e) => !/stream|seek/.test(e.path)).length;

  fake.once(/POST \/api\/board\/seek/, { status: 429 });
  await seekButton(page).click();
  check('429 on the seek: a clear message', await says(page, 'Troppe richieste'));
  check('429 on the seek: the button waits', await settles(() => seekButton(page).isDisabled()));
  await page.screenshot({ path: `${SHOTS}/lichess-429.png` });
  let seeks = fake.calls(/POST \/api\/board\/seek/).length;
  let before = plain();
  await page.clock.runFor(50_000);
  check('429 on the seek: nothing is asked for a minute', fake.calls(/POST \/api\/board\/seek/).length === seeks && plain() === before);
  check('429 on the seek: the countdown is on screen', await says(page, 'Si riparte tra 0:0'));
  await page.clock.runFor(11_000);
  check('429 on the seek: after a minute one can try again', await settles(() => seekButton(page).isEnabled()));
  await seekButton(page).click();
  check('429 on the seek: the new seek goes through', await settles(() => fake.seeks.size === 1, 6000));
  const g = fake.pair({ color: 'white' });
  await onTable(page);
  await mine(page, 'e2e4');
  await theirs(page, 'e7e5');

  fake.once(/POST \/api\/board\/game\/\w+\/move\//, { status: 429 });
  await clickMove(page, 'g1', 'f3');
  check('429 on a move: a clear message', await says(page, 'Troppe richieste'));
  await settles(() => sent(g).length === 2);
  before = plain();
  await page.clock.runFor(50_000);
  check('429 on a move: nothing is sent for a minute', sent(g).length === 2 && plain() === before, sent(g).join(' '));
  check('429 on a move: the move is still on the board', (await pieces(page)).includes('wn@f3'));
  await page.clock.runFor(11_000);
  check('429 on a move: it goes as soon as the minute is over', await settles(() => g.moves.length === 3 && g.moves[2] === 'g1f3', 8000), g.moves.join(' '));
  check('429 on a move: sent again once', sent(g).filter((m) => m === 'g1f3').length === 2);
  check('429: the board agrees with Lichess', await agrees(page, g));
  check('429: never two requests at once', fake.overlaps === 0);
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Looking for an opponent: cancelling, expiry, kinds of game, refusals', async () => {
  const { context, page, seen } = await start();
  // Cancelled just while Lichess pairs: the game wins.
  await seekButton(page).click();
  await settles(() => fake.seeks.size === 1, 6000);
  await page.getByRole('button', { name: 'Annulla' }).click();
  check('cancel: the seek is withdrawn by closing the connection', await settles(() => fake.seeksCancelled === 1 && fake.open('seek').length === 0));
  check('cancel: the screen is the one before', await settles(() => seekButton(page).isVisible()));
  let g = fake.startGame({ color: 'black', source: 'lobby' });
  check('cancel while the opponent arrives: the game opens', await onTable(page));
  check('cancel while the opponent arrives: it is the game of Lichess', await settles(async () => (await page.locator('.stage .cb').getAttribute('data-side')) === 'black') && (await says(page, 'Rivale')));
  await page.getByRole('button', { name: 'Annulla partita' }).click();
  check('called off: Lichess aborts the game', await settles(() => g.status === 'aborted'));
  check('called off: "Annullata"', await settles(async () => /Annullata[\s\S]*nessun punto/.test(await result(page))), await result(page).catch(() => ''));
  await page.getByRole('button', { name: 'Cambia tempo' }).click();
  check('change of time: back to the choices', await settles(() => seekButton(page).isVisible()));

  // A casual game waits in the lobby: say so, send it, remember it.
  await page.getByRole('radio', { name: 'Amichevole' }).click();
  check('casual: one line says it can take much longer', await says(page, 'può volerci molto di più'));
  await pickClock(page, '15+10');
  await page.reload();
  await settles(() => seekButton(page).isVisible(), 6000);
  check('the choices are remembered between visits', (await chosenClock(page)) === '15+10' && (await page.locator('.clocks .mode[data-speed="Rapid"] [aria-checked=true]').innerText()).startsWith('15+10') && (await page.getByRole('radio', { name: 'Amichevole' }).getAttribute('aria-checked')) === 'true');
  await settles(() => fake.open('event').length === 1, 5000);
  await seekButton(page).click();
  await settles(() => fake.seeks.size === 1, 6000);
  check('casual 15+10: sent as minutes and seconds, not rated', fake.lastSeek.rated === false && fake.lastSeek.time === 15 && fake.lastSeek.increment === 10);
  check('casual 15+10: the wait names it', await says(page, 'Cerco un avversario per una 15+10 amichevole'));

  // The seek ends without an opponent: once more by itself, then the player decides.
  let posts = fake.calls(/POST \/api\/board\/seek/).length;
  fake.expireSeek();
  check('expired: it tries again by itself', await settles(() => fake.calls(/POST \/api\/board\/seek/).length === posts + 1 && fake.seeks.size === 1, 8000));
  fake.expireSeek();
  check('expired twice: it asks the player', await says(page, 'Nessun avversario per ora'));
  check('expired twice: no third attempt by itself', fake.calls(/POST \/api\/board\/seek/).length === posts + 1 && fake.seeks.size === 0);

  // Refusals of Lichess, in words.
  fake.once(/POST \/api\/board\/seek/, { status: 400, body: { error: 'You have been temporarily banned from the lobby for aborting too many games.' } });
  await seekButton(page).click();
  check('refused: a suspension is explained', await says(page, 'Lichess ti ha sospeso per un po’'));
  fake.once(/POST \/api\/board\/seek/, { status: 403, body: { error: 'Missing scope' } });
  await seekButton(page).click();
  check('refused: a missing permission is explained', await says(page, 'Manca il permesso per giocare'));
  fake.once(/POST \/api\/board\/seek/, { status: 400, body: { error: 'Something new from Lichess' } });
  await seekButton(page).click();
  check('refused: an unknown reason is passed on as it is', await says(page, '«Something new from Lichess»'));
  fake.once(/POST \/api\/board\/seek/, 'drop');
  await seekButton(page).click();
  check('refused: no network is explained', await says(page, 'Non riesco a raggiungere Lichess'));
  check('after every refusal the screen is the normal one', await seekButton(page).isEnabled());

  // A game already going on (started elsewhere) opens by itself.
  g = fake.startGame({ color: 'white', source: 'friend', moves: ['e2e4', 'e7e5'] });
  check('a game started elsewhere opens by itself', await onTable(page) && (await agrees(page, g)));
  check('one request at a time', fake.overlaps === 0);
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Cancelling while Lichess has not said a word yet', async () => {
  const { context, page, seen } = await start();
  // The real Lichess answers a seek only after ten seconds: not even the headers come before.
  fake.firstWord = 10_000;
  const cancel = page.getByRole('button', { name: 'Annulla', exact: true });
  const seeks = () => fake.calls(/POST \/api\/board\/seek/).length;

  // Cancelled after a second.
  await seekButton(page).click();
  check('slow seek: it reaches Lichess, which stays silent', (await settles(() => fake.seeks.size === 1, 6000)) && fake.open('seek').length === 1);
  await sleep(1000);
  let at = Date.now();
  await cancel.click();
  check('cancel after a second: the seek is withdrawn at once', await settles(() => fake.seeksCancelled === 1 && fake.seeks.size === 0, 1500), `${Date.now() - at} ms`);
  check('cancel after a second: the screen is the one before', await settles(() => seekButton(page).isVisible()));

  // Cancelled, and straight to a game with the computer: the queue is free.
  await seekButton(page).click();
  await settles(() => fake.seeks.size === 1, 6000);
  await cancel.click();
  fake.aiColor = 'white';
  await page.getByRole('radio', { name: /Computer/ }).click();
  at = Date.now();
  await mainButton(page).click();
  check('cancel and play the computer: the game opens without waiting for the seek', (await onTable(page)) && Date.now() - at < 3000, `${Date.now() - at} ms`);
  check('cancel and play the computer: the seek is gone', fake.seeksCancelled === 2 && fake.seeks.size === 0);
  let g = game();
  await mine(page, 'e2e4', { g });
  check('cancel and play the computer: the move goes through', g.moves.length === 1);
  fake.finish(g.id, 'aborted');
  await settles(async () => (await page.locator('.result').count()) === 1);
  await page.getByRole('button', { name: 'Cambia tempo' }).click();
  await page.getByRole('radio', { name: /Avversario casuale/ }).click();

  // Cancelled in the same instant it was asked.
  const before = seeks();
  await seekButton(page).click();
  await cancel.click();
  await sleep(2500);
  check('cancel at once: no seek is left on Lichess', fake.seeks.size === 0 && fake.open('seek').length === 0, `${seeks() - before} sent`);
  check('cancel at once: the screen is the one before', await seekButton(page).isVisible());

  // The opponent arrives before the first word.
  await seekButton(page).click();
  await settles(() => fake.seeks.size === 1, 6000);
  await sleep(400);
  const withdrawn = fake.seeksCancelled;
  g = fake.pair({ color: 'black' });
  check('found before the first word: the game opens', await onTable(page, g));
  check('found before the first word: the seek is closed, not cancelled', (await settles(() => fake.seeks.size === 0 && fake.open('seek').length === 0)) && fake.seeksCancelled === withdrawn);
  check('found before the first word: nothing looks for an opponent any more', !(await cancel.count()));
  fake.finish(g.id, 'aborted');
  await settles(async () => (await page.locator('.result').count()) === 1);
  await page.getByRole('button', { name: 'Cambia tempo' }).click();

  // Cancelled while the opponent arrives: the game wins, also here.
  await seekButton(page).click();
  await settles(() => fake.seeks.size === 1, 6000);
  await cancel.click();
  g = fake.startGame({ color: 'white', source: 'lobby' });
  check('cancel while the opponent arrives, slow: the game opens', await onTable(page, g));
  fake.finish(g.id, 'aborted');
  await settles(async () => (await page.locator('.result').count()) === 1);
  await page.getByRole('button', { name: 'Cambia tempo' }).click();

  // While a seek waits in silence the other requests are not held back.
  const challenge = fake.challengeMe({ from: fake.users.rivale });
  await settles(() => page.getByText('ti sfida').isVisible(), 5000);
  await seekButton(page).click();
  await settles(() => fake.seeks.size === 1, 6000);
  at = Date.now();
  await page.getByRole('button', { name: 'Rifiuta' }).click();
  check('during a silent seek another request leaves within two seconds', await settles(() => fake.challenges.get(challenge.id)?.status === 'declined', 2500), `${Date.now() - at} ms`);
  await cancel.click();
  await settles(() => fake.seeks.size === 0);

  // A challenge to a friend is withdrawn the same way.
  await page.getByRole('radio', { name: /Un amico/ }).click();
  await page.getByLabel('Nome utente del tuo amico su Lichess').fill('Amica');
  await mainButton(page).click();
  check('slow challenge: it reaches Lichess', await settles(() => fake.open('challenge').length === 1, 5000));
  const c = fake.lastChallenge;
  await sleep(1000);
  await cancel.click();
  check('slow challenge: cancelling withdraws it at once', await settles(() => c.status === 'canceled' && fake.open('challenge').length === 0, 1500));
  check('slow challenge: the screen is the one before', await settles(() => mainButton(page).isEnabled()));

  check('one request at a time', fake.overlaps === 0, String(fake.overlaps));
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Computer and friends', async () => {
  const { context, page, seen } = await start();
  // The computer: the way to try everything without risking points.
  fake.aiColor = 'black';
  fake.aiAuto = true;
  await page.getByRole('radio', { name: /Computer/ }).click();
  await page.getByRole('radiogroup', { name: 'Livello del computer' }).getByRole('radio', { name: '3' }).click();
  await pickClock(page, '30+20');
  await mainButton(page).click();
  check('computer: the game opens', await onTable(page));
  check('computer: level, and the clock in seconds', fake.lastAi.level === 3 && fake.lastAi.limit === 1800 && fake.lastAi.increment === 20, JSON.stringify(fake.lastAi));
  let g = game();
  check('computer: we are Black, and it moves first by itself', await settles(() => g.moves.length === 1, 4000) && (await page.locator('.stage .cb').getAttribute('data-side')) === 'black');
  check('computer: named with its level, not rated', (await says(page, 'Computer, livello 3')) && (await says(page, '30+20 amichevole')));
  check('computer: no chat and no rematch with a machine', !(await page.getByRole('button', { name: 'Chat' }).count()));
  await mine(page, 'e7e5', { g });
  check('computer: it answers', await settles(() => g.moves.length === 3, 4000) && (await agrees(page, g)));
  await page.getByRole('button', { name: 'Abbandona' }).click();
  check('resign: the first press only asks', (await says(page, 'Confermi? Abbandona')) && g.status === 'started');
  await page.getByRole('button', { name: 'Confermi? Abbandona' }).click();
  check('resign: "Hai perso", you resigned', await settles(async () => /Hai perso[\s\S]*Hai abbandonato/.test(await result(page))), await result(page).catch(() => ''));
  check('computer: no rating change is shown', !(await result(page)).includes('punti'));
  check('computer: the next one is offered with the same time', await page.getByRole('button', { name: 'Un’altra 30+20' }).isVisible());
  fake.aiAuto = false;
  await page.getByRole('button', { name: 'Un’altra 30+20' }).click();
  check('another against the computer: asked with the same choices', await settles(() => fake.games.size === 2 && fake.lastAi.level === 3 && fake.lastAi.limit === 1800, 5000) && (await onTable(page)));
  fake.finish(game().id, 'aborted');
  await settles(async () => (await page.locator('.result').count()) === 1);
  await page.getByRole('button', { name: 'Cambia tempo' }).click();

  // A friend, by username.
  await page.getByRole('radio', { name: /Un amico/ }).click();
  await pickClock(page, '10+0');
  const field = page.getByLabel('Nome utente del tuo amico su Lichess');
  await mainButton(page).click();
  check('friend: without a name nothing is sent', (await says(page, 'Scrivi il nome utente')) && fake.calls(/POST \/api\/challenge\/(?!ai$)\w+$/).length === 0);
  await field.fill('nessuno');
  await mainButton(page).click();
  check('friend: an unknown name is explained', await says(page, 'Non trovo «nessuno» su Lichess'));
  await field.fill('Amica');
  await page.getByRole('radio', { name: 'Amichevole' }).click();
  await page.screenshot({ path: `${SHOTS}/lichess-scelta-amico.png` });
  await field.press('Enter');
  check('friend: the challenge is kept alive by an open request', await settles(() => fake.open('challenge').length === 1, 5000));
  const c = fake.lastChallenge;
  check('friend: 10+0 in seconds, casual', c.limit === 600 && c.increment === 0 && c.rated === false && c.dest.id === 'amica');
  check('friend: the wait names the friend', await says(page, 'Aspetto la risposta di Amica'));
  fake.answerChallenge(c.id, false, 'later');
  check('friend: a refusal is explained', await says(page, 'Amica non può adesso'));
  await mainButton(page).click();
  await settles(() => fake.open('challenge').length === 1, 5000);
  const cancelled = fake.lastChallenge;
  await page.getByRole('button', { name: 'Annulla' }).click();
  check('friend: cancelling withdraws the challenge', await settles(() => cancelled.status === 'canceled' && fake.open('challenge').length === 0));
  await mainButton(page).click();
  await settles(() => fake.open('challenge').length === 1 && fake.lastChallenge !== cancelled, 5000);
  fake.answerChallenge(fake.lastChallenge.id, true);
  check('friend: accepted, the game opens', await onTable(page));
  g = game();
  check('friend: it is the game of the challenge', g.id === fake.lastChallenge.id && (await says(page, 'Amica')));
  check('friend: the request of the challenge is closed', await settles(() => fake.open('challenge').length === 0));

  // A challenge that arrives during a game does not show: never while playing.
  const during = fake.challengeMe({ from: fake.users.rivale });
  await sleep(700);
  check('a challenge during a game does not disturb', !(await page.getByText('ti sfida').count()));
  // The chat is hidden; a message leaves a discreet sign, and is always text.
  fake.opponent(g.id).chat('<img src=x onerror=alert(1)><b>ciao</b>');
  const chat = page.getByRole('button', { name: /Chat/ });
  check('chat: a discreet sign says a message came', await settles(async () => (await chat.locator('.unread').count()) === 1));
  check('chat: closed until asked', !(await page.locator('.chat').count()));
  await chat.click();
  check('chat: the message is text, never markup', (await page.locator('.chat li').innerText()).includes('<img src=x onerror=alert(1)><b>ciao</b>') && (await page.locator('.chat img').count()) === 0);
  check('chat: read, the sign goes away', (await chat.locator('.unread').count()) === 0);
  // I can write too: one request to the room of the players, and the message is there once
  // although Lichess sends it back on the stream of the game.
  const chatField = page.getByRole('textbox', { name: 'Messaggio per l’avversario' });
  check('chat: an empty message cannot be sent', await page.getByRole('button', { name: 'Invia' }).isDisabled());
  await chatField.fill('Buona partita!');
  await chatField.press('Enter');
  check('chat: what I write goes to Lichess, to the room of the players', await settles(() => fake.said.some((said) => said.game === g.id && said.room === 'player' && said.text === 'Buona partita!')));
  check('chat: my message is shown as mine, and the field is empty again', await settles(async () => (await page.locator('.chat li.own').count()) === 1 && (await chatField.inputValue()) === ''));
  await sleep(400);
  check('chat: the copy Lichess sends back is not a second message, nor an unread one', (await page.locator('.chat li').count()) === 2 && (await chat.locator('.unread').count()) === 0 && fake.said.length === 1);
  // Refused by Lichess: the reason is said and the words stay in the field.
  fake.once(/POST \/api\/board\/game\/\w+\/chat/, { status: 400, body: { error: 'Invalid chat message' } });
  await chatField.fill('Ancora io');
  await page.getByRole('button', { name: 'Invia' }).click();
  check('chat: a message Lichess refuses says so, and stays to be sent again', (await says(page, 'Lichess non ha accettato il messaggio')) && (await chatField.inputValue()) === 'Ancora io' && (await page.locator('.chat li').count()) === 2);
  await chatField.fill('');
  await mine(page, 'e2e4', { g });
  await theirs(page, 'e7e5', g);
  fake.opponent(g.id).resign();
  check('they resign: "Hai vinto"', await settles(async () => /Hai vinto[\s\S]*L’avversario ha abbandonato/.test(await result(page))), await result(page).catch(() => ''));
  check('casual: no rating change is shown', !(await result(page)).includes('punti'));

  // Rematch: a new challenge to the same person.
  await page.getByRole('button', { name: 'Rivincita' }).click();
  check('rematch: a new challenge to the same opponent, same time and kind', await settles(() => fake.open('challenge').length === 1 && fake.lastChallenge.dest.id === 'amica' && fake.lastChallenge.limit === 600 && fake.lastChallenge.rated === false, 5000));
  await page.getByRole('button', { name: 'Annulla' }).click();

  // Challenges received: name, rating, time, accept and decline.
  check('received: the challenge that came during the game is shown now', await says(page, 'Rivale 1540 ti sfida'));
  await page.getByRole('group', { name: 'Sfida di Rivale' }).getByRole('button', { name: 'Rifiuta' }).click();
  check('received: declined on Lichess', await settles(() => during.status === 'declined') && !(await page.getByRole('group', { name: /Sfida di/ }).count()));
  const incoming = fake.challengeMe({ rated: true, limit: 900, increment: 10 });
  check('received: name, rating, time and kind', (await says(page, 'Amica 1490 ti sfida')) && (await says(page, '15+10')) && (await page.getByRole('group', { name: 'Sfida di Amica' }).innerText()).includes('classificata'));
  await page.screenshot({ path: `${SHOTS}/lichess-sfida-ricevuta.png` });
  fake.cancelChallenge(incoming.id);
  check('received: withdrawn by the challenger, it disappears', await settles(async () => !(await page.getByRole('group', { name: /Sfida di/ }).count())));
  fake.challengeMe({ finalColor: 'black' });
  await page.getByRole('group', { name: 'Sfida di Amica' }).getByRole('button', { name: 'Accetta' }).click();
  check('received: accepted, the game opens with our colour', await onTable(page) && (await settles(async () => (await page.locator('.stage .cb').getAttribute('data-side')) === 'black')));
  check('one request at a time', fake.overlaps === 0);
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Draw, takeback, time, an opponent who leaves, and the other endings', async () => {
  const { context, page, seen } = await start();
  const next = async (options) => {
    if (await page.locator('.result').count()) await page.getByRole('button', { name: 'Cambia tempo' }).click();
    await settles(() => seekButton(page).isVisible(), 5000);
    return paired(page, options);
  };
  let g = await paired(page, { color: 'white' });
  await mine(page, 'e2e4');
  await theirs(page, 'e7e5');

  // Draw: ours stays visible while it stands; theirs comes with two answers.
  await page.getByRole('button', { name: 'Patta' }).click();
  check('draw: our offer is on Lichess', await settles(() => g.draw === 'white'));
  check('draw: it stays visible, and cannot be offered twice', (await says(page, 'Hai proposto la patta')) && (await page.getByRole('button', { name: 'Patta' }).isDisabled()));
  fake.opponent(g.id).declineDraw();
  check('draw: declined, the notice goes away', await settles(async () => !(await page.getByText('Hai proposto la patta').count())));
  fake.opponent(g.id).offerDraw();
  const offer = page.getByRole('group', { name: 'Proposta di patta' });
  check('draw: their offer appears with accept and decline', (await settles(() => offer.isVisible())) && (await offer.getByRole('button').count()) === 2);
  const box = await offer.boundingBox();
  const board = await page.locator('.stage .cb').boundingBox();
  check('draw: beside the board, never over it', box.x >= board.x + board.width || box.x + box.width <= board.x);
  await page.screenshot({ path: `${SHOTS}/lichess-patta.png` });
  await offer.getByRole('button', { name: 'Rifiuta' }).click();
  check('draw: declined on Lichess', await settles(() => g.draw === null && fake.calls(/draw\/no/).length === 1) && (await settles(async () => !(await offer.count()))));

  // Takeback, both ways: the list of moves gets shorter.
  await mine(page, 'g1f3');
  await page.getByRole('button', { name: 'Riprendi' }).click();
  check('takeback: our request is on Lichess and on screen', await settles(() => g.takeback === 'white') && (await says(page, 'Hai chiesto di riprendere la mossa')));
  fake.opponent(g.id).proposeTakeback();
  check('takeback accepted: the move is gone from Lichess', g.moves.length === 2);
  check('takeback accepted: the board and the list follow', (await agrees(page, g)) && (await settles(async () => (await page.locator('.moves .mv').count()) === 2)));
  check('takeback accepted: it is our turn again', await settles(async () => (await title(page)).startsWith('Tocca a te')));
  await mine(page, 'b1c3');
  await theirs(page, 'g8f6');
  fake.opponent(g.id).proposeTakeback();
  const asks = page.getByRole('group', { name: 'Richiesta di riprendere la mossa' });
  check('takeback: their request appears with accept and decline', await settles(() => asks.isVisible()));
  await asks.getByRole('button', { name: 'Rifiuta' }).click();
  check('takeback: declined on Lichess', await settles(() => g.takeback === null && fake.calls(/takeback\/no/).length === 1));
  fake.opponent(g.id).proposeTakeback();
  await settles(() => asks.isVisible());
  await asks.getByRole('button', { name: 'Accetta' }).click();
  check('takeback: accepted, their move is gone', await settles(() => g.moves.length === 3) && (await agrees(page, g)) && (await settles(async () => (await page.locator('.moves .mv').count()) === 3)));
  await theirs(page, 'b8c6');

  // The draw, accepted.
  fake.opponent(g.id).offerDraw();
  await settles(() => offer.isVisible());
  await offer.getByRole('button', { name: 'Accetta' }).click();
  check('draw accepted: "Patta", by agreement', await settles(async () => /Patta[\s\S]*Patta d’accordo/.test(await result(page))), await result(page).catch(() => ''));
  check('draw accepted: the rating did not move', await settles(async () => (await result(page)).includes('Punteggio invariato')));
  check('a refused offer does not linger after the game', !(await page.locator('.notice').isVisible().catch(() => false)));

  // Time: decimals under 20 seconds, amber under a tenth, and the server decides.
  g = await next({ color: 'white', time: { white: 21_500, black: 600_000 } });
  await mine(page, 'e2e4', { g });
  await theirs(page, 'e7e5', g);
  check('time: tenths appear under 20 seconds', await settles(async () => /^0:1\d\.\d$/.test(await digits(page, 'mine')), 5000), await digits(page, 'mine'));
  check('time: the digits are amber under a tenth of the time', await page.locator('.zone.mine .clock').evaluate((el) => el.classList.contains('low')));
  // The drift from Lichess, read when a tenth turns on screen.
  let worst = 0;
  for (let i = 0; i < 12; i++) {
    const shown = await digits(page, 'mine');
    await page.waitForFunction((was) => document.querySelector('.zone.mine .clock').textContent.replace(/\s/g, '') !== was, shown, { polling: 'raf' });
    const server = fake.clock(g.id).white;
    const now = await digits(page, 'mine');
    const [, s, t] = /^0:(\d\d)\.(\d)$/.exec(now).map(Number);
    worst = Math.max(worst, Math.abs(server - (s * 1000 + (t + 1) * 100)));
  }
  check('time: the clock is within 100 ms of the one of Lichess', worst <= 100, `${Math.round(worst)} ms`);
  await mine(page, 'g1f3', { g });
  const stopped = await digits(page, 'mine');
  await sleep(600);
  check('time: our clock stops when we move', (await digits(page, 'mine')) === stopped);
  await theirs(page, 'b8c6', g);
  check('time: out of time, "Hai perso"', await settles(async () => /Hai perso[\s\S]*Hai finito il tempo/.test(await result(page)), 25_000), await result(page).catch(() => ''));
  check('time: Lichess decided it', g.status === 'outoftime' && g.winner === 'black');
  check('time: the rating change of a loss', await settles(async () => (await result(page)).includes('−8 punti')));

  // The opponent leaves: a countdown, then the claim.
  g = await next({ color: 'white' });
  await mine(page, 'e2e4', { g });
  await theirs(page, 'e7e5', g);
  fake.opponent(g.id).gone(3);
  check('gone: the countdown to the claim', await says(page, 'Potrai reclamare la vittoria tra'));
  const claim = page.getByRole('button', { name: 'Reclama la vittoria' });
  check('gone: no claim before the time', !(await claim.count()));
  check('gone: then the claim is offered', await settles(() => claim.isVisible(), 6000));
  await page.screenshot({ path: `${SHOTS}/lichess-reclama.png` });
  fake.opponent(g.id).back();
  check('gone: if they come back the claim goes away', await settles(async () => !(await claim.count())));
  fake.opponent(g.id).gone(1);
  await settles(() => claim.isVisible(), 5000);
  await claim.click();
  check('gone: claimed, "Hai vinto" because they left', await settles(async () => /Hai vinto[\s\S]*L’avversario ha lasciato la partita/.test(await result(page))), await result(page).catch(() => ''));

  // Stalemate, played on the board (the shortest one known).
  const STALEMATE = ['e2e3', 'a7a5', 'd1h5', 'a8a6', 'h5a5', 'h7h5', 'h2h4', 'a6h6', 'a5c7', 'f7f6', 'c7d7', 'e8f7', 'd7b7', 'd8d3', 'b7b8', 'd3h7', 'b8c8', 'f7g6'];
  g = await next({ color: 'white', moves: STALEMATE });
  await settles(async () => (await page.locator('.moves .mv').count()) === STALEMATE.length, 6000);
  await mine(page, 'c8e6', { g });
  check('stalemate: "Patta", by stalemate', await settles(async () => /Patta[\s\S]*Stallo/.test(await result(page))), await result(page).catch(() => ''));

  // Endings Lichess decides by itself.
  g = await next({ color: 'white' });
  fake.finish(g.id, 'noStart', 'black');
  check('no first move: said in its own words', await settles(async () => /Hai perso[\s\S]*Non hai fatto la prima mossa in tempo/.test(await result(page))), await result(page).catch(() => ''));
  g = await next({ color: 'black' });
  fake.finish(g.id, 'noStart', 'black');
  check('the opponent does not start: said in its own words', await settles(async () => /Hai vinto[\s\S]*L’avversario non ha iniziato la partita/.test(await result(page))), await result(page).catch(() => ''));
  g = await next({ color: 'white' });
  await mine(page, 'e2e4', { g });
  await theirs(page, 'e7e5', g);
  fake.finish(g.id, 'cheat', 'white');
  check('closed by Lichess: said in its own words', await settles(async () => /Partita chiusa da Lichess/.test(await result(page))), await result(page).catch(() => ''));
  g = await next({ color: 'white' });
  await mine(page, 'e2e4', { g });
  await theirs(page, 'e7e5', g);
  fake.finish(g.id, 'draw');
  check('draw without an offer: said in its own words', await settles(async () => /Patta[\s\S]*La partita finisce in parità/.test(await result(page))), await result(page).catch(() => ''));
  fake.withoutRatingDiff = true;
  g = await next({ color: 'white' });
  await mine(page, 'e2e4', { g });
  await theirs(page, 'e7e5', g);
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1);
  await sleep(500);
  check('no rating change from Lichess: none is invented', !(await result(page)).includes('punt'), await result(page));

  check('one request at a time', fake.overlaps === 0);
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('A draw claimed by repetition', async () => {
  const { context, page, seen } = await start();
  const g = await paired(page, { color: 'white' });
  const claim = page.getByRole('group', { name: 'Patta da reclamare' });
  await playLine(page, ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1'], 'white', g);
  check('repetition: nothing to claim before the third time', (await claim.count()) === 0);
  await page.getByRole('button', { name: 'Patta' }).waitFor();
  await theirs(page, 'f6g8', g);
  check('repetition: the third time the draw can be claimed', await settles(async () => (await claim.count()) === 1 && (await claim.innerText()).includes('La stessa posizione per la terza volta')));
  await sleep(500);
  await page.screenshot({ path: `${SHOTS}/lichess-patta-ripetizione.png` });
  await mine(page, 'e2e4', { g });
  check('repetition: the claim goes away when the position changes', await settles(async () => (await claim.count()) === 0));
  await theirs(page, 'e7e5', g);
  for (const [white, black] of [['g1f3', 'g8f6'], ['f3g1', 'f6g8'], ['g1f3', 'g8f6'], ['f3g1', 'f6g8']]) {
    await mine(page, white, { g });
    await theirs(page, black, g);
  }
  await settles(async () => (await claim.count()) === 1);
  await claim.getByRole('button', { name: 'Reclama la patta' }).click();
  check('repetition: claimed, the game is a draw on Lichess and on screen', await settles(async () => g.status === 'draw' && /Patta/.test(await result(page)), 6000), await result(page).catch(() => ''));
  check('repetition: the claim was asked once', fake.calls(/POST .*\/claim-draw$/).length === 1);
  check('one request at a time', fake.overlaps === 0);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Game after game through the choice of time', async () => {
  const { context, page, seen } = await start();
  let g = await paired(page, { color: 'white' });
  for (let i = 0; i < 9; i++) {
    await mine(page, 'e2e4', { g });
    if (i % 3 === 0) fake.opponent(g.id).resign();
    else if (i % 3 === 1) fake.finish(g.id, 'aborted');
    else {
      await theirs(page, 'e7e5', g);
      fake.opponent(g.id).resign();
    }
    if (!(await settles(async () => (await page.locator('.result').count()) === 1, 6000))) throw new Error(`game ${i}: no result`);
    await page.getByRole('button', { name: 'Cambia tempo' }).click();
    await settles(() => seekButton(page).isVisible(), 5000);
    g = await paired(page, { color: 'white' });
  }
  check('nine games through the choice: the first move always goes through', fake.games.size === 10);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Ten games in a row without reloading', async () => {
  const { context, page, seen } = await start({ init: spy });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  // What the page holds: the nodes of its document, and the nodes taken out of it that something still
  // keeps. The browser's own count (`Nodes`) is for the whole process and also counts the document behind
  // each SVG image: once the service worker that keeps the engine takes the page, the browser loads the
  // twelve pieces a second time (98 nodes for Merida), which is not the page growing. It is written beside.
  await cdp.send('DOM.enable');
  const sizeOf = (node) => 1 + (node.children ?? []).reduce((sum, child) => sum + sizeOf(child), 0);
  const measure = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    await sleep(300);
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const of = (name) => metrics.find((m) => m.name === name).value;
    const detached = (await cdp.send('DOM.getDetachedDomNodes')).detachedNodes.reduce((sum, entry) => sum + sizeOf(entry.treeNode), 0);
    const live = await page.evaluate(() => {
      let count = 0;
      for (const walker = document.createTreeWalker(document, NodeFilter.SHOW_ALL); walker.nextNode(); ) count++;
      return count;
    });
    return { heap: of('JSHeapUsedSize'), live, detached, process: `${of('Nodes')} nodes in ${of('Documents')} documents`, listeners: of('JSEventListeners'), timers: await page.evaluate(() => window.__timers()) };
  };
  const marks = [];
  /** No engine for two seconds on end: between two passes there is a moment without one. */
  const atRest = async () => {
    let since = Date.now();
    for (const began = Date.now(); Date.now() - began < 240_000; ) {
      if (page.workers().some((worker) => /stockfish/.test(worker.url()))) since = Date.now();
      else if (Date.now() - since >= 2000) return true;
      await sleep(100);
    }
    return false;
  };
  for (let i = 1; i <= 10; i++) {
    if (i === 1) await seekButton(page).click();
    else await page.getByRole('button', { name: 'Un’altra 10+0' }).click();
    if (!(await settles(() => fake.seeks.size === 1, 6000))) throw new Error(`game ${i}: the seek did not reach Lichess`);
    const color = i % 2 ? 'white' : 'black';
    const g = fake.pair({ color });
    if (!(await onTable(page, g))) throw new Error(`game ${i}: did not open`);
    await playLine(page, GAME_WHITE.slice(0, 6), color, g);
    if (i % 3 === 0) fake.opponent(g.id).resign();
    else {
      await page.getByRole('button', { name: 'Abbandona' }).click();
      await page.getByRole('button', { name: 'Confermi? Abbandona' }).click();
    }
    if (!(await settles(async () => (await page.locator('.result').count()) === 1 && fake.open('game').length === 0, 6000))) throw new Error(`game ${i}: did not end cleanly`);
    await sleep(400);
    if (i === 2 || i === 10) {
      // A seek that Lichess closed waits 2.5 s to see whether the game arrives: after a short game that wait
      // is still running. It is not left behind, so it is let finish before the timers are counted.
      await sleep(2600);
      // The games just played are being analysed: an engine that starts has a timer of its own. The page is
      // measured when that work is over, which is also when anything left behind would show.
      if (!(await atRest())) throw new Error(`game ${i}: the engine never came to rest`);
      marks.push(await measure());
    }
  }
  const [early, late] = marks;
  check('ten games: all played and ended', fake.games.size === 10 && [...fake.games.values()].every((g) => g.status === 'resign'));
  check('ten games: one stream of events for all of them, never opened again', fake.calls(/GET \/api\/stream\/event/).length === 1 && fake.open('event').length === 1);
  check('ten games: no engine is left at work', !page.workers().some((worker) => /stockfish/.test(worker.url())));
  check('ten games: no stream of a game or seek is left open', fake.open('game').length === 0 && fake.open('seek').length === 0 && fake.seeks.size === 0);
  check('ten games: one stream per game', fake.calls(/GET \/api\/board\/game\/stream/).length === 10);
  check('ten games: no timer is left behind', late.timers <= early.timers, `${early.timers} -> ${late.timers} ${JSON.stringify(await page.evaluate(() => window.__pending()))}`);
  console.log(`      the page: ${early.live} -> ${late.live} nodes, ${early.detached} -> ${late.detached} kept outside it, ${early.listeners} -> ${late.listeners} listeners; the whole process: ${early.process} -> ${late.process}`);
  check('ten games: the page does not grow', late.live <= early.live * 1.05 && late.detached <= early.detached * 1.05 + 10 && late.listeners <= early.listeners + 5, `nodes ${early.live} -> ${late.live}, kept outside the page ${early.detached} -> ${late.detached}, listeners ${early.listeners} -> ${late.listeners}`);
  check('ten games: memory is stable', late.heap - early.heap < 2_500_000, `${Math.round(early.heap / 1024)} kB -> ${Math.round(late.heap / 1024)} kB`);
  check('ten games: one request at a time', fake.overlaps === 0);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('A whole game on a slow and irregular network', async () => {
  const { context, page, seen } = await start();
  fake.latency = [150, 450];
  const began = Date.now();
  const g = await paired(page, { color: 'white' });
  let instant = 0;
  let mineCount = 0;
  for (let i = 0; i < GAME_WHITE.length; i++) {
    const uci = GAME_WHITE[i];
    if (i % 2) {
      await theirs(page, uci, g);
      continue;
    }
    mineCount++;
    const before = g.moves.length;
    await clickMove(page, uci.slice(0, 2), uci.slice(2, 4));
    if (uci[4]) await page.locator('.cb-promo').getByRole('button', { name: PROMOTION[uci[4]] }).click();
    // The piece is on its square at once, long before Lichess has the move.
    const shown = await settles(async () => (await page.locator('.moves .mv').count()) === before + 1, 140);
    if (shown && g.moves.length === before) instant++;
    if (!(await settles(() => g.moves.length === before + 1, 8000))) throw new Error(`move ${uci} did not arrive`);
  }
  check('slow network: every move is on screen before Lichess answers', instant === mineCount, `${instant}/${mineCount}`);
  check('slow network: the game ends in mate, on Lichess and on screen', g.status === 'mate' && (await settles(async () => /Hai vinto[\s\S]*Scacco matto/.test(await result(page)), 6000)));
  check('slow network: every move was sent once', JSON.stringify(sent(g)) === JSON.stringify(GAME_WHITE.filter((_, i) => i % 2 === 0)), sent(g).join(' '));
  check('slow network: the board agrees with Lichess', await agrees(page, g));
  check('slow network: no refusal, no lost connection on the way', !(await page.getByText('non ha accettato').count()) && !(await page.getByText('Connessione persa').count()));
  check('slow network: one request at a time', fake.overlaps === 0);
  check('slow network: the rating change arrives', await settles(async () => (await result(page)).includes('+7 punti'), 4000));
  console.log(`     (21 moves with 150-450 ms of delay each way: ${Math.round((Date.now() - began) / 100) / 10} s)`);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('The page of a player: the public numbers of Lichess, also during a game', async () => {
  const { page, seen } = await start();
  const sheet = page.locator('dialog.profile [data-profile]');
  const state = () => sheet.getAttribute('data-state').catch(() => '');
  const ready = (name, ms = 8000) => settles(async () => (await sheet.getAttribute('data-profile').catch(() => '')) === name && (await state()) === 'ready' && (await sheet.locator('[data-perf]').count()) > 0, ms);
  const whole = () => settles(async () => !/Arriva il resto/.test(await sheet.innerText()), 8000);
  const gets = (from) => fake.log.slice(from).filter((entry) => entry.method === 'GET' && !/stream/.test(entry.path)).map((entry) => entry.path);
  const me = fake.account.id;

  const g = await paired(page, { color: 'white' });
  const them = (await page.locator('.zone.them .who').innerText()).trim();
  let from = fake.log.length;
  await page.locator('.zone.them .who').click();
  check('the name of the opponent opens their page, in the app', (await ready(them)) && (await whole()), `${await state()} ${await sheet.innerText().catch(() => '')}`);
  const text = (await sheet.innerText()).replace(/\s+/g, ' ');
  check('it shows the scores of Lichess, the games played and the score between us', /Punteggi su Lichess/.test(text) && /partit/.test(text) && (await sheet.locator('[data-cross]').count()) === 1, text);
  check('whose the numbers are is said', /Dati di Lichess\./.test(text), text);
  const asked = gets(from);
  check('three requests: the account, how its score went, the score between us', asked.length === 3 && asked[0].toLowerCase() === `/api/user/${them.toLowerCase()}` && asked[1].toLowerCase() === `/api/user/${them.toLowerCase()}/rating-history` && asked[2].toLowerCase() === `/api/crosstable/${me}/${them.toLowerCase()}`, asked.join(' '));
  check('one at a time, like every other request', fake.together === 1, `${fake.together} ${fake.whichTogether?.join(' ') ?? ''}`);
  check('no challenge is offered during a game, and no way out of Lichess on the page of another', (await sheet.locator('[data-challenge]').count()) === 0 && (await sheet.locator('[data-leave]').count()) === 0);
  await page.screenshot({ path: `${SHOTS}/partita-profilo.png` });
  await page.keyboard.press('Escape');
  check('Esc closes it, and the game is there as it was', (await settles(async () => (await page.locator('dialog.profile[open]').count()) === 0)) && (await onTable(page, g)));

  // A move never waits for a page being read: it takes the queue from the read in flight.
  fake.once(/GET \/api\/user\/[\w-]+$/, { wait: 2500 });
  await page.locator('.zone.them .who').click();
  await settles(async () => (await state()) === 'asking', 2000);
  await page.keyboard.press('Escape');
  const began = Date.now();
  await clickMove(page, 'e2', 'e4');
  check('a move made while a page is being read reaches Lichess at once', (await settles(() => moveCalls().length === 1, 1500)) && Date.now() - began < 2000, `${moveCalls().length} after ${Date.now() - began} ms`);
  check('…and is accepted', await settles(() => fake.games.get(g.id).moves.join(' ') === 'e2e4', 3000), fake.games.get(g.id).moves.join(' '));

  // My own page, from my name on the table.
  from = fake.log.length;
  await page.locator('.zone.mine .who').click();
  check('my name opens my own page', (await ready(fake.account.username)) && (await whole()), await sheet.innerText().catch(() => ''));
  check('for me there is no score between two, and it is not asked', (await sheet.locator('[data-cross]').count()) === 0 && gets(from).every((path) => !/crosstable/.test(path)), gets(from).join(' '));
  check('the way out of Lichess is on my page', (await sheet.locator('[data-leave]').count()) === 1);
  await page.keyboard.press('Escape');

  // Nothing of this is help: whatever was asked is the account, never a position.
  const all = fake.log.filter((entry) => /user\/|crosstable/.test(entry.path) && !/games\/user/.test(entry.path));
  check('nothing asked for a page carries a position or a move', all.every((entry) => !/fen|moves|play=/.test(entry.query ?? '')), all.map((entry) => entry.query).join(' '));

  // After the game a challenge can be prepared from the page.
  fake.opponent(g.id).resign();
  await settles(() => page.locator('.result').isVisible(), 6000);
  await page.locator('.zone.them .who').click();
  check('after the game the page offers «Sfida»', (await ready(them)) && (await sheet.locator('[data-challenge]').count()) === 1);
  await sheet.locator('[data-challenge]').click();
  check('«Sfida» prepares the challenge in Gioca, without sending it', (await settles(async () => (await page.locator('dialog.profile[open]').count()) === 0)) && (await settles(async () => (await page.locator('input.friend').inputValue().catch(() => '')).toLowerCase() === them.toLowerCase(), 5000)) && fake.calls(/POST \/api\/challenge\//).length === 0, await page.locator('.zone').first().innerText().catch(() => ''));

  // A name Lichess does not know.
  fake.once(/GET \/api\/user\/[\w-]+$/, { status: 404, body: { error: 'Not found' } });
  await page.evaluate(() => document.querySelector('nav .account').click());
  check('a refusal is said on the page, with a way to try again', (await settles(async () => (await state()) === 'failed', 6000)) && (await sheet.getByRole('button', { name: /^Riprov/ }).count()) === 1, await sheet.innerText().catch(() => ''));
  await sheet.getByRole('button', { name: /^Riprov/ }).click();
  check('«Riprova» asks again, and the page arrives', await ready(fake.account.username));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
});

await group('Fair play: nothing helps during a game', async () => {
  const { context, page, seen } = await start();
  const effects = page.locator('.effects button');
  const aspetto = () => page.locator('nav a', { hasText: 'Aspetto' }).click();
  const gioca = () => page.locator('nav a', { hasText: 'Gioca' }).click();
  const off = () => settles(async () => (await effects.count()) === 9 && (await page.locator('.effects button:disabled').count()) === 9);
  const on = () => settles(async () => (await effects.count()) === 9 && (await page.locator('.effects button:disabled').count()) === 0);

  await aspetto();
  check('no game: the trial effects can be tried', await on());
  await gioca();
  const g = await paired(page, { color: 'black' });

  // The short version of a move: everything that moves ends within 400 ms. The length is read from
  // the animations themselves (when each starts, how long it lasts at its rate), not from the
  // frames that happened to be drawn: on a busy machine a late frame would add time that is not there.
  const boardStill = () => settles(() => page.evaluate(() => !document.getAnimations().some((a) => a.playState === 'running' && a.effect?.target?.closest?.('.stage .cb'))), 3000);
  const watch = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const from = Number(document.timeline.currentTime);
          const began = performance.now();
          const seenOnes = new Map();
          let fastest = 1;
          const tick = () => {
            for (const a of document.getAnimations()) {
              if (!a.effect?.target?.closest?.('.stage .cb') || a.startTime === null || Number(a.startTime) < from) continue;
              const start = Number(a.startTime);
              seenOnes.set(a, [start, start + Number(a.effect.getComputedTiming().endTime) / a.playbackRate]);
              fastest = Math.max(fastest, a.playbackRate);
            }
            if (performance.now() - began < 1400) requestAnimationFrame(tick);
            else {
              const all = [...seenOnes.values()];
              resolve({ ms: all.length ? Math.round(Math.max(...all.map((one) => one[1])) - Math.min(...all.map((one) => one[0]))) : 0, fastest, count: all.length });
            }
          };
          tick();
        }),
    );
  await theirs(page, 'b2b3', g);
  await mine(page, 'g7g6', { g });
  await theirs(page, 'c1b2', g);
  await mine(page, 'g8f6', { g });
  await boardStill();
  let watching = watch();
  fake.move(g.id, 'b2f6');
  let seenMove = await watching;
  check('live: a long capture ends within 400 ms', seenMove.ms > 100 && seenMove.ms <= 400, JSON.stringify(seenMove));
  check('live: it is the same move, played faster', seenMove.fastest > 1.2, JSON.stringify(seenMove));
  check('live: no judgement of the move is shown', (await page.locator('.stage .cb-tag').count()) === 0 && (await page.locator('.stage .cb-crack, .stage .cb-veil').count()) === 0);
  await boardStill();
  watching = watch();
  await clickMove(page, 'e7', 'f6');
  seenMove = await watching;
  check('live: our own capture too', seenMove.ms <= 400, JSON.stringify(seenMove));
  check('live: the light shows time and nothing else', (await page.locator('.light .column').count()) === 2 && (await page.evaluate(() => [...document.querySelectorAll('.light .lamp')].every((el) => !/k-|kind|flash/.test(el.className) || getComputedStyle(el).opacity === '0'))));

  // In Aspetto, during the game: no trial effects, no second board to try moves on.
  await aspetto();
  check('Aspetto during a game: every trial effect is switched off', await off());
  check('Aspetto during a game: and it says why', await says(page, 'Spenti durante la partita'));
  await page.screenshot({ path: `${SHOTS}/lichess-aspetto-in-partita.png` });
  const before = JSON.stringify(await pieces(page));
  await effects.first().click({ force: true }).catch(() => {});
  await sleep(400);
  check('Aspetto during a game: a click on an effect does nothing', (await page.locator('.stage .cb-tag').count()) === 0 && JSON.stringify(await pieces(page)) === before);
  const a = await point(page, 'e2');
  const b = await point(page, 'e4');
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await sleep(400);
  check('Aspetto during a game: the preview cannot be played on', JSON.stringify(await pieces(page)) === before && (await page.locator('.cb-sq.dot, .cb-sq.cap').count()) === 0);
  check('elsewhere: the bar says the game goes on', (await page.locator('nav .live').innerText()).trim() === 'In partita');
  fake.move(g.id, 'e2e3');
  check('elsewhere: the bar and the tab say when it is our turn', await settles(async () => (await page.locator('nav .live').innerText()).trim() === 'Tocca a te' && (await title(page)).startsWith('Tocca a te')), await title(page));
  await page.screenshot({ path: `${SHOTS}/lichess-barra-tocca-a-te.png`, clip: { x: 0, y: 0, width: 320, height: 300 } });
  await gioca();
  check('back in Gioca: the board is the game again', await agrees(page, g));
  await mine(page, 'd7d5', { g });
  // The screen that left let go of the board after the game had taken it: the board is still the game's.
  check('back in Gioca: the board stays playable by hand and by keyboard once Aspetto is gone', await settles(async () => (await page.locator('.zone.aspetto').count()) === 0 && (await page.locator('.stage .cb.cb-live-input[tabindex="0"][role="application"]').count()) === 1), await page.locator('.stage .cb').evaluate((el) => `${el.className} ${el.getAttribute('tabindex')} ${el.getAttribute('role')}`));

  // Without the stream of events what goes on is not known: the strict rule holds.
  await aspetto();
  fake.opponent(g.id).resign();
  check('after the game: the effects come back', await on());
  await context.setOffline(true);
  fake.cut('event');
  check('state unknown (no network): the effects are switched off', await off());
  await context.setOffline(false);
  check('state known again: the effects come back', await settles(async () => (await page.locator('.effects button:disabled').count()) === 0, 15_000));

  // A game started on the site of Lichess, of a kind this client does not play: it still counts.
  const bullet = fake.startGame({ limit: 60, increment: 0, color: 'white' });
  check('a game started on Lichess: the effects are switched off', await off());
  await gioca();
  await sleep(600);
  check('a bullet game is not opened here', fake.open('game').length === 0 && (await page.locator('.result').innerText()).includes('L’avversario ha abbandonato'));
  fake.finish(bullet.id, 'resign', 'white');
  await aspetto();
  check('when it ends the effects come back', await on());
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Before a game: what goes wrong lately, never during a search or with the state unknown', async () => {
  const { context, page, seen } = await start();
  const line = page.locator('.zone.right .lately');
  const gone = () => settles(async () => (await line.count()) === 0, 6000);
  // The games of the account arrive by themselves after the access: the sentence is read from them.
  check('with my games judged: one sentence above the action, and a link to Allenati', (await settles(() => line.isVisible(), 30_000)) && /^Ultimamente [^0-9%]+\.$/.test((await line.locator('.flaw').innerText()).trim()) && /^#\/(allenati|aperture)/.test((await line.locator('a').getAttribute('href')) ?? ''), await line.innerText().catch(() => 'no line'));
  const engines = () => page.workers().filter((worker) => /stockfish/.test(worker.url())).length;
  check('no engine was needed to say it', engines() === 0);

  await seekButton(page).click();
  await settles(() => fake.seeks.size === 1, 6000);
  check('while an opponent is looked for it is not there', await gone());
  await page.getByRole('button', { name: 'Annulla' }).click();
  check('the search called off: it is back', await settles(() => line.isVisible(), 8000));

  // Without the stream of events what goes on is not known: the strict rule holds.
  await context.setOffline(true);
  fake.cut('event');
  check('state unknown (no network): it is not there', await gone());
  await context.setOffline(false);
  check('state known again: it is back', await settles(() => line.isVisible(), 20_000));

  // A game, started here: the screen is the game's, and when it ends the line has not come back over it.
  const g = await paired(page, { color: 'white' });
  check('during a game there is no such line anywhere', (await page.locator('.lately').count()) === 0);
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Two tabs during a game', async () => {
  const first = await start();
  const g = await paired(first.page, { color: 'white' });
  await mine(first.page, 'e2e4', { g });
  const second = await openPage(browser, { context: first.context });
  await second.page.goto(`${BASE}#/gioca`);
  check('second tab: it says the game is in the other tab', await says(second.page, 'La partita è nell’altra scheda'));
  check('second tab: it opened no stream', fake.open('event').length === 1 && fake.open('game').length === 1);
  await sleep(600);
  await second.page.screenshot({ path: `${SHOTS}/lichess-altra-scheda.png` });
  await second.page.getByRole('button', { name: 'Gioca qui' }).click();
  check('"Gioca qui": the game opens in the second tab', await onTable(second.page) && (await agrees(second.page, g)));
  check('"Gioca qui": the first tab lets go, and says where the game is', await settles(async () => (await first.page.locator('.zone.mine').count()) === 0 && (await first.page.getByText('La partita è nell’altra scheda').count()) === 1, 6000));
  check('"Gioca qui": still one stream of events and one of the game', await settles(() => fake.open('event').length === 1 && fake.open('game').length === 1, 6000));
  await theirs(second.page, 'e7e5', g);
  await mine(second.page, 'g1f3', { g });
  check('the game goes on in the second tab', g.moves.length === 3 && sent(g).length === 2);
  check('one request at a time, across tabs', fake.overlaps === 0);
  check('no errors in the console', problems(first.seen).length === 0 && problems(second.seen).length === 0, [...problems(first.seen), ...problems(second.seen)].join(' | '));
  await first.context.close();
});

await group('Comfort: sounds, screen awake, full screen, closing the tab', async () => {
  const { context, page, seen } = await start({ init: spy });
  check('no sound before a click that leads to one', (await page.evaluate(() => window.__sounds)) === 0);
  // Full screen stays through the search, the game and the next game.
  await page.keyboard.press('f');
  const full = await settles(() => page.evaluate(() => !!document.fullscreenElement), 2000);
  if (!full) console.log('     (full screen is not available in this browser: not checked)');
  const g = await paired(page, { color: 'white' });
  check('found: a sound says so', await settles(async () => (await page.evaluate(() => window.__sounds)) >= 3), String(await page.evaluate(() => window.__sounds)));
  const wake = await page.evaluate(() => ('wakeLock' in navigator ? window.__wake : null));
  if (wake === null) console.log('     (no Wake Lock in this browser: not checked)');
  else check('in a game: the screen is asked to stay awake', await settles(() => page.evaluate(() => window.__wake >= 1)), String(wake));
  let sounds = await page.evaluate(() => window.__sounds);
  await mine(page, 'e2e4', { g });
  check('a move makes a sound', await settles(async () => (await page.evaluate(() => window.__sounds)) > sounds, 1500));
  await theirs(page, 'd7d5', g);
  await sleep(500);
  sounds = await page.evaluate(() => window.__sounds);
  await mine(page, 'e4d5', { g });
  check('a capture makes a sound', await settles(async () => (await page.evaluate(() => window.__sounds)) > sounds, 1500));
  if (full) check('full screen: kept during the game', await page.evaluate(() => !!document.fullscreenElement));
  await sleep(500);
  sounds = await page.evaluate(() => window.__sounds);
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1);
  check('the end makes a sound', await settles(async () => (await page.evaluate(() => window.__sounds)) > sounds));
  if (wake !== null) check('after the game: the screen may sleep again', await settles(() => page.evaluate(() => window.__awake === 0)));
  await page.getByRole('button', { name: 'Un’altra 10+0' }).click();
  await settles(() => fake.seeks.size === 1, 6000);
  if (full) check('full screen: kept into the next search', await page.evaluate(() => !!document.fullscreenElement));
  const next = fake.pair({ color: 'black' });
  await onTable(page, next);
  if (full) check('full screen: kept into the next game', await page.evaluate(() => !!document.fullscreenElement));

  // One warning, once, when a tenth of the time is left.
  fake.finish(next.id, 'aborted');
  await settles(async () => (await page.locator('.result').count()) === 1);
  await page.getByRole('button', { name: 'Un’altra 10+0' }).click();
  await settles(() => fake.seeks.size === 1, 6000);
  const short = fake.pair({ color: 'white', time: { white: 61_200, black: 600_000 } });
  await onTable(page, short);
  await mine(page, 'e2e4', { g: short });
  await theirs(page, 'e7e5', short);
  await sleep(500);
  sounds = await page.evaluate(() => window.__sounds);
  check('low time: no warning above a tenth of the time', (await digits(page, 'mine')).startsWith('1:0'));
  check('low time: a warning when a tenth is left', await settles(async () => (await page.evaluate(() => window.__sounds)) === sounds + 2, 3000), `${sounds} -> ${await page.evaluate(() => window.__sounds)}`);
  await mine(page, 'g1f3', { g: short });
  await sleep(600);
  await theirs(page, 'b8c6', short);
  await sleep(1200);
  // A move and its answer make one sound each: nothing more.
  check('low time: the warning is not repeated', (await page.evaluate(() => window.__sounds)) === sounds + 4, String((await page.evaluate(() => window.__sounds)) - sounds));

  // Closing the tab during a game asks first.
  let asked = '';
  page.once('dialog', (dialog) => {
    asked = dialog.type();
    void dialog.dismiss();
  });
  await page.close({ runBeforeUnload: true });
  check('closing the tab during a game: the browser asks first', await settles(() => asked === 'beforeunload', 3000), asked);
  check('closing refused: the game is still there', !page.isClosed() && (await agrees(page, short)));
  fake.finish(short.id, 'aborted');
  await settles(async () => (await page.locator('.result').count()) === 1);

  // After the game the tab closes without asking.
  await page.close({ runBeforeUnload: true });
  check('closing the tab after the game: nothing is asked', await settles(() => page.isClosed(), 3000));

  // With the sounds switched off in Aspetto there is none.
  const quiet = await openPage(browser, { context });
  await quiet.page.addInitScript(spy);
  await quiet.page.addInitScript(() => localStorage.setItem('scacchi:aspetto', JSON.stringify({ sounds: false })));
  await quiet.page.goto(`${BASE}#/gioca`);
  await settles(() => seekButton(quiet.page).isVisible(), 6000);
  await settles(() => fake.open('event').length === 1, 5000);
  const silent = await paired(quiet.page, { color: 'white' });
  await mine(quiet.page, 'e2e4', { g: silent });
  check('sounds off in Aspetto: none is played', (await quiet.page.evaluate(() => window.__sounds)) === 0);
  check('no errors in the console', problems(seen).length === 0 && problems(quiet.seen).length === 0, [...problems(seen), ...problems(quiet.seen)].join(' | '));
  await context.close();
});

await group('The demo, with an account and without', async () => {
  // Logged in, the demo is still there with ?demo. It asks Lichess one thing only: the stream of
  // events of the saved account, to know that no game of mine is on while the demo helps me.
  const { context, page, seen } = await start();
  const asked = fake.log.length;
  await page.goto(`${BASE}?demo#/gioca`);
  await page.getByRole('button', { name: 'Cerca avversario' }).click();
  check('?demo: the example game starts', await onTable(page) && (await says(page, 'avversario')));
  await page.getByRole('button', { name: 'Patta' }).click();
  check('?demo: the draw is declined with a notice', await says(page, 'rifiuta la patta'));
  await page.getByRole('button', { name: 'Abbandona' }).click();
  await page.getByRole('button', { name: 'Confermi? Abbandona' }).click();
  await settles(async () => (await page.locator('.result').count()) === 1);
  check('the notice of the declined draw does not outlive the game', await settles(async () => !(await page.getByText('rifiuta la patta').isVisible().catch(() => false)), 1500));
  const since = fake.log.slice(asked).map((e) => e.path);
  check('?demo with a saved login: only the stream of events is asked to Lichess', since.every((path) => path === '/api/stream/event') && fake.open('event').length <= 1, since.join(' '));
  check('?demo: the end of the demo offers a new game, not Lichess', (await page.getByRole('button', { name: 'Nuova partita' }).isVisible()) && !(await page.getByText('Apri su Lichess').count()));
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await page.getByRole('button', { name: 'Cerca avversario' }).click();
  await onTable(page);
  await page.getByRole('button', { name: 'Patta' }).click();
  await says(page, 'rifiuta la patta');
  await page.locator('nav a', { hasText: 'Aspetto' }).click();
  check('the notice of the declined draw does not follow to another section', await settles(async () => !(await page.getByText('rifiuta la patta').isVisible().catch(() => false)), 1500));
  check('the demo does not switch off the trial effects', await settles(async () => (await page.locator('.effects button:disabled').count()) === 0 && (await page.locator('.effects button').count()) === 9));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();

  // Without an account, one discreet step from the login.
  fake.reset();
  const anon = await openPage(browser);
  await anon.page.goto(`${BASE}#/gioca`);
  await anon.page.getByRole('button', { name: 'Prova subito, senza account' }).click();
  check('logged out: the demo starts from the discreet button', await onTable(anon.page) && (await says(anon.page, 'avversario')));
  check('logged out: nothing was asked to Lichess', fake.log.length === 0);
  await anon.context.close();
});

await group('Arrows and circles in a game: mine only', async () => {
  const { context, page, seen } = await start();
  const g = await paired(page, { color: 'white' });
  const drawnNow = () => page.locator('.stage .cb-draw').evaluate((el) => [...el.children].map((n) => `${n.dataset.shape}${n.classList.contains('alt') ? '*' : ''}`).sort().join(' '));
  const drawn = (wanted) => settles(async () => (await drawnNow()) === wanted, 3000);
  const pre = () => page.locator('.cb-sq.pre').count();
  const rightDrag = async (from, to) => {
    const a = await point(page, from);
    const b = await point(page, to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(b.x, b.y, { steps: 6 });
    await page.mouse.up({ button: 'right' });
  };
  const rightClick = async (square) => {
    const at = await point(page, square);
    await page.mouse.click(at.x, at.y, { button: 'right' });
  };
  // Everything asked of Lichess from here on must be of the game: its moves and its stream.
  const from = fake.log.length;
  const others = () => fake.log.slice(from).filter((e) => !/^\/api\/(board\/game\/|stream\/event)/.test(e.path)).map((e) => `${e.method} ${e.path}`);
  const bodies = () => fake.log.slice(from).map((e) => `${e.path} ${JSON.stringify(e.body ?? '')}`).join('\n');

  await rightDrag('g1', 'f3');
  await rightClick('e4');
  check('on my turn I draw an arrow and a circle', await drawn('e4 g1f3'), await drawnNow());
  check('drawing plays nothing', sent(g).length === 0 && g.moves.length === 0);
  await mine(page, 'e2e4');
  check('my move wipes them', await drawn(''), await drawnNow());

  // The opponent thinks: a premove waits, and I draw around it.
  await clickMove(page, 'g1', 'f3');
  await settles(async () => (await pre()) === 2);
  await rightDrag('f1', 'c4');
  check('a right drag draws, and leaves the premove where it is', (await drawn('f1c4')) && (await pre()) === 2, `${await drawnNow()} ${await pre()}`);
  await rightDrag('d2', 'd4');
  check('…as many times as I like', (await drawn('d2d4 f1c4')) && (await pre()) === 2);
  await rightClick('a5');
  check('a right click takes the premove back, and draws no circle', (await settles(async () => (await pre()) === 0)) && (await drawnNow()) === 'd2d4 f1c4', `${await drawnNow()} ${await pre()}`);
  await rightClick('a5');
  check('with nothing to take back, the same click draws the circle', await drawn('a5 d2d4 f1c4'), await drawnNow());
  check('none of this sent a move', sent(g).length === 1);

  // A piece chosen: the right click puts it down first.
  await theirs(page, 'e7e5');
  check('the opponent\'s move wipes what I drew', await drawn(''), await drawnNow());
  const piece = await point(page, 'g1');
  await page.mouse.click(piece.x, piece.y);
  check('a piece chosen shows where it can go', await settles(async () => (await page.locator('.cb-sq.dot').count()) > 0));
  await rightClick('h5');
  check('a right click puts the piece down, and draws no circle', (await settles(async () => (await page.locator('.cb-sq.dot').count()) === 0)) && (await drawnNow()) === '', await drawnNow());
  await rightDrag('g1', 'f3');
  await drawn('g1f3');
  await page.screenshot({ path: `${SHOTS}/lichess-frecce.png` });

  // The premove fires with arrows on the board, once, and they go with the position.
  await mine(page, 'g1f3');
  await clickMove(page, 'f1', 'c4');
  await settles(async () => (await pre()) === 2);
  await rightDrag('c4', 'f7');
  await drawn('c4f7');
  await theirs(page, 'b8c6');
  check('the premove still fires, once, with arrows on the board', (await settles(() => g.moves.length === 5 && g.moves[4] === 'f1c4', 4000)) && sent(g).filter((m) => m === 'f1c4').length === 1, g.moves.join(' '));
  check('…and the arrows are gone with the position', await drawn(''), await drawnNow());
  check('the board agrees with Lichess', await agrees(page, g));

  // Mine only: nothing about them ever reaches Lichess.
  await rightDrag('d8', 'h4');
  await rightClick('f7');
  await sleep(600);
  check('no request beside the game\'s own', others().length === 0, others().join(', '));
  check('what I drew is in no request', !/shape|arrow|circle|brush/i.test(bodies()) && sent(g).join(' ') === 'e2e4 g1f3 f1c4', sent(g).join(' '));
  check('no engine, no help', page.workers().filter((w) => /stockfish/.test(w.url())).length === 0);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Looking back at the moves already played', async () => {
  const { context, page, seen } = await start();
  const g = await paired(page, { color: 'white' });
  const past = page.locator('.past');
  const viewing = () => past.getAttribute('data-viewing');
  const at = (n) => settles(async () => (await viewing()) === String(n), 3000);
  const shows = (count) => settles(async () => JSON.stringify(await pieces(page)) === JSON.stringify(piecesOf(position(g.moves.slice(0, count)))), 4000);
  const here = () => page.locator('.moves .here').innerText();
  const engines = () => page.workers().filter((w) => /stockfish/.test(w.url())).length;
  // Everything asked of Lichess from here on must be of the game: its moves, its actions, its stream.
  const from = fake.log.length;
  const hitsFrom = app.hits.length;
  const helpers = () => fake.log.slice(from).filter((e) => !/^\/api\/(board\/game\/|stream\/event)/.test(e.path)).map((e) => `${e.method} ${e.path}`);

  check('before the first move there is nothing to look back at', (await past.getByRole('button', { name: 'Mossa precedente' }).isDisabled()) && (await viewing()) === '');
  await playLine(page, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'], 'white', g);
  const sentBefore = sent(g).length;

  // The board was touched with the mouse: the arrows walk through the moves, and no ring of the focus shows up.
  const ring = () => page.locator('.stage .cb').evaluate((el) => (el === document.activeElement ? `${getComputedStyle(el).outlineStyle} ${getComputedStyle(el).outlineWidth}` : 'no focus'));
  const quiet = await point(page, 'a4');
  await page.mouse.click(quiet.x, quiet.y);
  await page.keyboard.press('ArrowLeft');
  await at(5);
  check('a board touched with the mouse: no ring with the arrows', (await ring()).startsWith('none'), await ring());
  await page.keyboard.press('ArrowRight');
  await at('');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  check('a board reached with Tab: the ring is there', (await ring()) === 'solid 2px', await ring());
  await page.mouse.click(quiet.x, quiet.y);
  await page.keyboard.press('ArrowLeft');
  await at(5);
  check('…and goes at the first touch', (await ring()).startsWith('none'), await ring());
  await page.keyboard.press('ArrowRight');
  await at('');

  await page.keyboard.press('ArrowLeft');
  check('←: the move before is on the board', (await at(5)) && (await shows(5)));
  check('looking back: it says where, with the way back', (await says(page, 'Mossa 5 di 6')) && (await page.getByRole('button', { name: 'Torna alla partita' }).isVisible()));
  check('looking back: the move on the board stands out in the list', (await here()) === 'Ac4' && (await page.locator('.moves [aria-current=step]').count()) === 1);
  await page.screenshot({ path: `${SHOTS}/lichess-indietro.png` });
  await page.keyboard.press('ArrowLeft');
  check('← again: one more', (await at(4)) && (await shows(4)));
  await page.keyboard.press('ArrowRight');
  check('→: one forward', (await at(5)) && (await shows(5)));
  await page.keyboard.press('ArrowUp');
  check('↑: the starting position', (await at(0)) && (await shows(0)) && (await says(page, 'Posizione iniziale')));
  await page.keyboard.press('ArrowDown');
  check('↓: back to the game as it is', (await at('')) && (await shows(6)) && (await page.getByRole('button', { name: 'Torna alla partita' }).count()) === 0);
  await page.keyboard.press('Home');
  check('Inizio: the starting position', await at(0));
  await page.keyboard.press('End');
  check('Fine: the position of the game', (await at('')) && (await shows(6)));
  await page.locator('.moves .mv').nth(2).click();
  check('a move of the list can be clicked', (await at(3)) && (await shows(3)) && (await here()) === 'Cf3');
  await past.getByRole('button', { name: 'Mossa precedente' }).click();
  check('small buttons: back', (await at(2)) && (await shows(2)));
  await past.getByRole('button', { name: 'Mossa successiva' }).click();
  check('small buttons: forward', await at(3));
  await past.getByRole('button', { name: 'Posizione iniziale' }).click();
  check('small buttons: the start', await at(0));
  await past.getByRole('button', { name: 'Ultima posizione' }).click();
  check('small buttons: the game', (await at('')) && (await shows(6)));

  // Nothing is ever played from a position of the past.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await at(4);
  await clickMove(page, 'd2', 'd3');
  check('a touch on the board while looking back: the game comes back', (await at('')) && (await shows(6)));
  await sleep(400);
  check('…and nothing is played, nothing is sent', sent(g).length === sentBefore && g.moves.length === 6 && (await page.locator('.cb-sq.dot').count()) === 0, `${sent(g).length} ${g.moves.join(' ')}`);
  await page.keyboard.press('ArrowLeft');
  await at(5);
  await dragMove(page, 'd2', 'd4');
  await sleep(400);
  check('a drag from a position of the past plays nothing either', (await at('')) && sent(g).length === sentBefore && g.moves.length === 6 && (await shows(6)));
  await page.keyboard.press('ArrowLeft');
  await at(5);
  await page.keyboard.press('Escape');
  check('Esc: back to the game', await at(''));

  // The clocks, the light and the title go on while I look back.
  await page.keyboard.press('ArrowUp');
  await at(0);
  const clockThen = await digits(page, 'mine');
  check('looking back: the clock goes on', await settles(async () => (await digits(page, 'mine')) !== clockThen, 3000));
  check('looking back: the title still says it is my move', (await title(page)).includes('Tocca a te'), await title(page));
  await page.keyboard.press('End');
  await at('');

  // The opponent moves while I look back: the game comes back by itself, with the move.
  await mine(page, 'd2d3');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  check('looking back during their turn', (await at(4)) && (await shows(4)));
  await theirs(page, 'g8f6');
  check('their move while I look back: the game is back, with the move', (await at('')) && (await agrees(page, g)) && (await here()) === 'Cf6');

  // A move chosen in advance stays valid while I look back, and is played once.
  await mine(page, 'b1c3');
  await clickMove(page, 'c1', 'g5');
  check('premove: marked', await settles(async () => (await page.locator('.cb-sq.pre').count()) === 2));
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  check('premove while looking back: not drawn on a position of the past', (await at(7)) && (await settles(async () => (await page.locator('.cb-sq.pre').count()) === 0)));
  const before = sent(g).length;
  fake.move(g.id, 'd7d6');
  check('premove while looking back: it is played as soon as they move', await settles(() => g.moves.length === 11 && g.moves[10] === 'c1g5', 5000), g.moves.join(' '));
  check('premove while looking back: played once', sent(g).length === before + 1 && sent(g).at(-1) === 'c1g5');
  check('premove while looking back: the game is on the board again', (await at('')) && (await agrees(page, g)) && (await page.locator('.cb-sq.pre').count()) === 0);
  // Taken back from the past: Esc first returns, then cancels.
  await clickMove(page, 'h2', 'h3');
  await settles(async () => (await page.locator('.cb-sq.pre').count()) === 2);
  await page.keyboard.press('ArrowLeft');
  await at(10);
  await page.keyboard.press('Escape');
  check('Esc from the past returns and keeps the premove', (await at('')) && (await settles(async () => (await page.locator('.cb-sq.pre').count()) === 2)));
  await page.keyboard.press('Escape');
  check('Esc again takes the premove back', await settles(async () => (await page.locator('.cb-sq.pre').count()) === 0));
  await theirs(page, 'h7h6');

  // Keys while something is being typed are letters, not moves.
  await page.keyboard.press('Control+k');
  await page.locator('dialog[open] input').waitFor();
  await page.keyboard.type('ape');
  for (const key of ['ArrowLeft', 'ArrowLeft', 'Home', 'ArrowUp']) await page.keyboard.press(key);
  await sleep(300);
  check('keys while typing in the search: the game does not move', (await viewing()) === '' && (await shows(12)));
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await settles(async () => (await page.locator('dialog[open]').count()) === 0);
  await page.getByRole('button', { name: /Chat/ }).click();
  fake.opponent(g.id).chat('Ciao!');
  await says(page, 'Ciao!');
  // The same in the field of the chat: an arrow moves the cursor in the words, not the game.
  const writing = page.getByRole('textbox', { name: 'Messaggio per l’avversario' });
  await writing.fill('ciao a te');
  for (const key of ['ArrowLeft', 'ArrowLeft', 'Home', 'ArrowUp', ' ']) await writing.press(key);
  await sleep(300);
  check('keys while writing in the chat: the game does not move', (await viewing()) === '' && (await shows(12)) && (await writing.inputValue()) === ' ciao a te');
  await writing.fill('');
  // Out of the field the keys belong to the moves again.
  await writing.blur();

  // An arrow pressed twenty times in a hurry, and one held down.
  await page.evaluate(() => {
    for (let i = 0; i < 20; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
  });
  check('← twenty times at once: the starting position, no further', (await at(0)) && (await shows(0)));
  await page.keyboard.press('End');
  await at('');
  for (let i = 0; i < 20; i++) await page.keyboard.down('ArrowLeft');
  await page.keyboard.up('ArrowLeft');
  check('← held down: it runs to the start', (await at(0)) && (await shows(0)));
  const moving = await page.evaluate(() => document.querySelector('.stage .cb').getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition) && a.playState === 'running').length);
  check('← held down: no animations pile up', moving <= 2, String(moving));
  for (let i = 0; i < 20; i++) await page.keyboard.down('ArrowRight');
  await page.keyboard.up('ArrowRight');
  check('→ held down: it stops at the game', (await at('')) && (await shows(12)));

  // Fair play: looking back is looking at what was played, nothing more.
  check('looking back: no engine, no request for help', engines() === 0 && helpers().length === 0 && !app.hits.slice(hitsFrom).some((hit) => /engine\/|stockfish/.test(hit)), `${engines()} ${helpers().join(', ')}`);
  check('looking back: no judgement, no arrow, no evaluation on the screen', (await page.locator('.stage .cb [class*="k-"], .stage .cb .cb-badge, .eval, .cb-arrow').count()) === 0);

  // It works on a finished game too, before Rivedi.
  await page.getByRole('button', { name: 'Abbandona' }).click();
  await page.getByRole('button', { name: 'Confermi? Abbandona' }).click();
  await settles(async () => (await page.locator('.result').count()) === 1);
  await page.keyboard.press('ArrowLeft');
  check('after the end: the moves can still be looked at', (await at(11)) && (await shows(11)) && (await page.getByRole('button', { name: 'Torna alla fine' }).isVisible()));
  await page.getByRole('button', { name: 'Torna alla fine' }).click();
  check('after the end: back to the last position', (await at('')) && (await shows(12)));
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();

  // With the animations off the positions change at once, and the controls are there.
  const calm = await start({ reducedMotion: 'reduce' });
  const g2 = await paired(calm.page, { color: 'black' });
  await theirs(calm.page, 'e2e4', g2);
  await mine(calm.page, 'e7e5', { g: g2 });
  await calm.page.keyboard.press('ArrowLeft');
  check('reduced motion: looking back works', await settles(async () => (await calm.page.locator('.past').getAttribute('data-viewing')) === '1'));
  check('reduced motion: the controls are there', (await calm.page.locator('.past').getByRole('button', { name: 'Mossa precedente' }).isVisible()) && (await calm.page.getByRole('button', { name: 'Torna alla partita' }).isVisible()));
  await calm.context.close();
});

await group('Every clock: Blitz, a clock of my own, Bullet, favourites', async () => {
  const { context, page, seen } = await start({ init: spy });
  const random = page.getByRole('radio', { name: /Avversario casuale/ });
  const computer = page.getByRole('radio', { name: /Computer/ });
  const friend = page.getByRole('radio', { name: /Un amico/ });
  const checked = async (radio) => (await radio.getAttribute('aria-checked')) === 'true';
  const asked = () => fake.calls(/POST \/api\/(board\/seek|challenge\/)/).length;
  const favs = async () => (await page.locator('.favourites [role=radio] strong').evaluateAll((els) => els.map((el) => el.textContent))).join();
  const flat = async (selector) => (await page.locator(selector).innerText()).replace(/\s+/g, ' ').trim();
  /** The one star of the screen: it is of the clock chosen. */
  const star = () => page.locator('.clocks .chosen .star');
  const back = () => settles(() => mainButton(page).isVisible(), 6000);
  const me = { ...fake.account };

  check('a favourite says its mode, and the choice says my rating in it', (await flat('.favourites')).includes('10+0 Rapid') && (await chosenClock(page)) === '10+0' && (await flat('.mode[data-speed="Rapid"] h3')).endsWith('1512'), `${await flat('.favourites')} | ${await flat('.mode[data-speed="Rapid"] h3')}`);

  // Blitz: never a stranger, from an app that is not Lichess.
  await pickClock(page, '3+2');
  check('Blitz: a stranger cannot be met, and it is said why, with the nearest clock', await settles(async () => (await random.isDisabled()) && /^Lichess non lo permette dalle altre app\. Il più vicino è 5\+5$/.test(await flat('#no-stranger'))), await flat('#no-stranger').catch(() => ''));
  check('Blitz: the choice moves to the computer', (await checked(computer)) && (await mainButton(page).innerText()).trim() === 'Gioca contro il computer');
  await friend.click();
  check('Blitz: a friend can be chosen', await settles(() => checked(friend)));
  await pickClock(page, '10+5');
  check('a Rapid again: the stranger of before is back', await settles(async () => (await checked(random)) && (await random.isEnabled()) && (await seekButton(page).isVisible())));
  await pickClock(page, '5+0');
  check('Blitz again: the last one used, the friend', await settles(() => checked(friend)));
  await page.locator('#no-stranger .near').click();
  check('the nearest clock is one press away: 5+5, with a stranger', await settles(async () => (await chosenClock(page)) === '5+5' && (await checked(random)) && (await seekButton(page).isVisible())));
  check('choosing asked nothing of Lichess', asked() === 0);

  // The wait: said while looking, not before, and only for the clocks Lichess does not pair in seconds.
  check('nothing about a slower pairing before looking', (await page.locator('.slow').count()) === 0);
  await seekButton(page).click();
  await settles(() => fake.seeks.size === 1, 6000);
  check('5+5: asked in minutes and seconds', fake.lastSeek.time === 5 && fake.lastSeek.increment === 5);
  check('5+5: while looking, one line says the opponent can take longer', await settles(async () => (await flat('.slow')).startsWith('5+5 non è tra i tempi dell’accoppiamento rapido di Lichess')));
  await page.getByRole('button', { name: 'Annulla', exact: true }).click();
  await settles(() => seekButton(page).isVisible(), 6000);
  await pickClock(page, '10+0');
  await seekButton(page).click();
  await settles(() => fake.seeks.size === 1, 6000);
  check('10+0: Lichess pairs it in seconds, nothing more is said', (await says(page, 'Cerco un avversario per una 10+0')) && (await page.locator('.slow').count()) === 0);
  await page.getByRole('button', { name: 'Annulla', exact: true }).click();
  await settles(() => seekButton(page).isVisible(), 6000);

  // 3+0 against the computer: seconds, tenths, amber and the warning, with a tenth of three minutes.
  await pickClock(page, '3+0');
  await computer.click();
  fake.aiColor = 'white';
  fake.aiAuto = false;
  fake.aiTime = { white: 21_500, black: 180_000 };
  await mainButton(page).click();
  check('3+0 against the computer: asked in seconds', (await onTable(page)) && fake.lastAi.limit === 180 && fake.lastAi.increment === 0, JSON.stringify(fake.lastAi));
  let g = game();
  check('3+0: Lichess calls it a Blitz, and the game says its clock', g.speed === 'blitz' && (await says(page, '3+0 amichevole')));
  await mine(page, 'e2e4', { g });
  await theirs(page, 'e7e5', g);
  const mineLow = () => page.locator('.zone.mine .clock').evaluate((el) => el.classList.contains('low'));
  const columnLow = () => page.evaluate(() => [...document.querySelectorAll('.light .column')].some((el) => el.classList.contains('low')));
  const seconds = async () => Number((await digits(page, 'mine')).slice(2));
  const early = { low: await mineLow(), column: await columnLow(), left: await seconds() };
  check('3+0: above 18 seconds nothing is amber', !early.low && !early.column && early.left > 18.5, JSON.stringify(early));
  await sleep(300);
  const sounds = await page.evaluate(() => window.__sounds);
  check('3+0: tenths under twenty seconds', await settles(async () => /^0:1\d\.\d$/.test(await digits(page, 'mine')), 5000), await digits(page, 'mine'));
  check('3+0: under 18 seconds, a tenth of three minutes, digits and column turn amber', await settles(async () => (await mineLow()) && (await columnLow()) && (await seconds()) < 18, 6000), `${await digits(page, 'mine')}`);
  check('3+0: one warning of low time', await settles(async () => (await page.evaluate(() => window.__sounds)) === sounds + 2, 3000), `${sounds} -> ${await page.evaluate(() => window.__sounds)}`);
  fake.aiTime = undefined;
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await page.getByRole('button', { name: 'Un’altra 3+0' }).click();
  check('another 3+0: the same clock, against the computer again', await settles(() => fake.games.size === 2 && fake.lastAi.limit === 180, 6000) && (await onTable(page)));
  g = game();
  fake.finish(g.id, 'aborted');
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await page.getByRole('button', { name: 'Cambia tempo' }).click();
  await back();

  // A clock of my own: any minutes and seconds Lichess takes.
  await pickClock(page, '20+10');
  check('my own clock: while I write it says the mode, with my rating, and what it means', await settles(async () => /^Classical\s*,\s*il tuo punteggio\s*1480\?$/.test(await flat('.mode.here[data-speed] h3')) && (await flat('.chosen .words')) === '20 minuti a testa, più 10 secondi a ogni mossa.'), `${await flat('.mode.here[data-speed] h3').catch(() => '')} | ${await flat('.chosen').catch(() => '')}`);
  check('my own clock: its mode is the one lit', (await page.locator('.clocks .mode.here[data-speed]').getAttribute('data-speed')) === 'Classical');
  check('20+10 is slow enough for a stranger', await settles(async () => (await checked(random)) && (await seekButton(page).isEnabled())));
  await seekButton(page).click();
  await settles(() => fake.seeks.size === 1, 6000);
  check('20+10: asked in minutes and seconds', fake.lastSeek.time === 20 && fake.lastSeek.increment === 10);
  g = fake.pair({ color: 'white' });
  check('20+10: the game opens and is named so', (await onTable(page, g)) && (await says(page, '20+10')));
  await mine(page, 'e2e4', { g });
  await theirs(page, 'e7e5', g);
  await page.reload();
  check('20+10: after a reload the game is back, with its clock', (await onTable(page, g)) && (await says(page, '20+10')) && (await agrees(page, g)) && /^(20:[01]|19:5)/.test(await digits(page, 'mine')), await digits(page, 'mine').catch(() => ''));
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await page.getByRole('button', { name: 'Un’altra 20+10' }).click();
  check('another 20+10: the same clock is asked again', await settles(() => fake.seeks.size === 1 && fake.lastSeek.time === 20 && fake.lastSeek.increment === 10, 6000));
  await page.getByRole('button', { name: 'Annulla', exact: true }).click();
  await settles(() => seekButton(page).isVisible(), 6000);
  check('back at the choice: my clock is the chosen one, on the row of «Scegli tu»', (await flat('.clocks .more')).includes('20+10 Classical') && (await chosenClock(page)) === '20+10', await flat('.clocks .more'));

  // The same clock to a friend, and the rematch.
  await friend.click();
  await page.getByLabel('Nome utente del tuo amico su Lichess').fill('amica');
  await mainButton(page).click();
  check('20+10 to a friend: asked in seconds', await settles(() => fake.open('challenge').length === 1 && fake.lastChallenge.limit === 1200 && fake.lastChallenge.increment === 10, 5000));
  fake.answerChallenge(fake.lastChallenge.id, true);
  await onTable(page);
  g = game();
  fake.finish(g.id, 'resign', (await page.locator('.stage .cb').getAttribute('data-side')) ?? 'white');
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  await page.getByRole('button', { name: 'Rivincita' }).click();
  check('rematch: the same 20+10, to the same person', await settles(() => fake.open('challenge').length === 1 && fake.lastChallenge.dest.id === 'amica' && fake.lastChallenge.limit === 1200 && fake.lastChallenge.increment === 10 && fake.lastChallenge.id !== g.id, 5000));
  const cancelled = () => fake.calls(/POST \/api\/challenge\/[^/]+\/cancel/).length;
  const cancels = cancelled();
  await page.getByRole('button', { name: 'Annulla', exact: true }).click();
  await back();
  // Cancelling is a request too, sent after the screen has changed: it is counted before what follows, not during.
  await settles(() => cancelled() > cancels, 5000);

  // Bullet: never. Reached through «Scegli tu», the action is off and says why.
  const before = asked();
  await pickClock(page, '2+1');
  check('a Bullet: said in words as I write it, and no mode is lit for it', await settles(async () => (await flat('.chosen .words')) === '2 minuti a testa, più 1 secondo a ogni mossa.' && (await page.locator('.clocks .mode.here[data-speed]').count()) === 0), await flat('.chosen .words').catch(() => ''));
  check('a Bullet: the action is off and says why', (await mainButton(page).isDisabled()) && (await says(page, 'Lichess non permette il Bullet dalle altre app: scegli un tempo da 3+0 in su.')));
  await computer.click();
  check('a Bullet: off against the computer too', await mainButton(page).isDisabled());
  check('Bullet is not among the modes', !(await flat('.clocks .list')).includes('Bullet') && (await page.locator('.clocks .mode.here[data-speed]').count()) === 0);
  await pickClock(page, '0+0');
  check('0+0 is not a clock, and it is said', await settles(async () => (await flat('.says')) === 'Serve almeno un minuto, o qualche secondo per mossa.'));
  await pickClock(page, '10+90');
  check('more than 60 seconds a move against the computer: off, with the reason', await settles(async () => (await mainButton(page).isDisabled()) && (await says(page, 'Lichess accetta al massimo 60 secondi per mossa'))));
  await random.click();
  check('the same clock with a stranger is allowed', await settles(() => seekButton(page).isEnabled()));
  check('nothing of all this was asked of Lichess', asked() === before, `${asked()} ${before}`);

  // Favourites: a star adds and takes away, four at most, kept for each account.
  await pickClock(page, '20+10');
  await star().click();
  check('my own clock becomes a favourite', await settles(async () => (await favs()) === '10+0,20+10'), await favs());
  for (const id of ['15+10', '3+2']) {
    await pickClock(page, id);
    await star().click();
  }
  check('four favourites, in the order I added them', await settles(async () => (await favs()) === '10+0,20+10,15+10,3+2'), await favs());
  await pickClock(page, '30+0');
  await star().click();
  check('a fifth does not fit, and it is said', (await says(page, 'Al massimo 4 preferiti')) && (await favs()) === '10+0,20+10,15+10,3+2');
  check('the star of the fifth says why', (await star().getAttribute('aria-label')) === 'Aggiungi 30+0 ai preferiti: ne hai già 4, togline uno prima');
  await pickClock(page, '15+10');
  await star().click();
  check('the star takes a favourite away', await settles(async () => (await favs()) === '10+0,20+10,3+2'), await favs());
  await page.locator('.favourites').getByRole('radio', { name: /^20\+10/ }).click();
  await page.reload();
  await back();
  check('favourites and the last clock chosen survive a reload', (await favs()) === '10+0,20+10,3+2' && (await chosenClock(page)) === '20+10', `${await favs()} ${await chosenClock(page)}`);

  // They travel in the file of «I miei dati».
  await page.locator('nav a', { hasText: 'Aspetto' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.row.data').getByRole('button', { name: 'Esporta' }).click()]);
  const file = join(tmpdir(), `preferiti-${Date.now()}.json`);
  await download.saveAs(file);
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  check('«I miei dati»: the favourites are in the file', JSON.stringify(backup.favourites) === JSON.stringify(['10+0', '20+10', '3+2']), JSON.stringify(backup.favourites));
  await page.locator('nav a', { hasText: 'Gioca' }).click();
  await back();

  // Another account in the same browser has its own.
  try {
    await leaveLichess(page);
    await settles(async () => (await mainButton(page).innerText()) === 'Accedi con Lichess', 6000);
    fake.account.id = 'altra';
    fake.account.username = 'Altra';
    await mainButton(page).click();
    await settles(async () => (await page.locator('nav .account').innerText()).includes('Altra'), 8000);
    check('another account: its own favourites, 10+0 at the first visit', await settles(async () => (await favs()) === '10+0'), await favs());
    await pickClock(page, '10+5');
    await star('10+5').click();
    await settles(async () => (await favs()) === '10+0,10+5');
    await leaveLichess(page);
    await settles(async () => (await mainButton(page).innerText()) === 'Accedi con Lichess', 6000);
    Object.assign(fake.account, me);
    await mainButton(page).click();
    await settles(async () => (await page.locator('nav .account').innerText()).includes(me.username), 8000);
    check('the first account finds its own again', await settles(async () => (await favs()) === '10+0,20+10,3+2'), await favs());
  } finally {
    Object.assign(fake.account, me);
  }
  check('one request at a time', fake.overlaps === 0);
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Material: who is ahead, counted on the pieces that stand on the board', async () => {
  const { context, page, seen } = await start();
  const g = await paired(page, { color: 'white' });
  const from = fake.log.length;
  const hitsFrom = app.hits.length;
  const helpers = () => fake.log.slice(from).filter((e) => !/^\/api\/(board\/game\/|stream\/event)/.test(e.path)).map((e) => `${e.method} ${e.path}`);
  const engines = () => page.workers().filter((w) => /stockfish/.test(w.url())).length;
  /** What each side of the screen shows: the pieces taken, the lead and what a screen reader hears. */
  const shown = () =>
    page.evaluate(() => {
      const of = (zone) => {
        const row = document.querySelector(`.zone.${zone} .taken`);
        return { pieces: row.querySelectorAll('i').length, lead: row.querySelector('.lead')?.textContent ?? '', said: row.getAttribute('aria-label') };
      };
      return { mine: of('mine'), them: of('them') };
    });
  const leads = async (mine, them) => settles(async () => {
    const now = await shown();
    return now.mine.lead === mine && now.them.lead === them;
  }, 4000);
  const viewing = () => page.locator('.past').getAttribute('data-viewing');

  check('level material: no number on either side', await leads('', ''), JSON.stringify(await shown()));
  // 1. e4 d5 2. e5 f5 3. exf6 (en passant): a pawn up.
  await playLine(page, GAME_WHITE.slice(0, 5), 'white', g);
  check('a pawn up: +1 beside the pieces I took, nothing on the other side', await leads('+1', ''), JSON.stringify(await shown()));
  check('who does not see it hears it, once', (await shown()).mine.said === 'Pezzi presi: pedone. Sei avanti di 1 punto di materiale' && (await shown()).them.said === 'Nessun pezzo preso', JSON.stringify(await shown()));
  // 3… Nc6 4. fxg7 Bf5 5. gxh8=Q: two pawns and a rook taken, and a pawn that is a queen now.
  await playLine(page, GAME_WHITE.slice(0, 7), 'white', g);
  check('two pawns up: +2', await leads('+2', ''));
  await playLine(page, GAME_WHITE.slice(0, 9), 'white', g);
  check('a promotion comes back into the count: +15, not the +7 of the pieces taken', await leads('+15', ''), JSON.stringify(await shown()));
  check('said in points', (await shown()).mine.said.endsWith('Sei avanti di 15 punti di materiale'), (await shown()).mine.said);

  // Looking back: pieces taken and number are those of the position I look at.
  await page.keyboard.press('ArrowLeft');
  await settles(async () => (await viewing()) === '8');
  check('one move back: +2 again, with the two pawns taken then', (await leads('+2', '')) && (await shown()).mine.pieces === 2, JSON.stringify(await shown()));
  await page.keyboard.press('ArrowUp');
  await settles(async () => (await viewing()) === '0');
  check('the first position: nothing taken, no number', (await leads('', '')) && (await shown()).mine.pieces === 0 && (await shown()).them.pieces === 0, JSON.stringify(await shown()));
  await page.keyboard.press('ArrowDown');
  await settles(async () => (await viewing()) === '');
  check('back to the game: +15', await leads('+15', ''));

  // 5… Qd7 6. Qxg8 O-O-O 7. Qxf8 Rxf8: the queen that was a pawn is given back.
  await theirs(page, 'd8d7', g);
  await mine(page, 'h8g8', { g });
  check('a knight more: +18', await leads('+18', ''));
  await theirs(page, 'e8c8', g);
  await mine(page, 'g8f8', { g });
  await theirs(page, 'd8f8', g);
  check('the queen given back: +12, by what stands on the board', await leads('+12', ''), JSON.stringify(await shown()));

  // Fair play: it is counting pieces. Nothing was asked of anybody, and no engine exists.
  check('nothing asked of Lichess but the game itself', helpers().length === 0, helpers().join(', '));
  check('no engine: no worker, none of its files', engines() === 0 && !app.hits.slice(hitsFrom).some((hit) => /engine\/|stockfish/.test(hit)), app.hits.slice(hitsFrom).join(' '));
  check('no explorer, no tablebase', !seen.requests.some((u) => /explorer\.lichess|tablebase\.lichess/.test(u)));

  // After the game the number is still there.
  fake.opponent(g.id).resign();
  await settles(async () => (await page.locator('.result').count()) === 1, 6000);
  check('after the game: the number stays', await leads('+12', ''));
  check('no errors of the app in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Checkmate in a game: the piece flies, and nothing waits for it', async () => {
  // When the hand lets go, when the move leaves for Lichess, when the first animation of the board begins: in the page's own time.
  const { context, page, seen } = await start({
    init: () => {
      window.__when = { hand: 0, sent: [], moved: [] };
      for (const type of ['pointerdown', 'pointerup']) addEventListener(type, () => (window.__when.hand = performance.now()), true);
      const send = window.fetch;
      window.fetch = function (...args) {
        if (/\/move\//.test(String(args[0]?.url ?? args[0]))) window.__when.sent.push([window.__when.hand, performance.now()]);
        return send.apply(this, args);
      };
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        if (this.closest?.('.stage .cb')) window.__when.moved.push([window.__when.hand, performance.now()]);
        return animate.apply(this, args);
      };
    },
  });
  /** For the last move of mine: how long after the hand it left for Lichess, and how long after the hand the board first moved. */
  const timing = () =>
    page.evaluate(() => {
      const { sent, moved } = window.__when;
      const [hand, left] = sent.at(-1) ?? [0, Infinity];
      const first = moved.find(([at]) => at === hand)?.[1] ?? Infinity;
      return { sent: left - hand, moved: first - hand };
    });
  const engines = () => page.workers().filter((w) => /stockfish/.test(w.url())).length;
  const inAir = () => page.locator('.stage .cb-air').count();
  /** How many times a piece has left the board since the page was opened. */
  const flights = () => page.evaluate(() => window.__flights);
  const lying = (code) =>
    page.evaluate((code) => {
      const king = document.querySelector(`.stage .cb-pieces .cb-pc.${code}`);
      return Boolean(king) && getComputedStyle(king).transform !== 'none';
    }, code);
  const another = async (options) => {
    const seeks = fake.lastSeek;
    await page.getByRole('button', { name: 'Un’altra 10+0' }).click();
    if (!(await settles(() => fake.seeks.size === 1 && fake.lastSeek !== seeks, 6000))) throw new Error('the seek did not reach Lichess');
    const g = fake.pair(options);
    if (!(await onTable(page, g))) throw new Error('the game did not open');
    return g;
  };

  // I give mate, with White: 1. e4 e5 2. Dh5 Cc6 3. Ac4 Cf6 4. Dxf7#.
  let g = await paired(page, { color: 'white' });
  await page.evaluate(() => {
    window.__flights = 0;
    new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) if (node.classList?.contains('cb-air')) window.__flights += 1;
    }).observe(document.querySelector('.stage .cb'), { childList: true });
  });
  await playLine(page, ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'], 'white', g);
  await sleep(500);
  check('a game: no move of it takes a piece off the board, and no engine exists', (await flights()) === 0 && (await inAir()) === 0 && engines() === 0, `${await flights()} ${engines()}`);
  const plain = await timing();
  check('a move leaves for Lichess in the same instant as the hand, before the board begins to move', plain.sent < 20 && plain.sent <= plain.moved, `sent after ${plain.sent.toFixed(1)} ms, the board moves after ${plain.moved.toFixed(1)} ms`);
  const pressed = Date.now();
  await mine(page, 'h5f7', { g });
  const took = Date.now() - pressed;
  const still = await inAir();
  const flown = await timing();
  check('the move that mates too: it has left before the piece leaves the board', flown.sent < 20 && flown.sent <= flown.moved, `sent after ${flown.sent.toFixed(1)} ms, the flight begins after ${flown.moved.toFixed(1)} ms`);
  console.log(`#    measured: a plain move leaves ${plain.sent.toFixed(1)} ms after the hand and the board moves after ${plain.moved.toFixed(1)} ms; the mate leaves after ${flown.sent.toFixed(1)} ms and its flight begins after ${flown.moved.toFixed(1)} ms`);
  // The queen lands 1.6 seconds after she leaves: Lichess had the move long before.
  check('mate: the move is on Lichess while the piece is still in the air', g.moves.at(-1) === 'h5f7' && g.status === 'mate' && still === 1 && took < 1400, `${took} ms, in the air: ${still}`);
  const told = await settles(async () => /Hai vinto[\s\S]*Scacco matto/.test(await result(page).catch(() => '')), 1500);
  const review = page.locator('.zone.mine .next a.b.main');
  check('mate: the result and "Rivedi" are there while the pieces still move', told && (await review.isVisible()) && (await inAir()) === 1, `${told} ${await inAir()}`);
  // A key takes the effect to its end: the king lies, and nothing of the flight is left.
  await page.keyboard.press('F9');
  check('mate: a key ends the effect at once, with the king down', (await settles(async () => (await inAir()) === 0, 400)) && (await lying('bk')) && (await agrees(page, g)), `${await inAir()} ${await lying('bk')}`);
  check('mate: the position is the one Lichess has', await agrees(page, g));

  // I am mated, with White: 1. f3 e5 2. g4 Dh4#. The same effect, and it ends by itself.
  g = await another({ color: 'white' });
  const before = await flights();
  await playLine(page, ['f2f3', 'e7e5', 'g2g4'], 'white', g);
  check('the next game: still no piece off the board', (await flights()) === before);
  await theirs(page, 'd8h4', g);
  check('mated: the piece that mates flies here too', await settles(async () => (await flights()) === before + 1, 1500), String(await flights()));
  check('mated: "Hai perso", by checkmate, at once', await settles(async () => /Hai perso[\s\S]*Scacco matto/.test(await result(page).catch(() => '')), 1500), await result(page).catch(() => ''));
  check('mated: it ends by itself, with my king down and nothing left of the flight', (await settles(async () => (await inAir()) === 0, 6000)) && (await lying('wk')) && (await page.locator('.stage .cb.cb-aloft, .stage .cb-lift, .stage .cb-haze').count()) === 0);

  // With Black, and with a new game begun while the pieces are still in the air.
  g = await another({ color: 'black' });
  await playLine(page, ['f2f3', 'e7e5', 'g2g4'], 'black', g);
  await mine(page, 'd8h4', { g });
  check('mate with Black: in the air', (await inAir()) === 1 && g.status === 'mate' && g.winner === 'black');
  g = await another({ color: 'black' });
  check('a new game during the effect: the board is the starting position, and nothing of the flight is left', (await agrees(page, g)) && (await inAir()) === 0 && (await page.locator('.stage .cb.cb-aloft, .stage .cb-lift, .stage .cb-haze').count()) === 0);

  // The other endings have no effect of their own: resignation and time, won and lost.
  const aloft = await flights();
  await playLine(page, ['e2e4', 'e7e5'], 'black', g);
  fake.finish(g.id, 'resign', 'black');
  check('the opponent resigns: "Hai vinto", and no piece leaves the board', (await settles(async () => /Hai vinto/.test(await result(page).catch(() => '')))) && (await flights()) === aloft, await result(page).catch(() => ''));
  g = await another({ color: 'white' });
  await playLine(page, ['e2e4', 'e7e5'], 'white', g);
  fake.finish(g.id, 'outoftime', 'black');
  check('out of time: "Hai perso", and no piece leaves the board', (await settles(async () => /Hai perso/.test(await result(page).catch(() => '')))) && (await flights()) === aloft, await result(page).catch(() => ''));

  // Every ending with both colours: the result is said at once, the board is Lichess's, and only a mate takes a piece off it.
  for (const color of ['white', 'black']) {
    const other = color === 'white' ? 'black' : 'white';
    for (const [name, status, winner, said] of [
      ['I resign', 'mine', other, /Hai perso/],
      ['the opponent resigns', 'resign', color, /Hai vinto/],
      ['my time runs out', 'outoftime', other, /Hai perso/],
      ['the opponent runs out of time', 'outoftime', color, /Hai vinto/],
    ]) {
      g = await another({ color });
      await playLine(page, ['e2e4', 'e7e5'], color, g);
      const before = await flights();
      if (status === 'mine') {
        await page.getByRole('button', { name: 'Abbandona' }).click();
        await page.getByRole('button', { name: 'Confermi? Abbandona' }).click();
      } else fake.finish(g.id, status, winner);
      const told = await settles(async () => said.test(await result(page).catch(() => '')), 4000);
      check(`${name}, with ${color}: the result, the board of Lichess, no piece in the air`, told && g.winner === winner && (await agrees(page, g)) && (await flights()) === before && (await inAir()) === 0, `${await result(page).catch(() => '')} · ${g.status} ${g.winner}`);
    }
  }
  // Mated with Black: 1. e4 e5 2. Dh5 Cc6 3. Ac4 Cf6 4. Dxf7#.
  g = await another({ color: 'black' });
  await playLine(page, ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'], 'black', g);
  const untilNow = await flights();
  await theirs(page, 'h5f7', g);
  check('mated with Black: the piece flies, "Hai perso" at once', (await settles(async () => (await flights()) === untilNow + 1, 1500)) && (await settles(async () => /Hai perso[\s\S]*Scacco matto/.test(await result(page).catch(() => '')), 1500)), await result(page).catch(() => ''));
  check('mated with Black: it ends by itself, my king down, the position of Lichess', (await settles(async () => (await inAir()) === 0, 6000)) && (await lying('bk')) && (await agrees(page, g)) && (await page.locator('.stage .cb.cb-aloft, .stage .cb-lift, .stage .cb-haze').count()) === 0);
  check('no errors in the console', problems(seen).length === 0, problems(seen).join(' | '));
  await context.close();
});

await group('Every new screen at every size', async () => {
  const names = { '2560x1080': true, '3440x1440': true, '1720x1080': true, '1920x1080': true, '1366x768': true, '390x844': true };
  for (const [w, h] of SIZES) {
    fake.reset();
    const { context, page, seen } = await start({ viewport: { width: w, height: h } });
    const shot = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      await sleep(650);
      reportLayout(name, w, h, await measureLayout(page));
      if (names[`${w}x${h}`]) await page.screenshot({ path: `${SHOTS}/lichess-${name}-${w}x${h}.png` });
    };
    const narrow = await page.evaluate(() => document.documentElement.classList.contains('narrow-layout'));
    // The choice, with a friend's name, the kind of game and a challenge received.
    await page.getByRole('radio', { name: /Un amico/ }).click();
    await page.getByLabel('Nome utente del tuo amico su Lichess').fill('Amica');
    fake.challengeMe({ from: { id: 'nome_lungo_di_venti0', name: 'Nome_Lungo_Di_Venti0', rating: 2210 }, rated: true, limit: 900, increment: 10 });
    await settles(async () => (await page.getByRole('group', { name: /Sfida di/ }).count()) === 1);
    await shot('scelta');
    await page.getByRole('group', { name: /Sfida di/ }).getByRole('button', { name: 'Rifiuta' }).click();
    await page.getByRole('radio', { name: /Avversario casuale/ }).click();
    await page.getByRole('radio', { name: 'Amichevole' }).click();
    await shot('scelta-amichevole');
    await page.getByRole('radio', { name: 'Classificata' }).click();
    // The wait.
    await seekButton(page).click();
    await settles(() => fake.seeks.size === 1, 6000);
    await shot('ricerca');
    // The game: before the first moves, then with everything that can be asked at once.
    const g = fake.pair({ color: 'white', opponent: { id: 'nome_lungo_di_venti0', name: 'Nome_Lungo_Di_Venti0', rating: 2210 } });
    await onTable(page);
    await shot('inizio');
    await playLine(page, GAME_WHITE.slice(0, 12), 'white', g);
    fake.opponent(g.id).offerDraw();
    fake.opponent(g.id).chat('Bella partita!');
    await settles(async () => (await page.getByRole('group', { name: 'Proposta di patta' }).count()) === 1);
    await shot('partita-patta');
    await page.getByRole('group', { name: 'Proposta di patta' }).getByRole('button', { name: 'Rifiuta' }).click();
    fake.opponent(g.id).proposeTakeback();
    fake.opponent(g.id).gone(1);
    await settles(async () => (await page.getByRole('button', { name: 'Reclama la vittoria' }).count()) === 1, 5000);
    await page.getByRole('button', { name: /Chat/ }).click();
    await shot('partita-piena');
    await page.keyboard.press('ArrowLeft');
    await settles(async () => (await page.locator('.past').getAttribute('data-viewing')) === '11');
    await shot('partita-indietro');
    await page.getByRole('button', { name: 'Torna alla partita' }).click();
    fake.opponent(g.id).resign();
    await settles(async () => (await page.locator('.result').count()) === 1);
    await settles(async () => (await result(page)).includes('punti'));
    await shot('fine');
    check(`${w}×${h}: no errors in the console`, problems(seen).length === 0, problems(seen).join(' | '));
    void narrow;
    await context.close();
  }
});

await browser.close();
await app.close();
await fake.close();

console.log(failed() ? `\n${failed()} check(s) failed` : '\nAll checks passed');
process.exit(failed() ? 1 : 0);
