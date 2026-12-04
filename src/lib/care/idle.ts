// When a signed-in page clears itself (MY-CARE-PLAN T3, T12; review TB-R18). The server ends a
// session once its role's idle limit has passed since the library last refreshed it, but it can
// only say so when a request comes. A page left open would keep its list or record on screen until
// then, and after. So the page notes when the API last gave it an answer that shows a live session
// (refreshes(), below), and once the role's limit has passed since then, it clears itself to its
// signed-out state, as it does on a 401 (src/islands/care/idle.ts).
//
// The page asks the server nothing to find out: the library refreshes a session on any request
// once SESSION_REFRESH_MS has passed since the last refresh, so a check that asked could keep an
// idle session alive. A return before the limit asks nothing either, but on a new Manila day: then
// My care loads the record again, since a person is there (G2-10).
//
// The same refresh interval sets the margin: the library's last refresh can be up to
// SESSION_REFRESH_MS before the page's last answer, so the page clears that much before the role's
// limit, and never later than the server ends the session.
//
// The absolute limit (maxMs) counts from the session's start, which a page knows only when it saw
// it: the account page, after its own log-in or sign-up. There the page clears by that limit too,
// with the same margin; anywhere else the absolute limit stays the server's alone.
import type { Method } from './api.ts';
import { SESSION_IDLE_MS, SESSION_MAX_MS, SESSION_REFRESH_MS } from './limits.ts';

export type Role = keyof typeof SESSION_IDLE_MS;

/** The longest a browser waits on a timer (2^31-1 ms, about 24.8 days); a longer one runs at once. */
export const MAX_TIMER_MS = 2 ** 31 - 1;

/** The routes that end the session (worker/routes/index.ts, endsSession): they never refresh it. */
export const ENDS_SESSION: readonly string[] = ['POST /auth/logout', 'POST /auth/logout-all', 'POST /me/delete'];

/** The refusals the router gives only after it has read the session and refreshed it if due (worker/router.ts). */
const AFTER_THE_SESSION: ReadonlySet<number> = new Set([403, 404, 409, 422]);

/**
 * Whether an answer shows a live session, refreshed if it was due: a success, or a refusal the
 * router gives only past that step (a role or status, a share or an id, a conflict, a field), from
 * a route that doesn't end the session. Any other answer can come before the session is read, so it
 * doesn't count: 401; 400, 413 and 415 from the body's checks (a note pasted past 16 KB is a 413);
 * 429 from the per-client limit or from Cloudflare itself; a 5xx, such as the kill switch's 503;
 * and no answer at all (status 0). The pages never cause the router's other early answers (403
 * bad_origin, 404 for an unknown path). Leaving an answer out only clears the page sooner.
 */
export function refreshes(method: Method, path: string, status: number): boolean {
  if (!((status >= 200 && status < 300) || AFTER_THE_SESSION.has(status))) return false;
  return !ENDS_SESSION.includes(`${method} ${path.split('?')[0]}`);
}

/**
 * When a page clears: the role's idle limit after the API's last answer, less the refresh
 * interval; and, if the page saw the session start, its absolute limit after that, less the same.
 */
export function clearsAt(role: Role, answeredAt: number, startedAt: number | null = null): number {
  const idle = answeredAt + SESSION_IDLE_MS[role] - SESSION_REFRESH_MS;
  return startedAt === null ? idle : Math.min(idle, startedAt + SESSION_MAX_MS[role] - SESSION_REFRESH_MS);
}

/** A timer's length, from `now` until `at`: never below 0, and never longer than a browser waits. */
export const timerFor = (at: number, now: number): number => Math.min(Math.max(at - now, 0), MAX_TIMER_MS);
