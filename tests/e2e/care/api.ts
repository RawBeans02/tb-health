// A stand-in for My care's API in the browser tests (the plan's C10): every /api/v1 request is
// answered here from synthetic data, at the browser context, so requests a service worker passes
// on are answered too. Made-up names and numbers only (CLAUDE.md "Health data"). The shapes are
// worker/routes/*.ts's; tests/api/ checks the real Worker gives them.
import type { BrowserContext, Route } from '@playwright/test';

export const TODAY = '2026-11-23';
export const PIN = '135790';

export interface Me {
  id: string;
  role: 'patient' | 'worker' | 'admin';
  display_name: string;
  lang: 'en' | 'fil';
  consent: { version: string; agreed_at: string } | null;
  verified?: boolean;
  /** A health worker's status (DB17). */
  suspended?: boolean;
}

export const PATIENT: Me = { id: 'synthetic-patient-1', role: 'patient', display_name: 'Sample Patient', lang: 'en', consent: { version: 'care-draft-1', agreed_at: '2026-11-01T01:00:00.000Z' } };
export const WORKER: Me = { id: 'synthetic-worker-1', role: 'worker', display_name: 'Sample Worker', lang: 'en', consent: null, verified: true };
export const ADMIN: Me = { id: 'synthetic-admin-1', role: 'admin', display_name: 'Sample Admin', lang: 'en', consent: null };

/** A record with one of everything: a dose due today, a stage, a next visit, weights, a question. */
export function sampleRecord() {
  return {
    today: TODAY,
    stage: 'intensive',
    treatment_start_on: '2026-10-01',
    planned_months: 6,
    progress: { day: 54, total: 180, month: 2, months: 6, pct: 30 },
    doses: [{ time_id: 'synthetic-time-1', medicine_id: 'synthetic-med-1', name: 'Sample tablet', amount: '1 tablet', note: null, time: '06:00', taken_at: null as string | null }],
    next_visit: { on: '2026-12-01', place: 'Sample health center', place_id: null },
    feeling_today: null as null | { id: string; feel_on: string; items: string[]; note: string | null; recorded_at: string; flagged: boolean },
    feeling_last: { feel_on: '2026-11-20', items: ['fine'], note: null },
    missed_without_reason: { missed_on: '2026-11-21' } as null | { missed_on: string },
    weights: [
      { weighed_on: '2026-11-22', kg: 54.1 },
      { weighed_on: '2026-11-08', kg: 53.2 },
    ],
    weight_first: { weighed_on: '2026-10-01', kg: 52.5 },
    questions: [{ id: 'synthetic-q-1', text: 'Sample question?', asked_at: '2026-11-20T02:00:00.000Z', answer: null as string | null, answered_by_name: null as string | null, answered_at: null as string | null }],
    household: null as null | { total: number; under_5: number; checked: string },
    // One live share (phase D): a made-up health worker at a facility from the sample list.
    shares: [{ id: 'synthetic-share-1', display_name: 'Sample Nurse', facility_id: 'bangued-rural-health-unit-abra' as string | null, since: '2026-11-10T02:00:00.000Z' }],
  };
}

export type SampleRecord = ReturnType<typeof sampleRecord>;

/** A made-up health worker's code that the share routes know (POST /care/shares/preview, /care/shares). */
export const SHARE_CODE = 'TBPH-9QWE-RTY3';
/** The one-time codes POST /care/patient-code hands out, in turn. */
export const PATIENT_CODES = ['TBPH-K7QM-3XRA', 'TBPH-5NZP-8HTC'];

/** Who SHARE_CODE names. */
export const SHARE_WORKER = { display_name: 'Sample Midwife', facility_id: 'bangued-rural-health-unit-abra' };

