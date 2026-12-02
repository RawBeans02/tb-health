// The retention job (worker/retention.ts) against the real schema, migrations 0001 to 0007
// (MY-CARE-PLAN 3.4): what each rule deletes and when, unused accounts, the run's audit row, and
// the scheduled handler's refusals. Every table is seeded at NOW (seed-all.ts), then the job runs
// just past each period. Made-up data only.
import { describe, expect, it, vi } from 'vitest';
import { makeApp } from '../../../worker/app.ts';
import type { PhoneKey } from '../../../worker/phone-key.ts';
import { INACTIVE_PER_RUN, PLACEHOLDERS, purge, RETENTION } from '../../../worker/retention.ts';
import { fakeAccounts, fakeEnv } from './fakes.ts';
import { person, rowsWith, seedPatient, seedWorker, type Seeded } from './seed-all.ts';
import { sqlite } from './sqlite.ts';

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

/** The seed, with every share ended unless `liveShares`: a live share keeps an account from the inactive rule. */
function seeded(patients = 2, liveShares = false) {
  const { db, raw } = sqlite();
  const w = person('ww3', 3);
  const admin = person('aa4', 4);
  seedWorker(raw, w, admin, NOW);
  const ps: Seeded[] = [];
  for (let i = 0; i < patients; i++) {
    const p = { ...person(`pp${i}x`, 5), phone: `+6390000${String(10_000 + i)}` };
    seedPatient(raw, p, w, NOW);
    ps.push(p);
  }
  if (!liveShares) raw.prepare('UPDATE shares SET revoked_at = ?').run(NOW);
  const keys = new Map([w, admin, ...ps].map((who) => [who.phone, who.key as PhoneKey]));
  const keyOf = async (phone: string) => keys.get(phone) ?? ('made-up-unknown' as PhoneKey);
  const count = (table: string) => (raw.prepare(`SELECT count(*) AS n FROM "${table}"`).get() as { n: number }).n;
  return { db, raw, w, admin, ps, keyOf, count };
}

