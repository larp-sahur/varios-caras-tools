'use strict';
// Reconhece itens num print do inventário ou do stash: acha a grade, separa as células ocupadas e
// compara cada região com a arte dos itens desenhada sobre o fundo azul que o jogo usa.
const BG = { blue: [2, 2, 43], red: [62, 2, 2], dark: [14, 13, 12] };
const CELL = 52.667 / 1080, HEIGHTS = [720, 768, 800, 864, 900, 1024, 1050, 1080, 1200, 1440, 1600, 1800, 2160];
const K = 16; // amostras por célula

/** Média por área com soma acumulada (rápida para milhares de recortes). */
class Pic {
  constructor(data, width, height) {
    this.w = width; this.h = height; const W = width + 1; this.s = [0, 1, 2].map(() => new Float64Array(W * (height + 1)));
    for (let c = 0; c < 3; c++) { const s = this.s[c]; for (let y = 0; y < height; y++) { let r = 0; for (let x = 0; x < width; x++) { r += data[(y * width + x) * 4 + c]; s[(y + 1) * W + x + 1] = s[y * W + x + 1] + r; } } }
  }
  mean(c, x0, y0, x1, y1) {
    const W = this.w + 1; x0 = Math.max(0, Math.min(this.w - 1, Math.round(x0))); y0 = Math.max(0, Math.min(this.h - 1, Math.round(y0))); x1 = Math.max(x0 + 1, Math.min(this.w, Math.round(x1))); y1 = Math.max(y0 + 1, Math.min(this.h, Math.round(y1)));
    const s = this.s[c]; return (s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
  }
  sample(x, y, w, h, nx, ny) { const o = new Float32Array(nx * ny * 3); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let c = 0; c < 3; c++) o[(j * nx + i) * 3 + c] = this.mean(c, x + i * w / nx, y + j * h / ny, x + (i + 1) * w / nx, y + (j + 1) * h / ny); return o; }
}
const per = cells => (cells <= 1 ? K : cells <= 3 ? 12 : 8);
const dims = (w, h) => { const k = per(w * h); return [w * k, h * k]; };
/** Fora da comparação: borda da célula, número da pilha (alto, esquerda) e tier da waystone (baixo, direita). */
function maskFor(nx, ny, w, h) {
  const m = new Uint8Array(nx * ny), cx = nx / w, cy = ny / h;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const e = i < cx * 0.07 || j < cy * 0.07 || i >= nx - cx * 0.07 || j >= ny - cy * 0.07; const num = w * h === 1 && j < cy * 0.36 && i < cx * 0.5; m[j * nx + i] = e || num ? 0 : 1; }
  return m;
}
function norm(v, mask) { let n = 0; const mu = [0, 0, 0]; for (let k = 0; k < mask.length; k++) if (mask[k]) { n++; for (let c = 0; c < 3; c++) mu[c] += v[k * 3 + c]; } const m = (mu[0] + mu[1] + mu[2]) / (3 * n); let q = 0; const o = new Float32Array(v.length); for (let k = 0; k < mask.length; k++) if (mask[k]) for (let c = 0; c < 3; c++) { const d = v[k * 3 + c] - m; o[k * 3 + c] = d; q += d * d; } const s = Math.sqrt(q) || 1; for (let k = 0; k < o.length; k++) o[k] /= s; o.sd = s / Math.sqrt(3 * n); return o; }
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const half = (v, nx, ny) => { const X = nx >> 1, Y = ny >> 1, o = new Float32Array(X * Y * 3); for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) for (let c = 0; c < 3; c++) o[(j * X + i) * 3 + c] = (v[(2 * j * nx + 2 * i) * 3 + c] + v[(2 * j * nx + 2 * i + 1) * 3 + c] + v[((2 * j + 1) * nx + 2 * i) * 3 + c] + v[((2 * j + 1) * nx + 2 * i + 1) * 3 + c]) / 4; return o; };
const renorm = v => { let q = 0; for (const x of v) q += x * x; q = Math.sqrt(q) || 1; for (let i = 0; i < v.length; i++) v[i] /= q; return v; };

const MASK = new Map(); const mask = (w, h) => { const k = w + 'x' + h; if (!MASK.has(k)) { const [x, y] = dims(w, h); MASK.set(k, maskFor(x, y, w, h)); } return MASK.get(k); };

