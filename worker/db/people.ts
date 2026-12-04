// Profiles, health workers, invitations and the alpha's allow-list (MY-CARE-PLAN 3.2, 0002).
// Every change and its audit row go in one batch. A check before a change can race with
// another admin's change; the change itself is conditional, so the worst a race leaves is a
// second audit row for an action that happened once.
import { audit, auditWhen } from './audit.ts';
import type { Db } from './d1.ts';
import type { Lang } from '../access.ts';
import { hmac, newCode, randomId } from '../crypto.ts';
import { HttpError } from '../http.ts';

const DAY = 24 * 60 * 60 * 1000;
/** An invitation lasts 7 days (0002, T5). */
export const INVITE_LIFE = 7 * DAY;

export interface Who {
  db: Db;
  now: number;
  requestId: string;
  actorId: string;
}

/**
 * Changes the caller's own name or language. A health worker's new name is what patients check
 * before sharing (T5), so it needs an admin's verification again, as a PIN reset does (T1), and
 * the change is audited (the lead's call on http-A11, 23 Nov 2026).
 */
export async function updateProfile(who: Who, change: { displayName?: string; lang?: Lang }, workerRenamed = false): Promise<void> {
  await who.db.batch([
    who.db
      .prepare('UPDATE profiles SET display_name = coalesce(?2, display_name), lang = coalesce(?3, lang), updated_at = ?4 WHERE user_id = ?1')
      .bind(who.actorId, change.displayName ?? null, change.lang ?? null, who.now),
    ...(workerRenamed
      ? [
          who.db.prepare('UPDATE workers SET verified_by = NULL, verified_at = NULL, verification_note = NULL WHERE user_id = ?1').bind(who.actorId),
          audit(who.db, who.now, who.requestId, { actorId: who.actorId, actorRole: 'worker', action: 'name_changed', target: `profiles:${who.actorId}` }),
        ]
      : []),
  ]);
}

/** A health worker's own status (GET /worker). Their code only once they're verified and not suspended. */
export async function workerStatus(db: Db, userId: string): Promise<{ facilityId: string; verified: boolean; suspended: boolean; shareCode: string | null } | null> {
  const row = await db
    .prepare('SELECT facility_id, share_code, verified_at, suspended_at FROM workers WHERE user_id = ?1')
    .bind(userId)
    .first<{ facility_id: string; share_code: string; verified_at: number | null; suspended_at: number | null }>();
  if (!row) return null;
  const verified = row.verified_at !== null;
  const suspended = row.suspended_at !== null;
  return { facilityId: row.facility_id, verified, suspended, shareCode: verified && !suspended ? row.share_code : null };
}

// Sign-up (5.3): the rows our tables keep for a new account, and what a PIN reset changes.

export interface NewPerson {
  userId: string;
  role: 'patient' | 'worker';
  displayName: string;
  lang: Lang;
  /** The privacy notice and consent text the person agreed to (decision 5). */
  noticeVersion: string;
  /** Health workers: the facility from their invitation. */
  facilityId?: string;
}

/**
 * The profile, the consent, a health worker's row with its code, and their audit rows, in one
 * batch: all of them or none (3.2). The "I am 18 or older" tick is recorded as its time (decision 6).
 */
export async function addPerson(db: Db, now: number, requestId: string, person: NewPerson): Promise<void> {
  const consentId = randomId();
  const actor = { actorId: person.userId, actorRole: person.role } as const;
  await db.batch([
    db
      .prepare('INSERT INTO profiles (user_id, role, display_name, lang, adult_confirmed_at, created_at, updated_at, last_seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?5, ?5)')
      .bind(person.userId, person.role, person.displayName, person.lang, now),
    db
      .prepare("INSERT INTO consents (id, user_id, kind, notice_version, lang, agreed_at) VALUES (?1, ?2, 'health_records', ?3, ?4, ?5)")
      .bind(consentId, person.userId, person.noticeVersion, person.lang, now),
    ...(person.role === 'worker'
      ? [db.prepare('INSERT INTO workers (user_id, facility_id, share_code, created_at) VALUES (?1, ?2, ?3, ?4)').bind(person.userId, person.facilityId ?? '', newCode(), now)]
      : // A patient's record row, which every record table points at (0004; B1, agreed 23 Nov 2026).
        [db.prepare('INSERT INTO patients (user_id, updated_at) VALUES (?1, ?2)').bind(person.userId, now)]),
    audit(db, now, requestId, { ...actor, action: 'signup', target: `profiles:${person.userId}` }),
    audit(db, now, requestId, { ...actor, action: 'consent_agreed', target: `consents:${consentId}` }),
  ]);
}

