// Sharing against the real Worker and a local D1 (MY-CARE-PLAN 5.3, 5.4, 8.2; T5, T6; phase D).
// Number 0 is the health worker (helpers.ts workerCookie) and number 1 is patient A
// (patientCookie), whichever file ran first. Values carry "Sample record fixture" where they
// can, so run.sh's T10 scan of the Worker's log covers them. The 429 tests use up the hour's
// tries and then clear share_tries through write(), the one seam that changes D1 from outside.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminCookie, API_HEADERS, api, apiHeaders, freshCode, login, OTHER_PIN, patientCookie, phone, PIN, rows, sessionCookie, shownName, TEST_CODE, workerCookie, write } from './helpers.ts';

let admin = '';
let patient = '';
let worker = { cookie: '', id: '' };
let workerCode = '';

beforeAll(async () => {
  admin = await adminCookie();
  worker = await workerCookie(admin, phone(0));
  patient = await patientCookie(admin, phone(1));
  workerCode = (await api('GET', '/worker', { cookie: worker.cookie })).json.share_code;
  write('DELETE FROM share_tries');
});

afterAll(() => {
  // Patient A keeps no share for the files that run after this one.
  write('UPDATE shares SET revoked_at = 1 WHERE revoked_at IS NULL');
  write('DELETE FROM share_tries');
});

describe("the patient's sharing routes (5.3; phase D's D4)", () => {
  it("previews the health worker by their code, with the API's headers; 404 for no one, 422 for what can't be a code", async () => {
    expect(workerCode).toMatch(/^TBPH-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    const seen = await api('POST', '/care/shares/preview', { body: { worker_code: workerCode.toLowerCase() }, cookie: patient });
    expect(seen.status).toBe(200);
    expect(seen.json).toEqual({ display_name: 'Sample record fixture worker', facility_id: 'sample-health-center-quezon-city' });
    expect(apiHeaders(seen)).toEqual(API_HEADERS);
    expect((await api('POST', '/care/shares/preview', { body: { worker_code: 'TBPH-2222-2222' }, cookie: patient })).status).toBe(404);
    expect((await api('POST', '/care/shares/preview', { body: { worker_code: 'https://tb-ph.example/x' }, cookie: patient })).json).toEqual({ error: { code: 'validation', fields: { worker_code: 'invalid' } } });
  });

  it('shares once on D1 (the partial-index upsert), lists it in GET /care, and stops it', async () => {
    const made = await api('POST', '/care/shares', { body: { worker_code: workerCode }, cookie: patient });
    expect(made.status).toBe(201);
    const again = await api('POST', '/care/shares', { body: { worker_code: workerCode }, cookie: patient });
    expect([again.status, again.json.id]).toEqual([200, made.json.id]);
    expect(rows('SELECT count(*) AS n FROM shares WHERE id = ? AND revoked_at IS NULL', made.json.id)).toEqual([{ n: 1 }]);
    expect((await api('GET', '/care', { cookie: patient })).json.shares).toEqual([
      { id: made.json.id, display_name: 'Sample record fixture worker', facility_id: 'sample-health-center-quezon-city', since: expect.any(String) },
    ]);
    expect((await api('DELETE', `/care/shares/${made.json.id}`, { body: {}, cookie: patient })).status).toBe(204);
    expect((await api('DELETE', `/care/shares/${made.json.id}`, { body: {}, cookie: patient })).json).toEqual({ error: { code: 'already_stopped' } });
    expect((await api('GET', '/care', { cookie: patient })).json.shares).toEqual([]);
  });

  it("gives the patient a one-time code; D1 keeps only its HMAC", async () => {
    const made = await api('POST', '/care/patient-code', { body: {}, cookie: patient });
    expect(made.status).toBe(201);
    expect(made.json.code).toMatch(/^TBPH-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    const bare = made.json.code.replace(/-/g, '').slice(4);
    expect(JSON.stringify(rows('SELECT * FROM patient_codes'))).not.toContain(bare);
    expect(JSON.stringify(rows('SELECT * FROM audit_log'))).not.toContain(bare);
  });

  it('refuses the 11th lookup in an hour with 429 and Retry-After (5.4)', async () => {
    write('DELETE FROM share_tries');
    for (let n = 0; n < 10; n++) expect((await api('POST', '/care/shares/preview', { body: { worker_code: workerCode }, cookie: patient })).status).toBe(200);
    const refused = await api('POST', '/care/shares/preview', { body: { worker_code: workerCode }, cookie: patient });
    expect(refused.json).toEqual({ error: { code: 'too_many' } });
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('Retry-After'))).toBeGreaterThan(3500);
    write('DELETE FROM share_tries');
  });
});

