// The free plan's reads (MY-CARE-PLAN 8.2, 5.6 and 2.3; phase F's G4): the rows D1 reads for one
// load of a health worker's patient list, at 50 and at 200 shared patients, from D1's own figure
// in the local trace store (traces.ts). These are local figures: 8.5 confirms them on the alpha.
//
// The seed is written into the run's D1 from outside, in one transaction (helpers.ts's seam):
// - the measured health worker, made through the API with a number of its own;
// - 500 made-up patients, each with 70 to 99 days of history up to now: a medicine taken twice a
//   day and one that ended, doses (some missed, some undone), How I feel (some saves superseded),
//   missed-dose reasons, weekly check-ins and weights, questions, consultations, a result and
//   stage changes;
// - decoys: 300 of the patients share with a second health worker, and both workers have stopped
//   shares. Then 200 more patients share with the second worker, and the figure must not move: with
//   every statement on its index, it depends on the measured worker's patients alone.
// Free text holds "Sample record fixture" and every number is a made-up +639000NNNNNN, both of which
// run.sh's T10 scan looks for. afterAll deletes the seed, and the measured worker deletes their own
// account through the API.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SENDS } from '../../worker/codes.ts';
import { addDays, manilaDate } from '../../worker/time.ts';
import { adminCookie, api, BASE, D1_FILE, PIN, rows, RUN_FOLDER, workerCookie, write } from './helpers.ts';
import { d1Calls, rowsRead } from './traces.ts';

const DAY = 86_400_000;
const WORKER = '+639000001000';
/** The measured worker's patients: 0 to 49 at first, then 0 to 199. Patients 200 to 499 share with the decoy worker. */
const SIZES = [50, 200] as const;
const PATIENTS = 500;
/** Patients 500 to 699: more decoys, added for the last load. */
const MORE = 200;
const MARK = 'g4-';
const FIXTURE = 'Sample record fixture';

/**
 * The ceiling, against 2.3's budget of 5 million rows read a day on the free plan: at most
 * PER_PATIENT rows a shared patient, plus OVERHEAD for the session and the caller (access.ts).
 * At 200 patients that is 20,500 rows, so the budget covers about 240 loads a day of a 200-patient
 * list, 12 health workers opening it 20 times a day, before anything else is counted. Measured on
 * this Mac on 24 Nov 2026, in two runs: 3,370 and 3,376 rows at 50 patients, 13,505 and 13,511 at
 * 200, about 68 a patient (nearly all in the batch's seven statements; the session, the account and
 * the caller read 6). That is about 370 loads a day at 200 patients. The few rows between runs
 * depend on what the other files left in the shared D1. A lost index is the decoy check's to
 * catch, not this ceiling's.
 */
const PER_PATIENT = 100;
const OVERHEAD = 500;

type Row = Record<string, string | number | null>;
type Put = (table: string, row: Row) => void;

