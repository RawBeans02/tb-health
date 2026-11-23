// The spike Worker: the account routes of MY-CARE-PLAN 5.3 that the spike needs, on a local
// Worker and a local D1. /api/v1/_spike/* exists only with SPIKE=on in a local run.
import { isAPIError } from 'better-auth/api';
import { getAuth, PHONE } from './auth.ts';
import { type Env, spikeOn } from './env.ts';
import { checkCode, issueCode, lockedFor, phoneKey, recordFailure, recordSuccess } from './guard.ts';
import { fail, libraryHeaders, readJson, respond, sameOrigin } from './http.ts';
import { dummyFor, hasherFor } from './pin.ts';
import { spikeRoute } from './spike.ts';

const SIX_DIGITS = /^\d{6}$/;

/** Refused at sign-up and reset (T2): one digit six times, and runs up or down. */
export function commonPin(pin: string): boolean {
  if (/^(\d)\1{5}$/.test(pin)) return true;
  const digits = [...pin].map(Number);
  const steps = digits.slice(1).map((digit, i) => (digit - (digits[i] ?? 0) + 10) % 10);
  return steps.every((step) => step === 1) || steps.every((step) => step === 9);
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const statusOf = (error: unknown): number | undefined => (isAPIError(error) ? (error as { statusCode?: number }).statusCode : undefined);

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    try {
      return await route(request, env, url.pathname);
    } catch (error) {
      // One allow-listed line per error (T10): the route and the error's class, never a body,
      // a header or a value.
      console.error(JSON.stringify({ route: url.pathname, status: 500, error: error instanceof Error ? error.name : 'unknown' }));
      return fail(500, 'server');
    }
  },
} satisfies ExportedHandler<Env>;

async function route(request: Request, env: Env, pathname: string): Promise<Response> {
  const hasherId = (spikeOn(env) && request.headers.get('x-spike-pin-hash')) || env.PIN_HASH || 'library-scrypt';
  if (request.method === 'GET' && pathname === '/api/v1/health') return respond(200, { ok: true });
  if (request.method === 'GET' && pathname === '/api/v1/me') return me(request, env, hasherId);
  if (request.method !== 'POST' || !pathname.startsWith('/api/v1/')) return fail(404, 'not_found');
  if (!sameOrigin(request, env.SITE_ORIGIN)) return fail(403, 'origin');
  if (spikeOn(env) && pathname.startsWith('/api/v1/_spike/')) return spikeRoute(request, env, pathname, hasherId);
  switch (pathname) {
    case '/api/v1/auth/code':
      return code(request, env);
    case '/api/v1/auth/signup':
      return signup(request, env, hasherId);
    case '/api/v1/auth/login':
      return login(request, env, hasherId);
    case '/api/v1/auth/reset-pin':
      return resetPin(request, env, hasherId);
    case '/api/v1/auth/logout':
      return logout(request, env, hasherId);
    default:
      return fail(404, 'not_found');
  }
}

/** POST /auth/code: 202 whether or not a code was issued (T20). */
async function code(request: Request, env: Env): Promise<Response> {
  const input = await readJson(request);
  if (!input.ok) return fail(input.status, input.code);
  const phone = text(input.body.phone);
  const purpose = input.body.purpose;
  if (!PHONE.test(phone) || (purpose !== 'signup' && purpose !== 'reset')) return fail(422, 'validation');
  await issueCode(env, phone, purpose, Date.now());
  return respond(202);
}

/** POST /auth/signup: the code and the PIN in one request; 201 and the cookie. */
async function signup(request: Request, env: Env, hasherId: string): Promise<Response> {
  const input = await readJson(request);
  if (!input.ok) return fail(input.status, input.code);
  const phone = text(input.body.phone);
  const pin = text(input.body.pin);
  const name = text(input.body.display_name).trim();
  if (!PHONE.test(phone) || !SIX_DIGITS.test(text(input.body.code)) || !SIX_DIGITS.test(pin) || name.length < 1 || name.length > 60) return fail(422, 'validation');
  if (commonPin(pin)) return fail(422, 'common_pin');
  if ((await checkCode(env, phone, 'signup', text(input.body.code), Date.now())) !== 'ok') return fail(401, 'invalid_code');
  const auth = getAuth(env, hasherId);
  try {
    const { headers, response } = await auth.api.tbphSignUp({
      body: { phoneNumber: phone, pin, name, failAfterUser: spikeOn(env) && input.body._fail_after_user === true },
      headers: libraryHeaders(request),
      returnHeaders: true,
    });
    return respond(201, { me: { id: response.id, display_name: response.name } }, headers.getSetCookie());
  } catch (error) {
    if (statusOf(error) === 409) return fail(409, 'phone_taken');
    throw error;
  }
}

