/**
 * What the browser checks against the fake Lichess share: the static server
 * of the build, the browser that believes lichess.org is here, and the
 * small tools to wait for the app instead of guessing its timing.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SHOTS = join(ROOT, 'e2e', 'shots');
const DIST = join(ROOT, 'dist');

mkdirSync(SHOTS, { recursive: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
export function check(name, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `: ${detail}`}`);
  return ok;
}
export const failed = () => failures;

/** Waits until the probe holds, for at most `ms`, and says whether it did. */
export async function settles(probe, ms = 4000) {
  const deadline = Date.now() + ms;
  for (;;) {
    let held = false;
    try {
      held = Boolean(await probe());
    } catch {
      // The page was between two states.
    }
    if (held || Date.now() > deadline) return held;
    await sleep(25);
  }
}

/** «Esci da Lichess» in my own page, opened from my name in the bar. The first press only asks. */
export async function leaveButton(page) {
  const button = page.locator('dialog.profile [data-leave]');
  if (!(await button.isVisible().catch(() => false))) await page.locator('nav .account').click();
  await button.waitFor({ timeout: 8000 });
  return button;
}

/** Leaves Lichess from this browser: my page, then «Esci da Lichess» twice. */
export async function leaveLichess(page) {
  const button = await leaveButton(page);
  await button.click();
  await settles(async () => (await button.innerText()).trim() === 'Esci davvero?');
  await button.click();
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
};

/**
 * Serves dist/ under /scacchi/ and nothing else, like GitHub Pages does.
 *
 * `app.hits` lists what was asked for, in order. `app.slow = /…/` makes the
 * files whose path matches arrive a megabyte every 60 ms (the complete
 * engine, 99 MB, then takes six seconds: time to see its download and to
 * cut it); `app.cut` counts those the browser gave up before the end.
 * `app.refuse = /…/` answers 503 to them.
 */
export function startApp(port) {
  const base = `http://localhost:${port}/scacchi/`;
  const app = { base, hits: [], slow: null, refuse: null, cut: 0, close: () => new Promise((r) => server.close(r)) };
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, base).pathname);
    const inside = path.startsWith('/scacchi/') ? path.slice('/scacchi/'.length) || 'index.html' : null;
    const file = inside === null ? null : normalize(join(DIST, inside));
    app.hits.push(path);
    try {
      if (!file || !file.startsWith(DIST + sep)) throw new Error('outside');
      if (app.refuse?.test(path)) return void res.writeHead(503).end('Unavailable');
      const body = readFileSync(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': body.length });
      if (!app.slow?.test(path)) return void res.end(body);
      let sent = 0;
      const more = () => {
        if (res.destroyed) return;
        const piece = body.subarray(sent, sent + 1_000_000);
        sent += piece.length;
        if (sent >= body.length) return void res.end(piece);
        res.write(piece);
        setTimeout(more, 60);
      };
      res.on('close', () => {
        if (sent < body.length) app.cut++;
      });
      more();
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  return new Promise((resolve) => server.listen(port, () => resolve(app)));
}

/**
 * A Chromium for which lichess.org is the fake server. No proxy: a proxy
 * would resolve the name itself and reach the real site. Nothing here may
 * leave this machine.
 */
export async function launch(fake) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/proxy/i.test(name)));
  const browser = await chromium.launch({
    env,
    args: ['--no-proxy-server', `--host-resolver-rules=MAP lichess.org 127.0.0.1:${fake.port}, MAP explorer.lichess.org 127.0.0.1:${fake.port}, MAP tablebase.lichess.org 127.0.0.1:${fake.port}, MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1`],
  });
  return quietly(browser);
}

/**
 * In the tests the switch «Analizza le partite vecchie» starts off: with it
 * on, twenty seconds without a gesture start an analysis that no test asked
 * for, and every count of engines and every measure of time would depend on
 * it. The test of that switch turns it on, like a person would.
 *
 * For the same reason they start with the light edition of Stockfish: the
 * complete one is 99 MB, downloaded by itself as soon as an engine may
 * exist, and from then on it would analyse in place of the other. The tests
 * of the complete edition choose it (`EDITION=full node e2e/motore.mjs`).
 */
/** The edition of Stockfish the tests run with: the light one, unless `EDITION=full`. */
export const EDITION = process.env.EDITION === 'full' ? 'full' : 'lite';

