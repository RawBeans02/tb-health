// The spike Worker's bindings and variables (wrangler.jsonc, .dev.vars). Every secret here is
// made up and local; see .dev.vars.example.
export interface Env {
  DB: D1Database;
  ENVIRONMENT: string;
  SITE_ORIGIN: string;
  BETTER_AUTH_SECRET: string;
  PIN_PEPPER: string;
  CODE_HMAC_KEY: string;
  ALPHA_TEST_CODE?: string;
  PIN_HASH?: string;
  SPIKE?: string;
}

/** The spike-only routes and overrides exist only in this local spike. */
export const spikeOn = (env: Env): boolean => env.SPIKE === 'on' && env.ENVIRONMENT === 'local';
