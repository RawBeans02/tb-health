// In the alpha, a PIN reset by code is refused for any account that already has a PIN, as for an
// admin (review TB-R2; decision MC12): every tester holds the same test code. The refusal is the
// answer a wrong code gets, and the same as for a listed number with no account (T20). The API
// suites run as `local`, where the reset still works (tests/api/auth.test.ts), so this runs the
// Worker's own app as the alpha: the real schema, the real code table and the router, with a
// stand-in account library. Made-up people only.
import { describe, expect, it } from 'vitest';
import { makeApp } from '../../../worker/app.ts';
import { phoneKey } from '../../../worker/codes.ts';
import type { Environment } from '../../../worker/env.ts';
import { addPerson } from '../../../worker/db/people.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import type { Accounts } from '../../../worker/sessions.ts';
import { fakeAccounts, fakeEnv } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const SITE = 'https://alpha.example.org';
const PATIENT = { id: 'madeUpResetPatient00000000000001', phone: '+639000000611' };
const WORKER = { id: 'madeUpResetWorker000000000000001', phone: '+639000000612' };
const UNKNOWN = '+639000000613';
const TEST_CODE = '246810';
const NEW_PIN = '864213';

async function setUp(environment: Environment) {
  const { db, raw } = sqlite();
  const now = Date.now();
  for (const who of [PATIENT, WORKER]) {
    raw
      .prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, ?, 1)')
      .run(who.id, 'account', `${who.id}@users.invalid`, 'x', 'x', who.phone);
  }
  await addPerson(db, now, 'r', { userId: PATIENT.id, role: 'patient', displayName: 'Sample patient', lang: 'en', noticeVersion: 'care-draft-1' });
  await addPerson(db, now, 'r', { userId: WORKER.id, role: 'worker', displayName: 'Sample worker', lang: 'en', noticeVersion: 'care-draft-1', facilityId: 'sample-facility' });
  raw.prepare('UPDATE workers SET verified_at = ?, verification_note = ? WHERE user_id = ?').run(now, 'Called the facility', WORKER.id);
  for (const phone of [PATIENT.phone, WORKER.phone, UNKNOWN]) raw.prepare('INSERT INTO signup_allowlist (phone_e164, label, added_at) VALUES (?, ?, ?)').run(phone, 'tester', now);

  const calls: string[] = [];
  // Every finished sign-up has a PIN: the stand-in library says so for both accounts.
  const accounts: Accounts = {
    ...fakeAccounts(null),
    findByPhone: async (phone) => {
      const row = raw.prepare('SELECT id FROM "user" WHERE phoneNumber = ?').get(phone) as { id: string } | undefined;
      return row ? { userId: row.id, hasPin: true } : null;
    },
    resetPin: async () => {
      calls.push('resetPin');
      return true;
    },
    endAll: async () => {
      calls.push('endAll');
    },
  };
  const env = fakeEnv({ DB: db, ENVIRONMENT: environment, SITE_ORIGIN: environment === 'local' ? 'http://127.0.0.1:8790' : SITE, ALPHA_TEST_CODE: TEST_CODE });
  const app = makeApp(ROUTES, () => accounts);
  const post = async (path: string, body: unknown) => {
    const response = await app.fetch(
      new Request(`${env.SITE_ORIGIN}/api/v1${path}`, { method: 'POST', headers: { Origin: env.SITE_ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      env,
    );
    return { status: response.status, text: await response.text(), headers: [...response.headers].filter(([name]) => name !== 'date') };
  };
  /** A reset code asked for, as a tester would, then the reset with the test code. */
  const reset = async (phone: string) => {
    expect((await post('/auth/code', { phone, purpose: 'reset' })).status).toBe(202);
    return post('/auth/reset-pin', { phone, code: TEST_CODE, pin: NEW_PIN });
  };
  // A guard row with two lockouts: a reset by code clears them (afterReset), a refusal mustn't.
  const key = (phone: string) => phoneKey(env, phone);
  raw.prepare('INSERT INTO login_guards (phone_hmac, failures, window_start, lockouts, wrong_since_login, last_try_at) VALUES (?, 0, ?, 2, 10, ?)').run(await key(PATIENT.phone), now, now);
  const guard = async (phone: string) => raw.prepare('SELECT failures, lockouts, wrong_since_login FROM login_guards WHERE phone_hmac = ?').get(await key(phone));
  const codes = () => raw.prepare("SELECT count(*) AS n FROM codes WHERE purpose = 'reset'").get();
  const resets = () => raw.prepare("SELECT count(*) AS n FROM audit_log WHERE action = 'pin_reset'").get();
  const verified = () => raw.prepare('SELECT verified_at IS NOT NULL AS verified, verification_note FROM workers WHERE user_id = ?').get(WORKER.id);
  return { reset, calls, guard, codes, resets, verified };
}

describe('a PIN reset by code in the alpha (review TB-R2, MC12)', () => {
  it('refuses a patient with a PIN as a wrong code, changing nothing, with the answer a listed number with no account gets (T20)', async () => {
    const alpha = await setUp('alpha');
    const refused = await alpha.reset(PATIENT.phone);
    expect([refused.status, refused.text]).toEqual([401, '{"error":{"code":"invalid_code"}}']);
    const unknown = await alpha.reset(UNKNOWN);
    expect(unknown).toEqual(refused);
    // The code was checked and spent; nothing else moved: no new PIN, no sessions ended, the lockouts kept, no audit row.
    expect(alpha.codes()).toEqual({ n: 0 });
    expect(alpha.calls).toEqual([]);
    expect(await alpha.guard(PATIENT.phone)).toEqual({ failures: 0, lockouts: 2, wrong_since_login: 10 });
    expect(alpha.resets()).toEqual({ n: 0 });
  });

  it("refuses a verified health worker the same way, keeping their verification", async () => {
    const alpha = await setUp('alpha');
    const refused = await alpha.reset(WORKER.phone);
    expect([refused.status, refused.text]).toEqual([401, '{"error":{"code":"invalid_code"}}']);
    expect(alpha.verified()).toEqual({ verified: 1, verification_note: 'Called the facility' });
    expect(alpha.calls).toEqual([]);
    expect(alpha.resets()).toEqual({ n: 0 });
  });

  it('still resets on this Mac, as 5.3 describes and the API suites check', async () => {
    const local = await setUp('local');
    const done = await local.reset(PATIENT.phone);
    expect(done.status).toBe(204);
    expect(local.calls).toEqual(['resetPin', 'endAll']);
    expect(await local.guard(PATIENT.phone)).toEqual({ failures: 0, lockouts: 0, wrong_since_login: 10 });
    expect(local.resets()).toEqual({ n: 1 });
  });
});
