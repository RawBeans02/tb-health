// The account library behind sessions.ts's Accounts (MY-CARE-PLAN 2.3, 5.3, T2, T3), on Better
// Auth 1.7.18 (worker/package.json). Nothing outside this file knows the library's types,
// tables or cookie names, so a change of library changes one file. Only worker/index.ts loads
// it: the router, the routes and the unit tests know only sessions.ts.
//
// The library as the phase B spike measured it (docs/MY-CARE-SPIKE.md) and the lead settled it
// (23 Nov 2026):
// - A new instance in every request, never one kept across requests: an instance kept from an
//   earlier request hung on workerd. It's built on first use, inside the router's try.
// - Its schema check is off (validateSchema: false): the schema comes only from the committed
//   migrations, and the check costs D1 queries on every account request.
// - The PIN hash is ours (pin.ts), through emailAndPassword.password.
// - Codes are ours (codes.ts). A reset's code is checked by the route first, the same work for
//   every number (T20); the phone plugin's verifyOTP hook answers from that check.
// - Its router is never mounted: only our routes (routes/auth.ts) call it, as server-side calls.
// - It sees only the Cookie header, so sessions keep no IP address or user agent (3.3).
// - Session tokens are stored as-is: accepted (T3). T3's per-role limits are ours (sessionLive).
import { betterAuth, type BetterAuthOptions, type BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthEndpoint, isAPIError } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { generateRandomString } from 'better-auth/crypto';
import { phoneNumber } from 'better-auth/plugins/phone-number';
import type { Env } from './env.ts';
import { HttpError } from './http.ts';
import { pinHasher, type PinCost } from './pin.ts';
import { LIBRARY_SESSION, type Accounts } from './sessions.ts';
import { PHONE } from './validate.ts';

/** The library's required name and email hold placeholders: the display name lives in profiles (3.2). */
const NAME_PLACEHOLDER = 'account';

/** Only the Cookie header reaches the library, so it records no IP address or user agent (3.3). */
const libraryHeaders = (request: Request): Headers => new Headers({ cookie: request.headers.get('Cookie') ?? '' });

const statusOf = (error: unknown): number | undefined => (isAPIError(error) ? (error as { statusCode?: number }).statusCode : undefined);
const time = (value: unknown): number => (value instanceof Date ? value.getTime() : new Date(String(value)).getTime());

/** Sign-up in one request (5.3): the plugin has none. A server-only endpoint, unreachable over HTTP. */
function tbphPlugin() {
  return {
    id: 'tbph',
    endpoints: {
      tbphSignUp: createAuthEndpoint.serverOnly({ method: 'POST' }, async (ctx) => {
        const body = ctx.body as { phoneNumber: string; pin: string };
        const { adapter, internalAdapter } = ctx.context;
        const taken = await adapter.findOne({ model: 'user', where: [{ field: 'phoneNumber', value: body.phoneNumber }] });
        if (taken) throw new APIError('CONFLICT', { code: 'phone_taken', message: 'phone_taken' });
        // Hash before writing anything, so a hash that runs out of CPU leaves no row behind.
        const password = await ctx.context.password.hash(body.pin);
        const user = await internalAdapter.createUser(
          {
            email: `${generateRandomString(24, 'a-z', '0-9')}@users.invalid`,
            emailVerified: false,
            name: NAME_PLACEHOLDER,
            phoneNumber: body.phoneNumber,
            phoneNumberVerified: true,
          },
          { method: 'phone-number' },
        );
        try {
          await internalAdapter.createAccount({ userId: user.id, providerId: 'credential', accountId: user.id, password });
          const session = await internalAdapter.createSession(user.id);
          if (!session) throw new Error('no session');
          await setSessionCookie(ctx, { session, user });
        } catch (error) {
          // D1 gives the library no transactions: the user row's foreign keys take the rest.
          await internalAdapter.deleteUser(user.id);
          throw error;
        }
        return ctx.json({ id: user.id });
      }),
    },
  } satisfies BetterAuthPlugin;
}

/** The number whose reset code the route has checked in this request, if any (resetPin). */
interface ResetGate {
  phone: string | null;
}

