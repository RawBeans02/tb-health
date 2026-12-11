// The chatbot proof's Worker (decision V42, quote mode). Routes:
//   GET  /, /fil        the page, in English or Filipino
//   POST /, /fil        the page's form without its script: the page with the answer
//   POST /api/ask       {"question": "...", "lang": "en" | "fil"} -> JSON (the page's script, the scorer);
//                       an error, or a "none" that came from a stop, adds "reason" (JSON only)
//   GET  /health        {"ok":true,"enabled":...,"mode":...,"daily_limit":...,"provider":...,"passages":...,"build":...}
//   GET  /app.css, /app.js
// Privacy (RA 10173): questions come by POST only and are never logged, stored or put in a URL;
// nothing here writes to the logs. Every response is no-store, with no cookies. The daily limit
// (src/limit.ts) stores a day, a keyed digest of the address and a count, and nothing else.
import { MAX_CHARS, copy } from './copy.ts';
import { css, js, renderPage, type AnswerView } from './page.ts';
import { getPassage, passages, type Lang } from './passages.ts';
import { addressKey, bindingCounter, manilaDay, MIN_KEY_LENGTH, visitorDigest, type Counter, type DailyLimitNamespace } from './limit.ts';
import { createClaudeProvider } from './providers/claude.ts';
import { stubProvider } from './providers/stub.ts';
import { ERROR_REASONS, ProviderFailure, Stop, type ErrorReason, type Provider, type StopReason } from './providers/types.ts';

export { DailyLimit } from './limit.ts';

export interface Env {
  /**
   * The switch, a secret. "on": on, with the daily limit. "score": on without the daily limit, for
   * a scoring run or a supervised group test only. Anything else, or no secret, is off.
   */
  CHAT_ENABLED?: string;
  /** A secret. Set: Claude answers. Not set: the stub answers. */
  ANTHROPIC_API_KEY?: string;
  /** A secret, at least 32 characters: the key of the visitor digest. "on" needs it. */
  VISITOR_KEY?: string;
  /** The DailyLimit Durable Object (wrangler.toml). "on" needs it. */
  DAILY_LIMIT?: DailyLimitNamespace;
  /** A plain var from the deploy line: --var BUILD_SHA:<commit>. */
  BUILD_SHA?: string;
}

export interface Deps {
  /** Picks the provider for a request; tests replace it. */
  provider: (env: Env) => Provider;
  /** The daily counter, or null when its binding is missing; tests replace it. */
  counter: (env: Env) => Counter | null;
  /** The time in milliseconds; tests replace it. */
  now: () => number;
}

const DEFAULT_DEPS: Deps = {
  provider: chooseProvider,
  counter: (env) => bindingCounter(env.DAILY_LIMIT),
  now: () => Date.now(),
};

const MAX_BODY_BYTES = 4096;

export type Mode = 'off' | 'on' | 'score';

/** Exactly "on" or "score". Anything else, including " on", "ON" or a missing secret, is off. */
export function modeOf(env: Env): Mode {
  if (env.CHAT_ENABLED === 'on') return 'on';
  if (env.CHAT_ENABLED === 'score') return 'score';
  return 'off';
}

/** The daily limit can count: VISITOR_KEY is at least 32 characters and the binding is there. */
export function limitReady(env: Env, deps: Deps): boolean {
  return typeof env.VISITOR_KEY === 'string' && env.VISITOR_KEY.length >= MIN_KEY_LENGTH && deps.counter(env) !== null;
}

/**
 * The chat answers: "score", or "on" with the daily limit ready. "on" without it answers exactly as
 * when switched off, so no question ever reaches a provider uncounted.
 */
export function isEnabled(env: Env, deps: Deps): boolean {
  const mode = modeOf(env);
  return mode === 'score' || (mode === 'on' && limitReady(env, deps));
}

/** Claude when the ANTHROPIC_API_KEY secret is set; otherwise the stub, and the page says so. */
export function chooseProvider(env: Env): Provider {
  const key = env.ANTHROPIC_API_KEY?.trim();
  return key ? createClaudeProvider(key) : stubProvider;
}

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  // same-origin: links out (the Learn page, tel:) send no referrer, so the unlisted address doesn't
  // leak; the page's own form posts keep their real Origin (no-referrer would make it "null").
  'Referrer-Policy': 'same-origin',
  'X-Robots-Tag': 'noindex, nofollow',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

