import { defineConfig } from 'vitest/config';

/** The checks that run the real engine: minutes, not seconds. `npm run test:engine`. */
export default defineConfig({
  test: {
    include: ['tools/engine/*.slow.ts'],
    environment: 'node',
    testTimeout: 30 * 60_000,
    hookTimeout: 60_000,
    // What they measure is printed as they go: it is half of what they are for.
    disableConsoleIntercept: true,
  },
});
