// Shared by the API tests (MY-CARE-PLAN 8.2): requests to the local Worker that run.sh starts,
// a read-only look at its local D1, and made-up people. Made-up data only (CLAUDE.md): numbers
// in the +63900000000n pattern, "Sample patient" names, made-up PINs.
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is unset: run these tests with tests/api/run.sh`);
  return value;
};

export const BASE = need('API_BASE');
export const TEST_CODE = need('API_TEST_CODE');
export const ADMIN_PHONE = need('API_ADMIN_PHONE');
export const LOG_FILE = need('API_LOG');
export const D1_FILE = need('API_D1_FILE');
/** The run's Wrangler folder (run.sh's --persist-to): the D1 and the local trace store (traces.ts). */
export const RUN_FOLDER = need('API_RUN');

/** The Worker's made-up HMAC key, from the same .dev.vars run.sh gave it. */
const CODE_HMAC_KEY = /^CODE_HMAC_KEY=(.+)$/m.exec(readFileSync(new URL('./.dev.vars', import.meta.url), 'utf8'))?.[1] ?? '';

/** What the Worker keys a number's guard and codes on (worker/codes.ts phoneKey, crypto.ts hmac). */
export const phoneKey = (number: string): string => createHmac('sha256', CODE_HMAC_KEY).update(`phone:${number}`).digest('base64url');

/** The stored PIN hash's start for the cost this run uses (run.sh API_PIN_COST; worker/pin.ts). */
export const HASH_START = process.env.API_PIN_COST === 'library' ? /^s1\$16384\$16\$1\$/ : /^s1\$1024\$8\$1\$/;

/** Numbers 1 to 8 for the tests; 9 is the seeded admin's. */
export const phone = (n: number): string => `+63900000000${n}`;
export const PIN = '135790';
export const OTHER_PIN = '864213';
export const WRONG_PIN = '975310';

export interface Answer {
  status: number;
  headers: Headers;
  text: string;
  json: any;
  cookies: string[];
}

export interface Call {
  body?: unknown;
  /** A Cookie header value. */
  cookie?: string;
  /** Default: the site's own origin, as the pages send it. Null sends none. */
  origin?: string | null;
  headers?: Record<string, string>;
}

export async function api(method: string, path: string, call: Call = {}): Promise<Answer> {
  const headers: Record<string, string> = { ...call.headers };
  if (call.origin !== null) headers.Origin = call.origin ?? BASE;
  if (call.body !== undefined) headers['Content-Type'] ??= 'application/json';
  if (call.cookie) headers.Cookie = call.cookie;
  const response = await fetch(`${BASE}/api/v1${path}`, {
    method,
    headers,
    body: call.body === undefined ? undefined : typeof call.body === 'string' ? call.body : JSON.stringify(call.body),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, headers: response.headers, text, json, cookies: response.headers.getSetCookie() };
}

/** The session cookie from a response, as a Cookie header value; '' if there is none. */
export function sessionCookie(answer: Answer): string {
  const set = answer.cookies.find((cookie) => cookie.startsWith('__Secure-tbph.session_token=') && !/Max-Age=0/i.test(cookie));
  return set ? set.slice(0, set.indexOf(';')) : '';
}

/** The Worker's local D1, read-only, as of now. */
export function db(): DatabaseSync {
  return new DatabaseSync(D1_FILE, { readOnly: true });
}

export function rows<T = Record<string, unknown>>(sql: string, ...params: (string | number | null)[]): T[] {
  const handle = db();
  try {
    return handle.prepare(sql).all(...params) as T[];
  } finally {
    handle.close();
  }
}

/**
 * Changes the Worker's D1 from outside, as if time had passed: an expired lock, an old session.
 * The tests' only seam: the Worker has no test routes. It waits for the Worker's own writes.
 */
export function write(sql: string, ...params: (string | number | null)[]): number {
  const handle = new DatabaseSync(D1_FILE);
  try {
    handle.exec('PRAGMA busy_timeout = 5000');
    return Number(handle.prepare(sql).run(...params).changes);
  } finally {
    handle.close();
  }
}

/** Asks for a code for a number; the alpha's is the test code (T18). Counts toward the caps (codes.ts SENDS). */
export const askCode = (number: string, purpose: 'signup' | 'reset' | 'login') => api('POST', '/auth/code', { body: { phone: number, purpose } });

/** Asks for a code as if the hour and the day had passed: the caps' count starts again. For tests not about the caps. */
export async function freshCode(number: string, purpose: 'signup' | 'reset' | 'login') {
  write('DELETE FROM code_sends');
  return askCode(number, purpose);
}

/** Sign-up as the pages send it, with a made-up name and the notice in force. */
export function signupBody(number: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { phone: number, code: TEST_CODE, role: 'patient', display_name: 'Sample patient', pin: PIN, consent: { notice_version: 'care-draft-1' }, adult: true, ...extra };
}

export const login = (number: string, pin: string, code?: string) => api('POST', '/auth/login', { body: code === undefined ? { phone: number, pin } : { phone: number, pin, code } });

/**
 * The seeded admin, signed in: its first PIN set with the seed's one-time setup secret if it has
 * none yet (run.sh passes it as API_ADMIN_SETUP; review TB-R3), then a log-in. Returns the Cookie
 * header value.
 */
export async function adminCookie(): Promise<string> {
  const first = await login(ADMIN_PHONE, PIN);
  if (first.status === 200) return sessionCookie(first);
  const setup = await api('POST', '/auth/admin-setup', { body: { phone: ADMIN_PHONE, secret: need('API_ADMIN_SETUP'), pin: PIN } });
  if (setup.status !== 204) throw new Error(`the admin's first PIN: ${setup.status} ${setup.text}`);
  const answer = await login(ADMIN_PHONE, PIN);
  if (answer.status !== 200) throw new Error(`the admin's log-in: ${answer.status} ${answer.text}`);
  return sessionCookie(answer);
}

