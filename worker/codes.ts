// The codes sent to a phone (MY-CARE-PLAN 5.3, 5.4, T1, T18, T19, T24): at sign-up, at a PIN
// reset, and at a log-in after the third lockout. One live code per number and purpose, kept
// only as an HMAC in our own table (0002's codes), for 5 minutes and 3 tries, and spent on use.
// The phone plugin stores codes in plain text and makes them itself, so it never sees ours: its
// verifyOTP hook calls checkCode (accounts.ts).
// The alpha and this Mac send no SMS: allow-listed numbers get the fixed test code (T18).
// Production's SMS waits for decision 1's provider, so a code request there answers 503.
import { hmac } from './crypto.ts';
import type { Db } from './db/d1.ts';
import { allowListed } from './db/people.ts';
import type { Env } from './env.ts';
import { standing } from './guard.ts';
import { HttpError } from './http.ts';
import { logError } from './log.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type CodePurpose = 'signup' | 'reset' | 'login';
export const CODE_PURPOSES: readonly CodePurpose[] = ['signup', 'reset', 'login'];

/** 5 minutes and 3 tries, the phone plugin's defaults, kept (T1). */
export const CODE = { lifeMs: 5 * MINUTE, tries: 3 } as const;

/**
 * Code requests (5.4, T19): sign-up and reset codes, 3 per number an hour and 5 a day between
 * them; log-in codes (T24's, from the third lockout), 3 per number an hour on their own, so a
 * stranger using up a number's daily codes can't keep its owner out for longer than an hour
 * (the lead's call on t24-1, 23 Nov 2026).
 * - **The daily cap** (`daily`, whose alert is T19's) counts sign-up and reset codes only. Log-in
 *   codes neither count toward it nor wait for it, so a cap kept full can't keep a locked-out
 *   owner from logging in (review TB-R5; decision MC13, which reverses t24-1's "inside the daily
 *   cap").
 * - **A log-in code** is made only for a number that has an account and whose log-in needs a code
 *   now (sendCode). With no cap of their own across numbers, the code step itself is their bound:
 *   15 wrong PINs, under the per-client limit (MC11), before a number gets there.
 * DAILY is a placeholder: the owner's figure, with decision 1's provider (open point 30). The 20
 * an hour per IP address is a Cloudflare rule, outside the Worker: the guards keep no IP address
 * (3.3; the lead's call e).
 */
export const SENDS = { perHour: 3, perDay: 5, loginPerHour: 3, daily: 200 } as const;

/**
 * What the guards and codes key on instead of a phone number (3.3). Its own type, so a route
 * can't hand guard.ts the number itself (data-A10).
 */
export type PhoneKey = string & { readonly phoneKey: unique symbol };
export const phoneKey = async (env: Env, phone: string): Promise<PhoneKey> => (await hmac(env.CODE_HMAC_KEY, 'phone', phone)) as PhoneKey;
const codeKey = (env: Env, phone: string, purpose: CodePurpose, code: string): Promise<string> => hmac(env.CODE_HMAC_KEY, 'sms_code', `${purpose}:${phone}:${code}`);

/**
 * Counts a send if every cap allows it, in one statement, so requests at the same moment can't
 * all pass the count (data-A2). If it doesn't, says which cap held: the daily one is the owner's
 * alert (T19). A log-in code has only its number's own cap (review TB-R5).
 */
export async function claimSend(db: Db, key: PhoneKey, purpose: CodePurpose, now: number): Promise<'ok' | 'number' | 'daily'> {
  const { meta } = await db
    .prepare(
      `INSERT INTO code_sends (phone_hmac, purpose, sent_at)
       SELECT ?1, ?2, ?3
       WHERE CASE WHEN ?2 = 'login'
           THEN (SELECT count(*) FROM code_sends WHERE phone_hmac = ?1 AND purpose = 'login' AND sent_at > ?4) < ?9
           ELSE (SELECT count(*) FROM code_sends WHERE phone_hmac = ?1 AND purpose <> 'login' AND sent_at > ?4) < ?6
             AND (SELECT count(*) FROM code_sends WHERE phone_hmac = ?1 AND purpose <> 'login' AND sent_at > ?5) < ?7
             AND (SELECT count(*) FROM code_sends WHERE purpose <> 'login' AND sent_at > ?5) < ?8
         END`,
    )
    .bind(key, purpose, now, now - HOUR, now - DAY, SENDS.perHour, SENDS.perDay, SENDS.daily, SENDS.loginPerHour)
    .run();
  if (meta.changes > 0) return 'ok';
  if (purpose === 'login') return 'number';
  const row = await db.prepare("SELECT count(*) AS everyone FROM code_sends WHERE purpose <> 'login' AND sent_at > ?1").bind(now - DAY).first<{ everyone: number }>();
  return row !== null && row.everyone >= SENDS.daily ? 'daily' : 'number';
}

