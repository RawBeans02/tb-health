// Sharing (MY-CARE-PLAN 3.2's 0006; 5.3; 5.4; T5, T6): a patient shares their record with a
// health worker by the worker's code, or a health worker redeems a patient's one-time code.
// A share is with a person, a health worker's own account (N4). Every change and its audit row
// go in one batch, and each audit row is written only if its change happened, so a repeat or a
// race leaves no row for something that didn't happen. No audit target holds a code or an
// HMAC (db/audit.ts). Functions that reach a patient take a PatientScope (access.ts); a redeem
// returns the patient's id for the route to answer with, and makes no scope.
import type { PatientScope } from '../access.ts';
import { hmac, newCode, randomId } from '../crypto.ts';
import { audit, auditWhen, type ActorRole } from './audit.ts';
import type { Db, Stmt } from './d1.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** A patient's code works once, for 10 minutes (5.3, T6). */
export const PATIENT_CODE_LIFE = 10 * MINUTE;

/** 10 previews or redeems an hour per account; 5 failed redeems in a row lock redeeming for an hour (5.4). */
export const SHARE_TRIES = { perHour: 10, failures: 5, lockMs: HOUR } as const;

export interface Actor {
  userId: string;
  role: ActorRole;
}

/** The patient's row, made if it's missing: shares and codes point at it (0004, 0006). It doesn't bump updated_at. */
const ensurePatient = (db: Db, patientId: string, now: number): Stmt =>
  db.prepare('INSERT INTO patients (user_id, updated_at) VALUES (?1, ?2) ON CONFLICT (user_id) DO NOTHING').bind(patientId, now);

// --- The health worker a code names -------------------------------------------------------

export interface ShareableWorker {
  userId: string;
  displayName: string;
  facilityId: string;
}

/**
 * The health worker whose code this is, if they're verified and not suspended (5.3, T5).
 * Workers' codes are kept as they're shown, as phase B built them (DB10). `code` is readCode's.
 */
export async function workerByCode(db: Db, code: string): Promise<ShareableWorker | null> {
  const row = await db
    .prepare(
      `SELECT w.user_id, p.display_name, w.facility_id FROM workers w JOIN profiles p ON p.user_id = w.user_id
       WHERE w.share_code = ?1 AND w.verified_at IS NOT NULL AND w.suspended_at IS NULL`,
    )
    .bind(code)
    .first<{ user_id: string; display_name: string; facility_id: string }>();
  return row ? { userId: row.user_id, displayName: row.display_name, facilityId: row.facility_id } : null;
}

// --- Shares -------------------------------------------------------------------------------

export interface LiveShare {
  id: string;
  workerId: string;
  displayName: string;
  facilityId: string;
  createdAt: number;
}

/**
 * The patient shares with a health worker (POST /care/shares, by the worker's code). A repeat
 * answers the live share there is (DB5). The route has checked the worker with workerByCode.
 */
export async function addShare(db: Db, scope: PatientScope, workerId: string, now: number, requestId: string | null): Promise<{ id: string; added: boolean }> {
  const id = randomId();
  const results = await db.batch([
    ensurePatient(db, scope.patientId, now),
    db
      .prepare(`INSERT INTO shares (id, patient_id, worker_id, created_via, created_at) VALUES (?1, ?2, ?3, 'worker_code', ?4) ON CONFLICT (patient_id, worker_id) WHERE revoked_at IS NULL DO NOTHING`)
      .bind(id, scope.patientId, workerId, now),
    auditWhen(db, now, requestId, { actorId: scope.patientId, actorRole: 'patient', action: 'share_added', patientId: scope.patientId, target: `shares:${id}` }, 'EXISTS (SELECT 1 FROM shares WHERE id = ?8)', id),
    db.prepare('SELECT id FROM shares WHERE patient_id = ?1 AND worker_id = ?2 AND revoked_at IS NULL').bind(scope.patientId, workerId),
  ]);
  const live = (results[3]?.results[0] as { id: string } | undefined)?.id ?? id;
  return { id: live, added: live === id };
}

/** The patient's live shares, newest first, with each health worker's name and facility: for liveShares and GET /care's batch. */
export const liveSharesStatement = (db: Db, scope: PatientScope): Stmt =>
  db
    .prepare(
      `SELECT s.id, s.worker_id, p.display_name, w.facility_id, s.created_at FROM shares s
       JOIN workers w ON w.user_id = s.worker_id JOIN profiles p ON p.user_id = s.worker_id
       WHERE s.patient_id = ?1 AND s.revoked_at IS NULL ORDER BY s.created_at DESC, s.id`,
    )
    .bind(scope.patientId);

