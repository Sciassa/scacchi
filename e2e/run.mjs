/**
 * End-to-end check of the built app, in a real browser at 2560×1080.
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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(ROOT, 'e2e', 'shots');
const PORT = 4174;
const BASE = `http://localhost:${PORT}/scacchi/`;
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
const animatedProps = (page) =>
  page.evaluate(() => {
    const out = new Set();
    for (const a of document.getAnimations()) {
      for (const frame of a.effect?.getKeyframes?.() ?? []) {
        for (const key of Object.keys(frame)) {
          if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key)) out.add(key);
        }
      }
    }
    return [...out];
  });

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
const browser = await chromium.launch();

try {
  const context = await browser.newContext({ viewport: { width: 2560, height: 1080 } });
  const page = await context.newPage();
  const problems = [];
  const foreign = new Set();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (!['data:', 'blob:'].includes(url.protocol) && url.origin !== new URL(BASE).origin) foreign.add(url.origin);
  });

  /* ---------- shell ---------- */
  await page.goto(BASE);
  await page.waitForSelector('nav a');
  check('opens on Gioca', (await page.locator('nav a[aria-current=page]').textContent())?.trim() === 'Gioca');
  check('menu lists the six sections', (await page.locator('nav a').allTextContents()).map((t) => t.trim()).join() === 'Gioca,Rivedi,Allenati,Aperture,Osserva,Aspetto');
  await page.screenshot({ path: join(SHOTS, 'gioca.png') });

  await page.keyboard.press('2');
  check('key 2 opens Rivedi', page.url().endsWith('#/rivedi'));
  await page.keyboard.press('?');
  check('? opens the shortcut list', await page.locator('dialog[open] h2').filter({ hasText: 'Scorciatoie' }).isVisible());
  await page.screenshot({ path: join(SHOTS, 'scorciatoie.png') });
  await page.keyboard.press('Escape');
  check('Esc closes it', (await page.locator('dialog[open]').count()) === 0);
  await page.keyboard.press('?');
  await page.getByRole('button', { name: 'Chiudi' }).click();
  check('the Chiudi button closes it too', (await page.locator('dialog[open]').count()) === 0);

  await page.keyboard.press('Control+k');
  await page.keyboard.type('aspetto');
  await page.screenshot({ path: join(SHOTS, 'cerca.png') });
  await page.keyboard.press('Enter');
  check('Ctrl+K reaches Aspetto', page.url().endsWith('#/aspetto'));
  await page.waitForSelector('.stage .cb-pc');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(SHOTS, 'aspetto.png') });

  /* ---------- effects ---------- */
  // After 10. Nxb5 five pieces have been captured.
  check('preview shows the demo position', (await readPieces(page)).length === 27);
  for (const kind of KINDS) {
    await page.getByRole('button', { name: kind, exact: true }).click();
    const seen = new Set();
    let peak = 0;
    const started = Date.now();
    for (const at of [60, 260, 520, 800, 1100, 1500, 2100, 2800]) {
      await sleep(Math.max(0, at - (Date.now() - started)));
      for (const p of await animatedProps(page)) seen.add(p);
      peak = Math.max(peak, await page.evaluate(() => document.getAnimations().length));
      if ([260, 1100, 2100].includes(at)) await page.screenshot({ path: join(SHOTS, `fx-${kind.replace(/ /g, '-')}-${at}.png`) });
    }
    const bad = [...seen].filter((p) => !ALLOWED_PROPS.has(p));
    check(`${kind}: animations run`, peak > 0);
    check(`${kind}: only transform and opacity`, bad.length === 0, bad.join(', '));
    check(`${kind}: label is on the board`, (await page.locator('.stage .cb-tag').count()) === 1);
    await sleep(2600);
    check(`${kind}: nothing left behind`, (await page.locator('.stage .cb-veil, .stage .cb-ghost, .stage .cb-line, .stage .cb-crack').count()) === 0);
  }
  check('checkmate is announced', (await live(page))?.includes('scacco matto') ?? false, await live(page));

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
  check('interrupted effects leave a clean board', (await page.locator('.stage .cb-veil, .stage .cb-ghost').count()) === 0);
  // The demo game ends with twenty pieces on the board.
  check('interrupted effects keep the right pieces', (await readPieces(page)).length === 20, String((await readPieces(page)).length));

  // A move made while an effect is still running wins at once.
  await page.getByRole('button', { name: 'Geniale', exact: true }).click();
  await sleep(450);
  await clickMove(page, 'a7', 'a6');
  await sleep(120);
  check('a move during an effect is applied at once', has(await readPieces(page), 'bp', 'a6'));
  check('the effect is gone', (await page.locator('.stage .cb-veil').count()) === 0);
  check('lifted piece is back in its layer', (await page.locator('.stage .cb-top .cb-pc').count()) === 0);
  await sleep(800);
  // stop() cancels from the board's own list: nothing may escape it.
  const leftovers = await page.evaluate(() => document.querySelector('.stage .cb').getAnimations({ subtree: true }).length);
  check('no animation survives an interruption', leftovers === 0, String(leftovers));
  check('the board gives its layer back', (await page.evaluate(() => document.querySelector('.stage .cb-tilt').style.willChange)) === '');

  /* ---------- moving ---------- */
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  check('starting position has 32 pieces', (await readPieces(page)).length === 32);

  await drag(page, 'e2', 'e4', { hold: true });
  const held = await page.evaluate(() => document.querySelector('.cb-drag')?.style.transform ?? '');
  const there = await point(page, 'e4');
  const here = await point(page, 'e2');
  check('dragged piece follows the pointer', held === `translate(${there.x - here.x}px, ${there.y - here.y}px) scale(1.1)`, held);
  await page.mouse.up();
  check('drop plays the move', has(await readPieces(page), 'wp', 'e4'));
  check('move is announced in Italian', (await live(page)) === 'Bianco: pedone e4', await live(page));

  const g8 = await point(page, 'g8');
  await page.mouse.click(g8.x, g8.y);
  check('selecting a piece shows its squares', (await page.locator('.stage .cb-sq.dot').count()) === 2);
  const f6 = await point(page, 'f6');
  await page.mouse.click(f6.x, f6.y);
  await sleep(350);
  check('click then click plays the move', has(await readPieces(page), 'bn', 'f6'));

  await drag(page, 'd2', 'd5');
  await sleep(250);
  check('an illegal drop puts the piece back', has(await readPieces(page), 'wp', 'd2') && !has(await readPieces(page), 'wp', 'd5'));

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
  check('castling is announced', (await live(page)) === 'Bianco: arrocco corto', await live(page));

  // promotion, with the picker
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  for (const [a, b] of [['h2', 'h4'], ['g7', 'g5'], ['h4', 'g5'], ['h7', 'h6'], ['g5', 'h6'], ['f8', 'g7'], ['h6', 'g7'], ['g8', 'f6']]) {
    await clickMove(page, a, b);
    await sleep(60);
  }
  await clickMove(page, 'g7', 'h8');
  await sleep(200);
  check('promotion opens the picker', (await page.locator('.cb-promo button').count()) === 4);
  await page.screenshot({ path: join(SHOTS, 'promozione.png') });
  await page.keyboard.press('Escape');
  check('Esc cancels the promotion', (await page.locator('.cb-promo').count()) === 0 && has(await readPieces(page), 'wp', 'g7'));
  await clickMove(page, 'g7', 'h8');
  await page.getByRole('button', { name: 'Torre', exact: true }).click();
  await sleep(60);
  check('the pawn travels as a pawn', (await page.locator('.stage .cb-pc.wp.cb-ghost').count()) === 1);
  const promoProps = (await animatedProps(page)).filter((p) => !ALLOWED_PROPS.has(p));
  check('promotion: only transform and opacity', promoProps.length === 0, promoProps.join(', '));
  await sleep(700);
  check('promotion: nothing left behind', (await page.locator('.stage .cb-ghost').count()) === 0);
  check('focus goes back to the board after the picker', await page.evaluate(() => document.activeElement?.classList.contains('cb') ?? false));
  now = await readPieces(page);
  check('the chosen piece appears', has(now, 'wr', 'h8') && !has(now, 'wp', 'g7'));
  check('promotion is announced', (await live(page))?.includes('promuove a torre') ?? false, await live(page));

  // keyboard: the cursor starts on e2
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  await page.locator('.stage .cb').focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  check('arrows read the square under the cursor', (await live(page)) === 'e2, pedone bianco', await live(page));
  await page.keyboard.press('Enter');
  check('Enter picks the piece up', (await page.locator('.stage .cb-sq.dot').count()) === 2 && ((await live(page))?.includes('in mano, 2 mosse') ?? false), await live(page));
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  check('a reachable square says so', (await live(page)) === 'e4, vuota. Qui puoi muovere', await live(page));
  await page.keyboard.press('Enter');
  await sleep(350);
  check('Enter plays the move from the keyboard', has(await readPieces(page), 'wp', 'e4'));
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  check('Esc lets the piece go', (await page.locator('.stage .cb-sq.dot').count()) === 0 && (await live(page)) === 'Pezzo lasciato', await live(page));
  await page.screenshot({ path: join(SHOTS, 'tastiera.png') });

  // flipped board
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  await page.getByRole('button', { name: 'Gira la scacchiera' }).click();
  check('flipping puts a1 top right', (await readPieces(page)).includes('wr@7,0'));
  await clickMove(page, 'e2', 'e4', true);
  await sleep(350);
  check('moves work on the flipped board', (await readPieces(page)).includes('wp@3,3'));
  await page.screenshot({ path: join(SHOTS, 'girata.png') });
  await page.getByRole('button', { name: 'Gira la scacchiera' }).click();

  /* ---------- preferences ---------- */
  await page.getByRole('button', { name: 'Noce' }).click();
  await page.getByRole('button', { name: 'Kosal' }).click();
  await page.getByRole('button', { name: 'Coordinate' }).click();
  await page.screenshot({ path: join(SHOTS, 'aspetto-noce-kosal.png') });
  await page.reload();
  await page.waitForSelector('.stage .cb-pc');
  const look = await page.evaluate(() => ({
    dark: getComputedStyle(document.documentElement).getPropertyValue('--board-dark').trim(),
    coords: document.documentElement.classList.contains('no-coords'),
    pieces: JSON.parse(localStorage.getItem('scacchi:aspetto') ?? '{}').pieces,
  }));
  check('preferences survive a reload', look.dark === '#b58863' && look.coords && look.pieces === 'kosal', JSON.stringify(look));

  await page.locator('input[type=url]').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Salva' }).click();
  check('a link that is not https is refused', await page.getByRole('alert').isVisible());
  await page.locator('input[type=url]').fill('https://example.com/playlist');
  await page.getByRole('button', { name: 'Salva' }).click();
  check('a saved link adds the music command to the menu', await page.locator('nav').getByRole('button', { name: 'Apri la mia musica' }).isVisible());

  await page.keyboard.press('Escape');
  await page.locator('h1').click();
  await page.keyboard.press('Control+k');
  await page.keyboard.type('sobrie');
  await page.keyboard.press('Enter');
  check('Ctrl+K changes a preference', (await page.evaluate(() => JSON.parse(localStorage.getItem('scacchi:aspetto') ?? '{}').motion)) === 'sobria');
  await page.getByRole('button', { name: 'Torna ai valori iniziali' }).click();
  check('back to defaults', (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--board-dark').trim())) === '#739552');

  /* ---------- other pages, other sizes ---------- */
  await page.goto(`${BASE}#/crediti`);
  await page.waitForSelector('h1');
  check('credits list every piece set', (await page.locator('li').count()) >= 7);
  await page.screenshot({ path: join(SHOTS, 'crediti.png') });

  // The sizes of the layout skill: 21:9, the same with a browser bar, a docked
  // window beside another one, 16:9, laptop, phone.
  const boards = {};
  for (const [w, h] of [[2560, 1080], [3440, 1440], [2560, 960], [3440, 1320], [2140, 1080], [1720, 1080], [2290, 1440], [1920, 1080], [1366, 768], [1280, 1080], [800, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}#/aspetto`);
    await page.waitForSelector('.stage .cb-pc');
    await page.getByRole('button', { name: 'Geniale', exact: true }).click();
    await sleep(3400);
    const seen = await page.evaluate(() => {
      const small = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const el = node.parentElement;
        if (!node.textContent.trim() || !el?.checkVisibility() || el.closest('.cb-live, .sr-only, .skip')) continue;
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size < 13) small.add(`${node.textContent.trim().slice(0, 20)} (${size}px)`);
      }
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        board: document.querySelector('.stage .cb').getBoundingClientRect().width,
        small: [...small],
      };
    });
    boards[`${w}x${h}`] = seen.board;
    check(`${w}×${h}: no horizontal overflow`, !seen.overflow);
    check(`${w}×${h}: no text below 13px`, seen.small.length === 0, seen.small.join(', '));
    if (w / h > 1.5) check(`${w}×${h}: the board takes at least 90% of the height`, seen.board >= h * 0.9, `${Math.round(seen.board)}px`);
    await page.screenshot({ path: join(SHOTS, `aspetto-${w}x${h}.png`) });
  }
  check('a docked window keeps the board as large', boards['2140x1080'] === boards['2560x1080'] && boards['1720x1080'] === boards['2560x1080'], JSON.stringify(boards));
  await page.setViewportSize({ width: 2560, height: 1080 });

  /* ---------- diagnostics, two tabs ---------- */
  await page.goto(`${BASE}?fps#/aspetto`);
  await page.waitForSelector('.fps');
  await sleep(1200);
  const hz = await page.locator('.fps dd').first().textContent();
  check('?fps shows the refresh rate', /^[1-9]\d* Hz$/.test(hz ?? ''), hz ?? '');
  await page.screenshot({ path: join(SHOTS, 'fps.png') });

  const other = await context.newPage();
  await other.goto(`${BASE}#/aspetto`);
  await other.getByRole('button', { name: 'Ardesia' }).click();
  await sleep(200);
  check('a second tab changes the look of the first', (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--board-dark').trim())) === '#6c829b');
  await other.getByRole('button', { name: 'Verde' }).click();
  await other.close();

  check('no console errors', problems.length === 0, problems.join(' | '));
  check('no request to other origins', foreign.size === 0, [...foreign].join(', '));
  await context.close();

  /* ---------- reduced motion ---------- */
  const calm = await browser.newContext({ viewport: { width: 2560, height: 1080 }, reducedMotion: 'reduce' });
  const quiet = await calm.newPage();
  await quiet.goto(`${BASE}#/aspetto`);
  await quiet.waitForSelector('.stage .cb-pc');
  await quiet.getByRole('button', { name: 'Geniale', exact: true }).click();
  await sleep(100);
  const running = await quiet.evaluate(() => document.getAnimations().length);
  check('reduced motion: no animation runs', running === 0, String(running));
  check('reduced motion: the move and its label are there', (await quiet.locator('.stage .cb-tag').count()) === 1 && has(await readPieces(quiet), 'wn', 'b5'));
  check('reduced motion: the app says so', await quiet.getByText('Il sistema chiede meno movimento').isVisible());
  await calm.close();
} finally {
  await browser.close();
  server.close();
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
