// Codes, input checks, PIN rules, the lockout's lengths and the settings check (MY-CARE-PLAN
// 5.1, 5.4, T2, T6, T18, T19). Made-up values only.
import { describe, expect, it } from 'vitest';
import { CODE_ALPHABET, hmac, newCode, randomId, readCode, showCode } from '../../../worker/crypto.ts';
import { misconfigured, type Env } from '../../../worker/env.ts';
import { PLACEHOLDERS } from '../../../worker/retention.ts';
import { isDraftNotice, NOTICE_DRAFT_PREFIX, NOTICE_VERSION } from '../../../worker/notice.ts';
import { LOCK, lockLength } from '../../../worker/guard.ts';
import { HttpError } from '../../../worker/http.ts';
import { commonPin, isPin } from '../../../worker/pin.ts';
import { Fields } from '../../../worker/validate.ts';
import { fakeEnv, ORIGIN } from './fakes.ts';

describe('codes (T6)', () => {
  it('are 8 characters from 30, with no look-alikes', () => {
    expect(CODE_ALPHABET).toHaveLength(30);
    expect(new Set(CODE_ALPHABET).size).toBe(30);
    expect(CODE_ALPHABET).not.toMatch(/[01ILOU]/);
    for (let i = 0; i < 500; i++) expect(newCode()).toMatch(/^[23456789ABCDEFGHJKMNPQRSTVWXYZ]{8}$/);
  });

  it('read back however they are typed or scanned, and nothing else (T7)', () => {
    expect(showCode('K7QM3XRA')).toBe('TBPH-K7QM-3XRA');
    for (const typed of ['TBPH-K7QM-3XRA', 'tbph k7qm 3xra', 'K7QM-3XRA', 'k7qm3xra']) expect(readCode(typed), typed).toBe('K7QM3XRA');
    expect(readCode('TBPH3XRA')).toBe('TBPH3XRA');
    // data-A5: control characters and line breaks inside, and letters whose upper case is another (ß → SS).
    const sneaky = ['K7QM\t3XRA', 'K7QM\n3XRA', 'K7QM 3XRA', 'K7QM3XßA'.replace('ßA', 'ß'), 'K7QM3XRı'];
    for (const other of ['https://example.org/TBPH-K7QM-3XRA', 'K7QM3XR', 'K7QM3XRA2', 'O7QM3XRA', '', 42, null, 'K'.repeat(41), ...sneaky]) {
      expect(readCode(other), String(other)).toBeNull();
    }
  });

  it('are kept as HMACs that differ by purpose and by key', async () => {
    const key = 'made-up-unit-test-code-key-0000000003';
    const kept = await hmac(key, 'invite', 'K7QM3XRA');
    expect(kept).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await hmac(key, 'invite', 'K7QM3XRA')).toBe(kept);
    expect(await hmac(key, 'patient_code', 'K7QM3XRA')).not.toBe(kept);
    expect(await hmac(`${key}x`, 'invite', 'K7QM3XRA')).not.toBe(kept);
  });

  it('ids are 128 random bits as text (3.1)', () => {
    const ids = new Set(Array.from({ length: 1000 }, randomId));
    expect(ids.size).toBe(1000);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });
});

