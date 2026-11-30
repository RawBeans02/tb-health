// What My care needs from the account library (MY-CARE-PLAN 2.3, 5.3, T2, T3), and T3's
// session limits, with no library in it. The router, the routes and the unit tests use this;
// only worker/index.ts loads the implementation (accounts.ts), so a fresh clone's root
// npm test never needs the library (the lead, 23 Nov 2026).
import type { Role } from './access.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * T3's limits for each role: idle (since the library last refreshed the session) and absolute
 * (since it started). "Admins 1 hour" is read as both (the lead, 23 Nov 2026).
 */
export const SESSION_LIMITS: Readonly<Record<Role, { idleMs: number; maxMs: number }>> = {
  patient: { idleMs: 14 * DAY, maxMs: 30 * DAY },
  worker: { idleMs: 8 * HOUR, maxMs: 7 * DAY },
  admin: { idleMs: HOUR, maxMs: HOUR },
};

/**
 * The library's own lifetime is the longest idle limit, sliding. It refreshes a session at
 * most every 5 minutes, so the refresh time is a close enough measure of idleness for the
 * 1-hour and 8-hour limits; each refresh is one D1 write. In seconds, as the library takes
 * them (accounts.ts). It's here so the root unit tests can hold the pages' idle check to it
 * without loading the library (src/lib/care/limits.ts; review TB-R18).
 */
export const LIBRARY_SESSION = { expiresIn: (14 * DAY) / 1000, updateAge: (5 * MINUTE) / 1000 } as const;

/** A signed-in request: the user and the session it carries. */
export interface SessionRef {
  userId: string;
  /** When the session started, and when the library last refreshed it, in ms UTC. */
  createdAt: number;
  refreshedAt: number;
}

/** Whether a session is within its role's limits (T3). The router ends it if not. */
export const sessionLive = (role: Role, ref: SessionRef, now: number): boolean =>
  now - ref.refreshedAt <= SESSION_LIMITS[role].idleMs && now - ref.createdAt <= SESSION_LIMITS[role].maxMs;

/** A new session: who, and the Set-Cookie values that carry it (__Host-: HttpOnly, Secure, SameSite=Strict, Path=/, no Domain). */
export interface Started {
  userId: string;
  cookies: string[];
}

export interface Accounts {
  /**
   * The session this request's cookie carries, as it stood before this request, with any
   * Set-Cookie values the library made (one that clears a dead session's cookie). Once the
   * router has checked the role's limits on it, refresh() lets the library slide it, if a
   * refresh is due, and returns the refreshed cookie. Read first without a refresh, so the
   * last refresh time still measures idleness (T3).
   */
  session(request: Request): Promise<{ ref: SessionRef | null; cookies: string[]; refresh(): Promise<string[]> }>;
  /** The account a number belongs to, if any, and whether it has a PIN yet. */
  findByPhone(phone: string): Promise<{ userId: string; hasPin: boolean } | null>;
  /** A user's phone number, for the lockout's key when a signed-in user's PIN is checked. */
  phoneOf(userId: string): Promise<string | null>;
  /** Makes the account with its PIN and starts a session. The number and its code are checked already. */
  create(input: { phone: string; pin: string }): Promise<Started>;
  /**
   * Checks a number and PIN, and starts a session if they're right. An unknown number costs
   * the same work as a wrong PIN and gets the same answer (T20). The lockout runs first, in guard.ts.
   */
  signIn(phone: string, pin: string): Promise<{ ok: true; started: Started } | { ok: false; userId: string | null }>;
  /**
   * Checks a user's PIN without starting a session: a signed-in user's confirmation (log out
   * everywhere, deleting the account), and a log-in whose code was wrong (routes/auth.ts
   * wrongCode). A user id with no PIN, '' included, costs the dummy hash.
   */
  checkPin(userId: string, pin: string): Promise<boolean>;
  /**
   * The PIN hash a number's account holds now, or null. A log-in reads it before and after, so a
   * log-in racing a PIN reset doesn't keep a session (review TB-R7). An unknown number costs the
   * same two reads as a known one (T20).
   */
  pinHashOf(phone: string): Promise<string | null>;
  /**
   * Sets a new PIN, and ends every session of the account (T1). The route has checked and
   * spent the reset code first. The library makes the PIN if the account has none yet (a
   * seeded admin). False if the number has no account.
   */
  resetPin(phone: string, pin: string): Promise<boolean>;
  /** Ends this request's session; returns the Set-Cookie values that expire the cookie. */
  signOut(request: Request): Promise<string[]>;
  /** Ends every session of a user: log out everywhere, a suspension (T3, T5). */
  endAll(userId: string): Promise<void>;
  /** Deletes the user; foreign keys take every row that points at it (3.1, T15). */
  remove(userId: string): Promise<void>;
}
