// The spike's own sign-in guards, in D1 (MY-CARE-PLAN 5.4, T1, T2): the per-number PIN
// lockout and the codes for sign-up and PIN reset. Numbers are keyed by an HMAC under
// CODE_HMAC_KEY, so the guards hold no phone number, and unknown numbers are guarded the same.
import { Buffer } from 'node:buffer';
import { timingSafeEqual } from 'node:crypto';
import type { Env } from './env.ts';
import { hmac } from './pin.ts';

export const LOCK = { failures: 5, firstMs: 15 * 60_000, maxMs: 60 * 60_000 } as const;
export const CODE = { lifeMs: 5 * 60_000, tries: 3 } as const;

const b64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');

export const phoneKey = async (env: Env, phone: string): Promise<string> => b64(await hmac(env.CODE_HMAC_KEY, `phone:${phone}`));
const codeKey = async (env: Env, phone: string, purpose: string, code: string): Promise<string> =>
  b64(await hmac(env.CODE_HMAC_KEY, `code:${purpose}:${phone}:${code}`));

/** Milliseconds the number stays locked, or 0. */
export async function lockedFor(env: Env, key: string, now: number): Promise<number> {
  const row = await env.DB.prepare('SELECT locked_until FROM login_guards WHERE phone_hmac = ?1').bind(key).first<{ locked_until: number | null }>();
  return row?.locked_until && row.locked_until > now ? row.locked_until - now : 0;
}

/**
 * Counts a wrong PIN. The 5th in a row locks the number: 15 minutes, doubling with each later
 * lockout, at most an hour (5.4). The reply to the try that locks is still the generic 401;
 * the next try gets the 429.
 */
export async function recordFailure(env: Env, key: string, now: number): Promise<void> {
  const row = await env.DB.prepare(
    `INSERT INTO login_guards (phone_hmac, failures, window_start) VALUES (?1, 1, ?2)
     ON CONFLICT (phone_hmac) DO UPDATE SET failures = failures + 1
     RETURNING failures, lockouts`,
  )
    .bind(key, now)
    .first<{ failures: number; lockouts: number }>();
  if (!row || row.failures < LOCK.failures) return;
  const lockMs = Math.min(LOCK.firstMs * 2 ** row.lockouts, LOCK.maxMs);
  await env.DB.prepare('UPDATE login_guards SET failures = 0, window_start = ?2, locked_until = ?3, lockouts = lockouts + 1 WHERE phone_hmac = ?1')
    .bind(key, now, now + lockMs)
    .run();
}

export async function recordSuccess(env: Env, key: string): Promise<void> {
  await env.DB.prepare('UPDATE login_guards SET failures = 0, lockouts = 0, locked_until = NULL WHERE phone_hmac = ?1').bind(key).run();
}

/**
 * Issues a code for an allow-listed number: in the alpha, the test code (T18). The caller
 * answers the same way whether or not a code was issued (T20).
 */
export async function issueCode(env: Env, phone: string, purpose: 'signup' | 'reset', now: number): Promise<boolean> {
  const listed = await env.DB.prepare('SELECT 1 AS listed FROM signup_allowlist WHERE phone_e164 = ?1').bind(phone).first();
  if (!listed || !env.ALPHA_TEST_CODE) return false;
  await env.DB.prepare(
    `INSERT INTO codes (phone_hmac, purpose, code_hmac, expires_at, attempts) VALUES (?1, ?2, ?3, ?4, 0)
     ON CONFLICT (phone_hmac, purpose) DO UPDATE SET code_hmac = excluded.code_hmac, expires_at = excluded.expires_at, attempts = 0`,
  )
    .bind(await phoneKey(env, phone), purpose, await codeKey(env, phone, purpose, env.ALPHA_TEST_CODE), now + CODE.lifeMs)
    .run();
  return true;
}

/**
 * Checks and spends a code: one use, 5 minutes, 3 tries. Deleting the row is the gate, so two
 * requests racing with the right code can't both pass.
 */
export async function checkCode(env: Env, phone: string, purpose: 'signup' | 'reset', code: string, now: number): Promise<'ok' | 'invalid'> {
  const key = await phoneKey(env, phone);
  const row = await env.DB.prepare('SELECT code_hmac, expires_at, attempts FROM codes WHERE phone_hmac = ?1 AND purpose = ?2')
    .bind(key, purpose)
    .first<{ code_hmac: string; expires_at: number; attempts: number }>();
  if (!row) return 'invalid';
  if (row.expires_at <= now || row.attempts >= CODE.tries) {
    await env.DB.prepare('DELETE FROM codes WHERE phone_hmac = ?1 AND purpose = ?2').bind(key, purpose).run();
    return 'invalid';
  }
  const given = Buffer.from(await codeKey(env, phone, purpose, code));
  const stored = Buffer.from(row.code_hmac);
  if (given.length !== stored.length || !timingSafeEqual(given, stored)) {
    await env.DB.prepare('UPDATE codes SET attempts = attempts + 1 WHERE phone_hmac = ?1 AND purpose = ?2').bind(key, purpose).run();
    return 'invalid';
  }
  const spent = await env.DB.prepare(
    'DELETE FROM codes WHERE phone_hmac = ?1 AND purpose = ?2 AND code_hmac = ?3 AND attempts < ?4 AND expires_at > ?5 RETURNING 1 AS spent',
  )
    .bind(key, purpose, row.code_hmac, CODE.tries, now)
    .first();
  return spent ? 'ok' : 'invalid';
}
