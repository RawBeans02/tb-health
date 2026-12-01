// A log-in that needs a code (T24: from the third lockout on) checks the PIN once, whether the code
// was right or wrong, so the time taken doesn't tell a right code from a wrong one (T20; review
// TB-R8). Both answer as a wrong PIN does. The route on the real schema, with a stand-in account
// library that counts its PIN checks. Made-up people only.
import { describe, expect, it } from 'vitest';
import { makeApp } from '../../../worker/app.ts';
import { phoneKey, sendCode } from '../../../worker/codes.ts';
import { addPerson } from '../../../worker/db/people.ts';
import { LOCK } from '../../../worker/guard.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import type { Accounts } from '../../../worker/sessions.ts';
import { fakeAccounts, fakeEnv, ORIGIN } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const USER = 'madeUpCodedLogin0000000000000001';
const PHONE = '+639000000602';
const RIGHT_CODE = fakeEnv().ALPHA_TEST_CODE as string;
const WRONG_CODE = '111111';

/** A log-in with a wrong PIN and `code`, for a number whose last lock has run out. */
async function logIn(code: string) {
  const { db, raw } = sqlite();
  const env = fakeEnv({ DB: db });
  const now = Date.now();
  raw
    .prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, ?, 1)')
    .run(USER, 'account', `${USER}@users.invalid`, 'x', 'x', PHONE);
  await addPerson(db, 0, 'r', { userId: USER, role: 'patient', displayName: 'Sample patient', lang: 'en', noticeVersion: 'care-draft-1' });
  raw.prepare('INSERT INTO login_guards (phone_hmac, failures, window_start, locked_until, lockouts) VALUES (?, 0, ?, ?, ?)').run(await phoneKey(env, PHONE), now, now - 1, LOCK.codeFrom);
  raw.prepare('INSERT INTO signup_allowlist (phone_e164, label, added_at) VALUES (?, ?, ?)').run(PHONE, 'tester', now);
  // The number has an account and is at its third lockout, so a log-in code is made (review TB-R5).
  await sendCode(env, PHONE, 'login', now, 'made-up-request', async () => true);
  const checks: string[] = [];
  const accounts: Accounts = {
    ...fakeAccounts(null),
    pinHashOf: async () => 'made-up-hash',
    findByPhone: async () => ({ userId: USER, hasPin: true }),
    // Each stands for the real library's one PIN hash. The PIN is always wrong here.
    signIn: async () => (checks.push('signIn'), { ok: false, userId: USER }),
    checkPin: async () => (checks.push('checkPin'), false),
  };
  const response = await makeApp(ROUTES, () => accounts).fetch(
    new Request(`${ORIGIN}/api/v1/auth/login`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: PHONE, pin: '135790', code }) }),
    env,
  );
  return { status: response.status, json: (await response.json()) as unknown, checks };
}

describe('a log-in that needs a code (T24; review TB-R8)', () => {
  it('checks the PIN once for a wrong code, as for a right code with a wrong PIN, and answers the same', async () => {
    expect(WRONG_CODE).not.toBe(RIGHT_CODE);
    const wrong = await logIn(WRONG_CODE);
    const right = await logIn(RIGHT_CODE);
    expect(wrong.checks).toEqual(['checkPin']);
    expect(right.checks).toEqual(['signIn']);
    expect([wrong.status, wrong.json]).toEqual([401, { error: { code: 'invalid_login' } }]);
    expect([right.status, right.json]).toEqual([401, { error: { code: 'invalid_login' } }]);
  });
});
