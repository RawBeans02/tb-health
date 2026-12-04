// The patient's record on the real Worker and a local D1 (MY-CARE-PLAN 5.3, 8.2; T8, T10). The
// route-by-route rules are in tests/unit/care/care-routes.test.ts; this file proves them on
// workerd: Manila's date from the runtime's Intl (plan 4.2), D1's batches and RETURNING, the
// headers, and the log. Number 1, shared with smoke.test.ts; +639000000501 is the retraction
// tests' own, so what they leave behind touches no other file's patient. Every record value
// contains "Sample record fixture", which run.sh's log scan looks for (T10).
import { describe, expect, it } from 'vitest';
import { adminCookie, api, apiHeaders, API_HEADERS, newPatient, patientCookie, phone, PIN } from './helpers.ts';

const FIXTURE = 'Sample record fixture';
let patient = '';

/** Manila's date by Node's clock: +08:00 all year. */
const manilaToday = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);

describe('the record on workerd (5.3, 4.2)', () => {
  it("gives today as Manila's date: workerd's Intl knows Asia/Manila (plan 4.2)", async () => {
    patient = await patientCookie(await adminCookie(), phone(1));
    const care = await api('GET', '/care', { cookie: patient });
    expect(care.status).toBe(200);
    expect(care.json.today).toBe(manilaToday());
    expect(apiHeaders(care)).toEqual(API_HEADERS);
  });

  it("adds a medicine, marks today's dose once, and undoes it with a {} body", async () => {
    const name = `${FIXTURE} tablet ${Date.now()}`;
    const added = await api('POST', '/care/medicines', { body: { name, amount: `${FIXTURE} 1 tablet`, times: ['06:00'] }, cookie: patient });
    expect(added.status).toBe(201);
    const dose = (await api('GET', '/care', { cookie: patient })).json.doses.find((d: { name: string }) => d.name === name);
    expect(dose).toMatchObject({ time: '06:00', taken_at: null });
    const taken = await api('PUT', `/care/doses/${dose.time_id}`, { body: {}, cookie: patient });
    expect(taken.status).toBe(200);
    expect(apiHeaders(taken)).toEqual(API_HEADERS);
    expect((await api('PUT', `/care/doses/${dose.time_id}`, { body: {}, cookie: patient })).json).toEqual({ error: { code: 'already_taken' } });
    expect((await api('PUT', '/care/doses/madeUpTimeId0000000000000000001', { body: {}, cookie: patient })).status).toBe(404);
    // DELETE carries JSON like every write (the lead's call on http-A16).
    expect((await api('DELETE', `/care/doses/${dose.time_id}`, { cookie: patient, headers: { 'Content-Type': 'application/json' } })).status).toBe(400);
    expect((await api('DELETE', `/care/doses/${dose.time_id}`, { body: {}, cookie: patient })).status).toBe(204);
    const after = (await api('GET', '/care', { cookie: patient })).json.doses.find((d: { name: string }) => d.name === name);
    expect(after.taken_at).toBeNull();
  });

  it("marks and undoes with the day the page shows; another day is 409 day_changed, with nothing written (G2-10)", async () => {
    const name = `${FIXTURE} tablet ${Date.now()}`;
    await api('POST', '/care/medicines', { body: { name, times: ['07:00'] }, cookie: patient });
    const dose = (await api('GET', '/care', { cookie: patient })).json.doses.find((d: { name: string }) => d.name === name);
    const yesterday = new Date(Date.parse(`${manilaToday()}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    expect((await api('PUT', `/care/doses/${dose.time_id}`, { body: { dose_on: yesterday }, cookie: patient })).json).toEqual({ error: { code: 'day_changed' } });
    expect((await api('GET', '/care', { cookie: patient })).json.doses.find((d: { name: string }) => d.name === name).taken_at).toBeNull();
    expect((await api('PUT', `/care/doses/${dose.time_id}`, { body: { dose_on: manilaToday() }, cookie: patient })).status).toBe(200);
    expect((await api('DELETE', `/care/doses/${dose.time_id}`, { body: { dose_on: yesterday }, cookie: patient })).status).toBe(409);
    expect((await api('DELETE', `/care/doses/${dose.time_id}`, { body: { dose_on: manilaToday() }, cookie: patient })).status).toBe(204);
  });

  it('refuses Treatment completed from the patient, which only a health worker sets (MC26), and leaves the stage as it was', async () => {
    const before = (await api('GET', '/care', { cookie: patient })).json.stage;
    expect(await api('POST', '/care/stage', { body: { stage: 'done' }, cookie: patient })).toMatchObject({ status: 422, json: { error: { code: 'validation', fields: { stage: 'invalid' } } } });
    expect((await api('GET', '/care', { cookie: patient })).json.stage).toBe(before);
  });

  it('refuses a write from another origin, or with none (T8)', async () => {
    expect((await api('POST', '/care/questions', { body: { text: `${FIXTURE}?` }, cookie: patient, origin: 'https://example.org' })).status).toBe(403);
    expect((await api('POST', '/care/questions', { body: { text: `${FIXTURE}?` }, cookie: patient, origin: null })).status).toBe(403);
  });

  it('saves the day-to-day entries through D1 batches, and reads them back', async () => {
    expect((await api('POST', '/care/feelings', { body: { items: ['nausea', 'vision'], note: `${FIXTURE} note` }, cookie: patient })).json).toMatchObject({ flagged: true });
    expect((await api('POST', '/care/feelings', { body: { items: ['nausea'] }, cookie: patient })).json).toMatchObject({ flagged: false });
    expect((await api('POST', '/care/weights', { body: { kg: 54.1 }, cookie: patient })).status).toBe(201);
    expect((await api('PUT', '/care/household', { body: { total: 3, under_5: 1, checked: 'some' }, cookie: patient })).status).toBe(200);
    const question = (await api('POST', '/care/questions', { body: { text: `${FIXTURE} question?` }, cookie: patient })).json.id;
    const care = (await api('GET', '/care', { cookie: patient })).json;
    expect(care.feeling_today).toMatchObject({ items: ['nausea'], flagged: false });
    expect(care.weights[0]).toEqual({ weighed_on: manilaToday(), kg: 54.1 });
    expect(care.household).toEqual({ total: 3, under_5: 1, checked: 'some' });
    expect(care.questions.some((q: { id: string }) => q.id === question)).toBe(true);
    const month = await api('GET', `/care/month?m=${manilaToday().slice(0, 7)}`, { cookie: patient });
    expect(month.json.days.find((d: { date: string }) => d.date === manilaToday())).toBeDefined();
    expect((await api('GET', '/care/records?kind=medicines', { cookie: patient })).json.entries.length).toBeGreaterThan(0);
  });
});

describe('retracting an entry on workerd (5.3; plan 3.1, T15)', () => {
  const RETRACTS = '+639000000501';
  let cookie = '';

  it("retracts a visit, a result and a question with a {} body: each leaves the page's lists, and the download still holds it, marked", async () => {
    cookie = await newPatient(await adminCookie(), RETRACTS, { display_name: `${FIXTURE} patient` });
    const today = manilaToday();
    const made = {
      consultations: (await api('POST', '/care/consultations', { body: { seen_on: today, notes: `${FIXTURE} visit` }, cookie })).json.id as string,
      results: (await api('POST', '/care/results', { body: { result_on: today, kind: 'xray', text: `${FIXTURE} result` }, cookie })).json.id as string,
      questions: (await api('POST', '/care/questions', { body: { text: `${FIXTURE} question?` }, cookie })).json.id as string,
    };
    for (const [table, id] of Object.entries(made)) {
      const answer = await api('POST', `/care/${table}/${id}/retract`, { body: {}, cookie });
      expect([table, answer.status, answer.json]).toEqual([table, 200, { id, retracted: true }]);
      expect(apiHeaders(answer)).toEqual(API_HEADERS);
      expect((await api('POST', `/care/${table}/${id}/retract`, { body: {}, cookie })).json).toEqual({ error: { code: 'already_retracted' } });
    }
    expect((await api('GET', '/care/records?kind=visits', { cookie })).json.entries).toEqual([]);
    expect((await api('GET', '/care/records?kind=results', { cookie })).json.entries).toEqual([]);
    expect((await api('GET', '/care', { cookie })).json.questions).toEqual([]);
    const file = await api('POST', '/me/export', { body: { pin: PIN }, cookie });
    expect(file.status).toBe(200);
    for (const [table, id] of Object.entries(made)) expect([table, file.json.record[table]]).toEqual([table, [expect.objectContaining({ id, retracted_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/) })]]);
  });

  it("moves the next visit a retracted visit set to the newest other live visit's, then to none, in the retract's D1 batch (B7)", async () => {
    const days = (n: number) => new Date(Date.parse(`${manilaToday()}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    const visit = async (seenOn: string, nextOn: string, place: string) =>
      (await api('POST', '/care/consultations', { body: { seen_on: seenOn, notes: `${FIXTURE} visit`, next_visit_on: nextOn, place }, cookie })).json.id as string;
    const next = async () => (await api('GET', '/care', { cookie })).json.next_visit;
    const older = await visit(days(-2), days(21), `${FIXTURE} other clinic`);
    const newer = await visit(days(-1), days(7), `${FIXTURE} clinic`);
    expect(await next()).toEqual({ on: days(7), place: `${FIXTURE} clinic`, place_id: null });
    expect((await api('POST', `/care/consultations/${newer}/retract`, { body: {}, cookie })).status).toBe(200);
    expect(await next()).toEqual({ on: days(21), place: `${FIXTURE} other clinic`, place_id: null });
    expect((await api('POST', `/care/consultations/${older}/retract`, { body: {}, cookie })).status).toBe(200);
    expect(await next()).toBeNull();
  });
});
