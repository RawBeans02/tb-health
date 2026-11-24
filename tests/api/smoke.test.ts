// Does the real Worker answer, reach D1 and run the account library end to end? Each test file
// stands alone (run.sh runs them one at a time, in no set order) and uses its own made-up
// numbers: this one, number 1, which care.test.ts shares through patientCookie().
import { describe, expect, it } from 'vitest';
import { ADMIN_PHONE, adminCookie, api, apiHeaders, API_HEADERS, patientCookie, phone, rows, write } from './helpers.ts';

describe('the Worker on a local D1 (8.2)', () => {
  it('answers /health with the API headers (2.6, 5.1)', async () => {
    const health = await api('GET', '/health');
    expect(health.status).toBe(200);
    expect(health.json).toEqual({ ok: true });
    expect(apiHeaders(health)).toEqual(API_HEADERS);
  });

  it('has the migrations applied and the admin seeded, as read from outside while it runs', () => {
    const tables = rows<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((row) => row.name);
    for (const table of ['user', 'session', 'account', 'profiles', 'login_guards', 'codes', 'code_sends', 'audit_log', 'patients', 'check_ins']) expect(tables).toContain(table);
    // The admin run.sh seeded (care-admin.test.ts seeds a second, for the owner's first-PIN step).
    expect(rows('SELECT p.role FROM profiles p JOIN "user" u ON u.id = p.user_id WHERE u.phoneNumber = ?', ADMIN_PHONE)).toEqual([{ role: 'admin' }]);
  });

  it('runs the library end to end: the admin sets a first PIN, logs in, and a patient signs up', async () => {
    const admin = await adminCookie();
    expect(admin).toMatch(/^__Secure-tbph\.session_token=/);
    const patient = await patientCookie(admin, phone(1));
    const me = await api('GET', '/me', { cookie: patient });
    expect(me.status).toBe(200);
    expect(me.json).toMatchObject({ role: 'patient', display_name: 'Sample patient', lang: 'en', consent: { version: 'care-draft-1' } });
    expect(rows('SELECT p.role FROM profiles p JOIN "user" u ON u.id = p.user_id WHERE u.phoneNumber = ?', phone(1))).toEqual([{ role: 'patient' }]);
  });

  it('sees a change written to D1 from outside: the seam the timed tests use', async () => {
    // The patient from the test above (tests in a file run in order): renamed from outside,
    // then read back through the API.
    const id = rows<{ id: string }>('SELECT id FROM "user" WHERE phoneNumber = ?', phone(1))[0]?.id ?? '';
    expect(write("UPDATE profiles SET display_name = 'Sample patient renamed' WHERE user_id = ?", id)).toBe(1);
    const login = await api('POST', '/auth/login', { body: { phone: phone(1), pin: '135790' } });
    expect(login.status).toBe(200);
    expect(login.json.display_name).toBe('Sample patient renamed');
  });
});
