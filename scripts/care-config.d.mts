// Types for scripts/care-config.mjs, for the Worker's own type check of its tests
// (worker/tsconfig.json takes in tests/unit/care, which imports it).

export const ALPHA: { readonly worker: string; readonly database: string; readonly cron: string };
export const ALPHA_CONFIG: string;
export const AUTH_LIMIT: { readonly binding: string; readonly namespaceId: string; readonly perMinute: number };

/** The alpha's Wrangler config, as alphaConfig writes it. */
export interface AlphaWranglerConfig {
  name: string;
  main: string;
  compatibility_date: string;
  compatibility_flags: string[];
  account_id: string;
  workers_dev: boolean;
  preview_urls: boolean;
  assets: { directory: string; binding: string; run_worker_first: string[]; not_found_handling: string };
  d1_databases: { binding: string; database_name: string; database_id: string; migrations_dir: string }[];
  ratelimits: { name: string; namespace_id: string; simple: { limit: number; period: 10 | 60 } }[];
  vars: { ENVIRONMENT: string; SITE_ORIGIN: string; CARE_API: string; PIN_COST: string };
  triggers: { crons: string[] };
  observability: { enabled: boolean; logs: { enabled: boolean; invocation_logs: boolean } };
}

/** Either what's wrong with the inputs, or the config: never both. */
export function alphaConfig(input: { accountId?: string; d1Id?: string; origin?: string }): { problems: string[]; config: never } | { problems?: undefined; config: AlphaWranglerConfig };
