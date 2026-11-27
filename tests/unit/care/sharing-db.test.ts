// Sharing's data layer (worker/db/sharing.ts) against the real migrations, 0006 included
// (MY-CARE-PLAN 3.2, 5.3, 5.4, 8.2; phase D's D2): the CHECKs, one live share per pair, stopping
// a share, the patient's one-time code, redeeming it, the tries, and the cascades. Made-up data
// only: numbers in the +63900000000n pattern, "Sample" names.
import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { PatientScope } from '../../../worker/access.ts';
import { hmac } from '../../../worker/crypto.ts';
import { addPerson, suspendWorker, verifyWorker } from '../../../worker/db/people.ts';
import {
  addShare,
  clearFailures,
  countTry,
  failRedeem,
  issuePatientCode,
  liveShares,
  PATIENT_CODE_LIFE,
  redeemPatientCode,
  SHARE_TRIES,
  stopShare,
  workerByCode,
} from '../../../worker/db/sharing.ts';
import { sqlite } from './sqlite.ts';

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const KEY = 'made-up-unit-test-code-key-0000000006';
const P = (n: number) => `+63900000000${n}`;
// Only access.ts makes a scope in worker/ (hygiene.test.ts); a test may stand in for it.
const scope = (patientId: string) => ({ patientId }) as unknown as PatientScope;
const patientBy = (id: string) => ({ userId: id, role: 'patient' as const });

function user(raw: DatabaseSync, id: string, phone: string): void {
  raw.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, ?, 1)').run(id, 'account', `${id}@users.invalid`, 'x', 'x', phone);
}

/** An admin, two patients and three workers: verified, not yet verified, and suspended. */
async function world() {
  const { db, raw } = sqlite();
  const people: [string, 'patient' | 'worker' | 'admin', number][] = [
    ['admin', 'admin', 9],
    ['p1', 'patient', 1],
    ['p2', 'patient', 2],
    ['w1', 'worker', 3],
    ['w2', 'worker', 4],
    ['w3', 'worker', 5],
  ];
  for (const [id, role, n] of people) {
    user(raw, id, P(n));
    if (role !== 'admin') await addPerson(db, NOW, 'r', { userId: id, role, displayName: `Sample ${id}`, lang: 'en', noticeVersion: 'care-draft-1', ...(role === 'worker' ? { facilityId: 'sample-facility' } : {}) });
  }
  const admin = { db, now: NOW, requestId: 'r', actorId: 'admin' };
  await verifyWorker(admin, 'w1', 'Called the facility', 'Sample w1');
  await verifyWorker(admin, 'w3', 'Called the facility', 'Sample w3');
  await suspendWorker(admin, 'w3');
  const code = (id: string) => (raw.prepare('SELECT share_code FROM workers WHERE user_id = ?').get(id) as { share_code: string }).share_code;
  const audit = () => raw.prepare("SELECT actor_id, actor_role, patient_id, action, target FROM audit_log WHERE action NOT IN ('signup', 'consent_agreed', 'worker_verified', 'worker_suspended') ORDER BY id").all();
  return { db, raw, code, audit };
}

describe("0006's tables", () => {
  it('refuse rows their CHECKs forbid', async () => {
    const { raw } = await world();
    expect(() => raw.prepare("INSERT INTO shares (id, patient_id, worker_id, created_via, created_at) VALUES ('s', 'p1', 'w1', 'qr', 1)").run()).toThrow(/CHECK/);
    expect(() => raw.prepare("INSERT INTO share_tries (user_id, hour_start, tries) VALUES ('w1', 1, -1)").run()).toThrow(/CHECK/);
    expect(() => raw.prepare("INSERT INTO share_tries (user_id, hour_start, tries, failures) VALUES ('w1', 1, 0, -1)").run()).toThrow(/CHECK/);
  });

  it('keep one live share per patient and health worker (shares_live)', async () => {
    const { raw } = await world();
    const add = (id: string) => raw.prepare("INSERT INTO shares (id, patient_id, worker_id, created_via, created_at) VALUES (?, 'p1', 'w1', 'worker_code', 1)").run(id);
    add('s1');
    expect(() => add('s2')).toThrow(/UNIQUE/);
    raw.prepare("UPDATE shares SET revoked_at = 2 WHERE id = 's1'").run();
    expect(() => add('s2')).not.toThrow();
  });

  it("go with the account: a patient's shares and codes, and a worker's shares (T15)", async () => {
    const { db, raw } = await world();
    await addShare(db, scope('p1'), 'w1', NOW, 'r');
    await addShare(db, scope('p2'), 'w1', NOW, 'r');
    await issuePatientCode(db, scope('p1'), KEY, NOW, 'r');
    raw.prepare('DELETE FROM "user" WHERE id = ?').run('p1');
    expect(raw.prepare('SELECT patient_id FROM shares').all()).toEqual([{ patient_id: 'p2' }]);
    expect(raw.prepare('SELECT count(*) AS n FROM patient_codes').get()).toEqual({ n: 0 });
    raw.prepare('DELETE FROM "user" WHERE id = ?').run('w1');
    expect(raw.prepare('SELECT count(*) AS n FROM shares').get()).toEqual({ n: 0 });
  });
});

