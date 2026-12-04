// Deleting an account (worker/db/erase.ts) against the real schema, every migration applied. Every
// table is seeded, the deletion runs, and the test lists the tables from the schema: nothing of the
// person may be left except what the deletion keeps on purpose (MY-CARE-PLAN T15). A new table fails
// the first test until the seed gives it rows and this file decides what happens to them. Names
// carry the person's marker too, so a copied name is found like an id.
import { describe, expect, it } from 'vitest';
import type { PhoneKey } from '../../../worker/phone-key.ts';
import { eraseAccount, type Erase } from '../../../worker/db/erase.ts';
import { nameOf, person, rowsWith, seedPatient, seedWorker, tableNames, type Seeded } from './seed-all.ts';
import { sqlite } from './sqlite.ts';

const NOW = 1_800_000_000_000;

/** What may still hold a deleted person, and why (erase.ts). */
const KEPT: Record<string, string> = {
  audit_log: 'random ids only (T15)',
  code_sends: "the number's hash and a time, for the SMS caps, until the retention job's purge",
  signup_allowlist: "the alpha's made-up numbers: the admin's list, not the person's data",
};

/**
 * What a deleted health worker also leaves: their name where a patient's record shows it (the
 * phase E plan, 1.3). That's on check-ins, answers, and the visit notes they wrote
 * (consultations.seen_by; review TB-R19). The owner decided it stays (decision MC10).
 */
const WORKER_NAME_KEPT = ['check_ins', 'consultations', 'questions'];

/** Only health workers have a row here. */
const WORKERS_ONLY = ['workers'];

const marks = (who: Seeded) => [who.mark, who.phone, who.key];

function seeded() {
  const { db, raw } = sqlite();
  const p = person('pp1', 1);
  const o = person('oo2', 2);
  const w = person('ww3', 3);
  const admin = person('aa4', 4);
  seedWorker(raw, w, admin, NOW);
  seedPatient(raw, p, w, NOW);
  seedPatient(raw, o, w, NOW);
  return { db, raw, p, o, w, admin };
}

type Db = ReturnType<typeof sqlite>['db'];
const erase = (db: Db, who: Seeded, role: Erase['role'], extra: Partial<Erase> = {}) =>
  eraseAccount(db, NOW + 1, 'made-up-request', { userId: who.userId, role, phone: who.phone, phoneKey: who.key as PhoneKey, by: 'self', ...extra });

/** Every row of every table holding `who`, as text, leaving out rows that also hold `except`. */
const snapshot = (raw: ReturnType<typeof sqlite>['raw'], who: Seeded, except: Seeded) =>
  Object.fromEntries(tableNames(raw).map((table) => [table, rowsWith(raw, table, marks(who)).map((row) => JSON.stringify(row)).filter((row) => !row.includes(except.mark)).sort()]));

const auditAt = (raw: ReturnType<typeof sqlite>['raw']) => raw.prepare('SELECT action, actor_id, actor_role, patient_id, target FROM audit_log WHERE at = ? ORDER BY id').all(NOW + 1);

