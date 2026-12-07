// The patient's record (MY-CARE-PLAN 3.2: 0004 and 0005; 5.3; 5.5). Every function takes a
// PatientScope, which only access.ts makes, so no handler reaches a record without the check;
// every query by a child id is also matched with the patient's own id, so another patient's
// id finds nothing (5.5, T4). Entries are never edited in place: a change adds a row and marks
// the old one superseded, ended, undone or retracted (3.1). A patient's own writes aren't
// audited (3.2). Each write also makes sure the patient's row exists. Each of the patient's own
// writes bumps its updated_at, which a health worker's record shows as "Last updated" (B1, B10); a
// health worker's writes leave it, so it says when the patient last wrote (G2-13).
import type { PatientScope } from '../access.ts';
import { randomId } from '../crypto.ts';
import { HttpError } from '../http.ts';
import type { CheckInHow, Feeling, HouseholdChecked, MissedReason, ResultKind, Stage } from '../labels.ts';
import type { DoseTime, Mark, StageRow } from '../record.ts';
import { manilaDate } from '../time.ts';
import type { Db, Stmt } from './d1.ts';
import { liveSharesStatement, shareOf, type LiveShare } from './sharing.ts';

type Role = 'patient' | 'worker';

/**
 * More statements for a write's batch, given the new or changed row's id: a health worker's audit
 * row (3.2; DB13). Where the change may not happen, they go just before it, conditional on the
 * change's own condition (db/audit.ts auditWhen). A patient's own writes pass none (B9).
 */
export type Also = (id: string) => Stmt[];
const none: Also = () => [];

/** The patient's row, made if it's missing: every record table points at it (0004, 0005). */
const ensure = (db: Db, scope: PatientScope, now: number): Stmt =>
  db.prepare('INSERT INTO patients (user_id, updated_at) VALUES (?1, ?2) ON CONFLICT (user_id) DO NOTHING').bind(scope.patientId, now);
const touch = (db: Db, scope: PatientScope, now: number): Stmt => db.prepare('UPDATE patients SET updated_at = ?2 WHERE user_id = ?1').bind(scope.patientId, now);
/** In a writer both the patient and a health worker call: the touch, for the patient's own write only (G2-13). */
const touchBy = (db: Db, scope: PatientScope, by: { role: Role }, now: number): Stmt[] => (by.role === 'patient' ? [touch(db, scope, now)] : []);
/** A batch's RETURNING rows for one statement. */
const returned = (results: { results: unknown[] }[], i: number): unknown[] => results[i]?.results ?? [];

// --- Reads ----------------------------------------------------------------------------------

export interface PatientRow {
  treatment_start_on: string | null;
  planned_months: number;
  next_visit_on: string | null;
  next_visit_place: string | null;
  next_visit_place_id: string | null;
}

export interface MedicineRow {
  id: string;
  name: string;
  amount: string | null;
  note: string | null;
  starts_on: string;
  ends_on: string | null;
}

export interface FeelingRow {
  id: string;
  feel_on: string;
  recorded_at: number;
  note: string | null;
  items: Feeling[];
}

export interface QuestionRow {
  id: string;
  text: string;
  asked_at: number;
  answer: string | null;
  answered_by_name: string | null;
  answered_at: number | null;
}

/** The history the derived values need from one date to another: stages, medicine times, live marks. */
export interface History {
  stages: StageRow[];
  times: (DoseTime & Pick<MedicineRow, 'name' | 'amount' | 'note'>)[];
  marks: Mark[];
}

const historyStatements = (db: Db, scope: PatientScope, from: string, to: string): Stmt[] => [
  db.prepare('SELECT stage, effective_on, created_at FROM stage_changes WHERE patient_id = ?1 AND effective_on <= ?2 ORDER BY effective_on, created_at').bind(scope.patientId, to),
  db
    .prepare(
      `SELECT t.id AS time_id, m.id AS medicine_id, t.time_of_day, m.starts_on, m.ends_on, m.name, m.amount, m.note
       FROM medicines m JOIN medicine_times t ON t.medicine_id = m.id
       WHERE m.patient_id = ?1 AND m.starts_on <= ?2 AND (m.ends_on IS NULL OR m.ends_on >= ?3)`,
    )
    .bind(scope.patientId, to, from),
  db.prepare('SELECT medicine_time_id, dose_on, taken_at FROM doses WHERE patient_id = ?1 AND dose_on BETWEEN ?2 AND ?3 AND undone_at IS NULL').bind(scope.patientId, from, to),
];

