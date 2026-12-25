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
function template(id, px, pw, ph, w, h, cur) {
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
  return { id, w, h, cur: !!cur, area: cover / (nx * ny), v, rgb, al, free: fr };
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
// ---------- molduras da janela do Ritual
const SIZES = [[1, 1], [1, 2], [2, 1], [2, 2], [1, 3], [1, 4], [2, 3], [2, 4]];
/**
 * Todo equipamento tem um enfeite laranja no canto de cima e outro no de baixo; item adiado tem moldura dourada.
 * Isso diz onde cada item começa e termina, sem depender da arte: um item grande nunca vira vários pequenos.
 */
function frames(pic, g, cells) {
  const cw = g.w / g.cols, ch = g.h / g.rows, N = g.cols, box = (c, r, x0, y0, x1, y1) => [0, 1, 2].map(z => pic.mean(z, g.x + (c + x0) * cw, g.y + (r + y0) * ch, g.x + (c + x1) * cw, g.y + (r + y1) * ch)), orange = (p, k) => p[0] > 48 && p[1] > 18 && p[0] > p[1] * k && p[0] > p[2] * 2.6 && p[1] > p[2] * 0.95, gold = p => p[0] > 95 && p[1] > p[0] * 0.58 && p[2] < p[0] * 0.62, grey = (p, min) => p[0] > min && Math.abs(p[0] - p[1]) < 7 && p[2] - p[0] < 16 && p[0] - p[2] < 5;
  const near = (f, ...v) => { let b = null; for (const d of [-0.06, -0.03, 0, 0.03, 0.06]) { const q = f(d); if (gold(q)) b = q; } return b; };
  const info = cells.map(({ c, r }) => { const g1 = box(c, r, 0.03, 0.03, 0.2, 0.1), g2 = box(c, r, 0.03, 0.03, 0.1, 0.2), g3 = box(c, r, 0.8, 0.9, 0.97, 0.97), g4 = box(c, r, 0.9, 0.8, 0.97, 0.97); return { gT: grey(g1, 26) && grey(g2, 26), gB: grey(g3, 13) && grey(g4, 13), T: orange(box(c, r, 0.03, 0.03, 0.2, 0.1), 1.45) && orange(box(c, r, 0.03, 0.03, 0.1, 0.2), 1.65), B: orange(box(c, r, 0.8, 0.9, 0.97, 0.97), 1.65) && orange(box(c, r, 0.9, 0.8, 0.97, 0.97), 1.3), t: !!near(d => box(c, r, 0.3, 0.02 + d, 0.7, 0.05 + d)), l: !!near(d => box(c, r, 0.02 + d, 0.3, 0.05 + d, 0.7)), b: !!near(d => box(c, r, 0.2, 0.95 + d, 0.6, 0.98 + d)), r: !!near(d => box(c, r, 0.95 + d, 0.2, 0.98 + d, 0.6)) }; });
  /** Alguma das outras casas tem número de pilha: é uma moeda ao lado, não parte do item. */
  const extra = (c, r, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i || j) && counted(pic, g, c + i, r + j)) return true; return false; };
  const at = (c, r) => (c < N && r < g.rows ? info[r * N + c] : null), out = [], used = new Set(), take = (c, r, w, h, gd) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used.add((r + j) * N + c + i); out.push({ c, r, w, h, gold: gd }); };
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) { const a = at(c, r); if (used.has(r * N + c) || !a.t || !a.l) continue; for (const [w, h] of SIZES) { if (c + w > N || r + h > g.rows) continue; let ok = true; for (let i = 0; i < w && ok; i++) ok = at(c + i, r).t && at(c + i, r + h - 1).b; for (let j = 0; j < h && ok; j++) ok = at(c, r + j).l && at(c + w - 1, r + j).r; if (ok) { take(c, r, w, h, true); break; } } }
  const own = (c, r) => cells[r * N + c], fits = (c, r, w, h, end) => { if (c + w > N || r + h > g.rows || !at(c + w - 1, r + h - 1)[end]) return false; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = (r + j) * N + c + i, z = at(c + i, r + j); if (used.has(q) || !own(c + i, r + j).busy || ((i || j) && (z.T || (z.gT && z.grey)))) return false; } return true; };
  // item já levado: a janela o deixa em tons de cinza, com o enfeite cinza. Não entra na conta
  out.taken = []; for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) { const a = at(c, r); a.grey = own(c, r).busy && colorless(pic, g, c, r); }
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) { const a = at(c, r); if (used.has(r * N + c) || !a.gT || !a.grey) continue; for (const [w, h] of [...SIZES].reverse()) { if (!fits(c, r, w, h, 'gB')) continue; let all = true; for (let j = 0; j < h && all; j++) for (let i = 0; i < w && all; i++) all = at(c + i, r + j).grey; if (!all) continue; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used.add((r + j) * N + c + i); out.taken.push({ c, r, w, h }); break; } }
  // a cor do próprio item pode imitar o enfeite de baixo: primeiro os que só têm um tamanho possível, depois o maior que explica as casas em volta
  let left = []; for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) if (!used.has(r * N + c) && at(c, r).T && own(c, r).busy) left.push([c, r]);
  for (let go = true; go && left.length;) { go = false; const amb = []; for (const [c, r] of left) { let l = SIZES.filter(([w, h]) => fits(c, r, w, h, 'B')); if (l.length > 1) { const q = l.filter(([w, h]) => w * h === 1 || !extra(c, r, w, h)); if (q.length) l = q; } if (l.length === 1) { take(c, r, ...l[0], false); go = true; } else if (l.length) amb.push([c, r, l]); } left = amb.map(x => [x[0], x[1]]); if (!go && amb.length) { const [c, r, l] = amb[0], [w, h] = l.sort((x, y) => y[0] * y[1] - x[0] * x[1])[0]; take(c, r, w, h, false); left.shift(); go = true; } }
  // enfeite de cima sem o de baixo (algo cobrindo o canto): a arte decide o tamanho entre os que cabem
  out.open = []; for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) { const a = at(c, r); if (used.has(r * N + c) || !a.T || !own(c, r).busy) continue; const opts = SIZES.filter(([w, h]) => { if (c + w > N || r + h > g.rows) return false; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = (r + j) * N + c + i, z = at(c + i, r + j); if (used.has(q) || !own(c + i, r + j).busy || ((i || j) && z.T) || (z.B && (i < w - 1 || j < h - 1))) return false; } return true; }); if (opts.length) out.open.push({ c, r, opts, gold: a.t || a.l }); }
  return out;
}
/** A casa só tem tons de cinza sobre o fundo azul. */
function colorless(pic, g, c, r) { const cw = g.w / g.cols, ch = g.h / g.rows, s = pic.sample(g.x + (c + 0.05) * cw, g.y + (r + 0.05) * ch, cw * 0.9, ch * 0.9, 18, 18); let n = 0, k = 0; for (let o = 0; o < 324; o++) { const R = s[o * 3], G = s[o * 3 + 1], B = s[o * 3 + 2], mx = Math.max(R, G, B); if (mx < 30 || (B > R + 10 && B > G + 10 && mx < 75)) continue; n++; if (R - B > 14 || G - B > 14 || Math.abs(R - G) > 10 || B - R > 45) k++; } return k <= Math.max(1, n * 0.04); }
/** Moeda e omen sempre trazem o número da pilha, em branco, no canto de cima. Sem ele não é moeda. */
function counted(pic, g, c, r) { const cw = g.w / g.cols, ch = g.h / g.rows; let n = 0; for (let y = 0.06; y < 0.32; y += 0.025) for (let x = 0.03; x < 0.34; x += 0.025) { const p = [0, 1, 2].map(z => pic.mean(z, g.x + (c + x) * cw, g.y + (r + y) * ch, g.x + (c + x + 0.03) * cw, g.y + (r + y + 0.03) * ch)); if (Math.min(...p) > 135 && Math.max(...p) - Math.min(...p) < 45) n++; } return n >= 3; }
/** O que cobre a arte: bordas, enfeites, número da pilha, símbolo de adiado e anéis de encaixe. */
function cover(pic, g, f) {
  const [nx, ny] = dims(f.w, f.h), m = new Uint8Array(nx * ny).fill(1), cx = nx / f.w, cy = ny / f.h, cw = g.w / g.cols, ch = g.h / g.rows; const kill = (x, y, rd) => { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const dx = (i + 0.5) / cx - x, dy = (j + 0.5) / cy - y; if (dx * dx + dy * dy < rd * rd) m[j * nx + i] = 0; } };
  const e = 0.1; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i + 0.5) / cx, y = (j + 0.5) / cy; if (x < e || y < e || x > f.w - e || y > f.h - e || (x < 0.24 && y < 0.24) || (x > f.w - 0.24 && y > f.h - 0.24) || (f.w * f.h === 1 && x < 0.34 && y < 0.36)) m[j * nx + i] = 0; }
  if (f.gold) kill(f.w - 0.2, f.h - 0.2, 0.27); let holes = 0;
  if (f.w * f.h > 1) for (let y = 0.5; y <= f.h - 0.5; y += 0.25) for (let x = 0.5; x <= f.w - 0.5; x += 0.25) { const P = (dx, dy, q) => [0, 1, 2].map(z => pic.mean(z, g.x + (f.c + x + dx - q) * cw, g.y + (f.r + y + dy - q) * ch, g.x + (f.c + x + dx + q) * cw, g.y + (f.r + y + dy + q) * ch)), L = p => (p[0] + p[1] + p[2]) / 3, flat = p => Math.max(...p) - Math.min(...p) < 24; const mid = P(0, 0, 0.14); if (L(mid) > 40 || !flat(mid)) continue; let ring = 0; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; let hi = 0; for (const q of [0.3, 0.33, 0.36, 0.39]) hi = Math.max(hi, L(P(Math.cos(a) * q, Math.sin(a) * q, 0.025))); if (hi > 52) ring++; } if (ring >= 10) { kill(x, y, 0.44); holes++; } }
  return { m, holes };
}
/** Compara só as partes à vista; as piores 12% saem da conta (runas encaixadas, brilho, texto por cima). */
function seen(pic, g, f, list, bg) {
  const [nx, ny] = dims(f.w, f.h), { m, holes } = cover(pic, g, f), cw = g.w / g.cols, ch = g.h / g.rows, idx = []; for (let k = 0; k < m.length; k++) if (m[k]) idx.push(k); if (idx.length < m.length * 0.18) return []; const shots = [[0, 0, 0], [0.04, 0, 0], [-0.04, 0, 0], [0, 0.04, 0], [0, -0.04, 0], [0, 0, 0.03], [0, 0, -0.03]].map(([dx, dy, z]) => pic.sample(g.x + (f.c + dx + z) * cw, g.y + (f.r + dy + z) * ch, (f.w - 2 * z) * cw, (f.h - 2 * z) * ch, nx, ny));
  const fit = (v, t, B, ids) => { let a = 0, b = 0; const n = ids.length * 3; const val = (k, z) => t.rgb[k * 3 + z] * t.al[k] + B[z] * (1 - t.al[k]); for (const k of ids) for (let z = 0; z < 3; z++) { a += v[k * 3 + z]; b += val(k, z); } a /= n; b /= n; let ab = 0, aa = 0, bb = 0; for (const k of ids) for (let z = 0; z < 3; z++) { const p = v[k * 3 + z] - a, q = val(k, z) - b; ab += p * q; aa += p * p; bb += q * q; } return { s: ab / (Math.sqrt(aa * bb) || 1), a, b, k: ab / (bb || 1), sd: Math.sqrt(aa / n) }; };
  const B = BG[bg], first = list.map(t => [Math.max(fit(shots[0], t, B, idx).s, fit(shots[1], t, B, idx).s * 0.99, fit(shots[3], t, B, idx).s * 0.99), t]).sort((x, y) => y[0] - x[0]).slice(0, 12), out = [];
  for (const [, t] of first) { let best = -1; for (const v of shots) { const q = fit(v, t, B, idx); if (q.sd < 7) continue; const er = idx.map(k => { let d = 0; for (let z = 0; z < 3; z++) { const w = v[k * 3 + z] - q.a - q.k * (t.rgb[k * 3 + z] * t.al[k] + B[z] * (1 - t.al[k]) - q.b); d += w * w; } return [d, k]; }).sort((x, y) => x[0] - y[0]); const ids = er.slice(0, Math.ceil(er.length * 0.88)).map(x => x[1]); best = Math.max(best, fit(v, t, B, ids).s); } out.push({ id: t.id, s: best }); }
  out.sort((x, y) => y.s - x.s); out.holes = holes; return out;
}
const JIT = [[0, 0, 0], [0.05, 0, 0], [-0.05, 0, 0], [0, 0.05, 0], [0, -0.05, 0], [0, 0, 0.05], [0.04, 0.04, 0], [-0.04, -0.04, 0], [0.04, -0.04, 0], [-0.04, 0.04, 0], [0, 0, -0.04]];

