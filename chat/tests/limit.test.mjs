// The daily limit (decision V42; _local/CHAT-LIMIT-BRIEF.md, Job 1): 20 questions per visitor per
// Manila day, storing no question text. Calls the Worker's handler directly. The Durable Object
// class runs here on Node's own SQLite (node:sqlite) behind a stand-in for Cloudflare's
// `ctx.storage.sql.exec`, so its real SQL is what's tested. No key, no network, no workerd.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { handle } from '../src/index.ts';
import { copy } from '../src/copy.ts';
import { addressKey, cleanUpTime, DailyLimit, DAILY_QUESTIONS, manilaDay, NO_ADDRESS, RETRY_DELAY_MS, visitorDigest } from '../src/limit.ts';

const BASE = 'https://tbph-chat-demo.example.workers.dev';
// Made up for the tests, built at run time: not a key.
const KEY = ['test', 'only', 'visitor', 'digest', 'value', 'not', 'a', 'secret'].join('-');
// 14:00 in Manila on Fri 11 Dec 2026 (06:00 UTC).
const NOW = Date.parse('2026-12-11T06:00:00Z');
const DAY = '2026-12-11';
const IP = '203.0.113.7';
const QUESTION = 'Paano kumakalat ang TB?';

/**
 * Cloudflare's `ctx.storage`: `sql` on an in-memory node:sqlite database (one statement per call),
 * and `setAlarm`, which records each time it's set (one alarm per object: the last one counts).
 */
function sqlState({ failAlarm = false } = {}) {
  const db = new DatabaseSync(':memory:');
  const alarms = [];
  const sql = {
    exec(query, ...bindings) {
      const rows = db.prepare(query).all(...bindings);
      return { toArray: () => rows };
    },
  };
  const setAlarm = async (time) => {
    if (failAlarm) throw new Error('alarm not set');
    alarms.push(time);
  };
  return { db, alarms, state: { storage: { sql, setAlarm } } };
}

/** A stand-in for the DAILY_LIMIT binding, backed by one real DailyLimit; it records every call. */
function memoryNamespace(options) {
  const { db, state, alarms } = sqlState(options);
  const instance = new DailyLimit(state, {});
  const names = [];
  const requests = [];
  const binding = {
    idFromName(name) {
      names.push(name);
      return { name };
    },
    get() {
      return {
        fetch: async (input, init) => {
          const req = new Request(input, init);
          requests.push({ url: req.url, method: req.method, headers: [...req.headers], body: await req.clone().text() });
          return instance.fetch(req);
        },
      };
    },
  };
  const rows = () => db.prepare('SELECT day, visitor, count FROM counts ORDER BY day, visitor').all().map((r) => ({ ...r }));
  return { db, binding, names, requests, rows, alarms, instance };
}

/** A provider that records its calls and answers with one passage. */
function spyProvider(reply = 'l2_p1') {
  const calls = [];
  return { calls, provider: () => ({ name: 'stub', pick: async (q) => (calls.push(q), reply) }) };
}

/** A switched-on Worker with a real counter; `clock` moves time. */
function setup({ mode = 'on', key = KEY, binding = true, failAlarm = false } = {}) {
  const ns = memoryNamespace({ failAlarm });
  const p = spyProvider();
  const clock = { now: NOW };
  const env = { CHAT_ENABLED: mode, ...(key === null ? {} : { VISITOR_KEY: key }), ...(binding ? { DAILY_LIMIT: ns.binding } : {}) };
  const deps = { provider: p.provider, now: () => clock.now };
  return { ns, p, clock, env, deps };
}

const apiPost = (question, { ip = IP, lang = 'en', headers = {} } = {}) =>
  new Request(`${BASE}/api/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(ip ? { 'CF-Connecting-IP': ip } : {}), ...headers },
    body: typeof question === 'string' || question === undefined ? JSON.stringify({ question, lang }) : JSON.stringify(question),
  });

const formPost = (question, { ip = IP, lang = 'en', headers = {} } = {}) =>
  new Request(`${BASE}${lang === 'fil' ? '/fil' : '/'}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(ip ? { 'CF-Connecting-IP': ip } : {}), ...headers },
    body: new URLSearchParams({ question, lang }).toString(),
  });