/** A day: a signed-in request marks the account as used at most this often. */
export const SEEN_EVERY_MS = 24 * 60 * 60 * 1000;

/**
 * Marks the account as used (0007), at most once a day, so the retention job's inactive-account
 * rule counts from real use, even through a long session (MY-CARE-PLAN 3.4).
 */
export async function markSeen(db: Db, userId: string, now: number): Promise<void> {
  await db
    .prepare('UPDATE profiles SET last_seen_at = ?2 WHERE user_id = ?1 AND (last_seen_at IS NULL OR last_seen_at <= ?3)')
    .bind(userId, now, now - SEEN_EVERY_MS)
    .run();
}

/**
 * A health worker's open invitation for this code and number, or null (T5). One spent by a sign-up
 * for this number that died before its profile counts as open too: that sign-up's retry erases it
 * and opens the invitation again before using it (routes/auth.ts, db/erase.ts signupRetry; G1-3).
 * One spent by an account that made its profile never does.
 */
export async function openInvitation(db: Db, codeHash: string, phone: string, now: number): Promise<{ id: string; facilityId: string } | null> {
  const row = await db
    .prepare(
      `SELECT id, facility_id FROM invitations i WHERE code_hash = ?1 AND phone_e164 = ?2 AND revoked_at IS NULL AND expires_at > ?3
       AND (used_at IS NULL OR EXISTS (SELECT 1 FROM "user" u WHERE u.id = i.used_by AND u.phoneNumber = ?2 AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = u.id)))`,
    )
    .bind(codeHash, phone, now)
    .first<{ id: string; facility_id: string }>();
  return row ? { id: row.id, facilityId: row.facility_id } : null;
}

/** Spends an invitation, if it's still open: one use, even with two sign-ups at once (T5). */
export async function useInvitation(db: Db, id: string, userId: string, now: number): Promise<boolean> {
  const { meta } = await db
    .prepare('UPDATE invitations SET used_by = ?2, used_at = ?3 WHERE id = ?1 AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?3')
    .bind(id, userId, now)
    .run();
  return meta.changes > 0;
}

/** Opens an invitation again when the sign-up it was spent on failed afterwards (auth-6: it once never matched). */
export async function reopenInvitation(db: Db, id: string, userId: string): Promise<void> {
  await db.prepare('UPDATE invitations SET used_by = NULL, used_at = NULL WHERE id = ?1 AND used_by = ?2').bind(id, userId).run();
}

/**
 * A health worker whose PIN is reset needs an admin's verification again before acting (T1,
 * data-A6). Called before the PIN changes, so a request cut short in between leaves the worker
 * needing verification, never verified with a new PIN (auth-7).
 */
export async function clearVerification(db: Db, userId: string): Promise<void> {
  await db.prepare('UPDATE workers SET verified_by = NULL, verified_at = NULL, verification_note = NULL WHERE user_id = ?1').bind(userId).run();
}

/** A PIN reset by code, audited once it's done (T1). The library ended the account's sessions. */
export async function auditPinReset(db: Db, now: number, requestId: string, userId: string, role: 'patient' | 'worker' | 'admin'): Promise<void> {
  await audit(db, now, requestId, { actorId: userId, actorRole: role, action: 'pin_reset', target: `profiles:${userId}` }).run();
}

// Invitations (T5): one phone number, one use, 7 days. The code is shown once; D1 keeps its HMAC.