const historyOf = (results: { results: unknown[] }[], at: number): History => ({
  stages: returned(results, at) as StageRow[],
  times: returned(results, at + 1) as History['times'],
  marks: returned(results, at + 2) as Mark[],
});

/** Groups feeling rows (one per item) into feelings, items in the labels list's order. */
function feelingsOf(rows: { id: string; feel_on: string; recorded_at: number; note: string | null; item: Feeling }[], order: readonly Feeling[]): FeelingRow[] {
  const byId = new Map<string, FeelingRow>();
  for (const row of rows) {
    const feeling = byId.get(row.id) ?? { id: row.id, feel_on: row.feel_on, recorded_at: row.recorded_at, note: row.note, items: [] };
    feeling.items.push(row.item);
    byId.set(row.id, feeling);
  }
  for (const feeling of byId.values()) feeling.items.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return [...byId.values()];
}

export interface CareRows {
  patient: PatientRow | null;
  history: History;
  explained: string[];
  feelingToday: FeelingRow | null;
  feelingLast: FeelingRow | null;
  weights: { weighed_on: string; kg_tenths: number }[];
  weightFirst: { weighed_on: string; kg_tenths: number } | null;
  questions: QuestionRow[];
  household: { total: number; under_5: number; checked: HouseholdChecked } | null;
  /** Live shares, newest first (phase D). */
  shares: LiveShare[];
}

const FEELING_SELECT = 'SELECT f.id, f.feel_on, f.recorded_at, f.note, i.item FROM feelings f JOIN feeling_items i ON i.feeling_id = f.id';

/** Everything GET /care shows first, in one batch: one query against the 50 a request (plan 5.6). */
export async function careRows(db: Db, scope: PatientScope, today: string, windowFrom: string, order: readonly Feeling[]): Promise<CareRows> {
  const id = scope.patientId;
  const results = await db.batch([
    db.prepare('SELECT treatment_start_on, planned_months, next_visit_on, next_visit_place, next_visit_place_id FROM patients WHERE user_id = ?1').bind(id),
    ...historyStatements(db, scope, windowFrom, today),
    db.prepare('SELECT missed_on FROM missed_reasons WHERE patient_id = ?1 AND missed_on BETWEEN ?2 AND ?3 AND superseded_at IS NULL').bind(id, windowFrom, today),
    db.prepare(`${FEELING_SELECT} WHERE f.patient_id = ?1 AND f.feel_on = ?2 AND f.superseded_at IS NULL`).bind(id, today),
    db
      .prepare(`${FEELING_SELECT} WHERE f.patient_id = ?1 AND f.superseded_at IS NULL AND f.feel_on = (SELECT max(feel_on) FROM feelings WHERE patient_id = ?1 AND feel_on < ?2 AND superseded_at IS NULL)`)
      .bind(id, today),
    db.prepare('SELECT weighed_on, kg_tenths FROM weights WHERE patient_id = ?1 AND superseded_at IS NULL ORDER BY weighed_on DESC LIMIT 6').bind(id),
    db.prepare('SELECT weighed_on, kg_tenths FROM weights WHERE patient_id = ?1 AND superseded_at IS NULL ORDER BY weighed_on ASC LIMIT 1').bind(id),
    db.prepare('SELECT id, text, asked_at, answer, answered_by_name, answered_at FROM questions WHERE patient_id = ?1 AND retracted_at IS NULL ORDER BY asked_at DESC LIMIT 50').bind(id),
    db.prepare('SELECT total, under_5, checked FROM households WHERE patient_id = ?1').bind(id),
    liveSharesStatement(db, scope),
  ]);
  const today_ = feelingsOf(returned(results, 5) as never, order);
  const last = feelingsOf(returned(results, 6) as never, order);
  return {
    patient: (returned(results, 0)[0] as PatientRow | undefined) ?? null,
    history: historyOf(results, 1),
    explained: (returned(results, 4) as { missed_on: string }[]).map((row) => row.missed_on),
    feelingToday: today_[0] ?? null,
    feelingLast: last[0] ?? null,
    weights: returned(results, 7) as CareRows['weights'],
    weightFirst: (returned(results, 8)[0] as CareRows['weightFirst'] | undefined) ?? null,
    questions: returned(results, 9) as QuestionRow[],
    household: (returned(results, 10)[0] as CareRows['household'] | undefined) ?? null,
    shares: (returned(results, 11) as Parameters<typeof shareOf>[0][]).map(shareOf),
  };
}

