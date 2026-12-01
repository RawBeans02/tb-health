// The lockout, the code caps, codes running out, a half-made sign-up and T3's session limits,
// against the real Worker and a local D1 (MY-CARE-PLAN 5.4, 8.2; T1 to T3, T19, T20, T24;
// review findings data-A1, data-A2, data-A4, spike-A9). Time passing is written into D1 from
// outside (helpers write()). Numbers 5 (a patient), 6 (no account), 7 (a patient for tries at
// the same moment) and 8 (codes and a half-made sign-up); +639000000401 to 403 for log-in codes
// (review TB-R5).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SENDS } from '../../worker/codes.ts';
import {
  adminCookie,
  allowList,
  api,
  askCode,
  freshCode,
  LOG_FILE,
  login,
  newPatient,
  phone,
  phoneKey,
  PIN,
  rows,
  sessionCookie,
  signupBody,
  TEST_CODE,
  write,
  WRONG_PIN,
} from './helpers.ts';

const P5 = phone(5);
const UNKNOWN = phone(6);
const P7 = phone(7);
const P8 = phone(8);
const MINUTE = 60_000;
let admin = '';

const guard = (number: string) =>
  rows<{ failures: number; locked_until: number | null; lockouts: number; wrong_since_login: number }>(
    'SELECT failures, locked_until, lockouts, wrong_since_login FROM login_guards WHERE phone_hmac = ?',
    phoneKey(number),
  )[0];
/** As if the number's lock had run out. */
const unlock = (number: string) => write('UPDATE login_guards SET locked_until = ?1 WHERE phone_hmac = ?2', Date.now() - 1, phoneKey(number));
const userId = (number: string) => rows<{ id: string }>('SELECT id FROM "user" WHERE phoneNumber = ?', number)[0]?.id ?? '';
const wrongTries = async (number: string, n: number) => {
  const statuses: number[] = [];
  for (let i = 0; i < n; i++) statuses.push((await login(number, WRONG_PIN)).status);
  return statuses;
};
const seen = (answer: { status: number; text: string }) => ({ status: answer.status, text: answer.text });

