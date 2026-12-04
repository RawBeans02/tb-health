// The Worker's SQL against the real schema (migrations 0001 to 0007), on Node's own SQLite through
// a stand-in for D1's API (MY-CARE-PLAN 8.2; the lead's call on data-A4). It reaches what the API
// tests can't easily: an invitation reopened after a failed sign-up, every guard and code step in
// order, and the people functions one by one. D1 is SQLite; db.batch() is one transaction in both.
// Made-up data only: numbers in the +63900000000n pattern, "Sample" names.
import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { checkCode, claimSend, phoneKey, sendCode, SENDS } from '../../../worker/codes.ts';
import {
  addPerson,
  allowListed,
  allowlistAdd,
  allowlistRemove,
  auditPinReset,
  clearVerification,
  issueInvitation,
  markSeen,
  openInvitation,
  reopenInvitation,
  updateProfile,
  useInvitation,
  verifyWorker,
} from '../../../worker/db/people.ts';
import { hmac } from '../../../worker/crypto.ts';
import { afterReset, beginAttempt, LOCK, lock, lockLength, standing, succeed, uncount } from '../../../worker/guard.ts';
import type { PhoneKey } from '../../../worker/phone-key.ts';
import { fakeEnv } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;
const P = (n: number) => `+63900000000${n}`;

/** A library user row, as the account library writes one (0001). */
function user(raw: DatabaseSync, id: string, phone: string): void {
  raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, ?, 1)').run(id, 'account', `${id}@users.invalid`, 'x', 'x', phone);
}

