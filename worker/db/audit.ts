// The audit log (MY-CARE-PLAN 3.2, migration 0003). Append only: the migration's trigger
// refuses updates, and only the retention job (phase E) will ever delete. Each entry is a
// statement for the same db.batch() as the change it records, so both commit or neither does.
// It holds random ids, a role, an action and the 'table:id' of the row touched: never content.
import type { Db, Stmt } from './d1.ts';

/** 0003's CHECK list, in its order. A test compares the two. */
export const AUDIT_ACTIONS = [
  'signup', 'login', 'login_failed', 'locked', 'logout', 'logout_all', 'pin_reset',
  'consent_agreed', 'consent_withdrawn', 'export', 'account_deleted',
  'share_added', 'share_revoked', 'patient_code_issued', 'patient_code_redeemed', 'share_code_replaced',
  'record_viewed', 'note_added', 'stage_set', 'checkin_added', 'answer_added',
  'medicine_added', 'medicine_ended', 'entry_retracted',
  'invite_issued', 'invite_revoked', 'worker_verified', 'worker_suspended', 'name_changed',
  'allowlist_changed', 'retention_purge',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export type ActorRole = 'patient' | 'worker' | 'admin' | 'system';

export interface AuditEntry {
  /** Null for the system, or for a sign-in try on a number with no account. */
  actorId: string | null;
  actorRole: ActorRole;
  action: AuditAction;
  /** Whose record, if any. */
  patientId?: string | null;
  /**
   * 'table:id' of the row touched, or a retention run's counts (`deleted=<n>,failed=<m>`,
   * retention.ts). Never a phone number, a code or a record value.
   */
  target?: string | null;
}

/**
 * An audit row written only when `condition` holds (SQL; its own parameters are ?8 on): for a
 * change that may not happen. It goes in the change's batch just before it, with the change's own
 * condition: the batch is one transaction, so what holds for the row also holds for the change,
 * and a repeat or a race writes no row (even two at the same instant, by the same person).
 */
export const auditWhen = (db: Db, at: number, requestId: string | null, entry: AuditEntry, condition: string, ...params: unknown[]): Stmt =>
  db
    .prepare(`INSERT INTO audit_log (at, actor_id, actor_role, patient_id, action, target, request_id) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE ${condition}`)
    .bind(at, entry.actorId, entry.actorRole, entry.patientId ?? null, entry.action, entry.target ?? null, requestId, ...params);

export const audit = (db: Db, at: number, requestId: string | null, entry: AuditEntry): Stmt =>
  db
    .prepare('INSERT INTO audit_log (at, actor_id, actor_role, patient_id, action, target, request_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
    .bind(at, entry.actorId, entry.actorRole, entry.patientId ?? null, entry.action, entry.target ?? null, requestId);