describe('a health worker by their code (T5)', () => {
  it('finds a verified, active worker only', async () => {
    const { db, code } = await world();
    expect(await workerByCode(db, code('w1'))).toEqual({ userId: 'w1', displayName: 'Sample w1', facilityId: 'sample-facility' });
    expect(await workerByCode(db, code('w2'))).toBeNull();
    expect(await workerByCode(db, code('w3'))).toBeNull();
    expect(await workerByCode(db, 'ZZZZZZZZ')).toBeNull();
  });
});

describe('shares made by the patient, and stopped', () => {
  it('adds a share once; a repeat answers the live one with no second audit row (DB5)', async () => {
    const { db, audit } = await world();
    const first = await addShare(db, scope('p1'), 'w1', NOW, 'r');
    expect(first.added).toBe(true);
    expect(await addShare(db, scope('p1'), 'w1', NOW + 1, 'r')).toEqual({ id: first.id, added: false });
    expect(audit()).toEqual([{ actor_id: 'p1', actor_role: 'patient', patient_id: 'p1', action: 'share_added', target: `shares:${first.id}` }]);
    expect(await liveShares(db, scope('p1'))).toEqual([{ id: first.id, workerId: 'w1', displayName: 'Sample w1', facilityId: 'sample-facility', createdAt: NOW }]);
    expect(await liveShares(db, scope('p2'))).toEqual([]);
  });

  it("stops a share once, by its id or the worker's, and never another patient's (T4)", async () => {
    const { db, audit } = await world();
    const { id } = await addShare(db, scope('p1'), 'w1', NOW, 'r');
    expect(await stopShare(db, scope('p2'), { shareId: id }, patientBy('p2'), NOW + 1, 'r')).toBe(false);
    expect(await stopShare(db, scope('p1'), { shareId: id }, patientBy('p1'), NOW + 1, 'r')).toBe(true);
    // A repeat at the same instant, by the same patient, stops nothing and writes no second row.
    expect(await stopShare(db, scope('p1'), { shareId: id }, patientBy('p1'), NOW + 1, 'r')).toBe(false);
    expect(await liveShares(db, scope('p1'))).toEqual([]);
    // A new share after a stop is a new row (shares_live counts live ones only).
    const again = await addShare(db, scope('p1'), 'w1', NOW + 3, 'r');
    expect(again.added).toBe(true);
    expect(await stopShare(db, scope('p1'), { workerId: 'w1' }, { userId: 'w1', role: 'worker' }, NOW + 4, 'r')).toBe(true);
    expect(audit().filter((row) => (row as { action: string }).action === 'share_revoked')).toEqual([
      { actor_id: 'p1', actor_role: 'patient', patient_id: 'p1', action: 'share_revoked', target: `shares:${id}` },
      { actor_id: 'w1', actor_role: 'worker', patient_id: 'p1', action: 'share_revoked', target: `shares:${again.id}` },
    ]);
  });
});

