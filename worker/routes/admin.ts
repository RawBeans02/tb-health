// Admin (MY-CARE-PLAN 5.3, decision 2, T5, T14, T18): invitations, verifying and suspending
// health workers, and the alpha's allow-list. No admin route returns record data.
import { showCode } from '../crypto.ts';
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
