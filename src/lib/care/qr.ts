// A patient's sharing code as a QR (MY-CARE-PLAN 6.3; phase D, D11; DQ1: the qr package, pinned).
// The QR holds only the code as shown, TBPH-XXXX-XXXX, never a URL (P:834). It is drawn as one
// SVG path that Preact sets as an attribute, never as markup. The encoder loads only when a QR
// sheet opens, so the page's first load doesn't carry it.

/** A matrix of dark (true) and light modules, row by row. */
export type Matrix = readonly (readonly boolean[])[];

/** One path for the dark modules: a rectangle for each run of them in a row, in module units. */
export function qrPath(matrix: Matrix): string {
  let d = '';
  matrix.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      if (!row[x]) {
        x += 1;
        continue;
      }
      let end = x;
      while (end < row.length && row[end]) end += 1;
      d += `M${x} ${y}h${end - x}v1h${x - end}z`;
      x = end;
    }
  });
  return d;
}

/** The quiet zone around the code, in modules (the design's viewBox, MC:280). */
export const QUIET = 3;

/** The SVG viewBox for a matrix with its quiet zone. */
export const qrViewBox = (matrix: Matrix): string => `${-QUIET} ${-QUIET} ${matrix.length + 2 * QUIET} ${matrix.length + 2 * QUIET}`;

/** The code's matrix without its quiet zone, from the encoder loaded on first use. */
export async function qrMatrix(code: string): Promise<Matrix> {
  const { default: encodeQR } = await import('qr');
  // The library always adds a quiet zone; its own advice for the bare matrix is a border of 1,
  // sliced off. The drawing adds QUIET modules back through the viewBox.
  return encodeQR(code, 'raw', { ecc: 'medium', border: 1 })
    .slice(1, -1)
    .map((row) => row.slice(1, -1));
}
