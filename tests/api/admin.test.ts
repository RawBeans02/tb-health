// Admin and the health worker's own status, against the real Worker and a local D1
// (MY-CARE-PLAN 5.3, 8.2; decision 2; T1, T3, T5, T14; review findings http-A1, data-A6), and the
// alpha's admin erase (review TB-R14). Number 3 (a health worker), number 6, which must stay without
// an account, and +639000000301 to +639000000309, the erase's own.
import { describe, expect, it } from 'vitest';
import { ADMIN_PHONE, adminCookie, allowList, api, freshCode, login, newPatient, OTHER_PIN, phone, PIN, rows, sessionCookie, shownName, signupBody, TEST_CODE, workerCookie, write } from './helpers.ts';

const P3 = phone(3);
const SPARE = phone(6);
const FACILITY = 'sample-health-center-quezon-city';
const MINUTE = 60_000;
let admin = '';
let invite = '';
let worker = '';

const workerId = () => rows<{ id: string }>('SELECT id FROM "user" WHERE phoneNumber = ?', P3)[0]?.id ?? '';

describe('invitations (5.3, T5)', () => {
  it('shows the code once, keeps only its HMAC, and lists invitations without codes', async () => {
    admin = await adminCookie();
    const made = await api('POST', '/admin/invitations', { body: { phone: P3, facility_id: FACILITY }, cookie: admin });
    expect(made.status).toBe(201);
    expect(made.json.code).toMatch(/^TBPH-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}$/);
    invite = made.json.code;
    const bare = invite.replace(/-/g, '').slice(4);
    expect(JSON.stringify(rows('SELECT * FROM invitations'))).not.toContain(bare);
    const list = await api('GET', '/admin/invitations', { cookie: admin });
    expect(list.text).not.toContain(bare);
    expect(list.json.invitations.find((row: { id: string }) => row.id === made.json.id)).toMatchObject({ phone: P3, facility_id: FACILITY, state: 'open' });
  });

  it('signs a health worker up with it, unverified, with no code to give patients yet', async () => {
    await allowList(admin, P3);
    await freshCode(P3, 'signup');
    const made = await api('POST', '/auth/signup', { body: signupBody(P3, { role: 'worker', invite_code: invite.toLowerCase(), display_name: 'Sample health worker' }) });
    expect(made.status).toBe(201);
    expect(made.json).toMatchObject({ role: 'worker', verified: false });
    worker = sessionCookie(made);
    const status = await api('GET', '/worker', { cookie: worker });
    expect(status.json).toEqual({ verified: false, suspended: false, facility_id: FACILITY });
  });

  it('is used once: the same code fails for another number, and a patient may not send one', async () => {
    await allowList(admin, SPARE);
    await freshCode(SPARE, 'signup');
    const again = await api('POST', '/auth/signup', { body: signupBody(SPARE, { role: 'worker', invite_code: invite }) });
    expect(again.json).toEqual({ error: { code: 'validation', fields: { invite_code: 'invalid' } } });
    const patient = await api('POST', '/auth/signup', { body: signupBody(SPARE, { invite_code: invite }) });
    expect(patient.json.error.fields).toEqual({ invite_code: 'unknown' });
    expect(rows('SELECT count(*) AS n FROM "user" WHERE phoneNumber = ?', SPARE)[0]).toEqual({ n: 0 });
  });

  it("is bound to its number: an open invitation fails for another one, and stays open (T5)", async () => {
    const made = await api('POST', '/admin/invitations', { body: { phone: SPARE, facility_id: FACILITY }, cookie: admin });
    await freshCode(P3, 'signup');
    // Number 3 has an account: without the number check this would reach that check and get 409.
    const other = await api('POST', '/auth/signup', { body: signupBody(P3, { role: 'worker', invite_code: made.json.code }) });
    expect(other.json).toEqual({ error: { code: 'validation', fields: { invite_code: 'invalid' } } });
    const list = await api('GET', '/admin/invitations', { cookie: admin });
    expect(list.json.invitations.find((row: { id: string }) => row.id === made.json.id)).toMatchObject({ state: 'open' });
    expect((await api('POST', `/admin/invitations/${made.json.id}/revoke`, { body: {}, cookie: admin })).status).toBe(200);
  });

  it('revokes an open invitation once', async () => {
    const made = await api('POST', '/admin/invitations', { body: { phone: SPARE, facility_id: FACILITY }, cookie: admin });
    expect((await api('POST', `/admin/invitations/${made.json.id}/revoke`, { body: {}, cookie: admin })).status).toBe(200);
    expect((await api('POST', `/admin/invitations/${made.json.id}/revoke`, { body: {}, cookie: admin })).json).toEqual({ error: { code: 'closed' } });
  });
});