describe("the health worker's view (5.3; phase D's D5)", () => {
  it('redeems a patient code once, then lists the patient and shows the record, each read audited', async () => {
    write('DELETE FROM share_tries');
    const code = (await api('POST', '/care/patient-code', { body: {}, cookie: patient })).json.code;
    const made = await api('POST', '/worker/patients', { body: { patient_code: code }, cookie: worker.cookie });
    expect(made.status).toBe(201);
    const pid = made.json.patient_id;
    expect((await api('POST', '/worker/patients', { body: { patient_code: code }, cookie: worker.cookie })).json).toEqual({ error: { code: 'not_found' } });
    const list = await api('GET', '/worker/patients', { cookie: worker.cookie });
    expect(list.status).toBe(200);
    expect(apiHeaders(list)).toEqual(API_HEADERS);
    expect(list.json.patients.map((p: { id: string }) => p.id)).toEqual([pid]);
    expect(list.json.patients[0]).toMatchObject({ days: expect.any(Array), status: expect.stringMatching(/^(check|ok|new|done)$/), reasons: { missed: expect.any(Array) } });
    const record = await api('GET', `/worker/patients/${pid}`, { cookie: worker.cookie });
    expect(record.status).toBe(200);
    expect(record.json).toMatchObject({ id: pid, days: expect.any(Array), summary: expect.any(Object) });
    expect((await api('GET', '/worker/patients/madeUpNobody00000000000000000009', { cookie: worker.cookie })).status).toBe(404);
    expect((await api('GET', `/worker/patients/${pid}`, { cookie: patient })).json).toEqual({ error: { code: 'wrong_role' } });
    expect(rows("SELECT patient_id, target FROM audit_log WHERE action = 'record_viewed' AND actor_id = ? ORDER BY id", worker.id)).toEqual([
      { patient_id: null, target: `workers:${worker.id}` },
      { patient_id: pid, target: `patients:${pid}` },
    ]);
    write('DELETE FROM share_tries');
  });
});

