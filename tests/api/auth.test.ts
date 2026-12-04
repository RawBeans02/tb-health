// The /auth routes against the real Worker and a local D1 (MY-CARE-PLAN 5.3, 8.2; T1 to T3,
// T8, T10, T18 to T20). Numbers 2 (a patient) and 4 (off the allow-list, never signed up).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { adminCookie, allowList, api, HASH_START, apiHeaders, API_HEADERS, askCode, freshCode, LOG_FILE, login, OTHER_PIN, phone, phoneKey, PIN, rows, sessionCookie, signupBody, TEST_CODE, write, WRONG_PIN } from './helpers.ts';

const P2 = phone(2);
const UNLISTED = phone(4);
let admin = '';
let cookie = '';

/** What a caller sees: status, headers that matter and body. Two answers must match for T20. */
const seen = (answer: { status: number; headers: Headers; text: string }) => ({ status: answer.status, type: answer.headers.get('content-type'), text: answer.text });

describe('codes (5.3, T18 to T20)', () => {
  it('answer 202 with no body, the same for a listed number and one off the list', async () => {
    admin = await adminCookie();
    await allowList(admin, P2);
    const listed = await askCode(P2, 'signup');
    const unlisted = await askCode(UNLISTED, 'signup');
    expect(listed.status).toBe(202);
    expect(seen(listed)).toEqual(seen(unlisted));
    expect(apiHeaders(listed)).toEqual(API_HEADERS);
  });

  it('refuse a number that isn\'t a Philippine mobile, and an unknown purpose, before anything else (T19)', async () => {
    // Not a number at all: only the format is under test.
    const foreign = await api('POST', '/auth/code', { body: { phone: '+10000000000', purpose: 'signup' } });
    expect(foreign.status).toBe(422);
    expect(foreign.json).toEqual({ error: { code: 'validation', fields: { phone: 'invalid' } } });
    const purpose = await api('POST', '/auth/code', { body: { phone: P2, purpose: 'other' } });
    expect(purpose.json.error.fields).toEqual({ purpose: 'invalid' });
  });

  it('are kept as HMACs only: no number and no code in D1 (3.3)', () => {
    const codes = rows<Record<string, unknown>>('SELECT * FROM codes');
    expect(codes.length).toBeGreaterThan(0);
    const text = JSON.stringify(codes) + JSON.stringify(rows('SELECT * FROM code_sends'));
    expect(text).not.toContain(P2.slice(1));
    expect(text).not.toContain(TEST_CODE);
  });
});

