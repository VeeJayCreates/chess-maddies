import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
    // Several suites start their own server, so leave the computer some room.
    testTimeout: 20_000,
    maxWorkers: 4,
  },
});