describe("the health worker's writes (5.3; phase D's D6)", () => {
  it('writes once each to the shared record, with the API\'s headers, each audited', async () => {
    const pid = rows<{ patient_id: string }>('SELECT patient_id FROM shares WHERE worker_id = ? AND revoked_at IS NULL', worker.id)[0]?.patient_id ?? '';
    expect(pid).not.toBe('');
    const P = `/worker/patients/${pid}`;
    const note = await api('POST', `${P}/notes`, { body: { notes: 'Sample record fixture note' }, cookie: worker.cookie });
    expect(note.status).toBe(201);
    expect(apiHeaders(note)).toEqual(API_HEADERS);
    expect((await api('POST', `${P}/stage`, { body: { stage: 'intensive' }, cookie: worker.cookie })).status).toBe(201);
    const checkIn = await api('POST', `${P}/check-ins`, { body: { how: 'visit', agreed: 'Sample record fixture agreed' }, cookie: worker.cookie });
    expect(checkIn.status).toBe(201);
    expect(checkIn.json.status).toMatch(/^(check|ok|new|done)$/);
    const asked = (await api('POST', '/care/questions', { body: { text: 'Sample record fixture question' }, cookie: patient })).json.id;
    expect((await api('POST', `${P}/questions/${asked}/answer`, { body: { answer: 'Sample record fixture answer' }, cookie: worker.cookie })).status).toBe(200);
    expect((await api('POST', `${P}/questions/${asked}/answer`, { body: { answer: 'Sample record fixture again' }, cookie: worker.cookie })).json).toEqual({ error: { code: 'already_answered' } });
    const medicine = await api('POST', `${P}/medicines`, { body: { name: 'Sample record fixture tablet', times: ['08:00'] }, cookie: worker.cookie });
    expect(medicine.status).toBe(201);
    // The record says who added it (MC37).
    const listed = (await api('GET', P, { cookie: worker.cookie })).json.medicines as { id: string; entered_by_role: string }[];
    expect(listed.find((m) => m.id === medicine.json.id)?.entered_by_role).toBe('worker');
    const today = (await api('GET', '/care', { cookie: patient })).json.today;
    expect((await api('POST', `${P}/medicines/${medicine.json.id}/end`, { body: { ends_on: today }, cookie: worker.cookie })).status).toBe(200);
    expect(rows("SELECT action FROM audit_log WHERE actor_id = ? AND action NOT IN ('record_viewed', 'signup', 'consent_agreed') ORDER BY id", worker.id).map((row) => (row as { action: string }).action)).toEqual([
      'patient_code_redeemed',
      'share_added',
      'note_added',
      'stage_set',
      'checkin_added',
      'answer_added',
      'medicine_added',
      'medicine_ended',
    ]);
  });

  it("sets Treatment completed, which only a health worker records (MC26) and the patient can't move off (MC37)", async () => {
    const pid = rows<{ patient_id: string }>('SELECT patient_id FROM shares WHERE worker_id = ? AND revoked_at IS NULL', worker.id)[0]?.patient_id ?? '';
    const P = `/worker/patients/${pid}`;
    expect((await api('POST', `${P}/stage`, { body: { stage: 'done' }, cookie: worker.cookie })).status).toBe(201);
    expect((await api('GET', '/care', { cookie: patient })).json.stage).toBe('done');
    const refused = await api('POST', '/care/stage', { body: { stage: 'continuation' }, cookie: patient });
    expect([refused.status, refused.json]).toEqual([409, { error: { code: 'treatment_completed' } }]);
    expect(apiHeaders(refused)).toEqual(API_HEADERS);
    expect((await api('GET', '/care', { cookie: patient })).json.stage).toBe('done');
    // Back, as other files mark this patient's doses.
    expect((await api('POST', `${P}/stage`, { body: { stage: 'intensive' }, cookie: worker.cookie })).status).toBe(201);
  });

  it("takes back the health worker's own note once on D1, audited; the patient's own visit is 404; the worker's download lists it (T15)", async () => {
    const pid = rows<{ patient_id: string }>('SELECT patient_id FROM shares WHERE worker_id = ? AND revoked_at IS NULL', worker.id)[0]?.patient_id ?? '';
    const P = `/worker/patients/${pid}`;
    const note = (await api('POST', `${P}/notes`, { body: { notes: 'Sample record fixture note to take back' }, cookie: worker.cookie })).json.id;
    const today = (await api('GET', '/care', { cookie: patient })).json.today;
    const own = (await api('POST', '/care/consultations', { body: { seen_on: today, notes: 'Sample record fixture visit' }, cookie: patient })).json.id;
    const listed = (await api('GET', P, { cookie: worker.cookie })).json.consultations as { id: string; mine: boolean }[];
    expect([listed.find((c) => c.id === note)?.mine, listed.find((c) => c.id === own)?.mine]).toEqual([true, false]);
    const back = await api('POST', `${P}/notes/${note}/retract`, { body: {}, cookie: worker.cookie });
    expect([back.status, back.json]).toEqual([200, { id: note, retracted: true }]);
    expect(apiHeaders(back)).toEqual(API_HEADERS);
    expect((await api('POST', `${P}/notes/${note}/retract`, { body: {}, cookie: worker.cookie })).json).toEqual({ error: { code: 'already_retracted' } });
    expect((await api('POST', `${P}/notes/${own}/retract`, { body: {}, cookie: worker.cookie })).json).toEqual({ error: { code: 'not_found' } });
    expect(((await api('GET', P, { cookie: worker.cookie })).json.consultations as { id: string }[]).map((c) => c.id)).not.toContain(note);
    expect(rows("SELECT target FROM audit_log WHERE actor_id = ? AND action = 'entry_retracted'", worker.id)).toEqual([{ target: `consultations:${note}` }]);
    const file = await api('POST', '/me/export', { body: { pin: PIN }, cookie: worker.cookie });
    expect(file.status).toBe(200);
    expect((file.json.worker.entries as { id: string; kind: string }[]).filter((entry) => entry.id === note).map((entry) => entry.kind)).toEqual(['consultation', 'consultation_retracted']);
    expect(file.text).not.toContain('Sample record fixture note to take back');
  });

  it('replaces the code: the old one names no one (T6); the admin sees one live share', async () => {
    const old = (await api('GET', '/worker', { cookie: worker.cookie })).json.share_code;
    const made = await api('POST', '/worker/share-code', { body: {}, cookie: worker.cookie });
    expect(made.status).toBe(200);
    expect(made.json.share_code).not.toBe(old);
    write('DELETE FROM share_tries');
    expect((await api('POST', '/care/shares/preview', { body: { worker_code: old }, cookie: patient })).status).toBe(404);
    expect((await api('POST', '/care/shares/preview', { body: { worker_code: made.json.share_code }, cookie: patient })).status).toBe(200);
    workerCode = made.json.share_code;
    const listed = (await api('GET', '/admin/workers', { cookie: admin })).json.workers.find((row: { id: string }) => row.id === worker.id);
    expect(listed.live_shares).toBe(1);
  });

  it('T1: after a PIN reset the shared record is 404 until an admin verifies the worker again', async () => {
    const pid = rows<{ patient_id: string }>('SELECT patient_id FROM shares WHERE worker_id = ? AND revoked_at IS NULL', worker.id)[0]?.patient_id ?? '';
    await freshCode(phone(0), 'reset');
    expect((await api('POST', '/auth/reset-pin', { body: { phone: phone(0), code: TEST_CODE, pin: OTHER_PIN } })).status).toBe(204);
    const back = await login(phone(0), OTHER_PIN);
    expect(back.status).toBe(200);
    worker.cookie = sessionCookie(back);
    expect((await api('GET', `/worker/patients/${pid}`, { cookie: worker.cookie })).json).toEqual({ error: { code: 'not_found' } });
    expect((await api('POST', `/admin/workers/${worker.id}/verify`, { body: { note: "Called the facility's listed number", display_name: shownName(worker.id) }, cookie: admin })).status).toBe(200);
    expect((await api('GET', `/worker/patients/${pid}`, { cookie: worker.cookie })).status).toBe(200);
  });

  it('T5: after a rename the shared record is 404, and the patient\'s preview finds no one; ending the share is the last step', async () => {
    const pid = rows<{ patient_id: string }>('SELECT patient_id FROM shares WHERE worker_id = ? AND revoked_at IS NULL', worker.id)[0]?.patient_id ?? '';
    expect((await api('PATCH', '/me', { body: { display_name: 'Sample record fixture renamed' }, cookie: worker.cookie })).status).toBe(200);
    expect((await api('GET', `/worker/patients/${pid}`, { cookie: worker.cookie })).status).toBe(404);
    write('DELETE FROM share_tries');
    expect((await api('POST', '/care/shares/preview', { body: { worker_code: workerCode }, cookie: patient })).status).toBe(404);
    expect((await api('POST', `/admin/workers/${worker.id}/verify`, { body: { note: "Called the facility's listed number", display_name: 'Sample record fixture renamed' }, cookie: admin })).status).toBe(200);
    expect((await api('DELETE', `/worker/patients/${pid}`, { body: {}, cookie: worker.cookie })).status).toBe(204);
    expect((await api('GET', `/worker/patients/${pid}`, { cookie: worker.cookie })).status).toBe(404);
  });
});
