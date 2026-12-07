// The health worker's list, record and redeem end to end on the real schema (MY-CARE-PLAN 5.3,
// 4, 5.6, 8.2; T5, T6; phase D's D5), with the Worker's clock set. Made-up people only. The real
// Worker on a local D1 runs them in tests/api/sharing.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatientScope } from '../../../worker/access.ts';
import { makeApp } from '../../../worker/app.ts';
import { readCode } from '../../../worker/crypto.ts';
import type { Db } from '../../../worker/db/d1.ts';
import { addPerson } from '../../../worker/db/people.ts';
import { addShare, stopShare } from '../../../worker/db/sharing.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import { fakeAccounts, fakeEnv, ORIGIN } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const W = 'madeUpWorkerVerified000000000001';
const W2 = 'madeUpWorkerOther000000000000002';
const NEW = 'madeUpWorkerNew00000000000000003';
const scope = (patientId: string) => ({ patientId }) as unknown as PatientScope;
/** A Manila wall-clock time on a date. */
const manila = (date: string, hhmm = '10:00') => new Date(`${date}T${hhmm}:00+08:00`);
const TODAY = '2026-11-20';

async function world(patients: { id: string; name: string }[] = []) {
  const { db, raw } = sqlite();
  // No phone numbers: these tests never sign in by number, and 200 people wouldn't fit +63900000000n.
  const user = (id: string) => raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?)').run(id, 'account', `${id}@users.invalid`, 'x', 'x');
  for (const [id, verified] of [
    [W, true],
    [W2, true],
    [NEW, false],
  ] as const) {
    user(id);
    await addPerson(db, 0, 'r', { userId: id, role: 'worker', displayName: `Sample worker ${id.slice(-1)}`, lang: 'en', noticeVersion: 'care-draft-1', facilityId: 'sample-facility' });
    if (verified) raw.prepare('UPDATE workers SET verified_at = 1 WHERE user_id = ?').run(id);
  }
  for (const patient of patients) {
    user(patient.id);
    await addPerson(db, 0, 'r', { userId: patient.id, role: 'patient', displayName: patient.name, lang: 'en', noticeVersion: 'care-draft-1' });
  }
  // Batches the app makes, counted (8.2: the list is one).
  let batches = 0;
  const counting: Db = { prepare: (sql) => db.prepare(sql), batch: (statements) => ((batches += 1), db.batch(statements)) };
  const env = fakeEnv({ DB: counting });
  const as = (userId: string) => {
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
  return { db, raw, as, batches: () => batches };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(manila(TODAY));
});
afterEach(() => vi.useRealTimers());

