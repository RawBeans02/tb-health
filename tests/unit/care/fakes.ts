// Stand-ins for the care unit tests: a D1 whose every first() returns one row, an account
// library with one session or none, and this Mac's settings with made-up secrets. Made-up data
// only (CLAUDE.md): numbers in the +63900000000n pattern, "Sample patient" names.
import type { Accounts } from '../../../worker/sessions.ts';
import type { Db, Stmt } from '../../../worker/db/d1.ts';
import type { Env } from '../../../worker/env.ts';

export const ORIGIN = 'http://127.0.0.1:8790';

export function fakeDb(row: Record<string, unknown> | null = null): Db {
  const stmt: Stmt = {
    bind: () => stmt,
    first: async <T>() => row as T | null,
    all: async <T>() => ({ results: [] as T[] }),
    run: async () => ({ meta: { changes: 0 } }),
  };
  return { prepare: () => stmt, batch: async () => [] };
}

export function fakeEnv(over: Partial<Env> = {}, row: Record<string, unknown> | null = null): Env {
  return {
    DB: fakeDb(row),
    ASSETS: { fetch: async () => new Response('asset') },
    ENVIRONMENT: 'local',
    SITE_ORIGIN: ORIGIN,
    CARE_API: 'on',
    BETTER_AUTH_SECRET: 'made-up-unit-test-session-secret-0001',
    PIN_PEPPER: 'made-up-unit-test-pin-pepper-000000002',
    PIN_COST: 'alpha',
    CODE_HMAC_KEY: 'made-up-unit-test-code-key-0000000003',
    ALPHA_TEST_CODE: '246810',
    // The per-client limit (review TB-R4), never reached here; router.test.ts stands in a refusal.
    AUTH_LIMIT: { limit: async () => ({ success: true }) },
    ...over,
  };
}

/**
 * One session for `userId`, or none, started and last refreshed `ageMs` ago. Log-out answers
 * with a made-up expiring cookie; nothing else is expected of it here.
 */
export function fakeAccounts(userId: string | null, ageMs = 0): Accounts {
  const unexpected = async (): Promise<never> => {
    throw new Error('not expected in this test');
  };
  return {
    session: async () => ({ ref: userId ? { userId, createdAt: Date.now() - ageMs, refreshedAt: Date.now() - ageMs } : null, cookies: [], refresh: async () => [] }),
    findByPhone: unexpected,
    phoneOf: unexpected,
    create: unexpected,
    signIn: unexpected,
    checkPin: unexpected,
    pinHashOf: unexpected,
    resetPin: unexpected,
    signOut: async () => ['__Secure-made-up.session=; Max-Age=0'],
    endAll: unexpected,
    remove: unexpected,
  };
}

/** The row access.ts reads for a caller: a patient with consent, unless changed. */
export const profile = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  role: 'patient',
  display_name: 'Sample patient 1',
  lang: 'en',
  notice_version: 'care-test-1',
  agreed_at: 1_700_000_000_000,
  facility_id: null,
  verified_at: null,
  suspended_at: null,
  ...over,
});

/** A request to /api/v1`path`. Writes come from the site's origin with {} as JSON, unless changed. */
export function call(path: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}): Request {
  const method = init.method ?? 'GET';
  const write = method !== 'GET' && method !== 'HEAD';
  const headers: Record<string, string> = write ? { Origin: ORIGIN, 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json' } : {};
  return new Request(`${ORIGIN}/api/v1${path}`, {
    method,
    headers: { ...headers, ...init.headers },
    body: write ? (init.body ?? '{}') : undefined,
  });
}

export async function errorCode(response: Response): Promise<string> {
  return ((await response.json()) as { error: { code: string } }).error.code;
}
