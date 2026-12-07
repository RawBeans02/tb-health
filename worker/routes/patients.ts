// The health worker's patients (MY-CARE-PLAN 5.3; 4; phase D's D5 and D6): the list (WORKER),
// redeeming a patient's one-time code (WORKER), one patient's record and the worker's writes to it
// (SHARED). The "needs a check-in" status and reasons come from rule.ts here, in the Worker only:
// the page shows what the API says and never works them out (4.1). Every read and write by a
// health worker is audited, in its change's batch (3.2; DB13).
import { CHECK_IN_HOWS, COMPLAINT_DAYS, FLAG_DAYS, RULE_DAYS, STAGES } from '../labels.ts';
import { days, dueOn, progress, stageOn, takenOn } from '../record.ts';
import { needsCheckIn, type RuleAnswer, type RuleStatus } from '../rule.ts';
import { audit, auditWhen, type AuditAction } from '../db/audit.ts';
import { addCheckIn, addConsultation, addMedicine, answerQuestion, endMedicine, retract, setStage, type Also } from '../db/care.ts';
import type { Stmt } from '../db/d1.ts';
import { clearFailures, failRedeem, redeemPatientCode, stopShare } from '../db/sharing.ts';
import { patientRecord, shareGuard, workerList } from '../db/worker-view.ts';
import { empty, HttpError, json } from '../http.ts';
import { scoped, signedIn, type Ctx } from '../router.ts';
import { addDays, manilaDate } from '../time.ts';
import { Fields } from '../validate.ts';
import { endFields, medicineFields } from './care.ts';
import { counted } from './sharing.ts';

/** The list's dots and the record's (Doctor.dc.html; DB18): display windows, apart from the rule's W. */
export const LIST_DAYS = 7;
export const RECORD_DAYS = 14;
/** How far back the rule reads How I feel: the widest of its windows. */
const FEEL_DAYS = Math.max(RULE_DAYS, COMPLAINT_DAYS, FLAG_DAYS);

const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());
const since = (today: string, n: number): string => addDays(today, -(n - 1));
const kg = (tenths: number): number => tenths / 10;
/** The list's order (tbph-care.js patients(); DB19): needs a check-in, on track, new, done; then by name. */
const ORDER: Record<RuleStatus, number> = { check: 0, ok: 1, new: 2, done: 3 };

const reasonsOf = (reasons: RuleAnswer['reasons']) => ({
  missed: reasons.missed,
  missed_open: reasons.missedOpen,
  flags: reasons.flags.map((flag) => ({ item: flag.item, on: flag.on, at: iso(flag.at), open: flag.open })),
  complaints: reasons.complaints,
  last_check_in: iso(reasons.lastCheckIn),
});

/** GET /worker/patients: each patient with a live share, in the list's order, with the chips' counts (5.3; DB18, DB19). */
export async function getPatients(ctx: Ctx): Promise<Response> {
  const worker = signedIn(ctx);
  const today = manilaDate(ctx.now);
  const from = since(today, Math.max(LIST_DAYS, FEEL_DAYS));
  const list = await workerList(ctx.env.DB, worker.userId, from, today, ctx.now, ctx.requestId);
  const patients = list
    .map((patient) => {
      const rule = needsCheckIn(patient, ctx.now);
      const week = days(patient.stages, patient.times, patient.marks, since(today, LIST_DAYS), today, today);
      const stage = stageOn(patient.stages, today);
      const shown = progress(patient.treatmentStartOn, patient.plannedMonths, today);
      const complete = week.filter((day) => day.state === 'taken').length;
      return {
        id: patient.id,
        display_name: patient.displayName,
        stage,
        // "Month {m} of {t}", in treatment only (Doctor.dc.html stageText).
        month: shown && (stage === 'intensive' || stage === 'continuation') ? { month: shown.month, months: shown.months } : null,
        days: week.map((day) => day.state),
        complete,
        counted: complete + week.filter((day) => day.state === 'missed').length,
        status: rule.status,
        open: rule.open,
        reasons: reasonsOf(rule.reasons),
      };
    })
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.display_name < b.display_name ? -1 : a.display_name > b.display_name ? 1 : a.id < b.id ? -1 : 1));
  const count = (test: (patient: (typeof patients)[number]) => boolean) => patients.filter(test).length;
  return json(200, {
    today,
    counts: { all: patients.length, check: count((p) => p.status === 'check'), feel: count((p) => p.reasons.complaints.length > 0), ok: count((p) => p.status === 'ok') },
    patients,
  });
}