/** The history of one stretch of days (GET /care/month, and a missed-dose reason's check), with the treatment start. */
export async function historyRows(db: Db, scope: PatientScope, from: string, to: string): Promise<{ history: History; startOn: string | null }> {
  const results = await db.batch([...historyStatements(db, scope, from, to), db.prepare('SELECT treatment_start_on FROM patients WHERE user_id = ?1').bind(scope.patientId)]);
  return { history: historyOf(results, 0), startOn: (returned(results, 3)[0] as { treatment_start_on: string | null } | undefined)?.treatment_start_on ?? null };
}

export type RecordKind = 'visits' | 'results' | 'medicines';
export const PAGE = 50;

/**
 * A page of entries, newest first (GET /care/records): consultations, results, or medicines with
 * their times. `before` is the id of the last entry of the page before, from the same list.
 */
export async function recordsPage(db: Db, scope: PatientScope, kind: RecordKind, before: string | null): Promise<Record<string, unknown>[]> {
  const id = scope.patientId;
  if (kind === 'visits') {
    const cursor = before ? 'AND (seen_on, created_at, id) < (SELECT seen_on, created_at, id FROM consultations WHERE id = ?2 AND patient_id = ?1)' : '';
    const { results } = await db
      .prepare(
        `SELECT id, seen_on, place, seen_by, notes, next_visit_on, author_role, created_at FROM consultations
         WHERE patient_id = ?1 AND retracted_at IS NULL ${cursor} ORDER BY seen_on DESC, created_at DESC, id DESC LIMIT ${PAGE}`,
      )
      .bind(...(before ? [id, before] : [id]))
      .all();
    return results;
  }
  if (kind === 'results') {
    const cursor = before ? 'AND (result_on, created_at, id) < (SELECT result_on, created_at, id FROM results WHERE id = ?2 AND patient_id = ?1)' : '';
    const { results } = await db
      .prepare(
        `SELECT id, result_on, kind, text, author_role, created_at FROM results
         WHERE patient_id = ?1 AND retracted_at IS NULL ${cursor} ORDER BY result_on DESC, created_at DESC, id DESC LIMIT ${PAGE}`,
      )
      .bind(...(before ? [id, before] : [id]))
      .all();
    return results;
  }
  const cursor = before ? 'AND (m.created_at, m.id) < (SELECT created_at, id FROM medicines WHERE id = ?2 AND patient_id = ?1)' : '';
  const { results } = await db
    .prepare(
      `SELECT m.id, m.name, m.amount, m.note, m.starts_on, m.ends_on, m.entered_by_role, m.created_at,
              (SELECT group_concat(time_of_day, ',') FROM (SELECT time_of_day FROM medicine_times WHERE medicine_id = m.id ORDER BY time_of_day)) AS times
       FROM medicines m WHERE m.patient_id = ?1 ${cursor} ORDER BY m.created_at DESC, m.id DESC LIMIT ${PAGE}`,
    )
    .bind(...(before ? [id, before] : [id]))
    .all<Record<string, unknown> & { times: string | null }>();
  return results.map((row) => ({ ...row, times: row.times ? row.times.split(',') : [] }));
}

// --- Doses (plan 5.3: today's only) ---------------------------------------------------------

/**
 * Marks today's dose of one medicine time taken: one statement, which adds the mark only if
 * the time is the patient's, due today (started, not ended, treatment not completed) and not
 * marked already. 409 if it is; 404 otherwise, the same as a time that isn't the patient's (5.5).
 */
export async function takeDose(db: Db, scope: PatientScope, timeId: string, today: string, now: number): Promise<number> {
  let rows: unknown[];
  try {
    const results = await db.batch([
      db
        .prepare(
          `INSERT INTO doses (id, patient_id, medicine_time_id, dose_on, taken_at)
           SELECT ?1, ?2, t.id, ?4, ?5 FROM medicine_times t JOIN medicines m ON m.id = t.medicine_id
           WHERE t.id = ?3 AND m.patient_id = ?2 AND m.starts_on <= ?4 AND (m.ends_on IS NULL OR m.ends_on >= ?4)
             AND coalesce((SELECT stage FROM stage_changes WHERE patient_id = ?2 AND effective_on <= ?4 ORDER BY effective_on DESC, created_at DESC LIMIT 1), '') <> 'done'
             AND NOT EXISTS (SELECT 1 FROM doses d WHERE d.medicine_time_id = ?3 AND d.dose_on = ?4 AND d.undone_at IS NULL)
           RETURNING taken_at`,
        )
        .bind(randomId(), scope.patientId, timeId, today, now),
      touch(db, scope, now),
    ]);
    rows = returned(results, 0);
  } catch (error) {
    // Two marks at the same moment: the second trips doses_live. A 409, not a 500.
    if (/UNIQUE/i.test(String(error))) throw new HttpError(409, 'already_taken');
    throw error;
  }
  if (rows.length > 0) return (rows[0] as { taken_at: number }).taken_at;
  const live = await db
    .prepare('SELECT 1 AS live FROM doses d JOIN medicine_times t ON t.id = d.medicine_time_id JOIN medicines m ON m.id = t.medicine_id WHERE d.medicine_time_id = ?1 AND d.dose_on = ?2 AND d.undone_at IS NULL AND m.patient_id = ?3')
    .bind(timeId, today, scope.patientId)
    .first();
  throw live ? new HttpError(409, 'already_taken') : new HttpError(404, 'not_found');
}

