// The access matrix (MY-CARE-PLAN 8.3; 5.2, 5.5; T4, T5, T14; phase D's D6): every route of the
// API against every kind of caller, on the real schema, with one table of what each must get.
// The table and ROUTES must list the same routes. A caller the rule lets in must get past the
// router's checks (whatever the handler then says about the body); everyone else gets the
// router's refusal. SHARED is 404 for every health worker but the one with a live share (DB1),
// and 403 for patients and admins (DB2). The alpha's own routes answer production 404 for every
// caller, as an unknown path does (5.3). Made-up people only.
import { describe, expect, it } from 'vitest';
import type { PatientScope } from '../../../worker/access.ts';
import { makeApp } from '../../../worker/app.ts';
import { addPerson } from '../../../worker/db/people.ts';
import { addShare, stopShare } from '../../../worker/db/sharing.ts';
import { makeRouter } from '../../../worker/router.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import { fakeAccounts, fakeEnv, ORIGIN } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const ID = {
  A: 'madeUpPatientA0000000000000000001',
  B: 'madeUpPatientB0000000000000000002',
  C: 'madeUpPatientC0000000000000000003',
  SW: 'madeUpWorkerShared00000000000004',
  NW: 'madeUpWorkerNotShared00000000005',
  XW: 'madeUpWorkerStopped0000000000006',
  UW: 'madeUpWorkerUnverified0000000007',
  PW: 'madeUpWorkerSuspended00000000008',
  ADMIN: 'madeUpAdmin000000000000000000009',
} as const;
type Who = keyof typeof ID | 'anon';
const CALLERS: Who[] = ['anon', 'A', 'B', 'C', 'SW', 'NW', 'XW', 'UW', 'PW', 'ADMIN'];
const scope = (patientId: string) => ({ patientId }) as unknown as PatientScope;

/** The record's ids the paths use: A's own, and B's, for the mismatched-id checks. */
interface Ids {
  time: string;
  medicine: string;
  consultation: string;
  result: string;
  question: string;
  share: string;
  /** A note by SW, the health worker with the shares: the one entry SW can take back (T15). */
  note: string;
}