function respond(body: string, status: number, type: string, extra: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { ...SECURITY_HEADERS, 'Content-Type': type, ...extra } });
}

const json = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
  respond(JSON.stringify(data), status, 'application/json; charset=utf-8', extra);

const html = (body: string, status = 200) => respond(body, status, 'text/html; charset=utf-8');

const notAllowed = (allow: string) => respond('Method not allowed', 405, 'text/plain; charset=utf-8', { Allow: allow });

type Reply =
  | { http: 200; body: { status: 'answer'; passage_id: string; lang: Lang; text: string } }
  | { http: 200; body: { status: 'none'; passage_id: 'none'; lang: Lang; text: string; reason?: StopReason } }
  | { http: 503; body: { status: 'error'; reason: ErrorReason } }
  | { http: 429; body: { status: 'daily_limit' } }
  | { http: 400 | 503; body: { status: 'invalid' | 'too_long' | 'off' } };

/** The error's reason, from the closed list only; anything else, a plain Error included, is "other". */
function failureReason(error: unknown): ErrorReason {
  const reason = error instanceof ProviderFailure ? error.reason : 'other';
  return (ERROR_REASONS as readonly string[]).includes(reason) ? reason : 'other';
}

/**
 * Counts one question for this visitor today ("on" only). True: it may go to the provider. False:
 * the daily limit is reached. Only the day and the digest reach the counter: never the address or
 * the question. Throws when the counter can't count.
 */
async function countQuestion(env: Env, deps: Deps, address: string | null): Promise<boolean> {
  const counter = deps.counter(env);
  if (!counter || !env.VISITOR_KEY) throw new Error('daily limit not ready');
  const day = manilaDay(deps.now());
  const visitor = await visitorDigest(env.VISITOR_KEY, day, addressKey(address));
  return counter.take(day, visitor);
}

/**
 * One question in, one approved passage (or the "none" line) out. The provider's words never pass.
 * `address` is the visitor's CF-Connecting-IP, used only for the daily limit's digest.
 */
export async function ask(env: Env, deps: Deps, question: unknown, lang: Lang, address: string | null): Promise<Reply> {
  if (!isEnabled(env, deps)) return { http: 503, body: { status: 'off' } };
  if (typeof question !== 'string' || !question.trim()) return { http: 400, body: { status: 'invalid' } };
  // Form posts send line breaks as CRLF; count them as the textarea's maxlength does, one each.
  const q = question.replace(/\r\n?/g, '\n').trim();
  if (q.length > MAX_CHARS) return { http: 400, body: { status: 'too_long' } };
  // A question counts only now, when it's about to go to the provider: the switch, origin, size,
  // invalid and too_long refusals never count. "score" skips the limit.
  if (modeOf(env) === 'on') {
    let allowed: boolean;
    try {
      allowed = await countQuestion(env, deps, address);
    } catch {
      // The counter failed (or is over Cloudflare's free quota): fail closed, with no provider call.
      return { http: 503, body: { status: 'error', reason: 'other' } };
    }
    if (!allowed) return { http: 429, body: { status: 'daily_limit' } };
  }
  let picked: unknown;
  try {
    picked = await deps.provider(env).pick(q);
  } catch (error) {
    // The reason is the only detail: no message, provider status code or request ID, here or in the logs.
    // Always 503, so the provider's own status code doesn't show.
    return { http: 503, body: { status: 'error', reason: failureReason(error) } };
  }
  const none = { status: 'none', passage_id: 'none', lang, text: copy.none[lang] } as const;
  // Only a picked "none" has no reason. A stop keeps its own; any other ID that isn't a passage is "unreadable".
  if (picked === 'none') return { http: 200, body: none };
  if (picked instanceof Stop) return { http: 200, body: { ...none, reason: picked.reason } };
  const passage = getPassage(picked);
  if (!passage) return { http: 200, body: { ...none, reason: 'unreadable' } };
  return { http: 200, body: { status: 'answer', passage_id: passage.id, lang, text: passage[lang] } };
}

