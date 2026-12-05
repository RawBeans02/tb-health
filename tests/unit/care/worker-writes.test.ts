// A health worker's writes to a shared record, ending a share and replacing their code
// (MY-CARE-PLAN 5.3; 3.2; T6, T9; phase D's D6; DB11, DB12, DB14), end to end on the real schema
// with the Worker's clock set. Each write is audited once, with the patient and a table:id
// target. Made-up people only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatientScope } from '../../../worker/access.ts';
import { makeApp } from '../../../worker/app.ts';
import { RECORD_CAPS } from '../../../worker/db/care.ts';
import { exportWorker } from '../../../worker/db/export.ts';
import { addPerson } from '../../../worker/db/people.ts';
import { addShare } from '../../../worker/db/sharing.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import { fakeAccounts, fakeEnv, ORIGIN } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const A = 'madeUpPatientA0000000000000000001';
const W = 'madeUpWorkerShared00000000000002';
const ADMIN = 'madeUpAdmin000000000000000000003';
const TODAY = '2026-11-20';
const NOW = new Date(`${TODAY}T10:00:00+08:00`);
const scope = (patientId: string) => ({ patientId }) as unknown as PatientScope;
/** T9: markup is kept as typed and comes back as data, never as HTML. */
const MARKUP = '<img src=x onerror=alert(1)></script> Sample record fixture';

