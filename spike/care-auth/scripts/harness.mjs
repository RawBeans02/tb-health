// The spike's measurements and checks against the local Worker that run.sh starts. Made-up
// numbers only. Prints each result as it goes and writes results/raw-<stamp>.json (git-ignored);
// docs/MY-CARE-SPIKE.md carries the summary.
//   node scripts/harness.mjs --base http://127.0.0.1:8790 --workerd-pid <pid,pid> [--esbuild <path>]
// CPU figures are the summed process time (ps) of Wrangler's workerd processes: the Worker's,
// which includes the local D1, and Wrangler's proxy, whose share wasn't measured per request
// (so the sum errs high). They are this Mac's, an estimate only; the real figure is
// MY-CARE-PLAN 8.5's.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'http://127.0.0.1:8790');
const PID = arg('workerd-pid');
const ESBUILD = arg('esbuild');

const vars = Object.fromEntries(
  readFileSync(join(root, '.dev.vars'), 'utf8')
    .split('\n')
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]),
);
const TEST_CODE = vars.ALPHA_TEST_CODE;

// Visibly made-up numbers; 1 to 5 are on the spike's allow-list (migrations/0002_spike.sql).
const P = [1, 2, 3, 4, 5].map((n) => `+63900000000${n}`);
const UNLISTED = '+639000000099';
const PIN1 = '135790';
const PIN2 = '864213';
const WRONG = '975310';

const out = { started: new Date().toISOString(), base: BASE, workerd_pid: PID || null };
// Written after every section, so a run that fails part-way keeps what it measured.
const stamp = execFileSync('date', ['+%Y%m%d-%H%M%S']).toString().trim();
mkdirSync(join(root, 'results'), { recursive: true });
const file = join(root, 'results', `raw-${stamp}.json`);
const save = () => writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
const log = (key, value) => {
  out[key] = value;
  console.log(`${key}: ${JSON.stringify(value)}`);
  save();
};

/** The CPU time so far of every workerd run.sh found (comma-separated pids), in ms (macOS ps: [[hh:]mm:]ss.cc per line). */
function cpuMs() {
  if (!PID) return null;
  const lines = execFileSync('ps', ['-o', 'cputime=', '-p', PID]).toString().trim().split('\n');
  return lines.reduce((sum, line) => sum + line.trim().split(':').reduce((total, part) => total * 60 + Number(part), 0) * 1000, 0);
}
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const round = (value, digits = 2) => (value === null || value === undefined || Number.isNaN(value) ? null : Math.round(value * 10 ** digits) / 10 ** digits);
const uniq = (values) => [...new Set(values)];

async function call(method, path, { body, cookie, origin = BASE, contentType = 'application/json', pinHash } = {}) {
  const headers = {};
  if (origin) headers.Origin = origin;
  if (body !== undefined) headers['Content-Type'] = contentType;
  if (cookie) headers.Cookie = cookie;
  if (pinHash) headers['x-spike-pin-hash'] = pinHash;
  const start = performance.now();
  // 30 s, not undici's 300 s: a hung request must not hold the machine's heavy-job lock.
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
  const text = await res.text();
  const ms = performance.now() - start;
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json, ms, cookies: res.headers.getSetCookie() };
}

/** Runs fn count times in a row: wall times, and workerd's CPU per run. */
async function measure(count, fn) {
  const cpu0 = cpuMs();
  const results = [];
  for (let i = 0; i < count; i++) results.push(await fn(i));
  const cpu1 = cpuMs();
  const walls = results.map((r) => r.ms);
  return { results, walls, wallMedian: median(walls), cpuPer: cpu0 === null ? null : (cpu1 - cpu0) / count };
}
const summary = (m) => ({ statuses: uniq(m.results.map((r) => r.status)), wall_ms_median: round(m.wallMedian), cpu_ms_per_request: round(m.cpuPer) });

const sessionCookie = (setCookies) => (setCookies.find((c) => c.includes('session_token=')) ?? '').split(';')[0];
const cookieValue = (pair) => pair.slice(pair.indexOf('=') + 1);
const redact = (setCookie) => setCookie.replace(/^([^=]+)=([^;]*)/, (_, name, value) => `${name}=<${value.length} characters>`);
const API_HEADERS = ['cache-control', 'x-content-type-options', 'content-security-policy', 'strict-transport-security', 'referrer-policy', 'cross-origin-resource-policy'];
const apiHeaders = (res) => Object.fromEntries(API_HEADERS.map((name) => [name, res.headers.get(name)]));
/** Status, body and headers, without the ones that differ by the second. */
const comparable = (res) => JSON.stringify([res.status, res.text, [...res.headers].filter(([name]) => name !== 'date' && name !== 'retry-after').sort()]);

