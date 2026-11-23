// PIN hashers the spike measures against the free plan's 10 ms of CPU a request
// (MY-CARE-PLAN 2.3, T2, section 10's stop rule). The routes use the one PIN_HASH names;
// /api/v1/_spike/hash times any of them. A stored value says which hasher made it, so verify
// always takes the right path.
//
// library-scrypt          Better Auth's own default, unchanged: scrypt N=16384, r=16, p=1,
//                         64 bytes. Under the workerd export condition it is node:crypto's.
// pepper-library-scrypt   The plan's design: an HMAC of the PIN under PIN_PEPPER, then the
//                         library's default hash of that.
// pepper-scrypt-<N>       The pepper, then node:crypto scrypt with a smaller N, r=8, p=1.
// pepper-pbkdf2-<n>       The pepper, then PBKDF2-SHA-256 (WebCrypto) with n iterations.
// pepper-hmac             The pepper alone: HMAC-SHA-256 over a per-PIN salt and the PIN.
import { Buffer } from 'node:buffer';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { hashPassword, verifyPassword } from 'better-auth/crypto';

export interface PinHasher {
  id: string;
  hash(pin: string): Promise<string>;
  verify(stored: string, pin: string): Promise<boolean>;
}

const encoder = new TextEncoder();
const b64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');
const unb64 = (text: string): Uint8Array => new Uint8Array(Buffer.from(text, 'base64url'));
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && timingSafeEqual(a, b);

const keys = new Map<string, Promise<CryptoKey>>();
function hmacKey(secret: string): Promise<CryptoKey> {
  let key = keys.get(secret);
  if (!key) {
    key = crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    keys.set(secret, key);
  }
  return key;
}

export async function hmac(secret: string, data: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(data)));
}

/** The pepper step (T2): PIN_PEPPER is a Worker secret, never in D1 or its backups. */
const peppered = async (pepper: string, pin: string): Promise<string> => b64(await hmac(pepper, `pin:${pin}`));

function scryptBytes(input: string, salt: Uint8Array, N: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    scrypt(input, salt, 32, { N, r: 8, p: 1, maxmem: 256 * N * 8 }, (error, key) => (error ? reject(error) : resolve(new Uint8Array(key))));
  });
}

async function pbkdf2Bytes(input: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(input), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

const salt = (): Uint8Array => new Uint8Array(randomBytes(16));

/** Checks a stored value against a PIN, whichever hasher made it. */
export async function verifyStored(stored: string, pin: string, pepper: string): Promise<boolean> {
  const parts = stored.split('$');
  switch (parts[0]) {
    case 'pl':
      return verifyPassword({ hash: parts.slice(1).join('$'), password: await peppered(pepper, pin) });
    case 'scrypt': {
      const [, n, s, dk] = parts;
      return same(await scryptBytes(await peppered(pepper, pin), unb64(s ?? ''), Number(n)), unb64(dk ?? ''));
    }
    case 'pbkdf2': {
      const [, n, s, dk] = parts;
      return same(await pbkdf2Bytes(await peppered(pepper, pin), unb64(s ?? ''), Number(n)), unb64(dk ?? ''));
    }
    case 'hmac': {
      const [, s, mac] = parts;
      return same(await hmac(pepper, `pin:${s}:${pin}`), unb64(mac ?? ''));
    }
    default:
      // The library's own format, salt:key in hex.
      return verifyPassword({ hash: stored, password: pin });
  }
}

export const HASHERS = [
  'library-scrypt',
  'pepper-library-scrypt',
  'pepper-scrypt-1024',
  'pepper-scrypt-4096',
  'pepper-pbkdf2-1000',
  'pepper-pbkdf2-10000',
  'pepper-pbkdf2-100000',
  'pepper-hmac',
] as const;

export function hasherFor(id: string, pepper: string): PinHasher {
  const verify = (stored: string, pin: string) => verifyStored(stored, pin, pepper);
  if (id === 'library-scrypt') return { id, verify, hash: (pin) => hashPassword(pin) };
  if (id === 'pepper-library-scrypt') return { id, verify, hash: async (pin) => `pl$${await hashPassword(await peppered(pepper, pin))}` };
  if (id === 'pepper-hmac') {
    return {
      id,
      verify,
      hash: async (pin) => {
        const s = b64(salt());
        return `hmac$${s}$${b64(await hmac(pepper, `pin:${s}:${pin}`))}`;
      },
    };
  }
  const scryptN = /^pepper-scrypt-(\d+)$/.exec(id);
  if (scryptN) {
    const N = Number(scryptN[1]);
    return {
      id,
      verify,
      hash: async (pin) => {
        const s = salt();
        return `scrypt$${N}$${b64(s)}$${b64(await scryptBytes(await peppered(pepper, pin), s, N))}`;
      },
    };
  }
  const pbkdf2N = /^pepper-pbkdf2-(\d+)$/.exec(id);
  if (pbkdf2N) {
    const n = Number(pbkdf2N[1]);
    return {
      id,
      verify,
      hash: async (pin) => {
        const s = salt();
        return `pbkdf2$${n}$${b64(s)}$${b64(await pbkdf2Bytes(await peppered(pepper, pin), s, n))}`;
      },
    };
  }
  throw new Error(`unknown PIN hasher ${id}`);
}

const dummies = new Map<string, Promise<string>>();
/**
 * A stored value to verify against when the number has no account, so a log-in for an unknown
 * number costs what a wrong PIN costs (T20). Made once per isolate and hasher.
 */
export function dummyFor(hasher: PinHasher): Promise<string> {
  let stored = dummies.get(hasher.id);
  if (!stored) {
    stored = hasher.hash('000000');
    dummies.set(hasher.id, stored);
  }
  return stored;
}
