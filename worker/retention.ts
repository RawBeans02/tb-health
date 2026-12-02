// The retention job (MY-CARE-PLAN 3.4; phase E): how long My care keeps what. The Worker's
// scheduled handler (app.ts) runs it once a day. The periods marked PLACEHOLDER are decision 5's,
// set with a DPO. Until then production refuses to run (env.ts, T18), and so does this job.
import { audit } from './db/audit.ts';
import type { Db } from './db/d1.ts';
import { eraseAccount, keepingShare, type Erase } from './db/erase.ts';
import { logError } from './log.ts';
import type { PhoneKey } from './phone-key.ts';

const DAY = 24 * 60 * 60 * 1000;

export const RETENTION = {
  /** A patient's account unused this long is deleted (3.4: 24 months). PLACEHOLDER (decision 5). */
  inactiveMs: 730 * DAY,
  /** Audit rows (3.4: "a fixed period", which the plan doesn't name). PLACEHOLDER (decision 5). */
  auditMs: 730 * DAY,
  /** A sign-in guard, after its last counted try, once it isn't locked (3.4). PLACEHOLDER (decision 5). */
  guardMs: 30 * DAY,
  /** An invitation, after it was used, revoked or ran out: each holds a phone number. PLACEHOLDER (decision 5). */
  invitationMs: 30 * DAY,
  /** A code send: the caps look back a day (codes.ts). */
  codeSendMs: 2 * DAY,
  /** A patient's one-time code, after it was used or ran out. */
  patientCodeMs: DAY,
  /** A user's share tries, after their counted hour, once they aren't locked. */
  shareTryMs: DAY,
  /** A sign-up that never made a profile: its number and PIN's hash, kept as long as an invitation lives (people.ts). */
  unfinishedMs: 7 * DAY,
} as const;

/** The periods that are still placeholders. Production refuses to run while this isn't empty. */
export const PLACEHOLDERS: readonly (keyof typeof RETENTION)[] = ['inactiveMs', 'auditMs', 'guardMs', 'invitationMs'];

/** The most unused accounts one run deletes, to stay inside a Worker's limits. The next run takes the rest. */
export const INACTIVE_PER_RUN = 25;

export interface Purged {
  /** Patients' unused accounts deleted. */
  accounts: number;
  /** Sign-ups that never made a profile, deleted. */
  unfinished: number;
  /** Deletions that failed: each is logged, and the rest of the run goes on. */
  failed: number;
  sessions: number;
  verifications: number;
  codes: number;
  codeSends: number;
  guards: number;
  patientCodes: number;
  invitations: number;
  shareTries: number;
  auditRows: number;
}

/**
 * One run of the job. Patients' unused accounts go first, each in its own batch, deleted as the
 * person's own deletion would delete it (erase.ts). A patient with a live share to a health worker
 * who isn't suspended isn't deleted for not using the app: that worker is following their record
 * (keepingShare in erase.ts; review TB-R1, decision MC16; the DPO confirms the rule with EQ2).
 * Each deletion checks its condition again inside its batch, so someone who comes back while
 * the job runs keeps their account. Then sign-ups that never made a profile go. Then everything
 * else goes in one batch, with one `retention_purge` audit row for the run, whose target holds the
 * run's counts as `deleted=<n>,failed=<m>`, numbers only (review TB-R16): `deleted` counts the
 * accounts it deleted, unused patients' and unfinished sign-ups' together, and `failed` the
 * deletions that failed. A failed deletion is logged and skipped, so it can't stop the rest.
 * `keyOf` makes a number's HMAC (codes.ts).
 */
