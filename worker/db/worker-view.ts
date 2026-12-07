// What a health worker reads (MY-CARE-PLAN 5.3: GET /worker/patients and /worker/patients/{pid};
// 5.6; phase D's D5). The list is one batch across the worker's live shares, so its cost doesn't
// grow with the number of patients in queries (8.2); the record is one batch for one patient.
// Both feed rule.ts. Every health worker read is audited (3.2): one record_viewed row per list
// load, with no patient (DB13), and one per record, with the patient, in the read's own batch.
import type { PatientScope } from '../access.ts';
import { FEELINGS, type Feeling, type HouseholdChecked, type MissedReason, type ResultKind } from '../labels.ts';
import type { DoseTime, Mark, StageRow } from '../record.ts';
import type { FeelingEntry } from '../rule.ts';
import { audit } from './audit.ts';
import type { Db, Stmt } from './d1.ts';

/** The patients this worker has a live share with: the list's every statement starts here. */
const SHARED = 'SELECT patient_id FROM shares WHERE worker_id = ?1 AND revoked_at IS NULL';

/**
 * Fails unless this worker's share of the patient is still live, and so rolls back its whole
 * batch (review TB-R22). It uses SQLite's json() on text that isn't JSON. The router checked the
 * share a round trip before the batch; this makes the batch check it again, so a "Stop sharing"
 * in between stops the write or the read. routes/patients.ts then answers 404.
 */
export const shareGuard = (db: Db, patientId: string, workerId: string): Stmt =>
  db.prepare("SELECT CASE WHEN EXISTS (SELECT 1 FROM shares WHERE patient_id = ?1 AND worker_id = ?2 AND revoked_at IS NULL) THEN 1 ELSE json('share ended') END").bind(patientId, workerId);

const rowsOf = <T>(results: { results: unknown[] }[], i: number): T[] => (results[i]?.results ?? []) as T[];

/** Feeling rows (one per item) as saves, items in the list's order: superseded ones kept for the flag walk. */
function savesOf(rows: { patient_id?: string; id: string; feel_on: string; recorded_at: number; superseded_at: number | null; note?: string | null; item: Feeling }[]) {
  const byId = new Map<string, FeelingEntry & { id: string; patientId: string; note: string | null; items: Feeling[] }>();
  for (const row of rows) {
    const save = byId.get(row.id) ?? { id: row.id, patientId: row.patient_id ?? '', feel_on: row.feel_on, recorded_at: row.recorded_at, superseded_at: row.superseded_at, note: row.note ?? null, items: [] };
    save.items.push(row.item);
    byId.set(row.id, save);
  }
  for (const save of byId.values()) save.items.sort((a, b) => FEELINGS.indexOf(a) - FEELINGS.indexOf(b));
  return [...byId.values()];
}

// --- The list ------------------------------------------------------------------------------

export interface ListPatient {
  id: string;
  displayName: string;
  treatmentStartOn: string | null;
  plannedMonths: number;
  stages: StageRow[];
  times: DoseTime[];
  marks: Mark[];
  feelings: FeelingEntry[];
  lastCheckIn: number | null;
}

/**
 * Every patient with a live share with this worker, and what the list and the rule need from
 * `from` to `to` (Manila dates): stages, medicine times, marks, the saves of How I feel
 * (superseded ones included) and the last check-in. One batch, with the list's audit row.
 */
