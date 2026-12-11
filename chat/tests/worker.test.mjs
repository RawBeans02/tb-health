// The endpoint, the kill switch, the health check and the page (brief, "The tests").
// Calls the Worker's handler directly: no key, no network, no workerd.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { handle } from '../src/index.ts';
import { copy } from '../src/copy.ts';
import { passages } from '../src/passages.ts';
import { ERROR_REASONS, ProviderFailure, STOP_REASONS, Stop } from '../src/providers/types.ts';
import site from '../src/site-lines.json' with { type: 'json' };

// Switched on, with the daily limit ready: a made-up VISITOR_KEY of 32 or more characters, and a
// counter that always allows (tests/limit.test.mjs tests the limit itself).
const ON = { CHAT_ENABLED: 'on', VISITOR_KEY: ['test', 'only', 'visitor', 'digest', 'value', 'not', 'a', 'secret'].join('-') };
const UNLIMITED = { counter: () => ({ take: async () => true }) };
const BASE = 'https://tbph-chat-demo.example.workers.dev';

/** A provider that records its calls and answers with `reply` (or throws it). */
function spy(reply, name = 'stub') {
  const calls = [];
  return {
    calls,
    deps: {
      ...UNLIMITED,
      provider: () => ({
        name,
        pick: async (q) => {
          calls.push(q);
          if (reply instanceof Error) throw reply;
          return typeof reply === 'function' ? reply(q) : reply;
        },
      }),
    },
  };
}

