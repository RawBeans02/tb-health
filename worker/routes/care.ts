// The patient's own record (MY-CARE-PLAN 5.3, all PATIENT): the record comes from the session,
// never from the request (5.2). Phase C builds every route of 5.3's table except the reminder
// (N5: hidden until reminders are built; B3) and sharing (phase D). "Today" is the Worker's
// Manila date (4.2). Dates that change what was due are never before today (3.2); a past
// consultation or result date is fine. Values that can't be right are refused with a code, and
// the page keeps what was typed (no silent changes, 3.1).
import { FEELINGS, HOUSEHOLD_CHECKED, LIST_VERSION, MISSED_REASONS, RESULT_KINDS, STAGES, type Feeling } from '../labels.ts';
import {
  addConsultation,
  addFeeling,
  addMedicine,
  addMissedReason,
  addQuestion,
  addResult,
  addWeight,
  careRows,
  endMedicine,
  historyRows,
  PAGE,
  recordsPage,
  retract,
  setHousehold,
  setNextVisit,
  setStage,
  takeDose,
  undoDose,
  type NewMedicine,
  type RecordKind,
  type Retractable,
} from '../db/care.ts';
import { empty, HttpError, json } from '../http.ts';
import { canExplain, days, dueOn, flagged, newestUnexplainedMissed, progress, stageOn, windowStart } from '../record.ts';
import { scoped, signedIn, type Ctx } from '../router.ts';
import { isMonth, manilaDate, monthDays, monthOf } from '../time.ts';
import { Fields } from '../validate.ts';

const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());
const kg = (tenths: number): number => tenths / 10;
const today = (ctx: Ctx): string => manilaDate(ctx.now);
const by = (ctx: Ctx) => ({ userId: signedIn(ctx).userId, role: 'patient' as const });
const param = (ctx: Ctx, name: string): string => ctx.params[name] ?? '';
/** A date that changes what was due: today or later (3.2). */
const notBefore = (fields: Fields, name: string, date: string | undefined, day: string): void => {
  if (date !== undefined && date < day) fields.errors[name] = 'before_today';
};

/** GET /care: everything the page shows first (plan 5.3; B2's today, feeling_last, weight_first and treatment start). */
export async function getCare(ctx: Ctx): Promise<Response> {
  const day = today(ctx);
  const rows = await careRows(ctx.env.DB, scoped(ctx), day, windowStart(day), FEELINGS);
  const { stages, times, marks } = rows.history;
  const due = dueOn(stages, times, day);
  const markOf = new Map(marks.filter((mark) => mark.dose_on === day).map((mark) => [mark.medicine_time_id, mark.taken_at]));
  const patient = rows.patient;
  return json(200, {
    today: day,
    stage: stageOn(stages, day),
    treatment_start_on: patient?.treatment_start_on ?? null,
    planned_months: patient?.planned_months ?? 6,
    progress: progress(patient?.treatment_start_on ?? null, patient?.planned_months ?? 6, day),
    doses: due.map((time) => ({
      time_id: time.time_id,
      medicine_id: time.medicine_id,
      name: time.name,
      amount: time.amount,
      note: time.note,
      time: time.time_of_day,
      taken_at: iso(markOf.get(time.time_id) ?? null),
    })),
    next_visit: patient?.next_visit_on ? { on: patient.next_visit_on, place: patient.next_visit_place, place_id: patient.next_visit_place_id } : null,
    feeling_today: rows.feelingToday
      ? { id: rows.feelingToday.id, feel_on: rows.feelingToday.feel_on, items: rows.feelingToday.items, note: rows.feelingToday.note, recorded_at: iso(rows.feelingToday.recorded_at), flagged: flagged(rows.feelingToday.items) }
      : null,
    feeling_last: rows.feelingLast ? { feel_on: rows.feelingLast.feel_on, items: rows.feelingLast.items, note: rows.feelingLast.note } : null,
    missed_without_reason: (() => {
      const missedOn = newestUnexplainedMissed(stages, times, marks, new Set(rows.explained), day);
      return missedOn ? { missed_on: missedOn } : null;
    })(),
    weights: rows.weights.map((row) => ({ weighed_on: row.weighed_on, kg: kg(row.kg_tenths) })),
    weight_first: rows.weightFirst ? { weighed_on: rows.weightFirst.weighed_on, kg: kg(rows.weightFirst.kg_tenths) } : null,
    questions: rows.questions.map((row) => ({ id: row.id, text: row.text, asked_at: iso(row.asked_at), answer: row.answer, answered_by_name: row.answered_by_name, answered_at: iso(row.answered_at) })),
    household: rows.household,
    // Who can see this record (P:710; DB9): each live share, newest first. The page names the facility from the site's data.
    shares: rows.shares.map((share) => ({ id: share.id, display_name: share.displayName, facility_id: share.facilityId, since: iso(share.createdAt) })),
  });
}

