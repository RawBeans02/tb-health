// The route table and the steps every request takes (MY-CARE-PLAN 5.1, 5.2, 5.5, T8, T10, T18).
import { describe, expect, it, vi } from 'vitest';
import { SESSION_LIMITS, sessionLive } from '../../../worker/sessions.ts';
import { makeApp } from '../../../worker/app.ts';
import { HttpError, json } from '../../../worker/http.ts';
import { clientKey, compile, makeRouter, perClient, RETRY_AFTER_S, type Route } from '../../../worker/router.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import type { Ctx } from '../../../worker/router.ts';
import { addPerson } from '../../../worker/db/people.ts';
import { addShare, stopShare } from '../../../worker/db/sharing.ts';
import type { PatientScope } from '../../../worker/access.ts';
import { call, errorCode, fakeAccounts, fakeEnv, ORIGIN, profile } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const ok = async (): Promise<Response> => json(200, { ok: true });
const route = (over: Partial<Route>): Route => ({ id: 'r', method: 'GET', path: '/r', rules: ['SELF'], handler: ok, ...over });

const API_HEADERS: Record<string, string> = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=31536000',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
};

function expectApiHeaders(response: Response): void {
  for (const [name, value] of Object.entries(API_HEADERS)) expect(response.headers.get(name), name).toBe(value);
  expect([...response.headers.keys()].filter((name) => name.startsWith('access-control-'))).toEqual([]);
}

describe('the route table (5.5)', () => {
  it('refuses to start with a route that has no rule', () => {
    expect(() => compile([route({ rules: [] })])).toThrow(/no access rule/);
    expect(() => compile([route({ rules: undefined as never })])).toThrow(/no access rule/);
    expect(() => compile([route({ rules: ['NOBODY' as never] })])).toThrow(/no access rule/);
  });

  it('refuses a SHARED route without {pid} in its path: it could never pass the share check (D3)', () => {
    expect(() => compile([route({ path: '/patients/{id}', rules: ['SHARED'] })])).toThrow(/SHARED needs \{pid\}/);
    expect(() => compile([route({ path: '/patients/{pid}', rules: ['SHARED'] })])).not.toThrow();
  });

  it('refuses PUBLIC with another rule, a route declared twice, and bad ids or paths', () => {
    expect(() => compile([route({ rules: ['PUBLIC', 'SELF'] })])).toThrow(/PUBLIC/);
    expect(() => compile([route({}), route({ id: 'other' })])).toThrow(/twice/);
    expect(() => compile([route({}), route({ path: '/other' })])).toThrow(/twice/);
    expect(() => compile([route({ id: 'Bad-Id' })])).toThrow(/snake_case/);
    expect(() => compile([route({ path: '/a/../b' })])).toThrow(/bad path/);
  });

  it('accepts the real table', () => {
    expect(() => compile(ROUTES)).not.toThrow();
  });

  it("gives each real route the method, path and rule of plan 5.3, and nothing more (http-A2)", () => {
    const table = ROUTES.map((r) => `${r.id} ${r.method} ${r.path} ${r.rules.join('|')}${r.duringPause ? ' pause' : ''}${r.alphaOnly ? ' alpha' : ''}${r.endsSession ? ' ends' : ''}`);
    expect(table).toEqual([
      'health GET /health PUBLIC',
      'auth_code POST /auth/code PUBLIC',
      'auth_signup POST /auth/signup PUBLIC',
      'auth_login POST /auth/login PUBLIC',
      'auth_reset_pin POST /auth/reset-pin PUBLIC',
      'auth_admin_setup POST /auth/admin-setup PUBLIC',
      'auth_logout POST /auth/logout SELF pause ends',
      'auth_logout_all POST /auth/logout-all SELF ends',
      'me_get GET /me SELF',
      'me_patch PATCH /me SELF',
      'me_export POST /me/export SELF',
      'me_delete POST /me/delete SELF ends',
      'care_get GET /care PATIENT',
      'care_month GET /care/month PATIENT',
      'care_records GET /care/records PATIENT',
      'care_dose_take PUT /care/doses/{timeId} PATIENT',
      'care_dose_undo DELETE /care/doses/{timeId} PATIENT',
      'care_medicine_add POST /care/medicines PATIENT',
      'care_medicine_end POST /care/medicines/{id}/end PATIENT',
      'care_stage POST /care/stage PATIENT',
      'care_consultation_add POST /care/consultations PATIENT',
      'care_result_add POST /care/results PATIENT',
      'care_consultation_retract POST /care/consultations/{id}/retract PATIENT',
      'care_result_retract POST /care/results/{id}/retract PATIENT',
      'care_question_retract POST /care/questions/{id}/retract PATIENT',
      'care_next_visit PUT /care/next-visit PATIENT',
      'care_feeling_add POST /care/feelings PATIENT',
      'care_missed_reason POST /care/missed-reasons PATIENT',
      'care_weight_add POST /care/weights PATIENT',
      'care_question_add POST /care/questions PATIENT',
      'care_household PUT /care/household PATIENT',
      'care_share_preview POST /care/shares/preview PATIENT',
      'care_share_add POST /care/shares PATIENT',
      'care_share_stop DELETE /care/shares/{shareId} PATIENT',
      'care_patient_code POST /care/patient-code PATIENT',
      'worker_get GET /worker WORKER|WORKER_NEW',
      'worker_patients GET /worker/patients WORKER',
      'worker_patient_add POST /worker/patients WORKER',
      'worker_patient GET /worker/patients/{pid} SHARED',
      'worker_note POST /worker/patients/{pid}/notes SHARED',
      'worker_note_retract POST /worker/patients/{pid}/notes/{id}/retract SHARED',
      'worker_stage POST /worker/patients/{pid}/stage SHARED',
      'worker_checkin POST /worker/patients/{pid}/check-ins SHARED',
      'worker_answer POST /worker/patients/{pid}/questions/{qid}/answer SHARED',
      'worker_medicine_add POST /worker/patients/{pid}/medicines SHARED',
      'worker_medicine_end POST /worker/patients/{pid}/medicines/{mid}/end SHARED',
      'worker_patient_stop DELETE /worker/patients/{pid} SHARED',
      'worker_share_code POST /worker/share-code WORKER',
      'admin_invite POST /admin/invitations ADMIN',
      'admin_invites GET /admin/invitations ADMIN',
      'admin_invite_revoke POST /admin/invitations/{id}/revoke ADMIN',
      'admin_workers GET /admin/workers ADMIN',
      'admin_worker_verify POST /admin/workers/{uid}/verify ADMIN',
      'admin_worker_suspend POST /admin/workers/{uid}/suspend ADMIN',
      'admin_allowlist_add POST /admin/allowlist ADMIN alpha',
      'admin_allowlist_remove POST /admin/allowlist/remove ADMIN alpha',
      'admin_account_erase POST /admin/accounts/erase ADMIN alpha',
    ]);
  });
});

