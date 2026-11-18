/* TB PH: a very small QR code maker for the "show my code" sheet (design v3).
   Version 1, error correction L, byte mode, mask 0: up to 17 ASCII characters, 21 by 21 modules.
   Enough for a health worker's code. The production build should use a maintained QR library.
   TBPH_QR.matrix(text) returns rows of booleans, or null when the text is too long.
   TBPH_QR.path(text) returns an SVG path for a viewBox of "-3 -3 27 27" (three quiet modules on every side). */
(function () {
  'use strict';
  function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; }
  function matrix(text) {
    var s = String(text || ''), bytes = [], i, j;
    for (i = 0; i < s.length; i++) { var c = s.charCodeAt(i); if (c > 255) return null; bytes.push(c); }
    if (!bytes.length || bytes.length > 17) return null;
    var bits = [];
    function put(v, n) { for (var k = n - 1; k >= 0; k--) bits.push((v >>> k) & 1); }
    put(4, 4); put(bytes.length, 8); bytes.forEach(function (b) { put(b, 8); });
    var cap = 19 * 8; put(0, Math.min(4, cap - bits.length));
    while (bits.length % 8) bits.push(0);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var data = [];
    for (i = 0; i < bits.length; i += 8) { var v = 0; for (j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; data.push(v); }
    // Reed-Solomon: 7 error-correction codewords
    var deg = 7, div = [], root = 1, ec = [];
    for (i = 0; i < deg - 1; i++) div.push(0); div.push(1);
    for (i = 0; i < deg; i++) { for (j = 0; j < deg; j++) { div[j] = mul(div[j], root); if (j + 1 < deg) div[j] ^= div[j + 1]; } root = mul(root, 2); }
    for (i = 0; i < deg; i++) ec.push(0);
    data.forEach(function (b) { var f = b ^ ec.shift(); ec.push(0); for (var k = 0; k < deg; k++) ec[k] ^= mul(div[k], f); });
    var all = data.concat(ec);
    var N = 21, M = [], F = [], x, y;
    for (y = 0; y < N; y++) { M.push([]); F.push([]); for (x = 0; x < N; x++) { M[y].push(false); F[y].push(false); } }
    function set(px, py, on) { M[py][px] = on; F[py][px] = true; }
    for (i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), fx = cx + dx, fy = cy + dy;
        if (fx >= 0 && fx < N && fy >= 0 && fy < N) set(fx, fy, d !== 2 && d !== 4);
      }
    }
    finder(3, 3); finder(N - 4, 3); finder(3, N - 4);
    // format bits: level L, mask 0
    var fd = 1 << 3, rem = fd;
    for (i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    var fb = ((fd << 10) | rem) ^ 0x5412;
    function bit(k) { return ((fb >>> k) & 1) !== 0; }
    for (i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (i = 0; i < 8; i++) set(N - 1 - i, 8, bit(i));
    for (i = 8; i < 15; i++) set(8, N - 15 + i, bit(i));
    set(8, N - 8, true);
    var k = 0;
    for (var right = N - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < N; vert++) for (j = 0; j < 2; j++) {
        x = right - j; y = ((right + 1) & 2) === 0 ? N - 1 - vert : vert;
        if (!F[y][x] && k < all.length * 8) { M[y][x] = ((all[k >>> 3] >>> (7 - (k & 7))) & 1) !== 0; k++; }
      }
    }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) if (!F[y][x] && (x + y) % 2 === 0) M[y][x] = !M[y][x];
    return M;
  }
  function path(text) {
    var M = matrix(text); if (!M) return '';
    var d = '';
    for (var y = 0; y < M.length; y++) for (var x = 0; x < M.length; x++) if (M[y][x]) d += 'M' + x + ' ' + y + 'h1v1h-1z';
    return d;
  }
  window.TBPH_QR = { matrix: matrix, path: path };
})();