describe('people (db/people.ts against the schema)', () => {
  it('adds a patient: profile, consent and audit rows in one batch', async () => {
    const { db, raw } = sqlite();
    user(raw, 'u1', P(1));
    await addPerson(db, NOW, 'r1', { userId: 'u1', role: 'patient', displayName: 'Sample patient', lang: 'fil', noticeVersion: 'care-draft-1' });
    expect(raw.prepare('SELECT role, display_name, lang, adult_confirmed_at FROM profiles').all()).toEqual([{ role: 'patient', display_name: 'Sample patient', lang: 'fil', adult_confirmed_at: NOW }]);
    expect(raw.prepare('SELECT kind, notice_version, lang FROM consents').all()).toEqual([{ kind: 'health_records', notice_version: 'care-draft-1', lang: 'fil' }]);
    expect(raw.prepare('SELECT action FROM audit_log ORDER BY id').all()).toEqual([{ action: 'signup' }, { action: 'consent_agreed' }]);
    expect(raw.prepare('SELECT count(*) AS n FROM workers').get()).toEqual({ n: 0 });
  });

  it('marks an account as used at sign-up, then at most once a day (0007, for the retention job)', async () => {
    const { db, raw } = sqlite();
    user(raw, 'u1', P(1));
    await addPerson(db, NOW, 'r1', { userId: 'u1', role: 'patient', displayName: 'Sample patient', lang: 'en', noticeVersion: 'care-draft-1' });
    const seen = () => (raw.prepare("SELECT last_seen_at FROM profiles WHERE user_id = 'u1'").get() as { last_seen_at: number }).last_seen_at;
    expect(seen()).toBe(NOW);
    await markSeen(db, 'u1', NOW + 60 * MINUTE);
    expect(seen()).toBe(NOW);
    await markSeen(db, 'u1', NOW + 24 * 60 * MINUTE);
    expect(seen()).toBe(NOW + 24 * 60 * MINUTE);
  });

  it('opens an invitation only for its number, while open; uses it once; reopens it for the same user only (auth-6)', async () => {
    const { db, raw } = sqlite();
    user(raw, 'admin', P(9));
    user(raw, 'u3', P(3));
    const key = 'made-up-unit-test-code-key-0000000003';
    const made = await issueInvitation({ db, now: NOW, requestId: 'r', actorId: 'admin' }, key, { phone: P(3), facilityId: 'sample-facility' });
    const hash = await hmac(key, 'invite', made.code);
    expect(await openInvitation(db, hash, P(4), NOW)).toBeNull();
    expect(await openInvitation(db, hash, P(3), made.expiresAt)).toBeNull();
    expect(await openInvitation(db, hash, P(3), NOW)).toEqual({ id: made.id, facilityId: 'sample-facility' });
    expect(await useInvitation(db, made.id, 'u3', NOW)).toBe(true);
    expect(await useInvitation(db, made.id, 'u3', NOW)).toBe(false);
    // Spent by an account that made its profile: closed (a sign-up that didn't is below, G1-3).
    await addPerson(db, NOW, 'r', { userId: 'u3', role: 'patient', displayName: 'Sample patient', lang: 'en', noticeVersion: 'care-draft-1' });
    expect(await openInvitation(db, hash, P(3), NOW)).toBeNull();
    await reopenInvitation(db, made.id, 'someone-else');
    expect(await openInvitation(db, hash, P(3), NOW)).toBeNull();
    await reopenInvitation(db, made.id, 'u3');
    expect(await openInvitation(db, hash, P(3), NOW)).not.toBeNull();
  });

  it("counts an invitation as open for the retry of a sign-up for its number that spent it and never made a profile; never one another number's account spent (G1-3)", async () => {
    const { db, raw } = sqlite();
    user(raw, 'admin', P(9));
    user(raw, 'u3', P(3));
    user(raw, 'u4', P(4));
    const key = 'made-up-unit-test-code-key-0000000003';
    const made = await issueInvitation({ db, now: NOW, requestId: 'r', actorId: 'admin' }, key, { phone: P(3), facilityId: 'sample-facility' });
    const hash = await hmac(key, 'invite', made.code);
    expect(await useInvitation(db, made.id, 'u3', NOW)).toBe(true);
    expect(await openInvitation(db, hash, P(3), NOW)).toEqual({ id: made.id, facilityId: 'sample-facility' });
    expect(await openInvitation(db, hash, P(4), NOW)).toBeNull();
    expect(await openInvitation(db, hash, P(3), made.expiresAt)).toBeNull();
    raw.prepare('UPDATE invitations SET used_by = ? WHERE id = ?').run('u4', made.id);
    expect(await openInvitation(db, hash, P(3), NOW)).toBeNull();
    raw.prepare('UPDATE invitations SET used_by = ? WHERE id = ?').run('u3', made.id);
    await addPerson(db, NOW, 'r', { userId: 'u3', role: 'patient', displayName: 'Sample patient', lang: 'en', noticeVersion: 'care-draft-1' });
    expect(await openInvitation(db, hash, P(3), NOW)).toBeNull();
  });

  it('adds a worker with a code; a reset clears the verification, and an admin can verify again (T1)', async () => {
    const { db, raw } = sqlite();
    user(raw, 'admin', P(9));
    user(raw, 'w1', P(3));
    await addPerson(db, NOW, 'r', { userId: 'w1', role: 'worker', displayName: 'Sample worker', lang: 'en', noticeVersion: 'care-draft-1', facilityId: 'sample-facility' });
    expect(raw.prepare('SELECT facility_id, length(share_code) AS n, verified_at FROM workers').get()).toEqual({ facility_id: 'sample-facility', n: 8, verified_at: null });
    const admin = { db, now: NOW, requestId: 'r', actorId: 'admin' };
    await verifyWorker(admin, 'w1', 'Called the facility', 'Sample worker');
    await clearVerification(db, 'w1');
    expect(raw.prepare('SELECT verified_at, verified_by, verification_note FROM workers').get()).toEqual({ verified_at: null, verified_by: null, verification_note: null });
    await auditPinReset(db, NOW, 'r', 'w1', 'worker');
    await verifyWorker(admin, 'w1', 'Called the facility again', 'Sample worker');
    expect(raw.prepare("SELECT count(*) AS n FROM audit_log WHERE action IN ('pin_reset', 'worker_verified')").get()).toEqual({ n: 3 });
  });

  it('verifies under the name the admin checked only: a rename since gives 409 name_changed, with no change and no row (review TB-R9)', async () => {
    const { db, raw } = sqlite();
    user(raw, 'admin', P(9));
    user(raw, 'w1', P(3));
    await addPerson(db, NOW, 'r', { userId: 'w1', role: 'worker', displayName: 'Sample worker', lang: 'en', noticeVersion: 'care-draft-1', facilityId: 'sample-facility' });
    raw.prepare("UPDATE profiles SET display_name = 'Sample colleague' WHERE user_id = 'w1'").run();
    const admin = { db, now: NOW, requestId: 'r', actorId: 'admin' };
    await expect(verifyWorker(admin, 'w1', 'Called the facility', 'Sample worker')).rejects.toMatchObject({ status: 409, code: 'name_changed' });
    expect(raw.prepare('SELECT verified_at FROM workers').get()).toEqual({ verified_at: null });
    expect(raw.prepare("SELECT count(*) AS n FROM audit_log WHERE action = 'worker_verified'").get()).toEqual({ n: 0 });
    await verifyWorker(admin, 'w1', 'Called the facility', 'Sample colleague');
    expect(raw.prepare('SELECT verified_by FROM workers').get()).toEqual({ verified_by: 'admin' });
    await expect(verifyWorker(admin, 'w1', 'Called the facility', 'Sample colleague')).rejects.toMatchObject({ status: 409, code: 'already_verified' });
  });

  it('changes a profile, and adds and removes allow-list numbers', async () => {
    const { db, raw } = sqlite();
    user(raw, 'u1', P(1));
    user(raw, 'admin', P(9));
    await addPerson(db, NOW, 'r', { userId: 'u1', role: 'patient', displayName: 'Sample patient', lang: 'en', noticeVersion: 'care-draft-1' });
    await updateProfile({ db, now: NOW + 1, requestId: 'r', actorId: 'u1' }, { lang: 'fil' });
    expect(raw.prepare('SELECT display_name, lang, updated_at FROM profiles').get()).toEqual({ display_name: 'Sample patient', lang: 'fil', updated_at: NOW + 1 });
    const admin = { db, now: NOW, requestId: 'r', actorId: 'admin' };
    await allowlistAdd(admin, P(5), 'tester 5');
    expect(await allowListed(db, P(5))).toBe(true);
    await allowlistRemove(admin, P(5));
    expect(await allowListed(db, P(5))).toBe(false);
  });
});

