// The scanner's code filter (src/lib/care/code.ts; phase D's D11, DB29, T7): only our format.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CODE_ALPHABET, CODE_LENGTH, CODE_LIFE_MS, scannedCode } from '../../src/lib/care/code.ts';

describe('a scanned code (DB29)', () => {
  it("uses the Worker's alphabet and length (worker/crypto.ts)", () => {
    const crypto = readFileSync('worker/crypto.ts', 'utf8');
    expect(crypto).toContain(`export const CODE_ALPHABET = '${CODE_ALPHABET}';`);
    expect(crypto).toContain(`export const CODE_LENGTH = ${CODE_LENGTH};`);
  });

  it("lasts as long as the Worker's patient codes do (worker/db/sharing.ts; DB8)", () => {
    const sharing = readFileSync('worker/db/sharing.ts', 'utf8');
    expect(sharing).toContain(`export const PATIENT_CODE_LIFE = ${CODE_LIFE_MS / 60_000} * MINUTE;`);
  });

  it('takes exactly TBPH-XXXX-XXXX, and nothing else', () => {
    expect(scannedCode('TBPH-K7QM-3XRA')).toBe('TBPH-K7QM-3XRA');
    for (const text of [
      'tbph-k7qm-3xra',
      'TBPH K7QM 3XRA',
      'TBPHK7QM3XRA',
      'K7QM3XRA',
      ' TBPH-K7QM-3XRA',
      'TBPH-K7QM-3XRA\n',
      'TBPH-K7QM-3XRA\u0000',
      'TBPH-K7QM-3XR0',
      'TBPH-K7QM-3XRI',
      'TBPH-K7QM-3XRAB',
      'https://example.com/TBPH-K7QM-3XRA',
      'TBPH-K7QM-3XRA'.repeat(100),
      '',
      null,
      42,
    ]) {
      expect(scannedCode(text), JSON.stringify(text)).toBeNull();
    }
  });
});