const post = (body, headers = {}) =>
  new Request(`${BASE}/api/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const get = (path) => new Request(`${BASE}${path}`);

function assertCommonHeaders(res) {
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(res.headers.get('Set-Cookie'), null);
  assert.match(res.headers.get('Content-Security-Policy'), /default-src 'none'/);
}

// --- The health check -------------------------------------------------------------------------

test('GET /health: 200, no-store, nosniff, and the exact JSON shape (off by default)', async () => {
  const res = await handle(get('/health'), {});
  assert.equal(res.status, 200);
  assertCommonHeaders(res);
  assert.deepEqual(await res.json(), { ok: true, enabled: false, mode: 'off', daily_limit: 'missing', provider: 'stub', passages: passages.length, build: 'unknown' });
});

test('GET /health reports the switch and BUILD_SHA', async () => {
  const res = await handle(get('/health'), { ...ON, BUILD_SHA: 'abc1234' }, UNLIMITED);
  assert.deepEqual(await res.json(), { ok: true, enabled: true, mode: 'on', daily_limit: 'ready', provider: 'stub', passages: passages.length, build: 'abc1234' });
  const score = await handle(get('/health'), { CHAT_ENABLED: 'score', BUILD_SHA: 'abc1234' });
  assert.deepEqual(await score.json(), { ok: true, enabled: true, mode: 'score', daily_limit: 'missing', provider: 'stub', passages: passages.length, build: 'abc1234' });
});

// --- The kill switch --------------------------------------------------------------------------

for (const value of [undefined, '', 'off', 'ON', 'On', ' on', 'on ', 'on\n', 'true', 'yes', '1', 'enabled', 'on please', 'SCORE', 'Score', ' score', 'score ', 'score\n', 'scoring']) {
  test(`switch ${JSON.stringify(value)} is off: 503 and no provider call`, async () => {
    const s = spy('l2_p1');
    const env = value === undefined ? {} : { ...ON, CHAT_ENABLED: value };
    const res = await handle(post({ question: 'Paano kumakalat ang TB?' }), env, s.deps);
    assert.equal(res.status, 503);
    assertCommonHeaders(res);
    assert.deepEqual(await res.json(), { status: 'off' });
    assert.equal(s.calls.length, 0);
    const health = await (await handle(get('/health'), env, s.deps)).json();
    assert.equal(health.enabled, false);
    assert.equal(health.mode, 'off');
  });
}

test('switch "on" or "score", exactly, is on', async () => {
  for (const value of ['on', 'score']) {
    const s = spy('l2_p1');
    const res = await handle(post({ question: 'How does TB spread?' }), { ...ON, CHAT_ENABLED: value }, s.deps);
    assert.equal(res.status, 200, value);
    assert.equal(s.calls.length, 1, value);
  }
});

test('switched off, the page shows the "switched off" line and disables the form', async () => {
  for (const [path, lang] of [['/', 'en'], ['/fil', 'fil']]) {
    const page = await (await handle(get(path), {})).text();
    assert.ok(page.includes(copy.off[lang]));
    assert.match(page, /<textarea[^>]* disabled/);
    assert.match(page, /<button type="submit" disabled/);
  }
});

test('switched off, the no-script form post gets the page with 503 and no provider call', async () => {
  const s = spy('l2_p1');
  const req = new Request(`${BASE}/`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'question=TB&lang=en' });
  const res = await handle(req, {}, s.deps);
  assert.equal(res.status, 503);
  assert.equal(s.calls.length, 0);
});

// --- The endpoint -----------------------------------------------------------------------------

test('POST only: other methods on /api/ask get 405', async () => {
  for (const method of ['GET', 'PUT', 'DELETE', 'PATCH']) {
    const res = await handle(new Request(`${BASE}/api/ask`, { method }), ON);
    assert.equal(res.status, 405, method);
    assert.equal(res.headers.get('Allow'), 'POST');
  }
});

test('the 300-character limit: 300 passes, 301 is refused before the provider', async () => {
  const s = spy('l3_p1');
  const ok = await handle(post({ question: 'a'.repeat(300) }), ON, s.deps);
  assert.equal(ok.status, 200);
  const long = await handle(post({ question: 'a'.repeat(301) }), ON, s.deps);
  assert.equal(long.status, 400);
  assert.deepEqual(await long.json(), { status: 'too_long' });
  assert.equal(s.calls.length, 1);
});

test('the page input has maxlength 300 and the form posts', async () => {
  const page = await (await handle(get('/'), ON, UNLIMITED)).text();
  assert.doesNotMatch(page, /<textarea[^>]* disabled/);
  assert.match(page, /<textarea[^>]*maxlength="300"/);
  assert.match(page, /<form[^>]*method="post"/);
});

test('an empty or missing question is refused before the provider', async () => {
  const s = spy('l3_p1');
  for (const body of [{}, { question: '' }, { question: '   ' }, { question: 42 }, [], 'null']) {
    const res = await handle(post(body), ON, s.deps);
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  assert.equal(s.calls.length, 0);
});

test('bad JSON, the wrong content type, a big body and another site are refused', async () => {
  const s = spy('l3_p1');
  assert.equal((await handle(post('{not json'), ON, s.deps)).status, 400);
  assert.equal((await handle(post({ question: 'TB?' }, { 'Content-Type': 'text/plain' }), ON, s.deps)).status, 415);
  assert.equal((await handle(post({ question: 'TB?', pad: 'x'.repeat(5000) }), ON, s.deps)).status, 413);
  assert.equal((await handle(post({ question: 'TB?' }, { Origin: 'https://evil.example' }), ON, s.deps)).status, 403);
  assert.equal(s.calls.length, 0);
  assert.equal((await handle(post({ question: 'TB?' }, { Origin: BASE }), ON, s.deps)).status, 200);
});

test('a known ID gives that passage, in the language chosen', async () => {
  const s = spy('l2_p1');
  const p = passages.find((x) => x.id === 'l2_p1');
  const en = await (await handle(post({ question: 'How does TB spread?', lang: 'en' }), ON, s.deps)).json();
  assert.deepEqual(en, { status: 'answer', passage_id: 'l2_p1', lang: 'en', text: p.en });
  const fil = await (await handle(post({ question: 'Paano kumakalat?', lang: 'fil' }), ON, s.deps)).json();
  assert.deepEqual(fil, { status: 'answer', passage_id: 'l2_p1', lang: 'fil', text: p.fil });
});

test('an unknown or malformed ID from the provider gives "none", reason unreadable; a picked "none" has no reason', async () => {
  const none = { status: 'none', passage_id: 'none', lang: 'en', text: copy.none.en };
  for (const reply of ['l6_p1', 'L2_P1', ' l2_p1', 'l2_p1.', 'l99_p1', 'NONE', ' none', '', null, undefined, 42, { passage_id: 'l2_p1' }, ['l2_p1'], { reason: 'refusal' }]) {
    const res = await handle(post({ question: 'TB?', lang: 'en' }), ON, spy(reply).deps);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ...none, reason: 'unreadable' }, JSON.stringify(reply));
  }
  const res = await handle(post({ question: 'TB?', lang: 'en' }), ON, spy('none').deps);
  assert.deepEqual(await res.json(), none);
});

test('the reply holds only a passage or the "none" line, never provider text', async () => {
  const providerText = 'Take two tablets of something every morning. XYZZY';
  const allowed = new Set([copy.none.en, copy.none.fil, ...passages.flatMap((p) => [p.en, p.fil])]);
  for (const reply of [providerText, `l2_p1 ${providerText}`, JSON.stringify({ passage_id: 'l2_p1', note: providerText })]) {
    for (const lang of ['en', 'fil']) {
      const res = await handle(post({ question: 'TB?', lang }), ON, spy(reply).deps);
      const raw = await res.text();
      assert.ok(!raw.includes('XYZZY'));
      const body = JSON.parse(raw);
      assert.deepEqual(Object.keys(body).sort(), ['lang', 'passage_id', 'reason', 'status', 'text']);
      assert.equal(body.reason, 'unreadable');
      assert.ok(allowed.has(body.text));
    }
  }
});

test('a provider error gives 503 "error" with its reason as the only detail; a plain Error is "other"', async () => {
  const s = spy(new Error('upstream exploded: secret-detail-123'));
  const res = await handle(post({ question: 'TB?' }), ON, s.deps);
  assert.equal(res.status, 503);
  const raw = await res.text();
  assert.equal(raw, JSON.stringify({ status: 'error', reason: 'other' }));
});

test('each error reason reaches the JSON, and nothing else; a reason outside the list becomes "other"', async () => {
  for (const reason of ERROR_REASONS) {
    const res = await handle(post({ question: 'TB?' }), ON, spy(new ProviderFailure(reason)).deps);
    assert.equal(res.status, 503, reason);
    assert.equal(await res.text(), JSON.stringify({ status: 'error', reason }), reason);
  }
  const forged = await handle(post({ question: 'TB?' }), ON, spy(new ProviderFailure('PROVIDER-DETAIL 401 req_123')).deps);
  assert.equal(await forged.text(), JSON.stringify({ status: 'error', reason: 'other' }));
});

test('each stop reaches the JSON as a "none" with its reason, in each language', async () => {
  for (const reason of STOP_REASONS) {
    for (const lang of ['en', 'fil']) {
      const res = await handle(post({ question: 'TB?', lang }), ON, spy(new Stop(reason)).deps);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { status: 'none', passage_id: 'none', lang, text: copy.none[lang], reason });
    }
  }
});

test('switched off, invalid or too long: no reason is added', async () => {
  assert.deepEqual(await (await handle(post({ question: 'TB?' }), { CHAT_ENABLED: 'off' }, spy('l2_p1').deps)).json(), { status: 'off' });
  assert.deepEqual(await (await handle(post({ question: '  ' }), ON, spy('l2_p1').deps)).json(), { status: 'invalid' });
  assert.deepEqual(await (await handle(post({ question: 'x'.repeat(301) }), ON, spy('l2_p1').deps)).json(), { status: 'too_long' });
});

test('the no-script form page is the same whatever the reason: no new line, label or copy', async () => {
  const formPost = async (lang, reply) => {
    const res = await handle(
      new Request(`${BASE}${lang === 'fil' ? '/fil' : '/'}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `question=TB&lang=${lang}` }),
      ON,
      spy(reply).deps,
    );
    return [res.status, await res.text()];
  };
  for (const lang of ['en', 'fil']) {
    // A "none" from a stop or an unreadable ID shows exactly the page a picked "none" shows.
    const [noneStatus, nonePage] = await formPost(lang, 'none');
    assert.equal(noneStatus, 200);
    for (const reply of [...STOP_REASONS.map((r) => new Stop(r)), 'l6_p1']) {
      assert.deepEqual(await formPost(lang, reply), [200, nonePage], `${lang} ${reply?.reason ?? reply}`);
    }
    // Every error reason shows exactly the page a plain error shows.
    const [errorStatus, errorPage] = await formPost(lang, new Error('plain'));
    assert.equal(errorStatus, 503);
    assert.ok(decode(errorPage).includes(copy.error[lang]));
    for (const reason of ERROR_REASONS) {
      assert.deepEqual(await formPost(lang, new ProviderFailure(reason)), [503, errorPage], `${lang} ${reason}`);
    }
  }
});