describe("sessions and their role's limits (T3)", () => {
  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;
  const at = (createdAgo: number, refreshedAgo: number) => ({ userId: 'made-up-user-1', createdAt: 1e12 - createdAgo, refreshedAt: 1e12 - refreshedAgo });

  it('keep each role within its idle and absolute limits', () => {
    expect(sessionLive('patient', at(29 * DAY, 13 * DAY), 1e12)).toBe(true);
    expect(sessionLive('patient', at(15 * DAY, 15 * DAY), 1e12)).toBe(false);
    expect(sessionLive('patient', at(31 * DAY, 0), 1e12)).toBe(false);
    expect(sessionLive('worker', at(6 * DAY, 7 * HOUR), 1e12)).toBe(true);
    expect(sessionLive('worker', at(HOUR * 9, 9 * HOUR), 1e12)).toBe(false);
    expect(sessionLive('worker', at(8 * DAY, 0), 1e12)).toBe(false);
    expect(sessionLive('admin', at(59 * 60_000, 59 * 60_000), 1e12)).toBe(true);
    expect(sessionLive('admin', at(61 * 60_000, 0), 1e12)).toBe(false);
    expect(SESSION_LIMITS.admin).toEqual({ idleMs: HOUR, maxMs: HOUR });
  });

  it('end a session past its limit: 401 session_expired, with the cookie expired', async () => {
    const handle = makeRouter([route({ id: 'self', path: '/self' })]);
    const response = await handle(call('/self'), fakeEnv({}, profile({ role: 'admin' })), fakeAccounts('made-up-user-1', 2 * HOUR));
    expect(response.status).toBe(401);
    expect(await errorCode(response)).toBe('session_expired');
    expect(response.headers.getSetCookie()).toEqual(['__Host-made-up.session=; Max-Age=0']);
    expectApiHeaders(response);
  });
});

