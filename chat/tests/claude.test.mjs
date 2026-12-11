// The Claude provider, through the official SDK with a fake fetch: no key, no network.
// Checks what the model is sent (the instructions, the passages and the one question, nothing
// else), that only an existing ID ever reaches the page, and the reason on each error and stop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest, createClaudeProvider, MODEL, SYSTEM } from '../src/providers/claude.ts';
import { ProviderFailure, Stop } from '../src/providers/types.ts';
import { INSTRUCTIONS } from '../src/instructions.ts';
import { handle, chooseProvider } from '../src/index.ts';
import { copy } from '../src/copy.ts';
import { answerIds, passages } from '../src/passages.ts';

const FAKE_KEY = 'test-only-not-a-key';

function message(text, stop_reason = 'end_turn') {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: MODEL,
    content: text === null ? [] : [{ type: 'text', text }],
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  };
}

/**
 * A fake fetch that records each request and answers with `reply` (a body, or [status, body]), or
 * rejects with it when it is an Error. `headers` are added to the reply; `x-should-retry: false`
 * stops the SDK's one retry (and its half-second wait) where a test doesn't need it.
 */
function fakeFetch(reply, headers = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(init.body) });
    if (reply instanceof Error) throw reply;
    const [status, body] = Array.isArray(reply) ? reply : [200, reply];
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'request-id': 'req_test', ...headers } });
  };
  return { fn, calls };
}

const NO_RETRY = { 'x-should-retry': 'false' };
const apiError = (status, type = 'api_error', message = 'something went wrong') => [status, { type: 'error', error: { type, message }, request_id: 'req_test' }];

