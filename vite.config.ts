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

export default defineConfig({
  // Relative base: works under https://<user>.github.io/scacchi/ and in any preview.
  base: './',
  plugins: [svelte(), contentSecurityPolicy()],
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