describe('sign-up (5.3, T1, T2, T18, decision 6)', () => {
  it('checks every field at once, and refuses the easiest PINs, a wrong notice and no adult tick', async () => {
    const empty = await api('POST', '/auth/signup', { body: {} });
    expect(empty.status).toBe(422);
    expect(Object.keys(empty.json.error.fields).sort()).toEqual(['adult', 'code', 'consent', 'display_name', 'phone', 'pin', 'role']);
    const bad = await api('POST', '/auth/signup', { body: signupBody(P2, { pin: '123456', consent: { notice_version: 'care-old' }, adult: false, extra: 1 }) });
    expect(bad.json.error.fields).toEqual({ pin: 'common', consent: 'notice_version', adult: 'required', extra: 'unknown' });
    const admin = await api('POST', '/auth/signup', { body: signupBody(P2, { role: 'admin' }) });
    expect(admin.json.error.fields).toEqual({ role: 'invalid' });
  });

  it('fails for a number off the allow-list as for a wrong code (T18)', async () => {
    const answer = await api('POST', '/auth/signup', { body: signupBody(UNLISTED) });
    expect(answer.status).toBe(401);
    expect(answer.json).toEqual({ error: { code: 'invalid_code' } });
  });

  it('spends a code after 3 wrong tries, so the right one then fails; a new code works (T1)', async () => {
    // After 2 wrong tries the right code still works (checked on the reset code, so this one is kept).
    await freshCode(P2, 'reset');
    for (let i = 0; i < 2; i++) expect((await api('POST', '/auth/reset-pin', { body: { phone: P2, code: '000001', pin: '864213' } })).status).toBe(401);
    expect(rows('SELECT attempts FROM codes WHERE phone_hmac = ? AND purpose = ?', phoneKey(P2), 'reset')).toEqual([{ attempts: 2 }]);
    // The right one is then accepted and spent: the row goes. (Number 2 has no account yet, so
    // the answer is still the wrong-code one: T20.)
    expect((await api('POST', '/auth/reset-pin', { body: { phone: P2, code: TEST_CODE, pin: '864213' } })).status).toBe(401);
    expect(rows('SELECT count(*) AS n FROM codes WHERE phone_hmac = ? AND purpose = ?', phoneKey(P2), 'reset')).toEqual([{ n: 0 }]);
    for (let i = 0; i < 3; i++) expect((await api('POST', '/auth/signup', { body: signupBody(P2, { code: '000001' }) })).status).toBe(401);
    expect((await api('POST', '/auth/signup', { body: signupBody(P2) })).json).toEqual({ error: { code: 'invalid_code' } });
    await freshCode(P2, 'signup');
    const made = await api('POST', '/auth/signup', { body: signupBody(P2) });
    expect(made.status).toBe(201);
    expect(made.json).toMatchObject({ role: 'patient', display_name: 'Sample patient', lang: 'en', consent: { version: 'care-draft-1' } });
    cookie = sessionCookie(made);
    expect(cookie).not.toBe('');
  });

  it('sets the session cookie as 5.1 says: __Host-, HttpOnly, Secure, SameSite=Strict, Path=/ and no Domain (T3)', async () => {
    const answer = await login(P2, PIN);
    const set = answer.cookies.find((value) => value.startsWith('__Host-tbph.session_token=')) ?? '';
    const parts = set.split(';').map((part) => part.trim());
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=1209600']) expect(parts).toContain(part);
    expect(parts.filter((part) => /^domain=/i.test(part))).toEqual([]);
  });

  it("names the session cookie __Host- on sign-up and log-in, with no Domain (review TB-R10)", async () => {
    const number = '+639000000712';
    await allowList(admin, number);
    await freshCode(number, 'signup');
    const made = await api('POST', '/auth/signup', { body: signupBody(number) });
    expect(made.status).toBe(201);
    const loggedIn = await login(number, PIN);
    expect(loggedIn.status).toBe(200);
    for (const answer of [made, loggedIn]) {
      expect(answer.cookies.filter((cookie) => cookie.startsWith('__Host-tbph.session_token=')).length).toBe(1);
      for (const cookie of answer.cookies) {
        expect(cookie).toMatch(/^__Host-/);
        expect(cookie).not.toMatch(/;\s*domain=/i);
      }
    }
  });

  it("reads the session only under that name: the old name alone gets 401, and a session planted under it never wins (review TB-R10)", async () => {
    const own = sessionCookie(await login(P2, PIN));
    const token = (cookie: string) => cookie.slice(cookie.indexOf('=') + 1);
    const me = await api('GET', '/me', { cookie: own });
    expect(me.status).toBe(200);
    // This live session's token, sent alone under the old name, is no session at all.
    expect((await api('GET', '/me', { cookie: `__Secure-tbph.session_token=${token(own)}` })).status).toBe(401);
    // Another live session (the admin's), planted under the old name beside this one, before it or after it.
    const planted = `__Secure-tbph.session_token=${token(admin)}`;
    for (const cookie of [`${planted}; ${own}`, `${own}; ${planted}`]) {
      const answer = await api('GET', '/me', { cookie });
      expect(answer.status).toBe(200);
      expect(answer.json).toMatchObject({ id: me.json.id, role: 'patient' });
    }
  });

  it('keeps what 3.2 and 3.3 say: placeholders in the library\'s user, our PIN hash, no IP address or user agent', () => {
    const [user] = rows<{ id: string; name: string; email: string }>('SELECT id, name, email FROM "user" WHERE phoneNumber = ?', P2);
    expect(user?.name).toBe('account');
    expect(user?.email).toMatch(/^[a-z0-9]{24}@users\.invalid$/);
    const [account] = rows<{ password: string }>("SELECT password FROM account WHERE userId = ? AND providerId = 'credential'", user?.id ?? '');
    expect(account?.password).toMatch(HASH_START);
    for (const session of rows<{ ipAddress: string | null; userAgent: string | null }>('SELECT ipAddress, userAgent FROM session WHERE userId = ?', user?.id ?? '')) {
      expect(session.ipAddress ?? '').toBe('');
      expect(session.userAgent ?? '').toBe('');
    }
    const actions = rows<{ action: string }>('SELECT action FROM audit_log WHERE actor_id = ? ORDER BY id', user?.id ?? '').map((row) => row.action);
    expect(actions.slice(0, 2)).toEqual(['signup', 'consent_agreed']);
  });

  it('refuses a second account for the number', async () => {
    await freshCode(P2, 'signup');
    expect((await api('POST', '/auth/signup', { body: signupBody(P2) })).json).toEqual({ error: { code: 'phone_taken' } });
  });

  it('clears a sign-up that died half-way through erase, audited as the system, then signs up (spike-A9; review TB-R11)', async () => {
    const number = '+639000000711';
    const halfMade = 'madeUpHalfMadeSignup000000000001';
    await allowList(admin, number);
    write('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?1, ?2, ?3, 0, ?4, ?4, ?5, 1)', halfMade, 'account', `${halfMade}@users.invalid`, new Date().toISOString(), number);
    await freshCode(number, 'signup');
    expect((await api('POST', '/auth/signup', { body: signupBody(number) })).status).toBe(201);
    expect(rows('SELECT count(*) AS n FROM "user" WHERE id = ?', halfMade)).toEqual([{ n: 0 }]);
    expect(rows('SELECT actor_role, action FROM audit_log WHERE target = ?', `user:${halfMade}`)).toEqual([{ actor_role: 'system', action: 'account_deleted' }]);
    expect(rows('SELECT p.role FROM profiles p JOIN "user" u ON u.id = p.user_id WHERE u.phoneNumber = ?', number)).toEqual([{ role: 'patient' }]);
  });

  it("keeps a health worker's open invitation when their sign-up is retried after one that died half-way (G1-3)", async () => {
    const number = '+639000000713';
    const halfMade = 'madeUpHalfMadeSignup000000000002';
    const invite = await api('POST', '/admin/invitations', { body: { phone: number, facility_id: 'sample-health-center-quezon-city' }, cookie: admin });
    expect(invite.status).toBe(201);
    await allowList(admin, number);
    write('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?1, ?2, ?3, 0, ?4, ?4, ?5, 1)', halfMade, 'account', `${halfMade}@users.invalid`, new Date().toISOString(), number);
    await freshCode(number, 'signup');
    const made = await api('POST', '/auth/signup', { body: signupBody(number, { role: 'worker', invite_code: invite.json.code, display_name: 'Sample record fixture worker' }) });
    expect([made.status, made.json?.role]).toEqual([201, 'worker']);
    const user = rows<{ id: string }>('SELECT id FROM "user" WHERE phoneNumber = ?', number);
    expect(user.length).toBe(1);
    expect(rows('SELECT used_by FROM invitations WHERE phone_e164 = ?', number)).toEqual([{ used_by: user[0]?.id }]);
    expect(rows('SELECT count(*) AS n FROM "user" WHERE id = ?', halfMade)).toEqual([{ n: 0 }]);
    expect(rows('SELECT actor_role, action FROM audit_log WHERE target = ?', `user:${halfMade}`)).toEqual([{ actor_role: 'system', action: 'account_deleted' }]);
  });

  it('opens the invitation again for the retry when the sign-up that died half-way had spent it (G1-3)', async () => {
    const number = '+639000000714';
    const halfMade = 'madeUpHalfMadeSignup000000000003';
    const invite = await api('POST', '/admin/invitations', { body: { phone: number, facility_id: 'sample-health-center-quezon-city' }, cookie: admin });
    expect(invite.status).toBe(201);
    await allowList(admin, number);
    write('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?1, ?2, ?3, 0, ?4, ?4, ?5, 1)', halfMade, 'account', `${halfMade}@users.invalid`, new Date().toISOString(), number);
    write('UPDATE invitations SET used_by = ?1, used_at = ?2 WHERE phone_e164 = ?3', halfMade, Date.now(), number);
    await freshCode(number, 'signup');
    const made = await api('POST', '/auth/signup', { body: signupBody(number, { role: 'worker', invite_code: invite.json.code, display_name: 'Sample record fixture worker' }) });
    expect([made.status, made.json?.role]).toEqual([201, 'worker']);
    const user = rows<{ id: string }>('SELECT id FROM "user" WHERE phoneNumber = ?', number);
    expect(user.length).toBe(1);
    expect(rows('SELECT used_by FROM invitations WHERE phone_e164 = ?', number)).toEqual([{ used_by: user[0]?.id }]);
    expect(rows('SELECT count(*) AS n FROM "user" WHERE id = ?', halfMade)).toEqual([{ n: 0 }]);
  });
});