/** Undoes today's mark (plan 5.3): the row stays, with undone_at (0004). 404 if there's none. */
export async function undoDose(db: Db, scope: PatientScope, timeId: string, today: string, now: number): Promise<void> {
  const results = await db.batch([
    db.prepare('UPDATE doses SET undone_at = ?4 WHERE patient_id = ?1 AND medicine_time_id = ?2 AND dose_on = ?3 AND undone_at IS NULL RETURNING id').bind(scope.patientId, timeId, today, now),
    touch(db, scope, now),
  ]);
  if (returned(results, 0).length === 0) throw new HttpError(404, 'not_found');
}

// --- Medicines and the stage (decision 4: patients may add both) -----------------------------

export interface NewMedicine {
  name: string;
  amount: string | null;
  note: string | null;
  times: string[];
  startsOn: string;
}

/**
 * What one patient can write, at most (review TB-R6):
 * - medicines not yet ended, and medicines added in the last 24 hours;
 * - How I feel saves in a day.
 * A health worker's list reads every live medicine time and every save in its window, for every
 * patient who shares, so one patient's writes must stay small. That's far above any real
 * treatment: about 4 to 6 TB medicines, with a few others.
 */
export const RECORD_CAPS = { liveMedicines: 20, medicinesPerDay: 20, feelingsPerDay: 20 } as const;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Adds a medicine with its times of day: a new time is a new medicine (0004). Past a cap (review
 * TB-R6) nothing is written: the count is in the INSERT itself, so requests at the same time can't
 * all pass it. Everything after it runs only if it did, `also`'s statements included (`added`).
 */
export async function addMedicine(db: Db, scope: PatientScope, by: { userId: string; role: Role }, medicine: NewMedicine, today: string, now: number, also: Also = none): Promise<string> {
  const id = randomId();
  const added = 'EXISTS (SELECT 1 FROM medicines WHERE id = ?1)';
  const results = await db.batch([
    ensure(db, scope, now),
    db
      .prepare(
        `INSERT INTO medicines (id, patient_id, name, amount, note, starts_on, entered_by, entered_by_role, created_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
         WHERE (SELECT count(*) FROM medicines WHERE patient_id = ?2 AND ended_at IS NULL) < ?10
           AND (SELECT count(*) FROM medicines WHERE patient_id = ?2 AND created_at > ?9 - ?11) < ?12
         RETURNING id`,
      )
      .bind(id, scope.patientId, medicine.name, medicine.amount, medicine.note, medicine.startsOn, by.userId, by.role, now, RECORD_CAPS.liveMedicines, DAY_MS, RECORD_CAPS.medicinesPerDay),
    ...medicine.times.map((time) => db.prepare(`INSERT INTO medicine_times (id, medicine_id, time_of_day) SELECT ?2, ?1, ?3 WHERE ${added}`).bind(id, randomId(), time)),
    ...also(id),
    db.prepare(`UPDATE patients SET treatment_start_on = coalesce(treatment_start_on, ?2) WHERE user_id = ?3 AND ${added}`).bind(id, today, scope.patientId),
    ...(by.role === 'patient' ? [db.prepare(`UPDATE patients SET updated_at = ?2 WHERE user_id = ?3 AND ${added}`).bind(id, now, scope.patientId)] : []),
  ]);
  if (returned(results, 1).length === 0) throw new HttpError(422, 'validation', { medicines: 'too_many' });
  return id;
}

/**
 * Ends a medicine on a date, today or later (never back-dated: 3.2). A patient ends only a
 * medicine they entered (decision 4). 404 if it isn't theirs; 409 if it has ended already; 422
 * if the end is before it starts.
 */
