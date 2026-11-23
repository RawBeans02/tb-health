// The patient's sharing routes end to end on the real schema (MY-CARE-PLAN 5.3, 5.4; T5, T6, T7;
// phase D's D4): the router, access, validation and SQL, with the Worker's clock set. Made-up
// people only. The real Worker on a local D1 runs them in tests/api/sharing.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeApp } from '../../../worker/app.ts';
import { readCode } from '../../../worker/crypto.ts';
import { addPerson } from '../../../worker/db/people.ts';
import { redeemPatientCode } from '../../../worker/db/sharing.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import { fakeAccounts, fakeEnv, ORIGIN } from './fakes.ts';
import { sqlite } from './sqlite.ts';

const A = 'madeUpPatientA0000000000000000001';
const B = 'madeUpPatientB0000000000000000002';
const W = 'madeUpWorkerVerified000000000003';
const NEW = 'madeUpWorkerNew00000000000000004';
const OFF = 'madeUpWorkerSuspended00000000005';
const NOW = new Date('2026-11-20T10:00:00+08:00');

async function world() {
  const { db, raw } = sqlite();
  const people: [string, 'patient' | 'worker', number][] = [
    [A, 'patient', 1],
    [B, 'patient', 2],
    [W, 'worker', 3],
    [NEW, 'worker', 4],
    [OFF, 'worker', 5],
  ];
  for (const [id, role, n] of people) {
    raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, ?, 1)').run(id, 'account', `${id}@users.invalid`, 'x', 'x', `+63900000000${n}`);
    await addPerson(db, 0, 'r', { userId: id, role, displayName: `Sample ${role} ${n}`, lang: 'en', noticeVersion: 'care-draft-1', ...(role === 'worker' ? { facilityId: 'sample-facility' } : {}) });
  }
  raw.prepare('UPDATE workers SET verified_at = 1 WHERE user_id IN (?, ?)').run(W, OFF);
  raw.prepare('UPDATE workers SET suspended_at = 2 WHERE user_id = ?').run(OFF);
  const code = (id: string) => {
    const bare = (raw.prepare('SELECT share_code FROM workers WHERE user_id = ?').get(id) as { share_code: string }).share_code;
    return `TBPH-${bare.slice(0, 4)}-${bare.slice(4)}`;
  };
  const env = fakeEnv({ DB: db });
  const as = (userId: string) => {
    const app = makeApp(ROUTES, () => fakeAccounts(userId));
    return async (method: string, path: string, body?: unknown) => {
      const response = await app.fetch(
        new Request(`${ORIGIN}/api/v1${path}`, {
          method,
          headers: method === 'GET' ? {} : { Origin: ORIGIN, 'Content-Type': 'application/json' },
          ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
        }),
        env,
      );
      const text = await response.text();
      return { status: response.status, json: text ? JSON.parse(text) : null, retryAfter: response.headers.get('Retry-After') };
    };
  };
  return { db, raw, env, code, a: as(A), b: as(B) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('the preview: who a code names, before sharing (5.3, T5)', () => {
  it("shows a verified, active health worker's name and facility, however the code is typed", async () => {
    const { a, code } = await world();
    const expected = { status: 200, json: { display_name: 'Sample worker 3', facility_id: 'sample-facility' } };
    expect(await a('POST', '/care/shares/preview', { worker_code: code(W) })).toMatchObject(expected);
    expect(await a('POST', '/care/shares/preview', { worker_code: code(W).toLowerCase().replaceAll('-', ' ') })).toMatchObject(expected);
  });

  it('answers the same 404 for no worker, one not verified and one suspended; 422 for what cannot be a code (DB6, T7)', async () => {
    const { a, code } = await world();
    for (const worker_code of [code(NEW), code(OFF), 'TBPH-2222-2222']) {
      expect(await a('POST', '/care/shares/preview', { worker_code })).toMatchObject({ status: 404, json: { error: { code: 'not_found' } } });
    }
    for (const worker_code of ['https://tb-ph.example/x', 'K7QM', 'K7QM\t3XRA', 'TBPH-K7QM-3XRA-2', 12345678]) {
      expect(await a('POST', '/care/shares/preview', { worker_code })).toMatchObject({ status: 422, json: { error: { code: 'validation', fields: { worker_code: 'invalid' } } } });
    }
  });

  it('allows 10 lookups an hour, previews and shares together, then 429 with Retry-After (5.4)', async () => {
    const { a, code } = await world();
    for (let n = 0; n < 5; n++) expect((await a('POST', '/care/shares/preview', { worker_code: 'TBPH-2222-2222' })).status).toBe(404);
    for (let n = 0; n < 4; n++) expect((await a('POST', '/care/shares/preview', { worker_code: code(W) })).status).toBe(200);
    expect((await a('POST', '/care/shares', { worker_code: code(W) })).status).toBe(201);
    expect(await a('POST', '/care/shares/preview', { worker_code: code(W) })).toMatchObject({ status: 429, json: { error: { code: 'too_many' } }, retryAfter: '3600' });
  });
});

describe('sharing and stopping (5.3; DB5, DB9)', () => {
  it('shares once; a repeat answers the live share; GET /care lists who can see the record', async () => {
    const { a, code } = await world();
    const made = await a('POST', '/care/shares', { worker_code: code(W) });
    const share = { id: expect.any(String), display_name: 'Sample worker 3', facility_id: 'sample-facility', since: NOW.toISOString() };
    expect(made).toMatchObject({ status: 201, json: share });
    expect(await a('POST', '/care/shares', { worker_code: code(W) })).toMatchObject({ status: 200, json: { ...share, id: made.json.id } });
    expect((await a('GET', '/care')).json.shares).toEqual([{ ...share, id: made.json.id }]);
  });

  it("stops a share at once; a repeat is 409, and another patient's share is 404", async () => {
    const { a, b, code } = await world();
    const mine = (await a('POST', '/care/shares', { worker_code: code(W) })).json.id;
    const theirs = (await b('POST', '/care/shares', { worker_code: code(W) })).json.id;
    expect((await a('DELETE', `/care/shares/${theirs}`)).status).toBe(404);
    expect((await a('DELETE', '/care/shares/madeUpShareId')).status).toBe(404);
    expect((await a('DELETE', `/care/shares/${mine}`)).status).toBe(204);
    expect(await a('DELETE', `/care/shares/${mine}`)).toMatchObject({ status: 409, json: { error: { code: 'already_stopped' } } });
    expect((await a('GET', '/care')).json.shares).toEqual([]);
    expect((await b('GET', '/care')).json.shares).toHaveLength(1);
  });
});

describe("the patient's one-time code (5.3, T6)", () => {
  it('is TBPH-XXXX-XXXX for 10 minutes; a new one replaces the last', async () => {
    const { a, db } = await world();
    const first = await a('POST', '/care/patient-code');
    expect(first).toMatchObject({ status: 201, json: { code: expect.stringMatching(/^TBPH-[2-9A-Z]{4}-[2-9A-Z]{4}$/), expires_at: new Date(NOW.getTime() + 600_000).toISOString() } });
    const second = (await a('POST', '/care/patient-code')).json.code as string;
    const key = fakeEnv().CODE_HMAC_KEY;
    expect(await redeemPatientCode(db, W, key, readCode(first.json.code) as string, NOW.getTime() + 1000, 'r')).toBeNull();
    expect(await redeemPatientCode(db, W, key, readCode(second) as string, NOW.getTime() + 1000, 'r')).toMatchObject({ patientId: A, added: true });
  });
});

describe('the audit rows (3.2, T15; DB13)', () => {
  it("name a table and an id, and never hold a code", async () => {
    const { a, raw, code } = await world();
    const { id } = (await a('POST', '/care/shares', { worker_code: code(W) })).json;
    await a('DELETE', `/care/shares/${id}`);
    const shown = (await a('POST', '/care/patient-code')).json.code as string;
    const rows = raw.prepare("SELECT actor_id, actor_role, patient_id, action, target FROM audit_log WHERE action NOT IN ('signup', 'consent_agreed') ORDER BY id").all();
    expect(rows).toEqual([
      { actor_id: A, actor_role: 'patient', patient_id: A, action: 'share_added', target: `shares:${id}` },
      { actor_id: A, actor_role: 'patient', patient_id: A, action: 'share_revoked', target: `shares:${id}` },
      { actor_id: A, actor_role: 'patient', patient_id: A, action: 'patient_code_issued', target: 'patient_codes' },
    ]);
    const all = JSON.stringify(raw.prepare('SELECT * FROM audit_log').all());
    expect(all).not.toContain(readCode(shown) as string);
    expect(all).not.toContain((raw.prepare('SELECT share_code FROM workers WHERE user_id = ?').get(W) as { share_code: string }).share_code);
  });
});
