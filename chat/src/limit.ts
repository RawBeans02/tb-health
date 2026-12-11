// The daily limit (decision V42, "Limits to start": 20 questions per visitor per day), storing no
// question text. One SQLite-backed Durable Object, `DailyLimit`, bound as DAILY_LIMIT, holds one
// table: day, visitor, count. Nothing else is stored: no question, no address, no user agent and
// no time of day. Nothing outlives its day: before each count, every row of an earlier day is
// deleted, and an alarm just after the next Manila midnight (00:01) deletes them even if no question
// comes after. (Cloudflare keeps 30 days of point-in-time history for SQLite-backed objects, which only
// code deployed into the object can restore; this code never does. See the README.)
//   day      the date in Manila (UTC+8, no daylight saving), YYYY-MM-DD
//   visitor  HMAC-SHA-256 of "<day>|<address>", hex, keyed with the VISITOR_KEY secret. The
//            address is CF-Connecting-IP; for IPv6 only its first 64 bits, so one device can't
//            step around the limit by changing the rest.
// Plain classes and local types only: the tests and the scorer import this under Node, where
// "cloudflare:workers" doesn't exist.

/** Questions per visitor per Manila day. The next one gets HTTP 429 {"status":"daily_limit"}. */
export const DAILY_QUESTIONS = 20;

/** The one instance for everything. */
export const INSTANCE_NAME = 'daily-limit';

/** VISITOR_KEY must be at least this long, or the limit isn't ready. */
export const MIN_KEY_LENGTH = 32;

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** How long after Manila midnight the clean-up alarm fires, so the day has surely turned. */
export const ALARM_DELAY_MS = 60 * 1000;

/** When a clean-up fails (Cloudflare's free quota used up, say), it is tried again this much later. */
export const RETRY_DELAY_MS = 60 * 60 * 1000;

/** The date in Manila for a moment in milliseconds: YYYY-MM-DD. */
export function manilaDay(nowMs: number): string {
  return new Date(nowMs + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

/** When the clean-up alarm for a Manila day fires: just after that day ends (16:00 UTC), in milliseconds. */
export function cleanUpTime(day: string): number {
  return Date.parse(`${day}T00:00:00Z`) + 24 * 60 * 60 * 1000 - MANILA_OFFSET_MS + ALARM_DELAY_MS;
}

/** The bucket every request without a usable address shares: never unlimited. */
export const NO_ADDRESS = 'unknown';

function ipv4(text: string): string | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  const octets = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  if (octets.some((n) => !(n >= 0 && n <= 255))) return null;
  return octets.join('.');
}

/** An IPv6 address as its eight 16-bit groups, or null when it isn't one. */
function ipv6Groups(text: string): number[] | null {
  let head = text;
  const tail: number[] = [];
  // An embedded IPv4 address in the last 32 bits, as in ::ffff:192.0.2.1.
  const lastColon = head.lastIndexOf(':');
  if (head.slice(lastColon + 1).includes('.')) {
    const v4 = ipv4(head.slice(lastColon + 1));
    if (!v4) return null;
    const [a, b, c, d] = v4.split('.').map(Number);
    tail.push((a << 8) | b, (c << 8) | d);
    head = head.slice(0, lastColon + 1);
    if (head.endsWith(':') && !head.endsWith('::')) head = head.slice(0, -1);
  }
  const halves = head.split('::');
  if (halves.length > 2) return null;
  const parse = (s: string) => (s === '' ? [] : s.split(':'));
  const left = parse(halves[0]);
  const right = halves.length === 2 ? parse(halves[1]) : [];
  const valid = (g: string) => /^[0-9a-f]{1,4}$/.test(g);
  if (![...left, ...right].every(valid)) return null;
  const known = left.length + right.length + tail.length;
  if (halves.length === 2 ? known > 7 : known !== 8) return null;
  const zeros = halves.length === 2 ? 8 - known : 0;
  return [...left.map((g) => parseInt(g, 16)), ...Array(zeros).fill(0), ...right.map((g) => parseInt(g, 16)), ...tail];
}

/**
 * The part of the address the limit counts by: an IPv4 address as it is, an IPv6 address as its
 * first 64 bits ("2001:db8:0:1::/64"), an IPv4-mapped IPv6 address as its IPv4 address, and
 * anything missing or unreadable as one shared bucket.
 */
export function addressKey(raw: string | null | undefined): string {
  if (!raw) return NO_ADDRESS;
  let text = raw.trim().toLowerCase();
  if (text.startsWith('[') && text.endsWith(']')) text = text.slice(1, -1);
  const zone = text.indexOf('%');
  if (zone >= 0) text = text.slice(0, zone);
  if (!text.includes(':')) return ipv4(text) ?? NO_ADDRESS;
  const groups = ipv6Groups(text);
  if (!groups) return NO_ADDRESS;
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    return [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff].join('.');
  }
  return `${groups.slice(0, 4).map((g) => g.toString(16)).join(':')}::/64`;
}