async function world() {
  const { db, raw } = sqlite();
  for (const [id, role] of [
    [A, 'patient'],
    [W, 'worker'],
  ] as const) {
    raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?)').run(id, 'account', `${id}@users.invalid`, 'x', 'x');
    await addPerson(db, 0, 'r', { userId: id, role, displayName: role === 'worker' ? 'Sample nurse' : 'Sample patient', lang: 'en', noticeVersion: 'care-draft-1', ...(role === 'worker' ? { facilityId: 'sample-facility' } : {}) });
  }
  raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?)').run(ADMIN, 'account', `${ADMIN}@users.invalid`, 'x', 'x');
  raw.prepare("INSERT INTO profiles (user_id, role, display_name, lang, created_at, updated_at) VALUES (?, 'admin', 'Sample admin', 'en', 0, 0)").run(ADMIN);
  raw.prepare('UPDATE workers SET verified_at = 1 WHERE user_id = ?').run(W);
  await addShare(db, scope(A), W, 1, 'r');
  const env = fakeEnv({ DB: db });
  const as = (userId: string) => async (method: string, path: string, body?: unknown) => {
    const response = await makeApp(ROUTES, () => fakeAccounts(userId)).fetch(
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
  const audit = () => raw.prepare("SELECT actor_id, actor_role, patient_id, action, target FROM audit_log WHERE actor_role = 'worker' AND action NOT IN ('record_viewed', 'signup', 'consent_agreed') ORDER BY id").all() as { action: string; target: string; patient_id: string }[];
  return { db, raw, as, patient: as(A), worker: as(W), admin: as(ADMIN), audit };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

const P = `/worker/patients/${A}`;

describe("a health worker's notes, stage and medicines (5.3; DB11, DB21)", () => {
  it("adds a note as a consultation dated today, by the worker's name; its next visit becomes the patient's", async () => {
    const { patient, worker, audit } = await world();
    expect(await worker('POST', `${P}/notes`, { notes: 'Sample record fixture', next_visit_on: '2026-11-19' })).toMatchObject({ status: 422, json: { error: { fields: { next_visit_on: 'before_today' } } } });
    const made = await worker('POST', `${P}/notes`, { notes: MARKUP, next_visit_on: '2026-12-01' });
    expect(made.status).toBe(201);
    const visits = (await patient('GET', '/care/records?kind=visits')).json.entries;
    expect(visits).toEqual([expect.objectContaining({ id: made.json.id, seen_on: TODAY, place: null, seen_by: 'Sample nurse', notes: MARKUP, next_visit_on: '2026-12-01', author_role: 'worker' })]);
    expect((await patient('GET', '/care')).json.next_visit).toEqual({ on: '2026-12-01', place: null, place_id: null });
    expect(audit()).toEqual([{ actor_id: W, actor_role: 'worker', patient_id: A, action: 'note_added', target: `consultations:${made.json.id}` }]);
  });

  it('sets the stage from today, and adds and ends medicines (any of the patient\'s); each audited once', async () => {
    const { raw, patient, worker, audit } = await world();
    expect(await worker('POST', `${P}/stage`, { stage: 'intensive' })).toEqual({ status: 201, json: { stage: 'intensive', effective_on: TODAY } });
    expect((await patient('GET', '/care')).json.stage).toBe('intensive');
    const mine = (await patient('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] })).json.id;
    const theirs = await worker('POST', `${P}/medicines`, { name: MARKUP.slice(0, 80), times: ['19:00'] });
    expect(theirs.status).toBe(201);
    expect(raw.prepare('SELECT name, entered_by_role FROM medicines WHERE id = ?').get(theirs.json.id)).toEqual({ name: MARKUP.slice(0, 80), entered_by_role: 'worker' });
    expect(await worker('POST', `${P}/medicines/${mine}/end`, { ends_on: TODAY })).toEqual({ status: 200, json: { id: mine, ends_on: TODAY } });
    expect((await worker('POST', `${P}/medicines/${mine}/end`, { ends_on: TODAY })).json).toEqual({ error: { code: 'already_ended' } });
    const stage = (raw.prepare('SELECT id FROM stage_changes').get() as { id: string }).id;
    expect(audit().map((row) => [row.action, row.target])).toEqual([
      ['stage_set', `stage_changes:${stage}`],
      ['medicine_added', `medicines:${theirs.json.id}`],
      ['medicine_ended', `medicines:${mine}`],
    ]);
  });

  it('stops a write or a read when the patient stops sharing after the router checked: 404, and nothing written (review TB-R22)', async () => {
    const { db, raw, worker } = await world();
    // The race: "Stop sharing" lands after the router's check, just before the request's own
    // batch. Only a batch that carries the share check is delayed, so this is that check working.
    const batch = db.batch.bind(db);
    db.batch = async (statements) => {
      if ((statements as unknown as { sql: string }[]).some((s) => s.sql.includes("json('share ended')"))) raw.prepare('UPDATE shares SET revoked_at = 1 WHERE patient_id = ?').run(A);
      return batch(statements);
    };
    const tries: [string, string, unknown][] = [
      ['POST', `${P}/notes`, { notes: 'Sample record fixture' }],
      ['POST', `${P}/check-ins`, { how: 'call', agreed: 'Sample record fixture' }],
      ['POST', `${P}/stage`, { stage: 'intensive' }],
      ['POST', `${P}/medicines`, { name: 'Sample tablet', times: ['07:00'] }],
      ['GET', P, undefined],
    ];
    for (const [method, path, body] of tries) {
      raw.prepare('UPDATE shares SET revoked_at = NULL WHERE patient_id = ?').run(A);
      expect([method, path, (await worker(method, path, body)).status]).toEqual([method, path, 404]);
    }
    const written = raw.prepare('SELECT (SELECT count(*) FROM consultations) + (SELECT count(*) FROM check_ins) + (SELECT count(*) FROM stage_changes) + (SELECT count(*) FROM medicines) AS n').get();
    expect(written).toEqual({ n: 0 });
    expect(raw.prepare("SELECT count(*) AS n FROM audit_log WHERE actor_id = ? AND action NOT IN ('signup', 'consent_agreed')").get(W)).toEqual({ n: 0 });
  });

  it("refuses a health worker's medicine past the patient's cap, with no audit row (review TB-R6)", async () => {
    const { raw, worker, audit } = await world();
    for (let n = 0; n < RECORD_CAPS.medicinesPerDay; n++) expect((await worker('POST', `${P}/medicines`, { name: `Sample medicine ${n}`, times: ['07:00'] })).status).toBe(201);
    const refused = await worker('POST', `${P}/medicines`, { name: 'Sample medicine past the cap', times: ['07:00'] });
    expect([refused.status, refused.json.error.fields]).toEqual([422, { medicines: 'too_many' }]);
    expect((raw.prepare('SELECT count(*) AS n FROM medicines').get() as { n: number }).n).toBe(RECORD_CAPS.medicinesPerDay);
    expect(audit().filter((row) => row.action === 'medicine_added')).toHaveLength(RECORD_CAPS.medicinesPerDay);
  });
});

describe("a health worker takes back their own note (T15; MC20)", () => {
  const consultation = (raw: ReturnType<typeof sqlite>['raw'], id: string) =>
    raw.prepare('SELECT retracted_at, retracted_by FROM consultations WHERE id = ?').get(id) as { retracted_at: number | null; retracted_by: string | null };

  it("takes back their own note once, audited once: it leaves the record and the patient's Visits, and stays, marked; the record flags only their own as mine", async () => {
    const { raw, patient, worker, audit } = await world();
    const note = (await worker('POST', `${P}/notes`, { notes: 'Sample record fixture note' })).json.id;
    const own = (await patient('POST', '/care/consultations', { seen_on: '2026-11-19', notes: 'Sample record fixture' })).json.id;
    const before = (await worker('GET', P)).json.consultations;
    expect(before.map((c: { id: string; mine: boolean }) => [c.id, c.mine])).toEqual([
      [note, true],
      [own, false],
    ]);
    // Who wrote it stays out of the answer: `mine` is all the page needs.
    expect(JSON.stringify(before)).not.toContain(A);
    expect(JSON.stringify(before)).not.toContain(W);
    expect(await worker('POST', `${P}/notes/${note}/retract`)).toEqual({ status: 200, json: { id: note, retracted: true } });
    expect(await worker('POST', `${P}/notes/${note}/retract`)).toEqual({ status: 409, json: { error: { code: 'already_retracted' } } });
    expect((await worker('GET', P)).json.consultations.map((c: { id: string }) => c.id)).toEqual([own]);
    expect((await patient('GET', '/care/records?kind=visits')).json.entries.map((c: { id: string }) => c.id)).toEqual([own]);
    expect(consultation(raw, note)).toEqual({ retracted_at: NOW.getTime(), retracted_by: W });
    expect(audit().map((row) => [row.action, row.target, row.patient_id])).toEqual([
      ['note_added', `consultations:${note}`, A],
      ['entry_retracted', `consultations:${note}`, A],
    ]);
  });

  it("refuses another health worker's note, the patient's own visit and an unknown id as not theirs (404), with no audit row; each stays", async () => {
    const { db, raw, as, patient, worker, audit } = await world();
    const other = 'madeUpWorkerOther000000000000004';
    raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?)').run(other, 'account', `${other}@users.invalid`, 'x', 'x');
    await addPerson(db, 0, 'r', { userId: other, role: 'worker', displayName: 'Sample midwife', lang: 'en', noticeVersion: 'care-draft-1', facilityId: 'sample-facility' });
    raw.prepare('UPDATE workers SET verified_at = 1 WHERE user_id = ?').run(other);
    await addShare(db, scope(A), other, 1, 'r');
    const theirs = (await worker('POST', `${P}/notes`, { notes: 'Sample record fixture note' })).json.id;
    const otherNote = (await as(other)('POST', `${P}/notes`, { notes: 'Sample record fixture other note' })).json.id;
    const own = (await patient('POST', '/care/consultations', { seen_on: '2026-11-19', notes: 'Sample record fixture' })).json.id;
    for (const id of [otherNote, own, 'madeUpConsultationUnknown0000001']) {
      expect([id, await worker('POST', `${P}/notes/${id}/retract`)]).toEqual([id, { status: 404, json: { error: { code: 'not_found' } } }]);
    }
    expect((await worker('GET', P)).json.consultations.map((c: { id: string; mine: boolean }) => [c.id, c.mine]).sort()).toEqual(
      [
        [theirs, true],
        [otherNote, false],
        [own, false],
      ].sort(),
    );
    expect(raw.prepare('SELECT count(*) AS n FROM consultations WHERE retracted_at IS NOT NULL').get()).toEqual({ n: 0 });
    expect(audit().filter((row) => row.action === 'entry_retracted')).toEqual([]);
  });

  it("moves the next visit the note set, as the patient's own retract does (B7)", async () => {
    const { patient, worker } = await world();
    const note = (await worker('POST', `${P}/notes`, { notes: 'Sample record fixture note', next_visit_on: '2026-12-01' })).json.id;
    expect((await patient('GET', '/care')).json.next_visit).toEqual({ on: '2026-12-01', place: null, place_id: null });
    expect((await worker('POST', `${P}/notes/${note}/retract`)).status).toBe(200);
    expect((await patient('GET', '/care')).json.next_visit).toBeNull();
  });

  it('is 404 once the patient has stopped sharing, before the router or inside the batch, and takes nothing back (review TB-R22)', async () => {
    const { db, raw, patient, worker, audit } = await world();
    const note = (await worker('POST', `${P}/notes`, { notes: 'Sample record fixture note' })).json.id;
    // The race: "Stop sharing" lands after the router's check, just before the retract's batch.
    const batch = db.batch.bind(db);
    db.batch = async (statements) => {
      if ((statements as unknown as { sql: string }[]).some((s) => s.sql.includes("json('share ended')"))) raw.prepare('UPDATE shares SET revoked_at = 1 WHERE patient_id = ?').run(A);
      return batch(statements);
    };
    expect(await worker('POST', `${P}/notes/${note}/retract`)).toEqual({ status: 404, json: { error: { code: 'not_found' } } });
    db.batch = batch;
    // Stopped before the request: the router's own 404.
    expect(await worker('POST', `${P}/notes/${note}/retract`)).toEqual({ status: 404, json: { error: { code: 'not_found' } } });
    expect(consultation(raw, note)).toEqual({ retracted_at: null, retracted_by: null });
    expect(audit().filter((row) => row.action === 'entry_retracted')).toEqual([]);
    expect((await patient('GET', '/care/records?kind=visits')).json.entries.map((c: { id: string }) => c.id)).toEqual([note]);
  });

  it("lists the note they took back in the health worker's own export, as consultation_retracted", async () => {
    const { db, worker } = await world();
    const note = (await worker('POST', `${P}/notes`, { notes: 'Sample record fixture note' })).json.id;
    expect((await worker('POST', `${P}/notes/${note}/retract`)).status).toBe(200);
    const file = await exportWorker(db, W, NOW.getTime());
    expect((file.worker?.entries ?? []).filter((row) => row['id'] === note).map((row) => [row['kind'], row['patient_id']])).toEqual([
      ['consultation', A],
      ['consultation_retracted', A],
    ]);
    expect(JSON.stringify(file)).not.toContain('Sample record fixture note');
  });
});

describe('check-ins and answers (5.3; DB14)', () => {
  it('logs a check-in now, by the worker, and answers with the status it leaves', async () => {
    const { raw, patient, worker, audit } = await world();
    await patient('POST', '/care/stage', { stage: 'continuation' });
    vi.setSystemTime(new Date(NOW.getTime() - 3_600_000));
    await patient('POST', '/care/feelings', { items: ['vision'] });
    vi.setSystemTime(NOW);
    expect((await worker('GET', '/worker/patients')).json.patients[0].status).toBe('check');
    expect(await worker('POST', `${P}/check-ins`, { how: 'phone', agreed: 'x' })).toMatchObject({ status: 422, json: { error: { fields: { how: 'invalid' } } } });
    const made = await worker('POST', `${P}/check-ins`, { how: 'call', agreed: MARKUP });
    expect(made).toMatchObject({ status: 201, json: { status: 'ok', open: false, reasons: { last_check_in: NOW.toISOString() } } });
    expect(raw.prepare('SELECT worker_id, worker_name, how, agreed, contacted_at, logged_at FROM check_ins').get()).toEqual({ worker_id: W, worker_name: 'Sample nurse', how: 'call', agreed: MARKUP, contacted_at: NOW.getTime(), logged_at: NOW.getTime() });
    expect((await worker('GET', P)).json.check_ins).toEqual([{ id: made.json.id, how: 'call', agreed: MARKUP, contacted_at: NOW.toISOString(), worker_name: 'Sample nurse' }]);
    // The check-in's own read of the record writes no record_viewed row.
    expect(audit()).toEqual([{ actor_id: W, actor_role: 'worker', patient_id: A, action: 'checkin_added', target: `check_ins:${made.json.id}` }]);
  });

  it("answers a question once; the patient sees who answered; a taken-back question is 404", async () => {
    const { patient, worker, audit } = await world();
    const asked = (await patient('POST', '/care/questions', { text: 'Sample record fixture' })).json.id;
    const gone = (await patient('POST', '/care/questions', { text: 'Sample record fixture' })).json.id;
    await patient('POST', `/care/questions/${gone}/retract`);
    expect(await worker('POST', `${P}/questions/${asked}/answer`, { answer: MARKUP })).toEqual({ status: 200, json: { id: asked, answer: MARKUP, answered_by_name: 'Sample nurse', answered_at: NOW.toISOString() } });
    expect((await worker('POST', `${P}/questions/${asked}/answer`, { answer: 'again' })).json).toEqual({ error: { code: 'already_answered' } });
    expect((await worker('POST', `${P}/questions/${gone}/answer`, { answer: 'x' })).status).toBe(404);
    expect((await patient('GET', '/care')).json.questions.find((q: { id: string }) => q.id === asked)).toMatchObject({ answer: MARKUP, answered_by_name: 'Sample nurse' });
    expect(audit()).toEqual([{ actor_id: W, actor_role: 'worker', patient_id: A, action: 'answer_added', target: `questions:${asked}` }]);
  });
});

describe('ending a share, a new code, and the admin count (5.3; T6; DB12)', () => {
  it('ends the share at once: the record is 404 after, and the patient no longer lists it', async () => {
    const { patient, worker, admin, audit } = await world();
    expect((await admin('GET', '/admin/workers')).json.workers[0]).toMatchObject({ id: W, live_shares: 1 });
    expect((await worker('DELETE', P)).status).toBe(204);
    expect((await worker('GET', P)).status).toBe(404);
    expect((await patient('GET', '/care')).json.shares).toEqual([]);
    expect((await admin('GET', '/admin/workers')).json.workers[0]).toMatchObject({ live_shares: 0 });
    expect(audit().map((row) => row.action)).toEqual(['share_revoked']);
  });

  it('replaces the code: the old one names no one, the new one does; the audit row holds no code', async () => {
    const { raw, patient, worker } = await world();
    const old = (await worker('GET', '/worker')).json.share_code as string;
    const made = await worker('POST', '/worker/share-code');
    expect(made.status).toBe(200);
    expect(made.json.share_code).toMatch(/^TBPH-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    expect(made.json.share_code).not.toBe(old);
    expect((await patient('POST', '/care/shares/preview', { worker_code: old })).status).toBe(404);
    expect((await patient('POST', '/care/shares/preview', { worker_code: made.json.share_code })).json).toEqual({ display_name: 'Sample nurse', facility_id: 'sample-facility' });
    const rows = raw.prepare("SELECT target FROM audit_log WHERE action = 'share_code_replaced'").all();
    expect(rows).toEqual([{ target: `workers:${W}` }]);
    expect(JSON.stringify(raw.prepare('SELECT * FROM audit_log').all())).not.toContain(made.json.share_code.replace(/-/g, '').slice(4));
  });
});

describe('"Last updated" on the record: the patient\'s own writes only (G2-13)', () => {
  it("stays through a health worker's note, stage, medicine, check-in, answer and note taken back; the patient's own writes move it", async () => {
    const { raw, patient, worker } = await world();
    const updated = () => (raw.prepare('SELECT updated_at FROM patients WHERE user_id = ?').get(A) as { updated_at: number }).updated_at;
    const at = (minutes: number) => vi.setSystemTime(new Date(NOW.getTime() + minutes * 60_000));
    const asked = (await patient('POST', '/care/questions', { text: 'Sample record fixture' })).json.id;
    const mine = (await patient('POST', '/care/medicines', { name: 'Sample tablet', times: ['07:00'] })).json.id;
    const visit = (await patient('POST', '/care/consultations', { seen_on: TODAY, notes: 'Sample record fixture' })).json.id;
    expect(updated()).toBe(NOW.getTime());
    at(1);
    const note = (await worker('POST', `${P}/notes`, { notes: 'Sample record fixture' })).json.id;
    expect((await worker('POST', `${P}/stage`, { stage: 'intensive' })).status).toBe(201);
    expect((await worker('POST', `${P}/medicines`, { name: 'Sample capsule', times: ['19:00'] })).status).toBe(201);
    expect((await worker('POST', `${P}/medicines/${mine}/end`, { ends_on: TODAY })).status).toBe(200);
    expect((await worker('POST', `${P}/check-ins`, { how: 'call', agreed: 'Sample record fixture' })).status).toBe(201);
    expect((await worker('POST', `${P}/questions/${asked}/answer`, { answer: 'Sample record fixture' })).status).toBe(200);
    expect((await worker('POST', `${P}/notes/${note}/retract`)).status).toBe(200);
    expect(updated()).toBe(NOW.getTime());
    at(2);
    expect((await patient('POST', '/care/feelings', { items: ['fine'] })).status).toBe(201);
    expect(updated()).toBe(NOW.getTime() + 2 * 60_000);
    at(3);
    expect((await patient('POST', '/care/stage', { stage: 'continuation' })).status).toBe(201);
    expect(updated()).toBe(NOW.getTime() + 3 * 60_000);
    at(4);
    expect((await patient('POST', `/care/consultations/${visit}/retract`)).status).toBe(200);
    expect(updated()).toBe(NOW.getTime() + 4 * 60_000);
  });

  it("stays when the patient's own retract is refused: an entry taken back already, an answered question, a health worker's note", async () => {
    const { raw, patient, worker } = await world();
    const updated = () => (raw.prepare('SELECT updated_at FROM patients WHERE user_id = ?').get(A) as { updated_at: number }).updated_at;
    const at = (minutes: number) => vi.setSystemTime(new Date(NOW.getTime() + minutes * 60_000));
    const ask = async () => (await patient('POST', '/care/questions', { text: 'Sample record fixture' })).json.id as string;
    const gone = await ask();
    const answered = await ask();
    const kept = await ask();
    const visit = (await patient('POST', '/care/consultations', { seen_on: TODAY, notes: 'Sample record fixture' })).json.id;
    expect((await patient('POST', `/care/questions/${gone}/retract`)).status).toBe(200);
    expect((await patient('POST', `/care/consultations/${visit}/retract`)).status).toBe(200);
    expect((await worker('POST', `${P}/questions/${answered}/answer`, { answer: 'Sample record fixture' })).status).toBe(200);
    const note = (await worker('POST', `${P}/notes`, { notes: 'Sample record fixture' })).json.id;
    expect(updated()).toBe(NOW.getTime());
    // Each refusal at a later minute, so a touch would show.
    at(1);
    expect(await patient('POST', `/care/questions/${gone}/retract`)).toEqual({ status: 409, json: { error: { code: 'already_retracted' } } });
    expect.soft(updated(), 'a question taken back already').toBe(NOW.getTime());
    at(2);
    expect(await patient('POST', `/care/consultations/${visit}/retract`)).toEqual({ status: 409, json: { error: { code: 'already_retracted' } } });
    expect.soft(updated(), 'a visit taken back already').toBe(NOW.getTime());
    at(3);
    expect(await patient('POST', `/care/questions/${answered}/retract`)).toEqual({ status: 409, json: { error: { code: 'already_answered' } } });
    expect.soft(updated(), 'an answered question').toBe(NOW.getTime());
    at(4);
    expect(await patient('POST', `/care/consultations/${note}/retract`)).toEqual({ status: 404, json: { error: { code: 'not_found' } } });
    expect.soft(updated(), "a health worker's note").toBe(NOW.getTime());
    at(5);
    expect(await patient('POST', `/care/questions/${kept}/retract`)).toEqual({ status: 200, json: { id: kept, retracted: true } });
    expect(updated()).toBe(NOW.getTime() + 5 * 60_000);
  });
});