describe('the PIN lockout (5.4, T2, T20, T24)', () => {
  it('locks a number after 5 wrong PINs; the 6th try is refused even with the right PIN', async () => {
    admin = await adminCookie();
    await newPatient(admin, P5);
    expect(await wrongTries(P5, 5)).toEqual([401, 401, 401, 401, 401]);
    const sixth = await login(P5, PIN);
    expect(sixth.status).toBe(429);
    expect(sixth.json).toEqual({ error: { code: 'locked' } });
    // Within seconds of the lock: the shared Mac runs tests at nice 10 (F18).
    expect(Number(sixth.headers.get('retry-after'))).toBeGreaterThanOrEqual(880);
    expect(Number(sixth.headers.get('retry-after'))).toBeLessThanOrEqual(900);
    expect(guard(P5)).toMatchObject({ failures: 0, lockouts: 1, wrong_since_login: 5 });
    expect(rows("SELECT count(*) AS n FROM audit_log WHERE action = 'locked' AND actor_id = ?", userId(P5))[0]).toEqual({ n: 1 });
  });

  it('locks a number with no account the same way, with the same answers (T20)', async () => {
    const known = await login(P5, WRONG_PIN);
    expect(await wrongTries(UNKNOWN, 5)).toEqual([401, 401, 401, 401, 401]);
    const unknown = await login(UNKNOWN, WRONG_PIN);
    expect(seen(unknown)).toEqual(seen(known));
    expect(guard(UNKNOWN)).toMatchObject({ lockouts: 1 });
    expect(rows("SELECT count(*) AS n FROM audit_log WHERE action = 'locked' AND actor_id IS NULL AND actor_role = 'system'")[0]).toEqual({ n: 1 });
  });

  it('reports the wrong tries at the next right log-in, then clears the record (T24, call d)', async () => {
    unlock(P5);
    const answer = await login(P5, PIN);
    expect(answer.status).toBe(200);
    expect(answer.json.wrong_pin_tries).toBe(5);
    expect(guard(P5)).toBeUndefined();
  });

  it('doubles each later lock, never past an hour, and from the third asks for a code too (T24)', async () => {
    const retry = async () => Number((await login(P5, PIN)).headers.get('retry-after'));
    await wrongTries(P5, 5);
    expect(await retry()).toBeGreaterThan(880);
    unlock(P5);
    await wrongTries(P5, 5);
    expect(await retry()).toBeGreaterThan(1780);
    expect(await retry()).toBeLessThanOrEqual(1800);
    unlock(P5);
    await wrongTries(P5, 5);
    expect(await retry()).toBeGreaterThan(3580);
    unlock(P5);
    // Third lockout passed: a try without a code isn't counted, and asks for one.
    const before = guard(P5);
    expect((await login(P5, PIN)).json).toEqual({ error: { code: 'code_needed' } });
    expect(guard(P5)).toEqual(before);
    // A wrong code with the right PIN fails as a wrong PIN does.
    await freshCode(P5, 'login');
    expect((await login(P5, PIN, '000001')).json).toEqual({ error: { code: 'invalid_login' } });
    const right = await login(P5, PIN, TEST_CODE);
    expect(right.status).toBe(200);
    expect(guard(P5)).toBeUndefined();
    // That no lock lasts over an hour after the third is the unit tests' (lockLength): past the
    // third, every try needs a fresh code, and a number gets 3 an hour.
  });

  it('checks at most 5 PINs from 20 wrong tries sent at the same moment (data-A1)', async () => {
    await newPatient(admin, P7);
    const answers = await Promise.all(Array.from({ length: 20 }, () => login(P7, WRONG_PIN)));
    const statuses = answers.map((answer) => answer.status).sort();
    expect(statuses.filter((status) => status === 401)).toHaveLength(5);
    expect(statuses.filter((status) => status === 429)).toHaveLength(15);
    expect(guard(P7)).toMatchObject({ lockouts: 1 });
    expect(rows("SELECT count(*) AS n FROM audit_log WHERE action = 'locked' AND actor_id = ?", userId(P7))[0]).toEqual({ n: 1 });
    expect(rows("SELECT count(*) AS n FROM audit_log WHERE action = 'login_failed' AND actor_id = ?", userId(P7))[0]).toEqual({ n: 5 });
  });
});

describe('the caps on codes (5.4, T19, data-A2)', () => {
  const sends = () => rows<{ n: number }>('SELECT count(*) AS n FROM code_sends WHERE phone_hmac = ?', phoneKey(P8))[0]?.n;

  it('hold for requests sent at the same moment: 3 a number an hour, every answer the same 202', async () => {
    write('DELETE FROM code_sends');
    await allowList(admin, P8);
    const answers = await Promise.all(Array.from({ length: 10 }, () => askCode(P8, 'signup')));
    expect(new Set(answers.map((answer) => `${answer.status} ${answer.text}`))).toEqual(new Set(['202 ']));
    expect(sends()).toBe(3);
  });

  it('hold at 5 a number a day', async () => {
    write('UPDATE code_sends SET sent_at = ?1 WHERE phone_hmac = ?2', Date.now() - 2 * 60 * MINUTE, phoneKey(P8));
    for (let i = 0; i < 4; i++) expect((await askCode(P8, 'signup')).status).toBe(202);
    expect(sends()).toBe(5);
  });

  it('hold the daily cap on sign-up and reset codes, and log it for the owner (T19)', async () => {
    write('DELETE FROM code_sends');
    const now = Date.now();
    const handle = Array.from({ length: 200 }, (_, i) => `('made-up-key-${i}', 'signup', ${now - i})`).join(', ');
    write(`INSERT INTO code_sends (phone_hmac, purpose, sent_at) VALUES ${handle}`);
    // Only what this request logs: list-reads.test.ts fills the cap too, and may run first.
    const logged = readFileSync(LOG_FILE, 'utf8').length;
    expect((await askCode(P8, 'signup')).status).toBe(202);
    expect(sends()).toBe(0);
    // Wrangler writes the Worker's log a moment later: wait for the line.
    let log = '';
    for (let i = 0; i < 50 && !log.includes('"code":"daily_cap"'); i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      log = readFileSync(LOG_FILE, 'utf8').slice(logged);
    }
    expect(log).toContain('"code":"daily_cap"');
    write('DELETE FROM code_sends');
  });
});