export async function endMedicine(db: Db, scope: PatientScope, by: { userId: string; role: Role }, id: string, endsOn: string, now: number, also: Also = none): Promise<void> {
  const before = also(id);
  const results = await db.batch([
    ...before,
    db
      .prepare(
        `UPDATE medicines SET ends_on = ?3, ended_by = ?4, ended_at = ?5
         WHERE id = ?2 AND patient_id = ?1 AND ended_at IS NULL AND starts_on <= ?3 AND (?6 = 'worker' OR entered_by_role = 'patient')
         RETURNING id`,
      )
      .bind(scope.patientId, id, endsOn, by.userId, now, by.role),
    ...touchBy(db, scope, by, now),
  ]);
  if (returned(results, before.length).length > 0) return;
  const row = await db.prepare('SELECT starts_on, ended_at, entered_by_role FROM medicines WHERE id = ?1 AND patient_id = ?2').bind(id, scope.patientId).first<{ starts_on: string; ended_at: number | null; entered_by_role: Role }>();
  if (!row || (by.role === 'patient' && row.entered_by_role !== 'patient')) throw new HttpError(404, 'not_found');
  if (row.ended_at !== null) throw new HttpError(409, 'already_ended');
  throw new HttpError(422, 'validation', { ends_on: 'before_start' });
}

/**
 * Sets the stage from today (plan 5.3): history is never rewritten (4.3). A patient can't move off
 * Treatment completed (MC37): while the stage in force today is `done`, whoever set it, their change
 * is refused, 409 `treatment_completed`. One guarded insert, so a health worker's "done" that lands
 * just before it still holds; the treatment start and the patient's touch follow only if it went
 * in, so a refused change writes nothing and moves nothing. A health worker's change always goes in.
 */
export async function setStage(db: Db, scope: PatientScope, by: { userId: string; role: Role }, stage: Stage, today: string, now: number, also: Also = none): Promise<void> {
  const id = randomId();
  // The stage in force today, as stageOn works it out (worker/record.ts) and takeDose reads it.
  const notDone = by.role === 'patient' ? " WHERE coalesce((SELECT stage FROM stage_changes WHERE patient_id = ?2 AND effective_on <= ?4 ORDER BY effective_on DESC, created_at DESC LIMIT 1), '') <> 'done'" : '';
  const added = 'EXISTS (SELECT 1 FROM stage_changes WHERE id = ?3 AND patient_id = ?1)';
  const results = await db.batch([
    ensure(db, scope, now),
    db
      .prepare(`INSERT INTO stage_changes (id, patient_id, stage, effective_on, set_by, set_by_role, created_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7${notDone} RETURNING id`)
      .bind(id, scope.patientId, stage, today, by.userId, by.role, now),
    ...also(id),
    // The prototype sets the treatment start at the first medicine, or the first move into treatment (B6).
    ...(stage === 'intensive' || stage === 'continuation' ? [db.prepare(`UPDATE patients SET treatment_start_on = coalesce(treatment_start_on, ?2) WHERE user_id = ?1 AND ${added}`).bind(scope.patientId, today, id)] : []),
    // The patient's touch (G2-13), as touchBy's, for a change that went in.
    ...(by.role === 'patient' ? [db.prepare(`UPDATE patients SET updated_at = ?2 WHERE user_id = ?1 AND ${added}`).bind(scope.patientId, now, id)] : []),
  ]);
  if (returned(results, 1).length === 0) throw new HttpError(409, 'treatment_completed');
}

// --- Consultations, results and questions --------------------------------------------------------

export interface NewConsultation {
  seenOn: string;
  place: string | null;
  seenBy: string | null;
  notes: string;
  nextVisitOn: string | null;
}

/**
 * A consultation. Its next visit, if any, becomes the patient's next visit (B7), but only when
 * the date is today or later and no other live consultation was seen later (review TB-R21). So a
 * visit typed in afterwards (3.2 allows them) never replaces the real upcoming visit with an old
 * date. The consultation keeps its own next date either way.
 */
