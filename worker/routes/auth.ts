// Accounts (MY-CARE-PLAN 5.3, 5.4, T1 to T3, T5, T18 to T20, T24): codes, sign-up, log-in, PIN
// reset, log-out and log out everywhere. The library is reached only through accounts.ts; the
// lockout and the codes are ours (guard.ts, codes.ts). Every failure that could tell whether a
// number has an account gets the same answer as the case where it doesn't (T20).
import { loadCaller, type Caller } from '../access.ts';
import { audit } from '../db/audit.ts';
import { eraseAccount } from '../db/erase.ts';
import { addPerson, allowListed, auditPinReset, clearVerification, openInvitation, reopenInvitation, useInvitation } from '../db/people.ts';
import { checkCode, CODE_PURPOSES, phoneKey, sendCode } from '../codes.ts';
import { hmac, readCode, readSetupSecret, sha256Hex } from '../crypto.ts';
import { afterReset, beginAttempt, LOCK, lock, lockLength, standing, succeed, uncount } from '../guard.ts';
import { empty, HttpError, json } from '../http.ts';
import { NOTICE_VERSION } from '../notice.ts';
import { commonPin, isPin } from '../pin.ts';
import { signedIn, type Ctx } from '../router.ts';
import { Fields } from '../validate.ts';
import { meOf } from './me.ts';

const SIX_DIGITS = /^\d{6}$/;
const retryAfter = (ms: number): Record<string, string> => ({ 'Retry-After': String(Math.max(1, Math.ceil(ms / 1000))) });
const locked = (ms: number): HttpError => new HttpError(429, 'locked', undefined, retryAfter(ms));
/** The alpha and this Mac sign up and send codes to allow-listed made-up numbers only (T18). */
const listed = async (ctx: Ctx, phone: string): Promise<boolean> => ctx.env.ENVIRONMENT === 'production' || (await allowListed(ctx.env.DB, phone));

/** Audits a lock this request set, as the number's owner if it has an account (T2). */
async function auditLock(ctx: Ctx, phone: string): Promise<void> {
  const account = await ctx.accounts.findByPhone(phone);
  const caller = account ? await loadCaller(ctx.env.DB, account.userId) : null;
  const actor = caller ? { actorId: caller.userId, actorRole: caller.role } : { actorId: null, actorRole: 'system' as const };
  await audit(ctx.env.DB, ctx.now, ctx.requestId, { ...actor, action: 'locked' }).run();
}

/** A six-digit code field: required, or optional for the log-in (T24). */
function codeField(fields: Fields, body: Readonly<Record<string, unknown>>, name: string, optional = false): string | undefined {
  const value = body[name];
  if (value === undefined || value === null) {
    if (!optional) fields.errors[name] = 'required';
    return undefined;
  }
  if (typeof value === 'string' && SIX_DIGITS.test(value)) return value;
  fields.errors[name] = 'invalid';
  return undefined;
}

/** A PIN field: 6 digits; at sign-up and reset, not one of the easiest to guess (T2). */
export function pinField(fields: Fields, body: Readonly<Record<string, unknown>>, name: string, refuseCommon: boolean): string | undefined {
  const value = body[name];
  if (value === undefined || value === null) {
    fields.errors[name] = 'required';
    return undefined;
  }
  if (!isPin(value)) {
    fields.errors[name] = 'invalid';
    return undefined;
  }
  if (refuseCommon && commonPin(value)) {
    fields.errors[name] = 'common';
    return undefined;
  }
  return value;
}

/**
 * POST /auth/code: 202 whatever the number (T20). A log-in code is made only for a number with an
 * account whose log-in needs one now, from T24's third lockout (codes.ts sendCode; review TB-R5).
 */
export async function postCode(ctx: Ctx): Promise<Response> {
  const fields = new Fields(ctx.body, ['phone', 'purpose']);
  const phone = fields.phone('phone');
  const purpose = fields.oneOf('purpose', CODE_PURPOSES);
  fields.done();
  const hasAccount = async (number: string) => (await ctx.accounts.findByPhone(number)) !== null;
  await sendCode(ctx.env, phone as string, purpose as (typeof CODE_PURPOSES)[number], ctx.now, ctx.requestId, hasAccount);
  return empty(202);
}

