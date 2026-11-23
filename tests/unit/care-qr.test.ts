// A sharing code as a QR (src/lib/care/qr.ts; phase D's D11, DQ1): the path drawn from the
// library's matrix, and a code that reads back through the same library's decoder.
import decodeQR from 'qr/decode.js';
import { describe, expect, it } from 'vitest';
import { QUIET, qrMatrix, qrPath, qrViewBox, type Matrix } from '../../src/lib/care/qr.ts';

/** The matrix as an RGBA image: `scale` pixels a module, a 4-module light border. */
function pixels(matrix: Matrix, scale = 4) {
  const size = (matrix.length + 8) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let dy = 0; dy < scale; dy += 1)
        for (let dx = 0; dx < scale; dx += 1) {
          const at = (((y + 4) * scale + dy) * size + (x + 4) * scale + dx) * 4;
          data[at] = data[at + 1] = data[at + 2] = 0;
        }
    }),
  );
  return { width: size, height: size, data };
}

describe('the QR path', () => {
  it('draws each run of dark modules in a row as one rectangle', () => {
    expect(qrPath([[true, true, false, true], [false, false, false, false], [false, true, true, true]])).toBe('M0 0h2v1h-2zM3 0h1v1h-1zM1 2h3v1h-3z');
    expect(qrPath([[false]])).toBe('');
    expect(qrViewBox([[true], [true]].map((r) => [...r, true]))).toBe(`${-QUIET} ${-QUIET} ${2 + 2 * QUIET} ${2 + 2 * QUIET}`);
  });

  it('encodes a code as the bare text, which the decoder reads back (P:834)', async () => {
    const matrix = await qrMatrix('TBPH-K7QM-3XRA');
    // Version 1 (21 modules) holds it in the alphanumeric mode at medium error correction.
    expect(matrix.length).toBe(21);
    expect(matrix.every((row) => row.length === 21)).toBe(true);
    expect(decodeQR(pixels(matrix))).toBe('TBPH-K7QM-3XRA');
  });
});