function authOptions(env: Env, gate: ResetGate) {
  const hasher = pinHasher(env.PIN_PEPPER, env.PIN_COST as PinCost);
  return {
    database: env.DB as unknown as BetterAuthOptions['database'],
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.SITE_ORIGIN,
    // Never mounted; set so the library has one.
    basePath: '/api/v1/_library',
    telemetry: { enabled: false },
    logger: { disabled: true },
    // Our own limits are in D1 (5.4); the library's run only in its router, which isn't mounted.
    rateLimit: { enabled: false },
    emailAndPassword: {
      // No email sign-in. The PIN's length, hash and reset rules below apply to the phone plugin.
      enabled: false,
      minPasswordLength: 6,
      maxPasswordLength: 6,
      revokeSessionsOnPasswordReset: true,
      password: { hash: (pin: string) => hasher.hash(pin), verify: ({ hash, password }: { hash: string; password: string }) => hasher.verify(hash, password) },
    },
    session: LIBRARY_SESSION,
    advanced: {
      // The session cookie is __Host-tbph.session_token (review TB-R10): Secure, Path=/ and no
      // Domain, so no other host under the site's domain can set one for it. The library names
      // each cookie `${cookiePrefix}.${name}`, and with useSecureCookies on it puts __Secure- in
      // front of that (better-auth 1.7.18, dist/cookies/index.mjs, createCookieGetter). So that is
      // off, the prefix carries __Host-, and Secure comes from the attributes below. The library
      // reads the session back under the same name, and only that one.
      useSecureCookies: false,
      cookiePrefix: '__Host-tbph',
      defaultCookieAttributes: { sameSite: 'strict', secure: true, httpOnly: true, path: '/' },
      ipAddress: { disableIpTracking: true },
      database: { validateSchema: false },
    },
    plugins: [
      phoneNumber({
        // Nothing we call reaches it: codes are ours (codes.ts), so any use fails loudly.
        sendOTP: () => {
          throw new Error('codes are sent by codes.ts');
        },
        phoneNumberValidator: (phone: string) => PHONE.test(phone),
        // A PIN reset's code is ours, checked and spent by the route before it calls resetPin
        // (codes.ts checkCode: one use, 5 minutes, 3 tries, an HMAC only).
        verifyOTP: async ({ phoneNumber: phone }: { phoneNumber: string; code: string }) => gate.phone !== null && gate.phone === phone,
      }),
      tbphPlugin(),
    ],
  } satisfies BetterAuthOptions;
}

const makeAuth = (env: Env, gate: ResetGate) => betterAuth(authOptions(env, gate));

/**
 * The accounts for one request. Building this can't throw: the library's instance is made on
 * first use, inside the router's error handling, and is dropped with the request.
 */