describe('DELETE, a write like the others (5.1; the lead\'s call on http-A16)', () => {
  it('needs application/json and a JSON object: {} when it has no input', async () => {
    const handle = makeRouter([route({ id: 'gone', method: 'DELETE', path: '/gone', rules: ['PUBLIC'] })]);
    const send = (init: { body?: string; headers?: Record<string, string> }) =>
      handle(new Request(`${ORIGIN}/api/v1/gone`, { method: 'DELETE', headers: { Origin: ORIGIN, ...init.headers }, ...(init.body === undefined ? {} : { body: init.body }) }), fakeEnv(), fakeAccounts(null));
    expect((await send({})).status).toBe(415);
    expect((await send({ headers: { 'Content-Type': 'application/json' } })).status).toBe(400);
    expect((await send({ headers: { 'Content-Type': 'application/json' }, body: '{}' })).status).toBe(200);
  });
});

describe('alpha-only routes (5.3, http-A4)', () => {
  it('answer production with the 404 of an unknown path, before any other check', async () => {
    const handle = makeRouter([route({ id: 'listed', method: 'POST', path: '/listed', rules: ['ADMIN'], alphaOnly: true })]);
    const production = await handle(call('/listed', { method: 'POST', headers: { Origin: 'https://example.org' } }), fakeEnv({ ENVIRONMENT: 'production' }), fakeAccounts(null));
    const unknown = await handle(call('/unknown'), fakeEnv({ ENVIRONMENT: 'production' }), fakeAccounts(null));
    expect([production.status, await production.text()]).toEqual([unknown.status, await unknown.text()]);
    const alpha = await handle(call('/listed', { method: 'POST' }), fakeEnv(), fakeAccounts(null));
    expect(alpha.status).toBe(401);
  });
});