/** A health worker's list (GET /worker/patients): three made-up patients, as the Worker orders them. */
export function sampleList() {
  const reasons = (over: Record<string, unknown> = {}) => ({ missed: [], missed_open: false, flags: [], complaints: [], last_check_in: null, ...over });
  return {
    today: TODAY,
    counts: { all: 3, check: 1, feel: 2, ok: 1 },
    patients: [
      {
        id: 'synthetic-patient-a',
        display_name: 'Sample Ana',
        stage: 'continuation',
        month: { month: 3, months: 6 },
        days: ['taken', 'taken', 'missed', 'taken', 'taken', 'missed', 'today'],
        complete: 4,
        counted: 6,
        status: 'check',
        open: true,
        reasons: reasons({ missed: ['2026-11-19', '2026-11-22'], missed_open: true, flags: [{ item: 'yellow', on: TODAY, at: '2026-11-23T01:00:00.000Z', open: true }], complaints: ['yellow'] }),
      },
      { id: 'synthetic-patient-b', display_name: 'Sample Ben', stage: 'intensive', month: { month: 1, months: 6 }, days: ['taken', 'taken', 'taken', 'taken', 'taken', 'taken', 'today'], complete: 6, counted: 6, status: 'ok', open: false, reasons: reasons() },
      { id: 'synthetic-patient-c', display_name: 'Sample Cora', stage: 'testing', month: null, days: ['none', 'none', 'none', 'none', 'none', 'none', 'none'], complete: 0, counted: 0, status: 'new', open: false, reasons: reasons({ complaints: ['nausea'] }) },
    ],
  };
}

/** A made-up worker's own code (GET /worker), and a patient's one-time code that redeems to NEW_PATIENT. */
export const WORKER_CODE = 'TBPH-7KXM-4RPW';
export const PATIENT_CODE = 'TBPH-H3NQ-8VZD';

/** The patient PATIENT_CODE adds to the list (POST /worker/patients). */
export const NEW_PATIENT = { id: 'synthetic-patient-d', display_name: 'Sample Dina', stage: 'screening', month: null, days: ['none', 'none', 'none', 'none', 'none', 'none', 'none'], complete: 0, counted: 0, status: 'new', open: false, reasons: { missed: [] as string[], missed_open: false, flags: [] as { item: string; on: string; at: string; open: boolean }[], complaints: [] as string[], last_check_in: null } };

/** One patient's record (GET /worker/patients/{pid}), as the Worker answers it. */
export function samplePatient(id: string) {
  const row = [...sampleList().patients, NEW_PATIENT].find((p) => p.id === id);
  if (!row) return null;
  return {
    id,
    display_name: row.display_name,
    updated_at: '2026-11-23T00:30:00.000Z',
    today: TODAY,
    stage: row.stage,
    progress: row.month ? { day: (row.month.month - 1) * 30 + 5, total: 180, month: row.month.month, months: 6, pct: Math.round((((row.month.month - 1) * 30 + 5) / 180) * 100) } : null,
    status: row.status,
    open: row.open,
    reasons: row.reasons,
    days: [...Array(7).fill('taken'), ...row.days],
    summary: { full: 7 + row.complete, missed: row.counted - row.complete, counted: 7 + row.counted },
    today_doses: row.counted ? 'open' : 'none',
    feelings: row.reasons.complaints.length ? [{ feel_on: TODAY, items: row.reasons.complaints, note: 'Sample record fixture' }] : [],
    missed: row.reasons.missed.map((date) => ({ missed_on: date, reason: date === '2026-11-22' ? 'forgot' : null })),
    check_ins: id === 'synthetic-patient-b' ? [{ id: 'synthetic-checkin-1', how: 'call', agreed: 'Sample record fixture agreed', contacted_at: '2026-11-21T02:00:00.000Z', worker_name: 'Sample Worker' }] : [],
    questions: [{ id: `synthetic-question-${id}`, text: 'Sample record fixture question', asked_at: '2026-11-22T01:00:00.000Z', answer: null, answered_by_name: null, answered_at: null }],
    results: [],
    consultations: [{ id: 'synthetic-visit-1', seen_on: '2026-11-03', place: 'Sample health center', seen_by: 'Sample nurse', notes: 'Sample notes.', next_visit_on: '2026-12-01', author_role: 'patient' }],
    medicines: row.counted ? [{ id: 'synthetic-med-1', name: 'Sample tablet', amount: '1 tablet', note: null, entered_by_role: 'patient', times: ['06:00'] }] : [],
    weights: [{ weighed_on: '2026-11-20', kg: 51.5 }],
    weight_first: { weighed_on: '2026-10-01', kg: 50 },
    household: null,
  };
}

