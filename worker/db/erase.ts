// Deleting an account (MY-CARE-PLAN T15; phase E). Withdrawing consent and deleting are one
// action, in one batch, so it ends whole or not at all.
//
// The library's user row cascades (0001 to 0006, ON DELETE CASCADE) to:
// - the profile and the consents;
// - the patient's record and everything in it, the shares and the patient's codes;
// - a health worker's row;
// - the sessions, the library's account row (the PIN's hash) and the share tries.
// Rows other people wrote keep their content, with the deleted person's id set to null. A health
// worker's name stays where a patient's record shows it: on check-ins, answers, and the visit
// notes they wrote, as `consultations.seen_by` (the phase E plan, 1.3; review TB-R19). W68
// tells the worker that what they wrote stays. The owner decided the name stays too (decision
// MC10); the DPO may revisit it with the retention periods (decision 5).
//
// What the phone number keys goes in the same batch:
// - its codes and its sign-in guard;
// - the library's verification rows, which it names after the number;
// - any invitation for it, but on the sign-up's own retry (signupRetry): then the number's
//   invitations stay, and one the half-made sign-up spent opens again, for the retry (G1-3).
//
// Two things stay:
// - code_sends: a hash of the number and a time, kept for the SMS caps until the retention job
//   purges it (worker/retention.ts);
// - audit_log: it holds only random ids (T15), and the rows written here say what happened.
// The alpha's allow-list keeps its made-up numbers: it's the admin's list, not the person's data.
import type { PhoneKey } from '../phone-key.ts';
import { auditWhen } from './audit.ts';
import type { Db, Stmt } from './d1.ts';

export interface Erase {
  userId: string;
  /** Null for an account whose sign-up never made a profile. */
  role: 'patient' | 'worker' | 'admin' | null;
  /** The account's number, in E.164, as the library holds it; null if it has none. A null matches no row. */
  phone: string | null;
  /** The number's HMAC, as codes.ts makes it; null with no number. */
  phoneKey: PhoneKey | null;
  /**
   * The person, the retention job, or an admin, by their user id: the alpha's admin erase
   * (POST /admin/accounts/erase; review TB-R14). Only the audit rows' actor differs.
   */
  by: 'self' | 'system' | { admin: string };
  /**
   * The retention job's condition, checked again inside the batch, so a person who used the app,
   * or shared their record, after the job picked them keeps their account (retention.ts):
   * - `unused`: the profile is still unused since `before`, and no share keeps it (keepingShare);
   * - `unfinished`: the sign-up still has no profile.
   */
  only?: { when: 'unused'; before: number } | { when: 'unfinished' };
  /**
   * The sign-up's own retry, clearing the half-made user before it signs up again (routes/auth.ts
   * postSignup; G1-3): the number's invitations stay, so a health worker's open one still works,
   * and one this user spent opens again (people.ts openInvitation lets the retry find it). The
   * retention job, an admin's erase and a person's own deletion never pass it.
   */
  signupRetry?: true;
}

/**
 * SQL that holds while a share keeps an unused patient's account from the retention job: a live
 * share whose health worker isn't suspended (review TB-R1; decision MC16). A suspended worker
 * gets 404 on the patient's record and can't end the share, so nobody is following it. A worker
 * who isn't verified yet still counts: an admin can verify them again. The job's pick
 * (retention.ts) and the check inside the deletion's batch (below) both use this one condition.
 * `patient` is the SQL for the patient's user id.
 */
export const keepingShare = (patient: string): string =>
  `EXISTS (SELECT 1 FROM shares s JOIN workers w ON w.user_id = s.worker_id WHERE s.patient_id = ${patient} AND s.revoked_at IS NULL AND w.suspended_at IS NULL)`;