export async function workerList(db: Db, workerId: string, from: string, to: string, now: number, requestId: string | null): Promise<ListPatient[]> {
  const results = await db.batch([
    db
      .prepare(
        `SELECT s.patient_id, p.display_name, pt.treatment_start_on, pt.planned_months FROM shares s
         JOIN profiles p ON p.user_id = s.patient_id LEFT JOIN patients pt ON pt.user_id = s.patient_id
         WHERE s.worker_id = ?1 AND s.revoked_at IS NULL`,
      )
      .bind(workerId),
    db.prepare(`SELECT patient_id, stage, effective_on, created_at FROM stage_changes WHERE patient_id IN (${SHARED}) AND effective_on <= ?2 ORDER BY effective_on, created_at`).bind(workerId, to),
    db
      .prepare(
        `SELECT m.patient_id, t.id AS time_id, m.id AS medicine_id, t.time_of_day, m.starts_on, m.ends_on
         FROM medicines m JOIN medicine_times t ON t.medicine_id = m.id
         WHERE m.patient_id IN (${SHARED}) AND m.starts_on <= ?2 AND (m.ends_on IS NULL OR m.ends_on >= ?3)`,
      )
      .bind(workerId, to, from),
    db.prepare(`SELECT patient_id, medicine_time_id, dose_on, taken_at FROM doses WHERE patient_id IN (${SHARED}) AND dose_on BETWEEN ?3 AND ?2 AND undone_at IS NULL`).bind(workerId, to, from),
    db
      .prepare(
        `SELECT f.patient_id, f.id, f.feel_on, f.recorded_at, f.superseded_at, i.item FROM feelings f JOIN feeling_items i ON i.feeling_id = f.id
         WHERE f.patient_id IN (${SHARED}) AND f.feel_on BETWEEN ?3 AND ?2`,
      )
      .bind(workerId, to, from),
    db.prepare(`SELECT patient_id, max(contacted_at) AS last FROM check_ins WHERE patient_id IN (${SHARED}) GROUP BY patient_id`).bind(workerId),
    audit(db, now, requestId, { actorId: workerId, actorRole: 'worker', action: 'record_viewed', patientId: null, target: `workers:${workerId}` }),
  ]);
  // One array per patient, pushed into: copying it for each row grew with the square of one
  // patient's rows (review TB-R6).
  const group = <T>(rows: T[], key: (row: T) => string) => {
    const map = new Map<string, T[]>();
    for (const row of rows) {
      const list = map.get(key(row));
      if (list) list.push(row);
      else map.set(key(row), [row]);
    }
    return map;
  };
  const by = <T extends { patient_id: string }>(rows: T[]) => group(rows, (row) => row.patient_id);
  const stages = by(rowsOf<StageRow & { patient_id: string }>(results, 1));
  const times = by(rowsOf<DoseTime & { patient_id: string }>(results, 2));
  const marks = by(rowsOf<Mark & { patient_id: string }>(results, 3));
  const saves = group(savesOf(rowsOf(results, 4)), (save) => save.patientId);
  const last = new Map(rowsOf<{ patient_id: string; last: number }>(results, 5).map((row) => [row.patient_id, row.last]));
  return rowsOf<{ patient_id: string; display_name: string; treatment_start_on: string | null; planned_months: number | null }>(results, 0).map((row) => ({
    id: row.patient_id,
    displayName: row.display_name,
    treatmentStartOn: row.treatment_start_on,
    plannedMonths: row.planned_months ?? 6,
    stages: stages.get(row.patient_id) ?? [],
    times: times.get(row.patient_id) ?? [],
    marks: marks.get(row.patient_id) ?? [],
    feelings: saves.get(row.patient_id) ?? [],
    lastCheckIn: last.get(row.patient_id) ?? null,
  }));
}

// --- One patient's record ------------------------------------------------------------------

/** The newest entries a group shows (B20; DB20): 50, or 5 for How I feel and weights. */
export const SHOWN = { list: 50, recent: 5 } as const;