type ShareRow = { id: string; worker_id: string; display_name: string; facility_id: string; created_at: number };
export const shareOf = (row: ShareRow): LiveShare => ({ id: row.id, workerId: row.worker_id, displayName: row.display_name, facilityId: row.facility_id, createdAt: row.created_at });

export async function liveShares(db: Db, scope: PatientScope): Promise<LiveShare[]> {
  return (await liveSharesStatement(db, scope).all<ShareRow>()).results.map(shareOf);
}

/** One live share of the patient's, by its id, for the answer to a share (POST /care/shares). */
export async function liveShare(db: Db, scope: PatientScope, id: string): Promise<LiveShare | null> {
  const row = await db
    .prepare(
      `SELECT s.id, s.worker_id, p.display_name, w.facility_id, s.created_at FROM shares s
       JOIN workers w ON w.user_id = s.worker_id JOIN profiles p ON p.user_id = s.worker_id
       WHERE s.id = ?1 AND s.patient_id = ?2 AND s.revoked_at IS NULL`,
    )
    .bind(id, scope.patientId)
    .first<ShareRow>();
  return row ? shareOf(row) : null;
}

/** Whether a share of this patient's was stopped already: 409, against 404 for one that never was theirs (DB5). */
export async function shareStopped(db: Db, scope: PatientScope, id: string): Promise<boolean> {
  return (await db.prepare('SELECT 1 AS stopped FROM shares WHERE id = ?1 AND patient_id = ?2 AND revoked_at IS NOT NULL').bind(id, scope.patientId).first()) !== null;
}

/**
 * Stops a live share of this patient's (DELETE /care/shares/{id} by the patient; a health
 * worker's own DELETE /worker/patients/{pid} names the worker instead). Conditional, so a stop
 * at the same moment as another writes one row; the share_revoked row names the share, which a
 * restore replays (RUNBOOK; DB13). Returns whether this call stopped it.
 */
export async function stopShare(db: Db, scope: PatientScope, which: { shareId: string } | { workerId: string }, by: Actor, now: number, requestId: string | null): Promise<boolean> {
  const [column, value] = 'shareId' in which ? ['id', which.shareId] : ['worker_id', which.workerId];
  const results = await db.batch([
    // Just before the stop, on the stop's own condition (db/audit.ts auditWhen).
    db
      .prepare(
        `INSERT INTO audit_log (at, actor_id, actor_role, patient_id, action, target, request_id)
         SELECT ?1, ?2, ?3, ?4, 'share_revoked', 'shares:' || id, ?5 FROM shares
         WHERE ${column} = ?6 AND patient_id = ?4 AND revoked_at IS NULL`,
      )
      .bind(now, by.userId, by.role, scope.patientId, requestId, value),
    db.prepare(`UPDATE shares SET revoked_at = ?3, revoked_by = ?4 WHERE ${column} = ?1 AND patient_id = ?2 AND revoked_at IS NULL RETURNING id`).bind(value, scope.patientId, now, by.userId),
  ]);
  return (results[1]?.results.length ?? 0) > 0;
}

// --- The patient's one-time code ----------------------------------------------------------

/**
 * A new code for the patient to show (GET /care/share-code): one use, 10 minutes. The patient's
 * unused codes expire in the same batch, so only the newest works (DB8). D1 keeps its HMAC only.
 * Returns the code, once, for the page to show.
 */
export async function issuePatientCode(db: Db, scope: PatientScope, key: string, now: number, requestId: string | null): Promise<{ code: string; expiresAt: number }> {
  const code = newCode();
  const expiresAt = now + PATIENT_CODE_LIFE;
  await db.batch([
    ensurePatient(db, scope.patientId, now),
    db.prepare('UPDATE patient_codes SET expires_at = ?2 WHERE patient_id = ?1 AND used_at IS NULL AND expires_at > ?2').bind(scope.patientId, now),
    db.prepare('INSERT INTO patient_codes (code_hash, patient_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)').bind(await hmac(key, 'patient_code', code), scope.patientId, now, expiresAt),
    audit(db, now, requestId, { actorId: scope.patientId, actorRole: 'patient', action: 'patient_code_issued', patientId: scope.patientId, target: 'patient_codes' }),
  ]);
  return { code, expiresAt };
}

/**
 * A health worker redeems a patient's code (POST /worker/patients): the code is used once, by
 * this worker, and the share is made, in one batch. A worker who already has a live share uses
 * the code all the same. Null if the code is wrong, used or expired: the same answer for each
 * (T6). The route has checked that the worker is verified and active (WORKER).
 */
