// A signed-in page's idle check (src/lib/care/idle.ts; MY-CARE-PLAN T3, T12; review TB-R18) against
// the Worker's own numbers: each role's idle limit, the library's refresh interval and the routes
// that end a session. The pages can't import the Worker's code (care-hygiene.test.ts), so this file
// holds the two together. The browser side is tests/e2e/care/idle.spec.ts.
import { describe, expect, it } from 'vitest';
import { clearsAt, ENDS_SESSION, MAX_TIMER_MS, refreshes, timerFor, type Role } from '../../../src/lib/care/idle.ts';
import { SESSION_IDLE_MS, SESSION_MAX_MS, SESSION_REFRESH_MS } from '../../../src/lib/care/limits.ts';
import { ROUTES } from '../../../worker/routes/index.ts';
import { LIBRARY_SESSION, SESSION_LIMITS } from '../../../worker/sessions.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ROLES = Object.keys(SESSION_LIMITS) as Role[];
const AT = 1_800_000_000_000;

describe("a signed-in page's idle limit (T3, T12; review TB-R18)", () => {
  it("is each role's idle and absolute limit and the library's refresh interval, as the Worker has them", () => {
    expect(Object.keys(SESSION_IDLE_MS).sort()).toEqual([...ROLES].sort());
    expect(Object.keys(SESSION_MAX_MS).sort()).toEqual([...ROLES].sort());
    for (const role of ROLES) expect(SESSION_IDLE_MS[role], role).toBe(SESSION_LIMITS[role].idleMs);
    for (const role of ROLES) expect(SESSION_MAX_MS[role], role).toBe(SESSION_LIMITS[role].maxMs);
    expect(SESSION_REFRESH_MS).toBe(LIBRARY_SESSION.updateAge * 1000);
  });

  it('clears the page the refresh interval before the limit: 14 days, 8 hours or an hour after the last answer, less 5 minutes', () => {
    expect(clearsAt('patient', AT)).toBe(AT + 14 * 24 * HOUR - 5 * MINUTE);
    expect(clearsAt('worker', AT)).toBe(AT + 8 * HOUR - 5 * MINUTE);
    expect(clearsAt('admin', AT)).toBe(AT + HOUR - 5 * MINUTE);
  });

  it('clears by the absolute limit too when the page saw the session start, whichever comes first', () => {
    // An admin active 50 minutes after their log-in on this page: the hour from the log-in comes first.
    expect(clearsAt('admin', AT + 50 * MINUTE, AT)).toBe(AT + HOUR - 5 * MINUTE);
    // A health worker 2 hours after theirs: the 8 idle hours come first.
    expect(clearsAt('worker', AT + 2 * HOUR, AT)).toBe(AT + 2 * HOUR + 8 * HOUR - 5 * MINUTE);
    expect(clearsAt('worker', AT + 7 * 24 * HOUR - HOUR, AT)).toBe(AT + 7 * 24 * HOUR - 5 * MINUTE);
    // Not known: the idle limit alone.
    expect(clearsAt('admin', AT + 50 * MINUTE)).toBe(AT + 50 * MINUTE + HOUR - 5 * MINUTE);
  });

  it('never clears later than the server ends the session, however long before the answer its last refresh was', () => {
    // The library refreshes on any request once the interval has passed, so an answer at AT means a
    // refresh no earlier than AT less the interval; the server ends the session the idle limit after it.
    for (const role of ROLES) expect(clearsAt(role, AT), role).toBeLessThanOrEqual(AT - SESSION_REFRESH_MS + SESSION_LIMITS[role].idleMs);
    // And the session started no later than the page saw its log-in answer.
    for (const role of ROLES) expect(clearsAt(role, AT + 6 * 24 * HOUR, AT), role).toBeLessThanOrEqual(AT + SESSION_LIMITS[role].maxMs);
  });

  it('sets a timer a browser keeps: from now, never below 0, never longer than 2^31-1 ms', () => {
    expect(MAX_TIMER_MS).toBe(2_147_483_647);
    expect(timerFor(AT + 600, AT)).toBe(600);
    expect(timerFor(AT - 600, AT)).toBe(0);
    expect(timerFor(AT + 30 * 24 * HOUR, AT)).toBe(MAX_TIMER_MS);
    for (const role of ROLES) expect(timerFor(clearsAt(role, AT), AT), role).toBe(SESSION_IDLE_MS[role] - SESSION_REFRESH_MS);
  });

  it('counts only an answer that shows a live session, refreshed if due', () => {
    expect(refreshes('GET', '/worker/patients', 200)).toBe(true);
    expect(refreshes('GET', '/care/month?m=2026-11', 200)).toBe(true);
    expect(refreshes('POST', '/auth/login', 200)).toBe(true);
    // The refusals the router gives only once it has read the session and refreshed it if due.
    for (const status of [201, 204, 403, 404, 409, 422]) expect(refreshes('POST', '/care/weights', status), String(status)).toBe(true);
    // No answer, no session, or an answer that can come before the server reads the session: the
    // body's checks (a note pasted past 16 KB is a 413), a limit's 429, the kill switch's 503.
    for (const status of [0, 400, 401, 413, 415, 429, 500, 503]) expect(refreshes('POST', '/care/weights', status), String(status)).toBe(false);
    // A route that ends the session never refreshes it, whatever it answers.
    for (const route of ENDS_SESSION) {
      const [method, path] = route.split(' ') as ['POST', string];
      for (const status of [204, 422, 429]) expect(refreshes(method, path, status), `${route} ${status}`).toBe(false);
    }
  });

  it("names exactly the Worker's routes that end the session", () => {
    const ending = ROUTES.filter((route) => route.endsSession).map((route) => `${route.method} ${route.path}`);
    expect([...ENDS_SESSION].sort()).toEqual(ending.sort());
  });
});
