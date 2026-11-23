// My care's browser side (the plan's C7): the phone number as typed, what a refused log-in shows,
// and the API wrapper's rules (MY-CARE-PLAN 5.1, P:654): JSON bodies, {} when a write has no
// input, the browser's own cookie and Origin, and an error code from any answer.
import { describe, expect, it } from 'vitest';
import { account } from '../../src/content/account.ts';
import { api, API_BASE, errorOf } from '../../src/lib/care/api.ts';
import { readFileSync } from 'node:fs';
import { HANDLERS, INACTIVE_MONTHS, LIMITS } from '../../src/lib/care/limits.ts';
import { RETENTION } from '../../worker/retention.ts';
import { lockedMinutes, loginError } from '../../src/lib/care/login.ts';
import { isSixDigits, sixDigits, toE164 } from '../../src/lib/care/phone.ts';

describe('the mobile number as typed (Account.dc.html:191-196; worker/validate.ts:9)', () => {
  it('takes 11 digits starting 09, however they are spaced, as +639…', () => {
    for (const typed of ['09171234567', '0917 123 4567', '0917-123-4567', ' 0917 1234567 ']) expect(toE164(typed), typed).toBe('+639171234567');
  });

  it('refuses anything else, for ePhone', () => {
    for (const typed of ['', '9171234567', '0917123456', '091712345678', '08171234567', '+639171234567', '639171234567', '02 8123 4567']) expect(toE164(typed), typed).toBeNull();
  });

  it('keeps a PIN or code to six digits as it is typed', () => {
    expect(sixDigits('12 34-5678')).toBe('123456');
    expect(isSixDigits('123456')).toBe(true);
    for (const value of ['12345', '1234567', '12345a', '']) expect(isSixDigits(value), value).toBe(false);
  });
});

describe('what a refused log-in shows (worker/routes/auth.ts postLogin; W19 to W21, W30)', () => {
  it('maps each answer to a key the dictionary has, and the field to mark', () => {
    const cases = [
      [422, { code: 'validation', fields: { phone: 'invalid' } }, 'ePhone', ['phone']],
      [422, { code: 'validation', fields: { pin: 'required' } }, 'ePin', ['pin']],
      [422, { code: 'validation', fields: { code: 'invalid' } }, 'eOtp', ['code']],
      [422, { code: 'validation', fields: { pin: 'invalid', phone: 'invalid' } }, 'ePhone', ['phone']],
      [401, { code: 'invalid_login' }, 'eLogin', []],
      [401, { code: 'code_needed' }, 'eCodeNeeded', ['code']],
      [429, { code: 'locked' }, 'eLocked', []],
      [503, { code: 'paused' }, 'eUnavailable', []],
      [500, { code: 'internal' }, 'eUnavailable', []],
      [0, { code: 'network' }, 'eOffline', []],
      [418, { code: 'unknown' }, 'eUnavailable', []],
    ] as const;
    for (const [status, error, key, fields] of cases) {
      expect(loginError(status, error), `${status} ${error.code}`).toEqual({ key, fields });
      expect(account, key).toHaveProperty(key);
    }
  });

  it('turns Retry-After seconds into whole minutes, at least one', () => {
    expect(lockedMinutes(1)).toBe(1);
    expect(lockedMinutes(900)).toBe(15);
    expect(lockedMinutes(901)).toBe(16);
    expect(lockedMinutes(undefined)).toBe(1);
  });
});

describe("the text limits W5 and W27 name (the Worker's own)", () => {
  const source = ['worker/routes/care.ts', 'worker/routes/auth.ts', 'worker/routes/patients.ts'].map((file) => readFileSync(file, 'utf8')).join('\n');
  /** A handler's body (or a field check's): from its export to the next one. */
  const handler = (name: string) => {
    const at = (prefix: string) => source.indexOf(`export ${prefix}function ${name}(`);
    const start = at('async ') < 0 ? at('') : at('async ');
    const end = source.indexOf('\nexport ', start + 1);
    return start < 0 ? '' : source.slice(start, end < 0 ? undefined : end);
  };
  for (const [sheet, limits] of Object.entries(LIMITS)) {
    it(`${sheet}: ${HANDLERS[sheet as keyof typeof LIMITS]}`, () => {
      const body = handler(HANDLERS[sheet as keyof typeof LIMITS]);
      expect(body, 'handler found').not.toBe('');
      for (const [field, max] of Object.entries(limits)) expect(body, `${field} ${max}`).toMatch(new RegExp(`fields\\.(?:line|text)\\('${field}', ${max}\\b`));
    });
  }
});

