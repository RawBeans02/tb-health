// The per-number PIN lockout (MY-CARE-PLAN 5.4, T2, T24), in our own table (0002's
// login_guards). It keys on an HMAC of the phone number (codes.ts phoneKey), so it holds no
// number, and an unknown number is guarded exactly as a known one (T20). The caps on codes
// are in codes.ts.
import type { Db } from './db/d1.ts';
import type { PhoneKey } from './phone-key.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * 5 wrong PINs in a row lock the number for 15 minutes, each later lockout twice as long, at
 * most an hour; from the third lockout on, a log-in needs the PIN and a new code (5.4, T24).
 */
export const LOCK = { tries: 5, firstMs: 15 * MINUTE, maxMs: HOUR, codeFrom: 3 } as const;

/** How long a lockout lasts, given how many came before it. */
export const lockLength = (earlier: number): number => Math.min(LOCK.firstMs * 2 ** earlier, LOCK.maxMs);

export interface Standing {
  /** Milliseconds until the number may try again; 0 if it may now. */
  lockedMs: number;
  /** A code is needed with the PIN (T24). */
  needsCode: boolean;
}

/** Where a number stands, before a try is counted. */
export async function standing(db: Db, key: PhoneKey, now: number): Promise<Standing> {
  const row = await db
    .prepare('SELECT locked_until, lockouts FROM login_guards WHERE phone_hmac = ?1')
    .bind(key)
    .first<{ locked_until: number | null; lockouts: number }>();
  if (!row) return { lockedMs: 0, needsCode: false };
  return { lockedMs: row.locked_until !== null && row.locked_until > now ? row.locked_until - now : 0, needsCode: row.lockouts >= LOCK.codeFrom };
}

export type Attempt =
  | { counted: false; lockedMs: number }
  | {
      counted: true;
      /** This try's place in the run: the PIN is checked only for the first LOCK.tries. */
      failures: number;
      lockouts: number;
      /** Wrong tries since the last log-in, this one included (T24's notice). */
      wrongSinceLogin: number;
    };

/**
 * Counts a try before its PIN is checked, in one statement, unless the number is locked
 * (the lead's call on data-A1). Tries sent at the same moment each get their own place, so at
 * most LOCK.tries of a run ever have their PIN checked. A right PIN then clears the record
 * (succeed); a wrong one leaves the count. window_start marks a run's first try; nothing reads it.
 * last_try_at is when the last counted try came: the retention job deletes the row some days
 * after it (0007; MY-CARE-PLAN 3.4).
 */
export async function beginAttempt(db: Db, key: PhoneKey, now: number): Promise<Attempt> {
  const [upserted, read] = await db.batch([
    db
      .prepare(
        `INSERT INTO login_guards (phone_hmac, failures, window_start, wrong_since_login, last_try_at) VALUES (?1, 1, ?2, 1, ?2)
         ON CONFLICT (phone_hmac) DO UPDATE SET
           failures = failures + 1,
           wrong_since_login = wrong_since_login + 1,
           window_start = CASE WHEN failures = 0 THEN ?2 ELSE window_start END,
           last_try_at = ?2
         WHERE locked_until IS NULL OR locked_until <= ?2
         RETURNING failures, lockouts, wrong_since_login`,
      )
      .bind(key, now),
    db.prepare('SELECT locked_until FROM login_guards WHERE phone_hmac = ?1').bind(key),
  ]);
  const row = upserted?.results[0] as { failures: number; lockouts: number; wrong_since_login: number } | undefined;
  if (row) return { counted: true, failures: row.failures, lockouts: row.lockouts, wrongSinceLogin: row.wrong_since_login };
  const lockedUntil = (read?.results[0] as { locked_until: number | null } | undefined)?.locked_until ?? null;
  return { counted: false, lockedMs: lockedUntil !== null && lockedUntil > now ? lockedUntil - now : lockLength(0) };
}

/**
 * Locks the number once its run has reached LOCK.tries: after the 5th wrong PIN, and from any
 * try counted past it, so a 5th try that never finished can't leave the number refusing without
 * a lock. Conditional, so tries at the same moment lock it once. Returns whether this call did.
 */
export async function lock(db: Db, key: PhoneKey, lockoutsBefore: number, now: number): Promise<boolean> {
  const { meta } = await db
    .prepare('UPDATE login_guards SET failures = 0, locked_until = ?2, lockouts = lockouts + 1 WHERE phone_hmac = ?1 AND failures >= ?3 AND (locked_until IS NULL OR locked_until <= ?4)')
    .bind(key, now + lockLength(lockoutsBefore), LOCK.tries, now)
    .run();
  return meta.changes > 0;
}

/**
 * A right PIN (and code, when one was needed) clears the record, once T24's count has been
 * read for the notice (the lead's call d). Returns the wrong tries before this one.
 */
export async function succeed(db: Db, key: PhoneKey, attempt: { wrongSinceLogin: number }): Promise<number> {
  await db.prepare('DELETE FROM login_guards WHERE phone_hmac = ?1').bind(key).run();
  return Math.max(0, attempt.wrongSinceLogin - 1);
}

/** A right PIN where no log-in follows (log out everywhere): this try stops counting, and nothing else changes. */
export async function uncount(db: Db, key: PhoneKey): Promise<void> {
  await db
    .prepare('UPDATE login_guards SET failures = max(failures - 1, 0), wrong_since_login = max(wrong_since_login - 1, 0) WHERE phone_hmac = ?1')
    .bind(key)
    .run();
}

/**
 * A PIN reset by code proves the number: its lock and lockouts go. T24's count stays, for the
 * notice at the next log-in.
 */
export async function afterReset(db: Db, key: PhoneKey): Promise<void> {
  await db.prepare('UPDATE login_guards SET failures = 0, locked_until = NULL, lockouts = 0 WHERE phone_hmac = ?1').bind(key).run();
}
