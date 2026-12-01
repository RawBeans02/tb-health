// The Worker's bindings, settings and secrets (MY-CARE-PLAN 2.4, RUNBOOK section 2). Secrets
// are set with `wrangler secret put` in the alpha and production, and come from a git-ignored
// .dev.vars with made-up values on this Mac; none is ever in the repository.
import type { Db } from './db/d1.ts';
import { isPinCost } from './pin.ts';
import { PLACEHOLDERS } from './retention.ts';
import { NOTICE_DRAFT, NOTICE_VERSION } from './routes/auth.ts';

export type Environment = 'local' | 'alpha' | 'production';

export interface Env {
  DB: Db;
  /** The built site, dist/: everything that isn't /api/* (plan 2.1, run_worker_first). */
  ASSETS: { fetch(request: Request): Promise<Response> };
  ENVIRONMENT: Environment;
  /** The site's own origin. Writes must come from it (5.1, T8). */
  SITE_ORIGIN: string;
  /** `on`, or `off` for the kill switch: every /api route answers 503 except log-out (RUNBOOK 7). */
  CARE_API: string;
  /** Signs sessions; the name the account library reads (RUNBOOK 2.1). */
  BETTER_AUTH_SECRET: string;
  /** Mixed into every PIN hash; never in D1 (T2). */
  PIN_PEPPER: string;
  /** The PIN hash's scrypt cost (pin.ts): `alpha` or `library`. Production takes `library` only (the lead's call 1). */
  PIN_COST: string;
  /** HMACs invitation and sharing codes, and phone numbers for the sign-in guards. */
  CODE_HMAC_KEY: string;
  /** The alpha's stand-in for SMS, for allow-listed numbers only (T18). Never in production. */
  ALPHA_TEST_CODE?: string;
  /**
   * Counts the public auth routes' requests per connecting address (review TB-R4; decision MC11;
   * plan 5.4's outer layer). Declared by scripts/care-config.mjs, and by tests/api/wrangler.jsonc
   * on this Mac.
   */
  AUTH_LIMIT: RateLimit;
}

/** Cloudflare's rate-limit binding: approximate, per location, and it keeps no count for us. */
export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

const SECRET_MIN = 32;

/**
 * What's wrong with the settings, as a code for the log, or null (T18): production with a test
 * code or the alpha's PIN cost, the alpha or this Mac without a test code, a short secret, an
 * unknown PIN cost, or an origin that isn't one. And production while any retention period is
 * still a placeholder (decision 5; worker/retention.ts): nothing is kept for a period nobody set.
 * Then a config without the auth routes' rate limit (review TB-R4). Last, production while the
 * consent version in force is still the draft (decisions MC6 and MC7; routes/auth.ts NOTICE_DRAFT):
 * nobody agrees to wording the DPO hasn't approved (decision 5).
 * A Worker has no start-up hook, so this runs on every API request: it reads only settings.
 */
export function misconfigured(env: Env, placeholders: readonly string[] = PLACEHOLDERS, notice: string = NOTICE_VERSION): string | null {
  const local = env.ENVIRONMENT === 'local';
  if (!local && env.ENVIRONMENT !== 'alpha' && env.ENVIRONMENT !== 'production') return 'environment';
  if (env.ENVIRONMENT === 'production' && env.ALPHA_TEST_CODE !== undefined) return 'test_code_in_production';
  if (env.ENVIRONMENT !== 'production' && !/^\d{6}$/.test(env.ALPHA_TEST_CODE ?? '')) return 'test_code_missing';
  for (const secret of [env.BETTER_AUTH_SECRET, env.PIN_PEPPER, env.CODE_HMAC_KEY]) {
    if (typeof secret !== 'string' || secret.length < SECRET_MIN) return 'secret_missing';
  }
  if (!isPinCost(env.PIN_COST)) return 'pin_cost';
  // The alpha's cheaper hash holds up only with made-up data (the lead's call 1, as T18 refuses the test code).
  if (env.ENVIRONMENT === 'production' && env.PIN_COST !== 'library') return 'pin_cost_in_production';
  if (env.CARE_API !== 'on' && env.CARE_API !== 'off') return 'care_api';
  let origin: URL;
  try {
    origin = new URL(env.SITE_ORIGIN);
  } catch {
    return 'site_origin';
  }
  if (origin.origin !== env.SITE_ORIGIN || (origin.protocol !== 'https:' && !(local && origin.protocol === 'http:'))) return 'site_origin';
  if (env.ENVIRONMENT === 'production' && placeholders.length > 0) return 'retention_placeholders';
  if (typeof env.AUTH_LIMIT?.limit !== 'function') return 'auth_limit_missing';
  if (env.ENVIRONMENT === 'production' && notice === NOTICE_DRAFT) return 'consent_draft';
  return null;
}