/** Ícone RGBA -> modelo comparável, já sobre os fundos possíveis. */
function template(id, px, pw, ph, w, h) {
  const [nx, ny] = dims(w, h), m = mask(w, h); const rgb = new Float32Array(nx * ny * 3), al = new Float32Array(nx * ny); let cover = 0;
  // a arte mantém a proporção e fica centralizada no espaço do item
  const s = Math.min(w / pw, h / ph), ox = (w - pw * s) / 2, oy = (h - ph * s) / 2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x0 = Math.floor((i * w / nx - ox) / s), x1 = Math.max(x0 + 1, Math.ceil(((i + 1) * w / nx - ox) / s)), y0 = Math.floor((j * h / ny - oy) / s), y1 = Math.max(y0 + 1, Math.ceil(((j + 1) * h / ny - oy) / s)); let a = 0, n = 0; const c = [0, 0, 0];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { n++; if (x < 0 || y < 0 || x >= pw || y >= ph) continue; const k = (y * pw + x) * 4, q = px[k + 3] / 255; a += q; for (let z = 0; z < 3; z++) c[z] += px[k + z] * q; }
    const o = j * nx + i; al[o] = a / n; cover += al[o]; for (let z = 0; z < 3; z++) rgb[o * 3 + z] = a ? c[z] / a : 0;
  }
  if (cover / (nx * ny) < 0.06) return null;
  const v = {}; for (const [k, bg] of Object.entries(BG)) { const f = new Float32Array(nx * ny * 3); for (let o = 0; o < nx * ny; o++) for (let z = 0; z < 3; z++) f[o * 3 + z] = rgb[o * 3 + z] * al[o] + bg[z] * (1 - al[o]); const full = norm(f, m); v[k] = { full, lo: renorm(half(full, nx, ny)) }; }
  let fr = null; if (w === 1 && h === 1) { const lr = new Float32Array(64 * 3), la = new Float32Array(64); for (let o = 0; o < nx * ny; o++) { const q = ((o / nx) >> 1) * 8 + ((o % nx) >> 1); la[q] += al[o] / 4; for (let z = 0; z < 3; z++) lr[q * 3 + z] += rgb[o * 3 + z] * al[o] / 4; } for (let q = 0; q < 64; q++) for (let z = 0; z < 3; z++) lr[q * 3 + z] /= la[q] || 1; fr = { cover: cover / (nx * ny), hi: alphaTemplate(rgb, al, nx, true), lo: alphaTemplate(lr, la, 8, true) }; }
  return { id, w, h, v, free: fr };
}

// ---------- grade
/** Intensidade das linhas da grade por coluna (ou linha), numa faixa da imagem. */
function lines(data, W, H, vertical, a0, a1) {
  const n = vertical ? W : H, out = new Float32Array(n); const at = (x, y) => { const k = (y * W + x) * 4; return data[k] + data[k + 1]; };
  for (let p = 3; p < n - 3; p++) { let s = 0, c = 0; for (let q = a0; q < a1; q += 2) { const v = vertical ? at(p, q) : at(q, p), l = vertical ? at(p - 3, q) : at(q, p - 3), r = vertical ? at(p + 3, q) : at(q, p + 3); const d = v - Math.max(l, r); s += d > 0 ? Math.min(d, 30) : Math.max(d, -10) * 0.5; c++; } out[p] = s / c; }
  return out;
}
/** Pente de linhas igualmente espaçadas: todas precisam existir, e não pode haver outra logo fora. */
function comb(L, cell, count) {
  let best = { s: -1e9, o: 0 }; const span = cell * count, at = p => { const i = Math.round(p); return Math.max(L[i - 1] || 0, L[i] || 0, L[i + 1] || 0); };
  for (let o = 2; o + span < L.length - 1; o += 0.5) { let s = 0, lo = 1e9; for (let k = 1; k < count; k++) { const v = Math.min(at(o + k * cell), 5); s += v; lo = Math.min(lo, v); } s /= count - 1; const end = Math.max(0, Math.min(at(o), at(o + span), 5)); const out = Math.max(at(o - cell), at(o + span + cell)); s += Math.min(lo, 4) * 0.8 + end * 0.8 - Math.min(out, 5) * 0.5; if (s > best.s) best = { s, o }; }
  return best;
}
/** Procura uma grade cols×rows. `cell` conhecido (tela cheia) acelera e dá mais certeza. */
function findGrid(data, W, H, cols, rows, cell) {
  // a célula do jogo depende só da altura da tela; um recorte vem de uma das alturas comuns
  const cells = []; const add = c => { for (let d = -0.3; d <= 0.3; d += 0.1) if ((c + d) * cols < W && (c + d) * rows < H) cells.push(c + d); }; const quad = cols === 24 ? 0.5 : 1;
  if (cell) add(cell); else for (const sh of HEIGHTS) add(sh * CELL * quad);
  let best = null; const Lx = []; const bands = 6; for (let b = 0; b < bands; b++) Lx.push(lines(data, W, H, true, Math.floor(H * b / bands), Math.floor(H * (b + 1) / bands)));
  // junta faixas vizinhas: a grade ocupa só parte da altura
  const joins = []; for (let a = 0; a < bands; a++) for (let b = a + 1; b <= bands; b++) { const o = new Float32Array(W); for (let k = a; k < b; k++) for (let i = 0; i < W; i++) o[i] += Lx[k][i] / (b - a); joins.push({ L: o, h: (b - a) / bands * H }); }
  for (const c of cells) for (const j of joins) { if (Math.abs(j.h - c * rows) > H / bands * 1.6) continue; const r = comb(j.L, c, cols); if (!best || r.s > best.s) best = { s: r.s, c, x: r.o }; }
  if (!best) return null; const Ly = lines(data, W, H, false, Math.floor(best.x), Math.min(W, Math.ceil(best.x + best.c * cols))); let by = null; for (let d = -0.4; d <= 0.4; d += 0.1) { const r = comb(Ly, best.c + d, rows); if (!by || r.s > by.s) by = { s: r.s, y: r.o, c: best.c + d }; }
  const score = Math.min(best.s, by.s); return { x: best.x, y: by.y, w: best.c * cols, h: by.c * rows, cols, rows, score, cell: best.c, sure: score > 5 };
}