describe('the list (GET /worker/patients; 5.3, DB18, DB19)', () => {
  it("holds only this worker's live shares, in the list's order, with the chips' counts", async () => {
    const people = [
      { id: 'madeUpPatientA0000000000000000001', name: 'Sample Bea' },
      { id: 'madeUpPatientB0000000000000000002', name: 'Sample Ana' },
      { id: 'madeUpPatientC0000000000000000003', name: 'Sample Cora' },
      { id: 'madeUpPatientD0000000000000000004', name: 'Sample Dina' },
      { id: 'madeUpPatientE0000000000000000005', name: 'Sample Ella' },
    ];
    const { db, raw, as } = await world(people);
    const [a, b, c, d, e] = people.map((p) => p.id) as [string, string, string, string, string];
    for (const id of [a, b, c, d]) await addShare(db, scope(id), W, 1, 'r');
    await addShare(db, scope(e), W2, 1, 'r');
    await stopShare(db, scope(d), { workerId: W }, { userId: d, role: 'patient' }, 2, 'r');
    // A and B in treatment; A reported a flagged complaint this morning (example A: no check-in after it).
    for (const id of [a, b]) await as(id)('POST', '/care/stage', { stage: 'continuation' });
    await as(a)('POST', '/care/feelings', { items: ['yellow'] });
    // C is getting tested, with a complaint that isn't flagged.
    await as(c)('POST', '/care/stage', { stage: 'testing' });
    await as(c)('POST', '/care/feelings', { items: ['nausea'] });
    const answer = await as(W)('GET', '/worker/patients');
    expect(answer.status).toBe(200);
    expect(answer.json.today).toBe(TODAY);
    expect(answer.json.patients.map((p: { display_name: string; status: string }) => [p.display_name, p.status])).toEqual([
      ['Sample Bea', 'check'],
      ['Sample Ana', 'ok'],
      ['Sample Cora', 'new'],
    ]);
    expect(answer.json.counts).toEqual({ all: 3, check: 1, feel: 2, ok: 1 });
    const bea = answer.json.patients[0];
    // Choosing a treatment stage starts the treatment's clock (phase C), so Bea is in month 1.
    expect(bea).toMatchObject({ stage: 'continuation', month: { month: 1, months: 6 }, days: ['none', 'none', 'none', 'none', 'none', 'none', 'none'], complete: 0, counted: 0, open: true });
    expect(bea.reasons).toEqual({ missed: [], missed_open: false, flags: [{ item: 'yellow', on: TODAY, at: manila(TODAY).toISOString(), open: true }], complaints: ['yellow'], last_check_in: null });
    // A check-in after the complaint clears it (4.3); one before it doesn't (example A).
    raw.prepare("INSERT INTO check_ins (id, patient_id, worker_id, worker_name, how, agreed, contacted_at, logged_at) VALUES ('ci1', ?, ?, 'Sample worker 1', 'call', 'Sample record fixture', ?, ?)").run(a, W, manila(TODAY, '09:00').getTime(), manila(TODAY, '09:00').getTime());
    expect((await as(W)('GET', '/worker/patients')).json.patients[0].status).toBe('check');
    vi.setSystemTime(manila(TODAY, '11:00'));
    raw.prepare("INSERT INTO check_ins (id, patient_id, worker_id, worker_name, how, agreed, contacted_at, logged_at) VALUES ('ci2', ?, ?, 'Sample worker 1', 'text', 'Sample record fixture', ?, ?)").run(a, W, manila(TODAY, '10:30').getTime(), manila(TODAY, '10:30').getTime());
    const after = (await as(W)('GET', '/worker/patients')).json;
    expect(after.patients.map((p: { display_name: string; status: string }) => [p.display_name, p.status])).toEqual([
      ['Sample Ana', 'ok'],
      ['Sample Bea', 'ok'],
      ['Sample Cora', 'new'],
    ]);
    expect(after.patients[1].reasons.last_check_in).toBe(manila(TODAY, '10:30').toISOString());
  });

  it('shows the week as the dots and weekSum count it, and the month in treatment (Doctor.dc.html)', async () => {
    const [p] = [{ id: 'madeUpPatientA0000000000000000001', name: 'Sample Bea' }];
    const { db, raw, as } = await world([p!]);
    await addShare(db, scope(p!.id), W, 1, 'r');
    vi.setSystemTime(manila('2026-11-15'));
    raw.prepare("UPDATE patients SET treatment_start_on = '2026-09-01' WHERE user_id = ?").run(p!.id);
    await as(p!.id)('POST', '/care/stage', { stage: 'continuation' });
    const made = await as(p!.id)('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] });
    expect(made.status).toBe(201);
    const timeId = (raw.prepare('SELECT id FROM medicine_times').get() as { id: string }).id;
    // Taken on the 15th to the 17th; missed the 18th and 19th; today still open.
    for (const date of ['2026-11-15', '2026-11-16', '2026-11-17']) {
      vi.setSystemTime(manila(date));
      expect((await as(p!.id)('PUT', `/care/doses/${timeId}`)).status).toBe(200);
    }
    vi.setSystemTime(manila(TODAY));
    const row = (await as(W)('GET', '/worker/patients')).json.patients[0];
    expect(row.days).toEqual(['none', 'taken', 'taken', 'taken', 'missed', 'missed', 'today']);
    expect([row.complete, row.counted, row.status, row.reasons.missed]).toEqual([3, 5, 'check', ['2026-11-18', '2026-11-19']]);
    expect(row.month).toEqual({ month: 3, months: 6 });
  });

  it('makes one batch however many patients there are, each statement on an index (5.6, 8.2)', async () => {
    const people = Array.from({ length: 200 }, (_, i) => ({ id: `madeUpPatient${String(i).padStart(19, '0')}`, name: `Sample patient ${i}` }));
    const { db, raw, as, batches } = await world(people);
    for (const p of people) await addShare(db, scope(p.id), W, 1, 'r');
    const before = batches();
    const answer = await as(W)('GET', '/worker/patients');
    expect(answer.json.patients).toHaveLength(200);
    expect(batches() - before).toBe(1);
    // Each of the list's queries finds its rows through an index, never a scan of a whole table.
    const plans = [
      'SELECT patient_id FROM shares WHERE worker_id = ?1 AND revoked_at IS NULL',
      'SELECT stage FROM stage_changes WHERE patient_id IN (SELECT patient_id FROM shares WHERE worker_id = ?1 AND revoked_at IS NULL)',
      'SELECT medicine_time_id FROM doses WHERE patient_id IN (SELECT patient_id FROM shares WHERE worker_id = ?1 AND revoked_at IS NULL) AND dose_on BETWEEN ?2 AND ?3',
      'SELECT f.id FROM feelings f WHERE f.patient_id IN (SELECT patient_id FROM shares WHERE worker_id = ?1 AND revoked_at IS NULL) AND f.feel_on BETWEEN ?2 AND ?3',
      'SELECT max(contacted_at) FROM check_ins WHERE patient_id IN (SELECT patient_id FROM shares WHERE worker_id = ?1 AND revoked_at IS NULL) GROUP BY patient_id',
      'SELECT m.id FROM medicines m WHERE m.patient_id IN (SELECT patient_id FROM shares WHERE worker_id = ?1 AND revoked_at IS NULL)',
      // The record's reads by patient too, two of them on 0006's indexes.
      'SELECT weighed_on FROM weights WHERE patient_id = ?1 AND superseded_at IS NULL ORDER BY weighed_on DESC',
      'SELECT missed_on FROM missed_reasons WHERE patient_id = ?1 AND missed_on BETWEEN ?2 AND ?3',
    ];
    for (const sql of plans) {
      const params = ['w', '2026-11-14', TODAY].slice(0, Math.max(...[...sql.matchAll(/\?(\d)/g)].map((m) => Number(m[1]))));
      const steps = (raw.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as { detail: string }[]).map((step) => step.detail);
      expect(steps.filter((detail) => /^SCAN (?!.*USING)/.test(detail)), sql).toEqual([]);
    }
  });

  it('is refused to a worker not verified yet (403, WORKER) and to a patient', async () => {
    const p = { id: 'madeUpPatientA0000000000000000001', name: 'Sample Bea' };
    const { as } = await world([p]);
    expect((await as(NEW)('GET', '/worker/patients')).json).toEqual({ error: { code: 'not_verified' } });
    expect((await as(p.id)('GET', '/worker/patients')).json).toEqual({ error: { code: 'wrong_role' } });
  });
});

describe('the record (GET /worker/patients/{pid}; DB20)', () => {
  it('shows the groups with their limits, and is 404 for a patient not shared', async () => {
    const people = [
      { id: 'madeUpPatientA0000000000000000001', name: 'Sample Bea' },
      { id: 'madeUpPatientB0000000000000000002', name: 'Sample Ana' },
    ];
    const { db, raw, as } = await world(people);
    const a = people[0]!.id;
    await addShare(db, scope(a), W, 1, 'r');
    for (let i = 0; i < 55; i++) raw.prepare('INSERT INTO questions (id, patient_id, text, asked_at) VALUES (?, ?, ?, ?)').run(`q${i}`, a, `Sample record fixture question ${i}`, i);
    for (let i = 1; i <= 7; i++) {
      vi.setSystemTime(manila(`2026-11-1${i}`));
      await as(a)('POST', '/care/weights', { kg: 50 + i / 10 });
      await as(a)('POST', '/care/feelings', { items: ['fine'] });
    }
    vi.setSystemTime(manila(TODAY));
    await as(a)('POST', '/care/feelings', { items: ['rash', 'nausea'], note: 'Sample record fixture' });
    const record = await as(W)('GET', `/worker/patients/${a}`);
    expect(record.status).toBe(200);
    expect(record.json).toMatchObject({ id: a, display_name: 'Sample Bea', today: TODAY, status: 'ok', today_doses: 'none', stage: null, progress: null, household: null });
    expect(record.json.days).toHaveLength(14);
    expect(record.json.questions).toHaveLength(50);
    expect(record.json.questions[0].text).toBe('Sample record fixture question 54');
    expect(record.json.feelings).toHaveLength(5);
    expect(record.json.feelings[0]).toEqual({ feel_on: TODAY, items: ['nausea', 'rash'], note: 'Sample record fixture' });
    expect(record.json.weights.map((w: { kg: number }) => w.kg)).toEqual([50.7, 50.6, 50.5, 50.4, 50.3]);
    expect(record.json.weight_first).toEqual({ weighed_on: '2026-11-11', kg: 50.1 });
    expect((await as(W)('GET', `/worker/patients/${people[1]!.id}`)).status).toBe(404);
    expect((await as(W2)('GET', `/worker/patients/${a}`)).status).toBe(404);
  });

  it('leaves out the visits, results and questions the patient retracted, and keeps the rest (DB20; plan 3.1)', async () => {
    const p = { id: 'madeUpPatientA0000000000000000001', name: 'Sample Bea' };
    const { db, as } = await world([p]);
    await addShare(db, scope(p.id), W, 1, 'r');
    const patient = as(p.id);
    const add = async (path: string, body: unknown) => (await patient('POST', path, body)).json.id as string;
    const entries = async () => ({
      consultations: await add('/care/consultations', { seen_on: '2026-11-19', notes: 'Sample record fixture' }),
      results: await add('/care/results', { result_on: '2026-11-19', kind: 'smear', text: 'Sample record fixture' }),
      questions: await add('/care/questions', { text: 'Sample record fixture?' }),
    });
    const kept = await entries();
    const gone = await entries();
    for (const [table, id] of Object.entries(gone)) expect((await patient('POST', `/care/${table}/${id}/retract`)).status).toBe(200);
    const record = (await as(W)('GET', `/worker/patients/${p.id}`)).json;
    for (const table of ['consultations', 'results', 'questions'] as const) expect([table, record[table].map((row: { id: string }) => row.id)]).toEqual([table, [kept[table]]]);
  });

  it('says who added each medicine and visit: the patient or a health worker (MC37)', async () => {
    const p = { id: 'madeUpPatientA0000000000000000001', name: 'Sample Bea' };
    const { db, as } = await world([p]);
    await addShare(db, scope(p.id), W, 1, 'r');
    const patient = as(p.id);
    const P = `/worker/patients/${p.id}`;
    const theirs = (await patient('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] })).json.id;
    const ours = (await as(W)('POST', `${P}/medicines`, { name: 'Sample syrup', times: ['08:00', '20:00'] })).json.id;
    const visit = (await patient('POST', '/care/consultations', { seen_on: TODAY, notes: 'Sample record fixture' })).json.id;
    const note = (await as(W)('POST', `${P}/notes`, { notes: 'Sample record fixture note' })).json.id;
    const record = (await as(W)('GET', P)).json;
    const roles = (rows: { id: string }[], field: string) => Object.fromEntries(rows.map((row) => [row.id, (row as Record<string, unknown>)[field]]));
    expect(roles(record.medicines, 'entered_by_role')).toEqual({ [theirs]: 'patient', [ours]: 'worker' });
    expect(roles(record.consultations, 'author_role')).toEqual({ [visit]: 'patient', [note]: 'worker' });
  });

  it('writes one record_viewed row per record, with the patient, and one per list load without (3.2, DB13)', async () => {
    const p = { id: 'madeUpPatientA0000000000000000001', name: 'Sample Bea' };
    const { db, raw, as } = await world([p]);
    await addShare(db, scope(p.id), W, 1, 'r');
    await as(W)('GET', '/worker/patients');
    await as(W)('GET', `/worker/patients/${p.id}`);
    expect(raw.prepare("SELECT actor_id, actor_role, patient_id, target FROM audit_log WHERE action = 'record_viewed' ORDER BY id").all()).toEqual([
      { actor_id: W, actor_role: 'worker', patient_id: null, target: `workers:${W}` },
      { actor_id: W, actor_role: 'worker', patient_id: p.id, target: `patients:${p.id}` },
    ]);
  });
});

describe('redeeming a patient code (POST /worker/patients; 5.3, 5.4, T6)', () => {
  it('makes the share once; used, expired and wrong codes are 404; already shared is 200', async () => {
    const p = { id: 'madeUpPatientA0000000000000000001', name: 'Sample Bea' };
    const { raw, as } = await world([p]);
    const code = (await as(p.id)('POST', '/care/patient-code')).json.code as string;
    expect(await as(W)('POST', '/worker/patients', { patient_code: code })).toEqual({ status: 201, json: { patient_id: p.id } });
    expect(raw.prepare("SELECT action FROM audit_log WHERE action IN ('patient_code_redeemed', 'share_added') ORDER BY id").all()).toEqual([{ action: 'patient_code_redeemed' }, { action: 'share_added' }]);
    expect((await as(W2)('POST', '/worker/patients', { patient_code: code })).status).toBe(404);
    const again = (await as(p.id)('POST', '/care/patient-code')).json.code as string;
    expect(await as(W)('POST', '/worker/patients', { patient_code: again })).toEqual({ status: 200, json: { patient_id: p.id } });
    const late = (await as(p.id)('POST', '/care/patient-code')).json.code as string;
    vi.setSystemTime(manila(TODAY, '10:10'));
    expect((await as(W2)('POST', '/worker/patients', { patient_code: late })).status).toBe(404);
    expect((await as(W2)('POST', '/worker/patients', { patient_code: 'not a code!' })).json).toEqual({ error: { code: 'validation', fields: { patient_code: 'invalid' } } });
    expect(readCode(code)).not.toBeNull();
  });

  it('locks redeeming after 5 wrong codes in a row: even a right code is 429', async () => {
    const p = { id: 'madeUpPatientA0000000000000000001', name: 'Sample Bea' };
    const { as } = await world([p]);
    for (let i = 0; i < 5; i++) expect((await as(W)('POST', '/worker/patients', { patient_code: 'TBPH-2222-2222' })).status).toBe(404);
    const code = (await as(p.id)('POST', '/care/patient-code')).json.code as string;
    expect(await as(W)('POST', '/worker/patients', { patient_code: code })).toEqual({ status: 429, json: { error: { code: 'too_many' } } });
    expect((await as(NEW)('POST', '/worker/patients', { patient_code: code })).json).toEqual({ error: { code: 'not_verified' } });
  });
});
