// The Worker's fetch handler (MY-CARE-PLAN 2.4): /api/* goes to the router and everything else
// to the built site. worker/index.ts joins it to the account library (accounts.ts); the unit
// tests join it to a stand-in. Making the accounts for a request can't throw: the library's
// instance is built on first use, inside the router's error handling.
import type { Accounts } from './sessions.ts';
import { misconfigured, type Env } from './env.ts';
import { fail } from './http.ts';
import { logError } from './log.ts';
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
  };
}
