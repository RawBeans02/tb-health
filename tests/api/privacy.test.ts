// The export and the deletion against the real Worker and a local D1 (MY-CARE-PLAN 5.3, T15;
// phase E). Numbers +639000000101 (a patient) and +639000000102 (a health worker) are this file's
// own, so its deletions touch no other file's people. Values carry "Sample record fixture" where
// they can, so run.sh's T10 scan of the Worker's log covers them. Made-up data only.
import { beforeAll, describe, expect, it } from 'vitest';
import { adminCookie, api, login, newPatient, PIN, phoneKey, rows, sessionCookie, workerCookie, WRONG_PIN } from './helpers.ts';

const PATIENT = '+639000000101';
const WORKER = '+639000000102';
let admin = '';

beforeAll(async () => {
  admin = await adminCookie();
});

const count = (sql: string, ...params: string[]) => rows<{ n: number }>(sql, ...params)[0]?.n;

describe('POST /me/export and POST /me/delete (5.3, T15; phase E; review TB-R17)', () => {
  it("gives a patient their account and record as a JSON file to download with their PIN, and audits it", async () => {
    const cookie = await newPatient(admin, PATIENT, { display_name: 'Sample record fixture patient' });
    const file = await api('POST', '/me/export', { body: { pin: PIN }, cookie });
    expect(file.status).toBe(200);
    expect(file.headers.get('content-disposition')).toMatch(/^attachment; filename="tb-ph-my-care-\d{4}-\d{2}-\d{2}\.json"$/);
    expect(file.headers.get('cache-control')).toBe('no-store');
    expect(file.json).toMatchObject({
      format: 'tb-ph-my-care',
      version: 1,
      account: { role: 'patient', display_name: 'Sample record fixture patient', phone_number: PATIENT },
      consents: [{ notice_version: 'care-draft-1', withdrawn_at: null }],
      record: { treatment: { planned_months: 6 } },
      sharing: { shares: [], codes: [] },
    });
    expect(count("SELECT count(*) AS n FROM audit_log WHERE action = 'export' AND actor_id = ?", file.json.account.id)).toBe(1);
  });

  it('refuses an export without a PIN (422) or with a wrong one (401, counted toward the lockout), with no file and no export row; GET is gone', async () => {
    const cookie = sessionCookie(await login(PATIENT, PIN));
    const id: string = (await api('GET', '/me', { cookie })).json.id;
    const exports = () => count("SELECT count(*) AS n FROM audit_log WHERE action = 'export' AND actor_id = ?", id) ?? 0;
    const before = exports();
    const none = await api('POST', '/me/export', { body: {}, cookie });
    expect([none.status, none.json]).toEqual([422, { error: { code: 'validation', fields: { pin: 'required' } } }]);
    expect(rows('SELECT wrong_since_login FROM login_guards WHERE phone_hmac = ?', phoneKey(PATIENT))).toEqual([]);
    const wrong = await api('POST', '/me/export', { body: { pin: WRONG_PIN }, cookie });
    expect([wrong.status, wrong.json]).toEqual([401, { error: { code: 'invalid_pin' } }]);
    expect(wrong.headers.get('content-disposition')).toBeNull();
    expect(rows('SELECT wrong_since_login FROM login_guards WHERE phone_hmac = ?', phoneKey(PATIENT))).toEqual([{ wrong_since_login: 1 }]);
    expect(exports()).toBe(before);
    // The old GET answers as any unknown path does, and exports nothing.
    const old = await api('GET', '/me/export', { cookie });
    expect([old.status, old.json]).toEqual([404, { error: { code: 'not_found' } }]);
    expect(exports()).toBe(before);
    // The right PIN then exports.
    expect((await api('POST', '/me/export', { body: { pin: PIN }, cookie })).status).toBe(200);
    expect(exports()).toBe(before + 1);
  });

  it('refuses a wrong PIN, counts it toward the lockout, and deletes nothing', async () => {
    const cookie = sessionCookie(await login(PATIENT, PIN));
    const wrong = await api('POST', '/me/delete', { body: { pin: WRONG_PIN }, cookie });
    expect(wrong.status).toBe(401);
    expect(wrong.json).toEqual({ error: { code: 'invalid_pin' } });
    expect(count('SELECT count(*) AS n FROM "user" WHERE phoneNumber = ?', PATIENT)).toBe(1);
    expect(rows('SELECT wrong_since_login FROM login_guards WHERE phone_hmac = ?', phoneKey(PATIENT))).toEqual([{ wrong_since_login: 1 }]);
    expect((await api('POST', '/me/delete', { body: {}, cookie })).status).toBe(422);
  });

  it("deletes a patient's account with their PIN: the cookie expires, the session ends, and the number can't log in", async () => {
    const cookie = sessionCookie(await login(PATIENT, PIN));
    const id: string = (await api('GET', '/me', { cookie })).json.id;
    const gone = await api('POST', '/me/delete', { body: { pin: PIN }, cookie });
    expect(gone.status).toBe(204);
    expect(gone.cookies.some((value) => value.startsWith('__Host-tbph.session_token=') && /Max-Age=0/.test(value))).toBe(true);
    // Nothing of them is left but the audit log's ids and the SMS caps' hash (erase.ts).
    expect(count('SELECT count(*) AS n FROM "user" WHERE id = ?', id)).toBe(0);
    for (const table of ['profiles', 'consents', 'patients', 'share_tries']) expect(count(`SELECT count(*) AS n FROM ${table} WHERE user_id = ?`, id), table).toBe(0);
    expect(count('SELECT count(*) AS n FROM session WHERE userId = ?', id)).toBe(0);
    expect(count('SELECT count(*) AS n FROM login_guards WHERE phone_hmac = ?', phoneKey(PATIENT))).toBe(0);
    expect(rows("SELECT action, actor_role FROM audit_log WHERE patient_id = ? AND action IN ('consent_withdrawn', 'account_deleted') ORDER BY id", id)).toEqual([
      { action: 'consent_withdrawn', actor_role: 'patient' },
      { action: 'account_deleted', actor_role: 'patient' },
    ]);
    expect((await api('GET', '/me', { cookie })).status).toBe(401);
    // A try on a number with no account is guarded as one with an account (T20), so it makes a guard row again.
    expect((await login(PATIENT, PIN)).status).toBe(401);
  });

  it("gives a health worker their own export, without their code, and deletes their account with their PIN", async () => {
    const worker = await workerCookie(admin, WORKER);
    const file = await api('POST', '/me/export', { body: { pin: PIN }, cookie: worker.cookie });
    expect(file.status).toBe(200);
    expect(file.json).toMatchObject({ account: { role: 'worker', phone_number: WORKER }, worker: { status: { facility_id: 'sample-health-center-quezon-city' }, shares: [], entries: [] } });
    expect(file.text).not.toContain('TBPH-');
    const gone = await api('POST', '/me/delete', { body: { pin: PIN }, cookie: worker.cookie });
    expect(gone.status).toBe(204);
    expect(count('SELECT count(*) AS n FROM workers WHERE user_id = ?', worker.id)).toBe(0);
    expect(count('SELECT count(*) AS n FROM invitations WHERE phone_e164 = ?', WORKER)).toBe(0);
  });
});