// ---------- leitura
function occupied(pic, g) {
  const cw = g.w / g.cols, ch = g.h / g.rows, out = [];
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    const x = g.x + c * cw, y = g.y + r * ch; const s = pic.sample(x + cw * 0.08, y + ch * 0.08, cw * 0.84, ch * 0.84, 7, 7); let blue = 0, red = 0, m = 0, q = 0;
    for (let k = 0; k < 49; k++) { const R = s[k * 3], G = s[k * 3 + 1], B = s[k * 3 + 2], l = (R + G + B) / 3; if (B > R + 14 && B > G + 14 && l < 60) blue++; if (R > G + 18 && R > B + 18 && l < 60) red++; m += l; q += l * l; }
    m /= 49; const sd = Math.sqrt(Math.max(0, q / 49 - m * m)); out.push({ c, r, bg: blue >= 7 ? 'blue' : red >= 9 ? 'red' : 'dark', busy: blue >= 7 || red >= 9 || sd > 16 || m > 55 });
  }
  return out;
}
const JIT = [[0, 0, 0], [0.05, 0, 0], [-0.05, 0, 0], [0, 0.05, 0], [0, -0.05, 0], [0, 0, 0.05], [0.04, 0.04, 0], [-0.04, -0.04, 0], [0.04, -0.04, 0], [-0.04, 0.04, 0], [0, 0, -0.04]];

