// My care's API tests (MY-CARE-PLAN 8.2), against the local Worker that tests/api/run.sh
// starts. Never part of `npm test`: the root config takes tests/unit only. One file at a time,
// in order, since every file shares one Worker and one D1. run.sh runs the retention job's arms
// (tests/api/scheduled/) apart, each against its own Worker: API_SCHEDULED names the arm.
import { defineConfig } from 'vitest/config';

const arm = process.env.API_SCHEDULED;

export default defineConfig({
  test: {
    include: arm ? [`tests/api/scheduled/${arm}.test.ts`] : ['tests/api/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 60_000,
    hookTimeout: 60_000,
    passWithNoTests: false,
  },
});
