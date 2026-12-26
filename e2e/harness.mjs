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
export function startApp(port) {
  const base = `http://localhost:${port}/scacchi/`;
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, base).pathname);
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
  return new Promise((resolve) => server.listen(port, () => resolve({ base, close: () => new Promise((r) => server.close(r)) })));
}

/**
 * A Chromium for which lichess.org is the fake server. No proxy: a proxy
 * would resolve the name itself and reach the real site. Nothing here may
 * leave this machine.
 */
export function launch(fake) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/proxy/i.test(name)));
  return chromium.launch({
    env,
    args: ['--no-proxy-server', `--host-resolver-rules=MAP lichess.org 127.0.0.1:${fake.port}, MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1`],
  });
}

/**
 * A page that remembers what it printed and what it asked the network, so a
 * test can prove that no secret leaked and nothing went to a third party.
 */
export async function openPage(browser, { viewport = { width: 2560, height: 1080 }, ...options } = {}) {
  const context = options.context ?? (await browser.newContext({ viewport, ignoreHTTPSErrors: true, ...options }));
  const page = await context.newPage();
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