export async function issueInvitation(who: Who, key: string, input: { phone: string; facilityId: string }): Promise<{ id: string; code: string; expiresAt: number }> {
  const id = randomId();
  const code = newCode();
  const expiresAt = who.now + INVITE_LIFE;
  await who.db.batch([
    who.db
      .prepare('INSERT INTO invitations (id, code_hash, phone_e164, facility_id, created_by, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
      .bind(id, await hmac(key, 'invite', code), input.phone, input.facilityId, who.actorId, who.now, expiresAt),
    audit(who.db, who.now, who.requestId, { actorId: who.actorId, actorRole: 'admin', action: 'invite_issued', target: `invitations:${id}` }),
  ]);
  return { id, code, expiresAt };
}

export interface InvitationRow {
  id: string;
  phone_e164: string;
  facility_id: string;
  created_at: number;
  expires_at: number;
  used_at: number | null;
  revoked_at: number | null;
}

/** Invitations without their codes (5.3), newest first. */
export async function listInvitations(db: Db): Promise<InvitationRow[]> {
  const { results } = await db
    .prepare('SELECT id, phone_e164, facility_id, created_at, expires_at, used_at, revoked_at FROM invitations ORDER BY created_at DESC LIMIT 500')
    .all<InvitationRow>();
  return results;
}

/** Revokes an open invitation: 404 if there's none, 409 if it's used or revoked already. */
export async function revokeInvitation(who: Who, id: string): Promise<void> {
  const row = await who.db.prepare('SELECT used_at, revoked_at FROM invitations WHERE id = ?1').bind(id).first<{ used_at: number | null; revoked_at: number | null }>();
  if (!row) throw new HttpError(404, 'not_found');
  if (row.used_at !== null || row.revoked_at !== null) throw new HttpError(409, 'closed');
  await who.db.batch([
    who.db.prepare('UPDATE invitations SET revoked_at = ?2 WHERE id = ?1 AND used_at IS NULL AND revoked_at IS NULL').bind(id, who.now),
    audit(who.db, who.now, who.requestId, { actorId: who.actorId, actorRole: 'admin', action: 'invite_revoked', target: `invitations:${id}` }),
  ]);
}

// Health workers, as admins see them (5.3, T14): no record data. The number of live shares
// joins in phase D, with the shares table.

export interface WorkerRow {
  id: string;
  display_name: string;
  facility_id: string;
  verified_at: number | null;
  suspended_at: number | null;
  created_at: number;
  /** How many patients share with them now (5.3, phase D): a count, never who. */
  live_shares: number;
}

export async function listWorkers(db: Db): Promise<WorkerRow[]> {
  const { results } = await db
    .prepare(
      `SELECT w.user_id AS id, p.display_name, w.facility_id, w.verified_at, w.suspended_at, w.created_at,
         (SELECT count(*) FROM shares s WHERE s.worker_id = w.user_id AND s.revoked_at IS NULL) AS live_shares
       FROM workers w JOIN profiles p ON p.user_id = w.user_id ORDER BY w.created_at DESC LIMIT 500`,
    )
    .all<WorkerRow>();
  return results;
}

/**
 * A health worker's new code (POST /worker/share-code): the old one stops naming them at once
 * (T6). Codes are kept as shown (DB10). A clash with another worker's code, about one in 650
 * billion, is tried again once. Audited as share_code_replaced, with no code (DB12).
 */
export async function replaceShareCode(who: Who): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const code = newCode();
    try {
      await who.db.batch([
        who.db.prepare('UPDATE workers SET share_code = ?2 WHERE user_id = ?1').bind(who.actorId, code),
        audit(who.db, who.now, who.requestId, { actorId: who.actorId, actorRole: 'worker', action: 'share_code_replaced', target: `workers:${who.actorId}` }),
      ]);
      return code;
    } catch (error) {
      if (attempt > 0 || !/UNIQUE/i.test(String(error))) throw error;
    }
  }
}

