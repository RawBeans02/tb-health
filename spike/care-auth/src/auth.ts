// Better Auth 1.7.18 with its phone-number plugin, as the spike configures it (MY-CARE-PLAN
// 2.3, 5.1, T2, T3, T10). The Worker never mounts auth.handler: the library's HTTP routes
// (email sign-up, update-user and the rest) can't be reached, and our routes call auth.api.*
// from the server. The library's origin check and rate limiter run only in that router, so
// both are ours (src/http.ts, src/guard.ts).
import { betterAuth, type BetterAuthOptions, type BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { generateRandomString } from 'better-auth/crypto';
import { phoneNumber } from 'better-auth/plugins/phone-number';
import { type Env, spikeOn } from './env.ts';
import { checkCode } from './guard.ts';
import { hasherFor, type PinHasher } from './pin.ts';

/** Philippine mobile numbers only (T19). */
export const PHONE = /^\+639\d{9}$/;

export interface SignUpInput {
  phoneNumber: string;
  pin: string;
  name: string;
  /** Spike only: fail after the user row is written, to see what a half-made sign-up leaves. */
  failAfterUser?: boolean;
}

/**
 * Sign-up in one request, as plan 5.3 has it: code and PIN in, account and cookie out, with
 * one hash. The plugin has no such route: /phone-number/verify makes a user with no PIN, and
 * only the reset route writes one. So this is a server-only endpoint of our own, inside the
 * library's context, where setSessionCookie works. createAuthEndpoint.serverOnly keeps it off
 * any HTTP router even if one were mounted.
 */
function tbphPlugin(env: Env) {
  return {
    id: 'tbph',
    endpoints: {
      tbphSignUp: createAuthEndpoint.serverOnly({ method: 'POST' }, async (ctx) => {
        const body = ctx.body as SignUpInput;
        const { adapter, internalAdapter } = ctx.context;
        const taken = await adapter.findOne({ model: 'user', where: [{ field: 'phoneNumber', value: body.phoneNumber }] });
        if (taken) throw new APIError('CONFLICT', { code: 'phone_taken', message: 'phone_taken' });
        // Hash before writing anything: if the hash runs out of CPU, no row is left behind.
        const password = await ctx.context.password.hash(body.pin);
        const user = await internalAdapter.createUser(
          {
            // The library requires an email: a random placeholder, never a real address (3.2).
            email: `${generateRandomString(20, 'a-z', '0-9')}@users.invalid`,
            emailVerified: false,
            name: body.name,
            phoneNumber: body.phoneNumber,
            phoneNumberVerified: true,
          },
          { method: 'phone-number' },
        );
        try {
          if (spikeOn(env) && body.failAfterUser) throw new Error('spike: injected failure after the user row');
          await internalAdapter.createAccount({ userId: user.id, providerId: 'credential', accountId: user.id, password });
          const session = await internalAdapter.createSession(user.id);
          if (!session) throw new Error('no session');
          await setSessionCookie(ctx, { session, user });
        } catch (error) {
          // The library's D1 dialect has no transactions (transaction: false), so a half-made
          // account is removed here; the user row's foreign keys take its other rows with it.
          await internalAdapter.deleteUser(user.id);
          throw error;
        }
        return ctx.json({ id: user.id, name: user.name });
      }),
    },
  } satisfies BetterAuthPlugin;
}

export function authOptions(env: Env, database: unknown, hasher: PinHasher) {
  return {
    database: database as BetterAuthOptions['database'],
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.SITE_ORIGIN,
    // Never mounted (see the top of this file); set so the library has one.
    basePath: '/api/v1/_auth',
    telemetry: { enabled: false },
    logger: { disabled: true },
    rateLimit: { enabled: false },
    emailAndPassword: {
      // No email sign-in. The hash, the length and the reset behaviour below still apply to
      // the phone plugin, which reads them from here.
      enabled: false,
      minPasswordLength: 6,
      maxPasswordLength: 6,
      revokeSessionsOnPasswordReset: true,
      password: { hash: (pin: string) => hasher.hash(pin), verify: ({ hash, password }: { hash: string; password: string }) => hasher.verify(hash, password) },
    },
    // T3's patient default: 14 days idle. The library has one lifetime for everyone and no
    // absolute cap; per-role lifetimes are a finding for the report.
    session: { expiresIn: 14 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    advanced: {
      useSecureCookies: true,
      cookiePrefix: 'tbph',
      defaultCookieAttributes: { sameSite: 'strict', secure: true, httpOnly: true, path: '/' },
      // We never use the library's rate limiter (it runs only in its router), so turning IP
      // tracking off costs nothing, and the session row keeps no IP address.
      ipAddress: { disableIpTracking: true },
    },
    plugins: [
      phoneNumber({
        // Required by the plugin's types; nothing the spike calls reaches it. No SMS is ever
        // sent (T18), so any use fails loudly instead.
        sendOTP: () => {
          throw new Error('spike: no SMS; codes come from our own table');
        },
        phoneNumberValidator: (phone: string) => PHONE.test(phone),
        // PIN resets are checked against our own codes table (one use, 5 minutes, 3 tries, an
        // HMAC only). The plugin then skips its stored code and its own try counter.
        verifyOTP: async ({ phoneNumber: phone, code }: { phoneNumber: string; code: string }) => (await checkCode(env, phone, 'reset', code, Date.now())) === 'ok',
      }),
      tbphPlugin(env),
    ],
  } satisfies BetterAuthOptions;
}

export const makeAuth = (env: Env, hasherId: string) => betterAuth(authOptions(env, env.DB, hasherFor(hasherId, env.PIN_PEPPER)));

/**
 * A new auth instance for every request, never one kept across requests. Locally, an instance
 * built by /_spike/auth-init (no D1 query; it returns as soon as the context resolves) hung
 * when a later sign-up used it: no reply and no error, while the Worker stayed up. An instance
 * built inside a sign-up worked. The likely cause, read from the code and not confirmed by a
 * run, is the library's schema check: it starts unawaited when the context resolves, and every
 * auth.api call awaits it (docs/MY-CARE-SPIKE.md). Section 1 of the harness measures what a
 * request that builds one costs.
 */
export function getAuth(env: Env, hasherId: string) {
  return makeAuth(env, hasherId);
}
