// My patients' text, worked out from the API's answers (design/v8/Doctor.dc.html, "DR"; phase D's
// D8): the list's rows, the why line, the chips' filter and the record's groups. Pure, so the unit
// tests (tests/unit/care-patients.test.ts) check them without a browser. The "needs a check-in"
// status and its reasons are the server's (worker/rule.ts, MY-CARE-PLAN 4.1); nothing here works
// them out, it only words them.
import { fill } from '../../content/types.ts';
import type { Lang } from '../i18n.ts';
import { fmtDate, fmtTime, manilaDate, weightChange } from './format.ts';

export type Status = 'check' | 'ok' | 'new' | 'done';
export type Filter = 'all' | 'check' | 'feel' | 'ok';
export type DayState = 'taken' | 'missed' | 'today' | 'none';
/** Who added an entry (the Worker's author_role and entered_by_role). */
export type Role = 'patient' | 'worker';

/** The rule's reasons as the API sends them (worker/routes/patients.ts reasonsOf). */
export interface Reasons {
  missed: string[];
  /** Whether the missed days hold the rule open (G2-9). */
  missed_open: boolean;
  /** Each flagged complaint that counts; `open` while no check-in came after it (G2-9). */
  flags: { item: string; on: string; at: string | null; open: boolean }[];
  complaints: string[];
  last_check_in: string | null;
}

/** One row of GET /worker/patients. */
export interface ListPatient {
  id: string;
  display_name: string;
  stage: string | null;
  month: { month: number; months: number } | null;
  days: DayState[];
  complete: number;
  counted: number;
  status: Status;
  open: boolean;
  reasons: Reasons;
}

export interface PatientList {
  today: string;
  counts: Record<Filter, number>;
  patients: ListPatient[];
}

/** GET /worker/patients/{pid}. */
export interface PatientRecord {
  id: string;
  display_name: string;
  updated_at: string | null;
  today: string;
  stage: string | null;
  progress: { day: number; total: number; month: number; months: number; pct: number } | null;
  status: Status;
  open: boolean;
  reasons: Reasons;
  days: DayState[];
  summary: { full: number; missed: number; counted: number };
  today_doses: 'none' | 'done' | 'open';
  feelings: { feel_on: string; items: string[]; note: string | null }[];
  missed: { missed_on: string; reason: string | null }[];
  check_ins: { id: string; how: string; agreed: string; contacted_at: string; worker_name: string }[];
  questions: { id: string; text: string; asked_at: string; answer: string | null; answered_by_name: string | null; answered_at: string | null }[];
  results: { id: string; result_on: string; kind: string; text: string }[];
  /** `mine`: the health worker's own note, the one entry they can take back (T15). `author_role`: who added it (MC37). */
  consultations: { id: string; seen_on: string; place: string | null; seen_by: string | null; notes: string; next_visit_on: string | null; author_role: Role; mine?: boolean }[];
  /** `entered_by_role`: who added it (MC37). */
  medicines: { id: string; name: string; amount: string | null; note: string | null; entered_by_role: Role; times: string[] }[];
  weights: { weighed_on: string; kg: number }[];
  weight_first: { weighed_on: string; kg: number } | null;
  household: { total: number; under_5: number; checked: string } | null;
}

/** The words this file needs: myPatients' (src/content/patients.ts). */
export interface Words {
  monthOf: string;
  weekSum: string;
  noDoses: string;
  todayOpen: string;
  whyMissed: string;
  whyFeel: string;
  lastFollow: string;
  consult: string;
  nextLabel: string;
  qAsked: string;
  qWait: string;
  qAnsBy: string;
  noWhy: string;
  wtUp: string;
  wtDown: string;
  wtSame: string;
  homeText: string;
  gFeel: string;
  gMissed: string;
  gFollow: string;
  gQ: string;
  gMeds: string;
  gResults: string;
  gConsults: string;
  gWeight: string;
  gHome: string;
  byPatient: string;
  byHw: string;
}

/** The labels this file names things with: My care's and My patients' lists (src/content). */
export interface Labels {
  stages: Record<string, string>;
  kinds: Record<string, string>;
  feel: Record<string, string>;
  why: Record<string, string>;
  checked: Record<string, string>;
  how: Record<string, string>;
}

/** The list's dots (DR:82): "1" all taken, "0" a dose missed, "x" nothing due or today still open. */
export const dot = (state: DayState): '1' | '0' | 'x' => (state === 'taken' ? '1' : state === 'missed' ? '0' : 'x');

/**
 * A row's meta line (DR:307, :313): the stage, with the month in treatment, and weekSum. With no
 * day counted, todayOpen while today's doses are still open (the last of `days` is today, which the
 * count leaves out until it's done), as the record says it; noDoses when nothing is due at all.
 */
export function rowMeta(patient: ListPatient, t: Words, labels: Labels): { stage: string; week: string } {
  const stage = patient.stage ? labels.stages[patient.stage] ?? patient.stage : '';
  const month = patient.month ? fill(t.monthOf, { m: String(patient.month.month), t: String(patient.month.months) }) : '';
  const todayOpen = patient.days[patient.days.length - 1] === 'today';
  return {
    stage: [stage, month].filter(Boolean).join(', '),
    week: patient.counted ? fill(t.weekSum, { n: String(patient.complete), m: String(patient.counted) }) : todayOpen ? t.todayOpen : t.noDoses,
  };
}