export function quietly(browser) {
  const make = browser.newContext.bind(browser);
  browser.newContext = async (options) => {
    const context = await make(options);
    await context.addInitScript((edition) => {
      try {
        if (localStorage.getItem('scacchi:motore') === null) localStorage.setItem('scacchi:motore', JSON.stringify({ old: false, edition }));
      } catch {
        // No storage on this page.
      }
    }, EDITION);
    return context;
  };
  return browser;
}

/**
 * A page that remembers what it printed and what it asked the network, so a
 * test can prove that no secret leaked and nothing went to a third party.
 */
export async function openPage(browser, { viewport = { width: 2560, height: 1080 }, ...options } = {}) {
  const context = options.context ?? (await browser.newContext({ viewport, ignoreHTTPSErrors: true, ...options }));
  const page = await context.newPage();
  // E2E_CPU=4 makes the browser four times slower: what a busy CI machine does to the timing.
  if (Number(process.env.E2E_CPU) > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.E2E_CPU) });
  const seen = { console: [], errors: [], requests: [], urls: [] };
  page.on('console', (m) => seen.console.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => seen.errors.push(String(e)));
  page.on('request', (r) => seen.requests.push(r.url()));
  page.on('framenavigated', (f) => f === page.mainFrame() && seen.urls.push(f.url()));
  return { context, page, seen };
}

/** Console lines that are problems of the app, not echoes of a test cutting the network. */
export function problems(seen, { network = false } = {}) {
  const noise = /Failed to load resource|net::ERR_|the server responded with a status of 4(00|01|04|29)/;
  return [...seen.errors, ...seen.console.filter((l) => /^(error|warning)/.test(l) && (network || !noise.test(l)))];
}

/** True when the app shows this text somewhere visible. */
export const says = (page, text) =>
  settles(() => page.getByText(text, { exact: false }).first().isVisible());

/* ---------- the board ---------- */

/** Centre of a square such as "e4", whichever way the board is turned. */
export async function point(page, square) {
  const board = page.locator('.stage .cb');
  // The board travels between two arrangements: a square is where it will be only once the board is still.
  // Two equal measures are not enough: on a busy machine no frame may pass between them, and the board
  // looks still at the place it is about to leave. What carries it is asked for by name.
  const carried = () =>
    page.evaluate(() => {
      const cb = document.querySelector('.stage .cb');
      return document.getAnimations().some((a) => (a.playState === 'running' || a.pending) && a.effect?.target?.contains?.(cb));
    });
  let box = await board.boundingBox();
  for (let i = 0; i < 60; i++) {
    await sleep(40);
    const moving = await carried();
    const next = await board.boundingBox();
    const still = !moving && Math.abs(next.x - box.x) < 0.5 && Math.abs(next.y - box.y) < 0.5 && Math.abs(next.width - box.width) < 0.5;
    box = next;
    if (still) break;
  }
  const flipped = (await board.getAttribute('data-side')) === 'black';
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;
  return { x: box.x + ((col + 0.5) * box.width) / 8, y: box.y + ((row + 0.5) * box.height) / 8 };
}

/** Two clicks: the piece, then its square. */
/** The clocks Gioca proposes, by category; any other is written in «Scegli tu minuti e secondi». */
export const CLOCKS = { Blitz: ['3+0', '3+2', '5+0', '5+3'], Rapid: ['10+0', '10+5', '15+10', '8+0', '7+2', '5+5'], Classical: ['30+0', '30+20'] };
/** Chooses a clock in Gioca the way a person does: its category and its row, or the two fields. */
export async function pickClock(page, id) {
  const [minutes, seconds] = id.split('+').map(Number);
  const speed = Object.keys(CLOCKS).find((name) => CLOCKS[name].includes(id));
  if (speed) {
    // Under the name of its mode: the same clock may also be among the favourites.
    await page.locator(`.clocks .mode[data-speed="${speed}"]`).getByRole('radio', { name: id, exact: true }).click();
    return;
  }
  const more = page.getByRole('button', { name: /Scegli tu minuti e secondi/ });
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
  await page.getByLabel('Minuti', { exact: true }).fill(String(minutes));
  await page.getByLabel('Secondi per mossa', { exact: true }).fill(String(seconds));
}
/**
 * The clock chosen in Gioca: the one lit, which is one only, whichever list shows it (a mode, the
 * favourites, the row of «Scegli tu»). While its two fields are open nothing is lit: the screen says it in `data-chosen`.
 */