/**
 * What the real Worker keeps across browsers, for tests that open more than one context: how many
 * times each user has logged out everywhere. A context whose session started before the last one
 * has lost it, as POST /auth/logout-all ends every session (worker/routes/auth.ts).
 */
export interface Server {
  endedAll: Map<string, number>;
}

export const newServer = (): Server => ({ endedAll: new Map() });

export interface Stub {
  me: Me | null;
  /** Shared with other contexts' stubs when a test passes one (stubApi's third argument). */
  server: Server;
  /** The server's count of log-outs everywhere for `me` when this context's session started. */
  since: number;
  record: SampleRecord;
  /** Every write the page made: method, path, body. */
  writes: { method: string; path: string; body: unknown }[];
  /** Paths to answer with this status instead (e.g. 503 for /care); a key may name the method too ("POST /worker/patients"). */
  fail: Map<string, number>;
  /** Paths to answer with this status, body and headers instead (e.g. 409 phone_taken for /auth/signup); keyed as `fail`. */
  reply: Map<string, { status: number; body: unknown; headers?: Record<string, string> }>;
  /** Paths whose answer waits this many milliseconds; keyed as `fail`. */
  delay: Map<string, number>;
  /** How many patient codes the page has asked for, and how long each one lasts. */
  codes: number;
  codeLife: number;
  /** Who the right PIN signs in as: a patient unless a test says otherwise. */
  loginAs: Me;
  /** GET /worker/patients for a verified, active health worker (phase D): no patients unless a test says otherwise. */
  patients: { patients: { id: string }[] } & Record<string, unknown>;
  /** GET /care/records's entries by kind: this stub's own copy of the defaults, for a test to change. */
  entries: { [kind: string]: unknown[] };
  /** The ids of entries taken back (plan 5.3's retract): a second retract of one is 409. */
  retracted: Set<string>;
  /** Notes put first in every shared record's consultations (GET /worker/patients/{pid}): none unless a test adds them. */
  notes: { id: string; seen_on: string; place: string | null; seen_by: string | null; notes: string; next_visit_on: string | null; mine: boolean }[];
}

const json = (route: Route, status: number, body?: unknown) =>
  route.fulfill({ status, contentType: 'application/json; charset=utf-8', headers: { 'Cache-Control': 'no-store' }, body: body === undefined ? '' : JSON.stringify(body) });
const error = (route: Route, status: number, code: string) => json(route, status, { error: { code } });

/** The month's days up to today: the 21st missed, every other day with a dose taken. */
function month(m: string) {
  const [y, mo] = m.split('-').map(Number);
  const count = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => {
    const date = `${m}-${String(i + 1).padStart(2, '0')}`;
    const state = date > TODAY || date < '2026-10-01' ? 'none' : date === TODAY ? 'today' : date === '2026-11-21' ? 'missed' : 'taken';
    return { date, due: state === 'none' ? 0 : 1, taken: state === 'taken' ? 1 : 0, state };
  });
}

const ENTRIES: { [kind: string]: unknown[] } = {
  visits: [{ id: 'synthetic-visit-1', seen_on: '2026-11-03', place: 'Sample health center', seen_by: 'Sample nurse', notes: 'Sample notes.', next_visit_on: '2026-12-01', author_role: 'patient', created_at: '2026-11-03T02:00:00.000Z' }],
  results: [{ id: 'synthetic-result-1', result_on: '2026-10-02', kind: 'xpert', text: 'Sample result.', author_role: 'patient', created_at: '2026-10-02T02:00:00.000Z' }],
  medicines: [
    { id: 'synthetic-med-1', name: 'Sample tablet', amount: '1 tablet', note: null, starts_on: '2026-10-01', ends_on: null, entered_by_role: 'patient', created_at: '2026-10-01T02:00:00.000Z', times: ['06:00'] },
  ],
};

