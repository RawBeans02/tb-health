#!/usr/bin/env node
// Writes the alpha's Wrangler config, deploy/wrangler.alpha.jsonc (RUNBOOK 3, step 6; MY-CARE-PLAN
// 2.4 and 9.1). One Worker serves the care build's dist/ as static assets and runs itself only for
// /api/*. Its vars are the alpha's (ENVIRONMENT=alpha, PIN_COST=alpha), the retention job runs on
// the cron 9.1 names, and Workers Logs stay off (T10). The secrets are set apart, with `wrangler
// secret put` (RUNBOOK 3, step 8).
//
// The account id, the database id and the alpha's workers.dev address come from the environment.
// deploy/ is git-ignored, so the ids never reach the repository (RUNBOOK 1).
//
//   CLOUDFLARE_ACCOUNT_ID=<id> TBPH_D1_ID=<id> TBPH_ALPHA_ORIGIN=https://tbph-care-alpha.<account-subdomain>.workers.dev \
//     node scripts/care-config.mjs alpha
import { mkdirSync, writeFileSync } from 'node:fs';
import { isMain } from './is-main.mjs';

/** The alpha's names (RUNBOOK 2.1) and its daily job (9.1: 02:00 in Manila). */
export const ALPHA = { worker: 'tbph-care-alpha', database: 'tbph-care-alpha', cron: '0 18 * * *' };

/** Where the config goes: deploy/ is git-ignored. */
export const ALPHA_CONFIG = 'deploy/wrangler.alpha.jsonc';

/**
 * The public auth routes' per-client limit (review TB-R4; RUNBOOK 3, step 7): Cloudflare's
 * rate-limit binding, which the router checks. 60 requests a minute per connecting address is the
 * owner's number for the alpha (decision MC11); production sets its own at the handover (9.3).
 * The namespace id is any integer not used by another binding on the same account.
 */
export const AUTH_LIMIT = { binding: 'AUTH_LIMIT', namespaceId: '20261128', perMinute: 60 };

/**
 * The alpha's config, or what's wrong with the inputs. Paths are relative to deploy/, where
 * Wrangler reads them from: the Worker's code, the built site and the migrations.
 */
export function alphaConfig({ accountId, d1Id, origin }) {
  const problems = [];
  if (!/^[0-9a-f]{32}$/.test(accountId ?? '')) problems.push('CLOUDFLARE_ACCOUNT_ID must be the 32-character account id that `wrangler whoami` prints.');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(d1Id ?? '')) problems.push('TBPH_D1_ID must be the database id that `wrangler d1 create` prints.');
  let url = null;
  try {
    url = new URL(origin ?? '');
  } catch {
    url = null;
  }
  const host = new RegExp(`^${ALPHA.worker}\\.[a-z0-9-]+\\.workers\\.dev$`);
  if (!url || url.protocol !== 'https:' || url.origin !== origin || !host.test(url.hostname)) {
    problems.push(`TBPH_ALPHA_ORIGIN must be https://${ALPHA.worker}.<account-subdomain>.workers.dev, with nothing after it.`);
  }
  if (problems.length > 0) return { problems };
  return {
    config: {
      name: ALPHA.worker,
      main: '../worker/index.ts',
      compatibility_date: '2026-10-15',
      compatibility_flags: ['nodejs_compat'],
      account_id: accountId,
      workers_dev: true,
      preview_urls: false,
      // The Worker runs for /api/* only; pages and files come straight from the built site, with
      // its _headers, and an unknown address gets the nearest 404 page.
      assets: { directory: '../dist', binding: 'ASSETS', run_worker_first: ['/api/*'], not_found_handling: '404-page' },
      d1_databases: [{ binding: 'DB', database_name: ALPHA.database, database_id: d1Id, migrations_dir: '../migrations' }],
      ratelimits: [{ name: AUTH_LIMIT.binding, namespace_id: AUTH_LIMIT.namespaceId, simple: { limit: AUTH_LIMIT.perMinute, period: 60 } }],
      vars: { ENVIRONMENT: 'alpha', SITE_ORIGIN: origin, CARE_API: 'on', PIN_COST: 'alpha' },
      triggers: { crons: [ALPHA.cron] },
      observability: { enabled: false, logs: { enabled: false, invocation_logs: false } },
    },
  };
}

function main() {
  if (process.argv[2] !== 'alpha') {
    console.error('care-config: say which config: `node scripts/care-config.mjs alpha` (production comes at the handover, MY-CARE-PLAN 9.3).');
    process.exit(2);
  }
  const { config, problems } = alphaConfig({ accountId: process.env.CLOUDFLARE_ACCOUNT_ID, d1Id: process.env.TBPH_D1_ID, origin: process.env.TBPH_ALPHA_ORIGIN });
  if (problems) {
    for (const problem of problems) console.error(`care-config: ${problem}`);
    process.exit(2);
  }
  mkdirSync('deploy', { recursive: true });
  const head = '// Written by scripts/care-config.mjs. Git-ignored: it holds the account and database ids.\n';
  writeFileSync(ALPHA_CONFIG, `${head}${JSON.stringify(config, null, 2)}\n`);
  console.log(`care-config: wrote ${ALPHA_CONFIG} for ${config.vars.SITE_ORIGIN}`);
}

if (isMain(import.meta.url)) main();
