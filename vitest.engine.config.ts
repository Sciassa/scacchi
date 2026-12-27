import { defineConfig } from 'vitest/config';

/** The checks that run the real engine: minutes, not seconds. `npm run test:engine`. */
export default defineConfig({
  test: {
    include: ['tools/engine/*.slow.ts'],
    environment: 'node',
    // Two editions now, and the complete one is about half as fast.
    testTimeout: 60 * 60_000,
    hookTimeout: 60_000,
    // One file at a time: they measure times, and each uses every core.
    fileParallelism: false,
    // What they measure is printed as they go: it is half of what they are for.
    disableConsoleIntercept: true,
  },
});