describe('input checks (5.1)', () => {
  it('refuse "__proto__" as unknown, like any other field (data-A13)', () => {
    const fields = new Fields(JSON.parse('{"__proto__": 1, "name": "Sample"}') as Record<string, unknown>, ['name']);
    fields.line('name', 60);
    expect(Object.keys(fields.errors)).toEqual(['__proto__']);
    expect(() => fields.done()).toThrow(HttpError);
  });

  it('take line breaks in text but not in a line, and keep what was typed inside', () => {
    const fields = new Fields({ notes: '  Seen at the clinic.\nNext week again.  ', name: 'Two\nlines' }, ['notes', 'name']);
    expect(fields.text('notes', 2000)).toBe('Seen at the clinic.\nNext week again.');
    expect(fields.line('name', 80)).toBeUndefined();
    expect(fields.errors).toEqual({ name: 'invalid' });
    expect(new Fields({ notes: 'a\tb' }, ['notes']).text('notes', 10)).toBeUndefined();
  });

  it('take real dates, times, whole numbers, lists of codes and booleans only', () => {
    const fields = new Fields(
      { d: '2026-02-29', t: '24:00', n: 2.5, m: 41, c: ['fine', 'fine'], k: ['nausea', 'rash'], b: 'yes', ok: '2026-11-17', at: '08:30' },
      ['d', 't', 'n', 'm', 'c', 'k', 'b', 'ok', 'at'],
    );
    expect(fields.date('ok')).toBe('2026-11-17');
    expect(fields.time('at')).toBe('08:30');
    expect(fields.codes('k', ['fine', 'nausea', 'rash'] as const, 1, 9)).toEqual(['nausea', 'rash']);
    fields.date('d');
    fields.time('t');
    fields.int('n', 0, 40);
    fields.int('m', 0, 40);
    fields.codes('c', ['fine'] as const, 1, 9);
    fields.bool('b');
    expect(fields.errors).toEqual({ d: 'invalid', t: 'invalid', n: 'invalid', m: 'out_of_range', c: 'invalid', b: 'invalid' });
  });

  it('take one decimal at most, refused rather than rounded (no silent changes, 3.1)', () => {
    const fields = new Fields({ a: 54.1, b: 54.15, c: 54, d: 1.5, e: 300.1 }, ['a', 'b', 'c', 'd', 'e']);
    expect(fields.tenths('a', 2, 300)).toBe(541);
    expect(fields.tenths('c', 2, 300)).toBe(540);
    fields.tenths('b', 2, 300);
    fields.tenths('d', 2, 300);
    fields.tenths('e', 2, 300);
    expect(fields.errors).toEqual({ b: 'invalid', d: 'out_of_range', e: 'out_of_range' });
  });

  it('collect every failing field at once, and refuse unknown ones', () => {
    const fields = new Fields({ name: '', lang: 'es', extra: 1, phone: '+639000000001' }, ['name', 'lang', 'phone']);
    fields.line('name', 60);
    fields.oneOf('lang', ['en', 'fil'] as const);
    expect(fields.phone('phone')).toBe('+639000000001');
    expect(fields.errors).toEqual({ extra: 'unknown', name: 'required', lang: 'invalid' });
    expect(() => fields.done()).toThrow(HttpError);
  });

  it('count characters as SQLite does, and trim only the ends', () => {
    const fields = new Fields({ a: '  Sample patient Ñ  ', b: '😀'.repeat(60), c: '😀'.repeat(61), d: 'a\tb', e: null }, ['a', 'b', 'c', 'd', 'e']);
    expect(fields.line('a', 60)).toBe('Sample patient Ñ');
    expect(fields.line('b', 60)).toBe('😀'.repeat(60));
    expect(fields.line('c', 60)).toBeUndefined();
    expect(fields.line('d', 60)).toBeUndefined();
    expect(fields.line('e', 60, { optional: true })).toBeUndefined();
    expect(fields.errors).toEqual({ c: 'too_long', d: 'invalid' });
  });

  it('take Philippine mobile numbers only (T19), and keep numbers out of notes (3.3)', () => {
    const body = { p1: '+639000000002', p2: '+10000000000', p3: '09000000003', note: 'Called the facility on its listed line', bad: 'Licence 0000000' };
    const fields = new Fields(body, Object.keys(body));
    expect(fields.phone('p1')).toBe('+639000000002');
    fields.phone('p2');
    fields.phone('p3');
    expect(fields.line('note', 200, { noNumbers: true })).toBe(body.note);
    fields.line('bad', 200, { noNumbers: true });
    expect(fields.errors).toEqual({ p2: 'invalid', p3: 'invalid', bad: 'has_number' });
  });

  it('refuse a number in a note written in groups, with separators, or in other digits (review TB-R20, MC15)', () => {
    const refused = {
      grouped: 'Licence 0000 0000 00 seen at the facility',
      dashed: 'Checked licence 00-000-00 with the facility',
      fullWidth: 'ID ０００００ seen',
      bracketed: 'Called (000) 00/0 at the facility',
      otherScript: 'ID ००००० seen',
      numericDate: 'Called the facility on 01/12/2026',
    };
    const fields = new Fields(refused, Object.keys(refused));
    for (const name of Object.keys(refused)) expect(fields.line(name, 200, { noNumbers: true }), name).toBeUndefined();
    expect(fields.errors).toEqual(Object.fromEntries(Object.keys(refused).map((name) => [name, 'has_number'])));
  });

  it('keep a note with a date written with its month in words, and up to four digits in a group (MC15)', () => {
    const kept = { date: 'Called the facility on 1 December 2026, and again on 15 January 2027', short: 'Called 2 times, the 3rd time at 10:30' };
    const fields = new Fields(kept, Object.keys(kept));
    expect(fields.line('date', 200, { noNumbers: true })).toBe(kept.date);
    expect(fields.line('short', 200, { noNumbers: true })).toBe(kept.short);
    expect(fields.errors).toEqual({});
  });
});

describe('PIN rules (T2)', () => {
  it('are exactly 6 digits', () => {
    for (const pin of ['135790', '000000']) expect(isPin(pin)).toBe(true);
    for (const other of ['13579', '1357901', '13579a', '١٣٥٧٩٠', 135790, null]) expect(isPin(other), String(other)).toBe(false);
  });

  it('refuse the easiest to guess, and only those', () => {
    for (const pin of ['000000', '999999', '123456', '654321', '890123', '210987', '121212', '123123', '112233', '147258']) expect(commonPin(pin), pin).toBe(true);
    for (const pin of ['135790', '864213', '975310', '204816']) expect(commonPin(pin), pin).toBe(false);
  });
});

