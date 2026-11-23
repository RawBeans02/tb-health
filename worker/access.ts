// Who is calling, and whether they may (MY-CARE-PLAN 5.2, 5.5). The router runs these checks
// in one order for every route; a handler never checks a role itself.
import type { Db } from './db/d1.ts';

export type Role = 'patient' | 'worker' | 'admin';
export type Lang = 'en' | 'fil';

/**
 * The access rules of 5.2. SHARED is a verified, active health worker with a live share for the
 * patient in the path ({pid}); anyone else in the worker role gets 404, whatever the reason
 * (5.2, T1, T5; DB1). Its role check is here; its status and share check is shareScope, which
 * the router runs after admit, with the database and the path.
 */
export const RULES = ['PUBLIC', 'SELF', 'PATIENT', 'WORKER', 'WORKER_NEW', 'ADMIN', 'SHARED'] as const;
export type Rule = (typeof RULES)[number];

export interface Caller {
  userId: string;
  role: Role;
  displayName: string;
  lang: Lang;
  /** The consent in force: the latest one not withdrawn. */
  consent: { version: string; agreedAt: number } | null;
  /** Health workers only. */
  worker: { facilityId: string; verifiedAt: number | null; suspendedAt: number | null } | null;
  /** When the account was last marked as used (0007), for the router's daily write. */
  seenAt?: number | null;
}

declare const scoped: unique symbol;

/**
 * The patient whose record a request may reach. Only this module makes one: from the session
 * for PATIENT, and from a live share for SHARED (shareScope). Every query on a record table takes
 * one instead of a bare id (5.5), so no handler reaches a record without the check. A test
 * checks that nothing outside this file casts to it.
 */
export interface PatientScope {
  readonly patientId: string;
  readonly [scoped]: true;
}

const scopeFor = (patientId: string): PatientScope => ({ patientId }) as PatientScope;

interface CallerRow {
  last_seen_at: number | null;
  role: Role;
  display_name: string;
  lang: Lang;
  notice_version: string | null;
  agreed_at: number | null;
  facility_id: string | null;
  verified_at: number | null;
  suspended_at: number | null;
}

/**
 * The caller's profile, consent in force and, for a health worker, their status, in one query.
 * Null when the user has no profile: an account whose sign-up didn't finish can't do anything.
 */
export async function loadCaller(db: Db, userId: string): Promise<Caller | null> {
  const row = await db
    .prepare(
      `SELECT p.role, p.display_name, p.lang, p.last_seen_at, c.notice_version, c.agreed_at, w.facility_id, w.verified_at, w.suspended_at
       FROM profiles p
       LEFT JOIN consents c ON c.id = (
         SELECT id FROM consents WHERE user_id = p.user_id AND withdrawn_at IS NULL ORDER BY agreed_at DESC LIMIT 1)
       LEFT JOIN workers w ON w.user_id = p.user_id
       WHERE p.user_id = ?1`,
    )
    .bind(userId)
    .first<CallerRow>();
  if (!row) return null;
  return {
    userId,
    role: row.role,
    displayName: row.display_name,
    lang: row.lang,
    consent: row.notice_version !== null && row.agreed_at !== null ? { version: row.notice_version, agreedAt: row.agreed_at } : null,
    worker: row.role === 'worker' && row.facility_id !== null ? { facilityId: row.facility_id, verifiedAt: row.verified_at, suspendedAt: row.suspended_at } : null,
    seenAt: row.last_seen_at,
  };
}

/** `share`: the caller passed SHARED's role check, and the router must still run shareScope. */
export type Verdict = { ok: true; scope: PatientScope | null; share?: true } | { ok: false; status: 401 | 403 | 404; code: string };

/** One rule against the caller (5.2): role, then status, then consent, as 5.5 orders them. */
function meets(rule: Rule, caller: Caller | null): Verdict {
  if (rule === 'PUBLIC') return { ok: true, scope: null };
  if (!caller) return { ok: false, status: 401, code: 'no_session' };
  const refuse = (code: string): Verdict => ({ ok: false, status: 403, code });
  switch (rule) {
    case 'SELF':
      return { ok: true, scope: null };
    case 'PATIENT':
      if (caller.role !== 'patient') return refuse('wrong_role');
      // The record is always the caller's own: the id comes from the session, never the request.
      return caller.consent ? { ok: true, scope: scopeFor(caller.userId) } : refuse('no_consent');
    case 'WORKER':
      if (caller.role !== 'worker' || !caller.worker) return refuse('wrong_role');
      if (caller.worker.suspendedAt !== null) return refuse('suspended');
      return caller.worker.verifiedAt !== null ? { ok: true, scope: null } : refuse('not_verified');
    case 'WORKER_NEW':
      // A worker who can't act yet sees only their own status: not yet verified, or suspended.
      if (caller.role !== 'worker' || !caller.worker) return refuse('wrong_role');
      return caller.worker.verifiedAt === null || caller.worker.suspendedAt !== null ? { ok: true, scope: null } : refuse('verified');
    case 'ADMIN':
      // No admin route returns record data (5.2, T14).
      return caller.role === 'admin' ? { ok: true, scope: null } : refuse('wrong_role');
    case 'SHARED':
      // The role first (5.5); a patient or an admin gets 403, as on WORKER (DB2). A worker's
      // status and share are checked together by shareScope, so each failure is the same 404.
      if (caller.role !== 'worker' || !caller.worker) return refuse('wrong_role');
      return { ok: true, scope: null, share: true };
  }
}

/**
 * SHARED's second step (5.2, 5.5): the patient in the path, if this health worker is verified,
 * not suspended, and has a live share with them; otherwise null, which the router answers 404.
 * The worker's status comes from loadCaller, read on every request, so a suspension or a reset
 * (T1) takes effect at once and the share stays in place (DB3).
 */
export async function shareScope(db: Db, caller: Caller, patientId: string): Promise<PatientScope | null> {
  if (caller.role !== 'worker' || !caller.worker || caller.worker.verifiedAt === null || caller.worker.suspendedAt !== null) return null;
  const live = await db.prepare('SELECT 1 AS live FROM shares WHERE patient_id = ?1 AND worker_id = ?2 AND revoked_at IS NULL').bind(patientId, caller.userId).first();
  return live ? scopeFor(patientId) : null;
}

/** The first rule the caller meets lets them in; otherwise the first rule's refusal. */
export function admit(rules: readonly Rule[], caller: Caller | null): Verdict {
  let first: Verdict | null = null;
  for (const rule of rules) {
    const verdict = meets(rule, caller);
    if (verdict.ok) return verdict;
    first ??= verdict;
  }
  return first ?? { ok: false, status: 403, code: 'no_rule' };
}