describe('every request, in order (5.1, 5.5)', () => {
  const handle = makeRouter([
    route({ id: 'open', path: '/open', rules: ['PUBLIC'] }),
    route({ id: 'self', path: '/self' }),
    route({ id: 'write', method: 'POST', path: '/write' }),
    route({ id: 'bye', method: 'POST', path: '/bye', duringPause: true }),
    route({ id: 'patient', path: '/patient', rules: ['PATIENT'], handler: async (ctx) => json(200, { scope: ctx.scope?.patientId ?? null }) }),
    route({ id: 'worker', path: '/worker', rules: ['WORKER'] }),
    route({ id: 'either', path: '/either', rules: ['WORKER', 'WORKER_NEW'] }),
    route({ id: 'admin', path: '/admin', rules: ['ADMIN'] }),
    route({ id: 'item', path: '/items/{id}', handler: async (ctx) => json(200, { id: ctx.params['id'] }) }),
    route({ id: 'invalid', method: 'POST', path: '/invalid', handler: async () => Promise.reject(new HttpError(422, 'validation', { name: 'too_long' })) }),
    route({ id: 'broken', path: '/broken', handler: async () => Promise.reject(new Error('a made-up failure about +639000000001')) }),
  ]);
  const send = (request: Request, row: Record<string, unknown> | null = profile(), userId: string | null = 'made-up-user-1', over = {}) =>
    handle(request, fakeEnv(over, row), fakeAccounts(userId));
  const worker = (over: Record<string, unknown>) => profile({ role: 'worker', notice_version: null, agreed_at: null, facility_id: 'made-up-facility', ...over });

  it('answers 404 for unknown paths, other methods and other versions, with the API headers', async () => {
    for (const request of [call('/nothing'), call('/open', { method: 'DELETE' }), new Request(`${ORIGIN}/api/v2/open`), call('/items/a.b')]) {
      const response = await send(request);
      expect(response.status).toBe(404);
      expect(await errorCode(response)).toBe('not_found');
      expectApiHeaders(response);
    }
  });

  it('answers 503 with the kill switch on, except log-out (RUNBOOK 7)', async () => {
    const paused = await send(call('/self'), profile(), 'made-up-user-1', { CARE_API: 'off' });
    expect(paused.status).toBe(503);
    expect(await errorCode(paused)).toBe('paused');
    expect((await send(call('/bye', { method: 'POST' }), profile(), 'made-up-user-1', { CARE_API: 'off' })).status).toBe(200);
  });

  it('refuses writes from anywhere but the site (T8)', async () => {
    const refused: Record<string, string>[] = [{ Origin: '' }, { Origin: 'https://example.org' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' }];
    for (const headers of refused) {
      const response = await send(call('/write', { method: 'POST', headers }));
      expect(response.status, JSON.stringify(headers)).toBe(403);
      expect(await errorCode(response)).toBe('bad_origin');
    }
    expect((await send(call('/write', { method: 'POST' }))).status).toBe(200);
  });

  it('takes JSON objects under 16 KB only', async () => {
    const cases: [Record<string, string>, string, number, string][] = [
      [{ 'Content-Type': 'text/plain' }, '{}', 415, 'media_type'],
      [{}, `{"a":"${'x'.repeat(17 * 1024)}"}`, 413, 'too_large'],
      [{}, 'not json', 400, 'bad_json'],
      [{}, '[1]', 400, 'bad_json'],
    ];
    for (const [headers, body, status, code] of cases) {
      const response = await send(call('/write', { method: 'POST', headers, body }));
      expect(response.status, code).toBe(status);
      expect(await errorCode(response)).toBe(code);
      expectApiHeaders(response);
    }
  });

  it('needs a session with a profile, and the right role, status and consent (5.2)', async () => {
    const cases: [Request, Record<string, unknown> | null, string | null, number, string | null][] = [
      [call('/open'), null, null, 200, null],
      [call('/self'), profile(), null, 401, 'no_session'],
      [call('/self'), null, 'made-up-user-1', 401, 'no_session'],
      [call('/admin'), profile(), 'made-up-user-1', 403, 'wrong_role'],
      [call('/admin'), profile({ role: 'admin' }), 'made-up-user-1', 200, null],
      [call('/patient'), profile({ notice_version: null, agreed_at: null }), 'made-up-user-1', 403, 'no_consent'],
      [call('/patient'), worker({ verified_at: 1 }), 'made-up-user-1', 403, 'wrong_role'],
      [call('/worker'), worker({}), 'made-up-user-1', 403, 'not_verified'],
      [call('/worker'), worker({ verified_at: 1, suspended_at: 2 }), 'made-up-user-1', 403, 'suspended'],
      [call('/worker'), worker({ verified_at: 1 }), 'made-up-user-1', 200, null],
      [call('/either'), worker({}), 'made-up-user-1', 200, null],
      [call('/either'), worker({ verified_at: 1, suspended_at: 2 }), 'made-up-user-1', 200, null],
    ];
    for (const [request, row, userId, status, code] of cases) {
      const response = await send(request, row, userId);
      expect(response.status, `${new URL(request.url).pathname} ${JSON.stringify(row)}`).toBe(status);
      if (code) expect(await errorCode(response)).toBe(code);
    }
  });

  it("scopes a patient's routes to the caller's own record (5.5)", async () => {
    expect(await (await send(call('/patient'))).json()).toEqual({ scope: 'made-up-user-1' });
  });

  it('passes ids from the path', async () => {
    expect(await (await send(call('/items/made-up_ID-1'))).json()).toEqual({ id: 'made-up_ID-1' });
  });

  it('answers a handler’s error code with its fields', async () => {
    const response = await send(call('/invalid', { method: 'POST' }));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: { code: 'validation', fields: { name: 'too_long' } } });
  });

  it('answers 500 for anything unexpected, and logs one line with no detail (T10)', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const response = await send(call('/broken'));
      expect(response.status).toBe(500);
      expect(await errorCode(response)).toBe('internal');
      expect(spy).toHaveBeenCalledTimes(1);
      const line = JSON.parse(String(spy.mock.calls[0]?.[0])) as Record<string, unknown>;
      expect(Object.keys(line)).toEqual(['route', 'status', 'code', 'request_id']);
      expect(line).toMatchObject({ route: 'broken', status: 500, code: 'internal' });
      expect(JSON.stringify(spy.mock.calls)).not.toContain('+639');
    } finally {
      spy.mockRestore();
    }
  });
});

