// My care's API client (MY-CARE-PLAN 5.1; C7). Same origin only: the Worker serves /api/v1 next
// to the pages, and the browser sends its HttpOnly session cookie and its own Origin header,
// which every write needs (T8). Nothing here stores anything; the service worker never caches
// /api (src/sw-care-first.ts).
// - Every write carries a JSON object, {} when it has no input, DELETE included (P:654).
// - Errors are the API's {"error": {"code", "fields"}} (worker/http.ts); a body that isn't that
//   (a proxy's error page, a dropped connection) still gives a code the page can show.

export const API_BASE = '/api/v1';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiError {
  /** The API's code, or `network` (no answer), `unavailable` (a 5xx without one), `bad_answer`
      (a success that isn't JSON) or `unknown` (any other answer without one). */
  code: string;
  /** Field name → the API's reason (required, invalid, common, …). */
  fields?: Readonly<Record<string, string>>;
}

export type ApiAnswer<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: ApiError; /** 429's Retry-After, in seconds. */ retryAfter?: number };

/** The API's error object, when the body is one. */
export function errorOf(body: unknown): ApiError | null {
  if (!body || typeof body !== 'object' || !('error' in body)) return null;
  const error = (body as { error: unknown }).error;
  if (!error || typeof error !== 'object' || typeof (error as { code?: unknown }).code !== 'string') return null;
  const { code, fields } = error as { code: string; fields?: unknown };
  if (!fields || typeof fields !== 'object') return { code };
  const strings = Object.entries(fields).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  return { code, fields: Object.fromEntries(strings) };
}

/** An answer from the API, as a watcher sees it: the request and its status, nothing of its body. */
export interface Answered {
  method: Method;
  path: string;
  status: number;
}

const watchers = new Set<(answer: Answered) => void>();

/**
 * Calls `watcher` with each answer the API gives from now on, before the caller sees it; returns
 * the way to stop. A signed-in page's idle check watches (src/islands/care/idle.ts; review TB-R18).
 */
export function watchAnswers(watcher: (answer: Answered) => void): () => void {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

/** Calls the API. Never throws: a dropped connection is `{ ok: false, status: 0, code: 'network' }`. */
export async function api<T = unknown>(method: Method, path: string, body?: Readonly<Record<string, unknown>>, fetcher: typeof fetch = fetch): Promise<ApiAnswer<T>> {
  const write = method !== 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (write) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetcher(`${API_BASE}${path}`, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      ...(write ? { body: JSON.stringify(body ?? {}) } : {}),
    });
  } catch {
    return { ok: false, status: 0, error: { code: 'network' } };
  }
  for (const watcher of watchers) watcher({ method, path, status: response.status });
  let text = '';
  try {
    text = await response.text();
  } catch {
    return { ok: false, status: 0, error: { code: 'network' } };
  }
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : undefined;
  } catch {
    parsed = undefined;
  }
  if (response.ok) {
    // 202 and 204 have no body; any other success must be JSON (5.1).
    if (parsed === undefined && response.status !== 202 && response.status !== 204) return { ok: false, status: response.status, error: { code: 'bad_answer' } };
    return { ok: true, status: response.status, data: parsed as T };
  }
  const error = errorOf(parsed) ?? { code: response.status >= 500 ? 'unavailable' : 'unknown' };
  const retry = Number(response.headers.get('Retry-After'));
  return { ok: false, status: response.status, error, ...(Number.isFinite(retry) && retry > 0 ? { retryAfter: retry } : {}) };
}