export async function addConsultation(db: Db, scope: PatientScope, by: { userId: string; role: Role }, entry: NewConsultation, now: number, also: Also = none): Promise<string> {
  const id = randomId();
  await db.batch([
    ensure(db, scope, now),
    db
      .prepare('INSERT INTO consultations (id, patient_id, seen_on, place, seen_by, notes, next_visit_on, author_id, author_role, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)')
      .bind(id, scope.patientId, entry.seenOn, entry.place, entry.seenBy, entry.notes, entry.nextVisitOn, by.userId, by.role, now),
    ...also(id),
    ...(entry.nextVisitOn
      ? [
          db
            .prepare(
              `UPDATE patients SET next_visit_on = ?2, next_visit_place = ?3, next_visit_place_id = NULL
               WHERE user_id = ?1 AND ?2 >= ?4
                 AND NOT EXISTS (SELECT 1 FROM consultations WHERE patient_id = ?1 AND id <> ?5 AND retracted_at IS NULL AND next_visit_on IS NOT NULL AND seen_on > ?6)`,
            )
            .bind(scope.patientId, entry.nextVisitOn, entry.place, manilaDate(now), id, entry.seenOn),
        ]
      : []),
    ...touchBy(db, scope, by, now),
  ]);
  return id;
}

// --- A health worker's check-ins and answers (5.3; phase D) ---------------------------------------

/**
 * A health worker's check-in (DB14). When they reached the patient is when it is saved: the
 * design's sheet has no time (N9 open, C18), so contacted_at = logged_at, the rule's instant.
 */
export async function addCheckIn(db: Db, scope: PatientScope, worker: { userId: string; name: string }, entry: { how: CheckInHow; agreed: string }, now: number, also: Also = none): Promise<string> {
  const id = randomId();
  await db.batch([
    ensure(db, scope, now),
    db
      .prepare('INSERT INTO check_ins (id, patient_id, worker_id, worker_name, how, agreed, contacted_at, logged_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)')
      .bind(id, scope.patientId, worker.userId, worker.name, entry.how, entry.agreed, now),
    ...also(id),
  ]);
  return id;
}

/**
 * A health worker answers the patient's question, once (DB14): My care shows "Answered by {who}".
 * 404 if it isn't this patient's or was taken back; 409 if it has an answer already.
 */
export async function answerQuestion(db: Db, scope: PatientScope, worker: { userId: string; name: string }, id: string, answer: string, now: number, also: Also = none): Promise<void> {
  const before = also(id);
  const results = await db.batch([
    ...before,
    db
      .prepare('UPDATE questions SET answer = ?3, answered_by = ?4, answered_by_name = ?5, answered_at = ?6 WHERE id = ?2 AND patient_id = ?1 AND retracted_at IS NULL AND answer IS NULL RETURNING id')
      .bind(scope.patientId, id, answer, worker.userId, worker.name, now),
  ]);
  if (returned(results, before.length).length > 0) return;
  const row = await db.prepare('SELECT answer, retracted_at FROM questions WHERE id = ?1 AND patient_id = ?2').bind(id, scope.patientId).first<{ answer: string | null; retracted_at: number | null }>();
  if (!row || row.retracted_at !== null) throw new HttpError(404, 'not_found');
  throw new HttpError(409, 'already_answered');
}

export async function addResult(db: Db, scope: PatientScope, by: { userId: string; role: Role }, entry: { resultOn: string; kind: ResultKind; text: string }, now: number): Promise<string> {
  const id = randomId();
  await db.batch([
    ensure(db, scope, now),
    db
      .prepare('INSERT INTO results (id, patient_id, result_on, kind, text, author_id, author_role, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)')
      .bind(id, scope.patientId, entry.resultOn, entry.kind, entry.text, by.userId, by.role, now),
    touch(db, scope, now),
  ]);
  return id;
}

export async function addQuestion(db: Db, scope: PatientScope, text: string, now: number): Promise<string> {
  const id = randomId();
  await db.batch([
    ensure(db, scope, now),
    db.prepare('INSERT INTO questions (id, patient_id, text, asked_at) VALUES (?1, ?2, ?3, ?4)').bind(id, scope.patientId, text, now),
    touch(db, scope, now),
  ]);
  return id;
}

export type Retractable = 'consultations' | 'results' | 'questions';

/**
 * A retracted visit's next visit (B7). If the patient's next visit is the one this visit set (its
 * date and place, with no place from the list), it moves to the next date of the newest other live
 * visit that has one, newest as addConsultation counts it (review TB-R21), when that date is today
 * or later; otherwise to none. Never to an older visit's date: the newest visit's says the most
 * recent plan. A next visit set some other way (PUT /care/next-visit with a place from the list,
 * or another date or place) stays. Just before the retract, on the retract's own condition, so a
 * refused one (404, 409) changes nothing.
 */
