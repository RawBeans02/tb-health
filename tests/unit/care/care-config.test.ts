// The alpha's Wrangler config (scripts/care-config.mjs; RUNBOOK 3, step 6): what it refuses, what it
// writes, and that the Worker's own settings check (worker/env.ts, T18) takes its vars as the
// alpha's. Made-up ids only.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALPHA, ALPHA_CONFIG, AUTH_LIMIT, alphaConfig } from '../../../scripts/care-config.mjs';
import type { Env } from '../../../worker/env.ts';
import { misconfigured } from '../../../worker/env.ts';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

const GOOD = {
  accountId: '0123456789abcdef0123456789abcdef',
  d1Id: '01234567-89ab-cdef-0123-456789abcdef',
  origin: 'https://tbph-care-alpha.sample-account.workers.dev',
};

describe("the alpha's Wrangler config (care-config.mjs)", () => {
  it('refuses a missing or wrong id or address, naming each', () => {
    expect(alphaConfig({}).problems).toHaveLength(3);
    for (const origin of ['http://tbph-care-alpha.sample-account.workers.dev', 'https://tbph-care-alpha.sample-account.workers.dev/', 'https://tbph-care-alpha.sample-account.workers.dev/care', 'https://other-worker.sample-account.workers.dev', 'https://tbph-care-alpha.example.com']) {
      expect(alphaConfig({ ...GOOD, origin }).problems, origin).toEqual([expect.stringMatching(/^TBPH_ALPHA_ORIGIN/)]);
    }
    expect(alphaConfig({ ...GOOD, accountId: GOOD.accountId.slice(1) }).problems).toEqual([expect.stringMatching(/^CLOUDFLARE_ACCOUNT_ID/)]);
    expect(alphaConfig({ ...GOOD, d1Id: 'tbph-care-alpha' }).problems).toEqual([expect.stringMatching(/^TBPH_D1_ID/)]);
  });

  it('runs the Worker for /api/* only, serves the built site with its 404 page, and binds the database', () => {
    const { config } = alphaConfig(GOOD);
    expect(config.name).toBe(ALPHA.worker);
    expect(config.main).toBe('../worker/index.ts');
    expect(config.assets).toEqual({ directory: '../dist', binding: 'ASSETS', run_worker_first: ['/api/*'], not_found_handling: '404-page' });
    expect(config.d1_databases).toEqual([{ binding: 'DB', database_name: ALPHA.database, database_id: GOOD.d1Id, migrations_dir: '../migrations' }]);
    // The public auth routes' per-client limit (review TB-R4): the owner's 60 a minute (decision MC11).
    expect(config.ratelimits).toEqual([{ name: 'AUTH_LIMIT', namespace_id: AUTH_LIMIT.namespaceId, simple: { limit: 60, period: 60 } }]);
    expect(AUTH_LIMIT.namespaceId).toMatch(/^[1-9]\d*$/);
    expect(config.account_id).toBe(GOOD.accountId);
    expect(config.workers_dev).toBe(true);
    expect(config.preview_urls).toBe(false);
  });

  it("gives the alpha's settings, the retention job's daily cron and no Workers Logs (9.1, T10)", () => {
    const { config } = alphaConfig(GOOD);
    expect(config.vars).toEqual({ ENVIRONMENT: 'alpha', SITE_ORIGIN: GOOD.origin, CARE_API: 'on', PIN_COST: 'alpha' });
    expect(config.triggers).toEqual({ crons: ['0 18 * * *'] });
    expect(read('docs/RUNBOOK.md')).toContain('`0 18 * * *`');
    expect(config.observability).toEqual({ enabled: false, logs: { enabled: false, invocation_logs: false } });
  });

  it('gives vars the Worker takes as the alpha, once the secrets are set', () => {
    const { config } = alphaConfig(GOOD);
    const secrets = { BETTER_AUTH_SECRET: 'm'.repeat(32), PIN_PEPPER: 'a'.repeat(32), CODE_HMAC_KEY: 'd'.repeat(32), ALPHA_TEST_CODE: '135790' };
    // What config.ratelimits declares, as the platform hands it to the Worker.
    const bindings = { [config.ratelimits[0]!.name]: { limit: async () => ({ success: true }) } };
    expect(misconfigured({ ...config.vars, ...secrets, ...bindings } as unknown as Env)).toBeNull();
    // Without its secrets the Worker refuses to run (RUNBOOK 3: expect 503 until all four are set).
    expect(misconfigured({ ...config.vars } as unknown as Env)).not.toBeNull();
  });

  it('writes into deploy/, which git ignores, so the ids stay out of the repository (RUNBOOK 1)', () => {
    expect(ALPHA_CONFIG).toBe('deploy/wrangler.alpha.jsonc');
    expect(read('.gitignore')).toMatch(/^deploy\/$/m);
  });

  it("has RUNBOOK 4 write the config in its fresh clone before the first line that reads it (review TB-R15)", () => {
    const runbook = read('docs/RUNBOOK.md');
    const section = runbook.slice(runbook.indexOf('\n## 4. '), runbook.indexOf('\n## 5. '));
    const writes = section.indexOf('node scripts/care-config.mjs alpha');
    expect(writes, 'section 4 runs care-config.mjs').toBeGreaterThan(-1);
    expect(writes).toBeLessThan(section.indexOf(`--config ${ALPHA_CONFIG}`));
    for (const input of ['CLOUDFLARE_ACCOUNT_ID=', 'TBPH_D1_ID=', 'TBPH_ALPHA_ORIGIN=']) expect(section).toContain(input);
  });
});