test('the form post: Origin null or another site is refused; the page\'s own origin is let through', async () => {
  const form = (headers) =>
    new Request(`${BASE}/`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers }, body: 'question=TB&lang=en' });
  const s = spy('l2_p1');
  assert.equal((await handle(form({ Origin: 'null' }), ON, s.deps)).status, 403);
  assert.equal((await handle(form({ Origin: 'https://evil.example' }), ON, s.deps)).status, 403);
  assert.equal(s.calls.length, 0);
  assert.equal((await handle(form({ Origin: BASE }), ON, s.deps)).status, 200);
  assert.equal(s.calls.length, 1);
});

test('the referrer policy is same-origin, so the page\'s own form posts keep their Origin', async () => {
  const res = await handle(get('/'), ON, UNLIMITED);
  assert.equal(res.headers.get('Referrer-Policy'), 'same-origin');
  assert.match(await res.text(), /<meta name="referrer" content="same-origin">/);
});

test('a big body with no Content-Length is cut off at the limit', async () => {
  const chunk = new TextEncoder().encode('x'.repeat(1024));
  let sent = 0;
  const stream = new ReadableStream({
    pull(controller) {
      if (sent >= 64) return controller.close();
      sent += 1;
      controller.enqueue(chunk);
    },
  });
  const s = spy('l2_p1');
  const req = new Request(`${BASE}/api/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: stream, duplex: 'half' });
  assert.equal(req.headers.get('Content-Length'), null);
  const res = await handle(req, ON, s.deps);
  assert.equal(res.status, 413);
  assert.ok(sent < 64, `stopped reading after ${sent} KiB`);
  assert.equal(s.calls.length, 0);
});

test('form line breaks (CRLF) count once each, as the textarea counts them', async () => {
  const question = Array(30).fill('a'.repeat(9)).join('\r\n'); // 299 characters with LF, 328 with CRLF
  const req = new Request(`${BASE}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ question, lang: 'en' }).toString(),
  });
  const s = spy('l2_p1');
  assert.equal((await handle(req, ON, s.deps)).status, 200);
  assert.equal(s.calls.length, 1);
  assert.ok(!s.calls[0].includes('\r'));
});