function nextVisitOnRetract(db: Db, scope: PatientScope, userId: string, id: string, now: number): Stmt {
  const newest = 'FROM consultations n WHERE n.patient_id = ?1 AND n.id <> ?2 AND n.retracted_at IS NULL AND n.next_visit_on IS NOT NULL ORDER BY n.seen_on DESC, n.created_at DESC, n.id DESC LIMIT 1';
  return db
    .prepare(
      `UPDATE patients
          SET next_visit_on = (SELECT CASE WHEN n.next_visit_on >= ?4 THEN n.next_visit_on END ${newest}),
              next_visit_place = (SELECT CASE WHEN n.next_visit_on >= ?4 THEN n.place END ${newest})
        WHERE user_id = ?1 AND next_visit_place_id IS NULL
          AND EXISTS (SELECT 1 FROM consultations c WHERE c.id = ?2 AND c.patient_id = ?1 AND c.author_id = ?3 AND c.retracted_at IS NULL
                        AND c.next_visit_on = patients.next_visit_on AND c.place IS patients.next_visit_place)`,
    )
    .bind(scope.patientId, id, userId, manilaDate(now));
}

/**
 * The patient's touch for their own retract, after the retract in its batch: only if that took the
 * entry back, so it now carries this moment as its retracted_at (and, for a visit or a result, the
 * patient as its retracted_by). A refused retract (404, 409) changes no row, and moves nothing.
 */
function touchRetracted(db: Db, scope: PatientScope, table: Retractable, id: string, userId: string, now: number): Stmt {
  const by = table === 'questions' ? '' : ' AND retracted_by = ?4';
  return db
    .prepare(`UPDATE patients SET updated_at = ?2 WHERE user_id = ?1 AND EXISTS (SELECT 1 FROM ${table} WHERE id = ?3 AND patient_id = ?1 AND retracted_at = ?2${by})`)
    .bind(...(table === 'questions' ? [scope.patientId, now, id] : [scope.patientId, now, id, userId]));
}

/**
 * Retracts an entry (plan 5.3): it stays, marked, never deleted (3.1). Only its author: for
 * consultations and results the author column says who; a question is always the patient's own,
 * but only while it has no answer, since the answer is the health worker's entry (T15). A visit's
 * next visit moves in the same batch (nextVisitOnRetract), a health worker's note's too. 404 if it
 * isn't the caller's; 409 `already_retracted` if it's retracted already, or `already_answered` for
 * an answered question. `also` (a health worker's share check and audit row) goes first in the batch.
 * `by`'s role says whether it moves "Last updated": only the patient's own retract does, and only one
 * that took the entry back; a refused one (404, 409) leaves it (G2-13).
 */
export async function retract(db: Db, scope: PatientScope, by: { userId: string; role: Role }, table: Retractable, id: string, now: number, also: Also = none): Promise<void> {
  const { userId } = by;
  const before = [...also(id), ...(table === 'consultations' ? [nextVisitOnRetract(db, scope, userId, id, now)] : [])];
  const update =
    table === 'questions'
      ? db.prepare('UPDATE questions SET retracted_at = ?3 WHERE id = ?2 AND patient_id = ?1 AND retracted_at IS NULL AND answer IS NULL RETURNING id').bind(scope.patientId, id, now)
      : db.prepare(`UPDATE ${table} SET retracted_at = ?3, retracted_by = ?4 WHERE id = ?2 AND patient_id = ?1 AND author_id = ?4 AND retracted_at IS NULL RETURNING id`).bind(scope.patientId, id, now, userId);
  const results = await db.batch([...before, update, ...(by.role === 'patient' ? [touchRetracted(db, scope, table, id, userId, now)] : [])]);
  if (returned(results, before.length).length > 0) return;
  const owner = table === 'questions' ? '' : ' AND author_id = ?3';
  const answer = table === 'questions' ? 'answer' : 'NULL AS answer';
  const row = await db
    .prepare(`SELECT retracted_at, ${answer} FROM ${table} WHERE id = ?1 AND patient_id = ?2${owner}`)
    .bind(...(table === 'questions' ? [id, scope.patientId] : [id, scope.patientId, userId]))
    .first<{ retracted_at: number | null; answer: string | null }>();
  if (!row) throw new HttpError(404, 'not_found');
  if (row.retracted_at === null && row.answer !== null) throw new HttpError(409, 'already_answered');
  throw new HttpError(409, 'already_retracted');
}

// --- The next visit, feelings, missed doses, weights, household ------------------------------