/** Reads a small body, or says why not. Stops reading once it passes the limit, with or without a Content-Length. */
async function readBody(request: Request): Promise<string | Response> {
  const tooBig = () => json({ status: 'invalid' }, 413);
  if (Number(request.headers.get('Content-Length') ?? '0') > MAX_BODY_BYTES) return tooBig();
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return tooBig();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** A browser post from another site is refused; tools that send no Origin are let through. */
function foreignOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get('Origin');
  if (origin === null) return false;
  try {
    return new URL(origin).origin !== url.origin;
  } catch {
    return true;
  }
}

const langOf = (value: unknown): Lang => (value === 'fil' ? 'fil' : 'en');

/** The visitor's address as Cloudflare gives it, for the daily limit's digest only. */
const visitorAddress = (request: Request) => request.headers.get('CF-Connecting-IP');

async function apiAsk(request: Request, env: Env, deps: Deps, url: URL): Promise<Response> {
  if (request.method !== 'POST') return notAllowed('POST');
  if (foreignOrigin(request, url)) return json({ status: 'invalid' }, 403);
  // The switch comes before anything is read: off means no provider call at all.
  if (!isEnabled(env, deps)) return json({ status: 'off' }, 503);
  if (!(request.headers.get('Content-Type') ?? '').toLowerCase().startsWith('application/json')) {
    return json({ status: 'invalid' }, 415);
  }
  const body = await readBody(request);
  if (body instanceof Response) return body;
  let data: { question?: unknown; lang?: unknown };
  try {
    data = JSON.parse(body);
  } catch {
    return json({ status: 'invalid' }, 400);
  }
  if (typeof data !== 'object' || data === null) return json({ status: 'invalid' }, 400);
  const reply = await ask(env, deps, data.question, langOf(data.lang), visitorAddress(request));
  return json(reply.body, reply.http);
}

async function formAsk(request: Request, env: Env, deps: Deps, lang: Lang, url: URL): Promise<Response> {
  const page = (answer: AnswerView, status = 200) =>
    html(renderPage({ lang, enabled: isEnabled(env, deps), provider: deps.provider(env).name, answer }), status);
  if (foreignOrigin(request, url)) return page({ status: 'invalid' }, 403);
  if (!isEnabled(env, deps)) return page({ status: 'off' }, 503);
  const body = await readBody(request);
  if (body instanceof Response) return page({ status: 'invalid' }, 413);
  const reply = await ask(env, deps, new URLSearchParams(body).get('question'), lang, visitorAddress(request));
  if (reply.body.status === 'answer') return page({ status: 'answer', text: reply.body.text });
  const status = reply.body.status === 'too_long' ? 'invalid' : reply.body.status;
  return page({ status }, reply.http);
}

export async function handle(request: Request, env: Env, given: Partial<Deps> = {}): Promise<Response> {
  const deps: Deps = { ...DEFAULT_DEPS, ...given };
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === '/api/ask') return apiAsk(request, env, deps, url);

  if (pathname === '/' || pathname === '/fil') {
    const lang: Lang = pathname === '/fil' ? 'fil' : 'en';
    if (request.method === 'POST') return formAsk(request, env, deps, lang, url);
    if (request.method !== 'GET') return notAllowed('GET, POST');
    return html(renderPage({ lang, enabled: isEnabled(env, deps), provider: deps.provider(env).name }));
  }

  if (request.method !== 'GET') return notAllowed('GET');

  if (pathname === '/health') {
    return json({
      ok: true,
      enabled: isEnabled(env, deps),
      mode: modeOf(env),
      daily_limit: limitReady(env, deps) ? 'ready' : 'missing',
      provider: deps.provider(env).name,
      passages: passages.length,
      build: env.BUILD_SHA?.trim() || 'unknown',
    });
  }
  if (pathname === '/app.css') return respond(css, 200, 'text/css; charset=utf-8');
  if (pathname === '/app.js') return respond(js, 200, 'text/javascript; charset=utf-8');
  return respond('Not found', 404, 'text/plain; charset=utf-8');
}

export default {
  fetch: (request: Request, env: Env) => handle(request, env),
};