/** GET /care/month?m=YYYY-MM: each day's due, taken and state (plan 5.3). Only this month or earlier. */
export async function getMonth(ctx: Ctx): Promise<Response> {
  const day = today(ctx);
  const month = ctx.query.get('m');
  if (!isMonth(month) || month > monthOf(day)) throw new HttpError(422, 'validation', { m: 'invalid' });
  const dates = monthDays(month);
  const from = dates[0] as string;
  const to = dates.at(-1) as string;
  const { history, startOn } = await historyRows(ctx.env.DB, scoped(ctx), from, to);
  return json(200, { month, today: day, treatment_start_on: startOn, days: days(history.stages, history.times, history.marks, from, to, day) });
}

/** GET /care/records?kind=visits|results|medicines&before=<id>: a page of entries, newest first (plan 5.3; B20). */
export async function getRecords(ctx: Ctx): Promise<Response> {
  const kind = ctx.query.get('kind');
  const before = ctx.query.get('before');
  const fields: Record<string, string> = {};
  if (kind !== 'visits' && kind !== 'results' && kind !== 'medicines') fields.kind = 'invalid';
  if (before !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(before)) fields.before = 'invalid';
  for (const key of ctx.query.keys()) if (key !== 'kind' && key !== 'before') fields[key] = 'unknown';
  if (Object.keys(fields).length) throw new HttpError(422, 'validation', fields);
  const entries = await recordsPage(ctx.env.DB, scoped(ctx), kind as RecordKind, before);
  const last = entries.at(-1);
  return json(200, {
    kind,
    entries: entries.map((entry) => ({ ...entry, created_at: iso(entry.created_at as number) })),
    next: entries.length === PAGE && last ? last.id : null,
  });
}

/**
 * The day a mark or an undo is for: today. The page sends the day it shows as `dose_on`, and one
 * that isn't the server's today (a page left open past Manila's midnight, or a phone's clock that's
 * off) is refused with 409 `day_changed`, writing nothing (G2-10): the page reloads, and never marks
 * a day the patient didn't see. With no `dose_on`, as a page from before it sends, today.
 */
function doseDay(ctx: Ctx): string {
  const fields = new Fields(ctx.body, ['dose_on']);
  const doseOn = fields.date('dose_on', { optional: true });
  fields.done();
  const day = today(ctx);
  if (doseOn !== undefined && doseOn !== day) throw new HttpError(409, 'day_changed');
  return day;
}

/** PUT /care/doses/{timeId}: marks today's dose (plan 5.3). 409 if it's marked, or for another day; 404 if it isn't the caller's or due today. */
export async function putDose(ctx: Ctx): Promise<Response> {
  const day = doseDay(ctx);
  const takenAt = await takeDose(ctx.env.DB, scoped(ctx), param(ctx, 'timeId'), day, ctx.now);
  return json(200, { taken_at: iso(takenAt) });
}

/** DELETE /care/doses/{timeId}: undoes today's mark (plan 5.3); 409 for another day, as PUT. */
export async function deleteDose(ctx: Ctx): Promise<Response> {
  const day = doseDay(ctx);
  await undoDose(ctx.env.DB, scoped(ctx), param(ctx, 'timeId'), day, ctx.now);
  return empty(204);
}

/** POST /care/medicines (plan 5.3; decision 4: patients add their own). starts_on is today unless given (B5). */
export async function postMedicine(ctx: Ctx): Promise<Response> {
  const day = today(ctx);
  const id = await addMedicine(ctx.env.DB, scoped(ctx), by(ctx), medicineFields(ctx, day), day, ctx.now);
  return json(201, { id });
}