export function accountsFor(env: Env): Accounts {
  let instance: ReturnType<typeof makeAuth> | null = null;
  // Per request, like the instance it belongs to.
  const gate: ResetGate = { phone: null };
  /** The token of the session this request carries, once session() has read it: for signOut. */
  let token: string | null = null;
  const auth = () => (instance ??= makeAuth(env, gate));
  const hasher = () => pinHasher(env.PIN_PEPPER, env.PIN_COST as PinCost);

  const userByPhone = async (phone: string) => {
    const { adapter } = await auth().$context;
    return adapter.findOne<{ id: string }>({ model: 'user', where: [{ field: 'phoneNumber', value: phone }] });
  };

  return {
    async session(request) {
      const { headers, response } = await auth().api.getSession({ headers: libraryHeaders(request), query: { disableRefresh: true }, returnHeaders: true });
      const cookies = headers.getSetCookie();
      if (!response) return { ref: null, cookies, refresh: async () => [] };
      token = response.session.token;
      const ref = { userId: response.user.id, createdAt: time(response.session.createdAt), refreshedAt: time(response.session.updatedAt) };
      return {
        ref,
        cookies,
        async refresh() {
          // Due every LIBRARY_SESSION.updateAge: the library then writes the session once and sets the cookie again.
          if (Date.now() - ref.refreshedAt < LIBRARY_SESSION.updateAge * 1000) return [];
          try {
            const refreshed = await auth().api.getSession({ headers: libraryHeaders(request), returnHeaders: true });
            return refreshed.headers.getSetCookie();
          } catch (error) {
            // Ended by another request a moment ago (a log-out at the same time): nothing to refresh (auth-8).
            const status = statusOf(error);
            if (status === 400 || status === 401) return [];
            throw error;
          }
        },
      };
    },

    async findByPhone(phone) {
      const user = await userByPhone(phone);
      if (!user) return null;
      const { internalAdapter } = await auth().$context;
      return { userId: user.id, hasPin: (await internalAdapter.findCredentialAccount(user.id)) !== null };
    },

    async phoneOf(userId) {
      const { adapter } = await auth().$context;
      const user = await adapter.findOne<{ phoneNumber: string | null }>({ model: 'user', where: [{ field: 'id', value: userId }] });
      return user?.phoneNumber ?? null;
    },

    async create({ phone, pin }) {
      // tbphSignUp declares no body schema, so the library types its body as undefined; this is
      // the shape it reads (ctx.body in tbphPlugin). Both inputs are checked by the route already.
      const signUp = auth().api.tbphSignUp as unknown as (input: { body: { phoneNumber: string; pin: string }; returnHeaders: true }) => Promise<{ headers: Headers; response: { id: string } }>;
      try {
        const { headers, response } = await signUp({ body: { phoneNumber: phone, pin }, returnHeaders: true });
        return { userId: response.id, cookies: headers.getSetCookie() };
      } catch (error) {
        // Two sign-ups for one number at the same moment: the second is a 409, not a 500 (auth-8).
        if (statusOf(error) === 409 || (await userByPhone(phone))) throw new HttpError(409, 'phone_taken');
        throw error;
      }
    },

    async signIn(phone, pin) {
      const user = await userByPhone(phone);
      if (!user) {
        // T20: the same answer as a wrong PIN, and about the same work: the library's sign-in
        // looks the user and their credential up again before its one hash (auth-5).
        const { internalAdapter } = await auth().$context;
        await userByPhone(phone);
        await internalAdapter.findCredentialAccount('');
        const dummy = hasher();
        await dummy.verify(dummy.dummy(), pin);
        return { ok: false, userId: null };
      }
      try {
        const { headers, response } = await auth().api.signInPhoneNumber({ body: { phoneNumber: phone, password: pin, rememberMe: true }, headers: new Headers(), returnHeaders: true });
        return { ok: true, started: { userId: response.user.id, cookies: headers.getSetCookie() } };
      } catch (error) {
        if (statusOf(error) === 401) return { ok: false, userId: user.id };
        throw error;
      }
    },

    async checkPin(userId, pin) {
      const { internalAdapter } = await auth().$context;
      const account = await internalAdapter.findCredentialAccount(userId);
      if (!account?.password) {
        const dummy = hasher();
        await dummy.verify(dummy.dummy(), pin);
        return false;
      }
      return hasher().verify(account.password, pin);
    },

    async pinHashOf(phone) {
      const { internalAdapter } = await auth().$context;
      const user = await userByPhone(phone);
      const account = await internalAdapter.findCredentialAccount(user?.id ?? '');
      return account?.password ?? null;
    },

    async resetPin(phone, pin) {
      gate.phone = phone;
      try {
        // The code was checked and spent by the route; verifyOTP answers from the gate.
        await auth().api.resetPasswordPhoneNumber({ body: { phoneNumber: phone, otp: 'checked', newPassword: pin }, headers: new Headers() });
        return true;
      } catch (error) {
        const status = statusOf(error);
        if (status === 400 || status === 401 || status === 403) return false;
        throw error;
      } finally {
        gate.phone = null;
      }
    },

    async signOut(request) {
      let cookies: string[] = [];
      try {
        const { headers } = await auth().api.signOut({ headers: libraryHeaders(request), returnHeaders: true });
        cookies = headers.getSetCookie();
      } catch (error) {
        const status = statusOf(error);
        if (status !== 400 && status !== 401) throw error;
      }
      // The library's sign-out doesn't say if its delete failed, so ours deletes the row too and
      // checks that none is left: a log-out answers only once the session is gone (auth-9).
      if (token) {
        const { internalAdapter } = await auth().$context;
        await internalAdapter.deleteSession(token);
        if (await internalAdapter.findSession(token)) throw new Error('the session outlived its log-out');
      }
      return cookies;
    },

    async endAll(userId) {
      const { internalAdapter } = await auth().$context;
      await internalAdapter.deleteUserSessions(userId);
      if ((await internalAdapter.listSessions(userId)).length > 0) throw new Error('sessions outlived the end of every session');
    },

    async remove(userId) {
      const { internalAdapter } = await auth().$context;
      await internalAdapter.deleteUser(userId);
    },
  };
}
