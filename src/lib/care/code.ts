// A patient's one-time code in a scanned QR (MY-CARE-PLAN 6.3, T7; phase D, D11; DB29). The QR
// holds only the code as shown, TBPH-XXXX-XXXX (P:834), so a scan is accepted only in exactly
// that form: a URL, other text, lower case or spaces are not ours (W53), and the camera stays on.
// A typed code is looser and is the server's to read (worker/crypto.ts readCode).
// tests/unit/care-code.test.ts ties the alphabet and length to worker/crypto.ts.

/** worker/crypto.ts CODE_ALPHABET and CODE_LENGTH: 8 characters, without 0, 1, I, L, O and U. */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 8;

const SCANNED = new RegExp(`^TBPH-[${CODE_ALPHABET}]{${CODE_LENGTH / 2}}-[${CODE_ALPHABET}]{${CODE_LENGTH / 2}}$`);

/** How long a patient's one-time code lasts (worker/db/sharing.ts PATIENT_CODE_LIFE; DB8). */
export const CODE_LIFE_MS = 10 * 60_000;

/** The code a QR holds, or null when it isn't one of ours. */
export const scannedCode = (text: unknown): string | null => (typeof text === 'string' && SCANNED.test(text) ? text : null);