/** A new medicine's fields, as the patient's and a health worker's routes take them (5.3). */
export function medicineFields(ctx: Ctx, day: string): NewMedicine {
  const fields = new Fields(ctx.body, ['name', 'amount', 'note', 'times', 'starts_on']);
  const name = fields.line('name', 80);
  const amount = fields.line('amount', 60, { optional: true });
  const note = fields.line('note', 120, { optional: true });
  const startsOn = fields.date('starts_on', { optional: true }) ?? day;
  notBefore(fields, 'starts_on', startsOn, day);
  const times = ctx.body.times;
  if (!Array.isArray(times) || times.length < 1 || times.length > 6 || new Set(times).size !== times.length || !times.every((time) => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time))) {
    fields.errors.times = times === undefined ? 'required' : 'invalid';
  }
  fields.done();
  return { name: name as string, amount: amount ?? null, note: note ?? null, times: times as string[], startsOn };
}

/** POST /care/medicines/{id}/end: ends a medicine the patient entered, today or later (plan 5.3; D2's "Remove"). */
export async function postMedicineEnd(ctx: Ctx): Promise<Response> {
  const endsOn = endFields(ctx, today(ctx));
  await endMedicine(ctx.env.DB, scoped(ctx), by(ctx), param(ctx, 'id'), endsOn, ctx.now);
  return json(200, { id: param(ctx, 'id'), ends_on: endsOn });
}

/** A medicine's end: today or later, never back-dated (3.2). */
export function endFields(ctx: Ctx, day: string): string {
  const fields = new Fields(ctx.body, ['ends_on']);
  const endsOn = fields.date('ends_on');
  notBefore(fields, 'ends_on', endsOn, day);
  fields.done();
  return endsOn as string;
}

/** The stages a patient may set: all but Treatment completed, which only a health worker records (MC26). */
const PATIENT_STAGES = STAGES.filter((stage) => stage !== 'done');

/**
 * POST /care/stage: from today (plan 5.3; decision 4, D4: patients may change their own). A
 * patient's "done" is refused as a stage they can't choose, 422 `stage: invalid` (MC26); a health
 * worker sets it through POST /worker/patients/{pid}/stage. While "done" is in force, any change
 * is refused, 409 `treatment_completed` (MC37): only a health worker moves the patient off it.
 */
export async function postStage(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['stage']);
  const stage = fields.oneOf('stage', PATIENT_STAGES);
  fields.done();
  const day = today(ctx);
  await setStage(ctx.env.DB, scoped(ctx), by(ctx), stage as (typeof STAGES)[number], day, ctx.now);
  return json(201, { stage, effective_on: day });
}

/** POST /care/consultations (plan 5.3). A past date is fine: it records an event (3.2). */
export async function postConsultation(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['seen_on', 'place', 'seen_by', 'notes', 'next_visit_on']);
  const seenOn = fields.date('seen_on');
  const place = fields.line('place', 120, { optional: true });
  const seenBy = fields.line('seen_by', 80, { optional: true });
  const notes = fields.text('notes', 2000);
  const nextVisitOn = fields.date('next_visit_on', { optional: true });
  fields.done();
  const id = await addConsultation(ctx.env.DB, scoped(ctx), by(ctx), { seenOn: seenOn as string, place: place ?? null, seenBy: seenBy ?? null, notes: notes as string, nextVisitOn: nextVisitOn ?? null }, ctx.now);
  return json(201, { id });
}

/** POST /care/results (plan 5.3): as written on the result (0004). */
export async function postResult(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['result_on', 'kind', 'text']);
  const resultOn = fields.date('result_on');
  const kind = fields.oneOf('kind', RESULT_KINDS);
  const text = fields.text('text', 500);
  fields.done();
  const id = await addResult(ctx.env.DB, scoped(ctx), by(ctx), { resultOn: resultOn as string, kind: kind as (typeof RESULT_KINDS)[number], text: text as string }, ctx.now);
  return json(201, { id });
}

/** POST /care/{consultations|results|questions}/{id}/retract: only the author (plan 5.3). Not audited (B9, agreed). */
const retractOf =
  (table: Retractable) =>
  async (ctx: Ctx): Promise<Response> => {
    new Fields(ctx.body, []).done();
    await retract(ctx.env.DB, scoped(ctx), by(ctx), table, param(ctx, 'id'), ctx.now);
    return json(200, { id: param(ctx, 'id'), retracted: true });
  };
