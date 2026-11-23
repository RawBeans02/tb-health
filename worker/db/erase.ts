// Deleting an account (MY-CARE-PLAN T15; phase E). Withdrawing consent and deleting are one
// action, in one batch, so it ends whole or not at all.
//
// The library's user row cascades (0001 to 0006, ON DELETE CASCADE) to:
// - the profile and the consents;
// - the patient's record and everything in it, the shares and the patient's codes;
// - a health worker's row;
// - the sessions, the library's account row (the PIN's hash) and the share tries.
// Rows other people wrote keep their content, with the deleted person's id set to null.
//
// What the phone number keys goes in the same batch:
// - its codes and its sign-in guard;
// - the library's verification rows;
// - any invitation for it.
//
// Two things stay:
// - code_sends: a hash of the number and a time, kept for the SMS caps until the retention job
//   purges it (worker/retention.ts);
// - audit_log: it holds only random ids (T15), and the two rows written here say what happened.
// The alpha's allow-list keeps its made-up numbers: it's the admin's list, not the person's data.
import type { PhoneKey } from '../codes.ts';
import { audit } from './audit.ts';
import type { Db } from './d1.ts';

export interface Erase {
  userId: string;
  role: 'patient' | 'worker' | 'admin';
  /** The account's number, in E.164, as the library holds it; null if it has none. */
  phone: string | null;
  /** The number's HMAC, as codes.ts makes it; null with no number. A null matches no row. */
  phoneKey: PhoneKey | null;
  /** The person, or the retention job for an unused account. */
  by: 'self' | 'system';
}

export async function eraseAccount(db: Db, now: number, requestId: string | null, who: Erase): Promise<void> {
  const actor = who.by === 'system' ? { actorId: null, actorRole: 'system' as const } : { actorId: who.userId, actorRole: who.role };
  const patientId = who.role === 'patient' ? who.userId : null;
  await db.batch([
    // One row for each consent in force, written from the consents themselves before they go.
    db
      .prepare(
        `INSERT INTO audit_log (at, actor_id, actor_role, patient_id, action, target, request_id)
         SELECT ?1, ?2, ?3, ?4, 'consent_withdrawn', 'consents:' || id, ?5 FROM consents WHERE user_id = ?6 AND withdrawn_at IS NULL`,
      )
      .bind(now, actor.actorId, actor.actorRole, patientId, requestId, who.userId),
    audit(db, now, requestId, { ...actor, action: 'account_deleted', patientId, target: `user:${who.userId}` }),
    db.prepare('DELETE FROM codes WHERE phone_hmac = ?1').bind(who.phoneKey),
    db.prepare('DELETE FROM login_guards WHERE phone_hmac = ?1').bind(who.phoneKey),
    // The library keys a verification on the number, or on the number and a purpose.
    db.prepare('DELETE FROM "verification" WHERE "identifier" = ?1 OR "identifier" LIKE ?2').bind(who.phone, who.phone === null ? null : `${who.phone}-%`),
    db.prepare('DELETE FROM invitations WHERE phone_e164 = ?1 OR used_by = ?2').bind(who.phone, who.userId),
    db.prepare('DELETE FROM "user" WHERE id = ?1').bind(who.userId),
  ]);
}
