/**
 * End-to-end check of the built app, in a real browser at 2560×1080:
 * the shell, a demo game in Gioca, the travelling board, Aspetto and its
 * light, every effect of the board, moves, keyboard, preferences, search,
 * shortcuts, credits, the clock short of time and the sizes of the layout skill.
 *
 *   npm run build && npm run e2e
 *
 * It serves `dist/` itself under /scacchi/, the path GitHub Pages uses.
 * Screenshots go to e2e/shots (not committed).
 * Exits with a non-zero code when a check fails.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

import { animatedProps, chosenClock, CLOCKS, measureCoords, measureLayout, pickClock, quietly, SIZES } from './harness.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(ROOT, 'e2e', 'shots');
const PORT = 4174;
const BASE = `http://localhost:${PORT}/scacchi/`;
// Everything here runs the demo: no account, and nothing asked to Lichess.
const HOME = `${BASE}?demo`;
const DIST = join(ROOT, 'dist');
const ALLOWED_PROPS = new Set(['transform', 'opacity']);
const KINDS = ['Geniale', 'Grande mossa', 'La migliore', 'Imprecisione', 'Errore', 'Errore grave', 'Scacco matto'];

mkdirSync(SHOTS, { recursive: true });

let failures = 0;
function check(name, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `: ${detail}`}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Waits until the probe holds, for at most `ms`, and says whether it did.
 * Every check that follows a key or a click goes through here: the app
 * answers in its next frame, and reading at once would test the timing of
 * this script, not the app.
 */
async function settles(probe, ms = 3000) {
  const deadline = Date.now() + ms;
  for (;;) {
    let held = false;
    try {
      held = Boolean(await probe());
    } catch {
      // The page was between two states (a navigation, a node just replaced).
    }
    if (held || Date.now() > deadline) return held;
    await sleep(25);
  }
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

/** Serves dist/ under /scacchi/ and nothing else, like GitHub Pages does. */
function startServer() {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, BASE).pathname);
    const inside = path.startsWith('/scacchi/') ? path.slice('/scacchi/'.length) || 'index.html' : null;
    const file = inside === null ? null : normalize(join(DIST, inside));
    try {
      if (!file || !file.startsWith(DIST + sep)) throw new Error('outside');
      const body = readFileSync(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, () => resolve(server));
  });
}

/** Pieces on the board as "wk@4,7" (class @ column,row in screen space). */
const readPieces = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.stage .cb-pieces .cb-pc, .stage .cb-top .cb-pc')]
      .filter((el) => !el.classList.contains('cb-ghost'))
      .map((el) => `${el.classList[1]}@${Math.round(parseFloat(el.style.left) / 12.5)},${Math.round(parseFloat(el.style.top) / 12.5)}`)
      .sort(),
  );

/** Every CSS property that a running animation touches right now. */

async function boardBox(page) {
  const box = await page.locator('.stage .cb').boundingBox();
  if (!box) throw new Error('board not found');
  return box;
}

/** Centre of a square such as "e4", for the given orientation. */
async function point(page, square, flipped = false) {
  const box = await boardBox(page);
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;
  return { x: box.x + ((col + 0.5) * box.width) / 8, y: box.y + ((row + 0.5) * box.height) / 8 };
}

async function clickMove(page, from, to, flipped = false) {
  const a = await point(page, from, flipped);
  const b = await point(page, to, flipped);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
}

async function drag(page, from, to, { hold = false } = {}) {
  const a = await point(page, from);
  const b = await point(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 6 });
  await page.mouse.move(b.x, b.y, { steps: 6 });
  if (!hold) await page.mouse.up();
}

