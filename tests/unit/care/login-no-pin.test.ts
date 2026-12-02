// A log-in for an account with no PIN yet (a seeded admin before admin-setup) does the work an
// unknown number's does: one PIN hash, and the same answer (T20, auth-5). The route on the real
// schema, with a stand-in account library that counts the PIN hashes the real one makes:
// - the library's sign-in refuses an account with no PIN before any hash (Better Auth 1.7.18's
//   phone-number sign-in), so the stand-in's signIn counts none for it;
// - accounts.ts's signIn hashes its dummy for an unknown number, so the stand-in counts one;
// - checkPin hashes the dummy for an account with no PIN, so the stand-in counts one.
// A model of the library, not the library: unit tests never load it (hygiene.test.ts). Made-up
// people only.
import { describe, expect, it } from 'vitest';
import { makeApp } from '../../../worker/app.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import type { Accounts } from '../../../worker/sessions.ts';
import { fakeAccounts, fakeEnv, ORIGIN } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const ADMIN = 'madeUpSeededAdmin000000000000001';
const ADMIN_PHONE = '+639000000621';
const UNKNOWN_PHONE = '+639000000622';

/** A log-in with a PIN for `phone`, which has no PIN to check: the seeded admin's, or no account's. */
async function logIn(phone: string) {
  const { db, raw } = sqlite();
  raw
    .prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, ?, 1)')
    .run(ADMIN, 'account', `${ADMIN}@users.invalid`, 'x', 'x', ADMIN_PHONE);
  raw.prepare("INSERT INTO profiles (user_id, role, display_name, lang, created_at, updated_at) VALUES (?, 'admin', 'Sample admin', 'en', 0, 0)").run(ADMIN);
  const hashes: string[] = [];
  const accounts: Accounts = {
    ...fakeAccounts(null),
    pinHashOf: async () => null,
    signIn: async (number) => {
      if (number === ADMIN_PHONE) return { ok: false, userId: ADMIN };
      hashes.push('signIn: the dummy');
      return { ok: false, userId: null };
    },
    checkPin: async () => (hashes.push('checkPin: the dummy'), false),
  };
  const response = await makeApp(ROUTES, () => accounts).fetch(
    new Request(`${ORIGIN}/api/v1/auth/login`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, pin: '135790' }) }),
    fakeEnv({ DB: db }),
  );
  return { status: response.status, text: await response.text(), hashes };
}

describe('a log-in for an account with no PIN yet (T20, auth-5)', () => {
  it("costs one PIN hash, as an unknown number's log-in does, and gets the same answer", async () => {
    const admin = await logIn(ADMIN_PHONE);
    const unknown = await logIn(UNKNOWN_PHONE);
    expect(admin.hashes).toEqual(['checkPin: the dummy']);
    expect(unknown.hashes).toEqual(['signIn: the dummy']);
    expect([admin.status, admin.text]).toEqual([401, '{"error":{"code":"invalid_login"}}']);
    expect([unknown.status, unknown.text]).toEqual([admin.status, admin.text]);
  });
});
