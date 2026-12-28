import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * The published app must not load anything from other origins. The policy is
 * added only to the production build: the dev server needs inline scripts.
 * The only other origins the app may talk to are the three hosts of Lichess
 * (the site, the opening explorer, the tablebase), and only with fetch.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://lichess.org https://explorer.lichess.org https://tablebase.lichess.org",
  "worker-src 'self'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'scacchi:csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        injectTo: 'head-prepend',
      },
    ],
  };
}

/**
 * Stockfish, for the review of a finished game. Only the small single-thread
 * build (about 1.8 MB), copied as it is next to the app: the page asks for it
 * the first time an analysis starts, never before. The script looks for its
 * `.wasm` beside itself, so the two keep their names.
 */
// The light edition (about 1.8 MB) and the complete one (about 99 MB): from the package to the build, never into the repository.
const ENGINE_FILES = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm', 'stockfish-19-single.js', 'stockfish-19-single.wasm'] as const;
const ENGINE_FROM = fileURLToPath(new URL('./node_modules/stockfish/bin/', import.meta.url));

function engineFiles(): Plugin {
  return {
    name: 'scacchi:engine',
    // In development the same two files, at the same address.
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = ENGINE_FILES.find((file) => req.url?.split(/[?#]/)[0]?.endsWith(`/engine/${file}`));
        if (!name) return next();
        res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        res.end(readFileSync(ENGINE_FROM + name));
      });
    },
    generateBundle() {
      for (const name of ENGINE_FILES) this.emitFile({ type: 'asset', fileName: `engine/${name}`, source: readFileSync(ENGINE_FROM + name) });
    },
  };
}

export default defineConfig({
  // Relative base: works under https://<user>.github.io/scacchi/ and in any preview.
  base: './',
  plugins: [svelte(), contentSecurityPolicy(), engineFiles()],
  build: {
    target: 'es2022',
    // Piece SVGs are small: inline them so a board never paints without pieces.
    assetsInlineLimit: 10_000,
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // The contrast test reads the real design tokens from tokens.css.
    css: true,
  },
});