export const chosenClock = (page) =>
  page.evaluate(() => {
    const lit = [...document.querySelectorAll('.clocks [role=radio][aria-checked=true] strong')].map((el) => el.textContent.trim());
    if (lit.length > 1) return `lit ${lit.length} times: ${lit.join(' ')}`;
    return lit[0] ?? document.querySelector('.clocks .more .mine b')?.textContent.trim() ?? document.querySelector('.clocks')?.dataset.chosen ?? '';
  });

export async function clickMove(page, from, to) {
  const a = await point(page, from);
  const b = await point(page, to);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
}

/** Press, move, release. */
export async function dragMove(page, from, to) {
  const a = await point(page, from);
  const b = await point(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
}

/** The pieces on the board, as "wk@e1", sorted. Ghosts of captured pieces do not count. */
export const pieces = (page) =>
  page.evaluate(() => {
    const flipped = document.querySelector('.stage .cb')?.getAttribute('data-side') === 'black';
    return [...document.querySelectorAll('.stage .cb-pieces .cb-pc, .stage .cb-top .cb-pc')]
      .filter((el) => !el.classList.contains('cb-ghost'))
      .map((el) => {
        const col = Math.round(parseFloat(el.style.left) / 12.5);
        const row = Math.round(parseFloat(el.style.top) / 12.5);
        const file = flipped ? 7 - col : col;
        const rank = flipped ? row + 1 : 8 - row;
        return `${el.classList[1]}@${'abcdefgh'[file]}${rank}`;
      })
      .sort();
  });

/** What a chessops position would look like in the same form, to compare. */
/** By how many points of material White is ahead on the large board (1, 3, 3, 5, 9); negative for Black. */
export async function leadOn(page) {
  const worth = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  return (await pieces(page)).reduce((sum, piece) => sum + (piece[0] === 'w' ? 1 : -1) * worth[piece[1]], 0);
}

export function piecesOf(pos) {
  const out = [];
  for (const [square, piece] of pos.board) {
    out.push(`${piece.color[0]}${{ pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' }[piece.role]}@${'abcdefgh'[square % 8]}${Math.floor(square / 8) + 1}`);
  }
  return out.sort();
}

/* ---------- layout ---------- */

/** The sizes of the layout skill: 21:9, with a browser bar, docked windows, 16:9, laptop, phone. */
/**
 * The scale of the app, worked out again here from the values Lichess wrote for a game (the app's own
 * is `engine/judge.ts`): the points of winning chance, out of 100, the move at `ply` gave up for who
 * played it. A mate, and anything beyond ten pawns, counts as ten pawns. Null where a value is missing.
 */
const chanceOf = (entry) => {
  const cp = entry.mate !== undefined ? (entry.mate > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, entry.eval));
  return 50 + 50 * Math.max(-1, Math.min(1, 2 / (1 + Math.exp(-0.00368208 * cp)) - 1));
};
export function pointsLostAt(analysis, ply) {
  const before = ply === 0 ? { eval: 15 } : analysis[ply - 1];
  const after = analysis[ply];
  if (!before || !after || (before.eval === undefined && before.mate === undefined) || (after.eval === undefined && after.mate === undefined)) return null;
  const lost = chanceOf(before) - chanceOf(after);
  return ply % 2 === 0 ? lost : -lost;
}
/** The error a move is on that scale: from 5 points an Imprecisione, from 10 an Errore, from 20 an Errore grave. */
export function gradeAt(analysis, ply) {
  const lost = pointsLostAt(analysis, ply);
  return lost === null || lost < 5 ? null : lost < 10 ? 'Imprecisione' : lost < 20 ? 'Errore' : 'Errore grave';
}

/**
 * The windows every screen is measured at. The first are the monitor the app is made for (21:9,
 * whole and docked); then a 16:9 screen whole; then **the window a laptop really has**, which is
 * lower than its screen because the browser keeps its bars (1920×945, 1366×650…): a screen measured
 * only at 1920×1080 and 1366×768 hides what is cut there. Then a tall window and a phone.
 */
export const SIZES = [
  [2560, 1080], [3440, 1440], [2560, 960], [3440, 1320], [2140, 1080], [1720, 1080], [2290, 1440],
  [1920, 1080], [1920, 945], [1680, 915], [1536, 864], [1536, 730], [1440, 780], [1366, 768], [1366, 650], [1280, 720], [1280, 585],
  [1280, 1080], [800, 900], [390, 844],
];