/** g: {x,y,w,h,cols,rows}. Devolve os espaços com o melhor item e alternativas. */
function scan(data, W, H, g, templates, { min = 0.74 } = {}) {
  const pic = data instanceof Pic ? data : new Pic(data, W, H), cw = g.w / g.cols, ch = g.h / g.rows, cells = occupied(pic, g), at = (c, r) => cells[r * g.cols + c];
  const sizes = new Map(); for (const t of templates) { const k = t.w + 'x' + t.h; if (!sizes.has(k)) sizes.set(k, []); sizes.get(k).push(t); }
  const cand = [];
  for (const list of sizes.values()) {
    const { w, h } = list[0], [nx, ny] = dims(w, h), m = mask(w, h);
    for (let r = 0; r + h <= g.rows; r++) for (let c = 0; c + w <= g.cols; c++) {
      let busy = 0; const bgs = {}; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const z = at(c + i, r + j); if (z.busy) busy++; bgs[z.bg] = (bgs[z.bg] || 0) + 1; } if (busy < w * h) continue;
      const bg = Object.entries(bgs).sort((a, b) => b[1] - a[1])[0][0]; const cut = ([dx, dy, z]) => norm(pic.sample(g.x + (c + dx + z) * cw, g.y + (r + dy + z) * ch, (w - 2 * z) * cw, (h - 2 * z) * ch, nx, ny), m);
      const base = cut(JIT[0]), lo = renorm(half(base, nx, ny)); const first = list.map(t => [dot(lo, t.v[bg].lo), t]).sort((a, b) => b[0] - a[0]).slice(0, 14); if (first[0][0] < 0.45) continue;
      const vs = [base, ...JIT.slice(1).map(cut)]; const res = first.map(([, t]) => { let s = -1; for (const v of vs) s = Math.max(s, dot(v, t.v[bg].full)); return { id: t.id, s }; }).sort((a, b) => b.s - a.s); if (res[0].s < min) continue;
      cand.push({ c, r, w, h, bg, s: res[0].s, id: res[0].id, alt: res.slice(0, 5), v: res[0].s + Math.log2(w * h) * 0.035 });
    }
  }
  cand.sort((a, b) => b.v - a.v); const used = new Set(), found = [];
  for (const k of cand) { const cs = []; for (let j = 0; j < k.h; j++) for (let i = 0; i < k.w; i++) cs.push((k.r + j) * g.cols + k.c + i); if (cs.some(x => used.has(x))) continue; cs.forEach(x => used.add(x)); const second = k.alt.find(a => a.id !== k.id); found.push({ ...k, sure: k.s > 0.8 && (!second || k.s - second.s > 0.03) }); }
  const unknown = cells.filter((z, i) => z.busy && !used.has(i)).map(z => ({ c: z.c, r: z.r })); found.sort((a, b) => a.r - b.r || a.c - b.c);
  return { found, unknown };
}
/** Alinha a grade usando os itens já reconhecidos com certeza (deslocamento e escala de poucos pixels). */
function refine(pic, g, found, templates) {
  const by = new Map(templates.map(t => [t.id, t])), ref = found.filter(f => f.sure).sort((a, b) => b.s - a.s).slice(0, 14); if (ref.length < 2) return g; const cw = g.w / g.cols, st = cw * 0.03; let best = { v: -1, g };
  const val = q => { let s = 0; const w = q.w / q.cols, hh = q.h / q.rows; for (const f of ref) { const [nx, ny] = dims(f.w, f.h); s += dot(norm(pic.sample(q.x + f.c * w, q.y + f.r * hh, f.w * w, f.h * hh, nx, ny), mask(f.w, f.h)), by.get(f.id).v[f.bg].full); } return s / ref.length; };
  for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) { const q = { ...g, x: g.x + dx * st, y: g.y + dy * st }, v = val(q); if (v > best.v) best = { v, g: q }; }
  const b0 = best.g; for (const d of [-3, -2, -1, 1, 2, 3]) for (const ax of ['w', 'h']) { const q = { ...best.g, [ax]: b0[ax] + d * st }, v = val(q); if (v > best.v + 1e-4) best = { v, g: q }; }
  return best.g;
}
/** Lê uma grade em duas passadas: acha itens certos, alinha e lê de novo. */
function read(data, W, H, g, templates, opt) { const pic = new Pic(data, W, H); let r = scan(pic, W, H, g, templates, opt);
  const good = z => z.found.reduce((a, f) => a + (f.sure ? f.s * f.w * f.h : 0), 0) - z.unknown.length * 0.3;
  if (opt?.auto) { const g0 = g; let top = good(r); for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { const q = { ...g0, x: g0.x + i * g0.w / g0.cols, y: g0.y + j * g0.h / g0.rows }; if (q.x < -3 || q.y < -3 || q.x + q.w > W + 3 || q.y + q.h > H + 3) continue; const z = scan(pic, W, H, q, templates, opt), v = good(z); if (v > top + 0.5) { top = v; r = z; g = q; } } } const g2 = refine(pic, g, r.found, templates); if (g2 !== g) { const q = scan(pic, W, H, g2, templates, opt); const sum = z => z.found.reduce((a, f) => a + f.s, 0); if (sum(q) >= sum(r) - 0.3) { r = q; g = g2; } } return { ...r, grid: g }; }