describe('the retention job (retention.ts against the schema; 3.4)', () => {
  it('keeps everything a moment after it was written, and writes one retention_purge row with its counts', async () => {
    const { db, raw, keyOf, count } = seeded();
    const before = ['session', 'verification', 'codes', 'code_sends', 'login_guards', 'patient_codes', 'invitations', 'share_tries'].map(count);
    const purged = await purge(db, NOW + 1, 'made-up-run', keyOf);
    expect(Object.values(purged).every((n) => n === 0)).toBe(true);
    expect(['session', 'verification', 'codes', 'code_sends', 'login_guards', 'patient_codes', 'invitations', 'share_tries'].map(count)).toEqual(before);
    expect(raw.prepare("SELECT actor_id, actor_role, patient_id, target, request_id FROM audit_log WHERE action = 'retention_purge'").all()).toEqual([
      { actor_id: null, actor_role: 'system', patient_id: null, target: 'deleted=0,failed=0', request_id: 'made-up-run' },
    ]);
  });

  it('a day on: sessions, verifications and codes past their expiry, used or old one-time codes, and old share tries', async () => {
    const { db, keyOf, count } = seeded();
    const purged = await purge(db, NOW + DAY + 1, 'run', keyOf);
    expect(purged).toMatchObject({ sessions: 4, verifications: 8, codes: 4, patientCodes: 2, shareTries: 4, codeSends: 0, guards: 0, invitations: 0, accounts: 0, auditRows: 0 });
    for (const table of ['session', 'verification', 'codes', 'patient_codes', 'share_tries']) expect(count(table), table).toBe(0);
    expect(count('code_sends')).toBe(4);
  });

  it('two days on: code sends, which the caps look back a day for', async () => {
    const { db, keyOf, count } = seeded();
    expect((await purge(db, NOW + RETENTION.codeSendMs - 1, 'run', keyOf)).codeSends).toBe(0);
    expect((await purge(db, NOW + RETENTION.codeSendMs, 'run', keyOf)).codeSends).toBe(4);
    expect(count('code_sends')).toBe(0);
  });

  it('a guard or a share try waits for its lock to end; then the guard goes after its period', async () => {
    const { db, raw, ps, keyOf, count } = seeded();
    const later = NOW + RETENTION.guardMs;
    raw.prepare('UPDATE login_guards SET locked_until = ? WHERE phone_hmac = ?').run(later + 1, ps[0]!.key);
    raw.prepare('UPDATE share_tries SET locked_until = ? WHERE user_id = ?').run(later + 1, ps[0]!.userId);
    expect((await purge(db, later - 1, 'run', keyOf)).guards).toBe(0);
    expect(await purge(db, later, 'run', keyOf)).toMatchObject({ guards: 3, shareTries: 0 });
    expect(rowsWith(raw, 'login_guards', [ps[0]!.key]).length).toBe(1);
    expect(rowsWith(raw, 'share_tries', [ps[0]!.userId]).length).toBe(1);
    expect(await purge(db, later + 1, 'run', keyOf)).toMatchObject({ guards: 1, shareTries: 1 });
    expect(count('login_guards')).toBe(0);
  });

  it('invitations go after their period, counted from their use, revoking or expiry', async () => {
    const { db, raw, w, keyOf, count } = seeded();
    // The worker's invitation was used at NOW; a patient's (odd, but seeded) runs out at NOW + 1.
    expect((await purge(db, NOW + RETENTION.invitationMs - 1, 'run', keyOf)).invitations).toBe(0);
    expect((await purge(db, NOW + RETENTION.invitationMs, 'run', keyOf)).invitations).toBe(1);
    expect(rowsWith(raw, 'invitations', [w.phone])).toEqual([]);
    expect((await purge(db, NOW + RETENTION.invitationMs + 1, 'run', keyOf)).invitations).toBe(2);
    expect(count('invitations')).toBe(0);
  });

  it("deletes a patient's account unused for its period as the system, as their own deletion would; never a worker's or an admin's", async () => {
    const { db, raw, w, admin, ps, keyOf } = seeded();
    raw.prepare('UPDATE profiles SET last_seen_at = ? WHERE user_id = ?').run(NOW + DAY, ps[1]!.userId);
    const purged = await purge(db, NOW + RETENTION.inactiveMs, 'run', keyOf);
    expect(purged.accounts).toBe(1);
    expect(rowsWith(raw, 'profiles', [ps[0]!.mark])).toEqual([]);
    expect(rowsWith(raw, 'login_guards', [ps[0]!.key])).toEqual([]);
    expect(rowsWith(raw, 'profiles', [ps[1]!.mark]).length).toBe(1);
    expect(rowsWith(raw, 'profiles', [w.mark]).length).toBe(1);
    expect(rowsWith(raw, 'profiles', [admin.mark]).length).toBe(1);
    expect(raw.prepare("SELECT actor_id, actor_role, patient_id FROM audit_log WHERE action = 'account_deleted'").all()).toEqual([
      { actor_id: null, actor_role: 'system', patient_id: ps[0]!.userId },
    ]);
  });

  it(`deletes at most ${INACTIVE_PER_RUN} unused accounts a run, the longest unused first`, async () => {
    const { db, raw, ps, keyOf } = seeded(INACTIVE_PER_RUN + 1);
    raw.prepare('UPDATE profiles SET last_seen_at = ? WHERE user_id = ?').run(NOW + 1, ps[0]!.userId);
    expect((await purge(db, NOW + RETENTION.inactiveMs + 1, 'run', keyOf)).accounts).toBe(INACTIVE_PER_RUN);
    expect(rowsWith(raw, 'profiles', [ps[0]!.mark]).length).toBe(1);
    expect((await purge(db, NOW + RETENTION.inactiveMs + 2, 'run', keyOf)).accounts).toBe(1);
  });

  it('deletes audit rows after their period, keeping the deletions it just wrote', async () => {
    const { db, raw, keyOf } = seeded();
    const purged = await purge(db, NOW + RETENTION.auditMs, 'run', keyOf);
    expect(purged.auditRows).toBe(6);
    expect(raw.prepare('SELECT action FROM audit_log ORDER BY id').all()).toEqual([
      { action: 'consent_withdrawn' },
      { action: 'account_deleted' },
      { action: 'consent_withdrawn' },
      { action: 'account_deleted' },
      { action: 'retention_purge' },
    ]);
  });

  it("keeps an unused patient's account while a share is live: a health worker is following the record", async () => {
    const { db, raw, ps, keyOf } = seeded(2, true);
    raw.prepare('UPDATE shares SET revoked_at = ? WHERE patient_id = ?').run(NOW, ps[1]!.userId);
    expect((await purge(db, NOW + RETENTION.inactiveMs, 'run', keyOf)).accounts).toBe(1);
    expect(rowsWith(raw, 'profiles', [ps[0]!.mark]).length).toBe(1);
    expect(rowsWith(raw, 'profiles', [ps[1]!.mark])).toEqual([]);
  });

  it("keeps an unused patient's account for a share only while its health worker isn't suspended (review TB-R1, MC16)", async () => {
    const { db, raw, ps, keyOf } = seeded(3, true);
    // Two more health workers: one suspended (verified before), one not verified yet (after a PIN
    // reset or a rename). ps[2] keeps its share with the seed's worker, verified and active.
    const worker = (id: string, verifiedAt: number | null, suspendedAt: number | null) => {
      raw
        .prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, phoneNumber, phoneNumberVerified) VALUES (?, ?, ?, 0, ?, ?, NULL, 0)')
        .run(id, 'account', `${id}@users.invalid`, 'x', 'x');
      raw.prepare('INSERT INTO workers (user_id, facility_id, share_code, verified_at, suspended_at, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, 'sample-facility', `${id}-SHARECODE`, verifiedAt, suspendedAt, NOW);
    };
    worker('made-up-suspended-worker', NOW, NOW);
    worker('made-up-unverified-worker', null, null);
    raw.prepare('UPDATE shares SET worker_id = ? WHERE patient_id = ?').run('made-up-suspended-worker', ps[0]!.userId);
    raw.prepare('UPDATE shares SET worker_id = ? WHERE patient_id = ?').run('made-up-unverified-worker', ps[1]!.userId);
    expect(raw.prepare('SELECT count(*) AS n FROM shares WHERE revoked_at IS NULL').get()).toEqual({ n: 3 });
    expect((await purge(db, NOW + RETENTION.inactiveMs, 'run', keyOf)).accounts).toBe(1);
    expect(rowsWith(raw, 'profiles', [ps[0]!.mark])).toEqual([]);
    expect(rowsWith(raw, 'profiles', [ps[1]!.mark]).length).toBe(1);
    expect(rowsWith(raw, 'profiles', [ps[2]!.mark]).length).toBe(1);
  });

  it('logs a deletion that fails and goes on: the other accounts and the rest of the run still happen', async () => {
    const { db, raw, ps, keyOf, count } = seeded();
    raw.exec(`CREATE TRIGGER made_up_failure BEFORE DELETE ON "user" WHEN old.id = '${ps[0]!.userId}' BEGIN SELECT RAISE(ABORT, 'made-up failure'); END`);
    const purged = await purge(db, NOW + RETENTION.inactiveMs, 'run', keyOf);
    expect(purged).toMatchObject({ accounts: 1, failed: 1 });
    expect(rowsWith(raw, 'profiles', [ps[0]!.mark]).length).toBe(1);
    expect(rowsWith(raw, 'profiles', [ps[1]!.mark])).toEqual([]);
    expect(count('session')).toBe(0);
    // The run's row records the failure, so the night doesn't look like a clean one (review TB-R16).
    expect(raw.prepare("SELECT target FROM audit_log WHERE action = 'retention_purge'").all()).toEqual([{ target: 'deleted=1,failed=1' }]);
  });

  it("counts every deletion in the run's row, an unfinished sign-up's too (review TB-R16)", async () => {
    const { db, raw, ps, keyOf } = seeded(3);
    raw.prepare('DELETE FROM profiles WHERE user_id = ?').run(ps[2]!.userId);
    raw.exec(`CREATE TRIGGER made_up_failure BEFORE DELETE ON "user" WHEN old.id = '${ps[0]!.userId}' BEGIN SELECT RAISE(ABORT, 'made-up failure'); END`);
    expect(await purge(db, NOW + RETENTION.inactiveMs, 'run', keyOf)).toMatchObject({ accounts: 1, unfinished: 1, failed: 1 });
    expect(raw.prepare("SELECT target FROM audit_log WHERE action = 'retention_purge'").all()).toEqual([{ target: 'deleted=2,failed=1' }]);
  });

  it('deletes a sign-up that never made a profile once an invitation would have run out, with its number\'s rows', async () => {
    const { db, raw, ps, keyOf } = seeded();
    raw.prepare('DELETE FROM profiles WHERE user_id = ?').run(ps[0]!.userId);
    expect((await purge(db, NOW + RETENTION.unfinishedMs - 1, 'run', keyOf)).unfinished).toBe(0);
    expect((await purge(db, NOW + RETENTION.unfinishedMs, 'run', keyOf)).unfinished).toBe(1);
    expect(rowsWith(raw, 'user', [ps[0]!.mark])).toEqual([]);
    expect(rowsWith(raw, 'invitations', [ps[0]!.phone])).toEqual([]);
    expect(rowsWith(raw, 'profiles', [ps[1]!.mark]).length).toBe(1);
  });

  it('lists every period it calls a placeholder among its periods', () => {
    expect(PLACEHOLDERS.every((name) => name in RETENTION)).toBe(true);
  });
});