/**
 * POST /worker/patients: redeems a patient's one-time code and makes the share (5.3, T6). Counted
 * before the code is checked (5.4); a wrong, expired or used code is the same 404, and the 5th in
 * a row locks redeeming for an hour (429). Already shared: 200 (DB5).
 */
export async function postPatient(ctx: Ctx): Promise<Response> {
  const worker = signedIn(ctx);
  const fields = new Fields(ctx.body, ['patient_code']);
  const code = fields.code('patient_code');
  fields.done();
  await counted(ctx, true);
  const made = await redeemPatientCode(ctx.env.DB, worker.userId, ctx.env.CODE_HMAC_KEY, code as string, ctx.now, ctx.requestId);
  if (!made) {
    await failRedeem(ctx.env.DB, worker.userId, ctx.now);
    throw new HttpError(404, 'not_found');
  }
  await clearFailures(ctx.env.DB, worker.userId);
  return json(made.added ? 201 : 200, { patient_id: made.patientId });
}

/** GET /worker/patients/{pid}: the record as the design's detail shows it (Doctor.dc.html; DB20), audited as record_viewed (5.3). */
export async function getPatient(ctx: Ctx): Promise<Response> {
  const scope = scoped(ctx);
  const worker = signedIn(ctx);
  const today = manilaDate(ctx.now);
  const from = since(today, Math.max(RECORD_DAYS, RULE_DAYS));
  const record = await whileShared(ctx, () => patientRecord(ctx.env.DB, scope, worker.userId, { from, to: today, feelFrom: since(today, FEEL_DAYS) }, ctx.now, ctx.requestId));
  const rule = needsCheckIn({ stages: record.stages, times: record.times, marks: record.marks, feelings: record.saves, lastCheckIn: record.checkIns[0]?.contacted_at ?? null }, ctx.now);
  const fortnight = days(record.stages, record.times, record.marks, since(today, RECORD_DAYS), today, today);
  const why = new Map(record.reasons.map((row) => [row.missed_on, row.reason]));
  const due = dueOn(record.stages, record.times, today);
  const full = fortnight.filter((day) => day.state === 'taken').length;
  const missed = fortnight.filter((day) => day.state === 'missed');
  return json(200, {
    id: scope.patientId,
    display_name: record.displayName,
    updated_at: iso(record.updatedAt),
    today,
    stage: stageOn(record.stages, today),
    progress: progress(record.treatmentStartOn, record.plannedMonths, today),
    status: rule.status,
    open: rule.open,
    reasons: reasonsOf(rule.reasons),
    days: fortnight.map((day) => day.state),
    summary: { full, missed: missed.length, counted: full + missed.length },
    // Today's doses: none due, all taken, or still open (Doctor.dc.html todayText).
    today_doses: due.length === 0 ? 'none' : takenOn(due, record.marks, today) >= due.length ? 'done' : 'open',
    feelings: record.feelings,
    missed: missed.reverse().map((day) => ({ missed_on: day.date, reason: why.get(day.date) ?? null })),
    check_ins: record.checkIns.map((row) => ({ id: row.id, how: row.how, agreed: row.agreed, contacted_at: iso(row.contacted_at), worker_name: row.worker_name })),
    questions: record.questions.map((row) => ({ id: row.id, text: row.text, asked_at: iso(row.asked_at), answer: row.answer, answered_by_name: row.answered_by_name, answered_at: iso(row.answered_at) })),
    results: record.results,
    consultations: record.consultations,
    // Who added each, as each consultation's author_role says it (MC37).
    medicines: record.medicines.map((row) => ({ id: row.id, name: row.name, amount: row.amount, note: row.note, entered_by_role: row.entered_by_role, times: row.times })),
    weights: record.weights.map((row) => ({ weighed_on: row.weighed_on, kg: kg(row.kg_tenths) })),
    weight_first: record.weightFirst ? { weighed_on: record.weightFirst.weighed_on, kg: kg(record.weightFirst.kg_tenths) } : null,
    household: record.household,
  });
}

// --- The health worker's writes (5.3; D6) ---------------------------------------------------

const workerOf = (ctx: Ctx) => {
  const caller = signedIn(ctx);
  return { userId: caller.userId, name: caller.displayName };
};

/** The audit row for a health worker's write to this patient: `table:id` of the row (DB13). */
const audited =
  (ctx: Ctx, action: AuditAction, table: string): Also =>
  (id: string): Stmt[] => [audit(ctx.env.DB, ctx.now, ctx.requestId, { actorId: signedIn(ctx).userId, actorRole: 'worker', action, patientId: scoped(ctx).patientId, target: `${table}:${id}` })];