describe('log-in (5.3, T2, T20, T24)', () => {
  it('answers a right PIN with me, the wrong tries since the last log-in, and a cookie', async () => {
    const answer = await login(P2, PIN);
    expect(answer.status).toBe(200);
    expect(answer.json).toMatchObject({ role: 'patient', wrong_pin_tries: 0 });
    expect(sessionCookie(answer)).not.toBe('');
  });

  it('gives a wrong PIN and an unknown number the same answer (T20)', async () => {
    const wrong = await login(P2, WRONG_PIN);
    const unknown = await login(UNLISTED, WRONG_PIN);
    expect(wrong.status).toBe(401);
    expect(seen(wrong)).toEqual(seen(unknown));
    // The next right log-in reports the wrong try (T24's notice), then clears it.
    expect((await login(P2, PIN)).json.wrong_pin_tries).toBe(1);
    expect((await login(P2, PIN)).json.wrong_pin_tries).toBe(0);
  });
});

describe('log-out (5.3, T3, T8)', () => {
  it('refuses a write from another origin, or with none (T8)', async () => {
    expect((await api('POST', '/auth/logout', { body: {}, cookie, origin: 'https://example.org' })).status).toBe(403);
    expect((await api('POST', '/auth/logout', { body: {}, cookie, origin: null })).status).toBe(403);
    expect((await api('POST', '/auth/logout', { body: '{}', cookie, headers: { 'Content-Type': 'text/plain' } })).status).toBe(415);
  });

  it('expires the cookie even when a refresh is due: the last session cookie set is Max-Age=0 (auth-3)', async () => {
    const due = sessionCookie(await login(P2, PIN));
    const user = rows<{ id: string }>('SELECT id FROM "user" WHERE phoneNumber = ?', P2)[0]?.id ?? '';
    const ten = new Date(Date.now() - 10 * 60_000).toISOString();
    write('UPDATE session SET updatedAt = ?1 WHERE userId = ?2', ten, user);
    const out = await api('POST', '/auth/logout', { body: {}, cookie: due });
    expect(out.status).toBe(204);
    const sessionCookies = out.cookies.filter((value) => value.startsWith('__Host-tbph.session_token='));
    expect(sessionCookies.at(-1)).toMatch(/Max-Age=0/);
  });

  it('ends the session on the server and expires the cookie: replayed, it gets 401', async () => {
    expect((await api('GET', '/me', { cookie })).status).toBe(200);
    const out = await api('POST', '/auth/logout', { body: {}, cookie });
    expect(out.status).toBe(204);
    expect(out.cookies.some((value) => value.startsWith('__Host-tbph.session_token=') && /Max-Age=0/.test(value))).toBe(true);
    expect((await api('GET', '/me', { cookie })).status).toBe(401);
  });

  it('logs out everywhere only with the PIN, and then every session is gone', async () => {
    const one = sessionCookie(await login(P2, PIN));
    const two = sessionCookie(await login(P2, PIN));
    const wrong = await api('POST', '/auth/logout-all', { body: { pin: WRONG_PIN }, cookie: one });
    expect(wrong.json).toEqual({ error: { code: 'invalid_pin' } });
    expect((await api('GET', '/me', { cookie: two })).status).toBe(200);
    expect((await api('POST', '/auth/logout-all', { body: { pin: PIN }, cookie: one })).status).toBe(204);
    expect((await api('GET', '/me', { cookie: one })).status).toBe(401);
    expect((await api('GET', '/me', { cookie: two })).status).toBe(401);
    // The wrong PIN there counted toward the lockout, and so shows at the next log-in (T24).
    expect((await login(P2, PIN)).json.wrong_pin_tries).toBe(1);
  });
});