test('the no-script form post gets the page with the passage', async () => {
  const req = new Request(`${BASE}/fil`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'question=libre+ba+ang+xray&lang=fil' });
  const res = await handle(req, ON, spy('l5_p1').deps);
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.ok(page.includes(passages.find((x) => x.id === 'l5_p1').fil));
  assert.ok(!page.includes('libre ba ang xray'), 'the question is not echoed back');
});

// --- The page ---------------------------------------------------------------------------------

const pages = async (env = ON, deps = UNLIMITED) => [
  ['en', await (await handle(get('/'), env, deps)).text()],
  ['fil', await (await handle(get('/fil'), env, deps)).text()],
];

const decode = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

test("the page carries V42's line, the 911 line and the disclaimer, in each language", async () => {
  for (const [lang, page] of await pages()) {
    const text = decode(page);
    assert.ok(text.includes(copy.aiLine[lang]), `V42 line (${lang})`);
    assert.ok(text.includes(site.emergencyLead[lang]), `emergency lead (${lang})`);
    assert.ok(text.includes(site.emergencyCall[lang]), `911 (${lang})`);
    assert.ok(text.includes(site.disclaimer[lang]), `disclaimer (${lang})`);
    assert.ok(text.includes(copy.title[lang]) && text.includes(copy.testNote[lang]), `title and test note (${lang})`);
    assert.match(page, new RegExp(`<html lang="${lang}">`));
  }
  assert.equal(copy.aiLine.en, 'An AI picks which approved text answers your question. It does not write the answer.');
  assert.equal(copy.aiLine.fil, 'AI ang pumipili kung aling aprubadong teksto ang sasagot sa tanong mo. Hindi ito ang sumusulat ng sagot.');
  assert.equal(site.emergencyCall.en, 'Call 911.');
  assert.equal(site.emergencyCall.fil, 'Tumawag sa 911.');
});