const login = (phone, pin, pinHash) => call('POST', '/api/v1/auth/login', { body: { phone, pin }, pinHash });
const requestCode = (phone, purpose) => call('POST', '/api/v1/auth/code', { body: { phone, purpose } });
const signup = (phone, pin, name, extra = {}, pinHash) => call('POST', '/api/v1/auth/signup', { body: { phone, code: TEST_CODE, pin, display_name: name, ...extra }, pinHash });
const clearGuards = () => call('POST', '/api/v1/_spike/clear-guards', { body: {} });

// 1. A fresh Worker: the first request that uses the library builds its context.
{
  const health = [await call('GET', '/api/v1/health'), await call('GET', '/api/v1/health')];
  const first = await measure(1, () => call('POST', '/api/v1/_spike/auth-init', { body: {} }));
  const cached = await measure(5, () => call('POST', '/api/v1/_spike/auth-init', { body: {} }));
  const fresh = await measure(10, () => call('POST', '/api/v1/_spike/auth-init', { body: { fresh: true } }));
  log('cold_start', {
    health_ms: health.map((r) => round(r.ms)),
    first_library_use: summary(first),
    cached_instance: summary(cached),
    new_instance_each_request: summary(fresh),
  });
}

// 2. Do the Worker's clocks move during a synchronous loop? If not, only outside timings count.
{
  const r = await call('POST', '/api/v1/_spike/clock', { body: { rounds: 50_000_000 } });
  log('clock', { outside_wall_ms: round(r.ms), inside_performance_now_ms: r.json?.perf_ms ?? null, inside_date_now_ms: r.json?.date_ms ?? null });
}

// 3. Each hasher: n operations in one request, minus a request with none.
{
  const plan = {
    'library-scrypt': 8,
    'pepper-library-scrypt': 8,
    'pepper-scrypt-1024': 100,
    'pepper-scrypt-4096': 30,
    'pepper-pbkdf2-1000': 200,
    'pepper-pbkdf2-10000': 30,
    'pepper-pbkdf2-100000': 5,
    'pepper-hmac': 2000,
  };
  const table = {};
  for (const [alg, n] of Object.entries(plan)) {
    for (const op of ['hash', 'verify']) {
      const none = await measure(3, () => call('POST', '/api/v1/_spike/hash', { body: { alg, op, n: 0 } }));
      const work = await measure(3, () => call('POST', '/api/v1/_spike/hash', { body: { alg, op, n } }));
      const bad = work.results.find((r) => r.status !== 200 || r.json?.ok !== n);
      table[`${alg} ${op}`] = {
        n,
        cpu_ms_per_op: work.cpuPer === null ? null : round((work.cpuPer - none.cpuPer) / n, 3),
        wall_ms_per_op: round((work.wallMedian - none.wallMedian) / n, 3),
        inside_ms_per_op: round(median(work.results.map((r) => r.json?.perf_ms ?? Number.NaN)) / n, 3),
        error: bad ? `${bad.status} ${bad.text.slice(0, 160)}` : null,
      };
    }
  }
  log('hashers', table);
}

// 4. Sign-up, the cookie, the session row, log-out (the library's default hasher).
let cookie = '';
{
  await clearGuards();
  const listed = await requestCode(P[0], 'signup');
  const unlisted = await requestCode(UNLISTED, 'signup');
  const common = await signup(P[0], '123456', 'Sample patient 1');
  const made = await measure(1, () => signup(P[0], PIN1, 'Sample patient 1'));
  const s = made.results[0];
  cookie = sessionCookie(s.cookies);
  const rows = await call('POST', '/api/v1/_spike/rows', { body: { phone: P[0], cookie: cookieValue(cookie) } });
  const name = cookie.slice(0, cookie.indexOf('='));
  const unsigned = decodeURIComponent(cookieValue(cookie)).split('.')[0];
  const meOk = await call('GET', '/api/v1/me', { cookie });
  const meUnsigned = await call('GET', '/api/v1/me', { cookie: `${name}=${unsigned}` });
  const meNoPrefix = await call('GET', '/api/v1/me', { cookie: cookie.replace(/^__Secure-/, '') });
  const out1 = await call('POST', '/api/v1/auth/logout', { body: {}, cookie });
  const meAfter = await call('GET', '/api/v1/me', { cookie });
  log('signup_and_cookie', {
    code_reply_listed_vs_unlisted_identical: comparable(listed) === comparable(unlisted),
    code_status: listed.status,
    common_pin: [common.status, common.json?.error?.code ?? null],
    signup: { status: s.status, wall_ms: round(s.ms), cpu_ms: round(made.cpuPer), set_cookie: s.cookies.map(redact), api_headers: apiHeaders(s) },
    rows_after_signup: rows.json,
    me: meOk.status,
    me_with_unsigned_token: meUnsigned.status,
    me_with_cookie_renamed_without_prefix: meNoPrefix.status,
    logout: { status: out1.status, set_cookie: out1.cookies.map(redact) },
    me_with_old_cookie_after_logout: meAfter.status,
  });
}