export async function purge(db: Db, now: number, requestId: string, keyOf: (phone: string) => Promise<PhoneKey>): Promise<Purged> {
  const before = (ms: number) => now - ms;
  let failed = 0;
  const erase = async (who: Omit<Erase, 'phoneKey' | 'by'>): Promise<boolean> => {
    try {
      return await eraseAccount(db, now, requestId, { ...who, phoneKey: who.phone === null ? null : await keyOf(who.phone), by: 'system' });
    } catch {
      failed += 1;
      logError('retention', 500, 'erase_failed', requestId);
      return false;
    }
  };
  const unusedBefore = before(RETENTION.inactiveMs);
  const unused = await db
    .prepare(
      `SELECT p.user_id, u."phoneNumber" AS phone FROM profiles p JOIN "user" u ON u.id = p.user_id
       WHERE p.role = 'patient' AND coalesce(p.last_seen_at, p.created_at) <= ?1
         AND NOT ${keepingShare('p.user_id')}
       ORDER BY coalesce(p.last_seen_at, p.created_at) LIMIT ?2`,
    )
    .bind(unusedBefore, INACTIVE_PER_RUN)
    .all<{ user_id: string; phone: string | null }>();
  let accounts = 0;
  for (const row of unused.results) {
    if (await erase({ userId: row.user_id, role: 'patient', phone: row.phone, only: { when: 'unused', before: unusedBefore } })) accounts += 1;
  }
  const half = await db
    .prepare(
      `SELECT u.id, u."phoneNumber" AS phone FROM "user" u
       WHERE NOT EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = u.id) AND u."createdAt" <= ?1
       ORDER BY u."createdAt" LIMIT ?2`,
    )
    .bind(new Date(before(RETENTION.unfinishedMs)).toISOString(), INACTIVE_PER_RUN)
    .all<{ id: string; phone: string | null }>();
  let unfinished = 0;
  for (const row of half.results) {
    if (await erase({ userId: row.id, role: null, phone: row.phone, only: { when: 'unfinished' } })) unfinished += 1;
  }
  // The library writes its times as ISO 8601 text (0001), which sorts as it reads.
  const nowIso = new Date(now).toISOString();
  const results = await db.batch([
    db.prepare('DELETE FROM "session" WHERE "expiresAt" <= ?1 RETURNING 1').bind(nowIso),
    db.prepare('DELETE FROM "verification" WHERE "expiresAt" <= ?1 RETURNING 1').bind(nowIso),
    db.prepare('DELETE FROM codes WHERE expires_at <= ?1 RETURNING 1').bind(now),
    db.prepare('DELETE FROM code_sends WHERE sent_at <= ?1 RETURNING 1').bind(before(RETENTION.codeSendMs)),
    db
      .prepare('DELETE FROM login_guards WHERE coalesce(last_try_at, window_start) <= ?1 AND (locked_until IS NULL OR locked_until <= ?2) RETURNING 1')
      .bind(before(RETENTION.guardMs), now),
    db.prepare('DELETE FROM patient_codes WHERE coalesce(used_at, expires_at) <= ?1 RETURNING 1').bind(before(RETENTION.patientCodeMs)),
    db.prepare('DELETE FROM invitations WHERE coalesce(used_at, revoked_at, expires_at) <= ?1 RETURNING 1').bind(before(RETENTION.invitationMs)),
    db.prepare('DELETE FROM share_tries WHERE hour_start <= ?1 AND (locked_until IS NULL OR locked_until <= ?2) RETURNING 1').bind(before(RETENTION.shareTryMs), now),
    // The only code that deletes audit rows (3.2; the hygiene test holds it to this file).
    db.prepare('DELETE FROM audit_log WHERE at <= ?1 RETURNING 1').bind(before(RETENTION.auditMs)),
    audit(db, now, requestId, { actorId: null, actorRole: 'system', action: 'retention_purge', target: `deleted=${accounts + unfinished},failed=${failed}` }),
  ]);
  const count = (i: number) => results[i]?.results.length ?? 0;
  return {
    accounts,
    unfinished,
    failed,
    sessions: count(0),
    verifications: count(1),
    codes: count(2),
    codeSends: count(3),
    guards: count(4),
    patientCodes: count(5),
    invitations: count(6),
    shareTries: count(7),
    auditRows: count(8),
  };
}
