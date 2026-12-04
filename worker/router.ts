// One route table (MY-CARE-PLAN 5.5). Each route names its method, path, access rules and
// handler, and the router refuses to start if a route has no rule. Every request then takes
// the same steps in the same order: the kill switch, the origin check, the public auth routes'
// per-client limit (review TB-R4), size and type, the session and its role's limits (T3), then
// role, status and consent (access.ts), then, on a SHARED route, the health worker's status
// and share for the patient in the path.
import { admit, loadCaller, RULES, shareScope, type Caller, type PatientScope, type Rule } from './access.ts';
import { markSeen, SEEN_EVERY_MS } from './db/people.ts';
import { sessionLive, type Accounts } from './sessions.ts';
import type { Env } from './env.ts';
import { fail, HttpError, readJson, sameOrigin } from './http.ts';
import { logError } from './log.ts';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
const WRITES: ReadonlySet<string> = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
// Every write carries a JSON object, DELETE too: {} when it has no input (5.1; the lead's calls 4 and 8).
const WITH_BODY: ReadonlySet<string> = WRITES;

export const BASE = '/api/v1';

export interface Ctx {
  request: Request;
  env: Env;
  accounts: Accounts;
  /** The Worker's clock when the request arrived, in ms UTC: the one clock (4.2). */
  now: number;
  requestId: string;
  params: Readonly<Record<string, string>>;
  query: URLSearchParams;
  /** A write's JSON object; {} for a GET. */
  body: Readonly<Record<string, unknown>>;
  /** Null only on PUBLIC routes. */
  caller: Caller | null;
  /** Set by the PATIENT rule, and by SHARED's share step. */
  scope: PatientScope | null;
}

export interface Route {
  /** A snake_case name: the only thing the log says about the route (T10). */
  id: string;
  method: Method;
  /** Under /api/v1. `{name}` matches one id: letters, digits, - and _, at most 64. */
  path: string;
  rules: readonly Rule[];
  /** Answers with the kill switch on: log-out only (RUNBOOK section 7). */
  duringPause?: true;
  /** The alpha's and this Mac's only: production answers 404, as for an unknown path (5.3). */
  alphaOnly?: true;
  /** Ends the session (log-out): no refresh, whose cookie could outlast the one that expires it (auth-3). */
  endsSession?: true;
  handler(ctx: Ctx): Promise<Response>;
}

/** The caller, on a route whose rule needs a session: the router has checked it already. */
export function signedIn(ctx: Ctx): Caller {
  if (!ctx.caller) throw new HttpError(401, 'no_session');
  return ctx.caller;
}

/** The patient whose record a PATIENT route reaches: access.ts made it from the session (5.5). */
export function scoped(ctx: Ctx): PatientScope {
  if (!ctx.scope) throw new HttpError(403, 'wrong_role');
  return ctx.scope;
}

interface Compiled {
  route: Route;
  pattern: RegExp;
  names: string[];
}

/** Checks the table and turns paths into patterns. Throws, so the Worker doesn't start, on any fault. */
export function compile(routes: readonly Route[]): Compiled[] {
  const seen = new Set<string>();
  return routes.map((route) => {
    const where = `route ${JSON.stringify(route.id)}`;
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(route.id)) throw new Error(`${where}: the id must be snake_case`);
    const rules: readonly unknown[] = Array.isArray(route.rules) ? route.rules : [];
    if (rules.length === 0 || !rules.every((rule) => (RULES as readonly unknown[]).includes(rule))) throw new Error(`${where}: no access rule`);
    if (rules.includes('PUBLIC') && rules.length > 1) throw new Error(`${where}: PUBLIC can't be combined`);
    if (!/^(?:\/(?:[a-z0-9-]+|\{[a-z][A-Za-z0-9]*\}))+$/.test(route.path)) throw new Error(`${where}: bad path`);
    // SHARED finds the patient in the path: a route without {pid} could never pass it.
    if (rules.includes('SHARED') && !route.path.includes('{pid}')) throw new Error(`${where}: SHARED needs {pid}`);
    for (const key of [route.id, `${route.method} ${route.path}`]) {
      if (seen.has(key)) throw new Error(`${where}: declared twice`);
      seen.add(key);
    }
    const names: string[] = [];
    const source = route.path.replace(/\{([a-z][A-Za-z0-9]*)\}/g, (_, name: string) => {
      names.push(name);
      return '([A-Za-z0-9_-]{1,64})';
    });
    return { route, pattern: new RegExp(`^${source}$`), names };
  });
}

function find(table: readonly Compiled[], method: string, path: string): { route: Route; params: Record<string, string> } | null {
  for (const { route, pattern, names } of table) {
    if (route.method !== method) continue;
    const match = pattern.exec(path);
    if (!match) continue;
    const params: Record<string, string> = {};
    names.forEach((name, i) => {
      params[name] = match[i + 1] ?? '';
    });
    return { route, params };
  }
  return null;
}

/** The public auth routes: sign-up, log-in, codes, PIN reset and the admin's first PIN (review TB-R4). */
export const perClient = (route: Route): boolean => route.method === 'POST' && route.rules.includes('PUBLIC') && route.path.startsWith('/auth/');

/** How long a refused client waits: the binding's period, a minute (scripts/care-config.mjs). */
export const RETRY_AFTER_S = 60;

