// Random ids, codes and HMACs (MY-CARE-PLAN 3.1, T6), on the web platform's crypto. Only the
// PIN hash (pin.ts) needs Node's crypto, for scrypt.

export function base64url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** base64url back to bytes; null if it isn't base64url. */
export function fromBase64url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** A random id: 128 bits as text (3.1). Never a name, a number or anything about TB. */
export const randomId = (): string => base64url(crypto.getRandomValues(new Uint8Array(16)));

/**
 * Codes people type or scan: invitations, health workers' codes and patients' one-time codes
 * (T6). 8 characters from 30, without the look-alikes 0, 1, I, L, O and U: about 6.6 × 10^11.
 */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 8;
const CODE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

/** A new code. Bytes of 240 or more are skipped, so every character is equally likely. */
export function newCode(): string {
  let code = '';
  while (code.length < CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < 240 && code.length < CODE_LENGTH) code += CODE_ALPHABET.charAt(byte % CODE_ALPHABET.length);
    }
  }
  return code;
}

/** A code as people see it, and as the QR holds it: TBPH-K7QM-3XRA (6.3). */
export const showCode = (code: string): string => `TBPH-${code.slice(0, 4)}-${code.slice(4)}`;

/**
 * A typed or scanned code back to its 8 characters, or null. Case, spaces, dashes and the
 * TBPH prefix don't matter; anything else, a URL included, isn't a code (T7).
 */
export function readCode(input: unknown): string | null {
  // ASCII letters, digits, spaces and dashes only, checked before anything changes it: no
  // tabs, line breaks or control characters (T7), and no letter whose upper case is another
  // letter's ('ß' would become 'SS') (data-A5).
  if (typeof input !== 'string' || input.length > 40 || !/^[A-Za-z0-9 -]*$/.test(input)) return null;
  const bare = input.toUpperCase().replace(/[ -]/g, '');
  const code = bare.length === CODE_LENGTH + 4 && bare.startsWith('TBPH') ? bare.slice(4) : bare;
  return CODE.test(code) ? code : null;
}

/**
 * The admin's one-time setup secret (review TB-R3): 32 characters from CODE_ALPHABET, about 157
 * bits. scripts/care-seed-admin.mjs makes it and shows it in fours. Only its SHA-256 is stored.
 */
export const SETUP_LENGTH = 32;
const SETUP = new RegExp(`^[${CODE_ALPHABET}]{${SETUP_LENGTH}}$`);

/** A typed setup secret back to its 32 characters, or null: case, spaces and dashes don't matter. */
export function readSetupSecret(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 80 || !/^[A-Za-z0-9 -]*$/.test(input)) return null;
  const bare = input.toUpperCase().replace(/[ -]/g, '');
  return SETUP.test(bare) ? bare : null;
}

/** SHA-256 in hex. Only for a secret too long to guess, which needs no key: the setup secret. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// The imported key, kept for the isolate's later requests. The key is kept, never the promise
// of one: on workerd, a promise made in one request and awaited in another can hang
// (docs/MY-CARE-SPIKE.md). Two first requests at once each import it, which is harmless.
const keys = new Map<string, CryptoKey>();

async function hmacKey(secret: string): Promise<CryptoKey> {
  const kept = keys.get(secret);
  if (kept) return kept;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  keys.set(secret, key);
  return key;
}

/** HMAC-SHA-256 of some text under a Worker secret, as bytes. */
export async function hmacBytes(secret: string, text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), new TextEncoder().encode(text)));
}

/** What D1 keeps instead of a code or a phone number. */
export type HmacPurpose = 'phone' | 'invite' | 'patient_code' | 'sms_code';

/**
 * HMAC-SHA-256 under a Worker secret, as text. The purpose is part of the input, so the same
 * value hashed for two purposes gives two unrelated results.
 */
export async function hmac(secret: string, purpose: HmacPurpose, value: string): Promise<string> {
  return base64url(await hmacBytes(secret, `${purpose}:${value}`));
}