describe('deleting an account (db/erase.ts against every table; T15)', () => {
  it("seeds every table in the schema: the patient's rows in all but the health workers' own", () => {
    const { raw, p, w } = seeded();
    for (const table of tableNames(raw)) {
      const who = WORKERS_ONLY.includes(table) ? w : p;
      expect(rowsWith(raw, table, marks(who)).length, table).toBeGreaterThan(0);
    }
  });

  it("leaves nothing of a patient but what it keeps on purpose, and audits the withdrawal and the deletion", async () => {
    const { db, raw, p } = seeded();
    expect(await erase(db, p, 'patient')).toBe(true);
    const left = tableNames(raw).filter((table) => rowsWith(raw, table, marks(p)).length > 0);
    expect(left.sort()).toEqual(Object.keys(KEPT).sort());
    // The audit log keeps ids only: never the number, its hash or the name.
    expect(rowsWith(raw, 'audit_log', [p.phone, p.key, nameOf(p, 'patient')])).toEqual([]);
    expect(auditAt(raw)).toEqual([
      { action: 'consent_withdrawn', actor_id: p.userId, actor_role: 'patient', patient_id: p.userId, target: `consents:${p.mark}-consent` },
      { action: 'account_deleted', actor_id: p.userId, actor_role: 'patient', patient_id: p.userId, target: `user:${p.userId}` },
    ]);
  });

  it("leaves every other person's rows exactly as they were, the health worker's included", async () => {
    const { db, raw, p, o, w } = seeded();
    const before = { o: snapshot(raw, o, p), w: snapshot(raw, w, p) };
    await erase(db, p, 'patient');
    expect(snapshot(raw, o, p)).toEqual(before.o);
    expect(snapshot(raw, w, p)).toEqual(before.w);
  });

  it("deletes a health worker's account the same way; their name stays only where a patient's record shows it, without their id", async () => {
    const { db, raw, p, w } = seeded();
    expect(await erase(db, w, 'worker')).toBe(true);
    const left = tableNames(raw).filter((table) => rowsWith(raw, table, marks(w)).length > 0);
    expect(left.sort()).toEqual([...Object.keys(KEPT), ...WORKER_NAME_KEPT].sort());
    expect(rowsWith(raw, 'check_ins', [w.mark]).map((row) => [row['worker_id'], row['worker_name']])).toEqual([
      [null, nameOf(w, 'worker')],
      [null, nameOf(w, 'worker')],
    ]);
    expect(rowsWith(raw, 'questions', [w.mark]).map((row) => [row['answered_by'], row['answered_by_name']])).toEqual([
      [null, nameOf(w, 'worker')],
      [null, nameOf(w, 'worker')],
    ]);
    expect(raw.prepare('SELECT author_id, seen_by, notes FROM consultations WHERE patient_id = ?').all(p.userId)).toEqual([{ author_id: null, seen_by: nameOf(w, 'worker'), notes: 'Sample note' }]);
    expect(auditAt(raw)).toEqual([
      { action: 'consent_withdrawn', actor_id: w.userId, actor_role: 'worker', patient_id: null, target: `consents:${w.mark}-consent` },
      { action: 'account_deleted', actor_id: w.userId, actor_role: 'worker', patient_id: null, target: `user:${w.userId}` },
    ]);
  });

  it("deletes a patient's and a health worker's account for an admin as their own deletion would, the admin named in the audit rows (review TB-R14)", async () => {
    for (const [target, role, kept] of [
      ['p', 'patient', []],
      ['w', 'worker', WORKER_NAME_KEPT],
    ] as const) {
      const world = seeded();
      const { db, raw, admin } = world;
      const who = world[target];
      // Everyone else's rows stay as they were. A health worker's deletion sets their id to null on
      // their patients' rows, as their own deletion does (above), so then only the admin's are compared.
      const others = (target === 'p' ? (['o', 'w', 'admin'] as const) : (['admin'] as const)).map((name) => world[name]);
      const before = others.map((other) => snapshot(raw, other, who));
      expect(await erase(db, who, role, { by: { admin: admin.userId } })).toBe(true);
      // Every table, as for their own deletion: only what it keeps on purpose holds them.
      const left = tableNames(raw).filter((table) => rowsWith(raw, table, marks(who)).length > 0);
      expect(left.sort(), role).toEqual([...Object.keys(KEPT), ...kept].sort());
      expect(others.map((other) => snapshot(raw, other, who)), role).toEqual(before);
      const patientId = role === 'patient' ? who.userId : null;
      expect(auditAt(raw), role).toEqual([
        { action: 'consent_withdrawn', actor_id: admin.userId, actor_role: 'admin', patient_id: patientId, target: `consents:${who.mark}-consent` },
        { action: 'account_deleted', actor_id: admin.userId, actor_role: 'admin', patient_id: patientId, target: `user:${who.userId}` },
      ]);
    }
  });

  it("never deletes an admin's account for an admin, even when the role read before the batch missed it (review TB-R14)", async () => {
    const { db, raw, p, admin } = seeded();
    const before = snapshot(raw, admin, p);
    expect(await erase(db, admin, null, { by: { admin: admin.userId } })).toBe(false);
    expect(snapshot(raw, admin, p)).toEqual(before);
    expect(auditAt(raw)).toEqual([]);
  });

  it('is written as the system when the retention job deletes an unused account', async () => {
    const { db, raw, p } = seeded();
    raw.prepare('UPDATE shares SET revoked_at = ? WHERE patient_id = ?').run(NOW, p.userId);
    expect(await erase(db, p, 'patient', { by: 'system', only: { when: 'unused', before: NOW } })).toBe(true);
    expect(auditAt(raw).map((row) => [(row as Record<string, unknown>)['action'], (row as Record<string, unknown>)['actor_role'], (row as Record<string, unknown>)['actor_id']])).toEqual([
      ['consent_withdrawn', 'system', null],
      ['account_deleted', 'system', null],
    ]);
  });

  it("does nothing, and writes no audit row, once the job's condition no longer holds", async () => {
    const { db, raw, p } = seeded();
    // A live share: a health worker is following the record.
    expect(await erase(db, p, 'patient', { by: 'system', only: { when: 'unused', before: NOW } })).toBe(false);
    raw.prepare('UPDATE shares SET revoked_at = ? WHERE patient_id = ?').run(NOW, p.userId);
    // Used since the job picked the account.
    expect(await erase(db, p, 'patient', { by: 'system', only: { when: 'unused', before: NOW - 1 } })).toBe(false);
    // A profile, so the sign-up wasn't left unfinished.
    expect(await erase(db, p, 'patient', { by: 'system', only: { when: 'unfinished' } })).toBe(false);
    expect(auditAt(raw)).toEqual([]);
    expect(rowsWith(raw, 'codes', marks(p)).length).toBe(1);
  });

  it("lets a live share keep the account inside the batch only while its health worker isn't suspended (review TB-R1, MC16)", async () => {
    const unused = { by: 'system', only: { when: 'unused', before: NOW } } as const;
    // The seed's worker is verified and active: the share keeps the account.
    const verified = seeded();
    expect(await erase(verified.db, verified.p, 'patient', unused)).toBe(false);
    // Not verified yet (after a PIN reset or a rename): an admin can verify them again, so it still keeps it.
    const unverified = seeded();
    unverified.raw.prepare('UPDATE workers SET verified_at = NULL, verified_by = NULL WHERE user_id = ?').run(unverified.w.userId);
    expect(await erase(unverified.db, unverified.p, 'patient', unused)).toBe(false);
    expect(auditAt(unverified.raw)).toEqual([]);
    // Suspended: nobody can follow the record, so the share keeps nothing.
    const suspended = seeded();
    suspended.raw.prepare('UPDATE workers SET suspended_at = ? WHERE user_id = ?').run(NOW, suspended.w.userId);
    expect(await erase(suspended.db, suspended.p, 'patient', unused)).toBe(true);
    expect(rowsWith(suspended.raw, 'profiles', [suspended.p.mark])).toEqual([]);
  });

  it('writes no second set of audit rows when the account is already gone', async () => {
    const { db, raw, p } = seeded();
    expect(await erase(db, p, 'patient')).toBe(true);
    expect(await erase(db, p, 'patient')).toBe(false);
    expect(auditAt(raw).length).toBe(2);
  });

  it("deletes a sign-up that never made a profile, the number's rows included", async () => {
    const { db, raw, p } = seeded();
    raw.prepare('DELETE FROM profiles WHERE user_id = ?').run(p.userId);
    expect(await erase(db, p, null, { by: 'system', only: { when: 'unfinished' } })).toBe(true);
    expect(tableNames(raw).filter((table) => rowsWith(raw, table, marks(p)).length > 0).sort()).toEqual(Object.keys(KEPT).sort());
  });

  it("keeps the number's open invitation when the sign-up's own retry erases a sign-up that never made a profile, and opens again one it spent (G1-3)", async () => {
    const { db, raw, p } = seeded();
    raw.prepare('DELETE FROM profiles WHERE user_id = ?').run(p.userId);
    raw
      .prepare('INSERT INTO invitations (id, code_hash, phone_e164, facility_id, created_at, expires_at, used_by, used_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?5)')
      .run(`${p.mark}-spent`, `${p.mark}-spent-hmac`, p.phone, 'sample-facility', NOW, NOW + 1, p.userId);
    expect(await erase(db, p, null, { by: 'system', only: { when: 'unfinished' }, signupRetry: true })).toBe(true);
    expect(raw.prepare('SELECT id, used_by, used_at FROM invitations WHERE phone_e164 = ? ORDER BY id').all(p.phone)).toEqual([
      { id: `${p.mark}-invitation`, used_by: null, used_at: null },
      { id: `${p.mark}-spent`, used_by: null, used_at: null },
    ]);
    expect(rowsWith(raw, 'codes', marks(p))).toEqual([]);
  });

  it('ends whole or not at all in one batch (D1 runs a batch as a transaction; here, the stand-in does)', async () => {
    const { db, raw, p } = seeded();
    raw.exec("CREATE TRIGGER no_delete BEFORE DELETE ON \"user\" BEGIN SELECT RAISE(ABORT, 'made-up failure'); END");
    await expect(erase(db, p, 'patient')).rejects.toThrow();
    expect(rowsWith(raw, 'codes', marks(p)).length).toBe(1);
    expect(auditAt(raw)).toEqual([]);
  });
});