/**
 * Does a piece cover a letter or a number of the board? Every piece of the set
 * in use is laid, in turn, on every square that carries one, and the ink of
 * the piece is looked for where the ink of the character is. Nothing is
 * moved on the page: the picture of the piece is drawn apart, as big as it is
 * on the board, and the character is measured where it stands.
 */
export const measureCoords = (page) =>
  page.evaluate(async () => {
    const cb = document.querySelector('.stage .cb');
    const root = getComputedStyle(document.documentElement);
    const piece = cb.querySelector('.cb-pieces .cb-pc');
    const spans = [...cb.querySelectorAll('.cb-sq span')].filter((el) => el.checkVisibility());
    if (!piece || spans.length === 0) return { glyphs: 0, covered: [] };
    const fill = parseFloat(getComputedStyle(piece).backgroundSize) / 100;
    const pen = document.createElement('canvas').getContext('2d');
    const glyphs = spans.map((span) => {
      const square = span.parentElement.getBoundingClientRect();
      const style = getComputedStyle(span);
      const range = document.createRange();
      range.selectNodeContents(span);
      const box = range.getBoundingClientRect();
      // Something of no size, in the line, stands on the baseline.
      const probe = document.createElement('i');
      probe.style.cssText = 'display:inline-block;width:0;height:0';
      span.append(probe);
      const baseline = probe.getBoundingClientRect().bottom;
      probe.remove();
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const ink = pen.measureText(span.textContent);
      const at = (x, y) => [(x - square.left) / square.width, (y - square.top) / square.height];
      const [l, t] = at(box.left, baseline - ink.actualBoundingBoxAscent);
      const [r, b] = at(box.right, baseline + ink.actualBoundingBoxDescent);
      return { text: span.textContent, l, t, r, b, px: parseFloat(style.fontSize) };
    });
    const N = Math.max(160, Math.round(cb.getBoundingClientRect().width / 4));
    const covered = [];
    for (const code of ['wk', 'wq', 'wr', 'wb', 'wn', 'wp', 'bk', 'bq', 'br', 'bb', 'bn', 'bp']) {
      const url = /url\("(.*)"\)/.exec(root.getPropertyValue(`--pc-${code}`))?.[1];
      if (!url) return { glyphs: glyphs.length, covered: [`no picture for ${code}`] };
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = N;
      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.drawImage(image, (N * (1 - fill)) / 2, (N * (1 - fill)) / 2, N * fill, N * fill);
      const data = g.getImageData(0, 0, N, N).data;
      for (const glyph of glyphs) {
        // A pawn never stands on the first or the last rank.
        if (code[1] === 'p' && /[a-h]/.test(glyph.text)) continue;
        let hit = 0;
        const x0 = Math.max(0, Math.floor(glyph.l * N));
        const x1 = Math.min(N - 1, Math.ceil(glyph.r * N));
        const y0 = Math.max(0, Math.floor(glyph.t * N));
        const y1 = Math.min(N - 1, Math.ceil(glyph.b * N));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (data[(y * N + x) * 4 + 3] > 40) hit++;
        if (hit > 0) covered.push(`${code} covers «${glyph.text}»`);
      }
    }
    return { glyphs: glyphs.length, covered, px: glyphs[0].px, board: Math.round(cb.getBoundingClientRect().width) };
  });

/**
 * What a screen must respect at every size: no text below 13 px, nothing cut
 * or spilling, no zone over the board, no text where the line of a column of
 * time passes.
 */
export const measureLayout = (page) =>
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
    // A long name shortened with an ellipsis on purpose, whole in its `title`, is not cut by mistake.
    if (el.title && getComputedStyle(el).textOverflow === 'ellipsis') continue;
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

/**
 * Text that cannot be read whole because something stands on it: a control or
 * another text over it, the end of its zone, or a box that hides what does not
 * fit. What a box lets scroll is not lost, as long as the text can be reached.
 */