/**
 * POST /auth/signup: the code and the PIN in one request (5.3). Patients, or health workers with
 * an invitation for this number (T5). Adults only (decision 6), with consent to the notice in force.
 */
export async function postSignup(ctx: Ctx): Promise<Response> {
  const { env, body } = ctx;
  const fields = new Fields(body, ['phone', 'code', 'role', 'display_name', 'invite_code', 'pin', 'consent', 'adult', 'lang']);
  const phone = fields.phone('phone');
  const code = codeField(fields, body, 'code');
  const role = fields.oneOf('role', ['patient', 'worker'] as const);
  const displayName = fields.line('display_name', 60);
  const pin = pinField(fields, body, 'pin', true);
  const lang = fields.oneOf('lang', ['en', 'fil'] as const, { optional: true }) ?? 'en';
  const consent = body.consent;
  if (!consent || typeof consent !== 'object' || Array.isArray(consent) || Object.keys(consent).some((key) => key !== 'notice_version')) fields.errors.consent = 'required';
  else if ((consent as { notice_version?: unknown }).notice_version !== NOTICE_VERSION) fields.errors.consent = 'notice_version';
  if (body.adult !== true) fields.errors.adult = 'required';
  let invite: string | null = null;
  if (role === 'worker') {
    invite = readCode(body.invite_code);
    if (!invite) fields.errors.invite_code = body.invite_code === undefined ? 'required' : 'invalid';
  } else if (body.invite_code !== undefined) fields.errors.invite_code = 'unknown';
  fields.done();

  // Off the allow-list, a number gets no code, so its sign-up fails as a wrong code does (T18).
  if (!(await listed(ctx, phone as string))) throw new HttpError(401, 'invalid_code');
  const invitation = invite ? await openInvitation(env.DB, await hmac(env.CODE_HMAC_KEY, 'invite', invite), phone as string, ctx.now) : null;
  if (invite && !invitation) throw new HttpError(422, 'validation', { invite_code: 'invalid' });
  if ((await checkCode(env, phone as string, 'signup', code as string, ctx.now)) !== 'ok') throw new HttpError(401, 'invalid_code');

  const existing = await ctx.accounts.findByPhone(phone as string);
  if (existing) {
    // A sign-up that died half-way (its request killed, say) leaves a user with no profile. The
    // code proves the number, so that user goes, rather than blocking the number for good (spike-A9).
    if (await loadCaller(env.DB, existing.userId)) throw new HttpError(409, 'phone_taken');
    // Removed only if it still has no profile, checked inside the deletion's own batch (review
    // TB-R11): a sign-up for the same number that finished a moment ago keeps its account. The
    // number's invitation stays, or opens again if this user spent it, so a health worker's retry
    // can still use it (G1-3).
    const unfinished = { userId: existing.userId, role: null, phone: phone as string, phoneKey: await phoneKey(env, phone as string), by: 'system', only: { when: 'unfinished' }, signupRetry: true } as const;
    if (!(await eraseAccount(env.DB, ctx.now, ctx.requestId, unfinished))) throw new HttpError(409, 'phone_taken');
  }
  const started = await ctx.accounts.create({ phone: phone as string, pin: pin as string });
  try {
    if (invitation && !(await useInvitation(env.DB, invitation.id, started.userId, ctx.now))) throw new HttpError(422, 'validation', { invite_code: 'invalid' });
    try {
      await addPerson(env.DB, ctx.now, ctx.requestId, {
        userId: started.userId,
        role: role as 'patient' | 'worker',
        displayName: displayName as string,
        lang,
        noticeVersion: NOTICE_VERSION,
        ...(invitation ? { facilityId: invitation.facilityId } : {}),
      });
    } catch (error) {
      if (invitation) await reopenInvitation(env.DB, invitation.id, started.userId);
      throw error;
    }
  } catch (error) {
    await ctx.accounts.remove(started.userId);
    throw error;
  }
  const caller = await loadCaller(env.DB, started.userId);
  if (!caller) throw new HttpError(500, 'signup_incomplete');
  return json(201, meOf(caller), { cookies: started.cookies });
}

