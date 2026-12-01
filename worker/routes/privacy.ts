// The privacy routes (MY-CARE-PLAN 5.3 and T15; phase E): the export and the deletion, for anyone
// signed in (SELF). What each export holds depends on the role (db/export.ts).
import { phoneKey } from '../codes.ts';
import { audit } from '../db/audit.ts';
import { eraseAccount } from '../db/erase.ts';
import { exportAdmin, exportRecord, exportWorker } from '../db/export.ts';
import { empty, fail, json } from '../http.ts';
import { logError } from '../log.ts';
import { signedIn, type Ctx } from '../router.ts';
import { manilaDate } from '../time.ts';
import { Fields } from '../validate.ts';
import { confirmPin, pinField } from './auth.ts';

/**
 * POST /me/export (5.3; T15, access and portability): the PIN again (confirmPin), as for a
 * deletion, since a session may be left open on a shared phone and the file leaves the app
 * (review TB-R17; decision MC14). A wrong PIN counts toward the lockout. Then everything held
 * about the caller as one JSON file, audited.
 */
export async function postExport(ctx: Ctx): Promise<Response> {
  const caller = signedIn(ctx);
  const fields = new Fields(ctx.body, ['pin']);
  const pin = pinField(fields, ctx.body, 'pin', false) as string;
  fields.done();
  await confirmPin(ctx, caller, pin);
  const exporter = caller.role === 'patient' ? exportRecord : caller.role === 'worker' ? exportWorker : exportAdmin;
  const file = await exporter(ctx.env.DB, caller.userId, ctx.now);
  const patientId = caller.role === 'patient' ? caller.userId : null;
  await audit(ctx.env.DB, ctx.now, ctx.requestId, { actorId: caller.userId, actorRole: caller.role, action: 'export', patientId, target: `user:${caller.userId}` }).run();
  return json(200, file, { headers: { 'Content-Disposition': `attachment; filename="tb-ph-my-care-${manilaDate(ctx.now)}.json"` } });
}

/**
 * POST /me/delete (T15, deletion and withdrawal): the PIN again (confirmPin), then the account
 * and everything it holds, in one batch (db/erase.ts). The session ends first, so its cookie is
 * expired in the answer.
 */
export async function postDelete(ctx: Ctx): Promise<Response> {
  const caller = signedIn(ctx);
  const fields = new Fields(ctx.body, ['pin']);
  const pin = pinField(fields, ctx.body, 'pin', false) as string;
  fields.done();
  await confirmPin(ctx, caller, pin);
  const phone = await ctx.accounts.phoneOf(caller.userId);
  const key = phone ? await phoneKey(ctx.env, phone) : null;
  const cookies = await ctx.accounts.signOut(ctx.request);
  try {
    await eraseAccount(ctx.env.DB, ctx.now, ctx.requestId, { userId: caller.userId, role: caller.role, phone, phoneKey: key, by: 'self' });
  } catch {
    // The session has ended already: the answer still expires its cookie, and the account stays
    // whole (one batch), so logging in again lets the person try again.
    logError('me_delete', 500, 'internal', ctx.requestId);
    return fail(500, 'internal', undefined, { cookies });
  }
  return empty(204, { cookies });
}
