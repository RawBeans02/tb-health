// The caller's own account (MY-CARE-PLAN 5.3): GET and PATCH /me. The export and deletion
// (GET /me/export, POST /me/delete) come with the privacy pack, phase E.
import type { Caller } from '../access.ts';
import { updateProfile } from '../db/people.ts';
import { HttpError, json } from '../http.ts';
import { signedIn, type Ctx } from '../router.ts';
import { Fields } from '../validate.ts';

/** `me` as every route that returns it shows it (5.3). Instants go out as ISO 8601 UTC (5.1). */
export function meOf(caller: Caller) {
  return {
    id: caller.userId,
    role: caller.role,
    display_name: caller.displayName,
    lang: caller.lang,
    consent: caller.consent ? { version: caller.consent.version, agreed_at: new Date(caller.consent.agreedAt).toISOString() } : null,
    // A health worker's status: My care and My patients show W4 or W36 unless verified and not suspended (DB17).
    ...(caller.worker ? { verified: caller.worker.verifiedAt !== null, suspended: caller.worker.suspendedAt !== null } : {}),
  };
}

export const getMe = async (ctx: Ctx): Promise<Response> => json(200, meOf(signedIn(ctx)));

export async function patchMe(ctx: Ctx): Promise<Response> {
  const caller = signedIn(ctx);
  const fields = new Fields(ctx.body, ['display_name', 'lang']);
  const displayName = fields.line('display_name', 60, { optional: true });
  const lang = fields.oneOf('lang', ['en', 'fil'] as const, { optional: true });
  fields.done();
  if (displayName === undefined && lang === undefined) throw new HttpError(422, 'nothing_to_change');
  // A health worker who changes their name needs verifying again (T5; the lead's call on http-A11).
  const workerRenamed = caller.role === 'worker' && displayName !== undefined && displayName !== caller.displayName;
  await updateProfile({ db: ctx.env.DB, now: ctx.now, requestId: ctx.requestId, actorId: caller.userId }, { displayName, lang }, workerRenamed);
  const worker = workerRenamed && caller.worker ? { ...caller.worker, verifiedAt: null } : caller.worker;
  return json(200, meOf({ ...caller, displayName: displayName ?? caller.displayName, lang: lang ?? caller.lang, worker }));
}