/**
 * A log-in whose code was wrong (T24) still checks the PIN, once, and ignores the result. A right
 * code with a wrong PIN checks it once too, so the time taken doesn't tell a right code from a
 * wrong one (T20; review TB-R8). An unknown number gets the library's dummy hash (accounts.ts).
 */
async function wrongCode(ctx: Ctx, phone: string, pin: string): Promise<{ ok: false; userId: string | null }> {
  const userId = (await ctx.accounts.findByPhone(phone))?.userId ?? null;
  await ctx.accounts.checkPin(userId ?? '', pin);
  return { ok: false, userId };
}

/**
 * POST /auth/login (5.3, 5.4, T2, T20, T24): the PIN, and a code from the third lockout on. Each
 * try is counted before its PIN is checked; the 5th wrong one locks the number, and a locked
 * number gets 429 with Retry-After whatever it sends. A right log-in reports the wrong tries
 * since the last one (T24's notice) and clears the record.
 */
export async function postLogin(ctx: Ctx): Promise<Response> {
  const { env, body } = ctx;
  const fields = new Fields(body, ['phone', 'pin', 'code']);
  const phone = fields.phone('phone') as string;
  const pin = pinField(fields, body, 'pin', false) as string;
  const code = codeField(fields, body, 'code', true);
  fields.done();

  const key = await phoneKey(env, phone);
  const before = await standing(env.DB, key, ctx.now);
  if (before.lockedMs > 0) throw locked(before.lockedMs);
  // T24: from the third lockout on, a try without a code isn't counted, and asks for one.
  if (before.needsCode && code === undefined) throw new HttpError(401, 'code_needed');

  const attempt = await beginAttempt(env.DB, key, ctx.now);
  if (!attempt.counted) throw locked(attempt.lockedMs);
  if (attempt.failures > LOCK.tries) {
    // Sent at the same moment as the 5th: refused unchecked. It may be the one that locks.
    if (await lock(env.DB, key, attempt.lockouts, ctx.now)) await auditLock(ctx, phone);
    throw locked(lockLength(attempt.lockouts));
  }

  const codeOk = !before.needsCode || (await checkCode(env, phone, 'login', code as string, ctx.now)) === 'ok';
  // The PIN hash before the check: if a reset writes a new one while this log-in checks the old
  // PIN, the session this log-in starts must not outlive the reset (review TB-R7). Read for every
  // number, known or not, so the work stays the same (T20).
  const hashBefore = await ctx.accounts.pinHashOf(phone);
  // An unknown number, a wrong PIN or a wrong code: the same work and the same answer (T20).
  const result = codeOk ? await ctx.accounts.signIn(phone, pin) : await wrongCode(ctx, phone, pin);
  // An account with no PIN yet (a seeded admin before admin-setup): the library refuses it before
  // any hash, so its PIN is checked here, which costs the dummy hash an unknown number's does (T20).
  if (codeOk && !result.ok && result.userId !== null && hashBefore === null) await ctx.accounts.checkPin(result.userId, pin);
  if (result.ok && (await ctx.accounts.pinHashOf(phone)) !== hashBefore) {
    await ctx.accounts.endAll(result.started.userId);
    throw new HttpError(401, 'invalid_login');
  }
  if (!result.ok) {
    const failed = result.userId ? await loadCaller(env.DB, result.userId) : null;
    const actor = failed ? { actorId: failed.userId, actorRole: failed.role } : { actorId: null, actorRole: 'system' as const };
    const lockedNow = attempt.failures === LOCK.tries && (await lock(env.DB, key, attempt.lockouts, ctx.now));
    await env.DB.batch([
      audit(env.DB, ctx.now, ctx.requestId, { ...actor, action: 'login_failed' }),
      ...(lockedNow ? [audit(env.DB, ctx.now, ctx.requestId, { ...actor, action: 'locked' })] : []),
    ]);
    throw new HttpError(401, 'invalid_login');
  }

  const caller = await loadCaller(env.DB, result.started.userId);
  if (!caller) {
    // An account whose sign-up never finished can't be used (access.ts).
    await ctx.accounts.endAll(result.started.userId);
    throw new HttpError(401, 'invalid_login');
  }
  const wrongTries = await succeed(env.DB, key, attempt);
  await audit(env.DB, ctx.now, ctx.requestId, { actorId: caller.userId, actorRole: caller.role, action: 'login', target: `profiles:${caller.userId}` }).run();
  return json(200, { ...meOf(caller), wrong_pin_tries: wrongTries }, { cookies: result.started.cookies });
}

