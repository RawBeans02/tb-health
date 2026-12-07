// The patient's record routes end to end on the real schema (MY-CARE-PLAN 5.3, 5.5, 8.1-8.3;
// T4, T9): the router, access, validation and SQL, with the Worker's clock set. Patient A's,
// patient B's, a health worker's, an admin's and an anonymous caller's requests, made-up
// people only. The real Worker on a local D1 runs the same routes in tests/api/care.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatientScope } from '../../../worker/access.ts';
import { makeApp } from '../../../worker/app.ts';
import { RECORD_CAPS } from '../../../worker/db/care.ts';
import { addPerson } from '../../../worker/db/people.ts';
import { addShare } from '../../../worker/db/sharing.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import { fakeAccounts, fakeEnv, ORIGIN } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const A = 'madeUpPatientA0000000000000000001';
const B = 'madeUpPatientB0000000000000000002';
const C = 'madeUpPatientC0000000000000000003';
const W = 'madeUpWorker00000000000000000004';
const ADMIN = 'madeUpAdmin000000000000000000005';

/** 10:00 in Manila on a given date. */
const manila = (date: string, hhmm = '10:00') => new Date(`${date}T${hhmm}:00+08:00`);

async function world() {
  const { db, raw } = sqlite();
  const user = (id: string, n: number) =>
    raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, ?, 1)').run(id, 'account', `${id}@users.invalid`, 'x', 'x', `+63900000000${n}`);
  user(A, 1);
  user(B, 2);
  user(C, 3);
  user(W, 4);
  user(ADMIN, 9);
  await addPerson(db, 0, 'r', { userId: A, role: 'patient', displayName: 'Sample patient A', lang: 'en', noticeVersion: 'care-draft-1' });
  await addPerson(db, 0, 'r', { userId: B, role: 'patient', displayName: 'Sample patient B', lang: 'en', noticeVersion: 'care-draft-1' });
  await addPerson(db, 0, 'r', { userId: W, role: 'worker', displayName: 'Sample worker', lang: 'en', noticeVersion: 'care-draft-1', facilityId: 'sample-facility' });
  raw.prepare('UPDATE workers SET verified_at = 1 WHERE user_id = ?').run(W);
  // C has a profile but no consent in force (5.2: PATIENT needs it); the admin has no record.
  raw.prepare("INSERT INTO profiles (user_id, role, display_name, lang, created_at, updated_at) VALUES (?, 'patient', 'Sample patient C', 'en', 0, 0)").run(C);
  raw.prepare("INSERT INTO profiles (user_id, role, display_name, lang, created_at, updated_at) VALUES (?, 'admin', 'Sample admin', 'en', 0, 0)").run(ADMIN);
  const env = fakeEnv({ DB: db });
  const as = (userId: string | null) => {
    const app = makeApp(ROUTES, () => fakeAccounts(userId));
    return async (method: string, path: string, body?: unknown) => {
      const response = await app.fetch(
        new Request(`${ORIGIN}/api/v1${path}`, {
          method,
          headers: method === 'GET' ? {} : { Origin: ORIGIN, 'Content-Type': 'application/json' },
          ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
        }),
        env,
      );
      const text = await response.text();
      return { status: response.status, json: text ? JSON.parse(text) : null };
    };
  };
  return { db, raw, a: as(A), b: as(B), c: as(C), worker: as(W), admin: as(ADMIN), nobody: as(null) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(manila('2026-11-20'));
});
afterEach(() => vi.useRealTimers());

