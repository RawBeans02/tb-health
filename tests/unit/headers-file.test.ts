// _headers as scripts/serve-dist.mjs reads it (scripts/headers-file.mjs), "! Name" lines
// included: a care build drops Permissions-Policy for My patients and sets its own (phase D, DB27).
import { describe, expect, it } from 'vitest';
import { headersFor } from '../../scripts/headers-file.mjs';
import { headersFile } from '../../src/lib/headers.ts';

const FILE = ['/*', '  X-Frame-Options: DENY', '  Permissions-Policy: camera=()', '', '/care/patients', '  ! Permissions-Policy', '  Permissions-Policy: camera=(self)', ''].join('\n');

describe('_headers as the local server reads it', () => {
  it('applies every matching rule, and joins a header two rules set', () => {
    expect(headersFor(['/*', '  A: 1', '/x', '  A: 2'].join('\n'), '/x')).toEqual({ A: '1, 2' });
    expect(headersFor(FILE, '/care')).toEqual({ 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=()' });
  });

  it('drops a header on a "! Name" line, so the next line sets it alone, as Cloudflare does', () => {
    expect(headersFor(FILE, '/care/patients')).toEqual({ 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(self)' });
  });

  it("reads a care build's own file: My patients may use the camera, other pages may not", () => {
    const file = headersFile(false, true);
    expect(headersFor(file, '/care/patients')['Permissions-Policy']).toMatch(/camera=\(self\)/);
    expect(headersFor(file, '/fil/care/patients')['Permissions-Policy']).toMatch(/camera=\(self\)/);
    expect(headersFor(file, '/care')['Permissions-Policy']).not.toMatch(/camera=\(self\)/);
    for (const headers of [headersFor(file, '/care/patients'), headersFor(file, '/')]) expect(Object.keys(headers).filter((name) => name.startsWith('!'))).toEqual([]);
  });
});