describe('log-in codes (5.4, T20, T24; review TB-R5)', () => {
  const AT_CODE_STEP = '+639000000401';
  const NOT_AT_CODE_STEP = '+639000000402';
  const NO_ACCOUNT = '+639000000403';
  /** As if the number had just passed its third lockout: its log-in needs a code (guard.ts standing). */
  const third = (number: string) =>
    write(
      `INSERT INTO login_guards (phone_hmac, failures, window_start, lockouts, wrong_since_login, last_try_at) VALUES (?1, 0, ?2, 3, 15, ?2)
       ON CONFLICT (phone_hmac) DO UPDATE SET failures = 0, locked_until = NULL, lockouts = 3`,
      phoneKey(number),
      Date.now(),
    );
  const made = (number: string) => ({
    codes: rows<{ n: number }>("SELECT count(*) AS n FROM codes WHERE phone_hmac = ? AND purpose = 'login'", phoneKey(number))[0]?.n,
    sends: rows<{ n: number }>("SELECT count(*) AS n FROM code_sends WHERE phone_hmac = ? AND purpose = 'login'", phoneKey(number))[0]?.n,
  });
  /** The daily cap on sign-up and reset codes, full of other numbers' sends. */
  const fillDailyCap = () => {
    const now = Date.now();
    const handle = Array.from({ length: SENDS.daily }, (_, i) => `('made-up-key-${i}', 'signup', ${now - i})`).join(', ');
    write(`INSERT INTO code_sends (phone_hmac, purpose, sent_at) VALUES ${handle}`);
  };

  it('still makes one with the daily cap full of other sends, and the PIN with it logs in a number at its third lockout', async () => {
    await newPatient(admin, AT_CODE_STEP);
    await newPatient(admin, NOT_AT_CODE_STEP);
    third(AT_CODE_STEP);
    write('DELETE FROM code_sends');
    fillDailyCap();
    // The cap holds: a sign-up code for a listed number is refused...
    await allowList(admin, NO_ACCOUNT);
    expect((await askCode(NO_ACCOUNT, 'signup')).status).toBe(202);
    expect(rows<{ n: number }>('SELECT count(*) AS n FROM code_sends WHERE phone_hmac = ?', phoneKey(NO_ACCOUNT))[0]?.n).toBe(0);
    // ...but the locked-out owner still gets a log-in code, and logs in with it.
    expect((await login(AT_CODE_STEP, PIN)).json).toEqual({ error: { code: 'code_needed' } });
    expect(seen(await askCode(AT_CODE_STEP, 'login'))).toEqual({ status: 202, text: '' });
    expect(made(AT_CODE_STEP)).toEqual({ codes: 1, sends: 1 });
    const right = await login(AT_CODE_STEP, PIN, TEST_CODE);
    expect(right.status).toBe(200);
    expect(guard(AT_CODE_STEP)).toBeUndefined();
    write('DELETE FROM code_sends');
  });

  it('makes none, and writes no send, for a number not at its code step or a listed number with no account, with the same 202 (T20)', async () => {
    third(NO_ACCOUNT);
    third(AT_CODE_STEP);
    write('DELETE FROM code_sends');
    const none = await askCode(NOT_AT_CODE_STEP, 'login');
    const noAccount = await askCode(NO_ACCOUNT, 'login');
    const one = await askCode(AT_CODE_STEP, 'login');
    expect(seen(none)).toEqual(seen(one));
    expect(seen(noAccount)).toEqual(seen(one));
    expect([made(NOT_AT_CODE_STEP), made(NO_ACCOUNT), made(AT_CODE_STEP)]).toEqual([
      { codes: 0, sends: 0 },
      { codes: 0, sends: 0 },
      { codes: 1, sends: 1 },
    ]);
    // A log-in without the code is still refused as before, and the code still opens it.
    expect((await login(AT_CODE_STEP, PIN)).json).toEqual({ error: { code: 'code_needed' } });
    expect((await login(AT_CODE_STEP, PIN, TEST_CODE)).status).toBe(200);
    write('DELETE FROM code_sends');
  });
});

