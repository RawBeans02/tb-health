// A health worker's own status (MY-CARE-PLAN 5.3): GET /worker, for verified workers and for
// those who can't act yet. Their code to give patients only once they're verified (T5).
// POST /worker/share-code replaces that code (phase D).
import { showCode } from '../crypto.ts';
import { replaceShareCode, workerStatus } from '../db/people.ts';
import { Fields } from '../validate.ts';
import { HttpError, json } from '../http.ts';
import { signedIn, type Ctx } from '../router.ts';

export async function getWorker(ctx: Ctx): Promise<Response> {
  const status = await workerStatus(ctx.env.DB, signedIn(ctx).userId);
  if (!status) throw new HttpError(404, 'not_found');
  return json(200, {
    verified: status.verified,
    suspended: status.suspended,
    facility_id: status.facilityId,
    ...(status.shareCode ? { share_code: showCode(status.shareCode) } : {}),
  });
}

/** POST /worker/share-code (WORKER): a new code; the old one stops naming this worker at once (5.3, T6). API only this week (DB21). */
export async function postShareCode(ctx: Ctx): Promise<Response> {
  new Fields(ctx.body, []).done();
  const code = await replaceShareCode({ db: ctx.env.DB, now: ctx.now, requestId: ctx.requestId, actorId: signedIn(ctx).userId });
  return json(200, { share_code: showCode(code) });
}