describe("the patient's one-time code (5.3, T6)", () => {
  it('keeps only its HMAC; a new code expires the last one', async () => {
    const { db, raw } = await world();
    const first = await issuePatientCode(db, scope('p1'), KEY, NOW, 'r');
    expect(first.expiresAt).toBe(NOW + PATIENT_CODE_LIFE);
    expect(raw.prepare('SELECT code_hash FROM patient_codes').get()).toEqual({ code_hash: await hmac(KEY, 'patient_code', first.code) });
    const second = await issuePatientCode(db, scope('p1'), KEY, NOW + 1000, 'r');
    expect(await redeemPatientCode(db, 'w1', KEY, first.code, NOW + 2000, 'r')).toBeNull();
    expect(await redeemPatientCode(db, 'w1', KEY, second.code, NOW + 2000, 'r')).toMatchObject({ patientId: 'p1', added: true });
  });

  it('redeems once, by one worker, and makes the share; a used, expired or wrong code finds nothing', async () => {
    const { db, raw, audit } = await world();
    const { code } = await issuePatientCode(db, scope('p1'), KEY, NOW, 'r');
    const made = await redeemPatientCode(db, 'w1', KEY, code, NOW + 1, 'r');
    expect(made).toEqual({ patientId: 'p1', shareId: expect.any(String), added: true });
    expect(raw.prepare('SELECT patient_id, worker_id, created_via FROM shares').all()).toEqual([{ patient_id: 'p1', worker_id: 'w1', created_via: 'patient_code' }]);
    expect(await redeemPatientCode(db, 'w2', KEY, code, NOW + 2, 'r')).toBeNull();
    expect(await redeemPatientCode(db, 'w1', KEY, 'ZZZZZZZZ', NOW + 2, 'r')).toBeNull();
    const late = await issuePatientCode(db, scope('p2'), KEY, NOW, 'r');
    expect(await redeemPatientCode(db, 'w1', KEY, late.code, NOW + PATIENT_CODE_LIFE, 'r')).toBeNull();
    // No code or HMAC in any audit target (db/audit.ts).
    const rows = audit() as { action: string; target: string }[];
    expect(rows.map((row) => row.action)).toEqual(['patient_code_issued', 'patient_code_redeemed', 'share_added', 'patient_code_issued']);
    expect(rows.map((row) => row.target).filter((target) => /^shares:/.test(target) === false)).toEqual(['patient_codes', 'patient_codes', 'patient_codes']);
    expect(JSON.stringify(rows)).not.toContain(code);
  });

  it('uses the code all the same when the worker already has a live share', async () => {
    const { db } = await world();
    const live = await addShare(db, scope('p1'), 'w1', NOW, 'r');
    const { code } = await issuePatientCode(db, scope('p1'), KEY, NOW, 'r');
    expect(await redeemPatientCode(db, 'w1', KEY, code, NOW + 1, 'r')).toEqual({ patientId: 'p1', shareId: live.id, added: false });
    expect(await redeemPatientCode(db, 'w1', KEY, code, NOW + 2, 'r')).toBeNull();
  });
});

describe('sharing-code tries (5.4)', () => {
  it('allows 10 previews or redeems an hour, then refuses until the hour is over', async () => {
    const { db } = await world();
    for (let n = 0; n < SHARE_TRIES.perHour; n++) expect(await countTry(db, 'p1', false, NOW + n)).toEqual({ ok: true });
    expect(await countTry(db, 'p1', false, NOW + 30 * 60_000)).toEqual({ ok: false, retryAfterMs: 30 * 60_000 });
    expect(await countTry(db, 'p1', false, NOW + HOUR)).toEqual({ ok: true });
    // Another account counts on its own.
    expect(await countTry(db, 'w1', true, NOW)).toEqual({ ok: true });
  });

  it('locks redeeming for an hour after 5 failed redeems in a row; a success starts the count again', async () => {
    const { db } = await world();
    for (let n = 1; n <= 4; n++) {
      await countTry(db, 'w1', true, NOW);
      expect(await failRedeem(db, 'w1', NOW)).toBe(false);
    }
    await clearFailures(db, 'w1');
    for (let n = 1; n <= 4; n++) expect(await failRedeem(db, 'w1', NOW + 1)).toBe(false);
    expect(await failRedeem(db, 'w1', NOW + 1)).toBe(true);
    // Fresh hour for the count, so only the lock refuses.
    expect(await countTry(db, 'w1', true, NOW + HOUR - 1)).toEqual({ ok: false, retryAfterMs: 2 });
    expect(await countTry(db, 'w1', false, NOW + HOUR - 1)).toEqual({ ok: true });
    expect(await countTry(db, 'w1', true, NOW + 1 + HOUR)).toEqual({ ok: true });
  });
});
