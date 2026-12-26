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
/** Waits for the board to announce exactly this. */
const says = (page, text) => settles(async () => (await live(page)) === text);
/** Opens the search and waits until its field can be typed in. */
async function openSearch(page) {
  await page.keyboard.press('Control+k');
  await page.locator('dialog[open] input:focus').waitFor();
}
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('scacchi:aspetto') ?? '{}'));
const boardDark = (page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--board-dark').trim());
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
const browser = await chromium.launch({
  env: Object.fromEntries(Object.entries(process.env).filter(([name]) => !/proxy/i.test(name))),
  args: ['--no-proxy-server'],
});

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
  check('the bar lists the six sections', (await links.allTextContents()).map((t) => t.trim()).join() === 'Gioca,Rivedi,Allenati,Aperture,Osserva,Aspetto');
  check('sections not built yet are switched off', (await page.locator('nav [aria-disabled=true]').allTextContents()).map((t) => t.trim()).join() === 'Rivedi,Allenati,Aperture,Osserva');
  check('the whole app uses Mona Sans', await page.evaluate(() => document.fonts.check('16px "Mona Sans"') && getComputedStyle(document.body).fontFamily.includes('Mona Sans')));
  await page.screenshot({ path: join(SHOTS, 'gioca.png') });

  await page.keyboard.press('2');
  await sleep(200);
  check('the key of a switched-off section does nothing', page.url() === HOME || page.url().endsWith('#/gioca'), page.url());
  await page.goto(`${HOME}#/rivedi`);
  check('the address of a switched-off section leads to Gioca', await settles(async () => (await page.locator('nav a[aria-current=page]').textContent())?.trim() === 'Gioca' && (await page.locator('main h2').count()) === 2));
  check('no page of things to come', (await page.getByText(/Arriva con la fase/).count()) === 0);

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
  check('two questions, no title repeating the section', (await page.locator('main h2').allTextContents()).join('|') === 'Quanto tempo hai?|Contro chi?');
  const times = page.getByRole('radiogroup', { name: 'Quanto tempo hai?' }).getByRole('radio');
  check('five time controls, one chosen', (await times.count()) === 5 && (await page.getByRole('radio', { name: /15\+10/, checked: true }).count()) === 1);
  await page.getByRole('radio', { name: /30\+20/ }).click();
  check('a click chooses a time', await settles(async () => (await page.getByRole('radio', { checked: true, name: /30\+20/ }).count()) === 1));
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  check('arrows move the choice and the focus', await settles(() => page.evaluate(() => document.activeElement?.getAttribute('aria-checked') === 'true' && document.activeElement.textContent.includes('15+10'))));
  const digits = await page.evaluate(() => {
    const size = (el) => parseFloat(getComputedStyle(el).fontSize);
    const strong = document.querySelector('.times [aria-checked=true] strong');
    return { big: size(strong), body: size(document.body), stretch: getComputedStyle(strong).fontStretch };
  });
  check('time controls are the largest thing, in wide type', digits.big > digits.body * 4 && digits.stretch === '125%', JSON.stringify(digits));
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
  check('demo: the main action starts the example game', (await page.locator('.moves b').count()) === 16 && (await page.getByRole('timer').count()) === 2);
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
  await clickMove(page, 'a2', 'a3');
  await sleep(200);
  check('I cannot move out of turn', has(await readPieces(page), 'wp', 'a2'));
  check('the demo opponent answers', await settles(async () => has(await readPieces(page), 'bp', 'b5') && (await page.locator('.moves b').count()) === 18, 6000));
  await note();
  check('live game: still no judgement, still no lamp', (await page.locator('.stage .cb-tag').count()) === 0 && (await lampsLit()) === 0);

  // The game is still there after a visit to another section, on the same board.
  await page.keyboard.press('6');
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
  check('the game is still there on the way back', await settles(async () => (await page.locator('.moves b').count()) === 18 && has(await readPieces(page), 'bp', 'b5')));
  await page.waitForFunction(() => document.querySelector('.stage').getAnimations().length === 0);
  await note();

  await page.getByRole('button', { name: 'Patta' }).click();
  check('the demo opponent refuses a draw, and says so', await settles(() => page.getByText('rifiuta la patta').isVisible()));
  await page.getByRole('button', { name: 'Abbandona' }).click();
  check('resigning asks first', await settles(async () => (await page.locator('.moves b').count()) === 18 && (await page.getByRole('button', { name: 'Confermi? Abbandona' }).count()) === 1));
  await page.getByRole('button', { name: 'Confermi? Abbandona' }).click();
  check('the game ends with a result in words', await settles(async () => (await page.getByText('Hai perso').isVisible()) && (await page.getByText('Hai abbandonato').isVisible())));
  check('after the game no clock runs', await settles(async () => ((cols = await columns()), !cols[0].running && !cols[1].running)));
  await page.screenshot({ path: join(SHOTS, 'gioca-fine.png') });
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  check('Nuova partita goes back to the choice', await settles(async () => (await times.count()) === 5 && (await readPieces(page)).length === 32));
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
  check('Aspetto: no title repeating the section, no grey rows of buttons', (await page.locator('main h2').allTextContents()).join('|') === 'Scacchiera|Pezzi|Effetti delle mosse' && (await page.locator('.zone.aspetto .b').count()) === 0);
  const samples = await page.evaluate(() => {
    const groups = [...document.querySelectorAll('.zone.aspetto [role=radiogroup]')].slice(0, 2);
    const zone = document.querySelector('.zone.aspetto').getBoundingClientRect();
    return groups.map((g) => ({ n: g.querySelectorAll('[role=radio]').length, checked: g.querySelector('[aria-checked=true]')?.textContent.trim(), share: g.getBoundingClientRect().height / zone.height }));
  });
  check('Aspetto: boards and pieces are large samples, one chosen each', samples[0].n === 5 && samples[0].checked === 'Verde' && samples[1].n === 4 && samples[1].checked === 'Merida' && samples[0].share > 0.18 && samples[1].share > 0.18, JSON.stringify(samples));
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
  // After 10. Nxb5 five pieces have been captured.
  check('preview shows the demo position', (await readPieces(page)).length === 27);
  for (const kind of KINDS) {
    await page.getByRole('button', { name: kind, exact: true }).click();
    const seen = new Set();
    const room = {};
    let peak = 0;
    const started = Date.now();
    for (const at of [60, 260, 520, 800, 1100, 1500, 2100, 2800]) {
      await sleep(Math.max(0, at - (Date.now() - started)));
      room[at] = await lampsNow();
      for (const p of await animatedProps(page)) seen.add(p);
      peak = Math.max(peak, await page.evaluate(() => document.getAnimations().length));
      if ([260, 1100, 2100].includes(at)) await page.screenshot({ path: join(SHOTS, `fx-${kind.replace(/ /g, '-')}-${at}.png`) });
    }
    const bad = [...seen].filter((p) => !ALLOWED_PROPS.has(p));
    check(`${kind}: animations run`, peak > 0);
    check(`${kind}: only transform and opacity`, bad.length === 0, bad.join(', '));
    check(`${kind}: label is on the board`, (await page.locator('.stage .cb-tag').count()) === 1);
    if (kind === 'Geniale') {
      const color = (at) => room[at].color.includes('k-brilliant') || room[at].color === room[at].brilliant;
      check('Geniale: the room goes dark while the piece hangs', room[260].on === 0 && room[520].on === 0 && !room[520].lit, JSON.stringify(room[520]));
      check('Geniale: the room lights up in its colour when the piece lands', room[1100].on === 1 && color(1100) && room[1100].lit && room[1100].strength > ambient.strength, JSON.stringify(room[1100]));
      check('Geniale: then the light settles, lower', room[2100].on === 1 && color(2100) && !room[2100].lit && room[2100].strength < room[1100].strength, JSON.stringify(room[2100]));
    } else {
      check(`${kind}: the room takes the colour of the judgement at once`, room[260].on === 1 && room[260].lit && !room[260].color.includes('board-dark'), JSON.stringify(room[260]));
    }
    await sleep(2600);
    if (kind === 'Geniale') check('Geniale: afterwards the light of the squares is back', await settles(async () => (await lampsNow()).color.includes('board-dark')));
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
  const cut = await lampsNow();
  check('interrupting an effect puts the light of the squares back', cut.on === 1 && cut.color.includes('board-dark') && !cut.lit, JSON.stringify(cut));
  check('the effect is gone', (await page.locator('.stage .cb-veil').count()) === 0);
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
  check('dragged piece follows the pointer', held === `translate(${there.x - here.x}px, ${there.y - here.y}px) scale(1.1)`, held);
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
  await page.locator('.stage .cb').focus();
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
  await page.getByRole('radio', { name: 'Noce' }).click();
  await sleep(120);
  for (const p of await animatedProps(page)) controls.add(p);
  check('a click on a sample changes the board at once', await settles(async () => (await boardDark(page)) === '#b58863' && (await page.getByRole('radio', { name: 'Noce', checked: true }).count()) === 1));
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
  await page.getByRole('radio', { name: 'Noce' }).click();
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
  check('and the samples show them', await settles(async () => (await page.getByRole('radio', { name: 'Noce', checked: true }).count()) === 1 && (await page.getByRole('radio', { name: 'Kosal', checked: true }).count()) === 1 && (await page.getByRole('switch', { name: 'Coordinate' }).getAttribute('aria-checked')) === 'false'));

  check('nothing to save until the link changes', (await page.getByRole('button', { name: 'Salva' }).count()) === 0);
  await page.locator('input[type=url]').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Salva' }).click();
  check('a link that is not https is refused', await settles(() => page.getByRole('alert').isVisible()));
  await page.locator('input[type=url]').fill('https://example.com/playlist');
  await page.keyboard.press('Enter');
  check('a saved link adds the music command to the menu', await settles(() => page.locator('nav').getByRole('button', { name: 'Apri la mia musica' }).isVisible()));
  check('and beside the field, with nothing left to save', await settles(async () => (await page.locator('.zone.aspetto').getByRole('button', { name: 'Apri la mia musica' }).isVisible()) && (await page.getByRole('button', { name: 'Salva' }).count()) === 0 && (await page.getByRole('alert').count()) === 0));
  const stillFits = await fits();
  check('Aspetto still fits with a link saved', stillFits.zone && stillFits.page && stillFits.last, JSON.stringify(stillFits));

  await page.evaluate(() => document.activeElement?.blur());
  await openSearch(page);
  await page.keyboard.type('sobrie');
  await page.locator('dialog[open] [role=option][aria-selected=true]').filter({ hasText: 'sobrie' }).waitFor();
  await page.keyboard.press('Enter');
  check('Ctrl+K changes a preference', await settles(async () => (await stored(page)).motion === 'sobria' && (await page.getByRole('radio', { name: 'Sobrie', checked: true }).count()) === 1));
  await page.getByRole('button', { name: 'Torna ai valori iniziali' }).click();
  check('back to defaults', await settles(async () => (await boardDark(page)) === '#739552' && (await stored(page)).pieces === 'merida' && (await page.getByRole('radio', { name: 'Piene', checked: true }).count()) === 1 ));
  // The music link is not part of the look: it stays.
  check('the music link is kept', (await page.locator('.zone.aspetto input[type=url]').inputValue()) === 'https://example.com/playlist');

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
  const measure = () =>
    page.evaluate(() => {
      const small = new Set();
      const cut = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const el = node.parentElement;
        const text = node.textContent.trim();
        if (!text || !el?.checkVisibility() || el.closest('.cb, .sr-only, .skip')) continue;
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size < 13) small.add(`${text.slice(0, 20)} (${size}px)`);
        // Text beside the board must stay whole: inside the window and inside its zone.
        const zone = el.closest('.zone');
        if (!zone || el.closest('.moves')) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const box = range.getBoundingClientRect();
        const room = zone.getBoundingClientRect();
        if (box.left < room.left - 1 || box.right > Math.min(room.right, innerWidth) + 1) cut.add(text.slice(0, 20));
        // Nor may it spill out of its own box, over its neighbour.
        // (The cells of a clock are narrower than the advance of a wide zero on
        // purpose: only the empty sides of the digits overlap.)
        if (!el.closest('.clock') && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) cut.add(`${text.slice(0, 20)} (spills)`);
      }
      const board = document.querySelector('.stage .cb').getBoundingClientRect();
      const over = [...document.querySelectorAll('.zone')].filter((zone) => {
        const box = zone.getBoundingClientRect();
        return !document.documentElement.classList.contains('narrow-layout') && box.left < board.right - 1 && box.right > board.left + 1;
      }).length;
      // The line on top of a column of time: no text may stand at its height
      // anywhere along the way down, so no text may share its span at all.
      const crossed = new Set();
      for (const column of document.querySelectorAll('.light .column')) {
        if (!column.checkVisibility()) continue;
        const level = column.querySelector('.level');
        const box = column.getBoundingClientRect();
        const long = parseFloat(getComputedStyle(level, '::after').width);
        const [from, to] = column.classList.contains('left') ? [box.right - long, box.right] : [box.left, box.left + long];
        const texts = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
        for (let node = texts.nextNode(); node; node = texts.nextNode()) {
          if (!node.textContent.trim() || !node.parentElement?.checkVisibility() || node.parentElement.closest('.cb, .sr-only')) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            if (rect.width > 0 && rect.left < to - 0.5 && rect.right > from + 0.5) crossed.add(node.textContent.trim().slice(0, 20));
          }
        }
        if (!(long > 4)) crossed.add('no line');
      }
      return {
        crossed: [...crossed],
        columns: [...document.querySelectorAll('.light .column')].filter((el) => el.checkVisibility()).length,
        overflow: document.documentElement.scrollWidth > innerWidth,
        board: board.width,
        whole: board.left >= 0 && board.right <= innerWidth && (board.top >= 0 || scrollY > 0),
        small: [...small],
        cut: [...cut],
        over,
      };
    });
  const report = (name, w, h, seen) => {
    check(`${name} ${w}×${h}: no horizontal overflow`, !seen.overflow);
    check(`${name} ${w}×${h}: no text below 13px`, seen.small.length === 0, seen.small.join(', '));
    check(`${name} ${w}×${h}: nothing is cut or covers the board`, seen.cut.length === 0 && seen.over === 0 && seen.whole, `${seen.cut.join(', ')} over:${seen.over}`);
    if (w / h > 1.5) check(`${name} ${w}×${h}: the board takes at least 90% of the height`, seen.board >= h * 0.9, `${Math.round(seen.board)}px`);
  };
  const boards = {};
  for (const [w, h] of [[2560, 1080], [3440, 1440], [2560, 960], [3440, 1320], [2140, 1080], [1720, 1080], [2290, 1440], [1920, 1080], [1366, 768], [1280, 1080], [800, 900], [390, 844]]) {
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
    await page.getByRole('button', { name: 'Geniale', exact: true }).click();
    await sleep(3400);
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
  await quiet.keyboard.press('1');
  await quiet.getByRole('button', { name: 'Cerca avversario' }).waitFor();
  await sleep(60);
  check('reduced motion: the board is in its new place at once', (await quiet.evaluate(() => document.getAnimations().length)) === 0);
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
