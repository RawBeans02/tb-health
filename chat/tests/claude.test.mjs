// The Claude provider, through the official SDK with a fake fetch: no key, no network.
// Checks what the model is sent (the instructions, the passages and the one question, nothing
// else) and that only an existing ID ever reaches the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest, createClaudeProvider, MODEL, SYSTEM } from '../src/providers/claude.ts';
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

/** A fake fetch that records each request and answers with `reply` (a body, or [status, body]). */
function fakeFetch(reply) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(init.body) });
    const [status, body] = Array.isArray(reply) ? reply : [200, reply];
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'request-id': 'req_test' } });
  };
  return { fn, calls };
}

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

test('a refusal, a cut-off reply or unreadable output becomes "none"', async () => {
  const cases = [
    message(null, 'refusal'),
    message('{"passage_id":"l2_p1"}', 'refusal'),
    message('{"passage_id":"l2', 'max_tokens'),
    message('{"passage_id":"l2_p1"}', 'max_tokens'),
    message('{"passage_id":"l2_p1"}', 'pause_turn'),
    message('{"passage_id":"l2_p1"}', 'stop_sequence'),
    message('not json at all'),
    message('[]'),
    message('null'),
  ];
  for (const reply of cases) {
    const id = await createClaudeProvider(FAKE_KEY, { fetch: fakeFetch(reply).fn }).pick('TB?');
    assert.ok(id === 'none' || id === undefined || id === null, `${reply.stop_reason} ${JSON.stringify(reply.content)}`);
    if (reply.stop_reason !== 'end_turn') assert.equal(id, 'none', reply.stop_reason);
  }
});

const ask = (env, question = 'TB?', lang = 'en') =>
  handle(
    new Request('https://x.example/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, lang }) }),
    env,
    { provider: (e) => createClaudeProvider(e.ANTHROPIC_API_KEY, { fetch: e.__fetch }) },
  );

test('through the Worker: an unknown ID from Claude gives the "none" line', async () => {
  const env = { CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: fakeFetch(message('{"passage_id":"l6_p1"}')).fn };
  const body = await (await ask(env)).json();
  assert.deepEqual(body, { status: 'none', passage_id: 'none', lang: 'en', text: copy.none.en });
});

test("through the Worker: Claude's own words never reach the reply", async () => {
  const env = { CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: fakeFetch(message('{"passage_id":"l2_p1","extra":"PROVIDER-WORDS"}')).fn };
  const raw = await (await ask(env, 'How does TB spread?', 'fil')).text();
  assert.ok(!raw.includes('PROVIDER-WORDS'));
  assert.deepEqual(JSON.parse(raw), { status: 'answer', passage_id: 'l2_p1', lang: 'fil', text: passages.find((p) => p.id === 'l2_p1').fil });
});

test('through the Worker: an API error or a reached cap gives 503 "error", with no detail and no key', async () => {
  const errors = [
    [401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }],
    [400, { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low' } }],
    [403, { type: 'error', error: { type: 'permission_error', message: 'spend limit reached' } }],
  ];
  for (const reply of errors) {
    const env = { CHAT_ENABLED: 'on', ANTHROPIC_API_KEY: FAKE_KEY, __fetch: fakeFetch(reply).fn };
    const res = await ask(env);
    assert.equal(res.status, 503);
    const raw = await res.text();
    assert.equal(raw, '{"status":"error"}');
  }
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