async function world() {
  const { db, raw } = sqlite();
  for (const [who, id] of Object.entries(ID)) {
    raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?)').run(id, 'account', `${id}@users.invalid`, 'x', 'x');
    if (who === 'ADMIN') raw.prepare("INSERT INTO profiles (user_id, role, display_name, lang, created_at, updated_at) VALUES (?, 'admin', 'Sample admin', 'en', 0, 0)").run(id);
    else if (who === 'C') raw.prepare("INSERT INTO profiles (user_id, role, display_name, lang, created_at, updated_at) VALUES (?, 'patient', 'Sample patient C', 'en', 0, 0)").run(id);
    else {
      const role = who.endsWith('W') ? 'worker' : 'patient';
      await addPerson(db, 0, 'r', { userId: id, role, displayName: `Sample ${who}`, lang: 'en', noticeVersion: 'care-draft-1', ...(role === 'worker' ? { facilityId: 'sample-facility' } : {}) });
    }
  }
  raw.prepare('UPDATE workers SET verified_at = 1 WHERE user_id IN (?, ?, ?, ?)').run(ID.SW, ID.NW, ID.XW, ID.PW);
  raw.prepare('UPDATE workers SET suspended_at = 2 WHERE user_id = ?').run(ID.PW);
  for (const worker of [ID.SW, ID.XW, ID.UW, ID.PW]) await addShare(db, scope(ID.A), worker, 1, 'r');
  await addShare(db, scope(ID.B), ID.SW, 1, 'r');
  await stopShare(db, scope(ID.A), { workerId: ID.XW }, { userId: ID.A, role: 'patient' }, 2, 'r');
  const ids = (patient: string, n: number): Ids => {
    const medicine = `madeUpMedicine${n}000000000000000000`;
    raw.prepare("INSERT INTO medicines (id, patient_id, name, starts_on, entered_by, entered_by_role, created_at) VALUES (?, ?, 'Sample tablet', '2026-11-01', ?, 'patient', 0)").run(medicine, patient, patient);
    raw.prepare('INSERT INTO medicine_times (id, medicine_id, time_of_day) VALUES (?, ?, ?)').run(`madeUpTime${n}`, medicine, '07:00');
    // The patient's own, as they write them: a retract's let-in path really retracts (T15).
    raw.prepare("INSERT INTO consultations (id, patient_id, seen_on, notes, author_id, author_role, created_at) VALUES (?, ?, '2026-11-01', 'Sample record fixture', ?, 'patient', 0)").run(`madeUpConsultation${n}`, patient, patient);
    raw.prepare("INSERT INTO results (id, patient_id, result_on, kind, text, author_id, author_role, created_at) VALUES (?, ?, '2026-11-01', 'xpert', 'Sample record fixture', ?, 'patient', 0)").run(`madeUpResult${n}`, patient, patient);
    raw.prepare("INSERT INTO questions (id, patient_id, text, asked_at) VALUES (?, ?, 'Sample record fixture', 0)").run(`madeUpQuestion${n}`, patient);
    raw.prepare("INSERT INTO consultations (id, patient_id, seen_on, notes, author_id, author_role, created_at) VALUES (?, ?, '2026-11-01', 'Sample record fixture', ?, 'worker', 0)").run(`madeUpNote${n}`, patient, ID.SW);
    const share = (raw.prepare('SELECT id FROM shares WHERE patient_id = ? AND worker_id = ? AND revoked_at IS NULL').get(patient, ID.SW) as { id: string }).id;
    return { time: `madeUpTime${n}`, medicine, consultation: `madeUpConsultation${n}`, result: `madeUpResult${n}`, question: `madeUpQuestion${n}`, share, note: `madeUpNote${n}` };
  };
  const a = ids(ID.A, 1);
  const b = ids(ID.B, 2);
  const env = fakeEnv({ DB: db });
  const call = async (who: Who, method: string, path: string, init: { origin?: string | null; body?: unknown } = {}) => {
    const accounts = () => ({ ...fakeAccounts(who === 'anon' ? null : ID[who]), checkPin: async () => false, endAll: async () => undefined });
    const headers: Record<string, string> = method === 'GET' ? {} : { 'Content-Type': 'application/json' };
    if (method !== 'GET' && init.origin !== null) headers['Origin'] = init.origin ?? ORIGIN;
    const response = await makeApp(ROUTES, accounts).fetch(new Request(`${ORIGIN}/api/v1${path}`, { method, headers, ...(method === 'GET' ? {} : { body: JSON.stringify(init.body ?? {}) }) }), env);
    const text = await response.text();
    return { status: response.status, code: (text ? JSON.parse(text) : null)?.error?.code as string | undefined };
  };
  return { call, a, b, db };
}