/**
 * The key the per-client limit counts by (G1-2). An IPv6 address counts by its /64, the block one
 * client is usually given, so a client can't take a fresh bucket with each address in it:
 * `2001:db8:1:2::/64`. One with a dotted-quad tail (an IPv4-mapped `::ffff:203.0.113.7`) counts as
 * that IPv4 address. An IPv4 address, or anything that doesn't parse, counts as it comes; no
 * address at all as 'unknown'.
 */
export function clientKey(header: string | null): string {
  if (!header) return 'unknown';
  if (!header.includes(':')) return header;
  const address = header.split('%')[0] ?? '';
  const mapped = /^[0-9a-f:]*:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
  if (mapped?.[1]) return mapped[1];
  const halves = address.split('::');
  if (halves.length > 2) return header;
  const groups = (part: string) => (part === '' ? [] : part.split(':'));
  const head = groups(halves[0] ?? '');
  const tail = halves.length === 2 ? groups(halves[1] ?? '') : [];
  // `::` stands for one zero group or more.
  const zeros = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (halves.length === 2 && zeros < 1) return header;
  const all = [...head, ...Array<string>(zeros).fill('0'), ...tail];
  if (all.length !== 8 || !all.every((group) => /^[0-9a-f]{1,4}$/i.test(group))) return header;
  return `${all
    .slice(0, 4)
    .map((group) => group.toLowerCase().replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}

/**
 * The per-client limit (review TB-R4; plan 5.4's outer layer): Cloudflare's binding counts each
 * client's requests, approximately and per location, by clientKey: the connecting address, or
 * its /64 for IPv6 (G1-2). The key goes to the binding only; nothing here stores or logs it. If
 * the binding itself fails, the request goes on under the per-number limits (guard.ts, codes.ts),
 * and one line is logged (T10).
 */
async function underLimit(env: Env, request: Request, routeId: string, requestId: string): Promise<boolean> {
  try {
    const { success } = await env.AUTH_LIMIT.limit({ key: clientKey(request.headers.get('CF-Connecting-IP')) });
    return success;
  } catch {
    logError(routeId, 500, 'rate_limit', requestId);
    return true;
  }
}

export type Handle = (request: Request, env: Env, accounts: Accounts) => Promise<Response>;

export function makeRouter(routes: readonly Route[]): Handle {
  const table = compile(routes);
  return async (request, env, accounts) => {
    const now = Date.now();
    const requestId = crypto.randomUUID();
    const url = new URL(request.url);
    const path = url.pathname.startsWith(`${BASE}/`) ? url.pathname.slice(BASE.length) : null;
    // An unknown path, or a known one with another method: one 404 for both.
    const found = path === null ? null : find(table, request.method, path);
    if (!found || (found.route.alphaOnly && env.ENVIRONMENT === 'production')) return fail(404, 'not_found');
    const { route, params } = found;
    // Set-Cookie values the library made while reading the session: a refreshed cookie, or one
    // that clears a dead session's. Every answer from here carries them.
    const cookies: string[] = [];
    const withCookies = (response: Response): Response => {
      for (const cookie of cookies) response.headers.append('Set-Cookie', cookie);
      return response;
    };
    try {
      if (env.CARE_API !== 'on' && !route.duringPause) return fail(503, 'paused');
      if (WRITES.has(route.method) && !sameOrigin(request, env.SITE_ORIGIN)) return fail(403, 'bad_origin');
      if (perClient(route) && !(await underLimit(env, request, route.id, requestId))) {
        return fail(429, 'rate_limited', undefined, { headers: { 'Retry-After': String(RETRY_AFTER_S) } });
      }
      const body = WITH_BODY.has(route.method) ? await readJson(request) : {};
      let caller: Caller | null = null;
      if (!route.rules.includes('PUBLIC')) {
        const session = await accounts.session(request);
        cookies.push(...session.cookies);
        caller = session.ref ? await loadCaller(env.DB, session.ref.userId) : null;
        if (caller && session.ref && !sessionLive(caller.role, session.ref, now)) {
          // Past its role's idle or absolute limit (T3): ended on the server, and its cookie expired.
          cookies.push(...(await accounts.signOut(request)));
          return withCookies(fail(401, 'session_expired'));
        }
        if (caller && !route.endsSession) cookies.push(...(await session.refresh()));
        // The inactive-account rule's day of use (0007): written only once a day has passed, never
        // while the API is paused (the kill switch stops writes), and never at the answer's cost.
        if (caller && env.CARE_API === 'on' && (caller.seenAt ?? 0) <= now - SEEN_EVERY_MS) {
          try {
            await markSeen(env.DB, caller.userId, now);
          } catch {
            logError(route.id, 500, 'mark_seen', requestId);
          }
        }
      }
      const verdict = admit(route.rules, caller);
      if (!verdict.ok) return withCookies(fail(verdict.status, verdict.code));
      let scope = verdict.scope;
      if (verdict.share && caller) {
        // Not verified, suspended, no live share, or no such patient: one 404 for all (DB1).
        scope = await shareScope(env.DB, caller, params['pid'] ?? '');
        if (!scope) return withCookies(fail(404, 'not_found'));
      }
      return withCookies(await route.handler({ request, env, accounts, now, requestId, params, query: url.searchParams, body, caller, scope }));
    } catch (error) {
      if (error instanceof HttpError) {
        if (error.status >= 500) logError(route.id, error.status, error.code, requestId);
        return withCookies(fail(error.status, error.code, error.fields, { headers: error.headers }));
      }
      logError(route.id, 500, 'internal', requestId);
      return withCookies(fail(500, 'internal'));
    }
  };
}
