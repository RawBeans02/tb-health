// My care's API tests (MY-CARE-PLAN 8.2), against the local Worker that tests/api/run.sh
// starts. Never part of `npm test`: the root config takes tests/unit only. One file at a time,
// in order, since every file shares one Worker and one D1.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/api/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 60_000,
    hookTimeout: 60_000,
    passWithNoTests: false,
  },
});