// 5. Log-in: right PIN, wrong PIN, unknown number (T20), and the lockout (T2, 5.4).
{
  await clearGuards();
  const ok = await measure(10, () => login(P[0], PIN1));
  cookie = sessionCookie(ok.results.at(-1).cookies);
  await clearGuards();
  const wrong = await measure(4, () => login(P[0], WRONG));
  await clearGuards();
  const unknown = await measure(4, () => login(UNLISTED, WRONG));
  await clearGuards();
  const known = [];
  for (let i = 0; i < 5; i++) known.push(await login(P[0], WRONG));
  const knownSixth = await login(P[0], PIN1);
  const stranger = [];
  for (let i = 0; i < 5; i++) stranger.push(await login(UNLISTED, WRONG));
  const strangerSixth = await login(UNLISTED, WRONG);
  await clearGuards();
  log('login', {
    right_pin: { ...summary(ok), set_cookie: ok.results.at(-1).cookies.map(redact) },
    wrong_pin: summary(wrong),
    unknown_number: summary(unknown),
    wrong_and_unknown_replies_identical: comparable(wrong.results[0]) === comparable(unknown.results[0]),
    lockout_known: [...known.map((r) => r.status), knownSixth.status],
    lockout_unknown: [...stranger.map((r) => r.status), strangerSixth.status],
    retry_after: [knownSixth.headers.get('retry-after'), strangerSixth.headers.get('retry-after')],
    locked_replies_identical: comparable(knownSixth) === comparable(strangerSixth),
    api_headers_on_401: apiHeaders(wrong.results[0]),
    api_headers_on_429: apiHeaders(knownSixth),
  });
}

// 6. PIN reset ends every session (T1, revokeSessionsOnPasswordReset).
{
  await clearGuards();
  const before = await call('GET', '/api/v1/me', { cookie });
  await requestCode(P[0], 'reset');
  const reset = await measure(1, () => call('POST', '/api/v1/auth/reset-pin', { body: { phone: P[0], code: TEST_CODE, pin: PIN2 } }));
  const after = await call('GET', '/api/v1/me', { cookie });
  const oldPin = await login(P[0], PIN1);
  const newPin = await login(P[0], PIN2);
  await clearGuards();
  log('reset', { me_before: before.status, reset: summary(reset), me_old_cookie_after: after.status, login_old_pin: oldPin.status, login_new_pin: newPin.status });
}

// 7. Codes: 3 tries, then spent (T1); an unlisted number gets none (T18).
{
  await requestCode(P[1], 'signup');
  const tries = [];
  for (let i = 0; i < 3; i++) tries.push((await call('POST', '/api/v1/auth/signup', { body: { phone: P[1], code: '000001', pin: PIN1, display_name: 'Sample patient 2' } })).status);
  const fourth = await signup(P[1], PIN1, 'Sample patient 2', {}, 'pepper-pbkdf2-10000');
  await requestCode(P[1], 'signup');
  const withNew = await measure(1, () => signup(P[1], PIN1, 'Sample patient 2', {}, 'pepper-pbkdf2-10000'));
  await requestCode(UNLISTED, 'signup');
  const unlisted = await signup(UNLISTED, PIN1, 'Sample patient 9');
  log('codes', { wrong_code_tries: tries, right_code_after_three_wrong: fourth.status, right_code_new_request: withNew.results[0].status, unlisted_number_signup: unlisted.status });
}