const decode = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

async function askTimes(n, s, options) {
  const statuses = [];
  for (let i = 0; i < n; i += 1) statuses.push((await handle(apiPost(`${QUESTION} ${i}`, options), s.env, s.deps)).status);
  return statuses;
}

// --- 20 a day, then daily_limit ---------------------------------------------------------------

test('/api/ask: 20 questions pass, the 21st gets 429 daily_limit and the provider is not called', async () => {
  const s = setup();
  assert.deepEqual(await askTimes(DAILY_QUESTIONS, s), Array(20).fill(200));
  assert.equal(s.p.calls.length, 20);
  const res = await handle(apiPost(QUESTION), s.env, s.deps);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal(await res.text(), JSON.stringify({ status: 'daily_limit' }));
  assert.equal(s.p.calls.length, 20, 'no provider call on the 21st');
  // Still limited, and the over-limit tries write nothing.
  assert.equal((await handle(apiPost(QUESTION), s.env, s.deps)).status, 429);
  assert.deepEqual(s.ns.rows().map((r) => r.count), [20]);
});

test('the no-script form: 20 pass, the 21st gets the page with the new line (429), in each language', async () => {
  for (const lang of ['en', 'fil']) {
    const s = setup();
    for (let i = 0; i < DAILY_QUESTIONS; i += 1) {
      assert.equal((await handle(formPost(`${QUESTION} ${i}`, { lang }), s.env, s.deps)).status, 200, `${lang} ${i}`);
    }
    const res = await handle(formPost(QUESTION, { lang }), s.env, s.deps);
    assert.equal(res.status, 429);
    const page = decode(await res.text());
    assert.ok(page.includes(`<section id="answer" aria-live="polite"><p>${copy.dailyLimit[lang]}</p></section>`), lang);
    assert.match(page, new RegExp(`<html lang="${lang}">`));
    assert.ok(!page.includes(QUESTION), 'the question is not echoed back');
    assert.equal(s.p.calls.length, 20, `${lang}: no provider call on the 21st`);
  }
});

test('the page script and the form share one count per visitor', async () => {
  const s = setup();
  for (let i = 0; i < 10; i += 1) assert.equal((await handle(apiPost(`q ${i}`), s.env, s.deps)).status, 200);
  for (let i = 0; i < 10; i += 1) assert.equal((await handle(formPost(`q ${i}`, { lang: 'fil' }), s.env, s.deps)).status, 200);
  assert.equal((await handle(apiPost('q'), s.env, s.deps)).status, 429);
  assert.equal((await handle(formPost('q'), s.env, s.deps)).status, 429);
});

test('25 questions at once from one visitor: exactly 20 pass', async () => {
  const s = setup();
  const statuses = await Promise.all(Array.from({ length: 25 }, (_, i) => handle(apiPost(`q ${i}`), s.env, s.deps).then((r) => r.status)));
  assert.equal(statuses.filter((x) => x === 200).length, 20);
  assert.equal(statuses.filter((x) => x === 429).length, 5);
  assert.equal(s.p.calls.length, 20);
});

test('each visitor has their own 20', async () => {
  const s = setup();
  assert.deepEqual(await askTimes(20, s, { ip: '198.51.100.1' }), Array(20).fill(200));
  assert.equal((await handle(apiPost(QUESTION, { ip: '198.51.100.1' }), s.env, s.deps)).status, 429);
  assert.equal((await handle(apiPost(QUESTION, { ip: '198.51.100.2' }), s.env, s.deps)).status, 200);
});

// --- The Manila day ---------------------------------------------------------------------------

test('the day is the date in Manila (UTC+8): it turns at 16:00 UTC', () => {
  assert.equal(manilaDay(Date.parse('2026-12-11T15:59:59.999Z')), '2026-12-11');
  assert.equal(manilaDay(Date.parse('2026-12-11T16:00:00Z')), '2026-12-12');
  assert.equal(manilaDay(Date.parse('2026-12-11T00:30:00Z')), '2026-12-11');
  assert.equal(manilaDay(Date.parse('2026-12-10T23:59:59Z')), '2026-12-11');
  assert.equal(manilaDay(Date.parse('2026-12-31T16:00:00Z')), '2027-01-01');
});