describe("the public auth routes' per-client limit (review TB-R4; decision MC11)", () => {
  it('covers exactly the five public auth routes of the real table', () => {
    expect(ROUTES.filter(perClient).map((r) => r.id).sort()).toEqual(['auth_admin_setup', 'auth_code', 'auth_login', 'auth_reset_pin', 'auth_signup']);
  });

  const handle = makeRouter([
    route({ id: 'auth_open', method: 'POST', path: '/auth/open', rules: ['PUBLIC'] }),
    route({ id: 'auth_self', method: 'POST', path: '/auth/self' }),
    route({ id: 'open', method: 'POST', path: '/open', rules: ['PUBLIC'] }),
  ]);
  // A stand-in for Cloudflare's binding that says yes or no, and remembers the keys it was asked about.
  const limiter = (success: boolean) => {
    const keys: string[] = [];
    const AUTH_LIMIT = {
      limit: async ({ key }: { key: string }) => {
        keys.push(key);
        return { success };
      },
    };
    return { keys, AUTH_LIMIT };
  };

  it('answers 429 rate_limited with Retry-After when the binding refuses the address, before reading the body', async () => {
    const { keys, AUTH_LIMIT } = limiter(false);
    const request = call('/auth/open', { method: 'POST', body: 'not json', headers: { 'CF-Connecting-IP': '203.0.113.7' } });
    const response = await handle(request, fakeEnv({ AUTH_LIMIT }), fakeAccounts(null));
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe(String(RETRY_AFTER_S));
    expect(await errorCode(response)).toBe('rate_limited');
    expectApiHeaders(response);
    expect(keys).toEqual(['203.0.113.7']);
  });

  it('lets a request under the limit through, counted by its connecting address', async () => {
    const { keys, AUTH_LIMIT } = limiter(true);
    const response = await handle(call('/auth/open', { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.8' } }), fakeEnv({ AUTH_LIMIT }), fakeAccounts(null));
    expect(response.status).toBe(200);
    expect(keys).toEqual(['203.0.113.8']);
  });

  it('counts an IPv6 client by its /64, and an IPv4-mapped address as its IPv4 address (G1-2)', () => {
    const block = clientKey('2001:db8:1:2::1');
    expect(block).toBe('2001:db8:1:2::/64');
    expect(clientKey('2001:DB8:1:2:ffff::9')).toBe(block);
    expect(clientKey('2001:0db8:0001:0002:0:0:0:9')).toBe(block);
    expect(clientKey('2001:db8:1:3::1')).toBe('2001:db8:1:3::/64');
    expect(clientKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(clientKey('203.0.113.7')).toBe('203.0.113.7');
    expect(clientKey('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(clientKey(null)).toBe('unknown');
    expect(clientKey('')).toBe('unknown');
    // Anything that doesn't parse keys as it comes, as before.
    for (const odd of ['not-an-address', '2001:db8::1::2', '2001:db8:1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8::', '2001:db8:1:2:x::1', ':1:2:3:4:5:6:7']) expect(clientKey(odd)).toBe(odd);
  });

  it('gives two addresses of one IPv6 /64 one key, and another /64 its own (G1-2)', async () => {
    const { keys, AUTH_LIMIT } = limiter(true);
    for (const address of ['2001:db8:1:2::1', '2001:db8:1:2:ffff::9', '2001:db8:1:3::1']) {
      expect((await handle(call('/auth/open', { method: 'POST', headers: { 'CF-Connecting-IP': address } }), fakeEnv({ AUTH_LIMIT }), fakeAccounts(null))).status).toBe(200);
    }
    expect(keys).toEqual(['2001:db8:1:2::/64', '2001:db8:1:2::/64', '2001:db8:1:3::/64']);
  });

  it('counts nothing on signed-in or other routes, a refused origin, or with the kill switch on', async () => {
    const { keys, AUTH_LIMIT } = limiter(false);
    expect((await handle(call('/auth/self', { method: 'POST' }), fakeEnv({ AUTH_LIMIT }, profile()), fakeAccounts('made-up-user-1'))).status).toBe(200);
    expect((await handle(call('/open', { method: 'POST' }), fakeEnv({ AUTH_LIMIT }), fakeAccounts(null))).status).toBe(200);
    expect((await handle(call('/auth/open', { method: 'POST', headers: { Origin: 'https://example.org' } }), fakeEnv({ AUTH_LIMIT }), fakeAccounts(null))).status).toBe(403);
    expect((await handle(call('/auth/open', { method: 'POST' }), fakeEnv({ AUTH_LIMIT, CARE_API: 'off' }), fakeAccounts(null))).status).toBe(503);
    expect(keys).toEqual([]);
  });

  it('lets the request on under the per-number limits if the binding fails, and logs one line with no address (T10)', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const AUTH_LIMIT = { limit: async () => Promise.reject(new Error('a made-up limiter failure about 203.0.113.9')) };
      const response = await handle(call('/auth/open', { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.9' } }), fakeEnv({ AUTH_LIMIT }), fakeAccounts(null));
      expect(response.status).toBe(200);
      expect(spy).toHaveBeenCalledTimes(1);
      const line = JSON.parse(String(spy.mock.calls[0]?.[0])) as Record<string, unknown>;
      expect(line).toMatchObject({ route: 'auth_open', status: 500, code: 'rate_limit' });
      expect(JSON.stringify(spy.mock.calls)).not.toContain('203.0.113');
    } finally {
      spy.mockRestore();
    }
  });
});

describe('the fetch handler (2.4, T18)', () => {
  it('serves the site for anything outside /api', async () => {
    const app = makeApp([], () => fakeAccounts(null));
    expect(await (await app.fetch(new Request(`${ORIGIN}/care`), fakeEnv())).text()).toBe('asset');
  });

  it('refuses to run with production settings that are wrong', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const app = makeApp(ROUTES, () => fakeAccounts(null));
      const response = await app.fetch(call('/health'), fakeEnv({ ENVIRONMENT: 'production', SITE_ORIGIN: 'https://example.org' }));
      expect(response.status).toBe(503);
      expect(await errorCode(response)).toBe('unavailable');
      expectApiHeaders(response);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('SHARED: a verified, active health worker with a live share, else 404 (5.2, 5.5; T1, T5; DB1)', () => {
  const P1 = 'madeUpPatient1000000000000000001';
  const P2 = 'madeUpPatient2000000000000000002';
  const SHARED_W = 'madeUpWorkerShared00000000000003';
  const NEW_W = 'madeUpWorkerNew00000000000000004';
  const SUSPENDED_W = 'madeUpWorkerSuspended00000000005';
  const STOPPED_W = 'madeUpWorkerStopped0000000000006';
  const ADMIN = 'madeUpAdmin000000000000000000007';
  const scope = (patientId: string) => ({ patientId }) as unknown as PatientScope;

  /** The real schema with a test-only route, since no real route uses SHARED until D5. */
  async function world() {
    const { db, raw } = sqlite();
    const people: [string, 'patient' | 'worker' | 'admin', number][] = [
      [P1, 'patient', 1],
      [P2, 'patient', 2],
      [SHARED_W, 'worker', 3],
      [NEW_W, 'worker', 4],
      [SUSPENDED_W, 'worker', 5],
      [STOPPED_W, 'worker', 6],
      [ADMIN, 'admin', 9],
    ];
    for (const [id, role, n] of people) {
      raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, ?, 1)').run(id, 'account', `${id}@users.invalid`, 'x', 'x', `+63900000000${n}`);
      if (role === 'admin') raw.prepare("INSERT INTO profiles (user_id, role, display_name, lang, created_at, updated_at) VALUES (?, 'admin', 'Sample admin', 'en', 0, 0)").run(id);
      else await addPerson(db, 0, 'r', { userId: id, role, displayName: `Sample ${role} ${n}`, lang: 'en', noticeVersion: 'care-draft-1', ...(role === 'worker' ? { facilityId: 'sample-facility' } : {}) });
    }
    raw.prepare('UPDATE workers SET verified_at = 1 WHERE user_id IN (?, ?, ?)').run(SHARED_W, SUSPENDED_W, STOPPED_W);
    raw.prepare('UPDATE workers SET suspended_at = 2 WHERE user_id = ?').run(SUSPENDED_W);
    for (const worker of [SHARED_W, NEW_W, SUSPENDED_W, STOPPED_W]) await addShare(db, scope(P1), worker, 1, 'r');
    await stopShare(db, scope(P1), { workerId: STOPPED_W }, { userId: P1, role: 'patient' }, 2, 'r');
    const seen = async (ctx: Ctx): Promise<Response> => json(200, { scope: ctx.scope?.patientId ?? null });
    const routes = [route({ id: 'patient_record', path: '/patients/{pid}', rules: ['SHARED'], handler: seen })];
    const env = fakeEnv({ DB: db });
    return async (userId: string | null, pid: string) => makeApp(routes, () => fakeAccounts(userId)).fetch(call(`/patients/${pid}`), env);
  }

  it('lets in only the shared worker, with the patient in the path as the scope', async () => {
    const as = await world();
    const cases: [string | null, string, number, string | null][] = [
      [null, P1, 401, 'no_session'],
      [P1, P1, 403, 'wrong_role'],
      [ADMIN, P1, 403, 'wrong_role'],
      [NEW_W, P1, 404, 'not_found'],
      [SUSPENDED_W, P1, 404, 'not_found'],
      [STOPPED_W, P1, 404, 'not_found'],
      [SHARED_W, P2, 404, 'not_found'],
      [SHARED_W, 'madeUpNobody00000000000000000008', 404, 'not_found'],
      [SHARED_W, P1, 200, null],
    ];
    for (const [userId, pid, status, code] of cases) {
      const response = await as(userId, pid);
      expect(response.status, `${userId} on ${pid}`).toBe(status);
      if (code) expect(await errorCode(response), `${userId} on ${pid}`).toBe(code);
      else expect(await response.json()).toEqual({ scope: P1 });
    }
  });
});

describe('marking an account as used (0007; the inactive-account rule, MY-CARE-PLAN 3.4)', () => {
  const ID = 'madeUpSeenPatient000000000000001';
  const DAY = 24 * 60 * 60 * 1000;

  /** One patient, last marked as used `ago` ms before now, behind a SELF route that also answers while paused. */
  async function one(ago: number) {
    const { db, raw } = sqlite();
    raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, ?, 1)').run(ID, 'account', `${ID}@users.invalid`, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', '+639000000001');
    await addPerson(db, 0, 'r', { userId: ID, role: 'patient', displayName: 'Sample patient', lang: 'en', noticeVersion: 'care-draft-1' });
    const then = Date.now() - ago;
    raw.prepare('UPDATE profiles SET last_seen_at = ? WHERE user_id = ?').run(then, ID);
    const seen = () => (raw.prepare('SELECT last_seen_at FROM profiles WHERE user_id = ?').get(ID) as { last_seen_at: number }).last_seen_at;
    const app = makeApp([route({ id: 'self', path: '/self', duringPause: true })], () => fakeAccounts(ID));
    return { db, raw, then, seen, app };
  }

  it('writes the day of use once a day has passed, and not sooner', async () => {
    const fresh = await one(DAY / 2);
    expect((await fresh.app.fetch(call('/self'), fakeEnv({ DB: fresh.db }))).status).toBe(200);
    expect(fresh.seen()).toBe(fresh.then);
    const stale = await one(DAY + 1);
    expect((await stale.app.fetch(call('/self'), fakeEnv({ DB: stale.db }))).status).toBe(200);
    expect(stale.seen()).toBeGreaterThan(stale.then);
  });

  it('writes nothing while the API is paused (the kill switch stops writes)', async () => {
    const stale = await one(DAY + 1);
    expect((await stale.app.fetch(call('/self'), fakeEnv({ DB: stale.db, CARE_API: 'off' }))).status).toBe(200);
    expect(stale.seen()).toBe(stale.then);
  });

  it('still answers when the write fails', async () => {
    const stale = await one(DAY + 1);
    stale.raw.exec("CREATE TRIGGER made_up_failure BEFORE UPDATE OF last_seen_at ON profiles BEGIN SELECT RAISE(ABORT, 'made-up failure'); END");
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await stale.app.fetch(call('/self'), fakeEnv({ DB: stale.db }))).status).toBe(200);
    errors.mockRestore();
    expect(stale.seen()).toBe(stale.then);
  });
});