describe('verifying and suspending health workers (decision 2, T1, T3, T5)', () => {
  it('refuses a verification note with a number in it, then verifies; the worker gets a code', async () => {
    const id = workerId();
    const noted = await api('POST', `/admin/workers/${id}/verify`, { body: { note: 'Called the facility, reference 00000', display_name: 'Sample health worker' }, cookie: admin });
    expect(noted.json).toEqual({ error: { code: 'validation', fields: { note: 'has_number' } } });
    expect((await api('POST', `/admin/workers/${id}/verify`, { body: { note: "Called the facility's listed number", display_name: 'Sample health worker' }, cookie: admin })).status).toBe(200);
    const status = await api('GET', '/worker', { cookie: worker });
    expect(status.json).toMatchObject({ verified: true, suspended: false });
    expect(status.json.share_code).toMatch(/^TBPH-/);
    const listed = await api('GET', '/admin/workers', { cookie: admin });
    expect(listed.json.workers.find((row: { id: string }) => row.id === id)).toEqual({ id, display_name: 'Sample health worker', facility_id: FACILITY, verified: true, suspended: false, created_at: expect.any(String), live_shares: 0 });
  });

  it("keeps admin routes from everyone else (T14)", async () => {
    expect((await api('GET', '/admin/workers', { cookie: worker })).json).toEqual({ error: { code: 'wrong_role' } });
    expect((await api('GET', '/admin/workers')).json).toEqual({ error: { code: 'no_session' } });
  });

  it("sends a renamed worker back to unverified, audited; a change of language alone doesn't (T5, http-A11)", async () => {
    const id = workerId();
    const lang = await api('PATCH', '/me', { body: { lang: 'fil' }, cookie: worker });
    expect(lang.json).toMatchObject({ lang: 'fil', verified: true });
    const renamed = await api('PATCH', '/me', { body: { display_name: 'Sample health worker two' }, cookie: worker });
    expect(renamed.json).toMatchObject({ display_name: 'Sample health worker two', verified: false });
    expect((await api('GET', '/worker', { cookie: worker })).json).toEqual({ verified: false, suspended: false, facility_id: FACILITY });
    expect(rows("SELECT count(*) AS n FROM audit_log WHERE action = 'name_changed' AND actor_id = ?", id)[0]).toEqual({ n: 1 });
    // Verified only under the name the admin checked (review TB-R9): the old one is refused, with no row.
    const verifiedRows = () => rows("SELECT count(*) AS n FROM audit_log WHERE action = 'worker_verified' AND target = ?", `workers:${id}`)[0];
    const before = verifiedRows();
    const stale = await api('POST', `/admin/workers/${id}/verify`, { body: { note: 'Called the facility about the new name', display_name: 'Sample health worker' }, cookie: admin });
    expect(stale.json).toEqual({ error: { code: 'name_changed' } });
    expect(verifiedRows()).toEqual(before);
    expect((await api('GET', '/worker', { cookie: worker })).json).toMatchObject({ verified: false });
    expect((await api('POST', `/admin/workers/${id}/verify`, { body: { note: 'Called the facility about the new name', display_name: 'Sample health worker two' }, cookie: admin })).status).toBe(200);
  });

  it("ends a worker's session after 8 hours idle (T3)", async () => {
    const created = Date.now() - 9 * 60 * MINUTE;
    write(
      'UPDATE session SET createdAt = ?1, updatedAt = ?1, expiresAt = ?2 WHERE userId = ?3',
      new Date(created).toISOString(),
      new Date(created + 14 * 24 * 60 * MINUTE).toISOString(),
      workerId(),
    );
    expect((await api('GET', '/worker', { cookie: worker })).json).toEqual({ error: { code: 'session_expired' } });
    worker = sessionCookie(await login(P3, PIN));
    expect((await api('GET', '/worker', { cookie: worker })).status).toBe(200);
  });

  it('needs a verification again after a PIN reset (T1, data-A6)', async () => {
    await freshCode(P3, 'reset');
    expect((await api('POST', '/auth/reset-pin', { body: { phone: P3, code: TEST_CODE, pin: OTHER_PIN } })).status).toBe(204);
    worker = sessionCookie(await login(P3, OTHER_PIN));
    const status = await api('GET', '/worker', { cookie: worker });
    expect(status.json).toEqual({ verified: false, suspended: false, facility_id: FACILITY });
    expect((await api('POST', `/admin/workers/${workerId()}/verify`, { body: { note: 'Called the facility again', display_name: shownName(workerId()) }, cookie: admin })).status).toBe(200);
  });

  it("suspends a worker, ending their sessions; a retry still ends them, then answers 409 (http-A1)", async () => {
    const id = workerId();
    expect((await api('POST', `/admin/workers/${id}/suspend`, { body: {}, cookie: admin })).status).toBe(200);
    expect((await api('GET', '/worker', { cookie: worker })).status).toBe(401);
    // A suspended worker may still log in and see their own status (WORKER_NEW, gap g).
    worker = sessionCookie(await login(P3, OTHER_PIN));
    expect((await api('GET', '/worker', { cookie: worker })).json).toMatchObject({ suspended: true });
    expect((await api('POST', `/admin/workers/${id}/suspend`, { body: {}, cookie: admin })).json).toEqual({ error: { code: 'already_suspended' } });
    expect((await api('GET', '/worker', { cookie: worker })).status).toBe(401);
    expect(rows("SELECT count(*) AS n FROM audit_log WHERE action = 'worker_suspended' AND target = ?", `workers:${id}`)[0]).toEqual({ n: 1 });
  });
});