export async function setNextVisit(db: Db, scope: PatientScope, visit: { on: string; place: string | null; placeId: string | null } | null, now: number): Promise<void> {
  await db.batch([
    ensure(db, scope, now),
    db
      .prepare('UPDATE patients SET next_visit_on = ?2, next_visit_place = ?3, next_visit_place_id = ?4 WHERE user_id = ?1')
      .bind(scope.patientId, visit?.on ?? null, visit?.place ?? null, visit?.placeId ?? null),
    touch(db, scope, now),
  ]);
}

/**
 * Saves how the patient feels today (plan 5.3): a new entry, with the day's earlier one marked
 * superseded, in one batch, so a day has one live entry (B25).
 * - **The cap:** a day holds at most RECORD_CAPS.feelingsPerDay saves, superseded ones included
 *   (review TB-R6).
 * - **Past it:** nothing changes, so the day's last save stays live. The count goes in both the
 *   superseding UPDATE and the INSERT, and the UPDATE doesn't change it, so the two agree.
 */
export async function addFeeling(db: Db, scope: PatientScope, entry: { items: Feeling[]; note: string | null; listVersion: string }, today: string, now: number): Promise<string> {
  const id = randomId();
  const room = '(SELECT count(*) FROM feelings WHERE patient_id = ?1 AND feel_on = ?2) < ?4';
  const added = 'EXISTS (SELECT 1 FROM feelings WHERE id = ?1)';
  const results = await db.batch([
    ensure(db, scope, now),
    db.prepare(`UPDATE feelings SET superseded_at = ?3 WHERE patient_id = ?1 AND feel_on = ?2 AND superseded_at IS NULL AND ${room}`).bind(scope.patientId, today, now, RECORD_CAPS.feelingsPerDay),
    db
      .prepare(`INSERT INTO feelings (id, patient_id, feel_on, recorded_at, note, list_version) SELECT ?5, ?1, ?2, ?3, ?6, ?7 WHERE ${room} RETURNING id`)
      .bind(scope.patientId, today, now, RECORD_CAPS.feelingsPerDay, id, entry.note, entry.listVersion),
    ...entry.items.map((item) => db.prepare(`INSERT INTO feeling_items (feeling_id, item) SELECT ?1, ?2 WHERE ${added}`).bind(id, item)),
    db.prepare(`UPDATE patients SET updated_at = ?2 WHERE user_id = ?3 AND ${added}`).bind(id, now, scope.patientId),
  ]);
  if (returned(results, 2).length === 0) throw new HttpError(422, 'validation', { feelings: 'too_many' });
  return id;
}

/** Why a day's dose was missed; a new answer supersedes the last (0005). The route checks the day was missed. */
export async function addMissedReason(db: Db, scope: PatientScope, missedOn: string, reason: MissedReason, now: number): Promise<void> {
  await db.batch([
    ensure(db, scope, now),
    db.prepare('UPDATE missed_reasons SET superseded_at = ?3 WHERE patient_id = ?1 AND missed_on = ?2 AND superseded_at IS NULL').bind(scope.patientId, missedOn, now),
    db.prepare('INSERT INTO missed_reasons (id, patient_id, missed_on, reason, recorded_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(randomId(), scope.patientId, missedOn, reason, now),
    touch(db, scope, now),
  ]);
}

/** Today's weight; a second one today supersedes the first (0005). */
export async function addWeight(db: Db, scope: PatientScope, kgTenths: number, role: Role, today: string, now: number): Promise<void> {
  await db.batch([
    ensure(db, scope, now),
    db.prepare('UPDATE weights SET superseded_at = ?3 WHERE patient_id = ?1 AND weighed_on = ?2 AND superseded_at IS NULL').bind(scope.patientId, today, now),
    db.prepare('INSERT INTO weights (id, patient_id, weighed_on, kg_tenths, recorded_at, entered_by_role) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(randomId(), scope.patientId, today, kgTenths, now, role),
    touch(db, scope, now),
  ]);
}

/** The household's counts (0005: counts only, never names or details). One row, set as given: never lowered silently. */
export async function setHousehold(db: Db, scope: PatientScope, household: { total: number; under5: number; checked: HouseholdChecked }, now: number): Promise<void> {
  await db.batch([
    ensure(db, scope, now),
    db
      .prepare(
        `INSERT INTO households (patient_id, total, under_5, checked, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (patient_id) DO UPDATE SET total = excluded.total, under_5 = excluded.under_5, checked = excluded.checked, updated_at = excluded.updated_at`,
      )
      .bind(scope.patientId, household.total, household.under5, household.checked, now),
    touch(db, scope, now),
  ]);
}
