/**
 * The chess is thought by Lichess: no engine may enter the published site.
 * This looks at what is installed and at the build, and fails if it finds
 * one. Part of `npm run verify`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const problems = [];

// 1. Nothing that plays chess among the dependencies.
const ENGINES = /stockfish|lc0|leela|fairy-?sf|chess-?engine|uci-?engine|js-chess-engine|lozza|sunfish|garbochess|p4wn/i;
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
for (const name of Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })) {
  if (ENGINES.test(name)) problems.push(`package.json depends on ${name}`);
}
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
for (const path of Object.keys(lock.packages ?? {})) {
  if (ENGINES.test(path.replace(/^.*node_modules\//, ''))) problems.push(`package-lock.json installs ${path}`);
}

// 2. Nothing in the build that could be one: no WebAssembly, no engine by name, no UCI being spoken.
const dist = join(root, 'dist');
if (!existsSync(dist)) {
  console.error('no-engine: there is no build to look at. Run `npm run build` first.');
  process.exit(1);
}
const SIGNS = [
  [/stockfish|lc0\b|leela/i, 'the name of an engine'],
  [/WebAssembly\s*\.\s*(instantiate|compile|Module)/, 'WebAssembly'],
  [/\bgo (depth|movetime|infinite)\b|\bsetoption name\b|\bucinewgame\b|\binfo depth\b/, 'the UCI protocol'],
];
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
for (const file of walk(dist)) {
  const short = file.slice(root.length);
  if (/\.(wasm|nnue)$/.test(file)) problems.push(`${short} is a WebAssembly module or a network`);
  if (!/\.(js|mjs|html|css)$/.test(file)) continue;
  if (statSync(file).size > 5_000_000) problems.push(`${short} is larger than 5 MB`);
  const text = readFileSync(file, 'utf8');
  for (const [sign, what] of SIGNS) if (sign.test(text)) problems.push(`${short} contains ${what}`);
}
const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(readFileSync(join(dist, 'index.html'), 'utf8'))?.[1] ?? '';
if (/wasm-unsafe-eval|unsafe-eval/.test(policy)) problems.push('the Content-Security-Policy allows WebAssembly or eval');

if (problems.length) {
  console.error(`no-engine: ${problems.length} problem(s)\n` + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
console.log('no-engine: no chess engine in the dependencies or in the build.');