/** Aba especial (moedas, essências...): procura ícones 1×1 em qualquer posição. `cell` em pixels. */
function free(data, W, H, area, cell, templates, { min = 0.8 } = {}) {
  const pic = new Pic(data, W, H), list = templates.filter(t => t.free && t.free.cover > 0.3), m = mask(1, 1), hits = []; const [nx, ny] = dims(1, 1), step = cell / 9;
  // máscara pelo próprio ícone: o fundo dessas abas varia
  const L = list.map(t => t.free);
  for (let y = area.y; y + cell <= area.y + area.h; y += step) for (let x = area.x; x + cell <= area.x + area.w; x += step) {
    const s = pic.sample(x, y, cell, cell, 8, 8); let mu = 0, q = 0; for (const v of s) { mu += v; q += v * v; } mu /= s.length; if (Math.sqrt(Math.max(0, q / s.length - mu * mu)) < 13) continue;
    let b = null; for (let k = 0; k < L.length; k++) { const v = ncc(s, L[k].lo); if (v > 0.55 && (!b || v > b.v)) b = { v, k }; } if (b) hits.push({ x, y, v: b.v });
  }
  hits.sort((a, b) => b.v - a.v); const found = [], all = [], seen = [];
  for (const h of hits) {
    if (seen.some(f => Math.abs(f.x - h.x) < cell * 0.3 && Math.abs(f.y - h.y) < cell * 0.3)) continue; seen.push(h); const lo = pic.sample(h.x, h.y, cell, cell, 8, 8); const first = L.map((t, k) => [ncc(lo, t.lo), k]).sort((a, b) => b[0] - a[0]).slice(0, 24); let best = null; const score = new Map();
    for (const [dx, dy, z] of FJ) { const v = pic.sample(h.x + (dx + z) * cell, h.y + (dy + z) * cell, cell * (1 - 2 * z), cell * (1 - 2 * z), nx, ny); for (const [, k] of first) { const s = ncc(v, L[k].hi); if (s > (score.get(k) ?? -1)) { score.set(k, s); if (!best || s > best.s) best = { s, k, x: h.x + (dx + z) * cell, y: h.y + (dy + z) * cell, sz: cell * (1 - 2 * z), gain: ncc.gain / L[k].hi.sd }; } } }
    for (const step2 of [0.05, 0.025]) { const b = best; for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const z of [-0.5, 0, 0.5]) { const X = b.x + dx * step2 * cell, Y = b.y + dy * step2 * cell, Z = b.sz * (1 + z * step2), v = pic.sample(X, Y, Z, Z, nx, ny); for (const [, k] of first) { const q = ncc(v, L[k].hi); if (q > (score.get(k) ?? -1)) { score.set(k, q); if (q > best.s) best = { s: q, k, x: X, y: Y, sz: Z, gain: ncc.gain / L[k].hi.sd }; } } } }
    if (best.s < min || best.gain < 0.45) continue; // espaço vazio mostra o ícone apagado
    const alt = [...score].map(([k, s]) => ({ id: list[k].id, s })).sort((a, b) => b.s - a.s).slice(0, 5); all.push({ x: best.x, y: best.y, px: best.sz, w: 1, h: 1, s: best.s, id: alt[0].id, alt, sure: best.s > 0.86 && (alt.length < 2 || alt[0].s - alt[1].s > 0.03) });
  }
  for (const f of all.sort((a, b) => b.s - a.s)) if (!found.some(o => Math.abs(f.x - o.x) < cell * 0.6 && Math.abs(f.y - o.y) < cell * 0.6)) found.push(f);
  return { found: found.sort((a, b) => a.y - b.y || a.x - b.x), unknown: [] };
}
const FJ = []; for (const z of [-0.06, 0, 0.06]) for (const dx of [-0.08, 0, 0.08]) for (const dy of [-0.08, 0, 0.08]) FJ.push([dx, dy, z]);
function ncc(v, t) { let mu = 0, sw = 0; const { idx, w, d } = t; for (let k = 0; k < idx.length; k++) { mu += v[idx[k]] * w[k]; sw += w[k]; } mu /= sw; let s = 0, q = 0; for (let k = 0; k < idx.length; k++) { const e = v[idx[k]] - mu; s += w[k] * e * d[k]; q += w[k] * e * e; } ncc.gain = Math.sqrt(q / sw); return q > 0 ? s / Math.sqrt(q * t.q) : 0; }
function alphaTemplate(rgb, al, n, num) { const idx = [], w = [], d = []; let mu = 0, sw = 0; for (let o = 0; o < al.length; o++) { const i = o % n, j = (o / n) | 0; if (al[o] < 0.5 || (num && j < n * 0.36 && i < n * 0.5)) continue; for (let z = 0; z < 3; z++) { idx.push(o * 3 + z); w.push(al[o]); d.push(rgb[o * 3 + z]); mu += rgb[o * 3 + z] * al[o]; sw += al[o]; } } if (!sw) return { idx, w, d, q: 1, sd: 1 }; mu /= sw; let q = 0; for (let k = 0; k < d.length; k++) { d[k] -= mu; q += w[k] * d[k] ** 2; } return { idx: Uint16Array.from(idx), w: Float32Array.from(w), d: Float32Array.from(d), q: q || 1, sd: Math.sqrt(q / sw) || 1 }; }

module.exports = { read, refine, free, CELL, HEIGHTS, Pic, template, scan, findGrid, occupied, dims };