export const postConsultationRetract = retractOf('consultations');
export const postResultRetract = retractOf('results');
export const postQuestionRetract = retractOf('questions');

/** PUT /care/next-visit: { on, place, place_id }, or { on: null } to clear it (plan 5.3; B8). */
export async function putNextVisit(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['on', 'place', 'place_id']);
  if (ctx.body.on === null) {
    fields.done();
    if (Object.keys(ctx.body).some((key) => key !== 'on')) throw new HttpError(422, 'validation', { place: 'unknown' });
    await setNextVisit(ctx.env.DB, scoped(ctx), null, ctx.now);
    return json(200, { next_visit: null });
  }
  const on = fields.date('on');
  notBefore(fields, 'on', on, today(ctx));
  const place = fields.line('place', 120, { optional: true });
  const placeId = fields.placeId('place_id', { optional: true });
  fields.done();
  await setNextVisit(ctx.env.DB, scoped(ctx), { on: on as string, place: place ?? null, placeId: placeId ?? null }, ctx.now);
  return json(200, { next_visit: { on, place: place ?? null, place_id: placeId ?? null } });
}

/** POST /care/feelings: always about today; 'fine' only alone (plan 5.3). Answers whether it's flagged, worked out now (0005). */
export async function postFeeling(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['items', 'note']);
  const items = fields.codes('items', FEELINGS, 1, FEELINGS.length);
  const note = fields.text('note', 500, { optional: true });
  if (items && items.includes('fine') && items.length > 1) fields.errors.items = 'fine_alone';
  fields.done();
  const ordered = [...(items as Feeling[])].sort((a, b) => FEELINGS.indexOf(a) - FEELINGS.indexOf(b));
  const id = await addFeeling(ctx.env.DB, scoped(ctx), { items: ordered, note: note ?? null, listVersion: LIST_VERSION }, today(ctx), ctx.now);
  return json(201, { id, flagged: flagged(ordered) });
}

/** POST /care/missed-reasons: 422 unless missed_on is a missed day in the last 7 (plan 5.3). */
export async function postMissedReason(ctx: Ctx): Promise<Response> {
  const day = today(ctx);
  const fields = new Fields(ctx.body, ['missed_on', 'reason']);
  const missedOn = fields.date('missed_on');
  const reason = fields.oneOf('reason', MISSED_REASONS);
  fields.done();
  const scope = scoped(ctx);
  const { history } = await historyRows(ctx.env.DB, scope, windowStart(day), day);
  if (!canExplain(history.stages, history.times, history.marks, missedOn as string, day)) throw new HttpError(422, 'validation', { missed_on: 'not_missed' });
  await addMissedReason(ctx.env.DB, scope, missedOn as string, reason as (typeof MISSED_REASONS)[number], ctx.now);
  return json(201, { missed_on: missedOn, reason });
}

/** POST /care/weights: today's, 2 to 300 kg, one decimal at most, never rounded (plan 5.3; B4). */
export async function postWeight(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['kg']);
  const tenths = fields.tenths('kg', 2, 300);
  fields.done();
  const day = today(ctx);
  await addWeight(ctx.env.DB, scoped(ctx), tenths as number, 'patient', day, ctx.now);
  return json(201, { weighed_on: day, kg: kg(tenths as number) });
}

/** POST /care/questions (plan 5.3). */
export async function postQuestion(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['text']);
  const text = fields.text('text', 500);
  fields.done();
  const id = await addQuestion(ctx.env.DB, scoped(ctx), text as string, ctx.now);
  return json(201, { id });
}

/** PUT /care/household: counts only; under_5 over the total is refused, never lowered (plan 5.3; 0005). */
export async function putHousehold(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['total', 'under_5', 'checked']);
  const total = fields.int('total', 0, 40);
  const under5 = fields.int('under_5', 0, 40);
  const checked = fields.oneOf('checked', HOUSEHOLD_CHECKED);
  if (total !== undefined && under5 !== undefined && under5 > total) fields.errors.under_5 = 'more_than_total';
  fields.done();
  await setHousehold(ctx.env.DB, scoped(ctx), { total: total as number, under5: under5 as number, checked: checked as (typeof HOUSEHOLD_CHECKED)[number] }, ctx.now);
  return json(200, { total, under_5: under5, checked });
}