const live = (page) => page.locator('.stage .cb-live').textContent();
/** Waits for the board to announce exactly this. */
const says = (page, text) => settles(async () => (await live(page)) === text);
/** Opens the search and waits until its field can be typed in. */
async function openSearch(page) {
  await page.keyboard.press('Control+k');
  await page.locator('dialog[open] input:focus').waitFor();
}
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('scacchi:aspetto') ?? '{}'));
const boardDark = (page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--board-dark').trim());
/**
 * A flight seen frame by frame, on the document itself: how far out of the window the piece in the air
 * ever was (its picture has a transparent border, so a few pixels are nothing), how large it got, and
 * what is left of the flight at the end. The piece that was hit may leave the window: it is fading.
 */
const watchFlight = (page, ms) =>
  page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const seen = { worst: -9999, big: 0, frames: 0, square: document.querySelector('.stage .cb').getBoundingClientRect().width / 8, left: 0 };
        const began = performance.now();
        const tick = () => {
          for (const face of document.querySelectorAll('.stage .cb-air .cb-lift:not(.cb-hit) .cb-pc')) {
            // A piece that waits its turn (the king, before it rises) is there and is not shown.
            if (Number(getComputedStyle(face.closest('.cb-lift')).opacity) < 0.05) continue;
            const r = face.getBoundingClientRect();
            seen.worst = Math.round(Math.max(seen.worst, -r.left, -r.top, r.right - innerWidth, r.bottom - innerHeight));
            seen.big = Math.round(Math.max(seen.big, r.height));
          }
          seen.frames += 1;
          if (performance.now() - began < ms) return requestAnimationFrame(tick);
          seen.left = document.querySelectorAll('.stage .cb-air, .stage .cb-aloft').length;
          resolve(seen);
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );

const has = (pieces, code, square) => {
  const col = square.charCodeAt(0) - 97;
  const row = 8 - Number(square[1]);
  return pieces.includes(`${code}@${col},${row}`);
};

try {
  readFileSync(join(DIST, 'index.html'));
} catch {
  console.error('dist/ is missing: run `npm run build` first.');
  process.exit(1);
}
const server = await startServer();
// No proxy and no way out: these checks never leave this machine.
const browser = quietly(await chromium.launch({
  env: Object.fromEntries(Object.entries(process.env).filter(([name]) => !/proxy/i.test(name))),
  args: ['--no-proxy-server'],
}));

try {
  const context = await browser.newContext({ viewport: { width: 2560, height: 1080 } });
  const page = await context.newPage();
  const problems = [];
  const foreign = new Set();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`pageerror at ${page.url()} ${page.viewportSize()?.width}: ${e.message}`));
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (!['data:', 'blob:'].includes(url.protocol) && url.origin !== new URL(BASE).origin) foreign.add(url.origin);
  });

  /* ---------- shell ---------- */
  await page.goto(HOME);
  await page.waitForSelector('nav a');
  await page.waitForSelector('.stage .cb-pc');
  await page.evaluate(() => document.fonts.ready);
  const links = page.locator('nav').getByRole('link');
  check('opens on Gioca', (await page.locator('nav a[aria-current=page]').textContent())?.trim() === 'Gioca');
  check('the bar lists the seven sections', (await links.allTextContents()).map((t) => t.trim()).join() === 'Gioca,Rivedi,Allenati,Aperture,Osserva,Analisi,Aspetto');
  check('every section is switched on', (await page.locator('nav [aria-disabled=true]').count()) === 0);
  check('the whole app uses Mona Sans', await page.evaluate(() => document.fonts.check('16px "Mona Sans"') && getComputedStyle(document.body).fontFamily.includes('Mona Sans')));
  await page.screenshot({ path: join(SHOTS, 'gioca.png') });

  await page.keyboard.press('5');
  check('key 5 leads to Osserva, the last section to be built', await settles(async () => (await page.locator('nav a[aria-current=page]').textContent())?.trim() === 'Osserva' && page.url().endsWith('#/osserva')), page.url());
  check('no page of things to come', (await page.getByText(/Arriva con la fase/).count()) === 0);
  await page.keyboard.press('1');
  check('key 1 leads back to Gioca', await settles(async () => (await page.locator('nav a[aria-current=page]').textContent())?.trim() === 'Gioca' && (await page.locator('main h2').count()) === 2));

  await page.keyboard.press('?');
  const closed = () => settles(async () => (await page.locator('dialog[open]').count()) === 0);
  check('? opens the shortcut list', await settles(() => page.locator('dialog[open] h2').filter({ hasText: 'Scorciatoie' }).isVisible()));
  await sleep(400);
  const sheet = await page.evaluate(() => {
    const el = document.querySelector('dialog[open]');
    const style = getComputedStyle(el);
    const probe = document.createElement('i');
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--sheet');
    document.body.append(probe);
    const wanted = getComputedStyle(probe).color;
    probe.remove();
    const key = getComputedStyle(el.querySelector('kbd'));
    return { sheet: style.backgroundColor === wanted, radius: parseFloat(style.borderRadius), border: style.borderTopWidth, key: parseFloat(key.fontSize), scroll: el.scrollHeight > el.clientHeight + 1 };
  });
  check('shortcuts: a sheet in the new language, whole', sheet.sheet && sheet.radius >= 18 && sheet.border === '0px' && sheet.key >= 13 && !sheet.scroll, JSON.stringify(sheet));
  await page.screenshot({ path: join(SHOTS, 'scorciatoie.png') });
  await page.keyboard.press('Escape');
  check('Esc closes it', await closed());
  await page.keyboard.press('?');
  await page.getByRole('button', { name: 'Chiudi' }).click();
  check('the Chiudi button closes it too', await closed());

  /* ---------- Gioca: the choice ---------- */
  const boardNode = await page.evaluateHandle(() => document.querySelector('.stage .cb'));
  const lampsLit = () => page.evaluate(() => [...document.querySelectorAll('.light .lamp')].filter((el) => Number(getComputedStyle(el).opacity) > 0.01).length);
  check('the board lights the room', (await lampsLit()) === 1);
  check('two questions, no title repeating the section', (await page.locator('main h2').allTextContents()).join('|') === 'In che modalità?|Contro chi?');
  const labels = (locator) => locator.evaluateAll((els) => els.map((el) => el.textContent.trim()));
  const modes = page.locator('.clocks .mode[data-speed]');
  check('three modes, each said in a line, and never Bullet', (await labels(modes.locator('h3'))).join() === 'Blitz,Rapid,Classical' && (await modes.locator('.about').count()) === 3 && !(await page.locator('.clocks').innerText()).includes('Bullet'));
  check('the first visit: 10+0 is the favourite and the chosen one', (await labels(page.locator('.favourites [role=radio] strong'))).join() === '10+0' && (await chosenClock(page)) === '10+0');
  const listed = async (speed) => (await labels(page.locator(`.clocks .mode[data-speed="${speed}"] [role=radio]`))).join();
  check('Rapid: 10+0, 10+5, 15+10 and the faster ones', (await listed('Rapid')) === CLOCKS.Rapid.join() && (await page.locator('.clocks .faster').getByText('Più veloci').isVisible()), await listed('Rapid'));
  check('Blitz and Classical are in sight too, nothing to open', (await listed('Blitz')) === CLOCKS.Blitz.join() && (await listed('Classical')) === CLOCKS.Classical.join());
  check('the mode of the chosen clock is the one lit', (await page.locator('.clocks .mode.here[data-speed]').getAttribute('data-speed')) === 'Rapid');
  const words = async () => (await page.locator('.clocks .chosen .words').innerText()).trim();
  check('the chosen clock is said in words too', (await words()) === '10 minuti a testa per tutta la partita.', await words());
  await page.locator('.clocks .mode[data-speed="Classical"]').getByRole('radio', { name: '30+20', exact: true }).click();
  check('a click chooses a time, and its mode', await settles(async () => (await chosenClock(page)) === '30+20' && (await page.locator('.clocks .mode.here[data-speed]').getAttribute('data-speed')) === 'Classical' && (await words()) === '30 minuti a testa, più 20 secondi a ogni mossa.'));
  await page.keyboard.press('ArrowUp');
  check('arrows move the choice and the focus', await settles(() => page.evaluate(() => document.activeElement?.getAttribute('aria-checked') === 'true' && document.activeElement.textContent.includes('30+0'))));
  // The star of the chosen clock, with the keyboard: it adds a favourite, and takes it away.
  const chosenStar = page.locator('.clocks .chosen .star');
  await chosenStar.focus();
  check('one star, for the clock chosen, and it says what it does', (await page.locator('.clocks .star').count()) === 1 && (await chosenStar.getAttribute('aria-label')) === 'Aggiungi 30+0 ai preferiti');
  await page.keyboard.press('Enter');
  check('the star adds a favourite, from the keyboard', await settles(async () => (await labels(page.locator('.favourites [role=radio] strong'))).join() === '10+0,30+0' && (await page.evaluate(() => document.activeElement?.getAttribute('aria-pressed'))) === 'true'));
  await page.keyboard.press('Space');
  check('and takes it away', await settles(async () => (await labels(page.locator('.favourites [role=radio] strong'))).join() === '10+0'));
  await pickClock(page, '15+10');
  await chosenStar.click();
  await page.locator('.favourites').getByRole('radio', { name: /^15\+10/ }).waitFor();
  // What is chosen is said once: lit under its mode, not among the favourites too, and not again in large type.
  const lit = await page.evaluate(() => {
    const on = [...document.querySelectorAll('.clocks [role=radio][aria-checked=true]')];
    const strong = on[0]?.querySelector('strong');
    return {
      where: on.map((el) => el.closest('.mode')?.dataset.speed ?? 'favourites'),
      times: [...document.querySelectorAll('.clocks *')].filter((el) => el.children.length === 0 && el.textContent.trim() === '15+10' && getComputedStyle(el).opacity !== '0').length,
      stretch: strong ? getComputedStyle(strong).fontStretch : '',
      words: document.querySelector('.clocks .chosen .words')?.textContent.trim(),
      star: document.querySelector('.clocks .chosen .star')?.getAttribute('aria-pressed'),
    };
  });
  check('a favourite that a mode proposes is lit in one place only, under its mode, in wide type', lit.where.join() === 'Rapid' && lit.times === 2 && lit.stretch === '125%', JSON.stringify(lit));
  check('what it means and its star stay, small, under the list', lit.words === '15 minuti a testa, più 10 secondi a ogni mossa.' && lit.star === 'true' && (await page.locator('.clocks .chosen .pick').count()) === 0, JSON.stringify(lit));
  // One line before playing: what goes wrong lately in the games of the example, and where to train it.
  const lately = page.locator('.zone.right .lately');
  check('before playing: one sentence on my last games, no number in it', (await settles(() => lately.isVisible(), 8000)) && /^Ultimamente [^0-9%]+\.$/.test((await lately.locator('.flaw').innerText()).trim()), await lately.innerText().catch(() => ''));
  const above = await page.evaluate(() => {
    const line = document.querySelector('.zone.right .lately').getBoundingClientRect();
    const action = document.querySelector('.zone.right .b.main').getBoundingClientRect();
    return { line: Math.round(line.bottom), action: Math.round(action.top), link: document.querySelector('.zone.right .lately a')?.getAttribute('href') };
  });
  check('it stands above the main action, with a link to an exercise of Allenati', above.line <= above.action && /^#\/(allenati|aperture)/.test(above.link ?? ''), JSON.stringify(above));
  await lately.locator('a').click();
  check('the link opens that exercise', await settles(async () => (await page.evaluate(() => location.hash)) === above.link && (await page.locator('.zone.left').first().isVisible())), await page.evaluate(() => location.hash));
  await page.locator('nav a', { hasText: 'Gioca' }).click();
  await page.getByRole('radiogroup', { name: 'Contro chi?' }).waitFor();
  await page.getByRole('radio', { name: /Computer/ }).click();
  check('the main action says what it does', await settles(() => page.getByRole('button', { name: 'Gioca contro il computer' }).isVisible()));
  await page.getByRole('radio', { name: /Avversario casuale/ }).click();
  await page.getByRole('button', { name: 'Cerca avversario' }).waitFor();
  const action = await page.evaluate(() => {
    const el = document.querySelector('.b.main');
    const root = getComputedStyle(document.documentElement);
    const probe = document.createElement('i');
    probe.style.color = root.getPropertyValue('--board-light');
    document.body.append(probe);
    const light = getComputedStyle(probe).color;
    probe.remove();
    return { bg: getComputedStyle(el).backgroundColor, light, radius: parseFloat(getComputedStyle(el).borderRadius) };
  });
  check('the main action has the colour of the light squares', action.bg === action.light && action.radius >= 16, JSON.stringify(action));
  const propsSeen = new Set();
  const note = async () => {
    for (const p of await animatedProps(page)) propsSeen.add(p);
  };

  /* ---------- Gioca: the game ---------- */
  await page.getByRole('button', { name: 'Cerca avversario' }).click();
  await page.getByRole('timer').first().waitFor();
  await sleep(120);
  await note();
  await sleep(700);
  const clockOf = (zone) => page.locator(`${zone} .clock`).evaluate((el) => el.textContent.replace(/\s/g, ''));
  check('demo: the main action starts the example game', (await page.locator('.moves .mv').count()) === 16 && (await page.getByRole('timer').count()) === 2);
  check('demo: the board shows the game', (await readPieces(page)).length === 28);
  check('the same board is used', await page.evaluate((node) => node === document.querySelector('.stage .cb') && node.isConnected, boardNode));
  check('moves are in Italian notation, narrow type', await page.evaluate(() => {
    const list = document.querySelector('.moves');
    return list.textContent.includes('Cf3') && list.textContent.includes('Ag4') && parseFloat(getComputedStyle(list).fontStretch) <= 88;
  }));
  const cells = await page.evaluate(() => [...document.querySelectorAll('.mine .clock span')].map((el) => Math.round(el.getBoundingClientRect().width * 10) / 10));
  check('clock digits stand in cells of fixed width', cells.length === 5 && new Set([cells[0], cells[1], cells[3], cells[4]]).size === 1 && cells[2] < cells[0], cells.join(' '));
  check('no slashed zero', await page.evaluate(() => !/zero|ss0[1-9]/.test(getComputedStyle(document.querySelector('.clock')).fontFeatureSettings + getComputedStyle(document.querySelector('.clock')).fontVariantNumeric)));
  // The light: two columns as tall as the time left, the brighter one on the side to move.
  const columns = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.light .column')].map((el) => {
        const beam = el.querySelector('.level').getBoundingClientRect();
        return { running: el.classList.contains('running'), low: el.classList.contains('low'), share: beam.height ? (innerHeight - beam.top) / innerHeight : 0 };
      }),
    );
  let cols = await columns();
  check('a column of light on each side, as tall as the time left', cols.length === 2 && Math.abs(cols[0].share - 617 / 900) < 0.02 && Math.abs(cols[1].share - 741 / 900) < 0.02, JSON.stringify(cols));
  check('the column of the side to move is the lit one', !cols[0].running && cols[1].running);
  check('live game: the lamps are off, the light shows only time', (await lampsLit()) === 0);
  check('the side to move has primary text everywhere', await page.evaluate(() => {
    const zone = document.querySelector('.zone.go');
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
    return !!zone && getComputedStyle(zone).getPropertyValue('--soft').trim() === ink;
  }));
  const before = await clockOf('.mine');
  await sleep(1100);
  await note();
  check('the clock of the side to move runs', (await clockOf('.mine')) !== before, before);
  await page.screenshot({ path: join(SHOTS, 'gioca-partita.png') });

  await clickMove(page, 'c1', 'g5');
  await sleep(150);
  await note();
  check('my move is played', await settles(async () => has(await readPieces(page), 'wb', 'g5')));
  check('live game: a move gets no judgement', (await page.locator('.stage .cb-tag').count()) === 0);
  check('the light passes to the opponent', await settles(async () => ((cols = await columns()), cols[0].running && !cols[1].running)));
  check('the increment is added to my clock', (await clockOf('.mine')) > before, await clockOf('.mine'));
  const wishFrom = await point(page, 'a2');
  await page.mouse.click(wishFrom.x, wishFrom.y);
  const wishing = await settles(async () => (await page.locator('.stage .cb-sq.sel.wish').count()) === 1);
  const wishFill = await page.evaluate(() => {
    const paint = (selector) => getComputedStyle(document.querySelector(selector), '::before').backgroundColor;
    const probe = document.createElement('i');
    probe.className = 'cb-sq pre';
    document.querySelector('.stage .cb-squares').append(probe);
    const pre = getComputedStyle(probe, '::before').backgroundColor;
    probe.remove();
    return { chosen: paint('.stage .cb-sq.sel.wish'), pre };
  });
  check('out of turn the square of the piece chosen is lit in the colour of a premove', wishing && wishFill.chosen === wishFill.pre, JSON.stringify(wishFill));
  const wishTo = await point(page, 'a3');
  await page.mouse.click(wishTo.x, wishTo.y);
  await sleep(200);
  check('I cannot move out of turn', has(await readPieces(page), 'wp', 'a2') && (await page.locator('.stage .cb-sq.sel').count()) === 0);
  // Out of turn a move is only a wish for later: marked on the board, and taken back with Esc.
  check('out of turn the move is kept as a premove', await settles(async () => (await page.locator('.stage .cb-sq.pre').count()) === 2));
  await page.keyboard.press('Escape');
  check('Esc takes the premove back', await settles(async () => (await page.locator('.stage .cb-sq.pre').count()) === 0));
  check('the demo opponent answers', await settles(async () => has(await readPieces(page), 'bp', 'b5') && (await page.locator('.moves .mv').count()) === 18, 6000));
  await note();
  check('live game: still no judgement, still no lamp', (await page.locator('.stage .cb-tag').count()) === 0 && (await lampsLit()) === 0);

  // The game is still there after a visit to another section, on the same board.
  await page.keyboard.press('7');
  await page.waitForFunction(() => document.querySelector('.stage').getAnimations().length > 0);
  await sleep(140);
  await note();
  const midway = await page.evaluate(() => ({
    running: document.querySelector('.stage').getAnimations().filter((a) => a.playState === 'running').length,
    left: document.querySelector('.stage .cb').getBoundingClientRect().left,
  }));
  await page.screenshot({ path: join(SHOTS, 'viaggio.png') });
  check('key 6 opens Aspetto', await settles(async () => page.url().endsWith('#/aspetto') && (await page.getByRole('radiogroup', { name: 'Scacchiera' }).isVisible())));
  await page.waitForFunction(() => document.querySelector('.stage').getAnimations().length === 0);
  const arrived = await page.evaluate(() => ({
    left: document.querySelector('.stage .cb').getBoundingClientRect().left,
    running: document.querySelector('.stage').getAnimations().length,
  }));
  check('the board travels there with one transform', midway.running === 1 && midway.left > arrived.left + 20 && arrived.running === 0, JSON.stringify({ midway, arrived }));
  check('it is still the same board', await page.evaluate((node) => node === document.querySelector('.stage .cb') && node.isConnected, boardNode));
  check('away from the game the columns are gone', await settles(async () => (await page.locator('.light .column').count()) === 0 && (await lampsLit()) === 1));
  await page.keyboard.press('1');
  await page.waitForFunction(() => document.querySelector('.stage').getAnimations().length > 0);
  await note();
  check('the game is still there on the way back', await settles(async () => (await page.locator('.moves .mv').count()) === 18 && has(await readPieces(page), 'bp', 'b5')));
  await page.waitForFunction(() => document.querySelector('.stage').getAnimations().length === 0);
  await note();

  await page.getByRole('button', { name: 'Patta' }).click();
  check('the demo opponent refuses a draw, and says so', await settles(() => page.getByText('rifiuta la patta').isVisible()));
  await page.getByRole('button', { name: 'Abbandona' }).click();
  check('resigning asks first', await settles(async () => (await page.locator('.moves .mv').count()) === 18 && (await page.getByRole('button', { name: 'Confermi? Abbandona' }).count()) === 1));
  await page.getByRole('button', { name: 'Confermi? Abbandona' }).click();
  check('the game ends with a result in words', await settles(async () => (await page.getByText('Hai perso').isVisible()) && (await page.getByText('Hai abbandonato').isVisible())));
  check('after the game no clock runs', await settles(async () => ((cols = await columns()), !cols[0].running && !cols[1].running)));
  await page.screenshot({ path: join(SHOTS, 'gioca-fine.png') });
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  check('Nuova partita goes back to the choice', await settles(async () => (await modes.count()) === 3 && (await chosenClock(page)) !== '' && (await readPieces(page)).length === 32));
  await sleep(300);
  await note();
  const strange = [...propsSeen].filter((p) => !ALLOWED_PROPS.has(p));
  check('Gioca: animations ran', propsSeen.size > 0);
  check('Gioca: only transform and opacity, light and travel included', strange.length === 0, strange.join(', '));

  /* ---------- search ---------- */
  await openSearch(page);
  await sleep(400);
  const palette = await page.evaluate(() => {
    const el = document.querySelector('dialog[open]');
    const style = getComputedStyle(el);
    const input = getComputedStyle(el.querySelector('input'));
    return {
      radius: parseFloat(style.borderRadius),
      border: style.borderTopWidth,
      big: parseFloat(input.fontSize) / parseFloat(getComputedStyle(document.body).fontSize),
      options: el.querySelectorAll('[role=option]').length,
      chosen: el.querySelectorAll('[role=option][aria-selected=true]').length,
      inside: el.getBoundingClientRect().bottom <= innerHeight,
    };
  });
  check('search: a sheet with a large question and the commands under it', palette.radius >= 18 && palette.border === '0px' && palette.big >= 1.3 && palette.options >= 8 && palette.chosen === 1 && palette.inside, JSON.stringify(palette));
  await page.screenshot({ path: join(SHOTS, 'cerca.png') });
  await page.keyboard.type('aspetto');
  check('typing narrows the commands', await settles(async () => (await page.locator('dialog[open] [role=option]').count()) < palette.options && (await page.locator('dialog[open] [role=option][aria-selected=true]').textContent())?.includes('Vai a Aspetto')));
  await page.keyboard.press('Enter');
  // The section changes in the frame after the key: wait for it, address and content.
  check('Ctrl+K reaches Aspetto', await settles(async () => page.url().endsWith('#/aspetto') && (await page.locator('dialog[open]').count()) === 0 && (await page.getByRole('radiogroup', { name: 'Scacchiera' }).isVisible())), page.url());
  await page.waitForSelector('.stage .cb-pc');
  await page.waitForFunction(() => document.querySelector('.stage').getAnimations().length === 0);
  await sleep(700);
  await page.screenshot({ path: join(SHOTS, 'aspetto.png') });

  /* ---------- Aspetto ---------- */
  const fits = () =>
    page.evaluate(() => {
      const zone = document.querySelector('.zone.aspetto');
      const last = [...zone.querySelectorAll('button, input')].at(-1).getBoundingClientRect();
      return { zone: zone.scrollHeight <= zone.clientHeight, page: document.documentElement.scrollHeight <= innerHeight, last: last.bottom <= innerHeight && last.right <= innerWidth };
    });
  const fit = await fits();
  check('Aspetto: everything is on the screen, nothing scrolls', fit.zone && fit.page && fit.last, JSON.stringify(fit));
  check('Aspetto: no title repeating the section, no grey rows of buttons', (await page.locator('main h2').allTextContents()).join('|') === 'Scacchiera|Pezzi|Quando lasci un pezzo|Effetti delle mosse' && (await page.locator('.zone.aspetto .b').count()) === 0);
  const samples = await page.evaluate(() => {
    // The two rows of samples: the colours of the pieces, beside their heading, are a choice of another kind.
    const groups = [...document.querySelectorAll('.zone.aspetto [role=radiogroup]:not(.pairs)')].slice(0, 2);
    const zone = document.querySelector('.zone.aspetto').getBoundingClientRect();
    return groups.map((g) => ({ n: g.querySelectorAll('[role=radio]').length, checked: g.querySelector('[aria-checked=true]')?.textContent.trim(), share: g.getBoundingClientRect().height / zone.height }));
  });
  check('Aspetto: boards and pieces are large samples, one chosen each', samples[0].n === 5 && samples[0].checked === 'Verde' && samples[1].n === 5 && samples[1].checked === 'Merida' && samples[0].share > 0.15 && samples[1].share > 0.15, JSON.stringify(samples));
  // What the lamps are asked to show: the opacity and the colour set on them.
  const lampsNow = () =>
    page.evaluate(() => {
      const kinds = getComputedStyle(document.documentElement);
      const on = [...document.querySelectorAll('.light .lamp')].filter((el) => Number(el.style.opacity) > 0);
      return {
        on: on.length,
        strength: Math.max(0, ...on.map((el) => Number(el.style.opacity))),
        color: on[0]?.style.getPropertyValue('--c').trim() ?? '',
        brilliant: kinds.getPropertyValue('--k-brilliant').trim(),
        lit: document.documentElement.classList.contains('lit'),
      };
    });
  const ambient = await lampsNow();
  check('Aspetto: at rest the light has the colour of the squares', ambient.on === 1 && ambient.color.includes('board-dark') && !ambient.lit, JSON.stringify(ambient));

  /* ---------- effects ---------- */
  // What a flight is made of: none of it may outlive the flight.
  const AIR = ['air', 'lift', 'rig', 'slab', 'rib', 'layer', 'band', 'haze', 'rim', 'near', 'far', 'ring-out', 'glow', 'landed', 'dim', 'gloss'].map((name) => `.stage .cb-${name}`).join(', ');
  const leftInAir = () => page.evaluate((air) => [...document.querySelectorAll(air)].map((el) => el.className).join(' | '), AIR);
  // After 10. Nxb5 five pieces have been captured.
  check('preview shows the demo position', (await readPieces(page)).length === 27);
  for (const kind of KINDS) {
    await page.getByRole('button', { name: kind, exact: true }).click();
    const seen = new Set();
    const room = {};
    const badge = {};
    let peak = 0;
    const started = Date.now();
    // The mate is the longest: its name comes when the king has fallen.
    for (const at of [60, 260, 520, 800, 1100, 1500, 2100, 2800, ...(kind === 'Scacco matto' ? [3400] : [])]) {
      await sleep(Math.max(0, at - (Date.now() - started)));
      room[at] = await lampsNow();
      badge[at] = await page.locator('.stage .cb-tag').count();
      for (const p of await animatedProps(page)) seen.add(p);
      peak = Math.max(peak, await page.evaluate(() => document.getAnimations().length));
      if ([260, 1100, 2100].includes(at)) await page.screenshot({ path: join(SHOTS, `fx-${kind.replace(/ /g, '-')}-${at}.png`) });
    }
    const bad = [...seen].filter((p) => !ALLOWED_PROPS.has(p));
    check(`${kind}: animations run`, peak > 0);
    check(`${kind}: only transform and opacity`, bad.length === 0, bad.join(', '));
    if (kind === 'Scacco matto') {
      // Said once: the badge is there with its name, fades with it, and is gone.
      check('Scacco matto: the badge is on the board while its name is', badge[3400] === 1, JSON.stringify(badge));
      check('Scacco matto: the badge goes with its name', await settles(async () => (await page.locator('.stage .cb-tag').count()) === 0), JSON.stringify(badge));
    } else {
      check(`${kind}: label is on the board`, (await page.locator('.stage .cb-tag').count()) === 1);
    }
    if (kind === 'Geniale') {
      const color = (at) => room[at].color.includes('k-brilliant') || room[at].color === room[at].brilliant;
      check('Geniale: the room goes dark while the piece hangs', room[260].on === 0 && room[520].on === 0 && !room[520].lit, JSON.stringify(room[520]));
      // The knight lands 1.7 seconds after it left.
      check('Geniale: the room is still dark just before the piece lands', room[1500].on === 0 && !room[1500].lit, JSON.stringify(room[1500]));
      check('Geniale: the room lights up in its colour when the piece lands', room[2100].on === 1 && color(2100) && room[2100].lit && room[2100].strength > ambient.strength, JSON.stringify(room[2100]));
      check('Geniale: then the light settles, lower', room[2800].on === 1 && color(2800) && !room[2800].lit && room[2800].strength < room[2100].strength, JSON.stringify(room[2800]));
    } else if (kind === 'Grande mossa' || kind === 'Scacco matto') {
      // A piece that flies: the light of the squares stays until it lands, and the colour of the judgement comes with the blow.
      const lands = kind === 'Grande mossa' ? 1500 : 2100;
      check(`${kind}: the light of the squares stays while the piece is in the air`, room[520].on === 1 && room[520].color.includes('board-dark') && !room[520].lit, JSON.stringify(room[520]));
      check(`${kind}: the room takes the colour of the judgement when the piece lands`, room[lands].on === 1 && !room[lands].color.includes('board-dark'), JSON.stringify(room[lands]));
    } else {
      check(`${kind}: the room takes the colour of the judgement at once`, room[260].on === 1 && room[260].lit && !room[260].color.includes('board-dark'), JSON.stringify(room[260]));
    }
    await sleep(2600);
    if (kind === 'Geniale') check('Geniale: afterwards the light of the squares is back', await settles(async () => (await lampsNow()).color.includes('board-dark')));
    check(`${kind}: nothing left behind`, (await page.locator(`.stage .cb-veil, .stage .cb-ghost, .stage .cb-line, .stage .cb-crack, ${AIR}`).count()) === 0 && !(await page.locator('.stage .cb.cb-aloft').count()), await leftInAir());
  }
  check('checkmate is announced', (await live(page))?.includes('scacco matto') ?? false, await live(page));
  // The position drawn again (the board turned, twice) does not bring the badge of the checkmate back…
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Gira la scacchiera' }).click();
    await sleep(150);
  }
  check('Scacco matto: the badge does not come back when the position is drawn again', (await page.locator('.stage .cb-tag').count()) === 0 && (await page.locator('.stage .cb-sq u').evaluateAll((marks) => marks.filter((m) => Number(getComputedStyle(m).opacity) > 0).length)) > 0);
  // …while every other label does, as before.
  await page.getByRole('button', { name: 'Errore grave', exact: true }).click();
  await sleep(2600);
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Gira la scacchiera' }).click();
    await sleep(150);
  }
  check('Errore grave: its badge is still there when the position is drawn again', (await page.locator('.stage .cb-tag').count()) === 1);

  // The two effects without a judgement: a refused answer and a hint.
  for (const name of ['Risposta sbagliata', 'Suggerimento']) {
    const before = (await readPieces(page)).join();
    await page.getByRole('button', { name }).click();
    await sleep(200);
    const props = await animatedProps(page);
    const bad = props.filter((p) => !ALLOWED_PROPS.has(p));
    check(`${name}: animations run`, props.length > 0);
    check(`${name}: only transform and opacity`, bad.length === 0, bad.join(', '));
    await page.screenshot({ path: join(SHOTS, `fx-${name.replace(/ /g, '-')}.png`) });
    await sleep(name === 'Suggerimento' ? 2400 : 600);
    check(`${name}: the position does not change`, (await readPieces(page)).join() === before);
  }

  /* ---------- interrupting ---------- */
  await page.getByRole('button', { name: 'Geniale', exact: true }).click();
  await sleep(350);
  await page.getByRole('button', { name: 'Errore grave', exact: true }).click();
  await sleep(200);
  await page.getByRole('button', { name: 'Scacco matto', exact: true }).click();
  await sleep(5200);
  check('interrupted effects leave a clean board', (await page.locator(`.stage .cb-veil, .stage .cb-ghost, ${AIR}`).count()) === 0, await leftInAir());
  // The demo game ends with twenty pieces on the board.
  check('interrupted effects keep the right pieces', (await readPieces(page)).length === 20, String((await readPieces(page)).length));

  // A move made while an effect is still running wins at once.
  await page.getByRole('button', { name: 'Geniale', exact: true }).click();
  await sleep(450);
  await clickMove(page, 'a7', 'a6');
  await sleep(120);
  check('a move during an effect is applied at once', has(await readPieces(page), 'bp', 'a6'));
  const cut = await lampsNow();
  check('interrupting an effect puts the light of the squares back', cut.on === 1 && cut.color.includes('board-dark') && !cut.lit, JSON.stringify(cut));
  check('the effect is gone', (await page.locator(`.stage .cb-veil, ${AIR}`).count()) === 0 && !(await page.locator('.stage .cb.cb-aloft').count()), await leftInAir());
  check('lifted piece is back in its layer', (await page.locator('.stage .cb-top .cb-pc').count()) === 0);
  await sleep(800);
  // stop() cancels from the board's own list: nothing may escape it.
  const leftovers = await page.evaluate(() => document.querySelector('.stage .cb').getAnimations({ subtree: true }).length);
  check('no animation survives an interruption', leftovers === 0, String(leftovers));
  check('the board gives its layer back', (await page.evaluate(() => document.querySelector('.stage .cb-tilt').style.willChange)) === '');

  /* ---------- moving ---------- */
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  check('starting position has 32 pieces', await settles(async () => (await readPieces(page)).length === 32));

  await drag(page, 'e2', 'e4', { hold: true });
  const held = await page.evaluate(() => document.querySelector('.cb-drag')?.style.transform ?? '');
  const there = await point(page, 'e4');
  const here = await point(page, 'e2');
  // With «Oscillazione», the default, the piece also leans with the speed of the hand: never more than 16 degrees.
  const lean = Number(/ rotate\((-?[\d.]+)deg\)$/.exec(held)?.[1] ?? NaN);
  // What carries the piece only moves it: it is in the hand at its real size, never a scaled picture.
  check('dragged piece follows the pointer', held.startsWith(`translate(${there.x - here.x}px, ${there.y - here.y}px)`) && !held.includes('scale') && Math.abs(lean) <= 16, held);
  await page.mouse.up();
  check('drop plays the move', await settles(async () => has(await readPieces(page), 'wp', 'e4')));
  check('move is announced in Italian', await says(page, 'Bianco: pedone e4'), await live(page));

  const g8 = await point(page, 'g8');
  await page.mouse.click(g8.x, g8.y);
  check('selecting a piece shows its squares', await settles(async () => (await page.locator('.stage .cb-sq.dot').count()) === 2));
  const f6 = await point(page, 'f6');
  await page.mouse.click(f6.x, f6.y);
  await sleep(350);
  check('click then click plays the move', has(await readPieces(page), 'bn', 'f6'));

  await drag(page, 'd2', 'd5');
  await sleep(250);
  check('an illegal drop puts the piece back', has(await readPieces(page), 'wp', 'd2') && !has(await readPieces(page), 'wp', 'd5'));

  /* ---------- letting a piece go ---------- */
  /** The animations running on pieces: how long, whether added to another, and what they change. */
  const landings = () =>
    page.evaluate(() =>
      document
        .querySelector('.stage .cb')
        .getAnimations({ subtree: true })
        // With no effects every style changes through a transition of a hundredth of a millisecond: not a landing.
        .filter((a) => a.effect.target.classList.contains('cb-pc') && !(a instanceof CSSTransition))
        .map((a) => ({
          ms: a.effect.getComputedTiming().duration,
          add: a.effect.composite === 'add',
          first: a.effect.getKeyframes()[0].transform,
          props: [...new Set(a.effect.getKeyframes().flatMap((k) => Object.keys(k)))].filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)),
        })),
    );
  const landed = () => settles(async () => (await landings()).length === 0 && (await page.locator('.stage .cb-land-press, .stage .cb-land-rock, .stage .cb-land-bounce, .stage .cb-drag, .stage .cb-lean, .stage .cb-held, .stage .cb-true, .stage .cb-bare, .stage .cb-cast').count()) === 0 && (await page.evaluate(() => [...document.querySelectorAll('.stage .cb-pc')].every((el) => el.style.transform === ''))));
  const dropGroup = page.getByRole('radiogroup', { name: 'Quando lasci un pezzo' });
  check('letting go: «Oscillazione» is the choice to start with', (await dropGroup.getByRole('radio', { checked: true }).innerText()).startsWith('Oscillazione') && (await stored(page)).drop === 'oscillazione');
  for (const [name, id, ms, glide] of [['Appoggio', 'appoggio', 230, 130], ['Oscillazione', 'oscillazione', 460, 110], ['Rimbalzo', 'rimbalzo', 340, 90]]) {
    await page.getByRole('button', { name: 'Posizione iniziale' }).click();
    await settles(async () => (await readPieces(page)).length === 32);
    await dropGroup.getByRole('radio', { name: new RegExp(`^${name}`) }).click();
    const sample = await landings();
    check(`${name}: choosing it shows it on a piece`, sample.length === 2 && sample.some((a) => a.add && a.ms === ms), JSON.stringify(sample));
    check(`${name}: the choice is kept`, await settles(async () => (await stored(page)).drop === id));
    await landed();

    // A dragged move: played the moment the piece is let go, while it glides to its square and lands.
    await drag(page, 'g1', 'f3', { hold: true });
    const inHand = await page.evaluate(() => {
      const el = document.querySelector('.cb-drag');
      // The width it is laid out with, whatever turns it.
      return { style: el?.style.transform ?? '', lean: el?.classList.contains('cb-lean'), size: el ? Math.round((parseFloat(getComputedStyle(el).width) / document.querySelector('.stage .cb-sq').getBoundingClientRect().width) * 1000) / 1000 : 0 };
    });
    check(`${name}: in the hand the piece is 1.1 times bigger, drawn at that size${id === 'oscillazione' ? ', and leans' : ', upright'}`, inHand.size === 1.1 && !inHand.style.includes('scale') && inHand.lean === (id === 'oscillazione') && / rotate\(/.test(inHand.style) === (id === 'oscillazione'), JSON.stringify(inHand));
    const f3 = await point(page, 'f3');
    await page.mouse.move(f3.x + 22, f3.y - 14);
    await page.mouse.up();
    const [pieces, running] = [await readPieces(page), await landings()];
    check(`${name}: the move is played at once, before anything lands`, has(pieces, 'wn', 'f3') && !has(pieces, 'wn', 'g1'), pieces.filter((x) => x.startsWith('wn')).join(' '));
    const slide = running.find((a) => !a.add);
    const land = running.find((a) => a.add);
    check(`${name}: it glides to the centre of the square in ${glide} ms and lands in ${ms}`, running.length === 2 && slide?.ms === glide && land?.ms === ms && slide.first === 'translate(22px, -14px)', JSON.stringify(running));
    check(`${name}: only the transform moves`, running.every((a) => a.props.join() === 'transform'), JSON.stringify(running.map((a) => a.props)));
    check(`${name}: when it has landed nothing is left on the piece`, await landed());

    // Let go where it cannot go: it glides back to its square, and lands there. Black is to move now.
    await drag(page, 'a7', 'a3', { hold: true });
    await page.mouse.up();
    const back = await landings();
    check(`${name}: a piece that goes back lands too`, back.length === 2 && back.some((a) => a.add && a.ms === ms) && has(await readPieces(page), 'bp', 'a7'), JSON.stringify(back));
    // Taken again while it lands: the landing is cut, and the piece is in the hand.
    const a7 = await point(page, 'a7');
    await page.mouse.move(a7.x, a7.y);
    await page.mouse.down();
    await page.mouse.move(a7.x + 30, a7.y + 30, { steps: 3 });
    const again = await page.evaluate(() => ({ drag: document.querySelectorAll('.stage .cb-drag').length, landing: document.querySelectorAll('.stage .cb-land-press, .stage .cb-land-rock, .stage .cb-land-bounce').length }));
    // What may still run on it is its rising into the hand, 140 ms: nothing of the landing.
    const rising = await landings();
    check(`${name}: taking the piece again interrupts the landing`, rising.every((a) => a.add && a.ms === 140) && again.drag === 1 && again.landing === 0, `${JSON.stringify(again)} ${JSON.stringify(rising)}`);
    // Put back on its own square it is still chosen, as after a click; let go, it lands again.
    await page.mouse.move(a7.x, a7.y);
    await page.mouse.up();
    const chosenStill = await settles(async () => (await page.locator('.stage .cb-sq.sel').count()) === 1 && (await page.locator('.stage .cb-held').count()) === 1 && (await page.locator('.stage .cb-drag').count()) === 0);
    await page.keyboard.press('Escape');
    check(`${name}: put back on its square it stays in the hand; let go, it lands again and is clean`, chosenStill && (await landed()) && has(await readPieces(page), 'bp', 'a7'));

    // Another move while it lands: the landing is cut clean.
    await drag(page, 'b8', 'c6');
    await clickMove(page, 'e2', 'e4');
    check(`${name}: a move during the landing interrupts it clean`, await settles(async () => has(await readPieces(page), 'wp', 'e4') && (await landings()).every((a) => !a.add) && (await page.locator('.stage .cb-land-press, .stage .cb-land-rock, .stage .cb-land-bounce').count()) === 0));
    await landed();
  }

  // A move with an effect of its own keeps it: the two do not add up. Fool's mate, with the queen dragged.
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  await settles(async () => (await readPieces(page)).length === 32);
  for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4']]) {
    await clickMove(page, a, b);
    await settles(async () => has(await readPieces(page), a === 'e7' ? 'bp' : 'wp', b));
  }
  await drag(page, 'd8', 'h4');
  const mating = await landings();
  check('a dragged move with an effect of its own: no landing on top of it', has(await readPieces(page), 'bq', 'h4') && mating.every((a) => !a.add) && (await page.locator('.stage .cb-land-rock').count()) === 0, JSON.stringify(mating));
  await sleep(2600);

  // Sober effects: the same landing, smaller. No effects: the piece is simply put down.
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  await dropGroup.getByRole('radio', { name: /^Appoggio/ }).click();
  await landed();
  await page.getByRole('radio', { name: 'Sobrie' }).click();
  await sleep(2600);
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  await settles(async () => (await readPieces(page)).length === 32);
  await drag(page, 'g1', 'f3');
  const sober = (await landings()).find((a) => a.add);
  check('sober effects: the landing is the same, with less of it', sober?.ms === 230 && sober.first === 'translateY(-1.17%) scale(1.054)', JSON.stringify(sober));
  await landed();
  await page.getByRole('radio', { name: 'Spente' }).click();
  await sleep(600);
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  await settles(async () => (await readPieces(page)).length === 32);
  await drag(page, 'g1', 'f3', { hold: true });
  const upright = await page.evaluate(() => document.querySelector('.cb-drag')?.style.transform ?? '');
  await page.mouse.up();
  check('no effects: the piece does not lean, and is simply put down', !upright.includes('rotate') && has(await readPieces(page), 'wn', 'f3') && (await landings()).length === 0, `${upright} ${JSON.stringify(await landings())}`);
  check('no effects: the page says so', await page.getByText('Con le animazioni spente il pezzo si posa e basta.').isVisible());
  await page.getByRole('radio', { name: 'Piene' }).click();
  await sleep(2600);
  await dropGroup.getByRole('radio', { name: /^Oscillazione/ }).click();
  await landed();

  /* ---------- a piece in the hand ---------- */
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  await settles(async () => (await readPieces(page)).length === 32);
  await landed();
  /** What the board shows of a chosen piece: the square lit, the piece up, its shadow apart. */
  const hand = () =>
    page.evaluate(() => {
      const cb = document.querySelector('.stage .cb');
      const side = cb.querySelector('.cb-sq').getBoundingClientRect().width;
      const part = (n) => Math.round((n / side) * 1000) / 1000;
      const lit = [...cb.querySelectorAll('.cb-sq.sel')];
      const up = [...cb.querySelectorAll('.cb-pc.cb-held')];
      const cast = cb.querySelector('.cb-under .cb-cast');
      // How many of its two pictures an element draws: the piece, and its shadow. One hidden has no size.
      const pictures = (el) => getComputedStyle(el).backgroundSize.split(', ').slice(0, document.documentElement.dataset.shades ? 2 : 1).filter((size) => size !== '0px 0px').length;
      const box = up[0]?.getBoundingClientRect();
      const home = lit[0]?.getBoundingClientRect();
      const shade = cast?.getBoundingClientRect();
      return {
        lit: lit.length,
        square: lit[0] ? [...cb.querySelectorAll('.cb-sq')].indexOf(lit[0]) : -1,
        fill: lit[0] ? getComputedStyle(lit[0], '::before').backgroundColor : '',
        frame: lit[0] ? getComputedStyle(lit[0], '::before').boxShadow : '',
        up: up.length,
        // Laid out at the size it has in the hand: not a picture scaled up.
        size: up[0] ? part(parseFloat(getComputedStyle(up[0]).width)) : 0,
        scaled: up[0] ? getComputedStyle(up[0]).transform : '',
        pictures: up[0] ? pictures(up[0]) : 0,
        // The base of the piece has not moved: it grew upwards.
        base: box && home ? part(box.top + box.height * 0.88 - (home.top + home.height * 0.88)) : null,
        // Where the shadow stands, against where the piece does.
        cast: cast && home ? { wide: part(shade.width), low: part(shade.top + shade.height * 0.88 - (home.top + home.height * 0.88)), opacity: getComputedStyle(cast).opacity, pictures: pictures(cast) } : null,
        resting: [...cb.querySelectorAll('.cb-pieces .cb-pc:not(.cb-bare)')].map(pictures),
        filters: [...cb.querySelectorAll('.cb-pc, .cb-pieces, .cb-cast, .cb-under')].filter((el) => getComputedStyle(el).filter !== 'none').length,
      };
    });
  /** The animations on pieces at the very moment of the next press, read from inside the page. */
  const atPress = () =>
    page.evaluate(() => {
      window.__press = null;
      window.addEventListener(
        'pointerdown',
        () => {
          const running = document.querySelector('.stage .cb').getAnimations({ subtree: true }).filter((a) => a.effect.target.classList.contains('cb-pc') && !(a instanceof CSSTransition));
          window.__rising = running.find((a) => a.effect.composite === 'add' && a.effect.getComputedTiming().duration === 140) ?? null;
          window.__press = running.map((a) => ({ ms: a.effect.getComputedTiming().duration, add: a.effect.composite === 'add', first: a.effect.getKeyframes()[0].transform, on: a.effect.target.className.split(' ')[1] }));
        },
        { once: true },
      );
    });
  const pressed = () => page.evaluate(() => window.__press);
  const calmAgain = () => settles(async () => (await landings()).length === 0);
  const idle = await hand();
  check('at rest every piece has its shadow under it: a picture drawn once, no filter', idle.resting.length === 32 && idle.resting.every((n) => n === 2) && idle.filters === 0 && idle.lit === 0 && idle.up === 0, JSON.stringify(idle));

  const g1 = await point(page, 'g1');
  await atPress();
  await page.mouse.move(g1.x, g1.y);
  await page.mouse.down();
  const rise = await pressed();
  check('a pressed piece starts to rise at the press, before the button comes up', rise?.length === 1 && rise[0].add && rise[0].ms === 140 && rise[0].first === 'scale(0.909)' && rise[0].on === 'wn', JSON.stringify(rise));
  await calmAgain();
  let inHand = await hand();
  check('the square of the piece in the hand is lit, and framed', inHand.lit === 1 && inHand.square === 62 && inHand.fill !== 'rgba(0, 0, 0, 0)' && inHand.frame.includes('inset'), JSON.stringify(inHand));
  check('in the hand the piece is drawn at its real size, standing on its base', inHand.up === 1 && inHand.size === 1.1 && inHand.scaled === 'none' && Math.abs(inHand.base) < 0.012, JSON.stringify(inHand));
  check('its shadow is apart, on the board: wider, lower, lighter', inHand.pictures === 1 && inHand.cast?.pictures === 1 && inHand.cast.wide > inHand.size && inHand.cast.low > 0.05 && Number(inHand.cast.opacity) < 1 && inHand.filters === 0, JSON.stringify(inHand));
  await page.mouse.up();
  await sleep(120);
  inHand = await hand();
  check('a chosen piece stays up, with its squares shown', inHand.lit === 1 && inHand.up === 1 && (await page.locator('.stage .cb-sq.dot').count()) === 2, JSON.stringify(inHand));

  // A change of mind brings it down with the landing chosen: the same click again, Esc, the right button.
  const down = async (name, gesture) => {
    if ((await page.locator('.stage .cb-sq.sel').count()) === 0) {
      await page.mouse.click(g1.x, g1.y);
      await settles(async () => (await hand()).up === 1);
      await calmAgain();
    }
    await gesture();
    const falling = await landings();
    const after = await hand();
    check(`${name}: the piece comes down with its landing, and the square goes dark`, falling.some((a) => a.add && a.ms === 460) && after.lit === 0 && (await page.locator('.stage .cb-sq.dot').count()) === 0, `${JSON.stringify(falling)} ${JSON.stringify(after)}`);
    check(`${name}: when it is down nothing is left on it`, (await landed()) && has(await readPieces(page), 'wn', 'g1'));
  };
  await down('a second click', () => page.mouse.click(g1.x, g1.y));
  await down('Esc', () => page.keyboard.press('Escape'));
  await down('the right button', () => page.mouse.click(g1.x, g1.y, { button: 'right' }));
  check('the right button that put a piece down drew nothing', (await page.locator('.stage .cb-draw > *').count()) === 0);

  // Another piece: the first comes down while the second rises.
  await page.mouse.click(g1.x, g1.y);
  await settles(async () => (await hand()).up === 1);
  await calmAgain();
  const b1 = await point(page, 'b1');
  await atPress();
  await page.mouse.move(b1.x, b1.y);
  await page.mouse.down();
  const swap = await pressed();
  await page.mouse.up();
  const swapped = await hand();
  check('another piece: the first lands while the second rises', swap?.some((a) => a.add && a.ms === 460) && swap.some((a) => a.add && a.ms === 140) && swapped.lit === 1 && swapped.square === 57 && swapped.up === 1, `${JSON.stringify(swap)} ${JSON.stringify(swapped)}`);
  await calmAgain();
  check('another piece: only one is up in the end', (await hand()).up === 1 && (await page.locator('.stage .cb-cast').count()) === 1);

  // Played from the hand with a click: it leaves from up there, and nothing is left behind.
  const c3 = await point(page, 'c3');
  await page.mouse.click(c3.x, c3.y);
  const leaving = await landings();
  check('a chosen piece played with a click leaves from the hand', leaving.length === 1 && !leaving[0].add && /scale\(1\.1\)/.test(leaving[0].first), JSON.stringify(leaving));
  check('after the move the square is dark and the piece is as any other', (await settles(async () => has(await readPieces(page), 'wn', 'c3'))) && (await landed()) && (await hand()).lit === 0);

  // A drag that begins while the piece is still rising goes on from there: the rising is not cut.
  const b8 = await point(page, 'b8');
  await atPress();
  await page.mouse.move(b8.x, b8.y);
  await page.mouse.down();
  await page.mouse.move(b8.x + 40, b8.y + 30, { steps: 2 });
  const joined = await page.evaluate(() => ({ state: window.__rising?.playState ?? 'none', drag: document.querySelectorAll('.stage .cb-drag').length, style: document.querySelector('.stage .cb-drag')?.style.transform ?? '' }));
  check('a drag begun during the rising continues it, with no jump', joined.drag === 1 && ['running', 'finished'].includes(joined.state) && !joined.style.includes('scale'), JSON.stringify(joined));
  // Put back on its own square it stays chosen, as after a click.
  await page.mouse.move(b8.x + 6, b8.y + 4, { steps: 2 });
  await page.mouse.up();
  await sleep(200);
  const kept = await hand();
  check('a piece put back on its own square stays chosen', kept.lit === 1 && kept.square === 1 && kept.up === 1 && (await page.locator('.stage .cb-drag').count()) === 0, JSON.stringify(kept));
  await page.keyboard.press('Escape');
  await landed();

  // Sober effects: it rises less. No effects: nothing rises, and the square is lit all the same.
  await page.getByRole('radio', { name: 'Sobrie' }).click();
  await sleep(2600);
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  await settles(async () => (await readPieces(page)).length === 32);
  await atPress();
  await page.mouse.click(g1.x, g1.y);
  const soberRise = await pressed();
  await calmAgain();
  const soberHand = await hand();
  check('sober effects: the piece rises less, and the square is lit', soberRise?.[0]?.first === 'scale(0.957)' && soberHand.size === 1.045 && soberHand.lit === 1, `${JSON.stringify(soberRise)} ${JSON.stringify(soberHand)}`);
  await page.keyboard.press('Escape');
  await landed();
  await page.getByRole('radio', { name: 'Spente' }).click();
  await sleep(600);
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  await settles(async () => (await readPieces(page)).length === 32);
  await atPress();
  await page.mouse.click(g1.x, g1.y);
  const stillHand = await hand();
  check('no effects: nothing rises, the lit square alone says which piece is chosen', (await pressed())?.length === 0 && stillHand.lit === 1 && stillHand.up === 0 && stillHand.cast === null && (await page.locator('.stage .cb-sq.dot').count()) === 2, JSON.stringify(stillHand));
  const f3 = await point(page, 'f3');
  await page.mouse.click(f3.x, f3.y);
  check('no effects: the move is played all the same', await settles(async () => has(await readPieces(page), 'wn', 'f3') && (await hand()).lit === 0));
  await page.getByRole('radio', { name: 'Piene' }).click();
  await sleep(2600);
  await landed();

  // A selection made on a position that is then replaced must not survive.
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  const e2 = await point(page, 'e2');
  await page.mouse.click(e2.x, e2.y);
  await page.getByRole('button', { name: 'La migliore', exact: true }).click();
  await sleep(1500);
  const stale = (await readPieces(page)).join();
  const e4 = await point(page, 'e4');
  await page.mouse.click(e4.x, e4.y);
  await sleep(200);
  check('an old selection is forgotten when the position changes', (await readPieces(page)).join() === stale);

  // en passant, castling
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  for (const [a, b] of [['e2', 'e4'], ['a7', 'a6'], ['e4', 'e5'], ['d7', 'd5'], ['e5', 'd6']]) {
    await clickMove(page, a, b);
    await sleep(60);
  }
  await sleep(400);
  let now = await readPieces(page);
  check('en passant removes the right pawn', has(now, 'wp', 'd6') && !has(now, 'bp', 'd5') && now.length === 31);
  for (const [a, b] of [['a6', 'a5'], ['g1', 'f3'], ['a5', 'a4'], ['f1', 'e2'], ['a4', 'a3'], ['e1', 'g1']]) {
    await clickMove(page, a, b);
    await sleep(60);
  }
  await sleep(500);
  now = await readPieces(page);
  check('castling moves king and rook', has(now, 'wk', 'g1') && has(now, 'wr', 'f1') && !has(now, 'wr', 'h1'));
  check('castling is announced', await says(page, 'Bianco: arrocco corto'), await live(page));

  // promotion, with the picker
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  for (const [a, b] of [['h2', 'h4'], ['g7', 'g5'], ['h4', 'g5'], ['h7', 'h6'], ['g5', 'h6'], ['f8', 'g7'], ['h6', 'g7'], ['g8', 'f6']]) {
    await clickMove(page, a, b);
    await sleep(60);
  }
  await clickMove(page, 'g7', 'h8');
  await sleep(200);
  check('promotion opens the picker', await settles(async () => (await page.locator('.cb-promo button').count()) === 4));
  await page.screenshot({ path: join(SHOTS, 'promozione.png') });
  await page.keyboard.press('Escape');
  check('Esc cancels the promotion', await settles(async () => (await page.locator('.cb-promo').count()) === 0 && has(await readPieces(page), 'wp', 'g7')));
  await clickMove(page, 'g7', 'h8');
  await page.getByRole('button', { name: 'Torre', exact: true }).click();
  check('the pawn travels as a pawn', await settles(async () => (await page.locator('.stage .cb-pc.wp.cb-ghost').count()) === 1, 400));
  const promoProps = (await animatedProps(page)).filter((p) => !ALLOWED_PROPS.has(p));
  check('promotion: only transform and opacity', promoProps.length === 0, promoProps.join(', '));
  check('promotion: nothing left behind', await settles(async () => (await page.locator('.stage .cb-ghost').count()) === 0));
  check('focus goes back to the board after the picker', await page.evaluate(() => document.activeElement?.classList.contains('cb') ?? false));
  now = await readPieces(page);
  check('the chosen piece appears', has(now, 'wr', 'h8') && !has(now, 'wp', 'g7'));
  check('promotion is announced', (await live(page))?.includes('promuove a torre') ?? false, await live(page));

  // keyboard: the cursor starts on e2
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  // A board that was clicked keeps the arrows for the moves: the cursor is only for who arrives with Tab.
  const empty = await point(page, 'a4');
  await page.mouse.click(empty.x, empty.y);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await sleep(250);
  check('a board reached with a click: the arrows do not move a cursor', !(await page.locator('.stage .cb').evaluate((el) => el.hasAttribute('data-keys'))) && !((await live(page)) ?? '').includes('pedone bianco'), await live(page));
  // The click left the focus on the board: away with the keyboard, and back.
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  check('Tab reaches the board, and from there the arrows are the cursor\'s', await page.locator('.stage .cb').evaluate((el) => el === document.activeElement && el.hasAttribute('data-keys')));
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  check('arrows read the square under the cursor', await says(page, 'e2, pedone bianco'), await live(page));
  await page.keyboard.press('Enter');
  check('Enter picks the piece up', await settles(async () => (await page.locator('.stage .cb-sq.dot').count()) === 2 && ((await live(page))?.includes('in mano, 2 mosse') ?? false)), await live(page));
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  check('a reachable square says so', await says(page, 'e4, vuota. Qui puoi muovere'), await live(page));
  await page.keyboard.press('Enter');
  check('Enter plays the move from the keyboard', await settles(async () => has(await readPieces(page), 'wp', 'e4')));
  await sleep(350);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  check('Esc lets the piece go', await settles(async () => (await page.locator('.stage .cb-sq.dot').count()) === 0 && (await live(page)) === 'Pezzo lasciato'), await live(page));
  await page.screenshot({ path: join(SHOTS, 'tastiera.png') });

  // flipped board
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  await page.getByRole('button', { name: 'Gira la scacchiera' }).click();
  check('flipping puts a1 top right', await settles(async () => (await readPieces(page)).includes('wr@7,0')));
  await clickMove(page, 'e2', 'e4', true);
  check('moves work on the flipped board', await settles(async () => (await readPieces(page)).includes('wp@3,3')));
  await sleep(350);
  await page.screenshot({ path: join(SHOTS, 'girata.png') });
  await page.getByRole('button', { name: 'Gira la scacchiera' }).click();

  /* ---------- preferences ---------- */
  const controls = new Set();
  // A board and a pair of colours for the pieces may share a name: each is asked of its own group.
  const boardThemes = page.getByRole('radiogroup', { name: 'Scacchiera' });
  /** The rules that paint the pieces on every board: what a change of colours must change, and Classico must not. */
  const painted = () => page.evaluate(() => document.querySelector('#cb-set')?.textContent ?? '');
  const classic = await painted();
  await boardThemes.getByRole('radio', { name: 'Noce' }).click();
  await sleep(120);
  for (const p of await animatedProps(page)) controls.add(p);
  check('a click on a sample changes the board at once', await settles(async () => (await boardDark(page)) === '#b58863' && (await boardThemes.getByRole('radio', { name: 'Noce', checked: true }).count()) === 1));
  await page.getByRole('radio', { name: 'Kosal' }).click();
  check('and the pieces', await settles(async () => (await stored(page)).pieces === 'kosal' && (await page.getByRole('radio', { name: 'Kosal', checked: true }).count()) === 1));
  // The main action elsewhere follows the board: here the chosen segment does.
  const thumb = await page.evaluate(() => {
    const probe = document.createElement('i');
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--board-light');
    document.body.append(probe);
    const light = getComputedStyle(probe).color;
    probe.remove();
    return { thumb: getComputedStyle(document.querySelector('.seg .thumb')).backgroundColor, light };
  });
  check('the chosen segment has the colour of the light squares', thumb.thumb === thumb.light, JSON.stringify(thumb));
  await page.getByRole('radio', { name: 'Sobrie' }).click();
  await sleep(90);
  for (const p of await animatedProps(page)) controls.add(p);
  check('the segmented control sets the intensity', await settles(async () => (await stored(page)).motion === 'sobria' && (await page.getByRole('radio', { name: 'Sobrie', checked: true }).count()) === 1));
  await page.keyboard.press('ArrowLeft');
  check('and follows the arrows', await settles(async () => (await stored(page)).motion === 'piena' && (await page.evaluate(() => document.activeElement?.textContent.trim())) === 'Piene'));
  const coords = page.getByRole('switch', { name: 'Coordinate' });
  await coords.click();
  await sleep(90);
  for (const p of await animatedProps(page)) controls.add(p);
  check('a switch says whether it is on', await settles(async () => (await coords.getAttribute('aria-checked')) === 'false' && (await stored(page)).coords === false));
  await coords.focus();
  await page.keyboard.press('Space');
  check('and answers to the space bar', await settles(async () => (await coords.getAttribute('aria-checked')) === 'true'));
  await page.keyboard.press('Space');
  await settles(async () => (await stored(page)).coords === false);
  const sounds = page.getByRole('switch', { name: 'Suoni' });
  await sounds.click();
  check('without sounds the volume is out of reach', await settles(() => page.getByRole('slider', { name: 'Volume' }).isDisabled()));
  await sounds.click();
  check('with sounds it is back', await settles(() => page.getByRole('slider', { name: 'Volume' }).isEnabled()));
  await page.getByLabel('Case scure').fill('#445566');
  check('colours of one\'s own: the board follows, no sample is chosen', await settles(async () => (await boardDark(page)) === '#445566' && (await page.getByRole('radiogroup', { name: 'Scacchiera' }).getByRole('radio', { checked: true }).count()) === 0));
  await boardThemes.getByRole('radio', { name: 'Noce' }).click();
  await settles(async () => (await stored(page)).dark === '#b58863');
  const odd = [...controls].filter((p) => !ALLOWED_PROPS.has(p));
  check('samples, segments and switches: only transform and opacity', controls.size > 0 && odd.length === 0, odd.join(', '));
  await sleep(700);
  await page.screenshot({ path: join(SHOTS, 'aspetto-noce-kosal.png') });
  await page.reload();
  await page.waitForSelector('.stage .cb-pc');
  const look = await page.evaluate(() => ({
    dark: getComputedStyle(document.documentElement).getPropertyValue('--board-dark').trim(),
    coords: document.documentElement.classList.contains('no-coords'),
    pieces: JSON.parse(localStorage.getItem('scacchi:aspetto') ?? '{}').pieces,
  }));
  check('preferences survive a reload', look.dark === '#b58863' && look.coords && look.pieces === 'kosal', JSON.stringify(look));
  check('and the samples show them', await settles(async () => (await page.getByRole('radiogroup', { name: 'Scacchiera' }).getByRole('radio', { name: 'Noce', checked: true }).count()) === 1 && (await page.getByRole('radio', { name: 'Kosal', checked: true }).count()) === 1 && (await page.getByRole('switch', { name: 'Coordinate' }).getAttribute('aria-checked')) === 'false'));

  // The music link is gone. A browser that still has one saved shows no trace
  // of it, raises no error, and loses the old key at the next change.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('scacchi:aspetto') ?? '{}');
    localStorage.setItem('scacchi:aspetto', JSON.stringify({ ...saved, musicUrl: 'https://example.com/playlist' }));
  });
  const calmBefore = problems.length;
  await page.reload();
  await page.waitForSelector('.zone.aspetto');
  check('an old music link: the look is kept', await settles(async () => (await page.getByRole('radio', { name: 'Kosal', checked: true }).count()) === 1));
  check('an old music link: nothing in the rail, nothing in Aspetto', (await page.getByRole('button', { name: /musica/i }).count()) === 0 && (await page.locator('input[type=url]').count()) === 0);
  await openSearch(page);
  await page.keyboard.type('apri la mia');
  check('an old music link: no command in Cerca', await settles(() => page.locator('dialog[open] .empty').isVisible()) && (await page.locator('dialog[open] [role=option]').filter({ hasText: /musica/i }).count()) === 0);
  await page.keyboard.press('Escape');
  await settles(async () => (await page.locator('dialog[open]').count()) === 0);
  check('an old music link: no error', problems.length === calmBefore, problems.slice(calmBefore).join(' | '));
  check('an old music link: the key is not saved again', await settles(async () => !('musicUrl' in (await stored(page)))));

  await page.evaluate(() => document.activeElement?.blur());
  await openSearch(page);
  await page.keyboard.type('sobrie');
  await page.locator('dialog[open] [role=option][aria-selected=true]').filter({ hasText: 'sobrie' }).waitFor();
  await page.keyboard.press('Enter');
  check('Ctrl+K changes a preference', await settles(async () => (await stored(page)).motion === 'sobria' && (await page.getByRole('radio', { name: 'Sobrie', checked: true }).count()) === 1));

  /* ---------- the colours of the pieces ---------- */
  const pairs = page.getByRole('radiogroup', { name: 'Colori dei pezzi' });
  const coded = (colour) => encodeURIComponent(colour);
  /** What is left of a change of colours: pieces marked as turning, the rules kept for the old colours, animations. */
  const turning = () =>
    page.evaluate(() => ({
      was: document.querySelectorAll('.cb-was').length,
      old: document.querySelectorAll('#cb-set-was').length,
      moving: document.getAnimations().filter((a) => !(a instanceof CSSTransition) && a.effect?.target?.closest?.('.stage .cb') && a.playState === 'running').length,
    }));
  await page.getByRole('radio', { name: 'Piene' }).click();
  await settles(async () => (await stored(page)).motion === 'piena');
  check('pieces: six pairs of colours, Classico chosen until another is', (await pairs.getByRole('radio').count()) === 6 && (await pairs.getByRole('radio', { checked: true }).getAttribute('aria-label')) === 'Classico' && (await stored(page)).pieceLight === '' && (await stored(page)).pieceDark === '');
  // Choosing «Piene» plays a move to show it: the pieces are counted when the board is at rest again.
  await settles(async () => { const left = await turning(); return left.moving === 0 && (await page.locator('.stage .cb-ghost').count()) === 0; }, 4000);
  const onBoard = await page.locator('.stage .cb-pieces .cb-pc').count();
  await pairs.getByRole('radio', { name: 'Bordeaux' }).click();
  const during = await page.evaluate(async () => {
    const props = new Set();
    let most = 0;
    const until = performance.now() + 700;
    while (performance.now() < until) {
      const anims = document.getAnimations().filter((a) => !(a instanceof CSSTransition) && a.effect?.target?.closest?.('.stage .cb'));
      most = Math.max(most, anims.length);
      for (const a of anims) for (const frame of a.effect.getKeyframes()) for (const key of Object.keys(frame)) if (!['offset', 'easing', 'composite', 'computedOffset'].includes(key)) props.add(key);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return { props: [...props], most };
  });
  check('a pair chosen: every piece turns, one after another, with a transform alone', during.most === onBoard && during.props.join() === 'transform', `${JSON.stringify(during)} of ${onBoard}`);
  check('and shows the new colours within the second, with nothing left behind', await settles(async () => { const left = await turning(); return left.was === 0 && left.old === 0 && left.moving === 0; }, 2000), JSON.stringify(await turning()));
  const bordeaux = await painted();
  check('the pieces wear the pair: its two colours are in every picture, and it is saved', bordeaux !== classic && bordeaux.includes(coded('#f4e4da')) && bordeaux.includes(coded('#5f1a28')) && (await stored(page)).pieceLight === '#f4e4da' && (await stored(page)).pieceDark === '#5f1a28', `${bordeaux.length} ${JSON.stringify(await stored(page))}`);
  const elsewhere = await page.evaluate((dark) => ({
    samples: [...document.querySelectorAll('.zone.aspetto .strip img, .zone.aspetto .strip [style*="url("]')].filter((el) => (el.getAttribute('src') ?? el.getAttribute('style') ?? '').includes(dark)).length,
    loose: getComputedStyle(document.documentElement).getPropertyValue('--pc-bn').includes(dark),
  }), coded('#5f1a28'));
  check('and so do the pieces shown off the board: the samples, and those taken in a game', elsewhere.samples > 0 && elsewhere.loose, JSON.stringify(elsewhere));
  // A change of mind half way: the turn is dropped whole, and the last pair asked for is the one worn.
  await pairs.getByRole('radio', { name: 'Ghiaccio' }).click();
  await sleep(120);
  await pairs.getByRole('radio', { name: 'Ametista' }).click();
  check('a pair chosen while the pieces turn: the last one is worn, nothing is left half turned', (await settles(async () => { const left = await turning(); return left.was === 0 && left.old === 0 && left.moving === 0; }, 2500)) && (await painted()).includes(coded('#40265c')) && !(await painted()).includes(coded('#2f4650')), JSON.stringify(await turning()));
  // Colours of my own: any hue, but the light ones stay light and the dark ones dark.
  await page.getByLabel('Pezzi chiari').fill('#203a6b');
  const own = await settles(async () => {
    const saved = await stored(page);
    return saved.pieceLight !== '#203a6b' && saved.pieceLight !== '#efe6f6' && (await page.getByLabel('Pezzi chiari').inputValue()) === saved.pieceLight && (await pairs.getByRole('radio', { checked: true }).count()) === 0;
  });
  const ownLight = (await stored(page)).pieceLight;
  const luminance = ((hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; })(ownLight);
  check('colours of my own: a dark blue asked for the light pieces becomes a light blue, and the sample shows the colour used', own && luminance >= 0.55 && parseInt(ownLight.slice(5, 7), 16) > parseInt(ownLight.slice(1, 3), 16), `${ownLight} ${luminance.toFixed(2)}`);
  // Dark pieces on dark squares of the same hue: a thin line is drawn around them, inside the picture.
  await pairs.getByRole('radio', { name: 'Notte' }).click();
  await settles(async () => (await stored(page)).pieceDark === '#1c2c58');
  check('on this board the dark pieces stand out by themselves: no line around them', !(await painted()).includes('cb-rim'));
  await boardThemes.getByRole('radio', { name: 'Notte' }).click();
  check('on a board that would hide them they get a line around, and only they do', await settles(async () => { const sheet = decodeURIComponent(await painted()); return sheet.includes('cb-rim') && (sheet.match(/cb-rim\)/g) ?? []).length === 6; }), String((decodeURIComponent(await painted()).match(/cb-rim\)/g) ?? []).length));
  await page.screenshot({ path: join(SHOTS, 'aspetto-pezzi-notte.png') });
  await page.reload();
  await page.waitForSelector('.stage .cb-pc');
  check('the colours of the pieces survive a reload', await settles(async () => (await pairs.getByRole('radio', { checked: true }).getAttribute('aria-label')) === 'Notte' && (await painted()).includes(coded('#1c2c58'))));
  check('one speed for the moves that go by themselves, chosen here and nowhere else', (await page.getByRole('radiogroup', { name: 'Scorrimento delle mosse' }).getByRole('radio').count()) === 3 && (await page.getByRole('radiogroup', { name: 'Scorrimento delle mosse' }).getByRole('radio', { checked: true }).innerText()).trim() === 'Normale');
  const fitAfter = await fits();
  check('Aspetto still fits the screen with the colours and the speed in it', fitAfter.zone && fitAfter.page && fitAfter.last, JSON.stringify(fitAfter));

  await page.getByRole('button', { name: 'Torna ai valori iniziali' }).click();
  check('back to defaults', await settles(async () => (await boardDark(page)) === '#739552' && (await stored(page)).pieces === 'merida' && (await page.getByRole('radio', { name: 'Piene', checked: true }).count()) === 1 ));
  check('and the pieces are Classico again, painted exactly as before any colour was chosen', await settles(async () => (await pairs.getByRole('radio', { checked: true }).getAttribute('aria-label')) === 'Classico' && (await stored(page)).pieceLight === '' && (await painted()) === classic), `${(await painted()).length} ${classic.length}`);

  /* ---------- the letters and numbers of the board ---------- */
  // No piece of any set covers one, at any size of the board, from either side: every piece is
  // laid on every square that carries a letter or a number (`measureCoords`).
  const covered = [];
  let read = 0;
  for (const set of ['Merida', 'Novecento', 'Cburnett', 'Kosal', 'Chessnut']) {
    await page.setViewportSize({ width: 2560, height: 1080 });
    await page.getByRole('radio', { name: new RegExp(`^${set}`) }).click();
    await settles(async () => (await stored(page)).pieces === set.toLowerCase());
    for (const [w, h] of [[2560, 1080], [3440, 1440], [1920, 1080], [1920, 945], [1536, 864], [1536, 730], [1366, 650], [1280, 585]]) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(400);
      for (const side of ['white', 'black']) {
        const seen = await measureCoords(page);
        read += seen.glyphs;
        covered.push(...seen.covered.map((what) => `${set} ${w}×${h} ${side} (${seen.board}px): ${what}`));
        await page.getByRole('button', { name: 'Gira la scacchiera' }).click();
        await sleep(120);
      }
    }
  }
  check('no piece of any set covers a letter or a number of the board, at any size, from either side', covered.length === 0 && read === 5 * 8 * 2 * 16, `${read} read. ${covered.slice(0, 6).join(' | ')}`);
  await page.setViewportSize({ width: 2560, height: 1080 });
  await page.getByRole('radio', { name: /^Merida/ }).click();
  await settles(async () => (await stored(page)).pieces === 'merida');

  /* ---------- other pages, other sizes ---------- */
  await page.goto(`${HOME}#/crediti`);
  await page.waitForSelector('.credits li');
  check('credits list every piece set', (await page.locator('.credits li').count()) >= 7);
  check('credits name the typeface and the icons', (await page.getByText('Mona Sans').count()) > 0 && (await page.getByText('Phosphor Icons').count()) > 0);
  await page.waitForFunction(() => document.querySelector('.stage').getAnimations().length === 0);
  await sleep(500);
  const credits = await page.evaluate(() => {
    const size = (el) => parseFloat(getComputedStyle(el).fontSize);
    const zone = document.querySelector('.zone.credits');
    return { big: size(zone.querySelector('h2')) / size(document.body), fits: zone.scrollHeight <= zone.clientHeight, links: zone.querySelectorAll('a.quiet').length, old: document.querySelectorAll('.legacy').length };
  });
  check('credits: one large sentence, quiet links, everything on the screen', credits.big > 3 && credits.fits && credits.links === 3, JSON.stringify(credits));
  check('nothing is left of the old look', credits.old === 0 && (await page.evaluate(() => ['--bg', '--panel', '--raised', '--radius', '--fast', '--ease'].filter((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() !== '').join())) === '');
  await page.screenshot({ path: join(SHOTS, 'crediti.png') });

  // The sizes of the layout skill: 21:9, the same with a browser bar, a docked
  // window beside another one, 16:9, laptop, phone. Every screen is measured.
  const measure = () => measureLayout(page);
  const report = (name, w, h, seen) => {
    check(`${name} ${w}×${h}: no horizontal overflow`, !seen.overflow);
    check(`${name} ${w}×${h}: no text below 13px`, seen.small.length === 0, seen.small.join(', '));
    check(`${name} ${w}×${h}: nothing is cut or covers the board`, seen.cut.length === 0 && seen.over === 0 && seen.whole, `${seen.cut.join(', ')} over:${seen.over}`);
    if (w / h > 1.5) check(`${name} ${w}×${h}: the board takes at least 90% of the height`, seen.board >= h * 0.9, `${Math.round(seen.board)}px`);
  };
  const boards = {};
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${HOME}#/gioca`);
    await page.reload();
    await page.waitForSelector('.stage .cb-pc');
    await page.evaluate(() => document.fonts.ready);
    await sleep(500);
    report('choice', w, h, await measure());
    await page.screenshot({ path: join(SHOTS, `gioca-${w}x${h}.png`) });
    await page.getByRole('button', { name: 'Cerca avversario' }).click();
    await sleep(600);
    const game = await measure();
    report('game', w, h, game);
    if (game.columns) check(`game ${w}×${h}: the line of the column crosses no text`, game.columns === 2 && game.crossed.length === 0, game.crossed.join(', '));
    boards[`gioca ${w}x${h}`] = game.board;
    await page.screenshot({ path: join(SHOTS, `partita-${w}x${h}.png`) });

    await page.goto(`${HOME}#/aspetto`);
    await page.waitForSelector('.stage .cb-pc');
    const flown = watchFlight(page, 3200);
    await page.getByRole('button', { name: 'Geniale', exact: true }).click();
    await sleep(3400);
    const flight = await flown;
    // In a column the button is below the board, and pressing it scrolls the board away: there only the flight itself is looked at.
    const column = await page.evaluate(() => document.documentElement.classList.contains('narrow-layout'));
    check(`flight ${w}×${h}: the piece leaves the board and never the window`, flight.big > flight.square * 1.4 && (column || flight.worst <= 8) && flight.left === 0, JSON.stringify(flight));
    const seen = await measure();
    boards[`${w}x${h}`] = seen.board;
    report('aspetto', w, h, seen);
    if (w / h > 2.2) {
      const room = await fits();
      check(`aspetto ${w}×${h}: fits the screen without scrolling`, room.zone && room.page && room.last, JSON.stringify(room));
    }
    await openSearch(page);
    const dialog = await page.evaluate(() => {
      const box = document.querySelector('dialog[open]').getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
    });
    await page.keyboard.press('Escape');
    await page.keyboard.press('?');
    await page.locator('dialog[open] h2').waitFor();
    const list = await page.evaluate(() => {
      const box = document.querySelector('dialog[open]').getBoundingClientRect();
      const small = [...document.querySelectorAll('dialog[open] *')].filter((el) => el.checkVisibility() && el.childElementCount === 0 && el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 13).length;
      return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight && small === 0;
    });
    await page.keyboard.press('Escape');
    check(`${w}×${h}: search and shortcuts stay inside the window`, dialog && list);
    await page.goto(`${HOME}#/crediti`);
    await page.waitForSelector('.credits li');
    await sleep(700);
    report('crediti', w, h, await measure());
    await page.screenshot({ path: join(SHOTS, `crediti-${w}x${h}.png`) });
    await page.goto(`${HOME}#/aspetto`);
    await page.waitForSelector('.stage .cb-pc');
    await sleep(700);
    await page.screenshot({ path: join(SHOTS, `aspetto-${w}x${h}.png`) });
  }
  check('a docked window keeps the board as large', boards['2140x1080'] === boards['2560x1080'] && boards['1720x1080'] === boards['2560x1080'], JSON.stringify(boards));
  check('in Gioca too', boards['gioca 2140x1080'] === boards['gioca 2560x1080'] && boards['gioca 1720x1080'] === boards['gioca 2560x1080']);
  await page.setViewportSize({ width: 2560, height: 1080 });

  /* ---------- diagnostics, two tabs ---------- */
  await page.goto(`${HOME}&fps#/aspetto`);
  await page.waitForSelector('.fps');
  await sleep(1200);
  const hz = await page.locator('.fps dd').first().textContent();
  check('?fps shows the refresh rate', /^[1-9]\d* Hz$/.test(hz ?? ''), hz ?? '');
  await page.screenshot({ path: join(SHOTS, 'fps.png') });

  const other = await context.newPage();
  await other.goto(`${HOME}#/aspetto`);
  await other.getByRole('radio', { name: 'Ardesia' }).click();
  check('a second tab changes the look of the first', await settles(async () => (await boardDark(page)) === '#6c829b' && (await page.getByRole('radio', { name: 'Ardesia', checked: true }).count()) === 1));
  await other.getByRole('radio', { name: 'Verde' }).click();
  await settles(async () => (await boardDark(page)) === '#739552');
  await other.close();

  check('no console errors', problems.length === 0, problems.join(' | '));
  check('no request to other origins', foreign.size === 0, [...foreign].join(', '));
  await context.close();

  /* ---------- short of time ---------- */
  // The page's clock is ours here: eleven minutes of thinking pass in a moment.
  for (const [w, h] of [[2560, 1080], [1720, 1080], [390, 844]]) {
    const late = await browser.newContext({ viewport: { width: w, height: h } });
    const table = await late.newPage();
    await table.clock.install();
    await table.goto(`${HOME}#/gioca`);
    await table.waitForSelector('.stage .cb-pc');
    await pickClock(table, '15+10');
    await table.getByRole('button', { name: 'Cerca avversario' }).click();
    await table.getByRole('timer').first().waitFor();
    const state = () =>
      table.evaluate(() => {
        const rgb = (value) => {
          const probe = document.createElement('i');
          probe.style.color = value;
          document.body.append(probe);
          const out = getComputedStyle(probe).color;
          probe.remove();
          return out;
        };
        const root = getComputedStyle(document.documentElement);
        const mine = document.querySelector('.mine .clock');
        const theirs = document.querySelector('.them .clock');
        const columns = [...document.querySelectorAll('.light .column')];
        return {
          mine: getComputedStyle(mine).color,
          theirs: getComputedStyle(theirs).color,
          amber: rgb(root.getPropertyValue('--amber-text')),
          ink: rgb(root.getPropertyValue('--ink')),
          text: mine.textContent.replace(/\s/g, ''),
          size: parseFloat(getComputedStyle(mine).fontSize) / parseFloat(getComputedStyle(document.body).fontSize),
          low: columns.map((el) => el.classList.contains('low')),
          tone: columns.map((el) => Number(getComputedStyle(el.querySelector('.tone.amber')).opacity) > 0.01),
        };
      });
    await table.clock.fastForward(600_000);
    let seen = await state();
    check(`${w}×${h}: with time to spare the digits are not amber`, seen.mine === seen.ink && seen.text.startsWith('2:'), JSON.stringify(seen));
    await table.clock.fastForward(60_000);
    check(`${w}×${h}: under 10% the digits of my clock turn amber`, await settles(async () => ((seen = await state()), seen.mine === seen.amber && seen.text.startsWith('1:'))), JSON.stringify(seen));
    check(`${w}×${h}: they stay the largest thing on my side`, seen.size >= 3, String(seen.size));
    check(`${w}×${h}: the opponent's clock keeps its colour`, seen.theirs !== seen.amber);
    if (w > 800) check(`${w}×${h}: my column turns amber with them, the other does not`, await settles(async () => ((seen = await state()), seen.low.join() === 'false,true' && seen.tone.join() === 'false,true')), JSON.stringify(seen));
    await sleep(500);
    await table.screenshot({ path: join(SHOTS, `poco-tempo-${w}x${h}.png`) });
    await late.close();
  }

  /* ---------- the flight, with any piece and any move ---------- */
  {
    const bench = await browser.newContext({ viewport: { width: 2560, height: 1080 } });
    const air = await bench.newPage();
    air.on('pageerror', (error) => check(`flight: no error on the page (${error.message})`, false));
    await air.goto(`${HOME}&banco#/aspetto`);
    await air.waitForSelector('.stage .cb-pc');
    await sleep(600);
    const sq = (name) => name.charCodeAt(0) - 97 + 8 * (Number(name[1]) - 1);
    const fly = (fen, from, to, kind, { promotion, flip = false } = {}) =>
      air.evaluate(
        ({ fen, from, to, kind, promotion, flip }) => {
          const board = window.banco;
          board.setOrientation(flip ? 'black' : 'white');
          board.setPosition(fen);
          void board.play({ from, to, promotion }, kind);
          // The position is the new one before anything has moved.
          return { impact: board.impact, moved: board.fen.split(' ')[0] !== fen.split(' ')[0] };
        },
        { fen, from: sq(from), to: sq(to), kind, promotion, flip },
      );
    const FLIGHTS = [
      ['a queen from corner to corner', '6k1/8/8/8/8/8/8/Q3K3 w - - 0 1', 'a1', 'a8', 'brilliant', {}, ['wq', 'a8']],
      ['a knight in the far corner, board turned', '4k3/8/8/8/8/6N1/8/4K3 w - - 0 1', 'g3', 'h1', 'brilliant', { flip: true }, ['wn', 'h1']],
      ['a bishop along the long diagonal, taking', '4k2r/8/8/8/8/8/8/B3K3 w - - 0 1', 'a1', 'h8', 'brilliant', {}, ['wb', 'h8']],
      ['a rook down the edge', '7R/4k3/8/8/8/8/8/4K3 w - - 0 1', 'h8', 'h1', 'great', {}, ['wr', 'h1']],
      ['castling: the king flies, the rook slides', 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1', 'h1', 'great', {}, ['wk', 'g1', 'wr', 'f1']],
      ['a pawn that takes and promotes', '1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a7', 'b8', 'brilliant', { promotion: 'queen' }, ['wq', 'b8']],
      ['en passant: the pawn beside is the one hit', '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5', 'd6', 'brilliant', {}, ['wp', 'd6']],
      ['a black king, board turned', '4k3/8/8/8/8/8/8/4K3 b - - 0 1', 'e8', 'd7', 'great', { flip: true }, ['bk', 'd7']],
      ['mate in the corner', '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1', 'a8', 'mate', {}, ['wr', 'a8']],
    ];
    for (const [name, fen, from, to, kind, options, after] of FLIGHTS) {
      const watching = watchFlight(air, kind === 'mate' ? 4600 : 3300);
      const began = await fly(fen, from, to, kind, options);
      const seen = await watching;
      const pieces = await readPieces(air);
      // On a board turned round a square is seen at the opposite place.
      const seenAt = (square) => (options.flip ? `${'hgfedcba'['abcdefgh'.indexOf(square[0])]}${9 - Number(square[1])}` : square);
      const placed = after.every((code, i) => i % 2 === 1 || has(pieces, code, seenAt(after[i + 1])));
      check(`flight, ${name}: the position changes at once, and the piece takes a while to land`, began.moved && began.impact > 900, JSON.stringify(began));
      check(`flight, ${name}: in the air, inside the window, and nothing is left`, seen.big > seen.square * 1.3 && seen.worst <= 8 && seen.left === 0, JSON.stringify(seen));
      check(`flight, ${name}: the pieces are where the move puts them`, placed, pieces.join(' '));
    }

    // Interrupted at any instant, whatever else happens to the board: the position is right and nothing of the flight stays.
    const whole = '.stage .cb-air, .stage .cb.cb-aloft, .stage .cb-haze, .stage .cb-lift, .stage .cb-ring-out, .stage .cb-glow, .stage .cb-ghost';
    for (const at of [60, 350, 800, 1300, 1650, 1750, 2300]) {
      await fly('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 3', 'f3', 'f7', 'brilliant');
      await sleep(at);
      await air.evaluate(() => window.banco.setPosition('4k3/8/8/8/8/8/8/4K3 w - - 0 1'));
      const state = await air.evaluate((whole) => ({ left: document.querySelectorAll(whole).length, moving: document.querySelector('.stage .cb').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length }), whole);
      check(`flight cut after ${at} ms by a new position: two kings, and nothing of the flight`, (await readPieces(air)).length === 2 && state.left === 0 && state.moving === 0, JSON.stringify(state));
    }
    // The board turned and the window resized while a piece is in the air.
    await fly('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 3', 'f3', 'f7', 'brilliant');
    await sleep(700);
    await air.evaluate(() => window.banco.setOrientation('black'));
    await sleep(120);
    const turned = await air.evaluate((whole) => document.querySelectorAll(whole).length, whole);
    // Seen from the other side f7 is where c2 was.
    check('flight: turning the board in mid-air ends it cleanly, with the queen where she landed', turned === 0 && has(await readPieces(air), 'wq', 'c2'), `${turned} ${(await readPieces(air)).join(' ')}`);
    await air.evaluate(() => window.banco.setOrientation('white'));
    await fly('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 3', 'f3', 'f7', 'brilliant');
    await sleep(600);
    const resized = watchFlight(air, 2600);
    await air.setViewportSize({ width: 1366, height: 650 });
    const small = await resized;
    check('flight: the window resized in mid-air, and the piece lands on a clean board', small.left === 0 && has(await readPieces(air), 'wq', 'f7') && (await air.locator(whole).count()) === 0, JSON.stringify(small));

    // Moves taken back one by one (Rivedi goes back through a game this way): every kind of move, and the same pieces a new position would draw.
    await air.setViewportSize({ width: 2560, height: 1080 });
    const taken = await air.evaluate(async () => {
      const board = window.banco;
      const sq = (name) => 'abcdefgh'.indexOf(name[0]) + 8 * (Number(name[1]) - 1);
      const pieces = () => [...document.querySelectorAll('.stage .cb .cb-pc')].map((el) => `${[...el.classList].find((c) => /^[wb][pnbrqk]$/.test(c))}@${el.style.transform}`).sort().join(' ');
      // En passant, castling on both sides (the king takes its own rook), a capture, a promotion.
      const start = 'r3k2r/1P4pp/8/3pP3/8/2n5/1B4PP/R3K2R w KQkq d6 0 1';
      const moves = [{ from: sq('e5'), to: sq('d6') }, { from: sq('e8'), to: sq('h8') }, { from: sq('b2'), to: sq('c3') }, { from: sq('g7'), to: sq('g6') }, { from: sq('e1'), to: sq('a1') }, { from: sq('a8'), to: sq('d8') }, { from: sq('b7'), to: sq('b8'), promotion: 'queen' }];
      board.setPosition(start);
      const fens = [board.fen];
      const drawn = [pieces()];
      for (const move of moves) {
        board.setPosition(fens.at(-1));
        void board.play(move, 'good');
        fens.push(board.fen);
        board.setPosition(board.fen);
        drawn.push(pieces());
      }
      // Back, each move before the one before it has finished moving.
      const wrong = [];
      const props = new Set();
      for (let i = moves.length; i > 0; i--) {
        board.back(fens[i - 1], moves[i - 1], moves[i - 2], 200);
        if (board.fen !== fens[i - 1]) wrong.push(`fen after taking back move ${i}`);
        for (const a of document.querySelector('.stage .cb').getAnimations({ subtree: true })) for (const frame of a.effect.getKeyframes()) for (const key of Object.keys(frame)) if (!['offset', 'easing', 'composite', 'computedOffset'].includes(key)) props.add(key);
        await new Promise((done) => setTimeout(done, 70));
      }
      await new Promise((done) => setTimeout(done, 500));
      const end = pieces();
      board.lean(true);
      const leant = document.querySelector('.stage .cb').classList.contains('cb-leant');
      board.setPosition(start);
      return { wrong, same: end === drawn[0], count: end.split(' ').length, props: [...props], leant, upright: !document.querySelector('.stage .cb').classList.contains('cb-leant') || (board.lean(false), !document.querySelector('.stage .cb').classList.contains('cb-leant')), left: document.querySelectorAll('.stage .cb-ghost, .stage .cb-moving').length };
    });
    check('moves taken back: a capture, en passant, castling and a promotion come back as they were', taken.wrong.length === 0 && taken.same && taken.left === 0, JSON.stringify(taken));
    check('moves taken back: only transform and opacity move, and the board leans and straightens with a class', taken.props.length > 0 && taken.props.every((prop) => prop === 'transform' || prop === 'opacity') && taken.leant && taken.upright, JSON.stringify(taken.props));
    await bench.close();
  }

  /* ---------- reduced motion ---------- */
  const calm = await browser.newContext({ viewport: { width: 2560, height: 1080 }, reducedMotion: 'reduce' });
  const quiet = await calm.newPage();
  await quiet.goto(`${HOME}#/aspetto`);
  await quiet.waitForSelector('.stage .cb-pc');
  await quiet.getByRole('button', { name: 'Geniale', exact: true }).click();
  await sleep(100);
  const running = await quiet.evaluate(() => document.getAnimations().length);
  check('reduced motion: no animation runs', running === 0, String(running));
  check('reduced motion: the move and its label are there', (await quiet.locator('.stage .cb-tag').count()) === 1 && has(await readPieces(quiet), 'wn', 'b5'));
  check('reduced motion: the app says so', await quiet.getByText('Il sistema chiede meno movimento').isVisible());
  const quietRoom = await quiet.evaluate(() => {
    const on = [...document.querySelectorAll('.light .lamp')].filter((el) => Number(el.style.opacity) > 0);
    return { on: on.length, color: on[0]?.style.getPropertyValue('--c') ?? '', lit: document.documentElement.classList.contains('lit') };
  });
  check('reduced motion: the light takes the colour of the judgement, without a flash', quietRoom.on === 1 && !quietRoom.color.includes('board-dark') && !quietRoom.lit, JSON.stringify(quietRoom));
  // Every place the board is seen in from the key on, frame by frame: with reduced motion there are
  // two, where it was and where it goes, and nothing in between. Read from the frames themselves, so
  // it does not depend on how fast this machine drew the new screen.
  const places = quiet.evaluate(
    () =>
      new Promise((resolve) => {
        const seenPlaces = [];
        const began = performance.now();
        const tick = () => {
          const r = document.querySelector('.stage .cb').getBoundingClientRect();
          const place = [r.x, r.y, r.width].map((n) => Math.round(n)).join(' ');
          if (seenPlaces.at(-1) !== place) seenPlaces.push(place);
          if (performance.now() - began < 900) requestAnimationFrame(tick);
          else resolve(seenPlaces);
        };
        tick();
      }),
  );
  await quiet.keyboard.press('1');
  await quiet.getByRole('button', { name: 'Cerca avversario' }).waitFor();
  const boardPlaces = await places;
  const nothingMoves = await settles(async () => (await quiet.evaluate(() => document.getAnimations().length)) === 0, 2000);
  check('reduced motion: the board is in its new place at once', nothingMoves && boardPlaces.length === 2, boardPlaces.join(' | '));
  await quiet.getByRole('button', { name: 'Cerca avversario' }).click();
  await sleep(300);
  const still = await quiet.evaluate(() => ({ animations: document.getAnimations().length, columns: document.querySelectorAll('.light .column').length }));
  check('reduced motion: the columns of time stand still between seconds', still.animations === 0 && still.columns === 2, JSON.stringify(still));
  await calm.close();
} finally {
  await browser.close();
  server.close();
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