describe("erasing a tester's account, alpha only (5.3, T14, T15, T20; review TB-R14)", () => {
  const PATIENT = '+639000000301';
  const WORKER = '+639000000302';
  const NO_ACCOUNT = '+639000000309';
  const idOf = (number: string) => rows<{ id: string }>('SELECT id FROM "user" WHERE phoneNumber = ?', number)[0]?.id ?? '';
  const count = (sql: string, ...params: string[]) => rows<{ n: number }>(sql, ...params)[0]?.n;
  const erase = (number: string, cookie = admin) => api('POST', '/admin/accounts/erase', { body: { phone: number }, cookie });
  /** What a caller sees of a log-in. Two answers must match for T20. */
  const seen = (answer: { status: number; headers: Headers; text: string }) => ({ status: answer.status, type: answer.headers.get('content-type'), text: answer.text });
  /** The audit rows the deletion of `id` wrote: the consent withdrawn, then the account deleted, in one request. */
  const deletion = (id: string) =>
    rows(
      "SELECT action, actor_id, actor_role, patient_id FROM audit_log WHERE action IN ('consent_withdrawn', 'account_deleted') AND request_id = (SELECT request_id FROM audit_log WHERE action = 'account_deleted' AND target = ?) ORDER BY id",
      `user:${id}`,
    );
  let patientId = '';

  it("erases a patient tester as their own deletion would: their cookie gets 401, and their right PIN gets an unknown number's answer (T20)", async () => {
    const cookie = await newPatient(admin, PATIENT);
    const id = idOf(PATIENT);
    patientId = id;
    expect((await api('GET', '/me', { cookie })).status).toBe(200);
    const answer = await erase(PATIENT);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ id, role: 'patient', erased: true });
    expect(idOf(PATIENT)).toBe('');
    for (const table of ['profiles', 'consents', 'patients']) expect(count(`SELECT count(*) AS n FROM ${table} WHERE user_id = ?`, id), table).toBe(0);
    expect(count('SELECT count(*) AS n FROM session WHERE userId = ?', id)).toBe(0);
    expect((await api('GET', '/me', { cookie })).status).toBe(401);
    expect(seen(await login(PATIENT, PIN))).toEqual(seen(await login(NO_ACCOUNT, PIN)));
    // The admin's list stays as it was: RUNBOOK 9 takes the number off it first (disallow).
    expect(count('SELECT count(*) AS n FROM signup_allowlist WHERE phone_e164 = ?', PATIENT)).toBe(1);
  });

  it('names the admin in the audit rows, as the one who withdrew the consent and deleted the account', () => {
    const adminId = idOf(ADMIN_PHONE);
    expect(patientId).not.toBe('');
    expect(deletion(patientId)).toEqual([
      { action: 'consent_withdrawn', actor_id: adminId, actor_role: 'admin', patient_id: patientId },
      { action: 'account_deleted', actor_id: adminId, actor_role: 'admin', patient_id: patientId },
    ]);
  });

  it('erases a health worker the same way, with the admin named in the audit rows', async () => {
    const worker = await workerCookie(admin, WORKER);
    expect((await api('GET', '/worker', { cookie: worker.cookie })).status).toBe(200);
    const answer = await erase(WORKER);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ id: worker.id, role: 'worker', erased: true });
    expect(idOf(WORKER)).toBe('');
    expect(count('SELECT count(*) AS n FROM workers WHERE user_id = ?', worker.id)).toBe(0);
    expect((await api('GET', '/worker', { cookie: worker.cookie })).status).toBe(401);
    expect(seen(await login(WORKER, PIN))).toEqual(seen(await login(NO_ACCOUNT, PIN)));
    const adminId = idOf(ADMIN_PHONE);
    expect(deletion(worker.id)).toEqual([
      { action: 'consent_withdrawn', actor_id: adminId, actor_role: 'admin', patient_id: null },
      { action: 'account_deleted', actor_id: adminId, actor_role: 'admin', patient_id: null },
    ]);
  });

  it("refuses an admin's number, the caller's own included, and a number with no account, and deletes nothing", async () => {
    const adminId = idOf(ADMIN_PHONE);
    const own = await erase(ADMIN_PHONE);
    expect([own.status, own.json]).toEqual([403, { error: { code: 'wrong_role' } }]);
    expect(idOf(ADMIN_PHONE)).toBe(adminId);
    expect((await api('GET', '/me', { cookie: admin })).status).toBe(200);
    expect(count("SELECT count(*) AS n FROM audit_log WHERE action IN ('consent_withdrawn', 'account_deleted') AND actor_id = ? AND target = ?", adminId, `user:${adminId}`)).toBe(0);
    const none = await erase(NO_ACCOUNT);
    expect([none.status, none.json]).toEqual([404, { error: { code: 'not_found' } }]);
    // A number that isn't one, and anyone but an admin.
    expect((await api('POST', '/admin/accounts/erase', { body: { phone: '0917 123 4567' }, cookie: admin })).json).toEqual({ error: { code: 'validation', fields: { phone: 'invalid' } } });
    expect((await erase(PATIENT, '')).json).toEqual({ error: { code: 'no_session' } });
  });
});
