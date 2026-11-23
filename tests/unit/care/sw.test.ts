// My care's service worker rule (MY-CARE-PLAN 6.4, T11): which addresses never touch a cache,
// and that a build with My care runs that rule before the public worker's.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CARE_PATH } from '../../../src/lib/care-paths.ts';

const read = (path: string): string => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), 'utf8');

describe("My care's network-only addresses", () => {
  it('cover the API and My care in both languages', () => {
    for (const path of ['/api', '/api/v1/me', '/care', '/care/account', '/care/patients', '/fil/care', '/fil/care/patients']) expect(CARE_PATH.test(path), path).toBe(true);
  });

  it('leave every public page and file to the public rules', () => {
    for (const path of ['/', '/fil', '/places', '/place/sample', '/fil/place/sample', '/careers', '/apis', '/learn/care', '/fil/caregiver', '/data/facilities.json']) {
      expect(CARE_PATH.test(path), path).toBe(false);
    }
  });
});

describe("the care build's service worker", () => {
  it("imports My care's rule before the public worker", () => {
    const entry = read('src/sw-care.ts');
    expect(entry.indexOf("import './sw-care-first.ts';")).toBeGreaterThan(-1);
    expect(entry.indexOf("import './sw-care-first.ts';")).toBeLessThan(entry.indexOf("import './sw.ts';"));
  });

  it('is bundled only when TBPH_CARE is true', () => {
    const build = read('scripts/build-sw.mjs');
    expect(build).toContain("const care = process.env.TBPH_CARE === 'true';");
    expect(build).toContain("input: join(root, care ? 'src/sw-care.ts' : 'src/sw.ts'),");
  });
});
