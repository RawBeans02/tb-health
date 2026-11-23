// Deleting an account (worker/db/erase.ts) against the real schema, migrations 0001 to 0007. Every
// table is seeded, the deletion runs, and the test lists the tables from the schema: nothing of
// the person may be left except what the deletion keeps on purpose (MY-CARE-PLAN T15). A new table
// fails the first test until the seed gives it rows and this file decides what happens to them.
import { describe, expect, it } from 'vitest';
import type { PhoneKey } from '../../../worker/codes.ts';
import { eraseAccount } from '../../../worker/db/erase.ts';
import { person, rowsWith, seedPatient, seedWorker, tableNames, type Seeded } from './seed-all.ts';
import { sqlite } from './sqlite.ts';

const NOW = 1_800_000_000_000;

/** What may still hold a deleted patient, and why (erase.ts). */
const KEPT: Record<string, string> = {
  audit_log: 'random ids only (T15)',
  code_sends: "the number's hash and a time, for the SMS caps, until the retention job's purge",
  signup_allowlist: "the alpha's made-up numbers: the admin's list, not the person's data",
};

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

const erase = (db: ReturnType<typeof sqlite>['db'], who: Seeded, by: 'self' | 'system') =>
  eraseAccount(db, NOW + 1, 'made-up-request', { userId: who.userId, role: 'patient', phone: who.phone, phoneKey: who.key as PhoneKey, by });

describe('deleting an account (db/erase.ts against every table; T15)', () => {
  it("seeds every table in the schema: the patient's rows in all but the health workers' own", () => {
    const { raw, p, w } = seeded();
    for (const table of tableNames(raw)) {
      const who = WORKERS_ONLY.includes(table) ? w : p;
      expect(rowsWith(raw, table, marks(who)).length, table).toBeGreaterThan(0);
    }
  });

  it('leaves nothing of the patient but what it keeps on purpose, and audits the withdrawal and the deletion', async () => {
    const { db, raw, p } = seeded();
    await erase(db, p, 'self');
    const left = tableNames(raw).filter((table) => rowsWith(raw, table, marks(p)).length > 0);
    expect(left.sort()).toEqual(Object.keys(KEPT).sort());
    // The audit log keeps ids only: never the number or its hash.
    expect(rowsWith(raw, 'audit_log', [p.phone, p.key])).toEqual([]);
    expect(raw.prepare('SELECT action, actor_id, actor_role, patient_id, target FROM audit_log WHERE at = ? ORDER BY id').all(NOW + 1)).toEqual([
      { action: 'consent_withdrawn', actor_id: p.userId, actor_role: 'patient', patient_id: p.userId, target: `consents:${p.mark}-consent` },
      { action: 'account_deleted', actor_id: p.userId, actor_role: 'patient', patient_id: p.userId, target: `user:${p.userId}` },
    ]);
  });

  it("leaves every other person's rows as they were, the health worker's included", async () => {
    const { db, raw, p, o, w } = seeded();
    const count = (who: Seeded) => Object.fromEntries(tableNames(raw).map((table) => [table, rowsWith(raw, table, marks(who)).filter((row) => !JSON.stringify(row).includes(p.mark)).length]));
    const before = { o: count(o), w: count(w) };
    await erase(db, p, 'self');
    expect(count(o)).toEqual(before.o);
    expect(count(w)).toEqual(before.w);
  });

  it('is written as the system when the retention job deletes an unused account', async () => {
    const { db, raw, p } = seeded();
    await erase(db, p, 'system');
    expect(raw.prepare('SELECT action, actor_id, actor_role, patient_id FROM audit_log WHERE at = ? ORDER BY id').all(NOW + 1)).toEqual([
      { action: 'consent_withdrawn', actor_id: null, actor_role: 'system', patient_id: p.userId },
      { action: 'account_deleted', actor_id: null, actor_role: 'system', patient_id: p.userId },
    ]);
  });

  it('ends whole or not at all: a failing statement leaves the account as it was', async () => {
    const { db, raw, p } = seeded();
    raw.exec("CREATE TRIGGER no_delete BEFORE DELETE ON \"user\" BEGIN SELECT RAISE(ABORT, 'made-up failure'); END");
    await expect(erase(db, p, 'self')).rejects.toThrow();
    expect(rowsWith(raw, 'codes', marks(p)).length).toBe(1);
    expect(raw.prepare('SELECT count(*) AS n FROM audit_log WHERE at = ?').get(NOW + 1)).toEqual({ n: 0 });
  });

  it("deletes a health worker's account the same way; what they wrote in patients' records stays, without their id", async () => {
    const { db, raw, p, w } = seeded();
    await eraseAccount(db, NOW + 1, 'made-up-request', { userId: w.userId, role: 'worker', phone: w.phone, phoneKey: w.key as PhoneKey, by: 'self' });
    const left = tableNames(raw).filter((table) => rowsWith(raw, table, marks(w)).length > 0);
    expect(left.sort()).toEqual(Object.keys(KEPT).sort());
    expect(raw.prepare('SELECT worker_id, worker_name FROM check_ins WHERE patient_id = ?').all(p.userId)).toEqual([{ worker_id: null, worker_name: 'Sample worker' }]);
    expect(raw.prepare('SELECT author_id, notes FROM consultations WHERE patient_id = ?').all(p.userId)).toEqual([{ author_id: null, notes: 'Sample note' }]);
    expect(raw.prepare('SELECT action, actor_id, actor_role, patient_id FROM audit_log WHERE at = ? ORDER BY id').all(NOW + 1)).toEqual([
      { action: 'consent_withdrawn', actor_id: w.userId, actor_role: 'worker', patient_id: null },
      { action: 'account_deleted', actor_id: w.userId, actor_role: 'worker', patient_id: null },
    ]);
  });
});