async function workerRow(db: Db, userId: string) {
  const row = await db.prepare('SELECT verified_at, suspended_at FROM workers WHERE user_id = ?1').bind(userId).first<{ verified_at: number | null; suspended_at: number | null }>();
  if (!row) throw new HttpError(404, 'not_found');
  return row;
}

/**
 * Verifies a worker (decision 2), with how it was checked: never an ID or licence number (0002).
 * - **The name:** the worker is verified under the name the admin checked (review TB-R9). The
 *   change and its audit row hold only while the display name is still `checkedName`.
 * - **A rename:** a pending worker can rename at any time, and a rename after the admin's check
 *   leaves them unverified, with 409 name_changed.
 */
export async function verifyWorker(who: Who, userId: string, note: string, checkedName: string): Promise<void> {
  if ((await workerRow(who.db, userId)).verified_at !== null) throw new HttpError(409, 'already_verified');
  const results = await who.db.batch([
    // Just before the change, on its own condition (audit.ts auditWhen).
    auditWhen(
      who.db,
      who.now,
      who.requestId,
      { actorId: who.actorId, actorRole: 'admin', action: 'worker_verified', target: `workers:${userId}` },
      'EXISTS (SELECT 1 FROM workers w JOIN profiles p ON p.user_id = w.user_id WHERE w.user_id = ?8 AND w.verified_at IS NULL AND p.display_name = ?9)',
      userId,
      checkedName,
    ),
    who.db
      .prepare(
        'UPDATE workers SET verified_by = ?2, verified_at = ?3, verification_note = ?4 WHERE user_id = ?1 AND verified_at IS NULL AND EXISTS (SELECT 1 FROM profiles WHERE user_id = ?1 AND display_name = ?5) RETURNING user_id',
      )
      .bind(userId, who.actorId, who.now, note, checkedName),
  ]);
  if ((results[1]?.results ?? []).length > 0) return;
  if ((await workerRow(who.db, userId)).verified_at !== null) throw new HttpError(409, 'already_verified');
  throw new HttpError(409, 'name_changed');
}

/**
 * Suspends a worker (T5). The routes refuse them from the next request, since every request
 * reads their status; the caller also ends their sessions.
 */
export async function suspendWorker(who: Who, userId: string): Promise<void> {
  if ((await workerRow(who.db, userId)).suspended_at !== null) throw new HttpError(409, 'already_suspended');
  await who.db.batch([
    who.db.prepare('UPDATE workers SET suspended_at = ?2 WHERE user_id = ?1 AND suspended_at IS NULL').bind(userId, who.now),
    audit(who.db, who.now, who.requestId, { actorId: who.actorId, actorRole: 'admin', action: 'worker_suspended', target: `workers:${userId}` }),
  ]);
}

// The alpha's closed sign-up (T18): made-up numbers only. The audit row names the table, not
// the number, since the number is the row's id.

export async function allowlistAdd(who: Who, phone: string, label: string | null): Promise<void> {
  await who.db.batch([
    who.db
      .prepare('INSERT INTO signup_allowlist (phone_e164, label, added_at) VALUES (?1, ?2, ?3) ON CONFLICT (phone_e164) DO UPDATE SET label = excluded.label')
      .bind(phone, label, who.now),
    audit(who.db, who.now, who.requestId, { actorId: who.actorId, actorRole: 'admin', action: 'allowlist_changed', target: 'signup_allowlist' }),
  ]);
}

export async function allowlistRemove(who: Who, phone: string): Promise<void> {
  await who.db.batch([
    who.db.prepare('DELETE FROM signup_allowlist WHERE phone_e164 = ?1').bind(phone),
    audit(who.db, who.now, who.requestId, { actorId: who.actorId, actorRole: 'admin', action: 'allowlist_changed', target: 'signup_allowlist' }),
  ]);
}

/** Whether a number may sign up or ask for a code in the alpha. Production has no list (T18). */
export async function allowListed(db: Db, phone: string): Promise<boolean> {
  return (await db.prepare('SELECT 1 AS listed FROM signup_allowlist WHERE phone_e164 = ?1').bind(phone).first()) !== null;
}