describe('the lockout (guard.ts against the schema; data-A1, T24)', () => {
  const key = 'made-up-guard-key' as PhoneKey;

  it('counts each try before its PIN, locks at the 5th, refuses while locked, and doubles the next lock', async () => {
    const { db, raw } = sqlite();
    const places: number[] = [];
    for (let i = 0; i < LOCK.tries; i++) {
      const attempt = await beginAttempt(db, key, NOW);
      if (attempt.counted) places.push(attempt.failures);
    }
    expect(places).toEqual([1, 2, 3, 4, 5]);
    expect(await lock(db, key, 0, NOW)).toBe(true);
    expect(await lock(db, key, 0, NOW)).toBe(false);
    expect(await beginAttempt(db, key, NOW + MINUTE)).toEqual({ counted: false, lockedMs: lockLength(0) - MINUTE });
    expect(raw.prepare('SELECT failures, lockouts, wrong_since_login FROM login_guards').get()).toEqual({ failures: 0, lockouts: 1, wrong_since_login: 5 });
    const later = NOW + lockLength(0) + 1;
    for (let i = 0; i < LOCK.tries; i++) await beginAttempt(db, key, later);
    await lock(db, key, 1, later);
    expect((await standing(db, key, later)).lockedMs).toBe(lockLength(1));
  });

  it("keeps the last counted try's time, for the retention job (0007), and not a refused try's", async () => {
    const { db, raw } = sqlite();
    await beginAttempt(db, key, NOW);
    await beginAttempt(db, key, NOW + MINUTE);
    expect(raw.prepare('SELECT last_try_at FROM login_guards').get()).toEqual({ last_try_at: NOW + MINUTE });
    for (let i = 0; i < LOCK.tries; i++) await beginAttempt(db, key, NOW + 2 * MINUTE);
    await lock(db, key, 0, NOW + 2 * MINUTE);
    await beginAttempt(db, key, NOW + 3 * MINUTE);
    expect(raw.prepare('SELECT last_try_at FROM login_guards').get()).toEqual({ last_try_at: NOW + 2 * MINUTE });
  });

  it('gives a try past the 5th its own place, so it can be refused unchecked, and that try can lock', async () => {
    const { db } = sqlite();
    for (let i = 0; i < 6; i++) await beginAttempt(db, key, NOW);
    expect(await lock(db, key, 0, NOW)).toBe(true);
    expect((await standing(db, key, NOW)).lockedMs).toBe(lockLength(0));
  });

  it("reports the wrong tries at a right PIN and clears the record; log-out-everywhere's right PIN only uncounts itself", async () => {
    const { db, raw } = sqlite();
    for (let i = 0; i < 3; i++) await beginAttempt(db, key, NOW);
    const right = await beginAttempt(db, key, NOW);
    await uncount(db, key);
    expect(raw.prepare('SELECT failures, wrong_since_login FROM login_guards').get()).toEqual({ failures: 3, wrong_since_login: 3 });
    const login = await beginAttempt(db, key, NOW);
    expect(login.counted && (await succeed(db, key, login))).toBe(3);
    expect(raw.prepare('SELECT count(*) AS n FROM login_guards').get()).toEqual({ n: 0 });
    expect(right.counted).toBe(true);
  });

  it('asks for a code from the third lockout; a reset clears the locks but keeps T24 count', async () => {
    const { db, raw } = sqlite();
    raw.prepare('INSERT INTO login_guards (phone_hmac, failures, window_start, lockouts, wrong_since_login) VALUES (?, 0, ?, 3, 15)').run(key, NOW);
    expect(await standing(db, key, NOW)).toEqual({ lockedMs: 0, needsCode: true });
    await afterReset(db, key);
    expect(raw.prepare('SELECT failures, locked_until, lockouts, wrong_since_login FROM login_guards').get()).toEqual({ failures: 0, locked_until: null, lockouts: 0, wrong_since_login: 15 });
  });
});