// Through the Worker, with the daily limit ready: a made-up VISITOR_KEY and a counter that always
// allows (tests/limit.test.mjs tests the limit itself).
const VISITOR_KEY = ['test', 'only', 'visitor', 'digest', 'value', 'not', 'a', 'secret'].join('-');
const ask = (env, question = 'TB?', lang = 'en') =>
  handle(
    new Request('https://x.example/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, lang }) }),
    { VISITOR_KEY, ...env },
    { provider: (e) => createClaudeProvider(e.ANTHROPIC_API_KEY, { fetch: e.__fetch }), counter: () => ({ take: async () => true }) },
  );

test('the request: Claude Opus 5.5, the instructions, every passage and the one question, nothing else', async () => {
  const f = fakeFetch(message('{"passage_id":"l2_p1"}'));
  const id = await createClaudeProvider(FAKE_KEY, { fetch: f.fn }).pick('Paano kumakalat ang TB?');
  assert.equal(id, 'l2_p1');
  assert.equal(f.calls.length, 1);
  const { url, headers, body } = f.calls[0];
  assert.match(url, /^https:\/\/api\.anthropic\.com\/v1\/messages/);
  // SDK 1.x sends the key as a bearer token.
  assert.equal(headers.get('authorization'), `Bearer ${FAKE_KEY}`);
  assert.match(headers.get('anthropic-beta'), /server-side-fallback-2026-07-01/);
  assert.equal(body.model, 'claude-opus-5-5');
  assert.equal(body.fallbacks, 'default');
  // One user message holding only the question: no history.
  assert.deepEqual(body.messages, [{ role: 'user', content: '<question>\nPaano kumakalat ang TB?\n</question>' }]);
  // The system prompt: the instructions and each passage's ID, English and Filipino.
  assert.equal(body.system.length, 1);
  assert.equal(body.system[0].text, SYSTEM);
  assert.ok(SYSTEM.startsWith(INSTRUCTIONS));
  for (const p of passages) {
    assert.ok(SYSTEM.includes(`<passage id="${p.id}">`), p.id);
    assert.ok(SYSTEM.includes(p.en) && SYSTEM.includes(p.fil), p.id);
  }
  // No tools, no web search, no forced tool choice, no sampling or thinking settings the model rejects.
  for (const key of ['tools', 'tool_choice', 'temperature', 'top_p', 'top_k', 'thinking', 'mcp_servers', 'container']) {
    assert.ok(!(key in body), key);
  }
  // The structured output: one ID from the list, or "none".
  assert.equal(body.output_config.effort, 'low');
  assert.equal(body.output_config.format.type, 'json_schema');
  assert.deepEqual(body.output_config.format.schema.properties.passage_id.enum, [...answerIds]);
  assert.equal(body.output_config.format.schema.additionalProperties, false);
});

test('the system prompt is the same on every request (so it caches), and the question is not in it', () => {
  const a = buildRequest('one question');
  const b = buildRequest('another question');
  assert.deepEqual(a.system, b.system);
  assert.equal(a.system[0].cache_control.type, 'ephemeral');
  assert.ok(!a.system[0].text.includes('one question'));
});

test('a stop gives a "none" with its reason: refusal, cut_off (any other stop) or unreadable', async () => {
  const cases = [
    [message(null, 'refusal'), 'refusal'],
    [message('{"passage_id":"l2_p1"}', 'refusal'), 'refusal'],
    [message('{"passage_id":"l2', 'max_tokens'), 'cut_off'],
    [message('{"passage_id":"l2_p1"}', 'max_tokens'), 'cut_off'],
    [message('{"passage_id":"l2_p1"}', 'pause_turn'), 'cut_off'],
    [message('{"passage_id":"l2_p1"}', 'stop_sequence'), 'cut_off'],
    [message('{"passage_id":"l2_p1"}', 'tool_use'), 'cut_off'],
    [message('{"passage_id":"l2_p1"}', 'model_context_window_exceeded'), 'cut_off'],
    [message('{"passage_id":"l2_p1"}', null), 'cut_off'],
    [message('not json at all'), 'unreadable'],
    [message(null), 'unreadable'],
    [message('[]'), 'unreadable'],
    [message('null'), 'unreadable'],
    [message('{"passage_id":42}'), 'unreadable'],
    [message('{"id":"l2_p1"}'), 'unreadable'],
  ];
  for (const [reply, reason] of cases) {
    const label = `${reply.stop_reason} ${JSON.stringify(reply.content)}`;
    const picked = await createClaudeProvider(FAKE_KEY, { fetch: fakeFetch(reply).fn }).pick('TB?');
    assert.ok(picked instanceof Stop, label);
    assert.equal(picked.reason, reason, label);
    // Through the Worker: the "none" line, with the reason in the JSON.
    const env = { CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: fakeFetch(reply).fn };
    const res = await ask(env, 'TB?', 'fil');
    assert.equal(res.status, 200, label);
    assert.deepEqual(await res.json(), { status: 'none', passage_id: 'none', lang: 'fil', text: copy.none.fil, reason }, label);
  }
});

test('a "none" Claude picks has no reason', async () => {
  const env = { CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: fakeFetch(message('{"passage_id":"none"}')).fn };
  assert.deepEqual(await (await ask(env)).json(), { status: 'none', passage_id: 'none', lang: 'en', text: copy.none.en });
});

test('through the Worker: an unknown ID from Claude gives the "none" line, reason unreadable', async () => {
  const env = { CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: fakeFetch(message('{"passage_id":"l6_p1"}')).fn };
  const body = await (await ask(env)).json();
  assert.deepEqual(body, { status: 'none', passage_id: 'none', lang: 'en', text: copy.none.en, reason: 'unreadable' });
});

test("through the Worker: Claude's own words never reach the reply", async () => {
  const env = { CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: fakeFetch(message('{"passage_id":"l2_p1","extra":"PROVIDER-WORDS"}')).fn };
  const raw = await (await ask(env, 'How does TB spread?', 'fil')).text();
  assert.ok(!raw.includes('PROVIDER-WORDS'));
  assert.deepEqual(JSON.parse(raw), { status: 'answer', passage_id: 'l2_p1', lang: 'fil', text: passages.find((p) => p.id === 'l2_p1').fil });
});

test('each API status gives its reason, always as a 503 "error"', async () => {
  const cases = [
    [401, 'authentication_error', 'key'],
    [403, 'permission_error', 'key'],
    [400, 'invalid_request_error', 'request'],
    [404, 'not_found_error', 'request'],
    [413, 'request_too_large', 'request'],
    [422, 'invalid_request_error', 'request'],
    [429, 'rate_limit_error', 'limit'],
    [500, 'api_error', 'busy'],
    [502, 'api_error', 'busy'],
    [503, 'api_error', 'busy'],
    [504, 'timeout_error', 'busy'],
    [529, 'overloaded_error', 'busy'],
    // Not in the brief's list, so "other": 402 (billing), 408, 409.
    [402, 'billing_error', 'other'],
    [408, 'api_error', 'other'],
    [409, 'conflict_error', 'other'],
  ];
  for (const [status, type, reason] of cases) {
    const f = fakeFetch(apiError(status, type), NO_RETRY);
    await assert.rejects(createClaudeProvider(FAKE_KEY, { fetch: f.fn }).pick('TB?'), (e) => e instanceof ProviderFailure && e.reason === reason, `${status}`);
    const res = await ask({ CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: fakeFetch(apiError(status, type), NO_RETRY).fn });
    assert.equal(res.status, 503, `${status}`);
    assert.equal(await res.text(), JSON.stringify({ status: 'error', reason }), `${status}`);
  }
});

test('a 529 is retried once, then gives "busy"', async () => {
  const f = fakeFetch(apiError(529, 'overloaded_error'));
  await assert.rejects(createClaudeProvider(FAKE_KEY, { fetch: f.fn }).pick('TB?'), (e) => e instanceof ProviderFailure && e.reason === 'busy');
  assert.equal(f.calls.length, 2);
});

test('no answer in time gives "timeout"; no connection gives "network"', async () => {
  const cases = [
    [Object.assign(new Error('This operation was aborted'), { name: 'AbortError' }), 'timeout'],
    [new TypeError('fetch failed', { cause: new Error('Connect Timeout Error') }), 'timeout'],
    [new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND api.anthropic.com') }), 'network'],
  ];
  for (const [error, reason] of cases) {
    const f = fakeFetch(error);
    await assert.rejects(createClaudeProvider(FAKE_KEY, { fetch: f.fn }).pick('TB?'), (e) => e instanceof ProviderFailure && e.reason === reason, error.message);
    assert.equal(f.calls.length, 2, 'retried once');
    const res = await ask({ CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: fakeFetch(error).fn });
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { status: 'error', reason });
  }
});

test('the error reply has exactly two keys, and none of the API error\'s message, request ID or key', async () => {
  // Built from pieces, so no key-shaped string sits in this file for a secret scanner to flag.
  const keyLike = ['sk', 'ant', 'api03', 'TESTONLY', 'not', 'a', 'real', 'key'].join('-');
  const requestId = 'req_011TESTONLYxyz';
  const apiMessage = `invalid x-api-key: ${keyLike}`;
  const reply = [401, { type: 'error', error: { type: 'authentication_error', message: apiMessage }, request_id: requestId }];
  const env = { CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: keyLike, __fetch: fakeFetch(reply, { 'request-id': requestId, ...NO_RETRY }).fn };
  const res = await ask(env);
  assert.equal(res.status, 503);
  const raw = await res.text();
  const body = JSON.parse(raw);
  assert.deepEqual(Object.keys(body).sort(), ['reason', 'status']);
  assert.deepEqual(body, { status: 'error', reason: 'key' });
  const headers = [...res.headers].map(([k, v]) => `${k}: ${v}`).join('\n');
  for (const secret of [keyLike, requestId, apiMessage, 'invalid x-api-key', 'authentication_error', '401']) {
    assert.ok(!raw.includes(secret), `body holds ${secret}`);
    assert.ok(!headers.includes(secret), `headers hold ${secret}`);
  }
});

test('a provider error that is not an SDK error gives "other"', async () => {
  const env = { CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: async () => new Response('not json', { status: 200, headers: { 'content-type': 'application/json' } }) };
  const res = await ask(env);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { status: 'error', reason: 'other' });
});

test('switched off, Claude is never called', async () => {
  const f = fakeFetch(message('{"passage_id":"l2_p1"}'));
  const res = await ask({ CHAT_ENABLED: 'off', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: f.fn });
  assert.equal(res.status, 503);
  assert.equal(f.calls.length, 0);
});

test('Claude answers when the key secret is set; otherwise the stub does', async () => {
  assert.equal(chooseProvider({}).name, 'stub');
  assert.equal(chooseProvider({ ANTHROPIC_API_KEY: '' }).name, 'stub');
  assert.equal(chooseProvider({ ANTHROPIC_API_KEY: '   ' }).name, 'stub');
  assert.equal(chooseProvider({ ANTHROPIC_API_KEY: FAKE_KEY }).name, 'claude');
  const health = await (await handle(new Request('https://x.example/health'), { ANTHROPIC_API_KEY: FAKE_KEY })).json();
  assert.equal(health.provider, 'claude');
  const page = await (await handle(new Request('https://x.example/'), { CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY })).text();
  assert.ok(!page.includes(copy.stub.en));
});