/** Each route with a path that uses A's ids (and A as {pid}); every write sends {} (the access check comes first). */
const PATHS: Record<string, (a: Ids) => string> = {
  health: () => '/health',
  auth_code: () => '/auth/code',
  auth_signup: () => '/auth/signup',
  auth_login: () => '/auth/login',
  auth_reset_pin: () => '/auth/reset-pin',
  auth_admin_setup: () => '/auth/admin-setup',
  auth_logout: () => '/auth/logout',
  auth_logout_all: () => '/auth/logout-all',
  me_get: () => '/me',
  me_patch: () => '/me',
  me_export: () => '/me/export',
  me_delete: () => '/me/delete',
  care_get: () => '/care',
  care_month: () => '/care/month?m=2026-11',
  care_records: () => '/care/records?kind=visits',
  care_dose_take: (a) => `/care/doses/${a.time}`,
  care_dose_undo: (a) => `/care/doses/${a.time}`,
  care_medicine_add: () => '/care/medicines',
  care_medicine_end: (a) => `/care/medicines/${a.medicine}/end`,
  care_stage: () => '/care/stage',
  care_consultation_add: () => '/care/consultations',
  care_result_add: () => '/care/results',
  care_consultation_retract: (a) => `/care/consultations/${a.consultation}/retract`,
  care_result_retract: (a) => `/care/results/${a.result}/retract`,
  care_question_retract: (a) => `/care/questions/${a.question}/retract`,
  care_next_visit: () => '/care/next-visit',
  care_feeling_add: () => '/care/feelings',
  care_missed_reason: () => '/care/missed-reasons',
  care_weight_add: () => '/care/weights',
  care_question_add: () => '/care/questions',
  care_household: () => '/care/household',
  care_share_preview: () => '/care/shares/preview',
  care_share_add: () => '/care/shares',
  care_share_stop: (a) => `/care/shares/${a.share}`,
  care_patient_code: () => '/care/patient-code',
  worker_get: () => '/worker',
  worker_patients: () => '/worker/patients',
  worker_patient_add: () => '/worker/patients',
  worker_patient: () => `/worker/patients/${ID.A}`,
  worker_note: () => `/worker/patients/${ID.A}/notes`,
  worker_note_retract: (a) => `/worker/patients/${ID.A}/notes/${a.note}/retract`,
  worker_stage: () => `/worker/patients/${ID.A}/stage`,
  worker_checkin: () => `/worker/patients/${ID.A}/check-ins`,
  worker_answer: (a) => `/worker/patients/${ID.A}/questions/${a.question}/answer`,
  worker_medicine_add: () => `/worker/patients/${ID.A}/medicines`,
  worker_medicine_end: (a) => `/worker/patients/${ID.A}/medicines/${a.medicine}/end`,
  worker_patient_stop: () => `/worker/patients/${ID.A}`,
  worker_share_code: () => '/worker/share-code',
  admin_invite: () => '/admin/invitations',
  admin_invites: () => '/admin/invitations',
  admin_invite_revoke: () => '/admin/invitations/madeUpInvitation/revoke',
  admin_workers: () => '/admin/workers',
  admin_worker_verify: () => `/admin/workers/${ID.UW}/verify`,
  admin_worker_suspend: () => `/admin/workers/${ID.NW}/suspend`,
  admin_allowlist_add: () => '/admin/allowlist',
  admin_allowlist_remove: () => '/admin/allowlist/remove',
  admin_account_erase: () => '/admin/accounts/erase',
};

const REFUSALS = ['no_session', 'wrong_role', 'no_consent', 'not_verified', 'suspended', 'verified', 'no_rule'];

/** The retracts: A's own entries, so A is let in and gets 200, not a 404 that would pass as let in; SW's own note, the same. */
const RETRACTS = ['care_consultation_retract', 'care_result_retract', 'care_question_retract'];
const WORKER_RETRACTS = ['worker_note_retract'];

/** What a caller must get on a route with these rules: let in, or the router's refusal (5.2; DB1, DB2). */
function expected(rules: readonly string[], who: Who): 'in' | [number, string] {
  if (rules.includes('PUBLIC')) return 'in';
  if (who === 'anon') return [401, 'no_session'];
  const worker = who.endsWith('W');
  const key = rules.join('|');
  switch (key) {
    case 'SELF':
      return 'in';
    case 'PATIENT':
      return who === 'A' || who === 'B' ? 'in' : who === 'C' ? [403, 'no_consent'] : [403, 'wrong_role'];
    case 'WORKER':
      return !worker ? [403, 'wrong_role'] : who === 'UW' ? [403, 'not_verified'] : who === 'PW' ? [403, 'suspended'] : 'in';
    case 'WORKER|WORKER_NEW':
      return worker ? 'in' : [403, 'wrong_role'];
    case 'SHARED':
      return !worker ? [403, 'wrong_role'] : who === 'SW' ? 'in' : [404, 'not_found'];
    case 'ADMIN':
      return who === 'ADMIN' ? 'in' : [403, 'wrong_role'];
    default:
      throw new Error(`no expectation for ${key}`);
  }
}

