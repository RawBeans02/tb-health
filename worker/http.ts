// The API's answers and request checks (MY-CARE-PLAN 5.1). Every answer sets its own headers,
// because _headers doesn't reach a Worker's responses [S10]. Errors are codes, never copy: the
// page shows the words, in the person's language, and keeps what they typed.

const API_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  // The site's own value (src/lib/headers.ts).
  'Strict-Transport-Security': 'max-age=31536000',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/** Writes carry a JSON object under 16 KB (5.1). */
export const MAX_BODY = 16 * 1024;

export interface Extra {
  /** Set-Cookie values, from the account library only. */
  cookies?: readonly string[];
  headers?: Readonly<Record<string, string>>;
}

function answer(status: number, body: string | null, extra: Extra): Response {
  const headers = new Headers({ ...API_HEADERS, ...extra.headers });
  if (body !== null) headers.set('Content-Type', 'application/json; charset=utf-8');
  for (const cookie of extra.cookies ?? []) headers.append('Set-Cookie', cookie);
  return new Response(body, { status, headers });
}

export const json = (status: number, body: unknown, extra: Extra = {}): Response => answer(status, JSON.stringify(body), extra);

/** 204, or 202 for a code request (5.3): no body. */
export const empty = (status: 202 | 204 = 204, extra: Extra = {}): Response => answer(status, null, extra);

/** `{"error": {"code": …, "fields": {…}}}` (5.1). */
export function fail(status: number, code: string, fields?: Readonly<Record<string, string>>, extra: Extra = {}): Response {
  return json(status, { error: fields ? { code, fields } : { code } }, extra);
}

/** Thrown by a handler or a check to answer with an error; the router turns it into fail(). */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields?: Readonly<Record<string, string>>,
    readonly headers?: Readonly<Record<string, string>>,
  ) {
    super(code);
  }
}

/**
 * Writes need our own origin (5.1, T8): Origin must equal the site's, and Sec-Fetch-Site, when
 * the browser sends it, must be same-origin. A write with no Origin is refused.
 */
export function sameOrigin(request: Request, siteOrigin: string): boolean {
  const site = request.headers.get('Sec-Fetch-Site');
  return request.headers.get('Origin') === siteOrigin && (site === null || site === 'same-origin');
}

/** The body, read no further than the limit; null if it's longer. */
async function readCapped(request: Request, limit: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * A write's JSON object (5.1): 415 unless it's sent as JSON, 413 over 16 KB (counted in bytes,
 * and read no further), 400 unless it's a JSON object in UTF-8.
 */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!/^application\/json\s*(?:;|$)/i.test(request.headers.get('Content-Type') ?? '')) throw new HttpError(415, 'media_type');
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > MAX_BODY) throw new HttpError(413, 'too_large');
  const bytes = await readCapped(request, MAX_BODY);
  if (bytes === null) throw new HttpError(413, 'too_large');
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new HttpError(400, 'bad_json');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'bad_json');
  return body as Record<string, unknown>;
}
