'use strict';
// Lê a quantidade da pilha: o jogo escreve sempre no mesmo lugar da casa, na fonte Fontin, em branco com contorno preto.
// Em vez de um leitor de texto geral, compara os pontos da imagem com cada algarismo dessa fonte, no tamanho em que o jogo o desenha.
const F = require('../data/digits.json'), PX = require('zlib').inflateSync(Buffer.from(F.px, 'base64'));
const LINE = 0.05; // contorno, em letras
/** Tamanho da letra, começo e linha de base, em casas. Na aba quádrupla o número é maior em relação à casa. Medido em capturas do jogo. */
const FORM = { normal: { em: 0.318, x: 0.092, y: 0.267 }, quad: { em: 0.445, x: -0.012, y: 0.4 } };
/** Soma acumulada de cada algarismo, para desenhar em qualquer tamanho e posição por média de área. */
const SUM = Array.from({ length: 10 }, (_, d) => { const { W, H } = F, s = new Float64Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) { r += PX[d * W * H + y * W + x] / 255; s[(y + 1) * (W + 1) + x + 1] = s[y * (W + 1) + x + 1] + r; } } return s; });
const area = (s, x0, y0, x1, y1) => { const { W, H } = F, at = (x, y) => { x = Math.max(0, Math.min(W, x)); y = Math.max(0, Math.min(H, y)); const i = Math.min(W - 1, Math.floor(x)), j = Math.min(H - 1, Math.floor(y)), u = x - i, v = y - j, o = j * (W + 1) + i; return (s[o] * (1 - u) + s[o + 1] * u) * (1 - v) + (s[o + W + 1] * (1 - u) + s[o + W + 2] * u) * v; }; return at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0); };
const memo = new Map(), Q = 4; // posição em quartos de ponto
/** Algarismo com letra de `em` pontos e caneta na fração (fx, fy) do ponto: tinta por ponto, só onde há tinta ou contorno. */
function glyph(d, em, fx, fy, blur) {
  const key = `${d}|${em.toFixed(2)}|${fx}|${fy}|${blur}`; let g = memo.get(key); if (g) return g; if (memo.size > 6000) memo.clear();
  const k = F.E / em, s = SUM[d], x0 = -2, y0 = -Math.ceil(em * 0.75) - 2, x1 = Math.ceil(em * 0.62) + 3, y1 = Math.ceil(em * 0.14) + 3, w = x1 - x0, h = y1 - y0, ink = new Float32Array(w * h), rim = Math.max(1, em * LINE) * k;
  const box = (x, y, m) => { const a = F.L + (x + x0 - fx / Q) * k, b = F.B + (y + y0 - fy / Q) * k; return area(s, a - m, b - m, a + k + m, b + k + m); };
  const dx = [], dy = [], v = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = box(x, y, blur * k) / (k * k * (1 + 2 * blur) ** 2); ink[y * w + x] = a; if (a > 0.02 || box(x, y, rim) > 0.25) { dx.push(x + x0); dy.push(y + y0); v.push(a); } }
  const n = v.length, mu = v.reduce((a, b) => a + b, 0) / n; let q = 0; for (const a of v) q += (a - mu) ** 2; g = { n, dx: Int16Array.from(dx), dy: Int16Array.from(dy), v: Float32Array.from(v, a => a - mu), raw: Float32Array.from(v), sd: Math.sqrt(q) }; memo.set(key, g); return g;
}
/** Semelhança de -1 a 1 entre o algarismo e a imagem; 0 se não há branco sobre preto. `match.c`: diferença entre a tinta e o contorno. */
function match(P, d, em, x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), g = glyph(d, em, Math.min(Q - 1, Math.round((x - ix) * Q)), Math.min(Q - 1, Math.round((y - iy) * Q)), P.blur), { v, w, h } = P, t = match.t; let mu = 0, on = 0, off = 0, a = 0, b = 0;
  for (let i = 0; i < g.n; i++) { const X = ix + g.dx[i], Y = iy + g.dy[i], z = X < 0 || Y < 0 || X >= w || Y >= h ? 0 : v[Y * w + X]; t[i] = z; mu += z; const r = g.raw[i]; on += z * r; a += r; off += z * (1 - r); b += 1 - r; }
  match.c = on / a - off / b; if (match.c < 20 || on / a < 60) return 0; mu /= g.n; let s = 0, q = 0; for (let i = 0; i < g.n; i++) { const e = t[i] - mu; s += e * g.v[i]; q += e * e; } return q > 0 ? s / (Math.sqrt(q) * g.sd) : 0;
}
match.t = new Float32Array(20000); match.c = 0;
const mean = a => a.reduce((x, y) => x + y, 0) / a.length, mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];
/** Um número, com a caneta começando perto de (x + dx, y + dy). */
function one(img, { x, y, cell }, Z, blur, slack, [ax, ay]) {
  const em = cell * Z.em, m = Math.ceil(cell * (slack + 0.06) + Math.max(Math.abs(ax), Math.abs(ay))) + 2, ox = Math.floor(x) - m, oy = Math.floor(y) - m, w = Math.ceil(cell * (Z.x < 0 ? 1.3 : 1.05)) + 2 * m, h = Math.ceil(cell * (Z.y + 0.14)) + 2 * m, v = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = ox + i, Y = oy + j; if (X < 0 || Y < 0 || X >= img.width || Y >= img.height) continue; const o = (Y * img.width + X) * 4; v[j * w + i] = Math.min(img.data[o], img.data[o + 1], img.data[o + 2]); }
  const P = { v, w, h, blur }, X0 = x - ox + Z.x * cell, Y0 = y - oy + Z.y * cell, sx = X0 + ax, sy = Y0 + ay, R = Math.max(0.75, slack * cell), step = Math.max(0.5, em / 40), tops = [], e2 = Math.max(0.75, em * 0.05);
  for (let d = 1; d < 10; d++) { let b = { s: 0 }; for (let dy = -R; dy <= R; dy += step) for (let dx = -R; dx <= R; dx += step) { const s = match(P, d, em, sx + dx, sy + dy); if (s > b.s) b = { s, c: match.c, x: sx + dx, y: sy + dy }; } if (b.s > 0.5) tops.push({ d, ...b }); }
  if (!tops.length) return null; tops.sort((a, b) => b.s - a.s); const done = [];
  let beam = tops.slice(0, 4).map(t => ({ n: String(t.d), l: [t.s], c: t.c, x: t.x + F.adv[t.d] * em, y: t.y, at: [t.x - X0, t.y - Y0] }));
  for (let len = 1; beam.length; len++) {
    const next = []; for (const c of beam) {
      const got = []; let weak = 0; if (len < 4) for (let d = 0; d < 10; d++) { let b = { s: 0 }; for (let dy = -0.5; dy <= 0.5; dy += 0.5) for (let dx = -e2; dx <= e2 + 0.01; dx += e2 / 2) { const s = match(P, d, em, c.x + dx, c.y + dy); if (s > b.s) b = { s, c: match.c, x: c.x + dx, y: c.y + dy }; } if (b.s > 0.6 && b.c > c.c * 0.6) got.push({ d, ...b }); else if (b.c > c.c * 0.45) weak = Math.max(weak, b.s); }
      got.sort((a, b) => b.s - a.s); if (!got.length) done.push({ ...c, weak }); for (const g of got.slice(0, 3)) next.push({ ...c, n: c.n + g.d, l: [...c.l, g.s], c: Math.min(c.c, g.c), x: g.x + F.adv[g.d] * em }); }
    beam = next.sort((a, b) => mean(b.l) - mean(a.l)).slice(0, 6);
  }
  const l = done.map(c => ({ n: +c.n, s: mean(c.l), lo: Math.min(...c.l), at: c.at, weak: c.weak })).sort((a, b) => b.s - a.s); if (!l.length || l[0].s < 0.6) return null;
  // na dúvida entre dois números, ou se ainda parece haver um algarismo depois do último, não é certeza
  const o = l.find(c => c.n !== l[0].n); return { ...l[0], sure: l[0].lo > 0.76 && l[0].weak < 0.52 && (!o || l[0].s - o.s > 0.05) };
}
/**
 * Lê os números do canto de cada casa. cells: [{ x, y, cell }], em pontos da imagem. `grid`: as casas estão alinhadas, então o desvio é o mesmo em todas.
 * Imagem esticada ou reduzida fica borrada por igual: o borrão que melhor explica o conjunto vale para todas.
 * Devolve, na mesma ordem, { n, sure, s } ou null.
 */
function readAll(img, cells, { quad = false, grid = true } = {}) {
  const Z = quad ? FORM.quad : FORM.normal, pass = (blur, slack, off, l = cells) => l.map(c => one(img, c, Z, blur, slack, off)), wide = grid ? 0.045 : 0.09;
  const few = cells.length > 24 ? cells.filter((_, i) => i % Math.ceil(cells.length / 24) === 0) : cells; let blur = 0, top = -1; for (const b of [0, 0.5, 1]) { const v = pass(b, wide, [0, 0], few).reduce((a, r) => a + (r ? r.s : 0), 0); if (v > top * 1.02) { top = v; blur = b; } }
  const r = pass(blur, wide, [0, 0]); if (!grid) return r; const good = r.filter(x => x && x.s > 0.8); if (good.length < 4) return r;
  return pass(blur, 0.018, [mid(good.map(x => x.at[0])), mid(good.map(x => x.at[1]))]);
}
module.exports = { readAll };