/** Rows written in one transaction, statements reused: the seed is about 150,000 rows. */
function insertAll(fill: (put: Put) => void): void {
  const handle = new DatabaseSync(D1_FILE);
  const statements = new Map<string, StatementSync>();
  handle.exec('PRAGMA busy_timeout = 5000');
  handle.exec('BEGIN IMMEDIATE');
  try {
    fill((table, row) => {
      const columns = Object.keys(row);
      const sql = `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
      let statement = statements.get(sql);
      if (!statement) {
        statement = handle.prepare(sql);
        statements.set(sql, statement);
      }
      statement.run(...Object.values(row));
    });
    handle.exec('COMMIT');
  } catch (error) {
    handle.exec('ROLLBACK');
    throw error;
  } finally {
    handle.close();
  }
}

/** A Manila wall-clock time on a date, as an instant. */
const at = (date: string, time: string): number => Date.parse(`${date}T${time}:00+08:00`);
const iso = (ms: number): string => new Date(ms).toISOString();
/** Whether an instant has passed: today's history stops at now, as a real one would. */
const past = (ms: number): boolean => ms <= Date.now() - 60_000;
const patientId = (i: number): string => `${MARK}p${i}`;
const patientPhone = (i: number): string => `+6390000${10_000 + i}`;

let admin = '';
let worker = { cookie: '', id: '' };
const DECOY = `${MARK}w2`;

/** One patient's account and 70 to 99 days of history up to now, written as `by` (a health worker's user id). */
function seedPatient(put: Put, i: number, today: string, by: string): void {
  const id = patientId(i);
  const days = 70 + (i % 30);
  const start = addDays(today, -days);
  const made = at(addDays(start, -10), '09:00');
  put('user', { id, name: 'account', email: `${id}@users.invalid`, emailVerified: 0, createdAt: iso(made), updatedAt: iso(made), phoneNumber: patientPhone(i), phoneNumberVerified: 1 });
  put('account', { id: `${id}-account`, accountId: id, providerId: 'credential', userId: id, password: 'made-up-pin-hash', createdAt: iso(made), updatedAt: iso(made) });
  put('profiles', { user_id: id, role: 'patient', display_name: `Sample patient ${i}`, lang: i % 3 === 0 ? 'fil' : 'en', adult_confirmed_at: made, created_at: made, updated_at: made, last_seen_at: Date.now() - (i % 5) * DAY });
  put('consents', { id: `${id}-consent`, user_id: id, kind: 'health_records', notice_version: 'care-draft-1', lang: 'en', agreed_at: made });
  put('patients', { user_id: id, treatment_start_on: start, planned_months: 6, next_visit_on: addDays(today, 7 + (i % 14)), next_visit_place: 'Sample clinic', reminder_on: 1, reminder_time: '08:00', updated_at: made });
  put('households', { patient_id: id, total: 4, under_5: 1, checked: 'some', updated_at: made });
  put('stage_changes', { id: `${id}-stage-1`, patient_id: id, stage: 'testing', effective_on: addDays(start, -7), set_by: id, set_by_role: 'patient', created_at: at(addDays(start, -7), '10:00') });
  put('stage_changes', { id: `${id}-stage-2`, patient_id: id, stage: 'intensive', effective_on: start, set_by: by, set_by_role: 'worker', created_at: at(start, '10:00') });
  put('stage_changes', { id: `${id}-stage-3`, patient_id: id, stage: 'continuation', effective_on: addDays(start, 60), set_by: by, set_by_role: 'worker', created_at: at(addDays(start, 60), '10:00') });
  // The medicine taken twice a day, all along, and one that ended after two weeks.
  put('medicines', { id: `${id}-m1`, patient_id: id, name: 'Sample medicine HRZE', amount: '4 tablets', note: FIXTURE, starts_on: start, entered_by: by, entered_by_role: 'worker', created_at: at(start, '10:00') });
  put('medicine_times', { id: `${id}-t1`, medicine_id: `${id}-m1`, time_of_day: '08:00' });
  put('medicine_times', { id: `${id}-t2`, medicine_id: `${id}-m1`, time_of_day: '20:00' });
  put('medicines', { id: `${id}-m2`, patient_id: id, name: 'Sample medicine B6', amount: '1 tablet', starts_on: start, ends_on: addDays(start, 13), entered_by: by, entered_by_role: 'worker', created_at: at(start, '10:00'), ended_by: by, ended_at: at(addDays(start, 13), '18:00') });
  put('medicine_times', { id: `${id}-t3`, medicine_id: `${id}-m2`, time_of_day: '12:00' });
  for (let d = 0; d <= days; d++) {
    const on = addDays(start, d);
    if ((d + i) % 11 === 0) {
      // A missed day. Its reason is given the next morning, once changed (the first answer superseded); none yet for today.
      const given = at(addDays(on, 1), '09:00');
      if (d < days && past(given + 60_000)) {
        if (d % 2 === 0) put('missed_reasons', { id: `${id}-r${d}-old`, patient_id: id, missed_on: on, reason: 'other', recorded_at: given, superseded_at: given + 60_000 });
        put('missed_reasons', { id: `${id}-r${d}`, patient_id: id, missed_on: on, reason: (['forgot', 'unwell', 'ranout', 'away', 'other'] as const)[d % 5]!, recorded_at: given + 60_000 });
      }
    } else {
      // An undone dose, taken again a minute later.
      if ((d + i) % 23 === 0 && past(at(on, '08:06'))) put('doses', { id: `${id}-d${d}-t1-undone`, patient_id: id, medicine_time_id: `${id}-t1`, dose_on: on, taken_at: at(on, '08:05'), undone_at: at(on, '08:06') });
      if (past(at(on, '08:10'))) put('doses', { id: `${id}-d${d}-t1`, patient_id: id, medicine_time_id: `${id}-t1`, dose_on: on, taken_at: at(on, '08:10') });
      if ((d + i) % 17 !== 0 && past(at(on, '20:10'))) put('doses', { id: `${id}-d${d}-t2`, patient_id: id, medicine_time_id: `${id}-t2`, dose_on: on, taken_at: at(on, '20:10') });
      if (d <= 13) put('doses', { id: `${id}-d${d}-t3`, patient_id: id, medicine_time_id: `${id}-t3`, dose_on: on, taken_at: at(on, '12:10') });
    }
    const saved = at(on, '19:00');
    if (d % 2 === 0 && past(saved)) {
      if (d % 10 === 0) {
        put('feelings', { id: `${id}-f${d}-old`, patient_id: id, feel_on: on, recorded_at: saved - 3_600_000, note: null, list_version: 'sample-list', superseded_at: saved });
        put('feeling_items', { feeling_id: `${id}-f${d}-old`, item: 'fine' });
      }
      put('feelings', { id: `${id}-f${d}`, patient_id: id, feel_on: on, recorded_at: saved, note: d % 4 === 0 ? `${FIXTURE}: how I feel` : null, list_version: 'sample-list' });
      for (const item of d % 6 === 0 ? ['nausea', 'appetite'] : ['fine']) put('feeling_items', { feeling_id: `${id}-f${d}`, item });
    }
    if (d % 7 === 0 && past(at(on, '07:00'))) put('weights', { id: `${id}-w${d}`, patient_id: id, weighed_on: on, kg_tenths: 500 + (d % 20), recorded_at: at(on, '07:00'), entered_by_role: 'patient' });
    const contacted = at(on, '15:00');
    if (d % 7 === 3 && past(contacted + 600_000)) {
      put('check_ins', { id: `${id}-c${d}`, patient_id: id, worker_id: by, worker_name: 'Sample health worker', how: (['call', 'text', 'visit'] as const)[d % 3]!, agreed: `${FIXTURE}: agreed plan`, contacted_at: contacted, logged_at: contacted + 600_000 });
    }
  }
  for (let k = 0; k < 3; k++) {
    const asked = at(addDays(start, 5 + k * 20), '18:00');
    put('questions', {
      id: `${id}-q${k}`,
      patient_id: id,
      text: `${FIXTURE}: question ${k}?`,
      asked_at: asked,
      ...(k < 2 ? { answer: `${FIXTURE}: answer ${k}.`, answered_by: by, answered_by_name: 'Sample health worker', answered_at: asked + DAY } : {}),
    });
  }
  put('consultations', { id: `${id}-v1`, patient_id: id, seen_on: start, place: 'Sample clinic', notes: `${FIXTURE}: first visit`, author_id: by, author_role: 'worker', created_at: at(start, '11:00') });
  put('consultations', { id: `${id}-v2`, patient_id: id, seen_on: addDays(start, 30), notes: `${FIXTURE}: month 1`, next_visit_on: addDays(start, 60), author_id: id, author_role: 'patient', created_at: at(addDays(start, 30), '11:00') });
  put('results', { id: `${id}-x1`, patient_id: id, result_on: addDays(start, -3), kind: 'xpert', text: `${FIXTURE}: result`, author_id: id, author_role: 'patient', created_at: at(addDays(start, -3), '12:00') });
}

/** A live share, or a stopped one if `stopped`. */
function share(put: Put, id: string, patient: string, workerId: string, made: number, stopped = false): void {
  put('shares', { id, patient_id: patient, worker_id: workerId, created_via: 'worker_code', created_at: made, ...(stopped ? { revoked_at: made + DAY, revoked_by: patient } : {}) });
}

/** The rows the list can't avoid reading, whatever the plan: the batch returns or counts each of them (worker-view.ts). */
function floor(today: string): number {
  const from = addDays(today, -6);
  const live = 'SELECT patient_id FROM shares WHERE worker_id = ? AND revoked_at IS NULL';
  const n = (sql: string, ...params: string[]) => rows<{ n: number }>(sql, ...params)[0]?.n ?? 0;
  return (
    n('SELECT count(*) AS n FROM shares WHERE worker_id = ? AND revoked_at IS NULL', worker.id) +
    n(`SELECT count(*) AS n FROM stage_changes WHERE patient_id IN (${live}) AND effective_on <= ?`, worker.id, today) +
    n(`SELECT count(*) AS n FROM doses WHERE patient_id IN (${live}) AND dose_on BETWEEN ? AND ? AND undone_at IS NULL`, worker.id, from, today) +
    n(`SELECT count(*) AS n FROM feelings f JOIN feeling_items i ON i.feeling_id = f.id WHERE f.patient_id IN (${live}) AND f.feel_on BETWEEN ? AND ?`, worker.id, from, today) +
    n(`SELECT count(*) AS n FROM check_ins WHERE patient_id IN (${live})`, worker.id)
  );
}

/** One load of the list as the measured worker, with what D1 read for it. */
async function load(marker: string): Promise<{ patients: number; rows: number; calls: number; floor: number }> {
  const today = manilaDate(Date.now());
  const answer = await api('GET', `/worker/patients?g4=${marker}`, { cookie: worker.cookie });
  expect(answer.status).toBe(200);
  const read = await rowsRead(RUN_FOLDER, `${BASE}/api/v1/worker/patients?g4=${marker}`);
  return { patients: answer.json.counts.all, rows: read.total, calls: read.calls.length, floor: floor(today) };
}

beforeAll(async () => {
  admin = await adminCookie();
  worker = await workerCookie(admin, WORKER);
  const today = manilaDate(Date.now());
  const made = at(addDays(today, -110), '09:00');
  insertAll((put) => {
    put('user', { id: DECOY, name: 'account', email: `${DECOY}@users.invalid`, emailVerified: 0, createdAt: iso(made), updatedAt: iso(made), phoneNumber: '+639000001001', phoneNumberVerified: 1 });
    put('account', { id: `${DECOY}-account`, accountId: DECOY, providerId: 'credential', userId: DECOY, password: 'made-up-pin-hash', createdAt: iso(made), updatedAt: iso(made) });
    put('profiles', { user_id: DECOY, role: 'worker', display_name: 'Sample health worker two', lang: 'en', adult_confirmed_at: made, created_at: made, updated_at: made, last_seen_at: made });
    put('consents', { id: `${DECOY}-consent`, user_id: DECOY, kind: 'health_records', notice_version: 'care-draft-1', lang: 'en', agreed_at: made });
    put('workers', { user_id: DECOY, facility_id: 'sample-health-center-quezon-city', share_code: `${DECOY}-share-code`, verified_at: made, created_at: made });
    for (let i = 0; i < PATIENTS; i++) {
      const id = patientId(i);
      const mine = i < SIZES[1];
      seedPatient(put, i, today, mine ? worker.id : DECOY);
      if (i < SIZES[0]) {
        // Moved from the decoy worker to the measured one: a stopped share, then a live one.
        share(put, `${id}-s0`, id, DECOY, made, true);
        share(put, `${id}-s1`, id, worker.id, made + 2 * DAY);
      } else if (mine) {
        // Stopped for now: shared again before the second load.
        share(put, `${id}-s1`, id, worker.id, made, true);
      } else {
        share(put, `${id}-s1`, id, DECOY, made);
        if (i % 10 === 0) share(put, `${id}-s0`, id, worker.id, made - 5 * DAY, true);
      }
    }
  });
});

afterAll(async () => {
  // The seed's accounts cascade to their records, shares and sessions, and the decoy worker's row.
  write(`DELETE FROM code_sends WHERE phone_hmac LIKE '${MARK}%'`);
  write(`DELETE FROM "user" WHERE id LIKE '${MARK}%'`);
  if (worker.cookie) {
    const gone = await api('POST', '/me/delete', { body: { pin: PIN }, cookie: worker.cookie });
    if (gone.status !== 204) throw new Error(`the measured worker's deletion: ${gone.status} ${gone.text}`);
  }
});

describe("rows read for a health worker's patient list (8.2, 5.6; 2.3's 5 million a day)", () => {
  it("reads D1's figure as a known count: the daily cap's count of code sends, at four digits and at five", async () => {
    // A refused sign-up or reset send makes codes.ts count the last day's sign-up and reset sends:
    // an unsorted range on the code_sends_time index, so its rows read are the rows in that range.
    // (A sorted scan reads more: the sort's own rows count too.) The seeded sends fill the daily
    // cap, so asking for a sign-up code for the measured worker's number is refused and the count
    // runs. (A log-in code is outside that cap: review TB-R5.)
    const COUNT = "SELECT count(*) AS everyone FROM code_sends WHERE purpose <> 'login' AND sent_at > ?1";
    const now = Date.now();
    let added = 0;
    const checked: { rows: number; read: number }[] = [];
    for (const more of [1_500, 10_000]) {
      insertAll((put) => {
        for (let k = added; k < added + more; k++) put('code_sends', { phone_hmac: `${MARK}send-${k % 50}`, purpose: 'signup', sent_at: now - 60_000 - k });
      });
      added += more;
      // Every send in this run's D1 is from the last hour, far from the day's edge.
      const sends = rows<{ n: number; oldest: number }>('SELECT count(*) AS n, min(sent_at) AS oldest FROM code_sends')[0]!;
      expect(sends.oldest).toBeGreaterThan(Date.now() - DAY / 2);
      expect(sends.n).toBeGreaterThanOrEqual(SENDS.daily);
      const answer = await api('POST', `/auth/code?g4=check-${added}`, { body: { phone: WORKER, purpose: 'signup' } });
      expect(answer.status).toBe(202);
      const counts = (await d1Calls(RUN_FOLDER, `${BASE}/api/v1/auth/code?g4=check-${added}`)).filter((call) => call.query === COUNT);
      expect(counts).toHaveLength(1);
      checked.push({ rows: sends.n, read: counts[0]!.rowsRead });
    }
    write(`DELETE FROM code_sends WHERE phone_hmac LIKE '${MARK}%'`);
    expect(checked.map((check) => check.read)).toEqual(checked.map((check) => check.rows));
    expect(checked[1]!.read - checked[0]!.read).toBe(10_000);
    expect(checked.map((check) => String(check.read).length)).toEqual([4, 5]);
  });

  it(`stays under ${PER_PATIENT} rows a patient (plus ${OVERHEAD}) at ${SIZES[0]} and ${SIZES[1]} patients, and doesn't grow with patients shared elsewhere`, async () => {
    const small = await load(`list-${SIZES[0]}`);
    insertAll((put) => {
      const made = Date.now() - DAY;
      for (let i = SIZES[0]; i < SIZES[1]; i++) share(put, `${patientId(i)}-s2`, patientId(i), worker.id, made);
    });
    const large = await load(`list-${SIZES[1]}`);
    insertAll((put) => {
      const today = manilaDate(Date.now());
      for (let i = PATIENTS; i < PATIENTS + MORE; i++) {
        seedPatient(put, i, today, DECOY);
        share(put, `${patientId(i)}-s1`, patientId(i), DECOY, Date.now() - DAY);
      }
    });
    const decoys = await load(`list-${SIZES[1]}-more-decoys`);
    // The figures, labelled local (8.5 confirms them on the alpha): run.sh prints this file.
    writeFileSync(
      join(RUN_FOLDER, 'list-reads.txt'),
      `G4, rows read for one load of the patient list, on a local D1 (Wrangler 4.151.3): ${[small, large]
        .map((f) => `${f.patients} patients, ${f.rows} in ${f.calls} D1 calls (floor ${f.floor}, ceiling ${PER_PATIENT * f.patients + OVERHEAD})`)
        .join('; ')}; ${decoys.rows} at ${SIZES[1]} with ${MORE} more patients shared elsewhere.\n`,
    );
    expect([small.patients, large.patients, decoys.patients]).toEqual([SIZES[0], SIZES[1], SIZES[1]]);
    for (const figure of [small, large]) {
      expect(figure.rows, `${figure.patients} patients`).toBeGreaterThanOrEqual(figure.floor);
      expect(figure.rows, `${figure.patients} patients`).toBeLessThanOrEqual(PER_PATIENT * figure.patients + OVERHEAD);
    }
    // A statement off its index would read the new patients' rows too.
    expect(decoys.rows).toBe(large.rows);
  });
});