describe('the access matrix (8.3)', () => {
  it('lists the same routes as ROUTES', () => {
    expect(Object.keys(PATHS).sort()).toEqual(ROUTES.map((route) => route.id).sort());
  });

  it('lets in exactly the callers each rule names, and refuses the rest as the router does', async () => {
    const failures: string[] = [];
    for (const route of ROUTES) {
      if (route.rules.includes('PUBLIC')) continue;
      // One world per route, the callers let in last, so a write that stops a share can't change another's answer.
      const { call, a } = await world();
      const order = [...CALLERS].sort((x, y) => Number(expected(route.rules, x) === 'in') - Number(expected(route.rules, y) === 'in'));
      for (const who of order) {
        const want = expected(route.rules, who);
        const got = await call(who, route.method, PATHS[route.id]!(a));
        const where = `${route.id} as ${who}: ${got.status} ${got.code ?? ''}`;
        if (want === 'in') {
          if (got.status >= 500 || (got.code !== undefined && REFUSALS.includes(got.code)) || (route.rules.includes('SHARED') && got.status === 404)) failures.push(`${where}, wanted in`);
          else if (who === 'A' && RETRACTS.includes(route.id) && got.status !== 200) failures.push(`${where}, wanted 200: the entry is A's own`);
          else if (who === 'SW' && WORKER_RETRACTS.includes(route.id) && got.status !== 200) failures.push(`${where}, wanted 200: the note is SW's own`);
        } else if (got.status !== want[0] || got.code !== want[1]) failures.push(`${where}, wanted ${want.join(' ')}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("gives 404 for another patient's ids under the shared patient's {pid}, and for a patient not shared (5.5, T4)", async () => {
    const { call, b } = await world();
    // SW shares with B too, so B's ids are real ones: only the mismatch with A's {pid} refuses them.
    expect(await call('SW', 'POST', `/worker/patients/${ID.A}/questions/${b.question}/answer`, { body: { answer: 'Sample record fixture' } })).toEqual({ status: 404, code: 'not_found' });
    expect(await call('SW', 'POST', `/worker/patients/${ID.A}/medicines/${b.medicine}/end`, { body: { ends_on: '2099-12-31' } })).toEqual({ status: 404, code: 'not_found' });
    expect(await call('SW', 'POST', `/worker/patients/${ID.A}/notes/${b.note}/retract`)).toEqual({ status: 404, code: 'not_found' });
    expect(await call('SW', 'GET', `/worker/patients/${ID.C}`)).toEqual({ status: 404, code: 'not_found' });
    expect(await call('A', 'DELETE', `/care/shares/${b.share}`)).toEqual({ status: 404, code: 'not_found' });
    // The same calls with A's own ids get through.
    expect((await call('SW', 'POST', `/worker/patients/${ID.B}/questions/${b.question}/answer`, { body: { answer: 'Sample record fixture' } })).status).toBe(200);
    expect((await call('SW', 'POST', `/worker/patients/${ID.B}/notes/${b.note}/retract`)).status).toBe(200);
  });

  it("answers production 404 on the alpha's own routes, the admin erase included, for every caller, as for an unknown path (5.3; review TB-R14)", async () => {
    // The router itself, on the real schema: the app (makeApp) refuses production's settings while
    // the retention periods are placeholders (worker/env.ts), and would answer 503 first.
    const { db } = await world();
    const handle = makeRouter(ROUTES);
    const env = fakeEnv({ DB: db, ENVIRONMENT: 'production' });
    const ask = async (who: Who, method: string, path: string) => {
      const request = new Request(`${ORIGIN}/api/v1${path}`, { method, headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ phone: '+639000000001' }) });
      const response = await handle(request, env, fakeAccounts(who === 'anon' ? null : ID[who]));
      return `${response.status} ${await response.text()}`;
    };
    const unknown = await ask('ADMIN', 'POST', '/admin/made-up-path');
    expect(unknown).toBe('404 {"error":{"code":"not_found"}}');
    const alphaOnly = ROUTES.filter((route) => route.alphaOnly);
    expect(alphaOnly.map((route) => route.id)).toContain('admin_account_erase');
    const wrong: string[] = [];
    for (const route of alphaOnly) {
      for (const who of CALLERS) {
        const got = await ask(who, route.method, PATHS[route.id]!({} as Ids));
        if (got !== unknown) wrong.push(`${route.id} as ${who}: ${got}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("refuses the new writes from another site or with no Origin (T8)", async () => {
    const { call } = await world();
    for (const origin of ['https://made-up.example', null]) {
      expect(await call('SW', 'POST', `/worker/patients/${ID.A}/check-ins`, { origin })).toEqual({ status: 403, code: 'bad_origin' });
      expect(await call('A', 'POST', '/care/shares', { origin })).toEqual({ status: 403, code: 'bad_origin' });
    }
  });
});
