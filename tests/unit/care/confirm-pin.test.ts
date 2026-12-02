// The PIN again (routes/auth.ts confirmPin) for an account with no phone number: the lockout counts
// tries by number, so such an account's PIN is never checked, and every route that asks for it
// answers as for a wrong PIN, doing nothing (T2). No account has no number today: sign-up and the
// seed set it. The routes on the real schema, with a stand-in account library whose checkPin would
// say yes. Made-up people only.
import { describe, expect, it } from 'vitest';
import { makeApp } from '../../../worker/app.ts';
import { addPerson } from '../../../worker/db/people.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import type { Accounts } from '../../../worker/sessions.ts';
import { fakeAccounts, fakeEnv, ORIGIN } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const USER = 'madeUpNoNumber000000000000000001';

describe('the PIN again, for an account with no phone number (T2)', () => {
  it('refuses log out everywhere, the download and the deletion as a wrong PIN, never checks the PIN, and does nothing', async () => {
    const { db, raw } = sqlite();
    raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?)').run(USER, 'account', `${USER}@users.invalid`, 'x', 'x');
    await addPerson(db, 0, 'r', { userId: USER, role: 'patient', displayName: 'Sample patient', lang: 'en', noticeVersion: 'care-draft-1' });
    const done: string[] = [];
    const accounts: Accounts = {
      ...fakeAccounts(USER),
      phoneOf: async () => null,
      checkPin: async () => (done.push('checkPin'), true),
      signOut: async () => (done.push('signOut'), ['__Host-made-up.session=; Max-Age=0']),
      endAll: async () => {
        done.push('endAll');
      },
    };
    const app = makeApp(ROUTES, () => accounts);
    for (const path of ['/auth/logout-all', '/me/export', '/me/delete']) {
      const response = await app.fetch(
        new Request(`${ORIGIN}/api/v1${path}`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: '135790' }) }),
        fakeEnv({ DB: db }),
      );
      expect([path, response.status, await response.text()]).toEqual([path, 401, '{"error":{"code":"invalid_pin"}}']);
    }
    expect(done).toEqual([]);
    expect(raw.prepare('SELECT count(*) AS n FROM profiles WHERE user_id = ?').get(USER)).toEqual({ n: 1 });
    expect(raw.prepare("SELECT count(*) AS n FROM audit_log WHERE action IN ('export', 'logout_all', 'account_deleted')").get()).toEqual({ n: 0 });
  });
});
