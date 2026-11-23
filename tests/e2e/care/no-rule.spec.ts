// The "needs a check-in" rule stays on the server (MY-CARE-PLAN 4.1, P:640, narrowed by B17; phase
// D's D12): a care build's browser code carries none of worker/rule.ts. npm run test:care runs
// this against the care build it has just made.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '../fixtures.ts';

test("a care build's scripts have no needsCheckIn, no FLAGGED and no flagged-items list", () => {
  const dir = join('dist', '_astro');
  const scripts = readdirSync(dir).filter((name) => name.endsWith('.js'));
  // A care build: My patients' island is there.
  expect(scripts.some((name) => name.startsWith('Patients.'))).toBe(true);
  for (const name of scripts) {
    const text = readFileSync(join(dir, name), 'utf8');
    expect(text, name).not.toContain('needsCheckIn');
    expect(text, name).not.toContain('FLAGGED');
    // worker/labels.ts FLAGGED as a literal; My care's full list of feelings is allowed.
    expect(text, name).not.toMatch(/\[\s*["'`]yellow["'`]\s*,\s*["'`]vision["'`]\s*\]/);
  }
});