describe("the patient's day: medicines, doses and the stage (5.3)", () => {
  it('adds a medicine with two times, due from today; the treatment start is set (B6)', async () => {
    const { a } = await world();
    expect((await a('POST', '/care/medicines', { name: 'Sample tablet', amount: '1 tablet', times: ['19:00', '07:00'] })).status).toBe(201);
    const care = await a('GET', '/care');
    expect(care.json.today).toBe('2026-11-20');
    expect(care.json.stage).toBeNull();
    expect(care.json.doses.map((d: { time: string; taken_at: null }) => [d.time, d.taken_at])).toEqual([['07:00', null], ['19:00', null]]);
    expect(care.json.treatment_start_on).toBe('2026-11-20');
    expect(care.json.progress).toEqual({ day: 1, total: 180, month: 1, months: 6, pct: 1 });
  });

  it("marks today's dose once: 409 the second time; undo; another patient's time is 404 (T4)", async () => {
    const { a, b } = await world();
    await a('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] });
    const timeId = (await a('GET', '/care')).json.doses[0].time_id;
    const taken = await a('PUT', `/care/doses/${timeId}`);
    expect(taken.status).toBe(200);
    expect(taken.json.taken_at).toBe(manila('2026-11-20').toISOString());
    expect((await a('PUT', `/care/doses/${timeId}`)).json).toEqual({ error: { code: 'already_taken' } });
    expect((await b('PUT', `/care/doses/${timeId}`)).json).toEqual({ error: { code: 'not_found' } });
    expect((await b('DELETE', `/care/doses/${timeId}`)).status).toBe(404);
    expect((await a('DELETE', `/care/doses/${timeId}`)).status).toBe(204);
    expect((await a('DELETE', `/care/doses/${timeId}`)).status).toBe(404);
    expect((await a('PUT', `/care/doses/${timeId}`)).status).toBe(200);
  });

  it('turns the day at Manila midnight, 16:00 UTC: a new day, nothing marked yet', async () => {
    const { a } = await world();
    await a('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] });
    const timeId = (await a('GET', '/care')).json.doses[0].time_id;
    vi.setSystemTime(new Date('2026-11-20T15:59:59Z'));
    await a('PUT', `/care/doses/${timeId}`);
    expect((await a('GET', '/care')).json.doses[0].taken_at).not.toBeNull();
    vi.setSystemTime(new Date('2026-11-20T16:00:00Z'));
    const next = await a('GET', '/care');
    expect(next.json.today).toBe('2026-11-21');
    expect(next.json.doses[0].taken_at).toBeNull();
  });

  it("refuses a mark or an undo for a day that isn't today: 409 day_changed, nothing written (G2-10)", async () => {
    const { a, raw } = await world();
    await a('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] });
    const timeId = (await a('GET', '/care')).json.doses[0].time_id;
    const marks = () => raw.prepare('SELECT dose_on, undone_at FROM doses ORDER BY taken_at').all();
    // 00:10 in Manila: the page still shows yesterday.
    vi.setSystemTime(manila('2026-11-21', '00:10'));
    expect(await a('PUT', `/care/doses/${timeId}`, { dose_on: '2026-11-20' })).toEqual({ status: 409, json: { error: { code: 'day_changed' } } });
    expect(marks()).toEqual([]);
    expect((await a('PUT', `/care/doses/${timeId}`, { dose_on: 'not-a-date' })).json).toEqual({ error: { code: 'validation', fields: { dose_on: 'invalid' } } });
    expect((await a('PUT', `/care/doses/${timeId}`, { dose_on: '2026-11-21' })).status).toBe(200);
    expect(marks()).toEqual([{ dose_on: '2026-11-21', undone_at: null }]);
    expect(await a('DELETE', `/care/doses/${timeId}`, { dose_on: '2026-11-20' })).toEqual({ status: 409, json: { error: { code: 'day_changed' } } });
    expect(marks()).toEqual([{ dose_on: '2026-11-21', undone_at: null }]);
    expect((await a('DELETE', `/care/doses/${timeId}`, { dose_on: '2026-11-21' })).status).toBe(204);
    expect((await a('GET', '/care')).json.doses[0].taken_at).toBeNull();
    // With no day, as an older page sends: the server's today, as before.
    expect((await a('PUT', `/care/doses/${timeId}`, {})).status).toBe(200);
  });

  it('refuses dates before today where they change what was due (3.2)', async () => {
    const { a } = await world();
    expect((await a('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'], starts_on: '2026-11-19' })).json).toEqual({ error: { code: 'validation', fields: { starts_on: 'before_today' } } });
    expect((await a('POST', '/care/medicines', { name: 'x', times: [] })).json.error.fields).toEqual({ times: 'invalid' });
    expect((await a('POST', '/care/medicines', { name: 'x', times: ['7:00'] })).json.error.fields).toEqual({ times: 'invalid' });
    const id = (await a('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] })).json.id;
    expect((await a('POST', `/care/medicines/${id}/end`, { ends_on: '2026-11-19' })).json.error.fields).toEqual({ ends_on: 'before_today' });
  });

  it("ends a medicine today (D2's Remove): due through today, then gone; never twice; never another's", async () => {
    const { a, b } = await world();
    const id = (await a('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] })).json.id;
    expect((await b('POST', `/care/medicines/${id}/end`, { ends_on: '2026-11-20' })).status).toBe(404);
    expect((await a('POST', `/care/medicines/${id}/end`, { ends_on: '2026-11-20' })).status).toBe(200);
    expect((await a('POST', `/care/medicines/${id}/end`, { ends_on: '2026-11-20' })).json).toEqual({ error: { code: 'already_ended' } });
    expect((await a('GET', '/care')).json.doses).toHaveLength(1);
    vi.setSystemTime(manila('2026-11-21'));
    expect((await a('GET', '/care')).json.doses).toHaveLength(0);
  });

  it("changes the stage from today (decision 4), but never to Treatment completed, which only a health worker sets (MC26); completed treatment has nothing due", async () => {
    const { db, a, worker } = await world();
    await a('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] });
    expect((await a('POST', '/care/stage', { stage: 'intensive' })).status).toBe(201);
    expect((await a('GET', '/care')).json.stage).toBe('intensive');
    expect((await a('POST', '/care/stage', { stage: 'cured' })).status).toBe(422);
    expect(await a('POST', '/care/stage', { stage: 'done' })).toEqual({ status: 422, json: { error: { code: 'validation', fields: { stage: 'invalid' } } } });
    expect((await a('GET', '/care')).json.stage).toBe('intensive');
    await addShare(db, { patientId: A } as unknown as PatientScope, W, 1, 'r');
    expect((await worker('POST', `/worker/patients/${A}/stage`, { stage: 'done' })).status).toBe(201);
    const care = await a('GET', '/care');
    expect(care.json.stage).toBe('done');
    expect(care.json.doses).toEqual([]);
  });

  it("can't move off Treatment completed, whoever set it (MC37): 409 treatment_completed, with nothing written; a health worker still can", async () => {
    const { db, raw, a, worker } = await world();
    await addShare(db, { patientId: A } as unknown as PatientScope, W, 1, 'r');
    expect((await worker('POST', `/worker/patients/${A}/stage`, { stage: 'done' })).status).toBe(201);
    const state = () => ({
      stages: raw.prepare('SELECT stage, set_by_role FROM stage_changes WHERE patient_id = ? ORDER BY created_at').all(A),
      patient: raw.prepare('SELECT treatment_start_on, updated_at FROM patients WHERE user_id = ?').get(A),
    });
    const before = state();
    expect(before.stages).toEqual([{ stage: 'done', set_by_role: 'worker' }]);
    // Later the same day, so a touch would show.
    vi.setSystemTime(manila('2026-11-20', '11:00'));
    for (const stage of ['screening', 'testing', 'intensive', 'continuation']) {
      expect([stage, await a('POST', '/care/stage', { stage })]).toEqual([stage, { status: 409, json: { error: { code: 'treatment_completed' } } }]);
    }
    // Its own "done" is still MC26's 422: the fields are checked first.
    expect(await a('POST', '/care/stage', { stage: 'done' })).toEqual({ status: 422, json: { error: { code: 'validation', fields: { stage: 'invalid' } } } });
    expect(state()).toEqual(before);
    expect((await a('GET', '/care')).json.stage).toBe('done');
    // A health worker moves them on, and the patient can change it again.
    expect((await worker('POST', `/worker/patients/${A}/stage`, { stage: 'continuation' })).status).toBe(201);
    expect((await a('POST', '/care/stage', { stage: 'intensive' })).status).toBe(201);
    expect((await a('GET', '/care')).json.stage).toBe('intensive');
    // A "done" a patient set before MC26 (the alpha's made-up rows) holds them too.
    raw.prepare("INSERT INTO stage_changes (id, patient_id, stage, effective_on, set_by, set_by_role, created_at) VALUES ('madeUpStageDone', ?, 'done', '2026-11-20', ?, 'patient', ?)").run(A, A, Date.now() + 1);
    expect((await a('POST', '/care/stage', { stage: 'continuation' })).status).toBe(409);
    expect((await a('GET', '/care')).json.stage).toBe('done');
  });
});

describe('the month and the records (5.3)', () => {
  it('gives each day of a month its state; no month after this one', async () => {
    const { a } = await world();
    vi.setSystemTime(manila('2026-11-17'));
    await a('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] });
    const timeId = (await a('GET', '/care')).json.doses[0].time_id;
    await a('PUT', `/care/doses/${timeId}`);
    vi.setSystemTime(manila('2026-11-20'));
    const month = await a('GET', '/care/month?m=2026-11');
    expect(month.json.days).toHaveLength(30);
    expect(month.json.days.slice(15, 21).map((d: { state: string }) => d.state)).toEqual(['none', 'taken', 'missed', 'missed', 'today', 'none']);
    expect((await a('GET', '/care/month?m=2026-12')).json.error.fields).toEqual({ m: 'invalid' });
    expect((await a('GET', '/care/month?m=11-2026')).status).toBe(422);
  });

  it('lists records newest first, by kind; a bad kind or an unknown parameter is refused', async () => {
    const { a } = await world();
    await a('POST', '/care/results', { result_on: '2026-11-01', kind: 'xray', text: 'Sample result' });
    await a('POST', '/care/results', { result_on: '2026-11-10', kind: 'smear', text: 'Later sample result' });
    const page = await a('GET', '/care/records?kind=results');
    expect(page.json.entries.map((e: { result_on: string }) => e.result_on)).toEqual(['2026-11-10', '2026-11-01']);
    expect(page.json.next).toBeNull();
    expect((await a('GET', '/care/records?kind=photos')).json.error.fields).toEqual({ kind: 'invalid' });
    expect((await a('GET', '/care/records?kind=results&phone=1')).json.error.fields).toEqual({ phone: 'unknown' });
  });
});

describe('the day-to-day entries (5.3)', () => {
  it("asks why for the newest missed day in the last 7; refuses a day that wasn't missed", async () => {
    const { a } = await world();
    vi.setSystemTime(manila('2026-11-17'));
    await a('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] });
    vi.setSystemTime(manila('2026-11-20'));
    expect((await a('GET', '/care')).json.missed_without_reason).toEqual({ missed_on: '2026-11-19' });
    expect((await a('POST', '/care/missed-reasons', { missed_on: '2026-11-19', reason: 'forgot' })).status).toBe(201);
    expect((await a('GET', '/care')).json.missed_without_reason).toEqual({ missed_on: '2026-11-18' });
    expect((await a('POST', '/care/missed-reasons', { missed_on: '2026-11-20', reason: 'forgot' })).json.error.fields).toEqual({ missed_on: 'not_missed' });
    expect((await a('POST', '/care/missed-reasons', { missed_on: '2026-11-16', reason: 'forgot' })).json.error.fields).toEqual({ missed_on: 'not_missed' });
  });

  it("keeps one live feeling a day, flags it from the server's list, and keeps 'fine' alone", async () => {
    const { a, raw } = await world();
    expect((await a('POST', '/care/feelings', { items: ['fine', 'nausea'] })).json.error.fields).toEqual({ items: 'fine_alone' });
    expect((await a('POST', '/care/feelings', { items: ['vision', 'nausea'], note: 'Sample note' })).json.flagged).toBe(true);
    expect((await a('POST', '/care/feelings', { items: ['fine'] })).json.flagged).toBe(false);
    const care = await a('GET', '/care');
    expect(care.json.feeling_today).toMatchObject({ items: ['fine'], note: null, flagged: false });
    expect(raw.prepare('SELECT count(*) AS n FROM feelings WHERE superseded_at IS NULL').get()).toEqual({ n: 1 });
    expect(raw.prepare('SELECT count(*) AS n FROM feelings').get()).toEqual({ n: 2 });
  });

  it('takes a weight with one decimal at most, never rounded; a second today supersedes the first', async () => {
    const { a } = await world();
    expect((await a('POST', '/care/weights', { kg: 54.15 })).json.error.fields).toEqual({ kg: 'invalid' });
    expect((await a('POST', '/care/weights', { kg: 1.9 })).json.error.fields).toEqual({ kg: 'out_of_range' });
    await a('POST', '/care/weights', { kg: 54.1 });
    await a('POST', '/care/weights', { kg: 54.3 });
    const care = await a('GET', '/care');
    expect(care.json.weights).toEqual([{ weighed_on: '2026-11-20', kg: 54.3 }]);
    expect(care.json.weight_first).toEqual({ weighed_on: '2026-11-20', kg: 54.3 });
  });

  it('refuses a household with more under 5 than in all, rather than lowering it', async () => {
    const { a } = await world();
    expect((await a('PUT', '/care/household', { total: 2, under_5: 3, checked: 'some' })).json.error.fields).toEqual({ under_5: 'more_than_total' });
    expect((await a('PUT', '/care/household', { total: 5, under_5: 1, checked: 'some' })).status).toBe(200);
    expect((await a('GET', '/care')).json.household).toEqual({ total: 5, under_5: 1, checked: 'some' });
  });

  it("keeps notes as typed, markup included (T9); a consultation's next visit becomes the patient's", async () => {
    const { a } = await world();
    const notes = 'Seen <img src=x onerror=alert(1)> today.\n</script>';
    const id = (await a('POST', '/care/consultations', { seen_on: '2026-11-19', notes, next_visit_on: '2026-12-03', place: 'Sample health center' })).json.id;
    const care = await a('GET', '/care');
    expect(care.json.next_visit).toEqual({ on: '2026-12-03', place: 'Sample health center', place_id: null });
    expect((await a('GET', '/care/records?kind=visits')).json.entries[0]).toMatchObject({ id, notes });
  });

  it('retracts an entry once, by its author only; it leaves the lists', async () => {
    const { a, b } = await world();
    const question = (await a('POST', '/care/questions', { text: 'A sample question?' })).json.id;
    expect((await a('GET', '/care')).json.questions).toHaveLength(1);
    expect((await b('POST', `/care/questions/${question}/retract`)).status).toBe(404);
    expect((await a('POST', `/care/questions/${question}/retract`)).status).toBe(200);
    expect((await a('POST', `/care/questions/${question}/retract`)).json).toEqual({ error: { code: 'already_retracted' } });
    expect((await a('GET', '/care')).json.questions).toEqual([]);
  });

  it('retracts a visit and a result once, by their author only; each leaves its list, and the row stays, marked (plan 3.1)', async () => {
    const { a, b, raw } = await world();
    const visit = (await a('POST', '/care/consultations', { seen_on: '2026-11-19', notes: 'Sample record fixture' })).json.id;
    const result = (await a('POST', '/care/results', { result_on: '2026-11-19', kind: 'xray', text: 'Sample record fixture' })).json.id;
    for (const [kind, table, id] of [
      ['visits', 'consultations', visit],
      ['results', 'results', result],
    ] as const) {
      // GET /care/records gives each entry's author role: the page's switch for its control.
      expect((await a('GET', `/care/records?kind=${kind}`)).json.entries).toEqual([expect.objectContaining({ id, author_role: 'patient' })]);
      expect(await b('POST', `/care/${table}/${id}/retract`)).toEqual({ status: 404, json: { error: { code: 'not_found' } } });
      expect(await a('POST', `/care/${table}/${id}/retract`)).toEqual({ status: 200, json: { id, retracted: true } });
      expect(await a('POST', `/care/${table}/${id}/retract`)).toEqual({ status: 409, json: { error: { code: 'already_retracted' } } });
      expect((await a('GET', `/care/records?kind=${kind}`)).json.entries).toEqual([]);
      expect(raw.prepare(`SELECT retracted_at, retracted_by FROM ${table} WHERE id = ?`).get(id)).toEqual({ retracted_at: manila('2026-11-20').getTime(), retracted_by: A });
    }
  });

  it("refuses a patient retracting a health worker's note in their own Visits tab, as an entry not theirs (404); the note stays (T15)", async () => {
    const { a, worker, raw, db } = await world();
    await addShare(db, { patientId: A } as unknown as PatientScope, W, 1, 'r');
    const note = await worker('POST', `/worker/patients/${A}/notes`, { notes: 'Sample record fixture' });
    expect(note.status).toBe(201);
    const own = (await a('POST', '/care/consultations', { seen_on: '2026-11-19', notes: 'Sample record fixture' })).json.id;
    const visits = async () => ((await a('GET', '/care/records?kind=visits')).json.entries as { id: string; author_role: string }[]).map((entry) => [entry.id, entry.author_role]);
    expect(await visits()).toEqual([
      [note.json.id, 'worker'],
      [own, 'patient'],
    ]);
    expect(await a('POST', `/care/consultations/${note.json.id}/retract`)).toEqual({ status: 404, json: { error: { code: 'not_found' } } });
    expect(await visits()).toEqual([
      [note.json.id, 'worker'],
      [own, 'patient'],
    ]);
    expect(raw.prepare('SELECT retracted_at, retracted_by FROM consultations WHERE id = ?').get(note.json.id)).toEqual({ retracted_at: null, retracted_by: null });
  });

  it('refuses retracting a question once a health worker has answered it: 409 already_answered, and it stays with its answer (T15)', async () => {
    const { a, b, worker, raw, db } = await world();
    await addShare(db, { patientId: A } as unknown as PatientScope, W, 1, 'r');
    const asked = (await a('POST', '/care/questions', { text: 'A sample question?' })).json.id;
    expect((await worker('POST', `/worker/patients/${A}/questions/${asked}/answer`, { answer: 'Sample record fixture' })).status).toBe(200);
    expect(await b('POST', `/care/questions/${asked}/retract`)).toEqual({ status: 404, json: { error: { code: 'not_found' } } });
    expect(await a('POST', `/care/questions/${asked}/retract`)).toEqual({ status: 409, json: { error: { code: 'already_answered' } } });
    expect((await a('GET', '/care')).json.questions).toEqual([expect.objectContaining({ id: asked, answer: 'Sample record fixture', answered_by_name: 'Sample worker' })]);
    expect(raw.prepare('SELECT retracted_at FROM questions WHERE id = ?').get(asked)).toEqual({ retracted_at: null });
    // An answered question retracted before this rule came in is refused as retracted already.
    raw.prepare('UPDATE questions SET retracted_at = 1 WHERE id = ?').run(asked);
    expect(await a('POST', `/care/questions/${asked}/retract`)).toEqual({ status: 409, json: { error: { code: 'already_retracted' } } });
  });

  it('sets and clears the next visit; never before today', async () => {
    const { a } = await world();
    expect((await a('PUT', '/care/next-visit', { on: '2026-11-19' })).json.error.fields).toEqual({ on: 'before_today' });
    expect((await a('PUT', '/care/next-visit', { on: '2026-12-01', place_id: 'sample-health-center' })).status).toBe(200);
    expect((await a('GET', '/care')).json.next_visit).toEqual({ on: '2026-12-01', place: null, place_id: 'sample-health-center' });
    expect((await a('PUT', '/care/next-visit', { on: null })).status).toBe(200);
    expect((await a('GET', '/care')).json.next_visit).toBeNull();
  });

  it("doesn't let a visit typed in afterwards move the next visit to an older one; a newer visit still does (review TB-R21)", async () => {
    const { a } = await world();
    const visit = (seenOn: string, nextOn: string, place: string) => a('POST', '/care/consultations', { seen_on: seenOn, notes: 'Sample record fixture', next_visit_on: nextOn, place });
    const upcoming = { on: '2026-12-03', place: 'Sample health center', place_id: null };
    expect((await visit('2026-11-19', '2026-12-03', 'Sample health center')).status).toBe(201);
    // An older visit whose own next date has passed, then one whose next date is later: neither replaces it.
    expect((await visit('2026-10-01', '2026-10-15', 'Sample old clinic')).status).toBe(201);
    expect((await a('GET', '/care')).json.next_visit).toEqual(upcoming);
    expect((await visit('2026-11-01', '2026-12-20', 'Sample other clinic')).status).toBe(201);
    expect((await a('GET', '/care')).json.next_visit).toEqual(upcoming);
    // Each keeps its own next date in the list.
    const entries = (await a('GET', '/care/records?kind=visits')).json.entries as { next_visit_on: string }[];
    expect(entries.map((entry) => entry.next_visit_on).sort()).toEqual(['2026-10-15', '2026-12-03', '2026-12-20']);
    // A newer visit that moves it earlier still sets it.
    expect((await visit('2026-11-20', '2026-11-27', 'Sample health center')).status).toBe(201);
    expect((await a('GET', '/care')).json.next_visit).toEqual({ on: '2026-11-27', place: 'Sample health center', place_id: null });
  });
});

describe("a retracted visit's next visit (B7; review TB-R21)", () => {
  const visit = (a: Awaited<ReturnType<typeof world>>['a'], seenOn: string, nextOn: string, place: string) =>
    a('POST', '/care/consultations', { seen_on: seenOn, notes: 'Sample record fixture', next_visit_on: nextOn, place }).then((answer) => answer.json.id as string);
  const next = async (a: Awaited<ReturnType<typeof world>>['a']) => (await a('GET', '/care')).json.next_visit;

  it('moves to the newest other live visit with a next date, then to none once none is left', async () => {
    const { a } = await world();
    const older = await visit(a, '2026-11-01', '2026-12-20', 'Sample other clinic');
    const newer = await visit(a, '2026-11-19', '2026-12-03', 'Sample health center');
    expect(await next(a)).toEqual({ on: '2026-12-03', place: 'Sample health center', place_id: null });
    expect((await a('POST', `/care/consultations/${newer}/retract`)).status).toBe(200);
    expect(await next(a)).toEqual({ on: '2026-12-20', place: 'Sample other clinic', place_id: null });
    expect((await a('POST', `/care/consultations/${older}/retract`)).status).toBe(200);
    expect(await next(a)).toBeNull();
  });

  it("goes to none when the newest other visit's next date has passed, never to an older visit's", async () => {
    const { a } = await world();
    await visit(a, '2026-09-01', '2026-12-25', 'Sample old clinic');
    await visit(a, '2026-10-01', '2026-10-15', 'Sample other clinic');
    const set = await visit(a, '2026-11-19', '2026-12-03', 'Sample health center');
    expect(await next(a)).toEqual({ on: '2026-12-03', place: 'Sample health center', place_id: null });
    expect((await a('POST', `/care/consultations/${set}/retract`)).status).toBe(200);
    expect(await next(a)).toBeNull();
  });

  it("stays for a visit that didn't set it: an older visit, or one with the same date at another place", async () => {
    const { a } = await world();
    const upcoming = { on: '2026-12-03', place: 'Sample health center', place_id: null };
    await visit(a, '2026-11-19', '2026-12-03', 'Sample health center');
    const typedLater = await visit(a, '2026-10-01', '2026-12-20', 'Sample other clinic');
    const elsewhere = await visit(a, '2026-11-10', '2026-12-03', 'Sample other clinic');
    expect(await next(a)).toEqual(upcoming);
    for (const id of [typedLater, elsewhere]) expect((await a('POST', `/care/consultations/${id}/retract`)).status).toBe(200);
    expect(await next(a)).toEqual(upcoming);
  });

  it('stays when it was set with a place from the list (PUT /care/next-visit)', async () => {
    const { a } = await world();
    const set = await visit(a, '2026-11-19', '2026-12-03', 'Sample health center');
    expect((await a('PUT', '/care/next-visit', { on: '2026-12-05', place_id: 'sample-health-center' })).status).toBe(200);
    expect((await a('POST', `/care/consultations/${set}/retract`)).status).toBe(200);
    expect(await next(a)).toEqual({ on: '2026-12-05', place: null, place_id: 'sample-health-center' });
  });

  it('changes nothing when the retract is refused: not the caller\'s (404), or retracted already (409)', async () => {
    const { a, b } = await world();
    await visit(a, '2026-11-01', '2026-12-20', 'Sample other clinic');
    const set = await visit(a, '2026-11-19', '2026-12-03', 'Sample health center');
    const upcoming = { on: '2026-12-03', place: 'Sample health center', place_id: null };
    expect((await b('POST', `/care/consultations/${set}/retract`)).status).toBe(404);
    expect(await next(a)).toEqual(upcoming);
    expect((await a('POST', `/care/consultations/${set}/retract`)).status).toBe(200);
    // Set again by hand to what the retracted visit had: a second retract is refused and leaves it.
    expect((await a('PUT', '/care/next-visit', { on: '2026-12-03', place: 'Sample health center' })).status).toBe(200);
    expect((await a('POST', `/care/consultations/${set}/retract`)).status).toBe(409);
    expect(await next(a)).toEqual(upcoming);
  });
});

describe('who may reach a record (5.2, 8.3, T14)', () => {
  const ROUTES_TRIED: [string, string, unknown?][] = [
    ['GET', '/care'],
    ['GET', '/care/month?m=2026-11'],
    ['GET', '/care/records?kind=visits'],
    ['PUT', '/care/doses/madeUpTimeId'],
    ['DELETE', '/care/doses/madeUpTimeId'],
    ['POST', '/care/medicines', { name: 'x', times: ['07:00'] }],
    ['POST', '/care/stage', { stage: 'testing' }],
    ['POST', '/care/feelings', { items: ['fine'] }],
    ['POST', '/care/weights', { kg: 50 }],
    ['PUT', '/care/household', { total: 1, under_5: 0, checked: 'none' }],
    ['POST', '/care/shares/preview', { worker_code: 'TBPH-K7QM-3XRA' }],
    ['POST', '/care/shares', { worker_code: 'TBPH-K7QM-3XRA' }],
    ['DELETE', '/care/shares/madeUpShareId'],
    ['POST', '/care/patient-code'],
  ];

  it.each([
    ['a health worker', 'worker', 403, 'wrong_role'],
    ['an admin', 'admin', 403, 'wrong_role'],
    ['a patient without consent', 'c', 403, 'no_consent'],
    ['no one signed in', 'nobody', 401, 'no_session'],
  ] as const)('refuses %s on every record route', async (_, who, status, code) => {
    const people = await world();
    for (const [method, path, body] of ROUTES_TRIED) {
      const answer = await people[who](method, path, body);
      expect([path, answer.status, answer.json?.error?.code]).toEqual([path, status, code]);
    }
  });
});

describe('what one patient can write, at most (review TB-R6)', () => {
  const count = (raw: Awaited<ReturnType<typeof world>>['raw'], sql: string) => (raw.prepare(sql).get() as { n: number }).n;
  const medicine = (n: number) => ({ name: `Sample medicine ${n}`, times: ['07:00', '19:00'] });

  it('refuses a medicine past the live cap and writes nothing; ending one makes room', async () => {
    const { raw, a } = await world();
    const half = RECORD_CAPS.liveMedicines / 2;
    for (let n = 0; n < half; n++) expect((await a('POST', '/care/medicines', medicine(n))).status).toBe(201);
    vi.setSystemTime(manila('2026-11-21'));
    for (let n = half; n < RECORD_CAPS.liveMedicines; n++) expect((await a('POST', '/care/medicines', medicine(n))).status).toBe(201);
    vi.setSystemTime(manila('2026-11-22'));
    const before = raw.prepare("SELECT updated_at FROM patients WHERE user_id = ?").get(A);
    const refused = await a('POST', '/care/medicines', medicine(99));
    expect([refused.status, refused.json.error]).toEqual([422, { code: 'validation', fields: { medicines: 'too_many' } }]);
    expect(count(raw, 'SELECT count(*) AS n FROM medicines')).toBe(RECORD_CAPS.liveMedicines);
    expect(count(raw, 'SELECT count(*) AS n FROM medicine_times')).toBe(RECORD_CAPS.liveMedicines * 2);
    expect(raw.prepare("SELECT updated_at FROM patients WHERE user_id = ?").get(A)).toEqual(before);
    const first = (raw.prepare('SELECT id FROM medicines ORDER BY created_at LIMIT 1').get() as { id: string }).id;
    expect((await a('POST', `/care/medicines/${first}/end`, { ends_on: '2026-11-22' })).status).toBe(200);
    expect((await a('POST', '/care/medicines', medicine(99))).status).toBe(201);
  });

  it('refuses more medicines in a day than the daily cap, even when each is ended; the next day takes them', async () => {
    const { raw, a } = await world();
    for (let n = 0; n < RECORD_CAPS.medicinesPerDay; n++) {
      const id = (await a('POST', '/care/medicines', medicine(n))).json.id;
      expect((await a('POST', `/care/medicines/${id}/end`, { ends_on: '2026-11-20' })).status).toBe(200);
    }
    expect((await a('POST', '/care/medicines', medicine(99))).json.error.fields).toEqual({ medicines: 'too_many' });
    expect(count(raw, 'SELECT count(*) AS n FROM medicines')).toBe(RECORD_CAPS.medicinesPerDay);
    vi.setSystemTime(manila('2026-11-21'));
    expect((await a('POST', '/care/medicines', medicine(99))).status).toBe(201);
  });

  it("refuses a How I feel save past the day's cap, and the day's last save stays live", async () => {
    const { raw, a } = await world();
    let last = '';
    for (let n = 0; n < RECORD_CAPS.feelingsPerDay; n++) last = (await a('POST', '/care/feelings', { items: ['fine'] })).json.id;
    const refused = await a('POST', '/care/feelings', { items: ['nausea'] });
    expect([refused.status, refused.json.error.fields]).toEqual([422, { feelings: 'too_many' }]);
    expect(count(raw, 'SELECT count(*) AS n FROM feelings')).toBe(RECORD_CAPS.feelingsPerDay);
    expect(raw.prepare('SELECT id FROM feelings WHERE superseded_at IS NULL').all()).toEqual([{ id: last }]);
    expect(count(raw, "SELECT count(*) AS n FROM feeling_items WHERE item = 'nausea'")).toBe(0);
    vi.setSystemTime(manila('2026-11-21'));
    expect((await a('POST', '/care/feelings', { items: ['nausea'] })).status).toBe(201);
  });
});
