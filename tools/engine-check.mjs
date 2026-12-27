/**
 * The engine is allowed in one shape only, and this looks at what is
 * installed, at the source and at the build to see that it has no other.
 * Part of `npm run verify`.
 *
 *   - one engine: Stockfish, the small single-thread build, at one version;
 *   - in the build exactly its two files, copied as they are, about 1.8 MB:
 *     never the complete builds (about 100 MB), never inside the app's code;
 *   - nothing loads it when the page opens;
 *   - one place creates its workers (`src/engine/pool.ts`), and it asks
 *     `assistance` before it does;
 *   - it is asked by nodes: never by time, never without an end.
 *
 * That no worker exists and the file is not even requested during a game is
 * seen in the browser, by `e2e/motore.mjs`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const problems = [];
const FILES = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];
const VERSION = '19.0.2';

// 1. One engine among the dependencies, at one version.
const ENGINES = /stockfish|lc0|leela|fairy-?sf|chess-?engine|uci-?engine|js-chess-engine|lozza|sunfish|garbochess|p4wn/i;
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
for (const [name, version] of Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })) {
  if (!ENGINES.test(name)) continue;
  if (name !== 'stockfish') problems.push(`package.json depends on another engine: ${name}`);
  else if (version !== VERSION) problems.push(`package.json wants stockfish ${version}, not exactly ${VERSION}`);
}
if (manifest.dependencies?.stockfish) problems.push('stockfish is a dependency of the app: it must only be copied into the build (devDependencies)');
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
for (const [path, entry] of Object.entries(lock.packages ?? {})) {
  const name = path.replace(/^.*node_modules\//, '');
  if (!ENGINES.test(name)) continue;
  if (name !== 'stockfish' || entry.version !== VERSION) problems.push(`package-lock.json installs ${path} ${entry.version}`);
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));

// 2. In the source: one place creates the workers, and asks first; searches are by nodes.
const source = walk(join(root, 'src')).filter((file) => /\.(ts|svelte)$/.test(file) && !/\.test\.ts$/.test(file));
// The files are `stockfish-19-lite-single.js` and `.wasm`; the address of its source code in the credits is not one of them.
const naming = source.filter((file) => /stockfish-[\w-]+\.(js|wasm)/.test(readFileSync(file, 'utf8'))).map((file) => relative(root, file));
if (naming.join() !== 'src/engine/pool.ts') problems.push(`the engine file is named outside src/engine/pool.ts: ${naming.join(', ') || 'nowhere'}`);
const pool = readFileSync(join(root, 'src/engine/pool.ts'), 'utf8');
const asks = pool.indexOf("allowed('engine')");
const creates = pool.indexOf('new Worker(');
if (asks < 0 || creates < 0 || asks > creates) problems.push("src/engine/pool.ts must ask allowed('engine') before it creates a worker");
if ((pool.match(/new Worker\(/g) ?? []).length !== 1) problems.push('src/engine/pool.ts must create the worker in one place');
if (!/onEngineStop\(closeEngines\)/.test(pool)) problems.push('src/engine/pool.ts must give assistance the way to end every engine');
for (const file of source) {
  const text = readFileSync(file, 'utf8');
  if (/\bgo (infinite|movetime|depth|wtime|ponder)\b/.test(text)) problems.push(`${relative(root, file)} asks the engine by time or without an end`);
}

// 3. In the build: the two files as they are, nothing else of an engine, nothing loaded at the start.
const dist = join(root, 'dist');
if (!existsSync(dist)) {
  console.error('engine-check: there is no build to look at. Run `npm run build` first.');
  process.exit(1);
}
const built = walk(dist);
const engineDir = join(dist, 'engine');
const inEngine = existsSync(engineDir) ? readdirSync(engineDir).sort() : [];
if (inEngine.join() !== [...FILES].sort().join()) problems.push(`dist/engine holds ${inEngine.join(', ') || 'nothing'}, not exactly ${FILES.join(' and ')}`);
for (const name of FILES) {
  const from = join(root, 'node_modules/stockfish/bin', name);
  const to = join(engineDir, name);
  if (existsSync(from) && existsSync(to) && !readFileSync(from).equals(readFileSync(to))) problems.push(`dist/engine/${name} is not the file of the package`);
}
const engineBytes = inEngine.reduce((sum, name) => sum + statSync(join(engineDir, name)).size, 0);
if (engineBytes > 2_500_000) problems.push(`the engine is ${(engineBytes / 1e6).toFixed(1)} MB: only the small build is allowed`);
for (const file of built) {
  const short = relative(root, file);
  if (file.startsWith(engineDir)) continue;
  if (/\.(wasm|nnue)$/.test(file)) problems.push(`${short} is a WebAssembly module or a network outside dist/engine`);
  if (statSync(file).size > 5_000_000) problems.push(`${short} is larger than 5 MB`);
  if (!/\.(js|mjs|html|css)$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');
  if (/WebAssembly\s*\.\s*(instantiate|compile|Module)/.test(text)) problems.push(`${short} runs WebAssembly itself: the engine must stay in its own worker`);
  if (/\bgo (infinite|movetime|depth)\b/.test(text)) problems.push(`${short} asks the engine by time or without an end`);
}
const html = readFileSync(join(dist, 'index.html'), 'utf8');
if (/engine\/|stockfish/i.test(html)) problems.push('index.html names the engine: it would be downloaded when the page opens');
const policy = (/http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1] ?? '').replaceAll('&#39;', "'");
if (/unsafe-eval/.test(policy)) problems.push('the Content-Security-Policy allows eval or WebAssembly in the page');
if (!/worker-src 'self'(;|$)/.test(policy)) problems.push("the Content-Security-Policy must keep worker-src 'self'");

if (problems.length) {
  console.error(`engine-check: ${problems.length} problem(s)\n` + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
console.log(`engine-check: one engine (stockfish ${VERSION}, ${(engineBytes / 1e6).toFixed(2)} MB), in its own files, created in one place.`);