/** Puts a made-up number on the alpha's allow-list, as an admin does. */
export async function allowList(admin: string, number: string): Promise<void> {
  const answer = await api('POST', '/admin/allowlist', { body: { phone: number, label: 'api test' }, cookie: admin });
  if (answer.status !== 200) throw new Error(`allow-list ${answer.status} ${answer.text}`);
}

/** A patient signed up through the API: allow-listed, a code asked for, then sign-up. Returns the cookie. */
export async function newPatient(admin: string, number: string, extra: Record<string, unknown> = {}): Promise<string> {
  await allowList(admin, number);
  await freshCode(number, 'signup');
  const answer = await api('POST', '/auth/signup', { body: signupBody(number, extra) });
  if (answer.status !== 201) throw new Error(`sign-up ${answer.status} ${answer.text}`);
  return sessionCookie(answer);
}

/**
 * A patient signed in, whichever test file ran first: a log-in if the number has an account
 * with this PIN, else a sign-up. Returns the cookie.
 */
export async function patientCookie(admin: string, number: string): Promise<string> {
  const answer = await login(number, PIN);
  if (answer.status === 200) return sessionCookie(answer);
  return newPatient(admin, number);
}

/**
 * A verified health worker signed in, whichever test file ran first (phase D's DB34): a log-in if
 * the number has an account with this PIN; otherwise an invitation, a sign-up, and the admin's
 * verification, as admin.test.ts does step by step. Returns the cookie and the worker's user id.
 */
export async function workerCookie(admin: string, number: string, facility = 'sample-health-center-quezon-city'): Promise<{ cookie: string; id: string }> {
  let cookie: string;
  const answer = await login(number, PIN);
  if (answer.status === 200) cookie = sessionCookie(answer);
  else {
    const invite = await api('POST', '/admin/invitations', { body: { phone: number, facility_id: facility }, cookie: admin });
    if (invite.status !== 201) throw new Error(`invitation ${invite.status} ${invite.text}`);
    await allowList(admin, number);
    await freshCode(number, 'signup');
    const made = await api('POST', '/auth/signup', { body: signupBody(number, { role: 'worker', invite_code: invite.json.code, display_name: 'Sample record fixture worker' }) });
    if (made.status !== 201) throw new Error(`worker sign-up ${made.status} ${made.text}`);
    cookie = sessionCookie(made);
  }
  const id = rows<{ id: string }>('SELECT id FROM "user" WHERE phoneNumber = ?', number)[0]?.id ?? '';
  if (!(await api('GET', '/worker', { cookie })).json.verified) {
    const verified = await api('POST', `/admin/workers/${id}/verify`, { body: { note: "Called the facility's listed number", display_name: shownName(id) }, cookie: admin });
    if (verified.status !== 200) throw new Error(`verify ${verified.status} ${verified.text}`);
  }
  return { cookie, id };
}

/** A worker's display name now, as GET /admin/workers shows it: the name an admin checks and verifies under (review TB-R9). */
export const shownName = (userId: string): string => rows<{ display_name: string }>('SELECT display_name FROM profiles WHERE user_id = ?', userId)[0]?.display_name ?? '';

/** The six headers every API answer carries (5.1). */
export const API_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=31536000',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
} as const;

export const apiHeaders = (answer: Answer): Record<string, string | null> =>
  Object.fromEntries(Object.keys(API_HEADERS).map((name) => [name, answer.headers.get(name)]));