/**
 * Why a patient needs a check-in (DR:304), whenever the API says it's open, whatever the status
 * (DB16): only the reasons the rule holds open (G2-9). The missed days in the rule's window when
 * they hold it open (`missed_open`), counting every one in the window, then the flagged complaints
 * no check-in has answered, joined with ". ". Empty when it isn't open.
 */
export function whyLine(open: boolean, reasons: Reasons, t: Words, labels: Labels): string {
  if (!open) return '';
  const flagged = [...new Set(reasons.flags.filter((flag) => flag.open).map((flag) => flag.item))];
  return [
    reasons.missed_open ? fill(t.whyMissed, { n: String(reasons.missed.length) }) : '',
    flagged.length ? fill(t.whyFeel, { x: flagged.map((item) => labels.feel[item] ?? item).join(', ') }) : '',
  ]
    .filter(Boolean)
    .join('. ');
}

/** The chips' filter (DR:305-306; DB19): "feel" is any complaint in 7 days, whatever the status. */
export function shown(patients: readonly ListPatient[], filter: Filter): ListPatient[] {
  if (filter === 'all') return [...patients];
  if (filter === 'feel') return patients.filter((patient) => patient.reasons.complaints.length > 0);
  return patients.filter((patient) => patient.status === filter);
}

/** The date of an instant in Manila, shown in the page's language (B16). */
const instantDate = (iso: string, lang: Lang): string => fmtDate(manilaDate(iso), lang);

/** The last check-in's line (DR:358): its date, how, and what was agreed. */
export function lastFollow(record: PatientRecord, t: Words, labels: Labels, lang: Lang): string {
  const last = record.check_ins[0];
  return last ? fill(t.lastFollow, { d: instantDate(last.contacted_at, lang), how: labels.how[last.how] ?? last.how, note: last.agreed }) : '';
}

export interface Group {
  title: string;
  /**
   * `by`: who added a medicine or a consultation (MC37), after `meta` on its line, so a note's
   * Remove is still described by `meta` and the title alone. `questionId` for an unanswered
   * question's Answer; `noteId` for the health worker's own note's Remove (MC20).
   */
  items: { meta: string; title: string; body: string; by?: string; questionId?: string; noteId?: string }[];
}

/** The record's groups, in DR:349's order: how they feel, missed doses, check-ins, questions, medicines, results, consultations, weight, household. */
export function groups(record: PatientRecord, t: Words, labels: Labels, lang: Lang): Group[] {
  const date = (iso: string) => fmtDate(iso, lang);
  const join = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(', ');
  const first = record.weight_first;
  const delta = (weight: { weighed_on: string; kg: number }) => {
    if (!first || (weight.weighed_on === first.weighed_on && weight.kg === first.kg)) return '';
    const change = weightChange(weight.kg, first.kg);
    return fill(change > 0 ? t.wtUp : change < 0 ? t.wtDown : t.wtSame, { n: Math.abs(change).toFixed(1), d: date(first.weighed_on) });
  };
  const home = record.household;
  // Only a role the Worker sent: no label is better than a wrong one.
  const by = (role: Role | undefined) => (role === 'patient' ? t.byPatient : role === 'worker' ? t.byHw : undefined);
  return [
    { title: t.gFeel, items: record.feelings.map((x) => ({ meta: date(x.feel_on), title: x.items.map((item) => labels.feel[item] ?? item).join(', '), body: x.note ?? '' })) },
    { title: t.gMissed, items: record.missed.map((x) => ({ meta: date(x.missed_on), title: x.reason ? labels.why[x.reason] ?? x.reason : t.noWhy, body: '' })) },
    { title: t.gFollow, items: record.check_ins.map((x) => ({ meta: join([instantDate(x.contacted_at, lang), labels.how[x.how] ?? x.how]), title: x.agreed, body: x.worker_name })) },
    {
      title: t.gQ,
      items: record.questions.map((q) => ({
        meta: join([fill(t.qAsked, { d: instantDate(q.asked_at, lang) }), q.answer && q.answered_at ? fill(t.qAnsBy, { d: instantDate(q.answered_at, lang) }) : t.qWait]),
        title: q.text,
        body: q.answer ?? '',
        ...(q.answer ? {} : { questionId: q.id }),
      })),
    },
    { title: t.gMeds, items: record.medicines.map((m) => ({ meta: m.times.map(fmtTime).join(', '), title: m.name, body: join([m.amount, m.note]), by: by(m.entered_by_role) })) },
    { title: t.gResults, items: record.results.map((r) => ({ meta: date(r.result_on), title: labels.kinds[r.kind] ?? r.kind, body: r.text })) },
    {
      title: t.gConsults,
      items: record.consultations.map((c) => ({
        meta: join([date(c.seen_on), c.place]),
        title: c.seen_by || t.consult,
        body: c.notes + (c.next_visit_on ? ` ${fill(t.nextLabel, { d: date(c.next_visit_on) })}` : ''),
        by: by(c.author_role),
        ...(c.mine ? { noteId: c.id } : {}),
      })),
    },
    { title: t.gWeight, items: record.weights.map((w) => ({ meta: date(w.weighed_on), title: `${w.kg.toFixed(1)} kg`, body: delta(w) })) },
    { title: t.gHome, items: home ? [{ meta: '', title: fill(t.homeText, { n: String(home.total), k: String(home.under_5), c: labels.checked[home.checked] ?? '' }), body: '' }] : [] },
  ];
}