/** Answers /api/v1 for the whole context. Start signed in as `me`, or signed out with null. */
export async function stubApi(context: BrowserContext, me: Me | null = PATIENT, server: Server = newServer()): Promise<Stub> {
  const ended = (who: Me | null) => (who ? (server.endedAll.get(who.id) ?? 0) : 0);
  const stub: Stub = { me, server, since: ended(me), record: sampleRecord(), writes: [], fail: new Map(), reply: new Map(), delay: new Map(), codes: 0, codeLife: 600_000, loginAs: PATIENT, patients: { today: TODAY, counts: { all: 0, check: 0, feel: 0, ok: 0 }, patients: [] }, entries: structuredClone(ENTRIES), retracted: new Set(), notes: [] };
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = request.method();
    const body = request.postData() ? JSON.parse(request.postData() as string) : undefined;
    if (method !== 'GET') stub.writes.push({ method, path, body });
    const keyed = <T,>(map: Map<string, T>) => map.get(`${method} ${path}`) ?? map.get(path);
    const wait = keyed(stub.delay);
    if (wait) await new Promise((done) => setTimeout(done, wait));
    const failing = keyed(stub.fail);
    if (failing) return error(route, failing, failing >= 500 ? 'unavailable' : 'refused');
    const reply = keyed(stub.reply);
    if (reply) return route.fulfill({ status: reply.status, contentType: 'application/json; charset=utf-8', headers: { 'Cache-Control': 'no-store', ...reply.headers }, body: JSON.stringify(reply.body) });

    if (path === '/auth/code') return json(route, 202);
    if (path === '/auth/signup') {
      stub.me = { ...(body.role === 'worker' ? { ...WORKER, verified: false } : PATIENT), display_name: body.display_name };
      stub.since = ended(stub.me);
      return json(route, 201, stub.me);
    }
    if (path === '/auth/login') {
      if (body?.pin !== PIN) return error(route, 401, 'invalid_login');
      stub.me = stub.loginAs;
      stub.since = ended(stub.me);
      return json(route, 200, { ...stub.loginAs, wrong_pin_tries: 0 });
    }
    // A log-out everywhere, from any context, has ended this one's session too.
    if (ended(stub.me) > stub.since) stub.me = null;
    if (path === '/auth/logout') {
      if (!stub.me) return error(route, 401, 'no_session');
      stub.me = null;
      return json(route, 204);
    }
    if (!stub.me) return error(route, 401, 'no_session');
    // Log out everywhere (MC17): the PIN, then every session of the account ends, in every context.
    if (path === '/auth/logout-all' && method === 'POST') {
      if (body?.pin !== PIN) return error(route, 401, 'invalid_pin');
      server.endedAll.set(stub.me.id, ended(stub.me) + 1);
      stub.me = null;
      return json(route, 204);
    }
    if (path === '/me') return json(route, 200, stub.me);
    // Phase E (worker/routes/privacy.ts): the export and the deletion, each with the PIN again (review TB-R17).
    if (path === '/me/export' && method === 'POST') {
      if (body?.pin !== PIN) return error(route, 401, 'invalid_pin');
      return json(route, 200, { format: 'tb-ph-my-care', version: 1, exported_at: '2026-11-23T02:00:00.000Z', account: { id: stub.me.id, role: stub.me.role, display_name: stub.me.display_name }, consents: [] });
    }
    if (path === '/me/delete' && method === 'POST') {
      if (body?.pin !== PIN) return error(route, 401, 'invalid_pin');
      stub.me = null;
      return json(route, 204);
    }
    // A health worker's routes (worker/routes/patients.ts): WORKER's refusals, as worker/access.ts gives them.
    if (path === '/worker' || path.startsWith('/worker/')) {
      if (stub.me.role !== 'worker') return error(route, 403, 'wrong_role');
      // GET /worker answers anyone who is a worker; the code only once verified (T5).
      if (path === '/worker' && method === 'GET') return json(route, 200, { verified: !!stub.me.verified, suspended: !!stub.me.suspended, ...(stub.me.verified ? { share_code: WORKER_CODE } : {}) });
      // A patient's record and its writes (SHARED): 404 for every other failure, a worker not
      // verified or suspended included (DB1), and for anyone not in the list.
      const shared = /^\/worker\/patients\/([\w-]+)(\/.*)?$/.exec(path);
      if (shared) {
        const listed = stub.patients.patients.some((p) => p.id === shared[1]) && stub.me.verified && !stub.me.suspended;
        const record = samplePatient(shared[1]!);
        if (!listed || !record) return error(route, 404, 'not_found');
        const rest = shared[2] ?? '';
        // A note is a health worker's consultation (MC37's author_role).
        if (rest === '' && method === 'GET') return json(route, 200, { ...record, consultations: [...stub.notes.filter((n) => !stub.retracted.has(n.id)).map((n) => ({ author_role: 'worker', ...n })), ...record.consultations] });
        if (rest === '/notes' && method === 'POST') return json(route, 201, { id: 'synthetic-visit-new' });
        // The health worker's own note only (T15), once; any other id is 404, as worker/db/care.ts's retract.
        const note = /^\/notes\/([\w-]+)\/retract$/.exec(rest);
        if (note && method === 'POST') {
          const id = note[1]!;
          if (stub.retracted.has(id)) return error(route, 409, 'already_retracted');
          if (!stub.notes.some((n) => n.id === id && n.mine)) return error(route, 404, 'not_found');
          stub.retracted.add(id);
          return json(route, 200, { id, retracted: true });
        }
        if (rest === '/stage' && method === 'POST') return json(route, 201, { stage: body?.stage, effective_on: TODAY });
        if (rest === '/check-ins' && method === 'POST') return json(route, 201, { id: 'synthetic-checkin-new', status: 'ok', open: false, reasons: record.reasons });
        if (/^\/questions\/[\w-]+\/answer$/.test(rest) && method === 'POST') return json(route, 200, { id: rest.split('/')[2], answer: body?.answer, answered_by_name: stub.me.display_name, answered_at: `${TODAY}T03:00:00.000Z` });
        return error(route, 404, 'not_found');
      }
      if (stub.me.suspended) return error(route, 403, 'suspended');
      if (!stub.me.verified) return error(route, 403, 'not_verified');
      if (path === '/worker/patients' && method === 'GET') return json(route, 200, stub.patients);
      if (path === '/worker/patients' && method === 'POST') {
        // The Worker reads a code as readCode does (worker/crypto.ts): case, spaces and dashes aside.
        const typed = String(body?.patient_code ?? '').toUpperCase().replace(/[ -]/g, '');
        if (typed !== PATIENT_CODE.replace(/-/g, '')) return error(route, 404, 'not_found');
        stub.patients = { ...stub.patients, patients: [...stub.patients.patients, NEW_PATIENT] };
        return json(route, 201, { patient_id: NEW_PATIENT.id });
      }
      return error(route, 404, 'not_found');
    }
    if (stub.me.role !== 'patient') return error(route, 403, 'wrong_role');

    const r = stub.record;
    if (path === '/care' && method === 'GET') return json(route, 200, r);
    // Sharing (worker/routes/sharing.ts): a code read as readCode reads it; 404 for any other.
    const named = () => String(body?.worker_code ?? '').toUpperCase().replace(/[ -]/g, '') === SHARE_CODE.replace(/-/g, '');
    if (path === '/care/shares/preview' && method === 'POST') return named() ? json(route, 200, SHARE_WORKER) : error(route, 404, 'not_found');
    if (path === '/care/shares' && method === 'POST') {
      if (!named()) return error(route, 404, 'not_found');
      const made = { id: 'synthetic-share-2', ...SHARE_WORKER, since: `${TODAY}T03:00:00.000Z` };
      r.shares = [made, ...r.shares.filter((s) => s.id !== made.id)];
      return json(route, 201, made);
    }
    // My QR code (POST /care/patient-code): a new made-up code each time, for `codeLife` ms.
    if (path === '/care/patient-code' && method === 'POST') {
      stub.codes += 1;
      return json(route, 201, { code: PATIENT_CODES[(stub.codes - 1) % PATIENT_CODES.length], expires_at: new Date(Date.now() + stub.codeLife).toISOString() });
    }
    const share = /^\/care\/shares\/([\w-]+)$/.exec(path);
    if (share && method === 'DELETE') {
      if (!r.shares.some((s) => s.id === share[1])) return error(route, 404, 'not_found');
      r.shares = r.shares.filter((s) => s.id !== share[1]);
      return json(route, 204);
    }
    if (path === '/care/month') return json(route, 200, { month: url.searchParams.get('m'), today: TODAY, treatment_start_on: r.treatment_start_on, days: month(url.searchParams.get('m') ?? '') });
    if (path === '/care/records') return json(route, 200, { kind: url.searchParams.get('kind'), entries: stub.entries[url.searchParams.get('kind') ?? ''] ?? [], next: null });
    const dose = /^\/care\/doses\/([\w-]+)$/.exec(path);
    if (dose) {
      // A day that isn't the record's today is refused, and nothing is marked (worker/routes/care.ts doseDay; G2-10).
      if (body?.dose_on !== undefined && body.dose_on !== r.today) return error(route, 409, 'day_changed');
      const d = r.doses.find((x) => x.time_id === dose[1]);
      if (!d) return error(route, 404, 'not_found');
      d.taken_at = method === 'PUT' ? '2026-11-22T22:05:00.000Z' : null;
      return method === 'PUT' ? json(route, 200, { taken_at: d.taken_at }) : json(route, 204);
    }
    if (path === '/care/feelings') {
      r.feeling_today = { id: 'synthetic-feel-1', feel_on: TODAY, items: body.items, note: body.note ?? null, recorded_at: '2026-11-23T01:00:00.000Z', flagged: body.items.some((i: string) => i === 'yellow' || i === 'vision') };
      return json(route, 201, { id: 'synthetic-feel-1', flagged: r.feeling_today.flagged });
    }
    if (path === '/care/missed-reasons') {
      r.missed_without_reason = null;
      return json(route, 201, { id: 'synthetic-reason-1' });
    }
    if (path === '/care/weights') {
      r.weights.unshift({ weighed_on: TODAY, kg: body.kg });
      return json(route, 201, { id: 'synthetic-weight-1' });
    }
    if (path === '/care/household') {
      r.household = body;
      return json(route, 200, body);
    }
    if (path === '/care/stage') {
      // Treatment completed is a health worker's to set (worker/routes/care.ts postStage; MC26), and
      // while it's in force the patient's change is refused (worker/db/care.ts setStage; MC37).
      if (body?.stage === 'done') return json(route, 422, { error: { code: 'validation', fields: { stage: 'invalid' } } });
      if (r.stage === 'done') return error(route, 409, 'treatment_completed');
      r.stage = body.stage;
      return json(route, 201, { id: 'synthetic-stage-1' });
    }
    // Correcting an entry (plan 5.3, MC20), as worker/db/care.ts's retract answers: the patient's own
    // visit or result, or a question with no answer, leaves the record; a second time is 409, and a
    // health worker's entry or an unknown id is 404.
    const retract = /^\/care\/(consultations|results|questions)\/([\w-]+)\/retract$/.exec(path);
    if (retract && method === 'POST') {
      const [, table, id] = retract as unknown as [string, string, string];
      if (stub.retracted.has(id)) return error(route, 409, 'already_retracted');
      if (table === 'questions') {
        const question = r.questions.find((q) => q.id === id);
        if (!question) return error(route, 404, 'not_found');
        if (question.answer !== null) return error(route, 409, 'already_answered');
        r.questions = r.questions.filter((q) => q.id !== id);
      } else {
        const kind = table === 'consultations' ? 'visits' : 'results';
        const entries = (stub.entries[kind] ?? []) as { id: string; author_role: string }[];
        if (!entries.some((e) => e.id === id && e.author_role === 'patient')) return error(route, 404, 'not_found');
        stub.entries[kind] = entries.filter((e) => e.id !== id);
      }
      stub.retracted.add(id);
      return json(route, 200, { id, retracted: true });
    }
    if (method === 'POST') return json(route, 201, { id: 'synthetic-entry-1' });
    return error(route, 404, 'not_found');
  });
  return stub;
}
