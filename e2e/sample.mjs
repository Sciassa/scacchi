/**
 * The sample Lichess of the demo (`src/demo/lichess/`), built for Node so
 * that the fake server of the browser checks answers with the very same
 * code and data the demo uses. The build is kept in `e2e/.cache/` and made
 * again only when its sources change.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'e2e/.cache');
const file = join(out, 'sample-lichess.mjs');

function newest(dir) {
  let latest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    latest = Math.max(latest, entry.isDirectory() ? newest(path) : statSync(path).mtimeMs);
  }
  return latest;
}

export async function loadSample() {
  if (!existsSync(file) || statSync(file).mtimeMs < newest(join(root, 'src/demo'))) {
    const { build } = await import('vite');
    await build({
      root,
      configFile: false,
      logLevel: 'warn',
      build: { ssr: 'src/demo/lichess/index.ts', outDir: out, emptyOutDir: true, minify: false, rollupOptions: { output: { entryFileNames: 'sample-lichess.mjs' } } },
    });
  }
  return import(pathToFileURL(file).href);
}
