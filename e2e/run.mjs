/**
 * End-to-end check of the built app, in a real browser at 2560×1080.
 *
 *   npm run build && npm run e2e
 *
 * It starts `vite preview` itself. Screenshots go to e2e/shots (not committed).
 * Exits with a non-zero code when a check fails.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = join(ROOT, 'e2e', 'shots');
const PORT = 4174;
const BASE = `http://localhost:${PORT}/`;
const ALLOWED_PROPS = new Set(['transform', 'opacity']);
const KINDS = ['Geniale', 'Grande mossa', 'La migliore', 'Imprecisione', 'Errore', 'Errore grave', 'Scacco matto'];

mkdirSync(SHOTS, { recursive: true });

let failures = 0;
function check(name, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `: ${detail}`}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startPreview() {
  // Started with node directly, so that killing it leaves no orphan behind.
  const vite = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const server = spawn(process.execPath, [vite, 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT });
  let log = '';
  server.stdout.on('data', (d) => (log += d));
  server.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 80 && server.exitCode === null; i++) {
    try {
      if ((await fetch(BASE)).ok) return server;
    } catch {
      await sleep(100);
    }
  }
  server.kill();
  throw new Error(`vite preview did not start (run \`npm run build\` first).\n${log}`);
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

const server = await startPreview();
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

  /* ---------- moving ---------- */
  await page.getByRole('button', { name: 'Posizione iniziale' }).click();
  check('starting position has 32 pieces', (await readPieces(page)).length === 32);

  await drag(page, 'e2', 'e4', { hold: true });
  const held = await page.evaluate(() => document.querySelector('.cb-drag')?.style.transform ?? '');
  check('dragged piece follows the pointer', /translate\(.*px.*px\) scale\(1\.1\)/.test(held), held);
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
  await sleep(500);
  now = await readPieces(page);
  check('the chosen piece appears', has(now, 'wr', 'h8') && !has(now, 'wp', 'g7'));
  check('promotion is announced', (await live(page))?.includes('promuove a torre') ?? false, await live(page));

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

  for (const [w, h] of [[1920, 1080], [1280, 1080], [1440, 900], [700, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}#/aspetto`);
    await page.waitForSelector('.stage .cb-pc');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    check(`${w}×${h}: no horizontal overflow`, !overflow);
    await page.screenshot({ path: join(SHOTS, `aspetto-${w}x${h}.png`) });
  }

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
  server.kill();
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