export const measureCovered = (page) =>
  page.evaluate(() => {
    const found = new Set();
    const texts = [];
    const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      if (!node.textContent.trim() || !shown(el) || el.closest('.cb, .sr-only, .skip, .clock, .thumb, .mark')) continue;
      if (el.title && getComputedStyle(el).textOverflow === 'ellipsis') continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const name = node.textContent.trim().replace(/\s+/g, ' ').slice(0, 40);
      for (const rect of range.getClientRects()) {
        if (rect.width < 1) continue;
        // The letters themselves: a line is taller than what is written on it.
        let box = { left: rect.left, right: rect.right, top: rect.top + rect.height * 0.22, bottom: rect.bottom - rect.height * 0.22 };
        for (let up = el; up && up !== document.body; up = up.parentElement) {
          const style = getComputedStyle(up);
          if (style.overflowY === 'visible' && style.overflowX === 'visible') continue;
          const room = up.getBoundingClientRect();
          const scrolls = /auto|scroll/.test(style.overflowY);
          if (!scrolls && (box.bottom > room.bottom + 1 || box.top < room.top - 1)) found.add(`${name} (hidden by its box)`);
          box = { ...box, top: Math.max(box.top, room.top), bottom: Math.min(box.bottom, room.bottom) };
        }
        if (box.bottom - box.top < 1) continue;
        const zone = el.closest('.zone');
        if (zone && box.bottom > zone.getBoundingClientRect().bottom + 1) found.add(`${name} (below its zone)`);
        if (!document.documentElement.classList.contains('narrow-layout') && box.bottom > innerHeight + 1) found.add(`${name} (below the window)`);
        texts.push({ el, name, ...box });
      }
    }
    const meet = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    // The symbols on the line of the game are drawn over it: they must not stand on its words.
    for (const mark of [...document.querySelectorAll('.timeline .mark')].filter(shown)) {
      for (const text of texts) if (!text.el.closest('.mark') && meet(text, mark.firstElementChild.getBoundingClientRect())) found.add(`${text.name} (under a symbol)`);
    }
    const controls = [...document.querySelectorAll('main :is(button, a, input, select, [role=slider])')].filter((el) => shown(el) && !el.closest('.cb'));
    for (const text of texts) {
      for (const control of controls) {
        if (control.contains(text.el) || text.el.contains(control)) continue;
        // A control inside a box that scrolls ends where the box ends.
        let box = control.getBoundingClientRect();
        for (let up = control.parentElement; up && up !== document.body; up = up.parentElement) {
          if (getComputedStyle(up).overflowY === 'visible') continue;
          const room = up.getBoundingClientRect();
          box = { left: box.left, right: box.right, top: Math.max(box.top, room.top), bottom: Math.min(box.bottom, room.bottom) };
        }
        if (meet(text, box)) found.add(`${text.name} (under «${(control.getAttribute('aria-label') ?? control.innerText ?? '').trim().slice(0, 24)}»)`);
      }
    }
    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) if (texts[i].el !== texts[j].el && meet(texts[i], texts[j])) found.add(`${texts[i].name} (over «${texts[j].name.slice(0, 24)}»)`);
    }
    return [...found];
  });

/** Reports the measures of a screen as checks. */
export function reportLayout(name, w, h, seen, { board = 0.9 } = {}) {
  check(`${name} ${w}×${h}: no horizontal overflow`, !seen.overflow);
  check(`${name} ${w}×${h}: no text below 13px`, seen.small.length === 0, seen.small.join(', '));
  check(`${name} ${w}×${h}: nothing is cut or covers the board`, seen.cut.length === 0 && seen.over === 0 && seen.whole, `${seen.cut.join(', ')} over:${seen.over}`);
  // A screen with the line of the game under the board (Rivedi) gives it less: `board` says how much.
  if (w / h > 1.5) check(`${name} ${w}×${h}: the board takes at least ${Math.round(board * 100)}% of the height`, seen.board >= h * board, `${Math.round(seen.board)}px`);
  if (seen.columns) check(`${name} ${w}×${h}: the line of the column crosses no text`, seen.columns === 2 && seen.crossed.length === 0, seen.crossed.join(', '));
}

/* ---------- groups of checks ---------- */

/**
 * `group(name, run)`: a named group of checks that starts from a clean fake
 * Lichess, reports where it stopped and leaves no tab behind. With a filter
 * on the command line only the groups whose name contains it are run.
 */
export function grouping(browser, fake, only = process.argv[2]) {
  return async function group(name, run) {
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
    for (const context of browser.contexts()) await context.close().catch(() => {});
  };
}

/** Logs in through the fake Lichess, from Gioca, and waits for the account and the stream of events. */
export async function login(page, fake, base) {
  await page.goto(`${base}#/gioca`);
  await page.locator('.go .b.main').click();
  await settles(() => page.locator('nav .account').isVisible(), 8000);
  await settles(() => fake.open('event').length === 1, 5000);
}

/** The CSS properties that the animations running right now change: only `transform` and `opacity` are allowed. */
export const animatedProps = (page) =>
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