/**
 * A worker write's extra statements, with the share checked again inside its batch (review
 * TB-R22). The batch rolls back if the patient stopped sharing after the router's check.
 */
const inShare =
  (ctx: Ctx, also: Also): Also =>
  (id: string): Stmt[] => [shareGuard(ctx.env.DB, scoped(ctx).patientId, signedIn(ctx).userId), ...also(id)];

/**
 * Runs a health worker's write or read. If it failed and the share has ended since the router
 * checked it, the answer is the router's own for an ended share: 404 (review TB-R22).
 */
async function whileShared<T>(ctx: Ctx, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const live = await ctx.env.DB.prepare('SELECT 1 AS live FROM shares WHERE patient_id = ?1 AND worker_id = ?2 AND revoked_at IS NULL').bind(scoped(ctx).patientId, signedIn(ctx).userId).first();
    if (!live) throw new HttpError(404, 'not_found');
    throw error;
  }
}

/** POST /worker/patients/{pid}/notes: a consultation dated today, by this worker (DB11); its next visit, if any, is the patient's (B7). */
export async function postNote(ctx: Ctx): Promise<Response> {
  const day = manilaDate(ctx.now);
  const fields = new Fields(ctx.body, ['notes', 'next_visit_on']);
  const notes = fields.text('notes', 2000);
  const nextVisitOn = fields.date('next_visit_on', { optional: true });
  if (nextVisitOn !== undefined && nextVisitOn < day) fields.errors['next_visit_on'] = 'before_today';
  fields.done();
  const worker = workerOf(ctx);
  const entry = { seenOn: day, place: null, seenBy: worker.name, notes: notes as string, nextVisitOn: nextVisitOn ?? null };
  const id = await whileShared(ctx, () => addConsultation(ctx.env.DB, scoped(ctx), { userId: worker.userId, role: 'worker' }, entry, ctx.now, inShare(ctx, audited(ctx, 'note_added', 'consultations'))));
  return json(201, { id });
}

/**
 * POST /worker/patients/{pid}/notes/{id}/retract: the health worker takes back their own note (T15),
 * once; another health worker's note or the patient's own visit is 404. As the patient's retract: the
 * note stays, marked (3.1), and a next visit it set moves (B7). Audited, on the retract's own condition.
 */
export async function postNoteRetract(ctx: Ctx): Promise<Response> {
  new Fields(ctx.body, []).done();
  const id = ctx.params['id'] ?? '';
  const worker = signedIn(ctx).userId;
  const scope = scoped(ctx);
  const also: Also = (note) => [
    auditWhen(ctx.env.DB, ctx.now, ctx.requestId, { actorId: worker, actorRole: 'worker', action: 'entry_retracted', patientId: scope.patientId, target: `consultations:${note}` }, 'EXISTS (SELECT 1 FROM consultations WHERE id = ?8 AND patient_id = ?4 AND author_id = ?2 AND retracted_at IS NULL)', note),
  ];
  await whileShared(ctx, () => retract(ctx.env.DB, scope, { userId: worker, role: 'worker' }, 'consultations', id, ctx.now, inShare(ctx, also)));
  return json(200, { id, retracted: true });
}

/** POST /worker/patients/{pid}/stage: from today, set by the worker (decision 4). */
export async function postWorkerStage(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['stage']);
  const stage = fields.oneOf('stage', STAGES);
  fields.done();
  const day = manilaDate(ctx.now);
  await whileShared(ctx, () => setStage(ctx.env.DB, scoped(ctx), { userId: signedIn(ctx).userId, role: 'worker' }, stage as (typeof STAGES)[number], day, ctx.now, inShare(ctx, audited(ctx, 'stage_set', 'stage_changes'))));
  return json(201, { stage, effective_on: day });
}