export async function redeemPatientCode(db: Db, worker: string, key: string, code: string, now: number, requestId: string | null): Promise<{ patientId: string; shareId: string; added: boolean } | null> {
  const codeHash = await hmac(key, 'patient_code', code);
  const id = randomId();
  // Each later statement finds the code row by this worker and this instant, so a redeem at the
  // same moment by another worker can't be mistaken for this one.
  const results = await db.batch([
    db.prepare('UPDATE patient_codes SET used_at = ?3, used_by = ?2 WHERE code_hash = ?1 AND used_at IS NULL AND expires_at > ?3').bind(codeHash, worker, now),
    db
      .prepare(
        `INSERT INTO shares (id, patient_id, worker_id, created_via, created_at)
         SELECT ?1, patient_id, ?3, 'patient_code', ?4 FROM patient_codes WHERE code_hash = ?2 AND used_by = ?3 AND used_at = ?4
         ON CONFLICT (patient_id, worker_id) WHERE revoked_at IS NULL DO NOTHING`,
      )
      .bind(id, codeHash, worker, now),
    db
      .prepare(
        `INSERT INTO audit_log (at, actor_id, actor_role, patient_id, action, target, request_id)
         SELECT ?3, ?2, 'worker', patient_id, 'patient_code_redeemed', 'patient_codes', ?4 FROM patient_codes WHERE code_hash = ?1 AND used_by = ?2 AND used_at = ?3`,
      )
      .bind(codeHash, worker, now, requestId),
    db
      .prepare(`INSERT INTO audit_log (at, actor_id, actor_role, patient_id, action, target, request_id) SELECT ?3, ?2, 'worker', patient_id, 'share_added', 'shares:' || id, ?4 FROM shares WHERE id = ?1`)
      .bind(id, worker, now, requestId),
    db
      .prepare(
        `SELECT s.id, s.patient_id FROM patient_codes c JOIN shares s ON s.patient_id = c.patient_id AND s.worker_id = c.used_by AND s.revoked_at IS NULL
         WHERE c.code_hash = ?1 AND c.used_by = ?2 AND c.used_at = ?3`,
      )
      .bind(codeHash, worker, now),
  ]);
  const row = results[4]?.results[0] as { id: string; patient_id: string } | undefined;
  return row ? { patientId: row.patient_id, shareId: row.id, added: row.id === id } : null;
}

// --- Tries (5.4) --------------------------------------------------------------------------

export type Try = { ok: true } | { ok: false; retryAfterMs: number };

/**
 * Counts a preview or a redeem before its code is checked, in one statement (data-A1's way), and
 * says whether it may go on: at most SHARE_TRIES.perHour in the hour since the account's first
 * counted try, and no redeem while redeeming is locked.
 */
export async function countTry(db: Db, userId: string, redeem: boolean, now: number): Promise<Try> {
  const row = await db
    .prepare(
      `INSERT INTO share_tries (user_id, hour_start, tries) VALUES (?1, ?2, 1)
       ON CONFLICT (user_id) DO UPDATE SET
         tries = CASE WHEN hour_start <= ?2 - ?3 THEN 1 ELSE tries + 1 END,
         hour_start = CASE WHEN hour_start <= ?2 - ?3 THEN ?2 ELSE hour_start END
       RETURNING hour_start, tries, locked_until`,
    )
    .bind(userId, now, HOUR)
    .first<{ hour_start: number; tries: number; locked_until: number | null }>();
  if (!row) return { ok: false, retryAfterMs: HOUR };
  if (redeem && row.locked_until !== null && row.locked_until > now) return { ok: false, retryAfterMs: row.locked_until - now };
  if (row.tries > SHARE_TRIES.perHour) return { ok: false, retryAfterMs: Math.max(1, row.hour_start + HOUR - now) };
  return { ok: true };
}

/** A failed redeem. The 5th in a row locks redeeming for an hour and starts the count again. Returns whether this one locked it. */
export async function failRedeem(db: Db, userId: string, now: number): Promise<boolean> {
  const row = await db
    .prepare(
      `UPDATE share_tries SET
         failures = CASE WHEN failures + 1 >= ?3 THEN 0 ELSE failures + 1 END,
         locked_until = CASE WHEN failures + 1 >= ?3 THEN ?2 + ?4 ELSE locked_until END
       WHERE user_id = ?1 RETURNING locked_until`,
    )
    .bind(userId, now, SHARE_TRIES.failures, SHARE_TRIES.lockMs)
    .first<{ locked_until: number | null }>();
  return row?.locked_until === now + SHARE_TRIES.lockMs;
}

/** A redeem that worked: failures in a row start again. */
export async function clearFailures(db: Db, userId: string): Promise<void> {
  await db.prepare('UPDATE share_tries SET failures = 0 WHERE user_id = ?1').bind(userId).run();
}