describe('the API wrapper (5.1)', () => {
  /** A fetch that records each call and answers with `reply`. */
  function fake(reply: () => Response | Promise<Response>) {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetcher = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return reply();
    }) as unknown as typeof fetch;
    return { calls, fetcher };
  }
  const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

  it('sends a GET with no body, under /api/v1, with the page’s own cookie and no Origin of its own', async () => {
    const { calls, fetcher } = fake(() => json(200, { role: 'patient' }));
    expect(await api('GET', '/me', undefined, fetcher)).toEqual({ ok: true, status: 200, data: { role: 'patient' } });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${API_BASE}/me`);
    expect(calls[0].init).toMatchObject({ method: 'GET', credentials: 'same-origin', cache: 'no-store' });
    expect(calls[0].init.body).toBeUndefined();
    expect(Object.keys(calls[0].init.headers as Record<string, string>)).toEqual(['Accept']);
  });

  it('sends every write as a JSON object: {} when it has no input, DELETE included (P:654)', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'] as const) {
      const { calls, fetcher } = fake(() => new Response(null, { status: 204 }));
      expect(await api(method, '/auth/logout', undefined, fetcher), method).toEqual({ ok: true, status: 204, data: undefined });
      expect(calls[0].init.body, method).toBe('{}');
      expect(calls[0].init.headers, method).toEqual({ Accept: 'application/json', 'Content-Type': 'application/json' });
      expect(JSON.stringify(calls[0].init.headers)).not.toMatch(/origin|cookie/i);
    }
    const { calls, fetcher } = fake(() => new Response(null, { status: 202 }));
    await api('POST', '/auth/code', { phone: '+639000000001', purpose: 'login' }, fetcher);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ phone: '+639000000001', purpose: 'login' });
  });

  it("reads the API's error, its fields and 429's Retry-After", async () => {
    const locked = fake(() => json(429, { error: { code: 'locked' } }, { 'Retry-After': '900' }));
    expect(await api('POST', '/auth/login', {}, locked.fetcher)).toEqual({ ok: false, status: 429, error: { code: 'locked' }, retryAfter: 900 });
    const invalid = fake(() => json(422, { error: { code: 'validation', fields: { phone: 'invalid', pin: 7 } } }));
    expect(await api('POST', '/auth/login', {}, invalid.fetcher)).toEqual({ ok: false, status: 422, error: { code: 'validation', fields: { phone: 'invalid' } } });
  });

  it("survives an answer that isn't the API's: an HTML error page, an empty body, a dropped connection", async () => {
    const html = fake(() => new Response('<h1>Bad gateway</h1>', { status: 502 }));
    expect(await api('GET', '/me', undefined, html.fetcher)).toEqual({ ok: false, status: 502, error: { code: 'unavailable' } });
    const empty = fake(() => new Response('', { status: 404 }));
    expect(await api('GET', '/me', undefined, empty.fetcher)).toEqual({ ok: false, status: 404, error: { code: 'unknown' } });
    const page = fake(() => new Response('<!doctype html>', { status: 200 }));
    expect(await api('GET', '/me', undefined, page.fetcher)).toEqual({ ok: false, status: 200, error: { code: 'bad_answer' } });
    const dropped = fake(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(await api('GET', '/me', undefined, dropped.fetcher)).toEqual({ ok: false, status: 0, error: { code: 'network' } });
  });

  it('errorOf takes only the API’s shape', () => {
    expect(errorOf({ error: { code: 'x' } })).toEqual({ code: 'x' });
    for (const body of [null, undefined, 'x', [], {}, { error: 'x' }, { error: { code: 1 } }]) expect(errorOf(body), JSON.stringify(body)).toBeNull();
  });
});

describe("W65's months (MC9): the retention job's inactive period", () => {
  it('match RETENTION.inactiveMs in worker/retention.ts, in whole months', () => {
    const month = (365.25 / 12) * 24 * 60 * 60 * 1000;
    expect(Math.round(RETENTION.inactiveMs / month)).toBe(INACTIVE_MONTHS);
  });
});