/**
 * POST /auth/login. The guard runs before anything is hashed, so a locked number costs no
 * hash. Unknown numbers spend a dummy verify and count toward a lock like known ones, and every
 * failure has one reply (T2, T20).
 */
async function login(request: Request, env: Env, hasherId: string): Promise<Response> {
  const input = await readJson(request);
  if (!input.ok) return fail(input.status, input.code);
  const phone = text(input.body.phone);
  const pin = text(input.body.pin);
  if (!PHONE.test(phone) || !SIX_DIGITS.test(pin)) return fail(422, 'validation');
  const now = Date.now();
  const key = await phoneKey(env, phone);
  const wait = await lockedFor(env, key, now);
  if (wait > 0) return fail(429, 'locked', { 'Retry-After': String(Math.ceil(wait / 1000)) });
  const auth = getAuth(env, hasherId);
  const { adapter } = await auth.$context;
  const known = await adapter.findOne({ model: 'user', where: [{ field: 'phoneNumber', value: phone }] });
  if (!known) {
    const hasher = hasherFor(hasherId, env.PIN_PEPPER);
    await hasher.verify(await dummyFor(hasher), pin);
    await recordFailure(env, key, now);
    return fail(401, 'invalid_login');
  }
  try {
    const { headers, response } = await auth.api.signInPhoneNumber({
      body: { phoneNumber: phone, password: pin, rememberMe: true },
      headers: libraryHeaders(request),
      returnHeaders: true,
    });
    await recordSuccess(env, key);
    return respond(200, { me: { id: response.user.id, display_name: response.user.name } }, headers.getSetCookie());
  } catch (error) {
    if (statusOf(error) !== 401) throw error;
    await recordFailure(env, key, now);
    return fail(401, 'invalid_login');
  }
}

/** POST /auth/reset-pin: the plugin's reset, with our code check; ends every session (T1). */
async function resetPin(request: Request, env: Env, hasherId: string): Promise<Response> {
  const input = await readJson(request);
  if (!input.ok) return fail(input.status, input.code);
  const phone = text(input.body.phone);
  const pin = text(input.body.pin);
  if (!PHONE.test(phone) || !SIX_DIGITS.test(text(input.body.code)) || !SIX_DIGITS.test(pin)) return fail(422, 'validation');
  if (commonPin(pin)) return fail(422, 'common_pin');
  try {
    await getAuth(env, hasherId).api.resetPasswordPhoneNumber({
      body: { phoneNumber: phone, otp: text(input.body.code), newPassword: pin },
      headers: libraryHeaders(request),
    });
  } catch (error) {
    if (statusOf(error) === 400 || statusOf(error) === 403) return fail(401, 'invalid_code');
    throw error;
  }
  await recordSuccess(env, await phoneKey(env, phone));
  return respond(204);
}

/** POST /auth/logout: ends this session and expires the cookie. */
async function logout(request: Request, env: Env, hasherId: string): Promise<Response> {
  try {
    const { headers } = await getAuth(env, hasherId).api.signOut({ headers: libraryHeaders(request), returnHeaders: true });
    return respond(204, undefined, headers.getSetCookie());
  } catch (error) {
    if (statusOf(error) === 400 || statusOf(error) === 401) return fail(401, 'no_session');
    throw error;
  }
}

/** GET /me. */
async function me(request: Request, env: Env, hasherId: string): Promise<Response> {
  const { headers, response } = await getAuth(env, hasherId).api.getSession({ headers: libraryHeaders(request), returnHeaders: true });
  if (!response) return fail(401, 'no_session');
  return respond(200, { me: { id: response.user.id, display_name: response.user.name } }, headers.getSetCookie());
}
