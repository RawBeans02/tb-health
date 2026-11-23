// The retention job (MY-CARE-PLAN 3.4; phase E): how long My care keeps what. The Worker's
// scheduled handler (app.ts) runs it once a day. The periods marked PLACEHOLDER are decision 5's,
// set with a DPO. Until then production refuses to run (env.ts, T18), and so does this job.
import type { PhoneKey } from './codes.ts';
import { audit } from './db/audit.ts';
import type { Db } from './db/d1.ts';
import { eraseAccount } from './db/erase.ts';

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
} as const;

/** The periods that are still placeholders. Production refuses to run while this isn't empty. */
export const PLACEHOLDERS: readonly (keyof typeof RETENTION)[] = ['inactiveMs', 'auditMs', 'guardMs', 'invitationMs'];

/** The most unused accounts one run deletes, to stay inside a Worker's limits. The next run takes the rest. */
export const INACTIVE_PER_RUN = 25;

export interface Purged {
  accounts: number;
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
 * One run of the job. Unused patients' accounts go first, each in its own batch, deleted as the
 * person's own deletion would delete it (erase.ts). Then everything else goes in one batch, with
 * one `retention_purge` audit row for the run. `keyOf` makes a number's HMAC (codes.ts).
 */
export async function purge(db: Db, now: number, requestId: string, keyOf: (phone: string) => Promise<PhoneKey>): Promise<Purged> {
  const before = (ms: number) => now - ms;
  const unused = await db
    .prepare(
      `SELECT p.user_id, u."phoneNumber" AS phone FROM profiles p JOIN "user" u ON u.id = p.user_id
       WHERE p.role = 'patient' AND coalesce(p.last_seen_at, p.created_at) <= ?1
       ORDER BY coalesce(p.last_seen_at, p.created_at) LIMIT ?2`,
    )
    .bind(before(RETENTION.inactiveMs), INACTIVE_PER_RUN)
    .all<{ user_id: string; phone: string | null }>();
  for (const row of unused.results) {
    const phone = row.phone;
    await eraseAccount(db, now, requestId, { userId: row.user_id, role: 'patient', phone, phoneKey: phone === null ? null : await keyOf(phone), by: 'system' });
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
    audit(db, now, requestId, { actorId: null, actorRole: 'system', action: 'retention_purge', target: null }),
  ]);
  const count = (i: number) => results[i]?.results.length ?? 0;
  return {
    accounts: unused.results.length,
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