describe('PIN reset (5.3, T1, spike-A3)', () => {
  it('sets the new PIN with our hash, ends every session, and the old PIN stops working', async () => {
    const before = sessionCookie(await login(P2, PIN));
    await freshCode(P2, 'reset');
    expect((await api('POST', '/auth/reset-pin', { body: { phone: P2, code: '000001', pin: OTHER_PIN } })).json).toEqual({ error: { code: 'invalid_code' } });
    expect((await api('POST', '/auth/reset-pin', { body: { phone: P2, code: TEST_CODE, pin: '111111' } })).json.error.fields).toEqual({ pin: 'common' });
    const reset = await api('POST', '/auth/reset-pin', { body: { phone: P2, code: TEST_CODE, pin: OTHER_PIN } });
    expect(reset.status).toBe(204);
    expect((await api('GET', '/me', { cookie: before })).status).toBe(401);
    expect((await login(P2, PIN)).status).toBe(401);
    expect((await login(P2, OTHER_PIN)).status).toBe(200);
    const [account] = rows<{ password: string }>("SELECT a.password FROM account a JOIN \"user\" u ON u.id = a.userId WHERE u.phoneNumber = ? AND a.providerId = 'credential'", P2);
    expect(account?.password).toMatch(HASH_START);
    const [user] = rows<{ id: string }>('SELECT id FROM "user" WHERE phoneNumber = ?', P2);
    expect(rows("SELECT actor_role FROM audit_log WHERE action = 'pin_reset' AND actor_id = ?", user?.id ?? '')).toEqual([{ actor_role: 'patient' }]);
  });

  it("refuses a reset by code for an admin that has a PIN (the lead's call 4)", async () => {
    const adminPhone = process.env.API_ADMIN_PHONE as string;
    await freshCode(adminPhone, 'reset');
    const answer = await api('POST', '/auth/reset-pin', { body: { phone: adminPhone, code: TEST_CODE, pin: OTHER_PIN } });
    expect(answer.json).toEqual({ error: { code: 'invalid_code' } });
    expect((await login(adminPhone, PIN)).status).toBe(200);
  });

  it('answers a listed number with no account as a wrong code (T20)', async () => {
    // Off the list, number 4 is refused by T18 alone: listed now, it has no account.
    expect((await api('POST', '/auth/reset-pin', { body: { phone: UNLISTED, code: TEST_CODE, pin: OTHER_PIN } })).json).toEqual({ error: { code: 'invalid_code' } });
    await allowList(admin, UNLISTED);
    await freshCode(UNLISTED, 'reset');
    expect((await api('POST', '/auth/reset-pin', { body: { phone: UNLISTED, code: TEST_CODE, pin: OTHER_PIN } })).json).toEqual({ error: { code: 'invalid_code' } });
  });
});

describe('the log (T10)', () => {
  // A first look, while the Worker runs. run.sh scans the whole log again once the Worker has
  // stopped and every line is written, and fails the run on any of these.
  it('holds no phone number, PIN or code from these tests', () => {
    const log = readFileSync(LOG_FILE, 'utf8');
    for (const secret of [P2, UNLISTED, P2.slice(3), PIN, OTHER_PIN, WRONG_PIN, TEST_CODE]) expect(log, secret).not.toContain(secret);
  });
});