/** POST /worker/patients/{pid}/check-ins: how they reached the patient and what was agreed; answers with the new status (DB14). */
export async function postCheckIn(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['how', 'agreed']);
  const how = fields.oneOf('how', CHECK_IN_HOWS);
  const agreed = fields.text('agreed', 1000);
  fields.done();
  const scope = scoped(ctx);
  const id = await whileShared(ctx, () => addCheckIn(ctx.env.DB, scope, workerOf(ctx), { how: how as (typeof CHECK_IN_HOWS)[number], agreed: agreed as string }, ctx.now, inShare(ctx, audited(ctx, 'checkin_added', 'check_ins'))));
  // The status the list now shows, from the same rule (4.1): the record's read, without its audit row.
  const today = manilaDate(ctx.now);
  const record = await whileShared(ctx, () => patientRecord(ctx.env.DB, scope, signedIn(ctx).userId, { from: since(today, Math.max(RECORD_DAYS, RULE_DAYS)), to: today, feelFrom: since(today, FEEL_DAYS) }, ctx.now, ctx.requestId, false));
  const rule = needsCheckIn({ stages: record.stages, times: record.times, marks: record.marks, feelings: record.saves, lastCheckIn: record.checkIns[0]?.contacted_at ?? null }, ctx.now);
  return json(201, { id, status: rule.status, open: rule.open, reasons: reasonsOf(rule.reasons) });
}

/** POST /worker/patients/{pid}/questions/{qid}/answer: once (DB14). */
export async function postAnswer(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['answer']);
  const answer = fields.text('answer', 1000);
  fields.done();
  const qid = ctx.params['qid'] ?? '';
  const worker = workerOf(ctx);
  const scope = scoped(ctx);
  // Written just before the answer, on the answer's own condition (db/audit.ts auditWhen).
  const also: Also = (id) => [
    auditWhen(ctx.env.DB, ctx.now, ctx.requestId, { actorId: worker.userId, actorRole: 'worker', action: 'answer_added', patientId: scope.patientId, target: `questions:${id}` }, 'EXISTS (SELECT 1 FROM questions WHERE id = ?8 AND patient_id = ?4 AND retracted_at IS NULL AND answer IS NULL)', id),
  ];
  await whileShared(ctx, () => answerQuestion(ctx.env.DB, scope, worker, qid, answer as string, ctx.now, inShare(ctx, also)));
  return json(200, { id: qid, answer, answered_by_name: worker.name, answered_at: iso(ctx.now) });
}

/**
 * POST /worker/patients/{pid}/medicines: as the patient's route; API only this week (DB21). Its
 * audit row is written only if the medicine went in: past a cap it doesn't (review TB-R6).
 */
export async function postWorkerMedicine(ctx: Ctx): Promise<Response> {
  const day = manilaDate(ctx.now);
  const worker = signedIn(ctx).userId;
  const scope = scoped(ctx);
  const also: Also = (id) => [
    auditWhen(ctx.env.DB, ctx.now, ctx.requestId, { actorId: worker, actorRole: 'worker', action: 'medicine_added', patientId: scope.patientId, target: `medicines:${id}` }, 'EXISTS (SELECT 1 FROM medicines WHERE id = ?8)', id),
  ];
  const id = await whileShared(ctx, () => addMedicine(ctx.env.DB, scope, { userId: worker, role: 'worker' }, medicineFields(ctx, day), day, ctx.now, inShare(ctx, also)));
  return json(201, { id });
}

/** POST /worker/patients/{pid}/medicines/{mid}/end: a health worker ends any of the patient's medicines (decision 4); API only (DB21). */
export async function postWorkerMedicineEnd(ctx: Ctx): Promise<Response> {
  const endsOn = endFields(ctx, manilaDate(ctx.now));
  const mid = ctx.params['mid'] ?? '';
  const worker = signedIn(ctx).userId;
  const scope = scoped(ctx);
  // Written just before the end, on the end's own condition (a worker may end any medicine).
  const also: Also = (id) => [
    auditWhen(ctx.env.DB, ctx.now, ctx.requestId, { actorId: worker, actorRole: 'worker', action: 'medicine_ended', patientId: scope.patientId, target: `medicines:${id}` }, 'EXISTS (SELECT 1 FROM medicines WHERE id = ?8 AND patient_id = ?4 AND ended_at IS NULL AND starts_on <= ?9)', id, endsOn),
  ];
  await whileShared(ctx, () => endMedicine(ctx.env.DB, scope, { userId: worker, role: 'worker' }, mid, endsOn, ctx.now, inShare(ctx, also)));
  return json(200, { id: mid, ends_on: endsOn });
}

/** DELETE /worker/patients/{pid}: the worker ends the share, at once; API only (DB21). */
export async function deletePatient(ctx: Ctx): Promise<Response> {
  new Fields(ctx.body, []).done();
  const worker = signedIn(ctx).userId;
  const stopped = await stopShare(ctx.env.DB, scoped(ctx), { workerId: worker }, { userId: worker, role: 'worker' }, ctx.now, ctx.requestId);
  if (!stopped) throw new HttpError(404, 'not_found');
  return empty(204);
}
