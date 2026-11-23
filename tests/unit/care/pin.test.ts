// The PIN hash (MY-CARE-PLAN T2; the lead's call 1, 23 Nov 2026): the pepper, then scrypt, with
// the cost in every stored hash. Made-up PINs and peppers only.
import { describe, expect, it } from 'vitest';
import { PIN_COSTS, pinHasher } from '../../../worker/pin.ts';

const PEPPER = 'made-up-unit-test-pin-pepper-000000002';
const OTHER_PEPPER = 'made-up-unit-test-pin-pepper-000000009';
const PIN = '135790';
const ALPHA_HASH = /^s1\$1024\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/;

describe('the PIN hash (T2)', () => {
  const alpha = pinHasher(PEPPER, 'alpha');

  it('stores the tag, the cost, a 16-byte salt and the key, and verifies the right PIN only', async () => {
    const stored = await alpha.hash(PIN);
    expect(stored).toMatch(ALPHA_HASH);
    expect(await alpha.verify(stored, PIN)).toBe(true);
    expect(await alpha.verify(stored, '864213')).toBe(false);
  });

  it('salts every hash', async () => {
    expect(await alpha.hash(PIN)).not.toBe(await alpha.hash(PIN));
  });

  it("doesn't verify without the pepper: a copy of D1 alone can't be searched", async () => {
    const stored = await alpha.hash(PIN);
    expect(await pinHasher(OTHER_PEPPER, 'alpha').verify(stored, PIN)).toBe(false);
  });

  it("checks a PIN at the stored hash's own cost, whatever the setting says now", async () => {
    const library = pinHasher(PEPPER, 'library');
    const made = await library.hash(PIN);
    const { N, r, p } = PIN_COSTS.library;
    expect(made.startsWith(['s1', N, r, p, ''].join('$'))).toBe(true);
    expect(made.split('$')[5]).toHaveLength(86);
    // Hashed at the library's cost, checked by a Worker set to the alpha's, and the reverse.
    expect(await alpha.verify(made, PIN)).toBe(true);
    expect(await library.verify(await alpha.hash(PIN), PIN)).toBe(true);
  });

  it("refuses anything that isn't one of its own hashes, without throwing", async () => {
    const stored = await alpha.hash(PIN);
    const [tag, N, r, p, salt, key] = stored.split('$');
    const bad = [
      '',
      'not-a-hash',
      // The library's own format, salt:key in hex.
      `${'ab'.repeat(16)}:${'cd'.repeat(64)}`,
      [tag, N, r, p, salt].join('$'),
      ['s2', N, r, p, salt, key].join('$'),
      [tag, '1000', r, p, salt, key].join('$'),
      // Costs past the bounds: a damaged row must not make scrypt ask for too much memory.
      [tag, '65536', r, p, salt, key].join('$'),
      [tag, N, '64', p, salt, key].join('$'),
      [tag, N, r, '9', salt, key].join('$'),
      [tag, N, r, p, 'c2hvcnQ', key].join('$'),
      [tag, N, r, p, salt, 'a+b/'].join('$'),
    ];
    for (const value of bad) expect(await alpha.verify(value, PIN), value).toBe(false);
  });

  it('has a dummy for unknown numbers that is well formed, at the set cost, and never verifies (T20)', async () => {
    const dummy = alpha.dummy();
    expect(dummy).toMatch(ALPHA_HASH);
    expect(alpha.dummy()).not.toBe(dummy);
    for (const pin of [PIN, '000000', '864213']) expect(await alpha.verify(dummy, pin)).toBe(false);
  });
});