/**
 * POST /auth/reset-pin (5.3, T1): a reset code and a new PIN; ends every session. A health worker
 * needs verifying again. An admin's PIN is never set by a code (review TB-R3): the alpha's test
 * code is shared, and anyone can ask for codes to an admin's number. A seeded admin's first PIN
 * comes from POST /auth/admin-setup instead. In the alpha, a code never sets the PIN of any
 * account that already has one, which every finished sign-up does (review TB-R2; decision MC12):
 * every tester holds the same test code, so it proves nothing about whose number it is. A tester
 * who forgets their PIN is erased and signs up again (RUNBOOK 9). The code is checked first, the
 * same work for every number: only someone holding the number's code learns whether it has an
 * account (T20, auth-1).
 */
export async function postResetPin(ctx: Ctx): Promise<Response> {
  const { env, body } = ctx;
  const fields = new Fields(body, ['phone', 'code', 'pin']);
  const phone = fields.phone('phone') as string;
  const code = codeField(fields, body, 'code') as string;
  const pin = pinField(fields, body, 'pin', true) as string;
  fields.done();

  if (!(await listed(ctx, phone))) throw new HttpError(401, 'invalid_code');
  if ((await checkCode(env, phone, 'reset', code, ctx.now)) !== 'ok') throw new HttpError(401, 'invalid_code');
  const account = await ctx.accounts.findByPhone(phone);
  const caller = account ? await loadCaller(env.DB, account.userId) : null;
  // No account, an unfinished one, an admin, or in the alpha an account with a PIN: the answer a
  // wrong code gets, with nothing changed (T20; review TB-R2).
  if (!account || !caller || caller.role === 'admin' || (env.ENVIRONMENT === 'alpha' && account.hasPin)) throw new HttpError(401, 'invalid_code');
  if (caller.role === 'worker') await clearVerification(env.DB, caller.userId);
  if (!(await ctx.accounts.resetPin(phone, pin))) throw new HttpError(401, 'invalid_code');
  // Every session again, after the library's own ending, so one a racing log-in started in
  // between goes too (review TB-R7; postLogin checks the hash from its side).
  await ctx.accounts.endAll(caller.userId);
  await auditPinReset(env.DB, ctx.now, ctx.requestId, caller.userId, caller.role);
  await afterReset(env.DB, await phoneKey(env, phone));
  return empty(204);
}

/**
 * POST /auth/admin-setup (review TB-R3): a seeded admin's first PIN, with the one-time setup secret
 * that scripts/care-seed-admin.mjs printed.
 * - **Storage:** the seed stores only the secret's SHA-256, as a library verification row named
 *   after the number, for an hour.
 * - **One use:** the secret is spent before anything else is looked at. A re-seed makes a new one.
 * - **Refusals:** every refusal gets the answer a wrong secret gets.
 */