test('a new Manila day starts at 0, and the old day\'s rows are deleted', async () => {
  const s = setup();
  s.clock.now = Date.parse('2026-12-11T15:59:00Z'); // 23:59 Fri in Manila
  assert.deepEqual(await askTimes(20, s), Array(20).fill(200));
  assert.deepEqual(await askTimes(5, s, { ip: '198.51.100.9' }), Array(5).fill(200));
  assert.equal((await handle(apiPost(QUESTION), s.env, s.deps)).status, 429);
  assert.deepEqual(s.ns.rows().map((r) => r.day), ['2026-12-11', '2026-12-11']);
  assert.deepEqual(s.ns.rows().map((r) => r.count).sort((a, b) => a - b), [5, 20]);
  s.clock.now = Date.parse('2026-12-11T16:00:00Z'); // 00:00 Sat in Manila
  assert.equal((await handle(apiPost(QUESTION), s.env, s.deps)).status, 200);
  // Only today's one row is left: the other visitor's row went too, though they didn't ask today.
  assert.deepEqual(s.ns.rows().map((r) => [r.day, r.count]), [['2026-12-12', 1]]);
  assert.deepEqual(await askTimes(19, s), Array(19).fill(200));
  assert.equal((await handle(apiPost(QUESTION), s.env, s.deps)).status, 429);
  // The digest changes with the day, so yesterday's can't be linked to today's.
  const fri = await visitorDigest(KEY, '2026-12-11', IP);
  const sat = await visitorDigest(KEY, '2026-12-12', IP);
  assert.notEqual(fri, sat);
  assert.deepEqual(s.ns.rows().map((r) => r.visitor), [sat]);
});

// --- What never counts ------------------------------------------------------------------------

