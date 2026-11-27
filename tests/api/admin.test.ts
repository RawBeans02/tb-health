// Admin and the health worker's own status, against the real Worker and a local D1
// (MY-CARE-PLAN 5.3, 8.2; decision 2; T1, T3, T5, T14; review findings http-A1, data-A6).
// Number 3 (a health worker), and number 6, which must stay without an account.
import { describe, expect, it } from 'vitest';
import { adminCookie, allowList, api, freshCode, login, OTHER_PIN, phone, PIN, rows, sessionCookie, shownName, signupBody, TEST_CODE, write } from './helpers.ts';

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
