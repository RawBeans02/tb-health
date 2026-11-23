// PIN rules and the PIN hash (MY-CARE-PLAN T2; the lead's call 1, 23 Nov 2026).
// The hash: an HMAC of the PIN under PIN_PEPPER, a Worker secret never in D1 or its backups,
// then scrypt. Each stored hash carries the scrypt cost it was made with, and a PIN is always
// checked with that cost, so the cost can change without breaking older hashes. The account
// library calls hash() and verify() through its emailAndPassword.password option (accounts.ts).
// scrypt is node:crypto's (nodejs_compat): the only Node API in worker/.
import { scrypt, timingSafeEqual } from 'node:crypto';
import { base64url, fromBase64url, hmacBytes } from './crypto.ts';

export const isPin = (value: unknown): value is string => typeof value === 'string' && /^\d{6}$/.test(value);

/** Keypad shapes and pairs beyond the patterns in commonPin. A starting list, for review. */
const KNOWN = new Set(['112233', '123321', '147258', '159357', '159753', '258369', '369258', '456123', '789456', '852456']);

/**
 * Refused at sign-up and at a PIN reset (T2): one digit six times (000000), a run up or down,
 * wrapping past 9 (123456, 654321, 890123), a pair or three digits repeated (121212, 123123),
 * and the list above.
 */
export function commonPin(pin: string): boolean {
  if (/^(\d)\1{5}$/.test(pin) || /^(\d\d)\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin)) return true;
  const digits = [...pin].map(Number);
  const steps = digits.slice(1).map((digit, i) => (digit - (digits[i] ?? 0) + 10) % 10);
  if (steps.every((step) => step === 1) || steps.every((step) => step === 9)) return true;
  return KNOWN.has(pin);
}

interface Cost {
  N: number;
  r: number;
  p: number;
  /** Key length in bytes. */
  dkLen: number;
}

/**
 * The two costs the PIN_COST setting names (the lead's call 1):
 * - alpha: N=1024, r=8, p=1, measured at about 6 ms of CPU a log-in end to end
 *   (docs/MY-CARE-SPIKE.md). It holds up because of the pepper (T2), and only made-up data.
 * - library: the account library's default, N=16384, r=16, p=1, for Workers Paid. Production
 *   refuses anything else (env.ts).
 */
export const PIN_COSTS = {
  alpha: { N: 1024, r: 8, p: 1, dkLen: 32 },
  library: { N: 16384, r: 16, p: 1, dkLen: 64 },
} as const satisfies Record<string, Cost>;
export type PinCost = keyof typeof PIN_COSTS;
export const isPinCost = (value: unknown): value is PinCost => value === 'alpha' || value === 'library';

/** The format's tag, so a later format can sit beside this one. */
const TAG = 's1';
const SALT_BYTES = 16;

/** A stored hash: s1$N$r$p$salt$key, salt and key in base64url. */
const show = (cost: Cost, salt: Uint8Array, key: Uint8Array): string => [TAG, cost.N, cost.r, cost.p, base64url(salt), base64url(key)].join('$');

/** A stored hash back to its parts, or null if it isn't one of ours or its cost is out of bounds. */
function read(stored: string): { cost: Cost; salt: Uint8Array; key: Uint8Array } | null {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== TAG) return null;
  const [N, r, p] = parts.slice(1, 4).map(Number) as [number, number, number];
  const salt = fromBase64url(parts[4] ?? '');
  const key = fromBase64url(parts[5] ?? '');
  // Bounds, so a damaged row can't make scrypt ask for more than library's 32 MB (128 × N × r);
  // a Worker has 128 MB in all.
  const sane = Number.isInteger(N) && N >= 1024 && N <= 16384 && (N & (N - 1)) === 0 && Number.isInteger(r) && r >= 1 && r <= 16 && Number.isInteger(p) && p >= 1 && p <= 4;
  if (!sane || !salt || salt.length !== SALT_BYTES || !key || key.length < 16 || key.length > 64) return null;
  return { cost: { N, r, p, dkLen: key.length }, salt, key };
}

/** The pepper step (T2): the PIN's HMAC under PIN_PEPPER, as text, so scrypt never sees the PIN. */
async function peppered(pepper: string, pin: string): Promise<string> {
  return base64url(await hmacBytes(pepper, `pin:${pin}`));
}

function scryptKey(input: string, salt: Uint8Array, cost: Cost): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    scrypt(input, salt, cost.dkLen, { N: cost.N, r: cost.r, p: cost.p, maxmem: 256 * cost.N * cost.r }, (error, key) =>
      error ? reject(error) : resolve(new Uint8Array(key.buffer, key.byteOffset, key.byteLength)),
    );
  });
}

export interface PinHasher {
  /** A new stored hash of a PIN, at the configured cost. */
  hash(pin: string): Promise<string>;
  /** Whether a PIN matches a stored hash, at the stored hash's own cost. False for anything that isn't one of ours. */
  verify(stored: string, pin: string): Promise<boolean>;
  /**
   * A well-formed stored hash that no PIN matches, at the configured cost, made without
   * hashing anything. A log-in for a number with no account verifies against it, so it costs
   * exactly what a wrong PIN costs (T20), the first time in an isolate as every time after.
   */
  dummy(): string;
}

export function pinHasher(pepper: string, costName: PinCost): PinHasher {
  const cost = PIN_COSTS[costName];
  return {
    async hash(pin) {
      const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
      return show(cost, salt, await scryptKey(await peppered(pepper, pin), salt, cost));
    },
    async verify(stored, pin) {
      const parts = read(stored);
      if (!parts) return false;
      const key = await scryptKey(await peppered(pepper, pin), parts.salt, parts.cost);
      return key.length === parts.key.length && timingSafeEqual(key, parts.key);
    },
    dummy() {
      return show(cost, crypto.getRandomValues(new Uint8Array(SALT_BYTES)), crypto.getRandomValues(new Uint8Array(cost.dkLen)));
    },
  };
}