describe('the scheduled handler (app.ts)', () => {
  const app = makeApp([], () => fakeAccounts(null));
  const purgeRows = (raw: ReturnType<typeof sqlite>['raw']) => raw.prepare("SELECT count(*) AS n FROM audit_log WHERE action = 'retention_purge'").get();

  it('runs the job with good settings', async () => {
    const { db, raw } = sqlite();
    await app.scheduled(null, fakeEnv({ DB: db }));
    expect(purgeRows(raw)).toEqual({ n: 1 });
  });

  it('refuses production while a period is a placeholder, and a paused API, failing the run (review TB-R16)', async () => {
    const { db, raw } = sqlite();
    await expect(app.scheduled(null, fakeEnv({ DB: db, ENVIRONMENT: 'production', SITE_ORIGIN: 'https://example.org', ALPHA_TEST_CODE: undefined, PIN_COST: 'library' }))).rejects.toThrow(
      'retention: refused (retention_placeholders); nothing was deleted',
    );
    await expect(app.scheduled(null, fakeEnv({ DB: db, CARE_API: 'off' }))).rejects.toThrow('retention: refused (paused); nothing was deleted');
    expect(purgeRows(raw)).toEqual({ n: 0 });
  });

  it('fails the run when the job throws, or when a deletion failed, after writing what it could (review TB-R16)', async () => {
    const broken = { prepare: () => { throw new Error('made-up D1 failure'); }, batch: async () => { throw new Error('made-up D1 failure'); } };
    await expect(app.scheduled(null, fakeEnv({ DB: broken as unknown as ReturnType<typeof sqlite>['db'] }))).rejects.toThrow('made-up D1 failure');
    const { db, raw, ps } = seeded();
    raw.exec(`CREATE TRIGGER made_up_failure BEFORE DELETE ON "user" WHEN old.id = '${ps[0]!.userId}' BEGIN SELECT RAISE(ABORT, 'made-up failure'); END`);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW + RETENTION.inactiveMs);
    try {
      await expect(app.scheduled(null, fakeEnv({ DB: db }))).rejects.toThrow('retention: 1 deletion(s) failed');
    } finally {
      vi.useRealTimers();
    }
    expect(purgeRows(raw)).toEqual({ n: 1 });
    expect(rowsWith(raw, 'profiles', [ps[1]!.mark])).toEqual([]);
  });
});