describe('codes (codes.ts against the schema; data-A2, codes-1, T1, T19)', () => {
  /** sendCode's account lookup, which only a log-in code asks. */
  const notAsked = async (): Promise<boolean> => {
    throw new Error('asked for a sign-up or reset code');
  };

  it('holds 3 a number an hour and 5 a day for sign-up and reset, and the daily cap, counting in one statement', async () => {
    const { db, raw } = sqlite();
    const sent = [];
    for (let i = 0; i < 4; i++) sent.push(await claimSend(db, 'k1' as PhoneKey, 'signup', NOW + i));
    expect(sent).toEqual(['ok', 'ok', 'ok', 'number']);
    for (let i = 0; i < 3; i++) sent.push(await claimSend(db, 'k1' as PhoneKey, 'reset', NOW + 2 * 60 * MINUTE + i));
    expect(sent.slice(4)).toEqual(['ok', 'ok', 'number']);
    const insert = raw.prepare("INSERT INTO code_sends (phone_hmac, purpose, sent_at) VALUES (?, 'signup', ?)");
    for (let i = 0; i < SENDS.daily; i++) insert.run(`other-${i}`, NOW + i);
    expect(await claimSend(db, 'k2' as PhoneKey, 'signup', NOW + 3 * 60 * MINUTE)).toBe('daily');
  });

  it("gives log-in codes a cap of their own: 3 an hour, outside the number's daily 5 and outside the daily cap (t24-1; review TB-R5)", async () => {
    const { db, raw } = sqlite();
    const sent = [];
    // The number's sign-up and reset codes are used up for the day...
    for (let i = 0; i < 5; i++) sent.push(await claimSend(db, 'k1' as PhoneKey, i < 3 ? 'signup' : 'reset', NOW - 3 * 60 * MINUTE + i * 60 * MINUTE));
    expect(sent).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
    expect(await claimSend(db, 'k1' as PhoneKey, 'reset', NOW)).toBe('number');
    // ...but its owner still gets 3 log-in codes an hour.
    const login = [];
    for (let i = 0; i < 4; i++) login.push(await claimSend(db, 'k1' as PhoneKey, 'login', NOW + i));
    expect(login).toEqual(['ok', 'ok', 'ok', 'number']);
    expect(await claimSend(db, 'k1' as PhoneKey, 'login', NOW + 61 * MINUTE)).toBe('ok');
    // The daily cap on sign-up and reset codes, full, holds them but not a log-in code (MC13).
    const insert = raw.prepare('INSERT INTO code_sends (phone_hmac, purpose, sent_at) VALUES (?, ?, ?)');
    for (let i = 0; i < SENDS.daily; i++) insert.run(`other-${i}`, 'signup', NOW + i);
    expect(await claimSend(db, 'k3' as PhoneKey, 'signup', NOW + 2 * 60 * MINUTE)).toBe('daily');
    expect(await claimSend(db, 'k3' as PhoneKey, 'login', NOW + 2 * 60 * MINUTE)).toBe('ok');
  });

  it('leaves log-in codes out of the daily cap\'s count, so they never fill it (review TB-R5)', async () => {
    const { db, raw } = sqlite();
    const insert = raw.prepare('INSERT INTO code_sends (phone_hmac, purpose, sent_at) VALUES (?, ?, ?)');
    for (let i = 0; i < SENDS.daily - 1; i++) insert.run(`other-${i}`, 'signup', NOW + i);
    for (let i = 0; i < SENDS.daily; i++) insert.run(`login-${i}`, 'login', NOW + i);
    expect(await claimSend(db, 'k1' as PhoneKey, 'reset', NOW + MINUTE)).toBe('ok');
    expect(await claimSend(db, 'k2' as PhoneKey, 'signup', NOW + MINUTE)).toBe('daily');
  });

  it('gives allow-listed numbers the test code; spends it once; 3 wrong tries spend it; it runs out after 5 minutes', async () => {
    const { db, raw } = sqlite();
    const env = fakeEnv({ DB: db });
    raw.prepare("INSERT INTO signup_allowlist (phone_e164, label, added_at) VALUES (?, 'tester 2', 0)").run(P(2));
    await sendCode(env, P(4), 'signup', NOW, 'r', notAsked);
    expect(raw.prepare('SELECT count(*) AS n FROM codes').get()).toEqual({ n: 0 });
    await sendCode(env, P(2), 'signup', NOW, 'r', notAsked);
    expect(await checkCode(env, P(2), 'reset', '246810', NOW)).toBe('invalid');
    expect(await checkCode(env, P(2), 'signup', '000001', NOW)).toBe('invalid');
    expect(await checkCode(env, P(2), 'signup', '000002', NOW)).toBe('invalid');
    expect(await checkCode(env, P(2), 'signup', '246810', NOW)).toBe('ok');
    expect(await checkCode(env, P(2), 'signup', '246810', NOW)).toBe('invalid');
    await sendCode(env, P(2), 'signup', NOW, 'r', notAsked);
    for (const guess of ['000001', '000002', '000003']) expect(await checkCode(env, P(2), 'signup', guess, NOW)).toBe('invalid');
    expect(await checkCode(env, P(2), 'signup', '246810', NOW)).toBe('invalid');
    expect(raw.prepare('SELECT count(*) AS n FROM codes').get()).toEqual({ n: 0 });
    await sendCode(env, P(2), 'reset', NOW, 'r', notAsked);
    expect(await checkCode(env, P(2), 'reset', '246810', NOW + 5 * MINUTE)).toBe('invalid');
    expect(raw.prepare('SELECT count(*) AS n FROM codes').get()).toEqual({ n: 0 });
    // Keys only: no number and no code in the rows (3.3).
    expect(JSON.stringify(raw.prepare('SELECT * FROM code_sends').all())).not.toContain('639000');
    expect(raw.prepare('SELECT phone_hmac FROM code_sends LIMIT 1').get()).toEqual({ phone_hmac: await phoneKey(env, P(2)) });
  });

  it('makes a log-in code only for a number with an account whose log-in needs one now, writing nothing otherwise (review TB-R5)', async () => {
    const { db, raw } = sqlite();
    const env = fakeEnv({ DB: db });
    raw.prepare("INSERT INTO signup_allowlist (phone_e164, label, added_at) VALUES (?, 'tester 2', 0)").run(P(2));
    const written = () => [raw.prepare('SELECT count(*) AS n FROM codes').get(), raw.prepare('SELECT count(*) AS n FROM code_sends').get()];
    const asked: string[] = [];
    const account = (has: boolean) => async (phone: string) => {
      asked.push(phone);
      return has;
    };
    // Not at the code step: no code, no send, though the number has an account.
    await sendCode(env, P(2), 'login', NOW, 'r', account(true));
    expect(written()).toEqual([{ n: 0 }, { n: 0 }]);
    // At its third lockout, with no account: still nothing.
    raw.prepare('INSERT INTO login_guards (phone_hmac, failures, window_start, lockouts, wrong_since_login, last_try_at) VALUES (?, 0, ?, 3, 15, ?)').run(await phoneKey(env, P(2)), NOW, NOW);
    await sendCode(env, P(2), 'login', NOW, 'r', account(false));
    expect(written()).toEqual([{ n: 0 }, { n: 0 }]);
    // At its third lockout, with an account: the code, which the log-in then takes.
    await sendCode(env, P(2), 'login', NOW, 'r', account(true));
    expect(written()).toEqual([{ n: 1 }, { n: 1 }]);
    expect(await checkCode(env, P(2), 'login', '246810', NOW)).toBe('ok');
    // The account was looked up every time, whatever the guard said.
    expect(asked).toEqual([P(2), P(2), P(2)]);
  });
});
