// Spike-only routes (SPIKE=on in a local run): the timings and checks scripts/harness.mjs reads.
// None of this belongs in the real Worker.
import { getAuth, makeAuth } from './auth.ts';
import type { Env } from './env.ts';
import { fail, readJson, respond } from './http.ts';
import { hasherFor } from './pin.ts';

export async function spikeRoute(request: Request, env: Env, pathname: string, hasherId: string): Promise<Response> {
  const input = await readJson(request);
  if (!input.ok) return fail(input.status, input.code);
  const body = input.body;
  switch (pathname) {
    case '/api/v1/_spike/hash':
      return hash(env, body);
    case '/api/v1/_spike/clock':
      return clock(body);
    case '/api/v1/_spike/auth-init':
      if (body.fresh === true) await makeAuth(env, hasherId).$context;
      else await getAuth(env, hasherId).$context;
      return respond(200, { ok: true, fresh: body.fresh === true });
    case '/api/v1/_spike/rows':
      return rows(env, body, hasherId);
    case '/api/v1/_spike/sql-checks':
      return sqlChecks(env);
    case '/api/v1/_spike/clear-guards':
      await env.DB.batch([env.DB.prepare('DELETE FROM login_guards'), env.DB.prepare('DELETE FROM codes')]);
      return respond(204);
    default:
      return fail(404, 'not_found');
  }
}

/** Runs n hashes or verifies of one hasher. The harness times the request from outside too. */
async function hash(env: Env, body: Record<string, unknown>): Promise<Response> {
  const n = Number(body.n);
  const op = body.op === 'verify' ? 'verify' : 'hash';
  if (!Number.isInteger(n) || n < 0 || n > 5000) return fail(422, 'validation');
  const hasher = hasherFor(String(body.alg), env.PIN_PEPPER);
  const stored = op === 'verify' ? await hasher.hash('135790') : '';
  const perf0 = performance.now();
  const date0 = Date.now();
  let ok = 0;
  for (let i = 0; i < n; i++) {
    if (op === 'hash') ok += (await hasher.hash('135790')).length > 0 ? 1 : 0;
    else ok += (await hasher.verify(stored, '135790')) ? 1 : 0;
  }
  return respond(200, { alg: hasher.id, op, n, ok, perf_ms: performance.now() - perf0, date_ms: Date.now() - date0 });
}

/** A synchronous loop with no I/O: do the Worker's clocks move while it runs? */
function clock(body: Record<string, unknown>): Response {
  const rounds = Math.min(Math.max(Number(body.rounds) || 0, 0), 2e8);
  const perf0 = performance.now();
  const date0 = Date.now();
  let x = 2463534242;
  for (let i = 0; i < rounds; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
  }
  return respond(200, { rounds, x, perf_ms: performance.now() - perf0, date_ms: Date.now() - date0 });
}

const format = (stored: string | null): string | null =>
  stored === null ? null : `${stored.includes('$') ? stored.split('$')[0] : 'library salt:key'}, ${stored.length} characters`;

/** What the library wrote for one made-up number: no token, hash or other value is returned. */
async function rows(env: Env, body: Record<string, unknown>, hasherId: string): Promise<Response> {
  const { adapter } = await getAuth(env, hasherId).$context;
  const user = await adapter.findOne<{ id: string; email: string }>({ model: 'user', where: [{ field: 'phoneNumber', value: String(body.phone ?? '') }] });
  if (!user) {
    // Rows a removed user could leave behind, for any user.
    let orphans: unknown;
    try {
      orphans = await env.DB.prepare(
        `SELECT (SELECT count(*) FROM "account" WHERE "userId" NOT IN (SELECT "id" FROM "user")) AS accounts,
                (SELECT count(*) FROM "session" WHERE "userId" NOT IN (SELECT "id" FROM "user")) AS sessions`,
      ).first();
    } catch (error) {
      orphans = `query failed: ${String(error).slice(0, 160)}`;
    }
    return respond(200, { user: false, orphan_rows: orphans });
  }
  const sessions = await adapter.findMany<{ token: string; ipAddress: string | null; userAgent: string | null }>({ model: 'session', where: [{ field: 'userId', value: user.id }] });
  const accounts = await adapter.findMany<{ providerId: string; password: string | null }>({ model: 'account', where: [{ field: 'userId', value: user.id }] });
  const cookieToken = decodeURIComponent(String(body.cookie ?? '')).split('.')[0] ?? '';
  let storage: unknown;
  try {
    storage = await env.DB.prepare('SELECT typeof("createdAt") AS created_at, typeof("expiresAt") AS expires_at FROM "session" WHERE "userId" = ?1 LIMIT 1').bind(user.id).first();
  } catch (error) {
    storage = `query failed: ${String(error).slice(0, 160)}`;
  }
  return respond(200, {
    user: true,
    email_is_placeholder: /@users\.invalid$/.test(user.email),
    sessions: sessions.length,
    session_ip_values: [...new Set(sessions.map((s) => s.ipAddress ?? null))],
    session_user_agent_values: [...new Set(sessions.map((s) => s.userAgent ?? null))],
    token_in_d1_equals_cookie_token: cookieToken !== '' && sessions.some((s) => s.token === cookieToken),
    accounts: accounts.map((a) => ({ provider: a.providerId, password: format(a.password) })),
    session_storage_types: storage,
  });
}

/** Plan 3.1: does a local D1 run a trigger and a partial unique index, and check dates? */
async function sqlChecks(env: Env): Promise<Response> {
  const db = env.DB;
  const out: Record<string, unknown> = {};
  const tryRun = async (label: string, statement: D1PreparedStatement) => {
    try {
      await statement.run();
      out[label] = 'allowed';
    } catch (error) {
      out[label] = `refused: ${String(error).slice(0, 160)}`;
    }
  };
  await db.prepare("INSERT INTO spike_audit (at, action) VALUES (?1, 'login')").bind(Date.now()).run();
  await tryRun('audit_update', db.prepare("UPDATE spike_audit SET action = 'changed'"));
  await db.prepare('DELETE FROM spike_marks').run();
  const mark = (id: string, day: string) => db.prepare('INSERT INTO spike_marks (id, time_id, dose_on, taken_at) VALUES (?1, ?2, ?3, ?4)').bind(id, 't1', day, Date.now());
  await tryRun('first_live_mark', mark('m1', '2026-11-21'));
  await tryRun('second_live_mark_same_day', mark('m2', '2026-11-21'));
  await db.prepare('UPDATE spike_marks SET undone_at = ?2 WHERE id = ?1').bind('m1', Date.now()).run();
  await tryRun('live_mark_after_undo', mark('m3', '2026-11-21'));
  await tryRun('impossible_date', mark('m4', '2026-02-30'));
  try {
    out.foreign_keys_pragma = await db.prepare('PRAGMA foreign_keys').first();
  } catch (error) {
    out.foreign_keys_pragma = `refused: ${String(error).slice(0, 160)}`;
  }
  return respond(200, out);
}