// 8. Sign-up and log-in with the custom hashers (P[1] was made above with PBKDF2).
{
  const table = {};
  for (const [phone, pinHash] of [
    [P[1], 'pepper-pbkdf2-10000'],
    [P[2], 'pepper-hmac'],
    [P[3], 'pepper-scrypt-1024'],
  ]) {
    let made = null;
    if (phone !== P[1]) {
      await requestCode(phone, 'signup');
      made = await measure(1, () => signup(phone, PIN1, 'Sample patient', {}, pinHash));
    }
    const ok = await measure(10, () => login(phone, PIN1, pinHash));
    const rows = await call('POST', '/api/v1/_spike/rows', { body: { phone, cookie: '' }, pinHash });
    table[pinHash] = { signup: made && summary(made), login: summary(ok), stored: rows.json?.accounts ?? null };
  }
  await clearGuards();
  log('custom_hashers_end_to_end', table);
}

// 9. A sign-up that fails after the user row (D1 has no transactions through the library).
{
  await requestCode(P[4], 'signup');
  const failed = await signup(P[4], PIN1, 'Sample patient 5', { _fail_after_user: true });
  const rows = await call('POST', '/api/v1/_spike/rows', { body: { phone: P[4], cookie: '' } });
  await requestCode(P[4], 'signup');
  const retry = await signup(P[4], PIN1, 'Sample patient 5');
  log('half_made_signup', { status: failed.status, rows_after: rows.json, retry_with_new_code: retry.status });
}

// 10. Writes from elsewhere (T8), and the body rules (5.1).
{
  const foreign = await call('POST', '/api/v1/auth/login', { body: { phone: P[0], pin: PIN2 }, origin: 'https://example.invalid' });
  const none = await call('POST', '/api/v1/auth/login', { body: { phone: P[0], pin: PIN2 }, origin: '' });
  const textBody = await call('POST', '/api/v1/auth/login', { body: JSON.stringify({ phone: P[0], pin: PIN2 }), contentType: 'text/plain' });
  const notFound = await call('GET', '/api/v1/nothing-here');
  log('requests', { foreign_origin: foreign.status, no_origin: none.status, text_plain: textBody.status, unknown_route: notFound.status, api_headers_on_404: apiHeaders(notFound) });
}

// 11. Plan 3.1: a trigger, a partial unique index and a date CHECK on the local D1.
log('sql', (await call('POST', '/api/v1/_spike/sql-checks', { body: {} })).json);

// 12. The bundle wrangler dev built, its size, and which scrypt went in.
{
  const tmp = join(root, '.wrangler', 'tmp');
  const files = existsSync(tmp)
    ? readdirSync(tmp)
        .filter((dir) => dir.startsWith('dev-'))
        .map((dir) => join(tmp, dir, 'index.js'))
        .filter((file) => existsSync(file))
        .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
    : [];
  if (files.length === 0) log('bundle', null);
  else {
    const code = readFileSync(files[0]);
    const text = code.toString('utf8');
    const info = {
      file: files[0].slice(root.length),
      bytes: code.length,
      gzip_bytes: gzipSync(code).length,
      password_module: { node_crypto_scrypt: text.includes('src/password.node.ts'), noble_pure_js_scrypt: text.includes('src/password.ts') },
      // Bundled either way; src/auth.ts sets telemetry.enabled false, and nothing sets BETTER_AUTH_TELEMETRY.
      telemetry_code_bundled: text.includes('BETTER_AUTH_TELEMETRY'),
    };
    if (ESBUILD && existsSync(ESBUILD)) {
      const minified = execFileSync(ESBUILD, [files[0], '--minify', '--format=esm', '--log-level=error'], { maxBuffer: 128 * 1024 * 1024 });
      info.minified_bytes = minified.length;
      info.minified_gzip_bytes = gzipSync(minified).length;
    }
    log('bundle', info);
  }
}

// 13. The same default hash in Node (OpenSSL's scrypt in libuv's pool), as a cross-check.
{
  const { hashPassword, verifyPassword } = await import('better-auth/crypto');
  const n = 5;
  const cpu0 = process.cpuUsage();
  const start = performance.now();
  let stored = '';
  for (let i = 0; i < n; i++) stored = await hashPassword(PIN1);
  const cpu = process.cpuUsage(cpu0);
  const wall = performance.now() - start;
  log('node_cross_check', {
    library_scrypt_hash: { n, cpu_ms_per_op: round((cpu.user + cpu.system) / 1000 / n), wall_ms_per_op: round(wall / n) },
    verifies: await verifyPassword({ hash: stored, password: PIN1 }),
  });
}

out.finished = new Date().toISOString();
save();
console.log(`wrote ${file}`);
