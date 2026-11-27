// A log-in racing a PIN reset keeps no session (review TB-R7). The log-in reads the PIN hash before
// and after its check; if a reset wrote a new one in between, the session it started ends at once
// and it answers as a wrong PIN does. (The reset, for its part, ends every session again after the
// library's own ending: routes/auth.ts.) The route on the real schema, with a stand-in account
// library. Made-up people only.
import { describe, expect, it } from 'vitest';
import { makeApp } from '../../../worker/app.ts';
import { addPerson } from '../../../worker/db/people.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import type { Accounts } from '../../../worker/sessions.ts';
import { fakeAccounts, fakeEnv, ORIGIN } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const USER = 'madeUpRacingLogin000000000000001';
const PHONE = '+639000000601';

/** A right PIN, while the stand-in library's stored hash reads as `hashes`, in turn. */
async function logIn(hashes: string[]) {
  const { db, raw } = sqlite();
  raw
    .prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, ?, 1)')
    .run(USER, 'account', `${USER}@users.invalid`, 'x', 'x', PHONE);
  await addPerson(db, 0, 'r', { userId: USER, role: 'patient', displayName: 'Sample patient', lang: 'en', noticeVersion: 'care-draft-1' });
  const ended: string[] = [];
  const reads = [...hashes];
  const accounts: Accounts = {
    ...fakeAccounts(null),
    pinHashOf: async () => reads.shift() ?? null,
    signIn: async () => ({ ok: true, started: { userId: USER, cookies: ['__Secure-tbph.session_token=made-up-token; Path=/'] } }),
    endAll: async (userId) => {
      ended.push(userId);
    },
  };
  const response = await makeApp(ROUTES, () => accounts).fetch(
    new Request(`${ORIGIN}/api/v1/auth/login`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: PHONE, pin: '135790' }) }),
    fakeEnv({ DB: db }),
  );
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null, cookie: response.headers.get('set-cookie'), ended, reads };
}

describe('a log-in racing a PIN reset (review TB-R7)', () => {
  it('ends the session it started, and answers as a wrong PIN, when the hash changed during the check', async () => {
    const raced = await logIn(['made-up-old-hash', 'made-up-new-hash']);
    expect([raced.status, raced.json]).toEqual([401, { error: { code: 'invalid_login' } }]);
    expect(raced.ended).toEqual([USER]);
    expect(raced.cookie).toBeNull();
  });

  it('logs in as before when the hash stayed the same, reading it once before and once after', async () => {
    const plain = await logIn(['made-up-hash', 'made-up-hash']);
    expect(plain.status).toBe(200);
    expect(plain.ended).toEqual([]);
    expect(plain.reads).toEqual([]);
  });
});