export interface PatientRecord {
  displayName: string;
  treatmentStartOn: string | null;
  plannedMonths: number;
  updatedAt: number | null;
  stages: StageRow[];
  times: (DoseTime & { name: string; amount: string | null; note: string | null })[];
  marks: Mark[];
  /** Saves of the last days, superseded ones included (the rule's flag walk). */
  saves: FeelingEntry[];
  /** The newest current saves, for the How I feel group. */
  feelings: { feel_on: string; items: Feeling[]; note: string | null }[];
  reasons: { missed_on: string; reason: MissedReason }[];
  checkIns: { id: string; how: string; agreed: string; contacted_at: number; worker_name: string }[];
  questions: { id: string; text: string; asked_at: number; answer: string | null; answered_by_name: string | null; answered_at: number | null }[];
  results: { id: string; result_on: string; kind: ResultKind; text: string; author_role: string }[];
  consultations: { id: string; seen_on: string; place: string | null; seen_by: string | null; notes: string; next_visit_on: string | null; author_role: string; mine: boolean }[];
  /** `entered_by_role`: who added it, the patient or a health worker (MC37). */
  medicines: { id: string; name: string; amount: string | null; note: string | null; starts_on: string; ends_on: string | null; entered_by_role: string; times: string[] }[];
  weights: { weighed_on: string; kg_tenths: number }[];
  weightFirst: { weighed_on: string; kg_tenths: number } | null;
  household: { total: number; under_5: number; checked: HouseholdChecked } | null;
}

/**
 * The record as the design's detail shows it (Doctor.dc.html; DB20), from `from` to `to` (Manila
 * dates) for the days, and `feelFrom` for the rule's saves. One batch, with its record_viewed row
 * unless `viewed` is false.
 */
