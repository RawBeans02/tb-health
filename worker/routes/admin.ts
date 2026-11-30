// Admin (MY-CARE-PLAN 5.3, decision 2, T5, T14, T18): invitations, verifying and suspending
// health workers, and the alpha's allow-list and its erase. No admin route returns record data.
import { loadCaller } from '../access.ts';
import { phoneKey } from '../codes.ts';
import { showCode } from '../crypto.ts';
import { eraseAccount } from '../db/erase.ts';
import {
  allowlistAdd,
  allowlistRemove,
  issueInvitation,
  listInvitations,
  listWorkers,
  revokeInvitation,
  suspendWorker,
  verifyWorker,
  type Who,
} from '../db/people.ts';
import { HttpError, json } from '../http.ts';
import { signedIn, type Ctx } from '../router.ts';
import { Fields } from '../validate.ts';

const who = (ctx: Ctx): Who => ({ db: ctx.env.DB, now: ctx.now, requestId: ctx.requestId, actorId: signedIn(ctx).userId });
const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());
const param = (ctx: Ctx, name: string): string => ctx.params[name] ?? '';

/** POST /admin/invitations: the code is in this answer only, never again (5.3). */
export async function createInvitation(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['phone', 'facility_id']);
  const phone = fields.phone('phone');
  const facilityId = fields.placeId('facility_id');
  fields.done();
  const made = await issueInvitation(who(ctx), ctx.env.CODE_HMAC_KEY, { phone: phone as string, facilityId: facilityId as string });
  return json(201, { id: made.id, code: showCode(made.code), expires_at: iso(made.expiresAt) });
}

export async function getInvitations(ctx: Ctx): Promise<Response> {
  const rows = await listInvitations(ctx.env.DB);
  return json(200, {
    invitations: rows.map((row) => ({
      id: row.id,
      phone: row.phone_e164,
      facility_id: row.facility_id,
      created_at: iso(row.created_at),
      expires_at: iso(row.expires_at),
      state: row.used_at !== null ? 'used' : row.revoked_at !== null ? 'revoked' : row.expires_at <= ctx.now ? 'expired' : 'open',
    })),
  });
}

export async function postRevokeInvitation(ctx: Ctx): Promise<Response> {
  new Fields(ctx.body, []).done();
  await revokeInvitation(who(ctx), param(ctx, 'id'));
  return json(200, { id: param(ctx, 'id'), state: 'revoked' });
}

/** Name, facility, status and the number of live shares only (5.3): never who shares. */
export async function getWorkers(ctx: Ctx): Promise<Response> {
  const rows = await listWorkers(ctx.env.DB);
  return json(200, {
    workers: rows.map((row) => ({
      id: row.id,
      display_name: row.display_name,
      facility_id: row.facility_id,
      verified: row.verified_at !== null,
      suspended: row.suspended_at !== null,
      created_at: iso(row.created_at),
      live_shares: row.live_shares,
    })),
  });
}

/**
 * How the admin checked, in at most 200 characters, with no ID, licence or phone number (0002),
 * and the name the admin checked. That's the worker's display name as `GET /admin/workers` showed
 * it; if it has changed since, 409 name_changed (review TB-R9).
 */
export async function postVerifyWorker(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['note', 'display_name']);
  const note = fields.line('note', 200, { noNumbers: true });
  const checkedName = fields.line('display_name', 60);
  fields.done();
  await verifyWorker(who(ctx), param(ctx, 'uid'), note as string, checkedName as string);
  return json(200, { id: param(ctx, 'uid'), verified: true });
}

/**
 * Suspends a worker and ends their sessions (5.3, T5). A retry for a worker already suspended
 * still ends their sessions, then answers 409, so a suspension whose session ending failed can
 * be finished (http-A1). The plan's route also takes a note, but 0002 has no column for it, so
 * none is accepted for now (open point 29).
 */
export async function postSuspendWorker(ctx: Ctx): Promise<Response> {
  new Fields(ctx.body, []).done();
  const uid = param(ctx, 'uid');
  try {
    await suspendWorker(who(ctx), uid);
  } catch (error) {
    if (error instanceof HttpError && error.code === 'already_suspended') await ctx.accounts.endAll(uid);
    throw error;
  }
  await ctx.accounts.endAll(uid);
  return json(200, { id: uid, suspended: true });
}

// The allow-list is the alpha's (and this Mac's) only: in production the router answers 404 for
// these routes before anything else, as for an unknown path (routes/index.ts, alphaOnly).

export async function postAllowlistAdd(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['phone', 'label']);
  const phone = fields.phone('phone');
  const label = fields.line('label', 40, { optional: true });
  fields.done();
  await allowlistAdd(who(ctx), phone as string, label ?? null);
  return json(200, { phone, label: label ?? null });
}

export async function postAllowlistRemove(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['phone']);
  const phone = fields.phone('phone');
  fields.done();
  await allowlistRemove(who(ctx), phone as string);
  return json(200, { phone });
}

/**
 * POST /admin/accounts/erase (review TB-R14): a tester's account, a patient's or a health worker's,
 * deleted as their own deletion deletes it (db/erase.ts), with the admin named in the audit rows.
 * The number goes in the body, never the path (5.1). An admin's account is refused, the caller's
 * own included (403 wrong_role), and a number with no account is 404; neither deletes anything.
 * The allow-list stays as it is: RUNBOOK 9 takes the number off it first (disallow). No PIN: the
 * admin's session lasts an hour at most, and scripts/care-admin.mjs asks for a typed yes.
 */
export async function postEraseAccount(ctx: Ctx): Promise<Response> {
  const admin = signedIn(ctx);
  const fields = new Fields(ctx.body, ['phone']);
  const phone = fields.phone('phone') as string;
  fields.done();
  const account = await ctx.accounts.findByPhone(phone);
  if (!account) throw new HttpError(404, 'not_found');
  // No profile yet: a sign-up that died half-way, deleted all the same.
  const role = (await loadCaller(ctx.env.DB, account.userId))?.role ?? null;
  if (role === 'admin') throw new HttpError(403, 'wrong_role');
  const erased = await eraseAccount(ctx.env.DB, ctx.now, ctx.requestId, { userId: account.userId, role, phone, phoneKey: await phoneKey(ctx.env, phone), by: { admin: admin.userId } });
  // Not deleted: gone already, by its own deletion or another admin's a moment ago, or an admin's
  // account by now (the batch checks again).
  if (!erased) throw (await loadCaller(ctx.env.DB, account.userId))?.role === 'admin' ? new HttpError(403, 'wrong_role') : new HttpError(404, 'not_found');
  return json(200, { id: account.userId, role, erased: true });
}