test('invalid, too long, a foreign origin, a refused body and switched-off requests never count', async () => {
  const s = setup();
  const counted = [];
  s.deps.counter = () => ({ take: async (...args) => (counted.push(args), true) });
  const refusals = [
    apiPost(''),
    apiPost('   '),
    apiPost({ question: 42 }),
    apiPost({}),
    apiPost('x'.repeat(301)),
    apiPost(QUESTION, { headers: { Origin: 'https://evil.example' } }),
    apiPost(QUESTION, { headers: { Origin: 'null' } }),
    apiPost(QUESTION, { headers: { 'Content-Type': 'text/plain' } }),
    new Request(`${BASE}/api/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': IP }, body: '{not json' }),
    new Request(`${BASE}/api/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': IP }, body: JSON.stringify({ question: QUESTION, pad: 'x'.repeat(5000) }) }),
    formPost(''),
    formPost('x'.repeat(301)),
    formPost(QUESTION, { headers: { Origin: 'https://evil.example' } }),
    formPost(QUESTION, { headers: { Origin: 'null' } }),
  ];
  for (const req of refusals) {
    const res = await handle(req, s.env, s.deps);
    assert.ok([400, 403, 413, 415].includes(res.status), `${req.url} ${res.status}`);
  }
  for (const value of ['off', '', ' on', 'ON', 'score ']) {
    const off = { ...s.env, CHAT_ENABLED: value };
    assert.equal((await handle(apiPost(QUESTION), off, s.deps)).status, 503, value);
    assert.equal((await handle(formPost(QUESTION), off, s.deps)).status, 503, value);
  }
  assert.equal(counted.length, 0);
  assert.equal(s.p.calls.length, 0);
});

test('refusals before the provider don\'t use up the 20: after 30 of them, 20 real questions still pass', async () => {
  const s = setup();
  for (let i = 0; i < 10; i += 1) {
    await handle(apiPost(''), s.env, s.deps);
    await handle(apiPost('x'.repeat(301)), s.env, s.deps);
    await handle(apiPost(QUESTION, { headers: { Origin: 'https://evil.example' } }), s.env, s.deps);
  }
  assert.deepEqual(s.ns.rows(), []);
  assert.deepEqual(await askTimes(20, s), Array(20).fill(200));
  assert.equal((await handle(apiPost(QUESTION), s.env, s.deps)).status, 429);
});

test('a provider error still counts: the question had gone to the provider', async () => {
  const s = setup();
  s.deps.provider = () => ({ name: 'stub', pick: async () => { throw new Error('down'); } });
  const statuses = await askTimes(21, s);
  assert.deepEqual(statuses, [...Array(20).fill(503), 429]);
});

// --- What reaches the counter -----------------------------------------------------------------

test('what reaches the counter is the day and the digest only: not the address, not the question', async () => {
  const s = setup();
  const counted = [];
  s.deps.counter = () => ({ take: async (...args) => (counted.push(args), true) });
  await handle(apiPost(QUESTION), s.env, s.deps);
  await handle(formPost(QUESTION, { lang: 'fil' }), s.env, s.deps);
  assert.equal(counted.length, 2);
  const expected = createHmac('sha256', KEY).update(`${DAY}|${IP}`).digest('hex');
  for (const args of counted) {
    assert.deepEqual(args, [DAY, expected]);
    const seen = JSON.stringify(args);
    for (const secret of [IP, QUESTION, 'Paano', KEY]) assert.ok(!seen.includes(secret), secret);
  }
});

test('the binding gets a new request with the day and the digest only, and the table holds nothing else', async () => {
  const s = setup();
  const ua = 'Mozilla/5.0 (made-up test agent)';
  for (const lang of ['en', 'fil']) {
    await handle(apiPost(QUESTION, { lang, headers: { 'User-Agent': ua, Cookie: 'a=b' } }), s.env, s.deps);
    await handle(formPost(QUESTION, { lang, headers: { 'User-Agent': ua } }), s.env, s.deps);
  }
  assert.deepEqual([...new Set(s.ns.names)], ['daily-limit'], 'one instance for everything');
  assert.equal(s.ns.requests.length, 4);
  const digest = createHmac('sha256', KEY).update(`${DAY}|${IP}`).digest('hex');
  for (const r of s.ns.requests) {
    assert.equal(r.method, 'POST');
    assert.equal(new URL(r.url).search, '');
    assert.deepEqual(r.headers, [['content-type', 'application/json']]);
    assert.deepEqual(JSON.parse(r.body), { day: DAY, visitor: digest });
  }
  // The whole database: one table, three columns, and none of the visitor's details anywhere.
  const tables = s.ns.db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table'").all();
  assert.deepEqual(tables.map((t) => t.name), ['counts']);
  const columns = s.ns.db.prepare('PRAGMA table_info(counts)').all().map((c) => c.name);
  assert.deepEqual(columns, ['day', 'visitor', 'count']);
  assert.deepEqual(s.ns.rows(), [{ day: DAY, visitor: digest, count: 4 }]);
  const dump = JSON.stringify(s.ns.db.prepare('SELECT * FROM counts').all());
  for (const detail of [IP, QUESTION, 'Paano', ua, 'Mozilla', KEY, 'T06', '14:00']) assert.ok(!dump.includes(detail), detail);
});

test('the digest is HMAC-SHA-256 of "<day>|<address>", hex, keyed with VISITOR_KEY', async () => {
  for (const [day, address] of [[DAY, IP], ['2027-01-01', '2001:db8:1:2::/64'], [DAY, NO_ADDRESS]]) {
    assert.equal(await visitorDigest(KEY, day, address), createHmac('sha256', KEY).update(`${day}|${address}`).digest('hex'));
  }
  assert.notEqual(await visitorDigest(KEY, DAY, IP), await visitorDigest(`${KEY}-other`, DAY, IP));
});

// --- Addresses and IPv6 /64s ------------------------------------------------------------------

test('two IPv6 addresses in one /64 share a count; a different /64 doesn\'t', async () => {
  const s = setup();
  assert.deepEqual(await askTimes(10, s, { ip: '2001:db8:1:2::1' }), Array(10).fill(200));
  assert.deepEqual(await askTimes(10, s, { ip: '2001:db8:1:2:ffff:ffff:ffff:ffff' }), Array(10).fill(200));
  assert.equal((await handle(apiPost(QUESTION, { ip: '2001:db8:1:2:abcd::9' }), s.env, s.deps)).status, 429);
  assert.equal((await handle(apiPost(QUESTION, { ip: '2001:0DB8:0001:0002:0000:0000:0000:0001' }), s.env, s.deps)).status, 429);
  assert.equal((await handle(apiPost(QUESTION, { ip: '2001:db8:1:3::1' }), s.env, s.deps)).status, 200);
  assert.equal((await handle(apiPost(QUESTION, { ip: '2001:db8:2:2::1' }), s.env, s.deps)).status, 200);
  assert.equal(s.ns.rows().length, 3);
});

test('addressKey: IPv4 as it is, IPv6 by its first 64 bits, a mapped IPv4 as IPv4, anything else one shared bucket', () => {
  const cases = [
    ['203.0.113.7', '203.0.113.7'],
    [' 203.0.113.7 ', '203.0.113.7'],
    ['2001:db8:1:2::1', '2001:db8:1:2::/64'],
    ['2001:DB8:1:2:FFFF:FFFF:FFFF:FFFF', '2001:db8:1:2::/64'],
    ['2001:0db8:0001:0002:0000:0000:0000:0001', '2001:db8:1:2::/64'],
    ['[2001:db8:1:2::1]', '2001:db8:1:2::/64'],
    ['fe80::1%eth0', 'fe80:0:0:0::/64'],
    ['2001:db8::', '2001:db8:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
    ['::', '0:0:0:0::/64'],
    ['1:2:3:4:5:6:7::', '1:2:3:4::/64'],
    ['2001:db8:1:2:3:4:192.0.2.1', '2001:db8:1:2::/64'],
    ['::ffff:192.0.2.1', '192.0.2.1'],
    ['::FFFF:c000:0201', '192.0.2.1'],
    ['0:0:0:0:0:ffff:198.51.100.4', '198.51.100.4'],
    [null, NO_ADDRESS],
    [undefined, NO_ADDRESS],
    ['', NO_ADDRESS],
    ['not an address', NO_ADDRESS],
    ['256.1.1.1', NO_ADDRESS],
    ['1.2.3', NO_ADDRESS],
    ['1:2:3:4:5:6:7:8:9', NO_ADDRESS],
    ['1::2::3', NO_ADDRESS],
    ['1:2:3:4:5:6:7:8::', NO_ADDRESS],
    ['12345::1', NO_ADDRESS],
    ['g::1', NO_ADDRESS],
    ['::ffff:300.1.1.1', NO_ADDRESS],
  ];
  for (const [raw, key] of cases) assert.equal(addressKey(raw), key, String(raw));
});

test('requests with no address share one count, never an unlimited one', async () => {
  const s = setup();
  assert.deepEqual(await askTimes(20, s, { ip: null }), Array(20).fill(200));
  assert.equal((await handle(apiPost(QUESTION, { ip: 'garbage' }), s.env, s.deps)).status, 429);
  assert.equal((await handle(apiPost(QUESTION, { ip: null }), s.env, s.deps)).status, 429);
});

// --- The switch's modes -----------------------------------------------------------------------

test('"score" skips the limit: 25 questions pass and the counter is never asked', async () => {
  const s = setup({ mode: 'score' });
  const counted = [];
  s.deps.counter = () => ({ take: async (...args) => (counted.push(args), true) });
  assert.deepEqual(await askTimes(25, s), Array(25).fill(200));
  assert.equal(counted.length, 0);
  assert.equal(s.p.calls.length, 25);
});

test('"score" needs neither VISITOR_KEY nor the binding', async () => {
  const s = setup({ mode: 'score', key: null, binding: false });
  assert.deepEqual(await askTimes(25, s), Array(25).fill(200));
  assert.equal((await handle(formPost(QUESTION), s.env, s.deps)).status, 200);
});

test('"on" without VISITOR_KEY, with a short one, or without the binding answers exactly as switched off, and never calls a provider', async () => {
  const offEnv = setup({ mode: 'off' });
  const offPages = {};
  for (const lang of ['en', 'fil']) offPages[lang] = await (await handle(new Request(`${BASE}${lang === 'fil' ? '/fil' : '/'}`), offEnv.env, offEnv.deps)).text();
  const offForm = await (await handle(formPost(QUESTION), offEnv.env, offEnv.deps)).text();
  for (const [label, options] of [
    ['no key', { key: null }],
    ['empty key', { key: '' }],
    ['31 characters', { key: 'k'.repeat(31) }],
    ['no binding', { binding: false }],
    ['neither', { key: null, binding: false }],
  ]) {
    const s = setup(options);
    const res = await handle(apiPost(QUESTION), s.env, s.deps);
    assert.equal(res.status, 503, label);
    assert.equal(await res.text(), JSON.stringify({ status: 'off' }), label);
    const form = await handle(formPost(QUESTION), s.env, s.deps);
    assert.equal(form.status, 503, label);
    assert.equal(await form.text(), offForm, label);
    for (const lang of ['en', 'fil']) {
      assert.equal(await (await handle(new Request(`${BASE}${lang === 'fil' ? '/fil' : '/'}`), s.env, s.deps)).text(), offPages[lang], `${label} ${lang}`);
    }
    assert.equal(s.p.calls.length, 0, label);
    assert.deepEqual(s.ns.rows(), [], label);
  }
  // 32 characters is enough.
  const s = setup({ key: 'k'.repeat(32) });
  assert.equal((await handle(apiPost(QUESTION), s.env, s.deps)).status, 200);
});

test('a binding that isn\'t a Durable Object namespace counts as missing', async () => {
  for (const binding of [{}, 'DAILY_LIMIT', { idFromName: () => ({}) }, { get: () => ({}) }]) {
    const p = spyProvider();
    const env = { CHAT_ENABLED: 'on', VISITOR_KEY: KEY, DAILY_LIMIT: binding };
    const res = await handle(apiPost(QUESTION), env, { provider: p.provider });
    assert.equal(res.status, 503);
    assert.equal(await res.text(), JSON.stringify({ status: 'off' }), 'answered as switched off, not as a counter error');
    const health = await (await handle(new Request(`${BASE}/health`), env, { provider: p.provider })).json();
    assert.equal(health.daily_limit, 'missing');
    assert.equal(health.enabled, false);
    assert.equal(p.calls.length, 0);
  }
});

test('when the counter fails, the question is refused (503 error) and the provider is not called', async () => {
  const s = setup();
  s.deps.counter = () => ({ take: async () => { throw new Error('Durable Object reset'); } });
  const res = await handle(apiPost(QUESTION), s.env, s.deps);
  assert.equal(res.status, 503);
  assert.equal(await res.text(), JSON.stringify({ status: 'error', reason: 'other' }));
  const form = await handle(formPost(QUESTION, { lang: 'fil' }), s.env, s.deps);
  assert.equal(form.status, 503);
  assert.ok(decode(await form.text()).includes(copy.error.fil));
  // The binding's Durable Object answering an error is the same.
  const broken = setup();
  broken.env.DAILY_LIMIT = { idFromName: () => ({}), get: () => ({ fetch: async () => new Response(null, { status: 500 }) }) };
  assert.equal((await handle(apiPost(QUESTION), broken.env, broken.deps)).status, 503);
  assert.equal(s.p.calls.length + broken.p.calls.length, 0);
});

// --- /health ----------------------------------------------------------------------------------

test('/health adds "mode" and "daily_limit", and nothing else', async () => {
  const health = async (options) => {
    const s = setup(options);
    return (await handle(new Request(`${BASE}/health`), s.env, s.deps)).json();
  };
  const base = { ok: true, provider: 'stub', passages: 29, build: 'unknown' };
  assert.deepEqual(await health({ mode: 'on' }), { ...base, enabled: true, mode: 'on', daily_limit: 'ready' });
  assert.deepEqual(await health({ mode: 'on', key: null }), { ...base, enabled: false, mode: 'on', daily_limit: 'missing' });
  assert.deepEqual(await health({ mode: 'on', key: 'k'.repeat(31) }), { ...base, enabled: false, mode: 'on', daily_limit: 'missing' });
  assert.deepEqual(await health({ mode: 'on', binding: false }), { ...base, enabled: false, mode: 'on', daily_limit: 'missing' });
  assert.deepEqual(await health({ mode: 'score' }), { ...base, enabled: true, mode: 'score', daily_limit: 'ready' });
  assert.deepEqual(await health({ mode: 'score', key: null, binding: false }), { ...base, enabled: true, mode: 'score', daily_limit: 'missing' });
  assert.deepEqual(await health({ mode: 'off' }), { ...base, enabled: false, mode: 'off', daily_limit: 'ready' });
  assert.deepEqual(await health({ mode: 'ON', key: null, binding: false }), { ...base, enabled: false, mode: 'off', daily_limit: 'missing' });
  assert.deepEqual(await (await handle(new Request(`${BASE}/health`), {})).json(), { ...base, enabled: false, mode: 'off', daily_limit: 'missing' });
});

// --- The new line on the page -----------------------------------------------------------------

test('the page carries the new line for its script, in each language; the script shows it on daily_limit', async () => {
  const s = setup();
  for (const [path, lang] of [['/', 'en'], ['/fil', 'fil']]) {
    const page = decode(await (await handle(new Request(`${BASE}${path}`), s.env, s.deps)).text());
    assert.ok(page.includes(`<template id="t-limit"><p>${copy.dailyLimit[lang]}</p></template>`), lang);
    // Only in the template until the limit is reached.
    assert.ok(!page.includes(`<section id="answer" aria-live="polite"><p>${copy.dailyLimit[lang]}`), lang);
  }
  const js = await (await handle(new Request(`${BASE}/app.js`), s.env, s.deps)).text();
  assert.ok(js.includes("else if (data.status === 'daily_limit') show('t-limit');"));
});

test('the new line is the lead\'s proposal, word for word, flagged FIL-REVIEW', () => {
  assert.equal(copy.dailyLimit.en, "You've asked 20 questions today. That's the limit for one day. Try again tomorrow.");
  assert.equal(copy.dailyLimit.fil, 'Nakapagtanong ka na ng 20 ngayong araw. Iyan ang limitasyon sa isang araw. Subukan ulit bukas.');
  assert.deepEqual(copy.dailyLimit.flags, ['FIL-REVIEW']);
  assert.equal(copy.dailyLimit.origin, 'lead');
});

// --- Nothing outlives its day: the clean-up alarm ---------------------------------------------

test('the clean-up alarm is set once a day, for just after Manila midnight', async () => {
  assert.equal(new Date(cleanUpTime('2026-12-11')).toISOString(), '2026-12-11T16:01:00.000Z');
  assert.equal(manilaDay(cleanUpTime('2026-12-11')), '2026-12-12');
  assert.equal(new Date(cleanUpTime('2026-12-31')).toISOString(), '2026-12-31T16:01:00.000Z');
  const s = setup();
  assert.deepEqual(await askTimes(21, s), [...Array(20).fill(200), 429]);
  await askTimes(3, s, { ip: '198.51.100.3' });
  assert.deepEqual(s.ns.alarms, [cleanUpTime(DAY)], 'one alarm for the day, not one per question');
});

test('switched off after the day\'s questions, the alarm still deletes every row once the day is over', async () => {
  const s = setup();
  await askTimes(7, s);
  await askTimes(2, s, { ip: '2001:db8:9:9::1' });
  assert.equal(s.ns.rows().length, 2);
  // The switch goes off; no question reaches the counter again. The alarm fires at 00:01 Manila.
  s.env.CHAT_ENABLED = 'off';
  assert.equal((await handle(apiPost(QUESTION), s.env, s.deps)).status, 503);
  s.ns.instance.now = () => cleanUpTime(DAY);
  await s.ns.instance.alarm();
  assert.deepEqual(s.ns.rows(), []);
  assert.deepEqual(s.ns.alarms, [cleanUpTime(DAY)], 'no new alarm when nothing is left');
});

test('the alarm keeps the new day\'s rows and sets the next alarm for them', async () => {
  const s = setup();
  await askTimes(5, s);
  s.clock.now = Date.parse('2026-12-11T16:00:30Z'); // 00:00:30 Sat in Manila, before the alarm
  await askTimes(2, s, { ip: '198.51.100.8' });
  assert.deepEqual(s.ns.rows().map((r) => [r.day, r.count]), [['2026-12-12', 2]], 'the new day\'s first count deleted Friday\'s rows');
  s.ns.instance.now = () => cleanUpTime(DAY);
  await s.ns.instance.alarm();
  assert.deepEqual(s.ns.rows().map((r) => [r.day, r.count]), [['2026-12-12', 2]]);
  assert.equal(s.ns.alarms.at(-1), cleanUpTime('2026-12-12'));
});

test('a request stamped just before midnight that arrives late doesn\'t delete the new day\'s rows', async () => {
  const { db, state } = sqlState();
  const dl = new DailyLimit(state, {});
  const newDay = 'b'.repeat(64);
  const late = 'c'.repeat(64);
  for (let i = 0; i < 3; i += 1) assert.equal(dl.take('2026-12-12', newDay), true);
  assert.equal(dl.take('2026-12-11', late), true);
  const rows = db.prepare('SELECT day, count FROM counts ORDER BY day').all().map((r) => [r.day, r.count]);
  assert.deepEqual(rows, [['2026-12-11', 1], ['2026-12-12', 3]]);
  // The late row goes with the next count of the new day, or with the alarm.
  dl.take('2026-12-12', newDay);
  assert.deepEqual(db.prepare('SELECT day FROM counts').all().map((r) => r.day), ['2026-12-12']);
});

test('if the alarm can\'t be set, nothing is counted and the question is refused without a provider call', async () => {
  const s = setup({ failAlarm: true });
  const res = await handle(apiPost(QUESTION), s.env, s.deps);
  assert.equal(res.status, 503);
  assert.equal(await res.text(), JSON.stringify({ status: 'error', reason: 'other' }));
  assert.deepEqual(s.ns.rows(), []);
  assert.equal(s.p.calls.length, 0);
});

test('a clean-up that fails sets itself again an hour later, and the rows go once it works', async () => {
  const { db, state, alarms } = sqlState();
  const failing = { on: false };
  const exec = state.storage.sql.exec;
  state.storage.sql.exec = (query, ...bindings) => {
    if (failing.on && query.startsWith('DELETE')) throw new Error('rows-written quota used up');
    return exec(query, ...bindings);
  };
  const dl = new DailyLimit(state, {});
  const digest = 'd'.repeat(64);
  dl.take(DAY, digest);
  const at = cleanUpTime(DAY);
  dl.now = () => at;
  failing.on = true;
  await dl.alarm(); // the switch is off: no question will come to delete the row
  assert.deepEqual(alarms, [at + RETRY_DELAY_MS]);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM counts').get().n, 1);
  failing.on = false;
  dl.now = () => at + RETRY_DELAY_MS;
  await dl.alarm();
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM counts').get().n, 0);
  assert.deepEqual(alarms, [at + RETRY_DELAY_MS], 'nothing left, no new alarm');
});

// --- The Durable Object on its own ------------------------------------------------------------

test('the Durable Object stores only a well-formed day and digest, and takes POST only', async () => {
  const { db, state } = sqlState();
  const dl = new DailyLimit(state, {});
  const call = (body, method = 'POST') =>
    dl.fetch(new Request('https://daily-limit/take', { method, ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) }));
  const digest = 'a'.repeat(64);
  for (const body of [
    '{not json',
    'null',
    {},
    { day: DAY },
    { visitor: digest },
    { day: '11/12/2026', visitor: digest },
    { day: DAY, visitor: IP },
    { day: DAY, visitor: QUESTION },
    { day: DAY, visitor: 'A'.repeat(64) },
    { day: DAY, visitor: digest.slice(1) },
    { day: 20261211, visitor: digest },
  ]) {
    assert.equal((await call(body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await call(null, 'GET')).status, 405);
  assert.deepEqual(db.prepare('SELECT * FROM counts').all(), []);
  const ok = await call({ day: DAY, visitor: digest });
  assert.deepEqual(await ok.json(), { allowed: true });
  // Building it again over the same storage keeps the table and its rows.
  const again = new DailyLimit(state, {});
  for (let i = 1; i < DAILY_QUESTIONS; i += 1) assert.equal(again.take(DAY, digest), true);
  assert.equal(again.take(DAY, digest), false);
  assert.deepEqual(db.prepare('SELECT count FROM counts').all().map((r) => r.count), [20]);
});
