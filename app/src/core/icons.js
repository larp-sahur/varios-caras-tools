'use strict';
// Reconhece ícones de moedas numa grade (Ritual) por correlação de cor mascarada pelo alfa do ícone.
const N = 20;
/** Reamostra por média de área: src RGBA/BGRA -> N×N×4 */
function resize(px, W, H, x0, y0, w, h, n = N) {
  const out = new Float32Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const ax = Math.max(0, Math.floor(x0 + i * w / n)), bx = Math.min(W, Math.max(ax + 1, Math.ceil(x0 + (i + 1) * w / n)));
    const ay = Math.max(0, Math.floor(y0 + j * h / n)), by = Math.min(H, Math.max(ay + 1, Math.ceil(y0 + (j + 1) * h / n)));
    let r = 0, g = 0, b = 0, a = 0, c = 0;
    for (let y = ay; y < by; y++) for (let x = ax; x < bx; x++) { const k = (y * W + x) * 4, al = px[k + 3] / 255; r += px[k] * al; g += px[k + 1] * al; b += px[k + 2] * al; a += al; c++; }
    const o = (j * n + i) * 4; if (a > 0) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; } out[o + 3] = c ? a / c : 0;
  }
  return out;
}
/** O canto superior esquerdo leva o número da pilha: fica fora da comparação. */
const usable = (i, j) => !(j < N * 0.36 && i < N * 0.55);
function template(px, W, H, id) {
  const t = resize(px, W, H, 0, 0, W, H); const idx = [], w = []; let mean = 0, sw = 0; const v = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 4, a = t[o + 3]; if (a < 0.6 || !usable(i, j)) continue; for (let c = 0; c < 3; c++) { idx.push(o + c); w.push(a); v.push(t[o + c]); mean += t[o + c] * a; sw += a; } }
  if (idx.length < 90) return null; mean /= sw; let sd = 0; for (let k = 0; k < v.length; k++) { v[k] -= mean; sd += w[k] * v[k] ** 2; }
  return { id, idx, w, v, sd: Math.sqrt(sd), cover: idx.length / (N * N * 3) };
}
function ncc(cell, t) {
  let m = 0, sw = 0; const { idx, w, v } = t; for (let k = 0; k < idx.length; k++) { m += cell[idx[k]] * w[k]; sw += w[k]; } m /= sw;
  let s = 0, q = 0; for (let k = 0; k < idx.length; k++) { const d = cell[idx[k]] - m; s += w[k] * d * v[k]; q += w[k] * d * d; }
  return q > 0 ? s / (Math.sqrt(q) * t.sd + 1e-6) : 0;
}
function busy(cell) { let m = 0, n = 0, q = 0; for (let k = 0; k < cell.length; k += 4) { const l = (cell[k] + cell[k + 1] + cell[k + 2]) / 3; m += l; q += l * l; n++; } m /= n; return Math.sqrt(q / n - m * m); }
/** img: {data RGBA, width, height}; devolve células reconhecidas. */
function scanGrid(img, cols, rows, templates, min = 0.72) {
  const out = [], cw = img.width / cols, ch = img.height / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const base = resize(img.data, img.width, img.height, c * cw, r * ch, cw, ch); if (busy(base) < 9) continue;
    const variants = [base]; const d = 0.05; // pequenas folgas de alinhamento
    for (const [dx, dy, z] of [[0, 0, d], [d, 0, 0], [-d, 0, 0], [0, d, 0], [0, -d, 0], [0, 0, -d]]) variants.push(resize(img.data, img.width, img.height, (c + dx + z) * cw, (r + dy + z) * ch, cw * (1 - 2 * z), ch * (1 - 2 * z)));
    let best = null, second = 0;
    const first = templates.map(t => [ncc(base, t), t]).sort((a, b) => b[0] - a[0]).slice(0, 12);
    for (const [, t] of first) { const s = Math.max(...variants.map(v => ncc(v, t))); if (!best || s > best.s) { second = best ? best.s : 0; best = { s, t }; } else second = Math.max(second, s); }
    if (best && best.s >= min) out.push({ col: c, row: r, id: best.t.id, score: best.s, sure: best.s - second > 0.04 && best.s > 0.8 });
  }
  return out;
}
module.exports = { template, scanGrid, resize, ncc, N };