describe('the lockout (5.4, T24)', () => {
  it('lasts 15 minutes, then doubles, never past an hour', () => {
    expect([0, 1, 2, 3, 9].map((earlier) => lockLength(earlier) / 60_000)).toEqual([15, 30, 60, 60, 60]);
    expect(LOCK.tries).toBe(5);
    expect(LOCK.codeFrom).toBe(3);
  });
});

describe('settings the Worker refuses (T18)', () => {
  it("accepts this Mac's made-up settings", () => {
    expect(misconfigured(fakeEnv())).toBeNull();
  });

  const cases: [Partial<Env>, string][] = [
    [{ ENVIRONMENT: 'production', SITE_ORIGIN: 'https://example.org' }, 'test_code_in_production'],
    [{ ENVIRONMENT: 'alpha', SITE_ORIGIN: 'https://example.org', ALPHA_TEST_CODE: undefined }, 'test_code_missing'],
    [{ PIN_PEPPER: 'short' }, 'secret_missing'],
    [{ CARE_API: 'maybe' }, 'care_api'],
    [{ PIN_COST: 'cheap' }, 'pin_cost'],
    // The lead's call 1: production takes the library's cost only, as it takes no test code.
    [{ ENVIRONMENT: 'production', SITE_ORIGIN: 'https://example.org', ALPHA_TEST_CODE: undefined }, 'pin_cost_in_production'],
    [{ SITE_ORIGIN: `${ORIGIN}/` }, 'site_origin'],
    [{ ENVIRONMENT: 'alpha', SITE_ORIGIN: 'http://example.org' }, 'site_origin'],
    // A config without the public auth routes' per-client limit (review TB-R4).
    [{ AUTH_LIMIT: undefined }, 'auth_limit_missing'],
  ];
  it.each(cases)('refuses %o', (over, code) => {
    expect(misconfigured(fakeEnv(over))).toBe(code);
  });

  const production = { ENVIRONMENT: 'production', SITE_ORIGIN: 'https://example.org', ALPHA_TEST_CODE: undefined, PIN_COST: 'library' } as const;

  it('refuses production while any retention period is a placeholder (decision 5)', () => {
    expect(PLACEHOLDERS.length).toBeGreaterThan(0);
    expect(misconfigured(fakeEnv(production))).toBe('retention_placeholders');
    expect(misconfigured(fakeEnv({ ENVIRONMENT: 'alpha', SITE_ORIGIN: 'https://example.org' }))).toBeNull();
  });

  // After every other reason, as auth_limit_missing was added, so their order doesn't change.
  it('refuses production, last, while the consent version in force is a draft (decisions MC6 and MC7)', () => {
    // A draft is in force: when decision 5's wording comes with a version of its own, this changes with it.
    expect(NOTICE_DRAFT_PREFIX).toBe('care-draft-');
    expect(isDraftNotice(NOTICE_VERSION)).toBe(true);
    expect(misconfigured(fakeEnv(production), [])).toBe('consent_draft');
    expect(misconfigured(fakeEnv(production))).toBe('retention_placeholders');
    expect(misconfigured(fakeEnv({ ...production, AUTH_LIMIT: undefined }), [])).toBe('auth_limit_missing');
  });

  it('refuses production on any version starting care-draft-, not only the first draft (the draft rule)', () => {
    for (const draft of ['care-draft-1', 'care-draft-2', 'care-draft-2027-01']) {
      expect(misconfigured(fakeEnv(production), [], draft), draft).toBe('consent_draft');
    }
    // The rule is the prefix: a final-shaped version passes, even one that names a draft elsewhere.
    for (const final of ['care-2027-01', 'care-2026-12-01', 'care-final-draft-1']) {
      expect(misconfigured(fakeEnv(production), [], final), final).toBeNull();
    }
  });

  it('never refuses the alpha or this Mac for a draft: their pages mark it as one (MC6)', () => {
    for (const draft of [NOTICE_VERSION, 'care-draft-1', 'care-draft-2']) {
      expect(misconfigured(fakeEnv({ ENVIRONMENT: 'alpha', SITE_ORIGIN: 'https://example.org' }), [], draft), `alpha ${draft}`).toBeNull();
      expect(misconfigured(fakeEnv(), [], draft), `local ${draft}`).toBeNull();
    }
  });

  it("accepts production with the library's cost, no test code, every period set and a consent version that isn't a draft", () => {
    expect(misconfigured(fakeEnv(production), [], 'care-2027-01')).toBeNull();
  });
});
