// The retention job on a running Worker, with the API tests' settings (RUNBOOK 9.1; phase F's G6):
// run.sh starts the real Worker with Wrangler's --test-scheduled on a local D1 of its own (the job
// deletes across the whole database, so it shares none with the other API files), and this file
// seeds it (seed.ts), runs the job once through /__scheduled, and checks what went and what stayed
// against tests/unit/care/retention.test.ts, table by table, with the audit rows the run wrote.
import { DatabaseSync } from 'node:sqlite';
import { beforeAll, describe, expect, it } from 'vitest';
import { rowsWith } from '../../unit/care/seed-all.ts';
import { admin, D1_FILE, fresh, gone, kept, phoneKey, retentionLines, runJob, seed, settle, shared, unfinished, worker } from './seed.ts';

const read = <T = Record<string, unknown>>(sql: string, ...params: string[]): T[] => {
  const raw = new DatabaseSync(D1_FILE, { readOnly: true });
  try {
    return raw.prepare(sql).all(...params) as T[];
  } finally {
    raw.close();
  }
};
const column = (sql: string): string[] => read<{ v: string }>(sql).map((row) => row.v).sort();
/** Every row of the record that holds a person's marker, table by table, as before the run. */
function recordOf(mark: string): Record<string, number> {
  const raw = new DatabaseSync(D1_FILE, { readOnly: true });
  try {
    const tables = ['patients', 'stage_changes', 'medicines', 'medicine_times', 'doses', 'consultations', 'results', 'feelings', 'feeling_items', 'missed_reasons', 'weights', 'questions', 'households', 'check_ins', 'shares', 'consents', 'profiles', 'account'];
    return Object.fromEntries(tables.map((table) => [table, rowsWith(raw, table, [mark]).length]));
  } finally {
    raw.close();
  }
}

let before: Record<string, Record<string, number>> = {};

beforeAll(async () => {
  seed();
  before = Object.fromEntries([gone, kept, shared, fresh].map((who) => [who.mark, recordOf(who.mark)]));
  const ran = await runJob();
  expect(ran.status).toBe(200);
  await settle();
});

describe('the retention job on a running Worker, with good settings (RUNBOOK 9.1)', () => {
  it('ran without refusing or failing: no retention line in the log', () => {
    expect(retentionLines()).toEqual([]);
  });

  it('deleted sessions, verifications and sign-in codes past their expiry, and kept the rest', () => {
    expect(column('SELECT id AS v FROM "session"')).toEqual(['b-session-inside', `${fresh.mark}-session`]);
    expect(column('SELECT id AS v FROM "verification"')).toEqual(['b-verification-inside', `${fresh.mark}-verification-otp`, `${fresh.mark}-verification-reset`]);
    expect(column('SELECT phone_hmac AS v FROM codes')).toEqual(['b-codes-inside', fresh.key].sort());
  });

  it('deleted code sends two days on, guards 30 days after their last try once unlocked, and share tries a day on once unlocked', () => {
    expect(column('SELECT phone_hmac AS v FROM code_sends')).toEqual(['b-sends-inside', fresh.key].sort());
    // The guards of the deleted accounts (recent, found by the number's HMAC) went with them.
    expect(column('SELECT phone_hmac AS v FROM login_guards')).toEqual(['b-guard-inside', 'b-guard-locked', fresh.key, phoneKey(unfinished.inside.phone)].sort());
    expect(column('SELECT user_id AS v FROM share_tries')).toEqual([worker.userId, shared.userId, fresh.userId].sort());
  });

  it("deleted a patient's one-time codes a day after use or expiry, and invitations 30 days after use, revoking or expiry", () => {
    expect(column('SELECT code_hash AS v FROM patient_codes')).toEqual(['b-pcode-expired-inside', `${fresh.mark}-patient-code-hmac`].sort());
    expect(column('SELECT id AS v FROM invitations')).toEqual(['b-inv-expired-inside', 'b-inv-revoked-inside', 'b-inv-used-inside', `${fresh.mark}-invitation`, `${unfinished.inside.id}-invitation`].sort());
  });

  it("deleted the patient unused past the period as their own deletion would, and kept the others, a shared one, the worker's and the admin's", () => {
    expect(column('SELECT id AS v FROM "user"')).toEqual([admin.userId, worker.userId, kept.userId, shared.userId, fresh.userId, unfinished.inside.id].sort());
    expect(recordOf(gone.mark)).toEqual(Object.fromEntries(Object.keys(before[gone.mark]!).map((table) => [table, 0])));
    expect(Object.values(before[gone.mark]!).every((n) => n > 0)).toBe(true);
    for (const who of [kept, shared, fresh]) expect(recordOf(who.mark), who.mark).toEqual(before[who.mark]);
  });

  it('wrote one retention_purge row and the deletions\' rows as the system, and deleted audit rows past their period', () => {
    expect(read("SELECT actor_id, actor_role, patient_id, target FROM audit_log WHERE action IN ('retention_purge', 'account_deleted', 'consent_withdrawn') ORDER BY id")).toEqual([
      { actor_id: null, actor_role: 'system', patient_id: gone.userId, target: `consents:${gone.mark}-consent` },
      { actor_id: null, actor_role: 'system', patient_id: gone.userId, target: `user:${gone.userId}` },
      { actor_id: null, actor_role: 'system', patient_id: null, target: `user:${unfinished.past.id}` },
      // The run's counts: the unused patient and the unfinished sign-up, and no failure (review TB-R16).
      { actor_id: null, actor_role: 'system', patient_id: null, target: 'deleted=2,failed=0' },
    ]);
    expect(read("SELECT target FROM audit_log WHERE target LIKE 'b:audit-%'")).toEqual([{ target: 'b:audit-inside' }]);
    // seed-all.ts's own rows: gone for the people seeded 800 days ago, kept for the newer ones.
    const targets = (...who: { userId: string }[]) => who.map((w) => `profiles:${w.userId}`);
    expect(read('SELECT count(*) AS n FROM audit_log WHERE target IN (?, ?, ?)', ...targets(admin, worker, shared))).toEqual([{ n: 0 }]);
    expect(read('SELECT count(*) AS n FROM audit_log WHERE target IN (?, ?)', ...targets(kept, fresh))).toEqual([{ n: 2 }]);
    expect(read("SELECT patient_id FROM audit_log WHERE action = 'record_viewed' ORDER BY at")).toEqual([{ patient_id: kept.userId }, { patient_id: fresh.userId }]);
  });
});

