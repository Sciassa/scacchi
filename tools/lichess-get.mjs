/**
 * Asks the real Lichess for public data, slowly and one request at a time,
 * keeping every answer on disk so that nothing is asked twice. Used only by
 * `tools/record-sample.mjs`, by hand, to refresh the sample data of the demo.
 * No account and no token: only what Lichess gives to anybody.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CACHE = process.env.SAMPLE_CACHE ?? '.sample-cache';
const PAUSE = 1200;
let last = 0;

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** GET or POST, as text. `null` when Lichess has no answer (404). */
export function get(url, { accept = 'application/json', body, fresh = false } = {}) {
  mkdirSync(CACHE, { recursive: true });
  const file = join(CACHE, createHash('sha1').update(`${accept} ${url} ${body ?? ''}`).digest('hex'));
  if (!fresh && existsSync(file)) {
    const text = readFileSync(file, 'utf8');
    return text === '\u0000' ? null : text;
  }
  sleep(Math.max(0, last + PAUSE - Date.now()));
  // curl follows the proxy settings of the machine, which Node's fetch does not.
  const args = ['-sS', '-m', '120', '-H', `Accept: ${accept}`, '-w', '\n%{http_code}', ...(body === undefined ? [] : ['-X', 'POST', '--data-binary', body, '-H', 'Content-Type: text/plain']), url];
  const out = execFileSync('curl', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  last = Date.now();
  const at = out.lastIndexOf('\n');
  const status = Number(out.slice(at + 1));
  const text = out.slice(0, at);
  if (status === 404) {
    writeFileSync(file, '\u0000');
    return null;
  }
  if (status === 429) throw new Error(`429 from ${new URL(url).host}: wait a minute and run again`);
  if (status !== 200) throw new Error(`${status} for ${url}: ${text.slice(0, 200)}`);
  writeFileSync(file, text);
  return text;
}

export const getJson = (url, options) => {
  const text = get(url, options);
  return text === null ? null : JSON.parse(text);
};
export const getLines = (url, options) =>
  (get(url, { accept: 'application/x-ndjson', ...options }) ?? '')
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
