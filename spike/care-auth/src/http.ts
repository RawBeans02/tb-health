// Every API answer sets its own headers, because _headers doesn't reach a Worker's responses
// (MY-CARE-PLAN 5.1, [S10]). Errors are codes, never copy.
const API_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Strict-Transport-Security': 'max-age=31536000',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export function respond(status: number, body?: unknown, cookies: string[] = [], extra: Record<string, string> = {}): Response {
  const headers = new Headers({ ...API_HEADERS, ...extra });
  if (body !== undefined) headers.set('Content-Type', 'application/json; charset=utf-8');
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers });
}

export const fail = (status: number, code: string, extra: Record<string, string> = {}): Response => respond(status, { error: { code } }, [], extra);

/**
 * Writes need our own origin (5.1, T8): Origin must equal the site's, and Sec-Fetch-Site, when
 * sent, must be same-origin. A write with no Origin is refused.
 */
export function sameOrigin(request: Request, siteOrigin: string): boolean {
  const site = request.headers.get('Sec-Fetch-Site');
  return request.headers.get('Origin') === siteOrigin && (site === null || site === 'same-origin');
}

/** JSON objects only, under 16 KB (5.1); otherwise the status and code to answer with. */
export async function readJson(request: Request): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: number; code: string }> {
  if (!(request.headers.get('Content-Type') ?? '').toLowerCase().startsWith('application/json')) return { ok: false, status: 415, code: 'media_type' };
  const text = await request.text();
  if (text.length > 16 * 1024) return { ok: false, status: 413, code: 'too_large' };
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) return { ok: true, body: body as Record<string, unknown> };
  } catch {
    // falls through to bad_json
  }
  return { ok: false, status: 400, code: 'bad_json' };
}

/**
 * The library sees only the cookie: no user agent and no IP headers reach it, so it stores
 * neither on the session row (plan 3.1's request that phase B keep them empty).
 */
export const libraryHeaders = (request: Request): Headers => new Headers({ cookie: request.headers.get('Cookie') ?? '' });