/** g: {x,y,w,h,cols,rows}. Devolve os espaços com o melhor item e alternativas. */
function scan(data, W, H, g, templates, { min = 0.74, ritual = false } = {}) {
  const pic = data instanceof Pic ? data : new Pic(data, W, H), cw = g.w / g.cols, ch = g.h / g.rows, cells = occupied(pic, g), at = (c, r) => cells[r * g.cols + c];
  const sizes = new Map(); for (const t of templates) { const k = t.w + 'x' + t.h; if (!sizes.has(k)) sizes.set(k, []); sizes.get(k).push(t); }
  const cand = [], fr = ritual ? frames(pic, g, cells) : [], fixed = new Set(), found = [], blank = [];
  const look = f => { const bgs = {}; for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) { const b = at(f.c + i, f.r + j).bg; if (b !== 'dark') bgs[b] = (bgs[b] || 0) + 1; } const bg = Object.entries(bgs).sort((a, b) => b[1] - a[1])[0]?.[0] || 'blue'; return { bg, res: seen(pic, g, f, sizes.get(f.w + 'x' + f.h) || [], bg) }; };
  const put = (f, { bg, res }) => { for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) fixed.add((f.r + j) * g.cols + f.c + i); const a = res[0], b = res.find(x => x.id !== a?.id), gap = a && b ? a.s - b.s : 1; if (!a || a.s < 0.62 || (a.s < 0.8 && gap < 0.05)) blank.push({ c: f.c, r: f.r, w: f.w, h: f.h, gold: f.gold }); else found.push({ c: f.c, r: f.r, w: f.w, h: f.h, gold: f.gold, bg, s: a.s, id: a.id, alt: res.slice(0, 5), sure: ((a.s > 0.8 && gap > 0.04) || (a.s > 0.92 && gap > 0.02) || (a.s > 0.7 && gap > 0.12)) && (f.w * f.h > 1 || a.s > 0.86) }); };
  for (const f of fr.taken || []) for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) fixed.add((f.r + j) * g.cols + f.c + i);
  for (const f of fr) put(f, look(f));
  for (const o of fr.open || []) { let best = null; for (const [w, h] of [...o.opts].sort((a, b) => b[0] * b[1] - a[0] * a[1])) { const f = { c: o.c, r: o.r, w, h, gold: o.gold }; let free = true; for (let j = 0; j < h && free; j++) for (let i = 0; i < w && free; i++) free = !fixed.has((o.r + j) * g.cols + o.c + i); if (!free) continue; const q = look(f), [a, b] = q.res; if (a && a.s > (w * h > 1 ? 0.82 : 0.9) && a.s - (b?.s ?? 0) > 0.12 && (w * h > 1 || (sizes.get('1x1') || []).find(t => t.id === a.id)?.area >= 0.3)) { best = { f, q }; break; } } if (best) put(best.f, best.q); else { fixed.add(o.r * g.cols + o.c); blank.push({ c: o.c, r: o.r }); } }
  for (let list of sizes.values()) {
    const { w, h } = list[0], [nx, ny] = dims(w, h), m = mask(w, h); if (ritual) { if (w * h > 1) continue; list = list.filter(t => t.cur); if (!list.length) continue; } // equipamento sempre tem enfeite: sobra só moeda e omen
    for (let r = 0; r + h <= g.rows; r++) for (let c = 0; c + w <= g.cols; c++) {
      let busy = 0; const bgs = {}; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const z = at(c + i, r + j); if (z.busy) busy++; bgs[z.bg] = (bgs[z.bg] || 0) + 1; } if (busy < w * h) continue; let hit = false; for (let j = 0; j < h && !hit; j++) for (let i = 0; i < w && !hit; i++) hit = fixed.has((r + j) * g.cols + c + i); if (hit) continue;
      const bg = Object.entries(bgs).sort((a, b) => b[1] - a[1])[0][0]; if (ritual && bg !== 'blue') continue; const digits = ritual && counted(pic, g, c, r), cut = ([dx, dy, z]) => norm(pic.sample(g.x + (c + dx + z) * cw, g.y + (r + dy + z) * ch, (w - 2 * z) * cw, (h - 2 * z) * ch, nx, ny), m);
      const base = cut(JIT[0]); if (base.sd < 9) continue; /* só fundo, sem item */ const lo = renorm(half(base, nx, ny)); const first = list.map(t => [dot(lo, t.v[bg].lo), t]).sort((a, b) => b[0] - a[0]).slice(0, 14); if (first[0][0] < 0.45) continue;
      const vs = [base, ...JIT.slice(1).map(cut)]; const res = first.map(([, t]) => { let s = -1; for (const v of vs) s = Math.max(s, dot(v, t.v[bg].full)); return { id: t.id, s }; }).sort((a, b) => b.s - a.s); if (res[0].s < min) continue; if (ritual && !digits && (res[0].s < 0.86 || (list.find(t => t.id === res[0].id)?.area || 0) < 0.3)) continue;
      cand.push({ c, r, w, h, bg, s: res[0].s, id: res[0].id, alt: res.slice(0, 5), v: res[0].s + Math.log2(w * h) * 0.035 });
    }
  }
  cand.sort((a, b) => b.v - a.v); const used = new Set(fixed);
  for (const k of cand) { const cs = []; for (let j = 0; j < k.h; j++) for (let i = 0; i < k.w; i++) cs.push((k.r + j) * g.cols + k.c + i); if (cs.some(x => used.has(x))) continue; cs.forEach(x => used.add(x)); const second = k.alt.find(a => a.id !== k.id); found.push({ ...k, sure: k.s > (ritual ? 0.86 : 0.8) && (!second || k.s - second.s > 0.03) }); }
  const unknown = [...blank, ...cells.filter((z, i) => z.busy && !used.has(i)).map(z => ({ c: z.c, r: z.r }))]; found.sort((a, b) => a.r - b.r || a.c - b.c);
  // moeda já levada fica cinza e não tem enfeite: sobra como casa sem cor
  const taken = [...(fr.taken || [])], rest = ritual ? unknown.filter(u => { if (u.w > 1 || u.h > 1 || at(u.c, u.r).bg !== 'blue' || !colorless(pic, g, u.c, u.r)) return true; taken.push({ c: u.c, r: u.r, w: 1, h: 1 }); return false; }) : unknown;
  return { found, unknown: rest, taken, frames: fr.length };
}
/** Alinha a grade usando os itens já reconhecidos com certeza (deslocamento e escala de poucos pixels). */
function refine(pic, g, found, templates) {
  const by = new Map(templates.map(t => [t.id, t])), ref = found.filter(f => f.sure).sort((a, b) => b.s - a.s).slice(0, 14); if (ref.length < 2) return g; const cw = g.w / g.cols, st = cw * 0.03; let best = { v: -1, g };
  const val = q => { let s = 0; const w = q.w / q.cols, hh = q.h / q.rows; for (const f of ref) { const [nx, ny] = dims(f.w, f.h); s += dot(norm(pic.sample(q.x + f.c * w, q.y + f.r * hh, f.w * w, f.h * hh, nx, ny), mask(f.w, f.h)), by.get(f.id).v[f.bg].full); } return s / ref.length; };
  for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) { const q = { ...g, x: g.x + dx * st, y: g.y + dy * st }, v = val(q); if (v > best.v) best = { v, g: q }; }
  const b0 = best.g; for (const d of [-3, -2, -1, 1, 2, 3]) for (const ax of ['w', 'h']) { const q = { ...best.g, [ax]: b0[ax] + d * st }, v = val(q); if (v > best.v + 1e-4) best = { v, g: q }; }
  return best.g;
}
/** Número de pilha no meio de um item grande: são dois itens, a grade está torta. */
function inner(pic, g, f) { for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) if ((i || j) && counted(pic, g, f.c + i, f.r + j)) return true; return false; }
/** Ritual: ajusta a grade em poucos pixels até os enfeites dos cantos caírem no lugar. Fica com o meio da faixa em que mais molduras fecham. */
function align(pic, g) {
  const st = g.w / g.cols * 0.02, val = q => { const f = frames(pic, q, occupied(pic, q)), n = [...f, ...f.taken]; return n.reduce((a, x) => a + x.w * x.h - (x.w * x.h > 1 && inner(pic, q, x) ? 1.5 : 0), 0) - n.length * 0.3 - f.open.length; }; // área explicada: partir um item em dois nunca vale mais
  let best = [], top = -1e9; for (const z of [0, -0.004, 0.004]) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const q = { ...g, x: g.x + i * st - g.w * z / 2, y: g.y + j * st - g.h * z / 2, w: g.w * (1 + z), h: g.h * (1 + z) }, v = val(q); if (v > top + 0.01) { top = v; best = [q]; } else if (v > top - 0.01) best.push(q); }
  const m = k => best.reduce((a, q) => a + q[k], 0) / best.length, c = { ...g, x: m('x'), y: m('y'), w: m('w'), h: m('h') }; if (val(c) >= top - 0.01) return c; const d = q => Math.hypot(q.x - c.x, q.y - c.y, q.w - c.w); return best.sort((a, b) => d(a) - d(b))[0];
}
/** Lê uma grade em duas passadas: acha itens certos, alinha e lê de novo. */
function read(data, W, H, g, templates, opt) { const pic = new Pic(data, W, H); if (opt?.ritual) g = align(pic, g); let r = scan(pic, W, H, g, templates, opt);
  const good = z => z.found.reduce((a, f) => a + (f.sure ? f.s * f.w * f.h : 0), 0) - z.unknown.length * 0.3 + (z.frames || 0) * 0.8 + (z.taken?.length || 0) * 0.8;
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

module.exports = { frames, align, cover, read, refine, free, CELL, HEIGHTS, Pic, template, scan, findGrid, occupied, dims };