describe('codes, and a sign-up cut short (T1, spike-A9)', () => {
  it('refuses a code past its 5 minutes, and drops it', async () => {
    await freshCode(P8, 'signup');
    expect(rows('SELECT count(*) AS n FROM codes WHERE phone_hmac = ?', phoneKey(P8))[0]).toEqual({ n: 1 });
    expect(write('UPDATE codes SET expires_at = ?1 WHERE phone_hmac = ?2', Date.now() - 1, phoneKey(P8))).toBe(1);
    expect((await api('POST', '/auth/signup', { body: signupBody(P8) })).json).toEqual({ error: { code: 'invalid_code' } });
    expect(rows('SELECT count(*) AS n FROM codes WHERE phone_hmac = ?', phoneKey(P8))[0]).toEqual({ n: 0 });
  });

  it('replaces a user whose sign-up never finished, rather than blocking the number for good', async () => {
    const iso = new Date().toISOString();
    write(
      'INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?1, ?2, ?3, 0, ?4, ?4, ?5, 1)',
      'madeUpHalfMadeUser00000000000001',
      'account',
      'madeuphalfmadeuser0000001@users.invalid',
      iso,
      P8,
    );
    await freshCode(P8, 'signup');
    const made = await api('POST', '/auth/signup', { body: signupBody(P8) });
    expect(made.status).toBe(201);
    expect(userId(P8)).not.toBe('madeUpHalfMadeUser00000000000001');
    expect(rows('SELECT count(*) AS n FROM "user" WHERE phoneNumber = ?', P8)[0]).toEqual({ n: 1 });
  });
});

describe("sessions and their role's limits (T3)", () => {
  const age = (number: string, created: number, refreshed: number) =>
    write(
      'UPDATE session SET createdAt = ?1, updatedAt = ?2, expiresAt = ?3 WHERE userId = ?4',
      new Date(created).toISOString(),
      new Date(refreshed).toISOString(),
      new Date(refreshed + 14 * 24 * 60 * MINUTE).toISOString(),
      userId(number),
    );

  it("ends an admin's session after an hour, and expires its cookie", async () => {
    const cookie = await adminCookie();
    const adminPhone = process.env.API_ADMIN_PHONE as string;
    age(adminPhone, Date.now() - 61 * MINUTE, Date.now() - 61 * MINUTE);
    const answer = await api('GET', '/me', { cookie });
    expect(answer.json).toEqual({ error: { code: 'session_expired' } });
    expect(answer.cookies.some((value) => value.startsWith('__Host-tbph.session_token=') && /Max-Age=0/.test(value))).toBe(true);
    expect((await api('GET', '/me', { cookie })).status).toBe(401);
  });

  it("ends a patient's session 30 days after it started, however active", async () => {
    const cookie = sessionCookie(await login(P5, PIN));
    age(P5, Date.now() - 31 * 24 * 60 * MINUTE, Date.now() - MINUTE);
    expect((await api('GET', '/me', { cookie })).json).toEqual({ error: { code: 'session_expired' } });
  });

  it('keeps a patient within the limits signed in, and passes on the refreshed cookie', async () => {
    const cookie = sessionCookie(await login(P5, PIN));
    age(P5, Date.now() - 20 * 24 * 60 * MINUTE, Date.now() - 10 * MINUTE);
    const answer = await api('GET', '/me', { cookie });
    expect(answer.status).toBe(200);
    expect(answer.cookies.some((value) => value.startsWith('__Host-tbph.session_token=') && /Max-Age=1209600/.test(value))).toBe(true);
    // The newest of the number's sessions: the one this request carried, refreshed now.
    const [session] = rows<{ updatedAt: string }>('SELECT max(updatedAt) AS updatedAt FROM session WHERE userId = ?', userId(P5));
    expect(Date.now() - new Date(session?.updatedAt ?? 0).getTime()).toBeLessThan(MINUTE);
  });
});