test('the stand-in note shows only when the stub answers', async () => {
  for (const [lang, page] of await pages(ON)) assert.ok(decode(page).includes(copy.stub[lang]));
  for (const [lang, page] of await pages(ON, spy('none', 'claude').deps)) assert.ok(!decode(page).includes(copy.stub[lang]));
});

test('the page makes no outside requests: scripts, styles and fetches are same-origin', async () => {
  const css = await (await handle(get('/app.css'), ON)).text();
  const js = await (await handle(get('/app.js'), ON)).text();
  for (const [, page] of await pages()) {
    for (const [, url] of page.matchAll(/<(?:script|link|img|iframe|source|video|audio)[^>]*(?:src|href)="([^"]*)"/g)) {
      assert.ok(url.startsWith('/') && !url.startsWith('//'), url);
    }
    // The only outside addresses are links the reader may follow: the live site's Learn page.
    for (const [, url] of page.matchAll(/(?:src|href|action)="(https?:[^"]*)"/g)) {
      assert.match(url, /^https:\/\/tb-ph\.pages\.dev\/(fil\/)?learn$/);
    }
  }
  assert.ok(!/url\(|@import/.test(css));
  assert.ok(!/https?:/.test(js));
  assert.match(js, /fetch\('\/api\/ask'/);
});

test('no square bracket reaches the page, in any state', async () => {
  const states = [ON, {}, { ...ON, ANTHROPIC_API_KEY: '' }, { CHAT_ENABLED: 'score' }, { CHAT_ENABLED: 'on' }];
  for (const env of states) for (const [, page] of await pages(env)) assert.ok(!/[[\]]/.test(page));
  for (const p of passages) assert.ok(!/[[\]]/.test(p.en + p.fil), p.id);
  for (const line of Object.values(copy)) assert.ok(!/[[\]]/.test(line.en + line.fil));
});

test('every route is no-store and nosniff, with no cookies', async () => {
  for (const path of ['/', '/fil', '/health', '/app.css', '/app.js', '/nope']) assertCommonHeaders(await handle(get(path), ON, UNLIMITED));
  assertCommonHeaders(await handle(post({ question: 'TB?' }), ON, UNLIMITED));
  assertCommonHeaders(await handle(post({ question: 'TB?' }), {}));
  assertCommonHeaders(await handle(post({ question: 'TB?' }), ON, { counter: () => ({ take: async () => false }) }));
});

test('the Worker source never calls console (no question or reply in logs)', () => {
  const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.ts'));
  assert.ok(files.length > 0);
  for (const f of files) {
    const src = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
    assert.ok(!/console\s*\./.test(src), f);
  }
});

test('the served page script compiles, and its escapes came through the template intact', async () => {
  const js = await (await handle(get('/app.js'), ON)).text();
  assert.doesNotThrow(() => new Function(js)); // compiles only; nothing runs
  assert.ok(js.includes("text.split('\\n')"), 'splits passages on a real newline');
  assert.ok(js.includes('line.split(/\\*([^*]+)\\*/)'), 'the italics pattern');
  assert.ok(js.includes("fetch('/api/ask'") && js.includes("method: 'POST'"));
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/.test(js), 'builds the answer with DOM nodes only');
});
