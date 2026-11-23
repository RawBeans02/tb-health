// The patient's sharing (MY-CARE-PLAN 5.3, all PATIENT; 5.4; T5, T6, T7; phase D's D4). The
// patient types a health worker's code, sees who it is (the preview), then shares; or shows a
// one-time code of their own for a health worker to redeem (D5). A share is with a person (N4).
// Any code that finds no verified, active worker is the same 404 (T5; DB6); one that can't be a
// code is a field error, 422. Each lookup is counted before the code is checked (5.4; DB7).
import { showCode } from '../crypto.ts';
import { addShare, countTry, issuePatientCode, liveShare, shareStopped, stopShare, workerByCode, type ShareableWorker } from '../db/sharing.ts';
import { empty, HttpError, json } from '../http.ts';
import { scoped, signedIn, type Ctx } from '../router.ts';
import { Fields } from '../validate.ts';

const iso = (ms: number): string => new Date(ms).toISOString();
const retryAfter = (ms: number): Record<string, string> => ({ 'Retry-After': String(Math.max(1, Math.ceil(ms / 1000))) });

/** Counts a lookup (5.4): over 10 an hour is 429 too_many, with Retry-After. */
export async function counted(ctx: Ctx, redeem: boolean): Promise<void> {
  const tried = await countTry(ctx.env.DB, signedIn(ctx).userId, redeem, ctx.now);
  if (!tried.ok) throw new HttpError(429, 'too_many', undefined, retryAfter(tried.retryAfterMs));
}

/** The health worker a typed code names, counted first; 404 if none is verified and active (T5). */
async function workerFor(ctx: Ctx): Promise<ShareableWorker> {
  const fields = new Fields(ctx.body, ['worker_code']);
  const code = fields.code('worker_code');
  fields.done();
  await counted(ctx, false);
  const worker = await workerByCode(ctx.env.DB, code as string);
  if (!worker) throw new HttpError(404, 'not_found');
  return worker;
}

/** POST /care/shares/preview: who a code names, so the patient sees it before sharing (5.3, T5). */
export async function postSharePreview(ctx: Ctx): Promise<Response> {
  const worker = await workerFor(ctx);
  return json(200, { display_name: worker.displayName, facility_id: worker.facilityId });
}

/** POST /care/shares: shares with the health worker the code names. A repeat answers 200 with the live share (DB5). */
export async function postShare(ctx: Ctx): Promise<Response> {
  const worker = await workerFor(ctx);
  const scope = scoped(ctx);
  const made = await addShare(ctx.env.DB, scope, worker.userId, ctx.now, ctx.requestId);
  const share = await liveShare(ctx.env.DB, scope, made.id);
  return json(made.added ? 201 : 200, { id: made.id, display_name: worker.displayName, facility_id: worker.facilityId, since: iso(share?.createdAt ?? ctx.now) });
}

/** DELETE /care/shares/{shareId}: stops sharing at once. 409 if already stopped; 404 for any share that isn't the patient's (DB5). */
export async function deleteShare(ctx: Ctx): Promise<Response> {
  new Fields(ctx.body, []).done();
  const scope = scoped(ctx);
  const id = ctx.params['shareId'] ?? '';
  if (await stopShare(ctx.env.DB, scope, { shareId: id }, { userId: signedIn(ctx).userId, role: 'patient' }, ctx.now, ctx.requestId)) return empty(204);
  if (await shareStopped(ctx.env.DB, scope, id)) throw new HttpError(409, 'already_stopped');
  throw new HttpError(404, 'not_found');
}

/** POST /care/patient-code: a code for a health worker to redeem, once, within 10 minutes; the last unused one stops working (DB8). */
export async function postPatientCode(ctx: Ctx): Promise<Response> {
  new Fields(ctx.body, []).done();
  const made = await issuePatientCode(ctx.env.DB, scoped(ctx), ctx.env.CODE_HMAC_KEY, ctx.now, ctx.requestId);
  return json(201, { code: showCode(made.code), expires_at: iso(made.expiresAt) });
}