/**
 * POST /auth/code's work (5.3). The caller always gets the same 202 (T20), so this says nothing
 * about the number. Off the allow-list, or past a cap, no code is made. Nor is a log-in code for a
 * number that has no account, or whose log-in doesn't need a code now (guard.ts standing; review
 * TB-R5, decision MC13): then nothing is written, not even a send. `hasAccount` is the account
 * library's lookup (routes/auth.ts). Both are read for every allow-listed log-in request, in the
 * same order, whatever the answers.
 */
export async function sendCode(env: Env, phone: string, purpose: CodePurpose, now: number, requestId: string, hasAccount: (phone: string) => Promise<boolean>): Promise<void> {
  if (env.ENVIRONMENT === 'production') throw new HttpError(503, 'sms_not_configured');
  if (!(await allowListed(env.DB, phone))) return;
  const key = await phoneKey(env, phone);
  if (purpose === 'login') {
    const due = (await standing(env.DB, key, now)).needsCode;
    const known = await hasAccount(phone);
    if (!due || !known) return;
  }
  const claimed = await claimSend(env.DB, key, purpose, now);
  if (claimed === 'daily') logError('auth_code', 202, 'daily_cap', requestId);
  if (claimed !== 'ok') return;
  await env.DB.prepare(
    `INSERT INTO codes (phone_hmac, purpose, code_hmac, expires_at, attempts) VALUES (?1, ?2, ?3, ?4, 0)
     ON CONFLICT (phone_hmac, purpose) DO UPDATE SET code_hmac = excluded.code_hmac, expires_at = excluded.expires_at, attempts = 0`,
  )
    .bind(key, purpose, await codeKey(env, phone, purpose, env.ALPHA_TEST_CODE ?? ''), now + CODE.lifeMs)
    .run();
}

/**
 * Checks and spends a code: one use, 5 minutes, 3 tries (T1). Each try is counted before its
 * code is compared, in one statement, so tries sent at the same moment can't get more than 3
 * comparisons between them (codes-1, as data-A1 for PINs). Deleting the row is the gate for a
 * right one, so two requests with the same right code can't both pass.
 */
export async function checkCode(env: Env, phone: string, purpose: CodePurpose, code: string, now: number): Promise<'ok' | 'invalid'> {
  const key = await phoneKey(env, phone);
  const counted = await env.DB.prepare(
    'UPDATE codes SET attempts = attempts + 1 WHERE phone_hmac = ?1 AND purpose = ?2 AND attempts < ?3 AND expires_at > ?4 RETURNING code_hmac, attempts',
  )
    .bind(key, purpose, CODE.tries, now)
    .first<{ code_hmac: string; attempts: number }>();
  if (!counted) {
    // None, used up or run out: a spent or expired code goes.
    await env.DB.prepare('DELETE FROM codes WHERE phone_hmac = ?1 AND purpose = ?2 AND (attempts >= ?3 OR expires_at <= ?4)').bind(key, purpose, CODE.tries, now).run();
    return 'invalid';
  }
  if (!/^\d{6}$/.test(code) || counted.code_hmac !== (await codeKey(env, phone, purpose, code))) {
    if (counted.attempts >= CODE.tries) await env.DB.prepare('DELETE FROM codes WHERE phone_hmac = ?1 AND purpose = ?2 AND attempts >= ?3').bind(key, purpose, CODE.tries).run();
    return 'invalid';
  }
  const spent = await env.DB.prepare('DELETE FROM codes WHERE phone_hmac = ?1 AND purpose = ?2 AND code_hmac = ?3 RETURNING 1 AS spent')
    .bind(key, purpose, counted.code_hmac)
    .first();
  return spent ? 'ok' : 'invalid';
}
