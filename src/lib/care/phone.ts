// A Philippine mobile number as people type it (Account.dc.html:191-196; worker/validate.ts:9).
// The design counts the digits and ignores the rest, so 0917 123 4567 and 0917-123-4567 work.

/** 09171234567 → +639171234567, the API's form. Anything else (a landline, +63…, 10 digits): null, for ePhone. */
export function toE164(typed: string): string | null {
  const digits = typed.replace(/\D/g, '');
  return /^09\d{9}$/.test(digits) ? `+63${digits.slice(1)}` : null;
}

/** A PIN or a code as it's typed: digits only, at most 6 (Account.dc.html:225). */
export const sixDigits = (typed: string): string => typed.replace(/\D/g, '').slice(0, 6);

/** Exactly six digits: a PIN or a texted code. */
export const isSixDigits = (value: string): boolean => /^\d{6}$/.test(value);
