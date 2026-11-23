// My care's rules in dist/_headers (MY-CARE-PLAN 2.5, 6.3, 6.4): none in a public build, and in
// a care build, no-store for its pages and the camera on the patients page only.
import { describe, expect, it } from 'vitest';
import { headersFile } from '../../../src/lib/headers.ts';

describe("My care's headers", () => {
  it("leave a public build's _headers as it was", () => {
    for (const production of [true, false]) {
      expect(headersFile(production, false)).toBe(headersFile(production));
      expect(headersFile(production)).not.toMatch(/care/i);
    }
  });

  it('come after the public rules in a care build', () => {
    const file = headersFile(false, true);
    expect(file.startsWith(headersFile(false))).toBe(true);
    for (const path of ['/care', '/care/*', '/fil/care', '/fil/care/*']) expect(file).toContain(`\n${path}\n  Cache-Control: no-store\n`);
    for (const path of ['/care/patients', '/fil/care/patients']) {
      expect(file).toContain(`\n${path}\n  ! Permissions-Policy\n  Permissions-Policy: geolocation=(self), camera=(self), microphone=()\n`);
    }
    expect(file.match(/camera=\(self\)/g)).toHaveLength(2);
  });
});