/** SQL that holds while the batch should still delete (`?u` is the user id's place, `?c` the cutoff's). */
function condition(who: Erase, u: number): { sql: string; params: unknown[] } {
  // An admin's erase never takes an admin's account: checked again inside the batch, so a role read
  // before it can't let one through (review TB-R14).
  const notAdmin = typeof who.by === 'object' ? ` AND NOT EXISTS (SELECT 1 FROM profiles WHERE user_id = ?${u} AND role = 'admin')` : '';
  const exists = `EXISTS (SELECT 1 FROM "user" WHERE id = ?${u})${notAdmin}`;
  if (!who.only) return { sql: exists, params: [] };
  if (who.only.when === 'unfinished') return { sql: `${exists} AND NOT EXISTS (SELECT 1 FROM profiles WHERE user_id = ?${u})`, params: [] };
  return {
    sql: `${exists} AND EXISTS (SELECT 1 FROM profiles WHERE user_id = ?${u} AND coalesce(last_seen_at, created_at) <= ?${u + 1})
          AND NOT ${keepingShare(`?${u}`)}`,
    params: [who.only.before],
  };
}

/**
 * Deletes the account, or nothing if `only` no longer holds or the account is already gone (then
 * no audit row is written either). Resolves whether it deleted.
 */
export async function eraseAccount(db: Db, now: number, requestId: string | null, who: Erase): Promise<boolean> {
  const actor =
    who.by === 'system'
      ? { actorId: null, actorRole: 'system' as const }
      : who.by === 'self'
        ? { actorId: who.userId, actorRole: who.role ?? ('patient' as const) }
        : { actorId: who.by.admin, actorRole: 'admin' as const };
  const patientId = who.role === 'patient' ? who.userId : null;
  /** A statement whose own parameters take ?1 to ?n, then the user id at ?n+1 and the condition's after it. */
  const guarded = (sql: string, ...params: unknown[]): Stmt => {
    const cond = condition(who, params.length + 1);
    return db.prepare(`${sql} AND ${cond.sql}`).bind(...params, who.userId, ...cond.params);
  };
  const cond7 = condition(who, 7);
  const cond8 = condition(who, 8);
  const results = await db.batch([
    // One row for each consent in force, written from the consents themselves before they go.
    db
      .prepare(
        `INSERT INTO audit_log (at, actor_id, actor_role, patient_id, action, target, request_id)
         SELECT ?1, ?2, ?3, ?4, 'consent_withdrawn', 'consents:' || id, ?5 FROM consents WHERE user_id = ?6 AND withdrawn_at IS NULL AND ${cond7.sql}`,
      )
      .bind(now, actor.actorId, actor.actorRole, patientId, requestId, who.userId, who.userId, ...cond7.params),
    auditWhen(db, now, requestId, { ...actor, action: 'account_deleted', patientId, target: `user:${who.userId}` }, cond8.sql, who.userId, ...cond8.params),
    guarded('DELETE FROM codes WHERE phone_hmac = ?1', who.phoneKey),
    guarded('DELETE FROM login_guards WHERE phone_hmac = ?1', who.phoneKey),
    // The library's phone plugin names its rows phone-number-otp-<number> and
    // phone-number-reset-<number> (better-auth 1.7.18, plugins/phone-number). An admin's unused
    // setup secret is admin-setup-<number> (scripts/care-seed-admin.mjs; review TB-R3).
    guarded(`DELETE FROM "verification" WHERE "identifier" IN (?1, 'phone-number-otp-' || ?1, 'phone-number-reset-' || ?1, 'admin-setup-' || ?1)`, who.phone),
    who.signupRetry
      ? guarded('UPDATE invitations SET used_by = NULL, used_at = NULL WHERE used_by = ?1', who.userId)
      : guarded('DELETE FROM invitations WHERE (phone_e164 = ?1 OR used_by = ?2)', who.phone, who.userId),
    // Last, so every condition above still saw the account. RETURNING says whether it went.
    db
      .prepare(`DELETE FROM "user" WHERE id = ?1 AND ${condition(who, 1).sql} RETURNING 1`)
      .bind(who.userId, ...condition(who, 1).params),
  ]);
  return (results[results.length - 1]?.results.length ?? 0) > 0;
}