export async function patientRecord(db: Db, scope: PatientScope, workerId: string, range: { from: string; to: string; feelFrom: string }, now: number, requestId: string | null, viewed = true): Promise<PatientRecord> {
  const id = scope.patientId;
  const { from, to, feelFrom } = range;
  const results = await db.batch([
    db.prepare('SELECT p.display_name, pt.treatment_start_on, pt.planned_months, pt.updated_at FROM profiles p LEFT JOIN patients pt ON pt.user_id = p.user_id WHERE p.user_id = ?1').bind(id),
    db.prepare('SELECT stage, effective_on, created_at FROM stage_changes WHERE patient_id = ?1 AND effective_on <= ?2 ORDER BY effective_on, created_at').bind(id, to),
    db
      .prepare(
        `SELECT t.id AS time_id, m.id AS medicine_id, t.time_of_day, m.starts_on, m.ends_on, m.name, m.amount, m.note
         FROM medicines m JOIN medicine_times t ON t.medicine_id = m.id
         WHERE m.patient_id = ?1 AND m.starts_on <= ?2 AND (m.ends_on IS NULL OR m.ends_on >= ?3)`,
      )
      .bind(id, to, from),
    db.prepare('SELECT medicine_time_id, dose_on, taken_at FROM doses WHERE patient_id = ?1 AND dose_on BETWEEN ?2 AND ?3 AND undone_at IS NULL').bind(id, from, to),
    db
      .prepare('SELECT f.id, f.feel_on, f.recorded_at, f.superseded_at, f.note, i.item FROM feelings f JOIN feeling_items i ON i.feeling_id = f.id WHERE f.patient_id = ?1 AND f.feel_on BETWEEN ?2 AND ?3')
      .bind(id, feelFrom, to),
    db
      .prepare(
        `SELECT f.id, f.feel_on, f.recorded_at, f.superseded_at, f.note, i.item FROM feelings f JOIN feeling_items i ON i.feeling_id = f.id
         WHERE f.id IN (SELECT id FROM feelings WHERE patient_id = ?1 AND superseded_at IS NULL ORDER BY feel_on DESC, recorded_at DESC LIMIT ?2)`,
      )
      .bind(id, SHOWN.recent),
    db.prepare('SELECT missed_on, reason FROM missed_reasons WHERE patient_id = ?1 AND missed_on BETWEEN ?2 AND ?3 AND superseded_at IS NULL').bind(id, from, to),
    db.prepare('SELECT id, how, agreed, contacted_at, worker_name FROM check_ins WHERE patient_id = ?1 ORDER BY contacted_at DESC LIMIT ?2').bind(id, SHOWN.list),
    db.prepare('SELECT id, text, asked_at, answer, answered_by_name, answered_at FROM questions WHERE patient_id = ?1 AND retracted_at IS NULL ORDER BY asked_at DESC LIMIT ?2').bind(id, SHOWN.list),
    db.prepare('SELECT id, result_on, kind, text, author_role FROM results WHERE patient_id = ?1 AND retracted_at IS NULL ORDER BY result_on DESC, created_at DESC LIMIT ?2').bind(id, SHOWN.list),
    db
      .prepare('SELECT id, seen_on, place, seen_by, notes, next_visit_on, author_role, author_id = ?3 AS mine FROM consultations WHERE patient_id = ?1 AND retracted_at IS NULL ORDER BY seen_on DESC, created_at DESC LIMIT ?2')
      .bind(id, SHOWN.list, workerId),
    db
      .prepare(
        `SELECT m.id, m.name, m.amount, m.note, m.starts_on, m.ends_on, m.entered_by_role, t.time_of_day FROM medicines m JOIN medicine_times t ON t.medicine_id = m.id
         WHERE m.patient_id = ?1 AND (m.ends_on IS NULL OR m.ends_on >= ?2) ORDER BY m.created_at, m.id, t.time_of_day`,
      )
      .bind(id, to),
    db.prepare('SELECT weighed_on, kg_tenths FROM weights WHERE patient_id = ?1 AND superseded_at IS NULL ORDER BY weighed_on DESC LIMIT ?2').bind(id, SHOWN.recent),
    db.prepare('SELECT weighed_on, kg_tenths FROM weights WHERE patient_id = ?1 AND superseded_at IS NULL ORDER BY weighed_on ASC LIMIT 1').bind(id),
    db.prepare('SELECT total, under_5, checked FROM households WHERE patient_id = ?1').bind(id),
    // A check-in's answer reads the record for the new status only: its own row is checkin_added.
    ...(viewed ? [audit(db, now, requestId, { actorId: workerId, actorRole: 'worker', action: 'record_viewed', patientId: id, target: `patients:${id}` })] : []),
    // Last, so the reads keep their places (review TB-R22).
    shareGuard(db, id, workerId),
  ]);
  const person = rowsOf<{ display_name: string; treatment_start_on: string | null; planned_months: number | null; updated_at: number | null }>(results, 0)[0];
  const medicines = new Map<string, PatientRecord['medicines'][number]>();
  for (const row of rowsOf<{ id: string; name: string; amount: string | null; note: string | null; starts_on: string; ends_on: string | null; entered_by_role: string; time_of_day: string }>(results, 11)) {
    const medicine = medicines.get(row.id) ?? { id: row.id, name: row.name, amount: row.amount, note: row.note, starts_on: row.starts_on, ends_on: row.ends_on, entered_by_role: row.entered_by_role, times: [] };
    medicine.times.push(row.time_of_day);
    medicines.set(row.id, medicine);
  }
  const recent = savesOf(rowsOf(results, 5)).sort((a, b) => (a.feel_on === b.feel_on ? b.recorded_at - a.recorded_at : a.feel_on < b.feel_on ? 1 : -1));
  return {
    displayName: person?.display_name ?? '',
    treatmentStartOn: person?.treatment_start_on ?? null,
    plannedMonths: person?.planned_months ?? 6,
    updatedAt: person?.updated_at ?? null,
    stages: rowsOf(results, 1),
    times: rowsOf(results, 2),
    marks: rowsOf(results, 3),
    saves: savesOf(rowsOf(results, 4)),
    feelings: recent.map((save) => ({ feel_on: save.feel_on, items: save.items, note: save.note })),
    reasons: rowsOf(results, 6),
    checkIns: rowsOf(results, 7),
    questions: rowsOf(results, 8),
    results: rowsOf(results, 9),
    // `mine`: this health worker's own note, the one entry they can take back (T15). Never who wrote it.
    consultations: rowsOf<Omit<PatientRecord['consultations'][number], 'mine'> & { mine: number }>(results, 10).map((row) => ({ ...row, mine: row.mine === 1 })),
    medicines: [...medicines.values()],
    weights: rowsOf(results, 12),
    weightFirst: rowsOf<{ weighed_on: string; kg_tenths: number }>(results, 13)[0] ?? null,
    household: rowsOf<NonNullable<PatientRecord['household']>>(results, 14)[0] ?? null,
  };
}