/** HMAC-SHA-256 of "<day>|<address key>", keyed with VISITOR_KEY, as hex. */
export async function visitorDigest(key: string, day: string, address: string): Promise<string> {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(`${day}|${address}`)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** What the Worker asks of the counter: may this visitor ask one more question today? */
export interface Counter {
  /** Counts the question and resolves true, or resolves false at the limit (and counts nothing). */
  take(day: string, visitor: string): Promise<boolean>;
}

/** The few parts of Cloudflare's types used here, declared locally (no workers-types package). */
export interface DailyLimitStub {
  fetch(input: string, init?: RequestInit): Promise<Response>;
}
export interface DailyLimitNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): DailyLimitStub;
}
interface SqlCursor {
  toArray(): Record<string, unknown>[];
}
export interface SqlStorage {
  exec(query: string, ...bindings: unknown[]): SqlCursor;
}
export interface DailyLimitState {
  storage: {
    sql: SqlStorage;
    /** One alarm per object; a new call replaces the old one. Billed as one row written. */
    setAlarm(scheduledTime: number): unknown;
  };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DIGEST = /^[0-9a-f]{64}$/;

/** The counter through the DAILY_LIMIT binding, or null when the binding is missing. */
export function bindingCounter(namespace: unknown): Counter | null {
  const ns = namespace as Partial<DailyLimitNamespace> | undefined;
  if (!ns || typeof ns.idFromName !== 'function' || typeof ns.get !== 'function') return null;
  const { idFromName, get } = ns as DailyLimitNamespace;
  return {
    async take(day, visitor) {
      const stub = get.call(ns, idFromName.call(ns, INSTANCE_NAME));
      // A new request that carries the day and the digest only: never the visitor's request.
      const res = await stub.fetch('https://daily-limit/take', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ day, visitor }),
      });
      if (!res.ok) throw new Error('daily limit unavailable');
      const data = (await res.json()) as { allowed?: unknown };
      return data.allowed === true;
    },
  };
}

/**
 * The Durable Object. One instance (INSTANCE_NAME) counts for everyone. The SQL calls are
 * synchronous and nothing awaits between them, so each count is atomic.
 */
export class DailyLimit {
  private readonly sql: SqlStorage;
  private readonly storage: DailyLimitState['storage'];
  /** The day the clean-up alarm is set for, as far as this instance knows. */
  private alarmDay: string | null = null;
  /** The clock; tests replace it. */
  now: () => number = () => Date.now();

  constructor(state: DailyLimitState, _env?: unknown) {
    this.storage = state.storage;
    this.sql = state.storage.sql;
    this.sql.exec(
      'CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, visitor TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, visitor))',
    );
  }

  /** Sets the clean-up alarm for the end of `day`, once per day per instance. */
  private async armFor(day: string): Promise<void> {
    if (this.alarmDay === day) return;
    await this.storage.setAlarm(cleanUpTime(day));
    this.alarmDay = day;
  }

  /**
   * Deletes every row of an earlier day than `day`, then counts one question if the visitor is under
   * the limit. Earlier, not "other": a request stamped a moment before midnight that arrives after
   * the first of the new day's must not delete the new day's rows.
   */
  take(day: string, visitor: string): boolean {
    this.sql.exec('DELETE FROM counts WHERE day < ?', day);
    const row = this.sql.exec('SELECT count FROM counts WHERE day = ? AND visitor = ?', day, visitor).toArray()[0];
    const count = row ? Number(row.count) : 0;
    // At the limit nothing is written, so repeated tries cost no rows.
    if (count >= DAILY_QUESTIONS) return false;
    this.sql.exec(
      'INSERT INTO counts (day, visitor, count) VALUES (?, ?, 1) ON CONFLICT (day, visitor) DO UPDATE SET count = count + 1',
      day,
      visitor,
    );
    return true;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    let data: { day?: unknown; visitor?: unknown };
    try {
      data = await request.json();
    } catch {
      return new Response(null, { status: 400 });
    }
    const { day, visitor } = data ?? {};
    // Only a day and a digest are ever stored.
    if (typeof day !== 'string' || !DAY.test(day) || typeof visitor !== 'string' || !DIGEST.test(visitor)) {
      return new Response(null, { status: 400 });
    }
    // The alarm first: if it can't be set, nothing is counted, and the Worker refuses the question.
    await this.armFor(day);
    return Response.json({ allowed: this.take(day, visitor) });
  }

  /**
   * At the end of each Manila day: deletes every earlier day's rows, so nothing outlives its day. If
   * that fails, it sets itself again an hour later, so the rows still go once writes work again,
   * even with the switch off and no question to trigger it. (If even that alarm can't be set, the
   * error stands and Cloudflare retries.)
   */
  async alarm(): Promise<void> {
    this.alarmDay = null;
    let latest: unknown;
    try {
      this.sql.exec('DELETE FROM counts WHERE day < ?', manilaDay(this.now()));
      latest = this.sql.exec('SELECT MAX(day) AS day FROM counts').toArray()[0]?.day;
    } catch {
      await this.storage.setAlarm(this.now() + RETRY_DELAY_MS);
      return;
    }
    // Rows of the new day (asked in the minute before this ran) get their own alarm.
    if (typeof latest === 'string') await this.armFor(latest);
  }
}