export async function postAdminSetup(ctx: Ctx): Promise<Response> {
  const { env, body } = ctx;
  const fields = new Fields(body, ['phone', 'secret', 'pin']);
  const phone = fields.phone('phone') as string;
  const typed = fields.line('secret', 80) as string;
  const pin = pinField(fields, body, 'pin', true) as string;
  fields.done();

  const secret = readSetupSecret(typed);
  if (!secret) throw new HttpError(401, 'invalid_code');
  const spent = await env.DB.prepare('DELETE FROM "verification" WHERE "identifier" = ?1 AND "value" = ?2 AND "expiresAt" > ?3 RETURNING 1')
    .bind(`admin-setup-${phone}`, await sha256Hex(secret), new Date(ctx.now).toISOString())
    .first();
  if (!spent) throw new HttpError(401, 'invalid_code');
  const account = await ctx.accounts.findByPhone(phone);
  const caller = account ? await loadCaller(env.DB, account.userId) : null;
  if (!account || !caller || caller.role !== 'admin' || account.hasPin) throw new HttpError(401, 'invalid_code');
  if (!(await ctx.accounts.resetPin(phone, pin))) throw new HttpError(401, 'invalid_code');
  // Every session again, after the library's own ending, so one a racing log-in started in
  // between goes too (review TB-R7; postLogin checks the hash from its side).
  await ctx.accounts.endAll(caller.userId);
  await auditPinReset(env.DB, ctx.now, ctx.requestId, caller.userId, caller.role);
  await afterReset(env.DB, await phoneKey(env, phone));
  return empty(204);
}

/** POST /auth/logout (5.3): ends this session and expires the cookie. Answers during the kill switch too. */
export async function postLogout(ctx: Ctx): Promise<Response> {
  const caller = signedIn(ctx);
  new Fields(ctx.body, []).done();
  const cookies = await ctx.accounts.signOut(ctx.request);
  await audit(ctx.env.DB, ctx.now, ctx.requestId, { actorId: caller.userId, actorRole: caller.role, action: 'logout' }).run();
  return empty(204, { cookies });
}

/**
 * The PIN again, for a step that can't be undone: log out everywhere, or delete the account. A
 * wrong PIN counts toward the number's lockout, as a log-in's does (T2). From the third lockout
 * on, a PIN is checked only with a code (T24), and these routes take none: the owner logs in again
 * with one first, which clears the record (auth-4). A right PIN takes its try back. An account
 * with no number has no lockout to count its tries, so its PIN is never checked: it gets a wrong
 * PIN's answer. None has one today: sign-up and the seed set the number, and nothing removes it.
 */
export async function confirmPin(ctx: Ctx, caller: Caller, pin: string): Promise<void> {
  const { env } = ctx;
  const phone = await ctx.accounts.phoneOf(caller.userId);
  if (!phone) throw new HttpError(401, 'invalid_pin');
  const key = await phoneKey(env, phone);
  if ((await standing(env.DB, key, ctx.now)).needsCode) throw new HttpError(401, 'code_needed');
  const attempt = await beginAttempt(env.DB, key, ctx.now);
  if (!attempt.counted) throw locked(attempt.lockedMs);
  if (attempt.failures > LOCK.tries) {
    if (await lock(env.DB, key, attempt.lockouts, ctx.now)) await audit(env.DB, ctx.now, ctx.requestId, { actorId: caller.userId, actorRole: caller.role, action: 'locked' }).run();
    throw locked(lockLength(attempt.lockouts));
  }
  if (!(await ctx.accounts.checkPin(caller.userId, pin))) {
    const lockedNow = attempt.failures === LOCK.tries && (await lock(env.DB, key, attempt.lockouts, ctx.now));
    if (lockedNow) await audit(env.DB, ctx.now, ctx.requestId, { actorId: caller.userId, actorRole: caller.role, action: 'locked' }).run();
    throw new HttpError(401, 'invalid_pin');
  }
  await uncount(env.DB, key);
}

/** POST /auth/logout-all (5.3, T3): the PIN (confirmPin), then every session ends. */
export async function postLogoutAll(ctx: Ctx): Promise<Response> {
  const { env, body } = ctx;
  const caller = signedIn(ctx);
  const fields = new Fields(body, ['pin']);
  const pin = pinField(fields, body, 'pin', false) as string;
  fields.done();
  await confirmPin(ctx, caller, pin);
  const cookies = await ctx.accounts.signOut(ctx.request);
  await ctx.accounts.endAll(caller.userId);
  await audit(env.DB, ctx.now, ctx.requestId, { actorId: caller.userId, actorRole: caller.role, action: 'logout_all' }).run();
  return empty(204, { cookies });
}
