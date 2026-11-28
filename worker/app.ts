// The Worker's fetch handler (MY-CARE-PLAN 2.4): /api/* goes to the router and everything else
// to the built site. worker/index.ts joins it to the account library (accounts.ts); the unit
// tests join it to a stand-in. Making the accounts for a request can't throw: the library's
// instance is built on first use, inside the router's error handling.
import type { Accounts } from './sessions.ts';
import { misconfigured, type Env } from './env.ts';
import { fail } from './http.ts';
import { logError } from './log.ts';
import { phoneKey } from './codes.ts';
import { purge } from './retention.ts';
import { makeRouter, type Route } from './router.ts';

export function makeApp(routes: readonly Route[], accountsFor: (env: Env) => Accounts) {
  const handle = makeRouter(routes);
  return {
    async fetch(request: Request, env: Env): Promise<Response> {
      const { pathname } = new URL(request.url);
      // run_worker_first sends only /api/* here (2.1); this covers a local run without it.
      if (pathname !== '/api' && !pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
      // T18: the Worker refuses to run with production's settings wrong, and says only that.
      const problem = misconfigured(env);
      if (problem) {
        logError('config', 503, problem, crypto.randomUUID());
        return fail(503, 'unavailable');
      }
      return handle(request, env, accountsFor(env));
    },

    /**
     * The daily retention job (worker/retention.ts), on the cron in the alpha's and production's
     * configs. It refuses to run with the settings wrong (production keeps no placeholder period)
     * or while the API is paused: a pause means hands off until someone looks.
     * A run that refuses, throws, or has failed deletions fails the invocation (review TB-R16).
     * Its log line isn't kept while Workers Logs are off, but the platform still counts the run as
     * failed. So a paused API shows a failed run every night until it's back on.
     */
    async scheduled(_controller: unknown, env: Env): Promise<void> {
      const requestId = crypto.randomUUID();
      const problem = misconfigured(env) ?? (env.CARE_API === 'on' ? null : 'paused');
      if (problem) {
        logError('retention', 503, problem, requestId);
        throw new Error(`retention: refused (${problem}); nothing was deleted`);
      }
      let failed = 0;
      try {
        failed = (await purge(env.DB, Date.now(), requestId, (phone) => phoneKey(env, phone))).failed;
      } catch (error) {
        logError('retention', 500, 'internal', requestId);
        throw error;
      }
      // Each failed deletion was logged as erase_failed and skipped; the next run tries it again.
      if (failed > 0) throw new Error(`retention: ${failed} deletion(s) failed; the next run tries them again`);
    },
  };
}
