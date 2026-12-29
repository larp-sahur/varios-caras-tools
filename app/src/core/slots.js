'use strict';
// Reconhece itens num print do inventário ou do stash: acha a grade, separa as células ocupadas e
// compara cada região com a arte dos itens desenhada sobre o fundo azul que o jogo usa.
const BG = { blue: [2, 2, 43], green: [3, 43, 3], red: [62, 2, 2], dark: [14, 13, 12] };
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
function comb(L, cell, count, by) {
  let best = { s: -1e9, o: 0 }; const span = cell * count, at = p => { const i = Math.round(p); return Math.max(L[i - 1] || 0, L[i] || 0, L[i + 1] || 0); };
  for (let o = 2; o + span < L.length - 1; o += 0.5) { let s = 0, lo = 1e9; for (let k = 1; k < count; k++) { const v = Math.min(at(o + k * cell), 5); s += v; lo = Math.min(lo, v); } s /= count - 1; const end = Math.max(0, Math.min(at(o), at(o + span), 5)); const out = Math.max(at(o - cell), at(o + span + cell)); s += Math.min(lo, 4) * 0.8 + end * 0.8 - Math.min(out, 5) * 0.5; if (s > best.s) best = { s, o }; if (by) { const q = Math.floor((o % cell) / cell * 12); if (!by[q] || s > by[q].s) by[q] = { s, o }; } }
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

/**
 * Acha uma grade em qualquer lugar da tela inteira, sem marcação: o jogo desenha a casa sempre do mesmo tamanho para cada altura de tela.
 * Faixas da altura da janela procuram as linhas em pé; para as melhores, as linhas deitadas dizem onde ela começa.
 */
function locate(data, W, H, cols, rows, cell = H * CELL, ritual = true) {
  const st = Math.max(2, Math.round(cell / 26)), off = Math.max(2, Math.round(cell * 0.057)), at = (x, y) => { const k = (y * W + x) * 4; return data[k] + data[k + 1]; }, clip = d => (d > 0 ? Math.min(d, 30) : Math.max(d, -10) * 0.5);
  const bh = cell / 2, nb = Math.floor(H / bh), V = []; for (let b = 0; b < nb; b++) { const o = new Float32Array(W), y0 = Math.floor(b * bh), y1 = Math.floor((b + 1) * bh); let c = 0; for (let y = y0; y < y1; y += st, c++) for (let x = off; x < W - off; x++) o[x] += clip(at(x, y) - Math.max(at(x - off, y), at(x + off, y))); for (let x = 0; x < W; x++) o[x] /= c; V.push(o); }
  const need = Math.round(rows * 2) - 1, cand = []; for (let b = 0; b + need <= nb; b++) { const L = new Float32Array(W); for (let k = 0; k < need; k++) for (let x = 0; x < W; x++) L[x] += V[b + k][x] / need; const by = []; comb(L, cell, cols, by); by.sort((x, y) => y.s - x.s); for (const r of by.slice(0, 3)) cand.push({ s: r.s, x: r.o, b }); }
  cand.sort((a, b) => b.s - a.s); let best = null; const seen = [], all = [], mod = v => ((v % cell) + cell) % cell;
  for (const c of cand) {
    if (seen.length >= 6) break; best = null; const ph = mod(c.x); if (seen.some(x => Math.min(mod(x - ph), mod(ph - x)) < cell * 0.12)) continue; seen.push(ph);
    const gx = { o: c.x, c: cell }, gy = { ...comb(lines(data, W, H, false, Math.max(0, Math.floor(c.x)), Math.min(W, Math.ceil(c.x + cell * cols))), cell, rows), c: cell };
    // as linhas já dizem o encaixe; falta saber quais casas são da janela: as que têm borda ou o fundo colorido de um item
    const cw = gx.c, ch = gy.c, ox = gx.o - Math.floor(gx.o / cw) * cw, oy = gy.o - Math.floor(gy.o / ch) * ch, NX = Math.floor((W - ox) / cw), NY = Math.floor((H - oy) / ch); if (NX < cols || NY < rows) continue;
    const edge = (x, y, vert) => { const len = vert ? ch : cw; let n = 0; for (let part = 0; part < 6; part++) { let top = 0; for (const e of [-1, 0, 1]) { let t = 0, k = 0; for (let q = 0.1 + part * 0.13; q < 0.23 + part * 0.13; q += 0.032, k++) { const px = Math.round(vert ? x + e : x + q * len), py = Math.round(vert ? y + q * len : y + e); if (px < off || py < off || px >= W - off || py >= H - off) continue; const v = at(px, py), a = vert ? at(px - off, py) : at(px, py - off), b = vert ? at(px + off, py) : at(px, py + off); t += Math.min(60, v - (a + b) / 2); } top = Math.max(top, t / k); } if (top > 7) n++; } return n / 6; };
    const P = Array.from({ length: NY }, () => new Float32Array(NX)), C = Array.from({ length: NY }, () => new Uint8Array(NX)), Ev = Array.from({ length: NY }, (_, r) => Float32Array.from({ length: NX + 1 }, (_, q) => edge(ox + q * cw, oy + r * ch, true))), Eh = Array.from({ length: NY + 1 }, (_, r) => Float32Array.from({ length: NX }, (_, q) => edge(ox + q * cw, oy + r * ch, false)));
    for (let r = 0; r < NY; r++) for (let q = 0; q < NX; q++) { let blue = 0, light = 0; for (let a = 1; a < 10; a++) for (let b = 1; b < 10; b++) { const k = (Math.floor(oy + (r + a / 10) * ch) * W + Math.floor(ox + (q + b / 10) * cw)) * 4, R = data[k], G = data[k + 1], B = data[k + 2]; if ((B > R * 2 + 12 && B > G * 2 + 12 && B < 75) || (G > R * 3 + 10 && G > B * 3 + 10 && G < 75) || (R > G * 3 + 10 && R > B * 3 + 10 && R < 90)) blue++; /* vermelho: o personagem não pode usar, ou item adiado */ if (R + G + B > 135) light++; } const e = [Ev[r][q], Ev[r][q + 1], Eh[r][q], Eh[r + 1][q]].sort((x, y) => x - y); C[r][q] = blue > 12 ? 1 : 0; P[r][q] = blue > 12 ? 1 : Math.min(1, (e[1] + e[2] + e[3]) / 2.4) * (!ritual && light > 24 ? 0.3 : 1); /* espaço vazio é sempre escuro */ }
    const sum = (q, r, w, h) => { let t = 0; for (let b = r; b < r + h; b++) for (let a = q; a < q + w; a++) if (a >= 0 && b >= 0 && a < NX && b < NY) t += P[b][a]; return t; };
    for (let r = 0; r + rows <= NY; r++) for (let q = 0; q + cols <= NX; q++) {
      const ins = sum(q, r, cols, rows), ring = sum(q - 1, r - 1, cols + 2, rows + 2) - ins, // o jogo sempre enche a janela a partir do canto de cima, à esquerda: ali há um item, e fora dali não
        first = ritual && C[r][q] && !(q && C[r][q - 1]) && !(r && C[r - 1][q]) ? 0.25 : 0, v = ins / (cols * rows) - ring / (2 * (cols + rows)) * 0.5 + first; if (!best || v > best.score) best = { x: ox + q * cw, y: oy + r * ch, w: cw * cols, h: ch * rows, cols, rows, score: v, full: ins / (cols * rows), cell, edge }; }
    if (best) all.push(best);
  }
  // acerto fino: o deslocamento em que mais bordas caem em cima de uma linha
  const tune = ({ edge, ...b }) => { const cw = b.w / cols, ch = b.h / rows, R = Math.ceil(cell * 0.18), at0 = [0, 0]; for (const ax of [0, 1]) { let top = -1; const l = []; for (let d = -R; d <= R; d++) { const [dx, dy] = ax ? [at0[0], d] : [d, 0]; let t = 0; for (let r = 0; r < rows; r++) for (let q = 0; q <= cols; q++) t += edge(b.x + dx + q * cw, b.y + dy + r * ch, true); for (let r = 0; r <= rows; r++) for (let q = 0; q < cols; q++) t += edge(b.x + dx + q * cw, b.y + dy + r * ch, false); if (t > top + 0.01) { top = t; l.length = 0; } if (t > top - 0.01) l.push(d); } at0[ax] = l.reduce((p, q) => p + q, 0) / l.length; } return { ...b, x: b.x + at0[0], y: b.y + at0[1] }; };
  // entre as melhores, decide quem tem itens emoldurados no lugar certo: outra grade da tela não tem
  const pic = all.length ? new Pic(data, W, H) : null; best = null; for (const b of all.sort((x, y) => y.score - x.score).slice(0, 4)) { let g = tune(b); if (!ritual) { if (!best || g.score > best.score) best = g; continue; } let f = frames(pic, g, occupied(pic, g)); if (f.length < 2) { const { x, y, w, h } = align(pic, g); g = { ...g, x, y, w, h }; f = frames(pic, g, occupied(pic, g)); } const n = f.reduce((a, x) => a + x.w * x.h, 0); g.items = n; g.score += Math.min(1, n / 8); if (!best || g.score > best.score) best = g; }
  return best;
}

/**
 * Lugar padrão das janelas do jogo, em pixels de uma tela de 1080: o baú fica preso à borda esquerda e o inventário à direita, e tudo cresce com a altura.
 * Medido em capturas reais; `snap` confere e acerta os últimos pixels.
 */
const SPOT = { stash: [17, 124.5, 12, 12], quad: [17, 124.5, 24, 24], inventory: [-649, 588.5, 12, 5], special: [17, 124.5, 12, 12] };
function spot(type, W, H) { const s = SPOT[type]; if (!s) return null; const k = H / 1080, w = CELL * H * 12; return { x: s[0] < 0 ? W + s[0] * k : s[0] * k, y: s[1] * k, w, h: w * (type === 'inventory' ? 5 / 12 : 1), cols: s[2], rows: s[3] }; }
/** A grade está mesmo no lugar padrão? Devolve a posição exata, ou null se a janela não está ali (outra interface, fechada). */
function snap(data, W, H, type) {
  const s = spot(type, W, H); if (!s || type === 'special') return s; const cell = s.w / s.cols, m = Math.ceil(H * CELL * 0.6), x0 = Math.max(0, Math.floor(s.x - m)), y0 = Math.max(0, Math.floor(s.y - m)), x1 = Math.min(W, Math.ceil(s.x + s.w + m)), y1 = Math.min(H, Math.ceil(s.y + s.h + m)), w = x1 - x0, h = y1 - y0; if (w < s.w || h < s.h) return null;
  const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) d.set(data.subarray(((y0 + y) * W + x0) * 4, ((y0 + y) * W + x1) * 4), y * w * 4);
  const g = locate(d, w, h, s.cols, s.rows, cell, false); if (!g || g.full < 0.6) return null; const x = g.x + x0, y = g.y + y0, off = Math.max(Math.abs(x - s.x), Math.abs(y - s.y)) / H * 1080; return off < 4.6 || (g.full > 0.95 && off < 12) ? { ...g, x, y } : null;
}
/** Procura a janela no lado da tela em que ela abre. */
function seek(data, W, H, type, cell = H * CELL, min = 0.8) {
  const s = SPOT[type]; if (!s || type === 'special') return null; const x0 = type === 'inventory' ? Math.floor(W * 0.45) : 0, x1 = type === 'inventory' ? W : Math.min(W, Math.ceil(Math.max(W * 0.55, cell * 13.5))), w = x1 - x0, d = new Uint8Array(w * H * 4); for (let y = 0; y < H; y++) d.set(data.subarray((y * W + x0) * 4, (y * W + x1) * 4), y * w * 4);
  let best = null; for (const k of [1, 1.031]) { /* com controle, as casas são um pouco maiores */ const g = locate(d, w, H, s[2], s[3], (type === 'quad' ? cell / 2 : cell) * k, false); if (g && (!best || g.full > best.full)) best = g; if (best?.full > 0.95) break; } return best && best.full > min ? { ...best, x: best.x + x0 } : null;
}

/** Aba comum (12×12) ou quádrupla aberta no lugar de sempre; null se for outra, como a de moedas, que não tem grade. */
function plain(data, W, H) {
  const [a, b] = ['stash', 'quad'].map(t => snap(data, W, H, t)), ok = g => g && g.full > 0.7; if (!ok(a) || !ok(b)) return ok(a) ? a : ok(b) ? b : null;
  // a grade quádrupla contém a comum: só é ela se houver linhas também no meio das casas grandes
  return halves(data, W, H, b) > 0.5 ? b : a;
}
/** Força das linhas do meio das casas grandes em relação às das bordas, de 0 a 1. */
function halves(data, W, H, g) {
  const sum = [0, 0]; for (const v of [true, false]) { const n = v ? g.cols : g.rows, o = v ? g.x : g.y, c = (v ? g.w : g.h) / n, L = lines(data, W, H, v, Math.floor(v ? g.y : g.x), Math.ceil(v ? g.y + g.h : g.x + g.w)); for (let k = 1; k < n; k++) { const x = Math.round(o + k * c); sum[k % 2] += Math.max(0, L[x - 1] || 0, L[x] || 0, L[x + 1] || 0) / (k % 2 ? n / 2 : n / 2 - 1); } }
  return sum[1] / (sum[0] || 1);
}

// ---------- leitura
function occupied(pic, g) {
  const cw = g.w / g.cols, ch = g.h / g.rows, out = [];
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    const x = g.x + c * cw, y = g.y + r * ch; const s = pic.sample(x + cw * 0.08, y + ch * 0.08, cw * 0.84, ch * 0.84, 7, 7); let blue = 0, red = 0, green = 0, m = 0, q = 0;
    for (let k = 0; k < 49; k++) { const R = s[k * 3], G = s[k * 3 + 1], B = s[k * 3 + 2], l = (R + G + B) / 3; if (B > R * 2.1 + 8 && B > G * 2.1 + 8 && l < 60) blue++; if (R > G * 3 + 10 && R > B * 3 + 10 && l < 60) red++; if (G > R * 3 + 8 && G > B * 3 + 8 && l < 60) green++; m += l; q += l * l; }
    m /= 49; const sd = Math.sqrt(Math.max(0, q / 49 - m * m)); const z = { c, r, bg: blue >= 7 ? 'blue' : green >= 7 ? 'green' : red >= 9 ? 'red' : 'dark', busy: blue >= 7 || green >= 7 || red >= 9 || sd > 16 || m > 55 };
    // arte que cobre quase a casa toda: procura o fundo com mais cuidado nas frestas. Texto de uma dica não tem fundo colorido
    if (z.busy && z.bg === 'dark') { const f = pic.sample(x + cw * 0.05, y + ch * 0.05, cw * 0.9, ch * 0.9, 22, 22), n = { blue: 0, green: 0, red: 0 }; for (let k = 0; k < 484; k++) { const R = f[k * 3], G = f[k * 3 + 1], B = f[k * 3 + 2]; if (B < 60 && B > R * 2.2 + 8 && B > G * 2.2 + 8) n.blue++; else if (G < 60 && G > R * 2.2 + 8 && G > B * 2.2 + 8) n.green++; else if (R < 75 && R > G * 3 + 12 && R > B * 3 + 12) n.red++; } const [k, v] = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; if (v > 24) z.bg = k; }
    out.push(z);
  }
  return out;
}
// ---------- molduras da janela do Ritual
const SIZES = [[1, 1], [1, 2], [2, 1], [2, 2], [1, 3], [1, 4], [2, 3], [2, 4]];
// Desenho dos dois enfeites (12×12 no terço do canto), tirado de capturas reais. Vale em laranja, em cinza e por baixo de uma dica.
const ORN = [
  [193,181,159,149,142,100,77,65,30,39,36,33,210,220,203,165,171,156,56,38,18,-10,20,-2,178,154,119,129,110,135,77,17,-73,-83,-86,-71,160,89,55,50,127,86,-5,59,-81,-90,-90,-88,118,112,84,19,42,77,36,12,-87,-91,-89,-89,70,31,77,53,15,48,23,19,-91,-92,-91,-85,35,16,-19,32,65,43,-9,10,-89,-87,-77,-55,-23,-27,-45,-37,-36,-25,-20,-31,-75,-55,-58,-64,-20,1,-79,-75,-74,-73,-76,-75,-66,-63,-68,-69,-13,-25,-84,-80,-77,-83,-81,-71,-64,-62,-71,-69,-17,-42,-87,-76,-75,-79,-66,-59,-61,-54,-52,-49,10,-35,-86,-78,-66,-49,-46,-59,-49,-51,-47,-27],
  [-39,-58,-67,-74,-108,-108,-115,-116,-19,62,164,36,-63,-49,-77,-83,-113,-106,-113,-116,-43,34,157,35,-46,-63,-93,-80,-90,-95,-121,-115,-23,21,111,37,-47,-86,-98,-44,-26,-4,-36,-80,-8,64,131,28,-104,-103,-98,-21,38,105,126,124,33,94,168,38,-108,-109,-96,-22,23,162,176,202,159,151,116,54,-115,-118,-116,-43,-35,174,119,69,151,165,84,50,-121,-117,-116,-74,-59,151,49,58,36,107,114,48,-107,-95,-101,-61,-77,66,79,31,-37,51,45,35,-30,-29,-19,-26,-44,30,77,62,3,17,14,26,36,52,60,48,48,22,10,78,34,19,16,22,-15,-9,-9,-13,-32,-36,-35,-22,4,-4,-2,-10]];
/** O quanto o canto se parece com o enfeite, de -1 a 1. `near`: tolera a grade um pouco fora do lugar. `red`: fundo vermelho, em que só o verde separa o enfeite do fundo. */
function orn(pic, g, c, r, end, near, red) {
  const w = g.w / g.cols, h = g.h / g.rows, t = ORN[end], o = end ? 0.68 : 0; let top = -1;
  for (const [dx, dy] of near ? [[0, 0], [-0.03, 0], [0.03, 0], [0, -0.03], [0, 0.03], [-0.03, -0.03], [0.03, 0.03], [-0.03, 0.03], [0.03, -0.03]] : [[0, 0]]) { const s = pic.sample(g.x + (c + o + dx) * w, g.y + (r + o + dy) * h, w * 0.32, h * 0.32, 12, 12); const L = k => (red ? s[k * 3 + 1] : Math.max(s[k * 3], s[k * 3 + 1])); let m = 0, q = 0, d = 0; for (let k = 0; k < 144; k++) m += L(k) / 144; for (let k = 0; k < 144; k++) { const v = L(k) - m; q += v * v; d += v * t[k]; } if (q > 144) top = Math.max(top, d / 1000 / Math.sqrt(q)); }
  return top;
}
/**
 * Todo equipamento tem um enfeite laranja no canto de cima e outro no de baixo; item adiado tem moldura dourada.
 * Isso diz onde cada item começa e termina, sem depender da arte: um item grande nunca vira vários pequenos.
 */
function frames(pic, g, cells, fine) {
  const cw = g.w / g.cols, ch = g.h / g.rows, N = g.cols, box = (c, r, x0, y0, x1, y1) => [0, 1, 2].map(z => pic.mean(z, g.x + (c + x0) * cw, g.y + (r + y0) * ch, g.x + (c + x1) * cw, g.y + (r + y1) * ch)), orange = (p, k) => p[0] > 48 && p[1] > 18 && p[0] > p[1] * k && p[0] > p[2] * 2.6 && p[1] > p[2] * 0.95, gold = p => p[0] > 95 && p[1] > p[0] * 0.58 && p[2] < p[0] * 0.62;
  const near = (f, ...v) => { let b = null; for (const d of [-0.06, -0.03, 0, 0.03, 0.06]) { const q = f(d); if (gold(q)) b = q; } return b; };
  // com a grade um pouco fora do lugar a cor média do canto engana, mas o desenho não: cor laranja em parte do canto e a forma do enfeite
  const tinted = (c, r, end) => { const o = end ? 0.68 : 0, q = pic.sample(g.x + (c + o) * cw, g.y + (r + o) * ch, cw * 0.32, ch * 0.32, 12, 12); let n = 0; for (let k = 0; k < 144; k++) { const R = q[k * 3], G = q[k * 3 + 1], B = q[k * 3 + 2]; if (R > 45 && R > G * 1.35 && R > B * 1.7 && G > B * 0.8) n++; } return n > 14 && orn(pic, g, c, r, end, true) > 0.74; };
  const info = cells.map(({ c, r }) => { const z = cells[r * N + c], red = z.bg === 'red', grey = z.busy && (red || z.bg === 'green' ? greyOn(pic, g, c, r, !red) : colorless(pic, g, c, r)), dim = grey && z.bg !== 'dark'; const sT = grey ? orn(pic, g, c, r, 0, fine, red) : 0, sB = grey ? orn(pic, g, c, r, 1, fine, red) : 0; return { grey, dim, veil: !z.busy, sT, sB, gT: sT > 0.58, gB: sB > 0.56, T: z.busy && ((orange(box(c, r, 0.03, 0.03, 0.2, 0.1), 1.45) && orange(box(c, r, 0.03, 0.03, 0.1, 0.2), 1.65)) || tinted(c, r, 0)), B: z.busy && ((orange(box(c, r, 0.8, 0.9, 0.97, 0.97), 1.65) && orange(box(c, r, 0.9, 0.8, 0.97, 0.97), 1.3)) || tinted(c, r, 1)), t: !!near(d => box(c, r, 0.3, 0.02 + d, 0.7, 0.05 + d)), l: !!near(d => box(c, r, 0.02 + d, 0.3, 0.05 + d, 0.7)), b: !!near(d => box(c, r, 0.2, 0.95 + d, 0.6, 0.98 + d)), r: !!near(d => box(c, r, 0.95 + d, 0.2, 0.98 + d, 0.6)) }; });
  /** Alguma das outras casas tem número de pilha: é uma moeda ao lado, não parte do item. */
  const extra = (c, r, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i || j) && counted(pic, g, c + i, r + j)) return true; return false; };
  const at = (c, r) => (c < N && r < g.rows ? info[r * N + c] : null), out = [], used = new Set(), take = (c, r, w, h, gd) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used.add((r + j) * N + c + i); out.push({ c, r, w, h, gold: gd }); };
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) { const a = at(c, r); if (used.has(r * N + c) || !a.t || !a.l) continue; for (const [w, h] of SIZES) { if (c + w > N || r + h > g.rows) continue; let ok = true; for (let i = 0; i < w && ok; i++) ok = at(c + i, r).t && at(c + i, r + h - 1).b; for (let j = 0; j < h && ok; j++) ok = at(c, r + j).l && at(c + w - 1, r + j).r; if (ok) { take(c, r, w, h, true); break; } } }
  // uma dica do jogo por cima escurece o canto, mas o desenho ainda dá para ver
  if (fine) for (const { c, r, busy } of cells) if (!busy) { const a = at(c, r); a.oB = orn(pic, g, c, r, 1, true); a.vB = a.oB > 0.57; a.vT = orn(pic, g, c, r, 0, true) > 0.7; }
  const own = (c, r) => cells[r * N + c], fits = (c, r, w, h, end, all) => { if (c + w > N || r + h > g.rows || !at(c + w - 1, r + h - 1)[end]) return false; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = (r + j) * N + c + i, z = at(c + i, r + j); if (used.has(q) || !own(c + i, r + j).busy || ((i || j) && (z.T || (z.gT && !all)))) return false; } return true; };
  // item que o personagem ainda não pode pegar: a janela o deixa em tons de cinza, com o enfeite cinza
  // um risco do desenho pode parecer o enfeite cinza: dentro de um item com os dois cantos laranja, só vale o que for quase idêntico
  const whole = []; for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) if (!used.has(r * N + c) && at(c, r).T && own(c, r).busy) for (const [w, h] of SIZES) if (w * h > 1 && fits(c, r, w, h, 'B', true)) whole.push([c, r, w, h]);
  const inside = (c, r, w, h) => whole.some(([x, y, a, b]) => c >= x && r >= y && c + w <= x + a && r + h <= y + b);
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) { const a = at(c, r); if (used.has(r * N + c) || !a.gT || !a.grey) continue; for (const [w, h] of [...SIZES].reverse()) { if (!fits(c, r, w, h, 'gB')) continue; let all = true; for (let j = 0; j < h && all; j++) for (let i = 0; i < w && all; i++) all = at(c + i, r + j).grey; if (!all || (inside(c, r, w, h) && !(at(c, r).sT > 0.8 && at(c + w - 1, r + h - 1).sB > 0.72))) continue; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used.add((r + j) * N + c + i); out.push({ c, r, w, h, gold: false, dim: true }); break; } }
  // a cor do próprio item pode imitar o enfeite de baixo: primeiro os que só têm um tamanho possível, depois o maior que explica as casas em volta
  let left = []; for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) if (!used.has(r * N + c) && at(c, r).T && own(c, r).busy) left.push([c, r]);
  for (let go = true; go && left.length;) { go = false; const amb = []; for (const [c, r] of left) { let l = SIZES.filter(([w, h]) => fits(c, r, w, h, 'B', true)); if (l.length > 1) { const q = l.filter(([w, h]) => w * h === 1 || !extra(c, r, w, h)); if (q.length) l = q; } if (l.length === 1) { take(c, r, ...l[0], false); go = true; } else if (l.length) amb.push([c, r, l]); } left = amb.map(x => [x[0], x[1]]); if (!go && amb.length) { const [c, r, l] = amb[0], [w, h] = l.sort((x, y) => y[0] * y[1] - x[0] * x[1])[0]; take(c, r, w, h, false); left.shift(); go = true; } }
  if (fine) { // um dos cantos debaixo da dica: o tamanho sai do outro canto, à vista
    const under = (c, r, w, h, A, Z) => { if (c < 0 || r < 0 || c + w > N || r + h > g.rows || !at(c, r)[A] || !at(c + w - 1, r + h - 1)[Z]) return false; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const z = at(c + i, r + j); if (used.has((r + j) * N + c + i) || ((i || j) && (z.T || z.vT || z.gT)) ) return false; } return true; };
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) { if (used.has(r * N + c)) continue; if (at(c, r).T && own(c, r).busy) { const s = SIZES.filter(([w, h]) => under(c, r, w, h, 'T', 'vB')).sort((x, y) => at(c + y[0] - 1, r + y[1] - 1).oB - at(c + x[0] - 1, r + x[1] - 1).oB)[0]; if (s) take(c, r, ...s, false); } else if (at(c, r).B && own(c, r).busy) { const s = SIZES.find(([w, h]) => under(c - w + 1, r - h + 1, w, h, 'vT', 'B')); if (s) take(c - s[0] + 1, r - s[1] + 1, ...s, false); } }
  }
  // apagado, com a arte por cima dos enfeites: um bloco isolado do tamanho exato de um item. Na leitura, a arte confere o tamanho
  const lone = new Set(), loose = (a, b) => own(a, b).busy && own(a, b).bg !== 'dark' && !used.has(b * N + a) && !at(a, b).dim && !counted(pic, g, a, b); for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) if (at(c, r).dim && !used.has(r * N + c)) lone.add(r * N + c);
  for (const k of [...lone]) { const c = k % N, r = (k - c) / N; if (used.has(k)) continue; const s = SIZES.find(([w, h]) => { for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) { const inn = i >= 0 && j >= 0 && i < w && j < h, a = c + i, b = r + j; if (!inn && (i < 0 || i === w) && (j < 0 || j === h)) continue; const on = a >= 0 && b >= 0 && a < N && b < g.rows; if ((on && lone.has(b * N + a)) !== inn || (on && !inn && loose(a, b))) return false; } return true; }); if (s) { take(c, r, ...s, false); out[out.length - 1].dim = true; } }
  for (const f of out) if (f.dim) for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) lone.add((f.r + j) * N + f.c + i); out.pale = [...lone].sort((a, b) => a - b);
  // enfeite de cima sem o de baixo (algo cobrindo o canto): a arte decide o tamanho entre os que cabem
  out.open = []; for (let r = 0; r < g.rows; r++) for (let c = 0; c < N; c++) { const a = at(c, r); if (used.has(r * N + c) || !a.T || !own(c, r).busy) continue; const opts = SIZES.filter(([w, h]) => { if (c + w > N || r + h > g.rows) return false; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = (r + j) * N + c + i, z = at(c + i, r + j); if (used.has(q) || !own(c + i, r + j).busy || ((i || j) && z.T) || (z.B && (i < w - 1 || j < h - 1))) return false; } return true; }); if (opts.length) out.open.push({ c, r, opts, gold: a.t || a.l }); }
  return out;
}
/** A casa só tem tons de cinza sobre o fundo azul. */
function colorless(pic, g, c, r) { const cw = g.w / g.cols, ch = g.h / g.rows, s = pic.sample(g.x + (c + 0.05) * cw, g.y + (r + 0.05) * ch, cw * 0.9, ch * 0.9, 18, 18); let n = 0, k = 0; for (let o = 0; o < 324; o++) { const R = s[o * 3], G = s[o * 3 + 1], B = s[o * 3 + 2], mx = Math.max(R, G, B); if (mx < 30 || (B > R + 10 && B > G + 10 && mx < 75) || (G > R * 3 + 8 && G > B * 3 + 8 && mx < 75)) continue; n++; if (R - B > 14 || G - B > 14 || Math.abs(R - G) > 10 || B - R > 45) k++; } return k <= Math.max(1, n * 0.04); }
/** Item apagado sobre fundo vermelho ou verde (mouse em cima): o cinza misturado ao fundo mantém iguais as outras duas cores. */
function greyOn(pic, g, c, r, green) { const cw = g.w / g.cols, ch = g.h / g.rows, s = pic.sample(g.x + (c + 0.05) * cw, g.y + (r + 0.05) * ch, cw * 0.9, ch * 0.9, 18, 18); let k = 0; for (let o = 0; o < 324; o++) { const R = s[o * 3 + (green ? 1 : 0)], G = s[o * 3 + (green ? 0 : 1)], B = s[o * 3 + 2]; if (Math.max(R, G, B) >= 30 && (Math.abs(G - B) > 10 || G > R + 8 || R - G > 70)) k++; } return k <= 13; }
/** Moeda e omen sempre trazem o número da pilha, em branco, no canto de cima. Sem ele não é moeda. */
function counted(pic, g, c, r) { const cw = g.w / g.cols, ch = g.h / g.rows; let n = 0; for (let y = 0.06; y < 0.32; y += 0.025) for (let x = 0.03; x < 0.34; x += 0.025) { const p = [0, 1, 2].map(z => pic.mean(z, g.x + (c + x) * cw, g.y + (r + y) * ch, g.x + (c + x + 0.03) * cw, g.y + (r + y + 0.03) * ch)); if (Math.min(...p) > 135 && Math.max(...p) - Math.min(...p) < 45) n++; } return n >= 3; }
/** O que cobre a arte: bordas, enfeites, número da pilha, símbolo de adiado e anéis de encaixe. */
function cover(pic, g, f) {
  const [nx, ny] = dims(f.w, f.h), m = new Uint8Array(nx * ny).fill(1), cx = nx / f.w, cy = ny / f.h, cw = g.w / g.cols, ch = g.h / g.rows; const kill = (x, y, rd) => { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const dx = (i + 0.5) / cx - x, dy = (j + 0.5) / cy - y; if (dx * dx + dy * dy < rd * rd) m[j * nx + i] = 0; } };
  const e = 0.1; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i + 0.5) / cx, y = (j + 0.5) / cy; if (x < e || y < e || x > f.w - e || y > f.h - e || (x < 0.24 && y < 0.24) || (x > f.w - 0.24 && y > f.h - 0.24) || (f.w * f.h === 1 && x < 0.34 && y < 0.36)) m[j * nx + i] = 0; }
  if (f.gold) kill(f.w - 0.2, f.h - 0.2, 0.27); let holes = 0; for (const [c, r] of f.veil || []) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (Math.floor((i + 0.5) / cx) === c && Math.floor((j + 0.5) / cy) === r) m[j * nx + i] = 0;
  if (f.w * f.h > 1) for (let y = 0.5; y <= f.h - 0.5; y += 0.25) for (let x = 0.5; x <= f.w - 0.5; x += 0.25) { const P = (dx, dy, q) => [0, 1, 2].map(z => pic.mean(z, g.x + (f.c + x + dx - q) * cw, g.y + (f.r + y + dy - q) * ch, g.x + (f.c + x + dx + q) * cw, g.y + (f.r + y + dy + q) * ch)), L = p => (p[0] + p[1] + p[2]) / 3, flat = p => Math.max(...p) - Math.min(...p) < 24; const mid = P(0, 0, 0.14); if (L(mid) > 40 || !flat(mid)) continue; let ring = 0; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; let hi = 0; for (const q of [0.3, 0.33, 0.36, 0.39]) hi = Math.max(hi, L(P(Math.cos(a) * q, Math.sin(a) * q, 0.025))); if (hi > 52) ring++; } if (ring >= 10) { kill(x, y, 0.44); holes++; } }
  return { m, holes };
}
/** O modelo como o jogo o mostra apagado: em tons de cinza. */
function greyOf(t) { return (t.grey ??= { ...t, rgb: t.rgb.map((_, k) => { const o = k - k % 3; return t.rgb[o] * 0.3 + t.rgb[o + 1] * 0.59 + t.rgb[o + 2] * 0.11; }) }); }
/** Compara só as partes à vista; as piores 12% saem da conta (runas encaixadas, brilho, texto por cima). */
function seen(pic, g, f, list, bg) {
  if (f.dim) list = list.map(greyOf);
  const [nx, ny] = dims(f.w, f.h), { m, holes } = cover(pic, g, f), cw = g.w / g.cols, ch = g.h / g.rows, idx = []; for (let k = 0; k < m.length; k++) if (m[k]) idx.push(k); if (idx.length < m.length * 0.18) return []; const shots = [[0, 0, 0], [0.04, 0, 0], [-0.04, 0, 0], [0, 0.04, 0], [0, -0.04, 0], [0, 0, 0.03], [0, 0, -0.03]].map(([dx, dy, z]) => pic.sample(g.x + (f.c + dx + z) * cw, g.y + (f.r + dy + z) * ch, (f.w - 2 * z) * cw, (f.h - 2 * z) * ch, nx, ny));
  // média de cada cor à parte: o fundo azul é igual para todos e, na conta junta, fazia itens finos e escuros parecerem o mesmo
  const fit = (v, t, B, ids) => { const n = ids.length, a = [0, 0, 0], b = [0, 0, 0], val = (k, z) => t.rgb[k * 3 + z] * t.al[k] + B[z] * (1 - t.al[k]); for (const k of ids) for (let z = 0; z < 3; z++) { a[z] += v[k * 3 + z]; b[z] += val(k, z); } for (let z = 0; z < 3; z++) { a[z] /= n; b[z] /= n; } let ab = 0, aa = 0, bb = 0; for (const k of ids) for (let z = 0; z < 3; z++) { const p = v[k * 3 + z] - a[z], q = val(k, z) - b[z]; ab += p * q; aa += p * p; bb += q * q; } return { s: ab / (Math.sqrt(aa * bb) || 1), a, b, k: ab / (bb || 1), sd: Math.sqrt(aa / n / 3) }; };
  const B = BG[bg], first = list.map(t => [Math.max(fit(shots[0], t, B, idx).s, fit(shots[1], t, B, idx).s * 0.99, fit(shots[3], t, B, idx).s * 0.99), t]).sort((x, y) => y[0] - x[0]).slice(0, 12), out = [];
  for (const [, t] of first) { let best = -1; for (const v of shots) { const q = fit(v, t, B, idx); if (q.sd < 7) continue; const er = idx.map(k => { let d = 0; for (let z = 0; z < 3; z++) { const w = v[k * 3 + z] - q.a[z] - q.k * (t.rgb[k * 3 + z] * t.al[k] + B[z] * (1 - t.al[k]) - q.b[z]); d += w * w; } return [d, k]; }).sort((x, y) => x[0] - y[0]); const ids = er.slice(0, Math.ceil(er.length * 0.88)).map(x => x[1]); best = Math.max(best, fit(v, t, B, ids).s); } out.push({ id: t.id, s: best }); }
  out.sort((x, y) => y.s - x.s); out.holes = holes; return out;
}
const JIT = [[0, 0, 0], [0.05, 0, 0], [-0.05, 0, 0], [0, 0.05, 0], [0, -0.05, 0], [0, 0, 0.05], [0.04, 0.04, 0], [-0.04, -0.04, 0], [0.04, -0.04, 0], [-0.04, 0.04, 0], [0, 0, -0.04]];

/** g: {x,y,w,h,cols,rows}. Devolve os espaços com o melhor item e alternativas. */
function scan(data, W, H, g, templates, { min = 0.74, ritual = false } = {}) {
  const pic = data instanceof Pic ? data : new Pic(data, W, H), cw = g.w / g.cols, ch = g.h / g.rows, cells = occupied(pic, g), at = (c, r) => cells[r * g.cols + c];
  const sizes = new Map(); for (const t of templates) { const k = t.w + 'x' + t.h; if (!sizes.has(k)) sizes.set(k, []); sizes.get(k).push(t); }
  const cand = [], fr = ritual ? frames(pic, g, cells, true) : [], fixed = new Set(), found = [], blank = [];
  const look = f => { if (f.w * f.h > 1) { f.veil = []; for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) if (!at(f.c + i, f.r + j).busy) f.veil.push([i, j]); } const bgs = {}; for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) { const b = at(f.c + i, f.r + j).bg; if (b !== 'dark') bgs[b] = (bgs[b] || 0) + 1; } const bg = Object.entries(bgs).sort((a, b) => b[1] - a[1])[0]?.[0] || 'blue'; return { bg, res: seen(pic, g, f, sizes.get(f.w + 'x' + f.h) || [], bg) }; };
  const put = (f, { bg, res }) => { for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) fixed.add((f.r + j) * g.cols + f.c + i); const a = res[0], b = res.find(x => x.id !== a?.id), gap = a && b ? a.s - b.s : 1; if (!a || a.s < 0.62 || (a.s < 0.8 && gap < 0.05)) blank.push({ c: f.c, r: f.r, w: f.w, h: f.h, gold: f.gold }); else found.push({ c: f.c, r: f.r, w: f.w, h: f.h, gold: f.gold, dim: f.dim, bg, s: a.s, id: a.id, alt: res.slice(0, 5), sure: ((a.s > 0.8 && gap > 0.04) || (a.s > 0.92 && gap > 0.02)) && (f.w * f.h > 1 || a.s > 0.86) }); };
  for (const f of fr) if (!f.dim) put(f, look(f));
  for (const o of fr.open || []) { let best = null; for (const [w, h] of [...o.opts].sort((a, b) => b[0] * b[1] - a[0] * a[1])) { const f = { c: o.c, r: o.r, w, h, gold: o.gold }; let free = true; for (let j = 0; j < h && free; j++) for (let i = 0; i < w && free; i++) free = !fixed.has((o.r + j) * g.cols + o.c + i); if (!free) continue; const q = look(f), [a, b] = q.res; if (a && a.s > (w * h > 1 ? 0.82 : 0.9) && a.s - (b?.s ?? 0) > 0.12 && (w * h > 1 || (sizes.get('1x1') || []).find(t => t.id === a.id)?.area >= 0.3)) { best = { f, q }; break; } } if (best) put(best.f, best.q); else { fixed.add(o.r * g.cols + o.c); blank.push({ c: o.c, r: o.r }); } }
  // itens apagados podem estar encostados: a arte que mais combina diz o tamanho de cada um, a partir do canto de cima
  const pale = new Set(fr.pale || []); for (const k of fr.pale || []) { if (fixed.has(k)) continue; const c = k % g.cols, r = (k - c) / g.cols; let best = null; for (const [w, h] of SIZES) { let ok = c + w <= g.cols && r + h <= g.rows; for (let j = 0; j < h && ok; j++) for (let i = 0; i < w && ok; i++) { const q = (r + j) * g.cols + c + i; ok = pale.has(q) && !fixed.has(q); } if (!ok) continue; const f = { c, r, w, h, gold: false, dim: true }; let q = look(f); if (w * h === 1) { const n = look({ ...f, dim: false }); if ((n.res[0]?.s ?? 0) >= (q.res[0]?.s ?? 0)) q = n; /* moeda que já é cinza */ } const v = (q.res[0]?.s ?? 0) + Math.log2(w * h) * 0.02; if (!best || v > best.v) best = { f, q, v }; } const own = fr.find(f => f.dim && f.c === c && f.r === r); const good = best.q.res[0]?.s >= 0.75; if (own && !good) best = { f: own, q: look(own) }; if (own || good) put(best.f, best.q); }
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
  const rest = ritual ? unknown.filter(u => u.w || at(u.c, u.r).bg !== 'dark' || fr.open.some(o => o.c === u.c && o.r === u.r)) : unknown; // texto de uma dica: item nenhum fica sem fundo
  return { found, unknown: rest, frames: fr.length, hover: ritual && cells.some(z => z.bg === 'green') };
}
/** Alinha a grade usando os itens já reconhecidos com certeza (deslocamento e escala de poucos pixels). */
function refine(pic, g, found, templates) {
  const by = new Map(templates.map(t => [t.id, t])), ref = found.filter(f => f.sure && !f.dim).sort((a, b) => b.s - a.s).slice(0, 14); if (ref.length < 2) return g; const cw = g.w / g.cols, st = cw * 0.03; let best = { v: -1, g };
  const val = q => { let s = 0; const w = q.w / q.cols, hh = q.h / q.rows; for (const f of ref) { const [nx, ny] = dims(f.w, f.h); s += dot(norm(pic.sample(q.x + f.c * w, q.y + f.r * hh, f.w * w, f.h * hh, nx, ny), mask(f.w, f.h)), by.get(f.id).v[f.bg].full); } return s / ref.length; };
  for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) { const q = { ...g, x: g.x + dx * st, y: g.y + dy * st }, v = val(q); if (v > best.v) best = { v, g: q }; }
  const b0 = best.g; for (const d of [-3, -2, -1, 1, 2, 3]) for (const ax of ['w', 'h']) { const q = { ...best.g, [ax]: b0[ax] + d * st }, v = val(q); if (v > best.v + 1e-4) best = { v, g: q }; }
  return best.g;
}
/** Número de pilha no meio de um item grande: são dois itens, a grade está torta. */
function inner(pic, g, f) { for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) if ((i || j) && counted(pic, g, f.c + i, f.r + j)) return true; return false; }
/** Ritual: ajusta a grade em poucos pixels até os enfeites dos cantos caírem no lugar. Fica com o meio da faixa em que mais molduras fecham. */
function align(pic, g) {
  const st = g.w / g.cols * 0.02, val = q => { const f = frames(pic, q, occupied(pic, q)), n = f; return n.reduce((a, x) => a + x.w * x.h - (x.w * x.h > 1 && inner(pic, q, x) ? 1.5 : 0), 0) - n.length * 0.3 - f.open.length; }; // área explicada: partir um item em dois nunca vale mais
  let best = [], top = -1e9; for (const z of [0, -0.004, 0.004]) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const q = { ...g, x: g.x + i * st - g.w * z / 2, y: g.y + j * st - g.h * z / 2, w: g.w * (1 + z), h: g.h * (1 + z) }, v = val(q); if (v > top + 0.01) { top = v; best = [q]; } else if (v > top - 0.01) best.push(q); }
  const m = k => best.reduce((a, q) => a + q[k], 0) / best.length, c = { ...g, x: m('x'), y: m('y'), w: m('w'), h: m('h') }; if (val(c) >= top - 0.01) return c; const d = q => Math.hypot(q.x - c.x, q.y - c.y, q.w - c.w); return best.sort((a, b) => d(a) - d(b))[0];
}
/**
 * Conferência final das casas de 1×1: compara só as partes à vista, sem o número da pilha, do nível ou de usos. Medido numa aba real: item certo dá 0,88 ou mais; ícone que o app não conhece, até 0,79.
 * Palpite reprovado vira desconhecido, em vez de um item parecido; casa desconhecida que passa vira item (tabuletas, por exemplo).
 */
const STRICT = 0.86;
function confirm(pic, g, r, templates) {
  const list = templates.filter(t => t.w === 1 && t.h === 1), cells = occupied(pic, g), found = [], unknown = [], multi = new Set(); for (const f of r.found) if (f.w * f.h > 1) for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) multi.add((f.r + j) * g.cols + f.c + i);
  const check = (c, y) => { const bg = cells[y * g.cols + c].bg; return { bg: bg === 'dark' ? 'blue' : bg, res: seen(pic, g, { c, r: y, w: 1, h: 1 }, list, bg === 'dark' ? 'blue' : bg) }; };
  const item = (c, y, { bg, res }, sure) => ({ c, r: y, w: 1, h: 1, bg, s: res[0].s, id: res[0].id, alt: res.slice(0, 5), sure });
  for (const f of r.found) { if (f.w * f.h > 1) { found.push(f); continue; } const q = check(f.c, f.r), [a, b] = q.res; if (!a || a.s < STRICT) { unknown.push({ c: f.c, r: f.r }); continue; } found.push(item(f.c, f.r, q, (f.sure && a.id === f.id) || (a.s > 0.9 && a.s - (b?.s ?? 0) > 0.04))); }
  for (const u of r.unknown) { if ((u.w || 1) * (u.h || 1) > 1 || multi.has(u.r * g.cols + u.c)) { unknown.push(u); continue; } const q = check(u.c, u.r), [a, b] = q.res; if (a && a.s >= STRICT + 0.03) found.push(item(u.c, u.r, q, a.s > 0.9 && a.s - (b?.s ?? 0) > 0.04)); else unknown.push(u); }
  found.sort((a, b) => a.r - b.r || a.c - b.c); return { ...r, found, unknown };
}
const near = (g, W, H) => g.x > -3 && g.y > -3 && g.x + g.w < W + 3 && g.y + g.h < H + 3;
/**
 * Quase nenhum item reconhecido numa aba com itens: a grade pode ter encaixado no meio das casas, onde elas também parecem ocupadas.
 * Tenta o lugar padrão da janela e deslocamentos de frações de casa; só troca se reconhecer com certeza muito mais itens.
 */
function rescue(pic, W, H, g, r, templates, opt) {
  const sure = z => z.found.reduce((a, f) => a + (f.sure ? f.w * f.h : 0), 0), miss = z => z.unknown.reduce((a, u) => a + (u.w || 1) * (u.h || 1), 0) + z.found.reduce((a, f) => a + (f.sure ? 0 : f.w * f.h), 0), n0 = sure(r), m0 = miss(r); if (m0 < 4 || n0 * 4 > m0) return { g, r };
  const cw = g.w / g.cols, ch = g.h / g.rows, home = opt.home ? spot(opt.home, W, H) : null, tries = home && home.cols === g.cols && home.rows === g.rows ? [{ ...g, x: home.x, y: home.y, w: home.w, h: home.h }] : []; for (const k of [-1 / 3, 1 / 3, -1 / 6, 1 / 6, 1 / 2]) tries.push({ ...g, x: g.x + k * cw }, { ...g, y: g.y + k * ch });
  let best = { g, r }, top = Math.max(2, n0 * 2); for (const q of tries) { if (!near(q, W, H)) continue; const z = scan(pic, W, H, q, templates, opt), v = sure(z); if (v > top) { top = v; best = { g: q, r: z }; } if (v > 3 && v * 2 > miss(z)) break; }
  return best;
}
/** Lê uma grade em duas passadas: acha itens certos, alinha e lê de novo. */
function read(data, W, H, g, templates, opt) { const pic = new Pic(data, W, H); if (opt?.ritual) g = align(pic, g); let r = scan(pic, W, H, g, templates, opt); let off = false; if (!opt?.ritual) { const q = rescue(pic, W, H, g, r, templates, opt || {}); off = q.g !== g; g = q.g; r = q.r; }
  const good = z => z.found.reduce((a, f) => a + (f.sure ? f.s * f.w * f.h : 0), 0) - z.unknown.length * 0.3 + (z.frames || 0) * 0.8;
  if (opt?.auto || off) { const g0 = g; let top = good(r); for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { const q = { ...g0, x: g0.x + i * g0.w / g0.cols, y: g0.y + j * g0.h / g0.rows }; if (q.x < -3 || q.y < -3 || q.x + q.w > W + 3 || q.y + q.h > H + 3) continue; const z = scan(pic, W, H, q, templates, opt), v = good(z); if (v > top + 0.5) { top = v; r = z; g = q; } } } const g2 = refine(pic, g, r.found, templates); if (g2 !== g) { const q = scan(pic, W, H, g2, templates, opt); const sum = z => z.found.reduce((a, f) => a + f.s, 0); if (sum(q) >= sum(r) - 0.3) { r = q; g = g2; } } return { ...(opt?.ritual ? r : confirm(pic, g, r, templates)), grid: g }; }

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

module.exports = { locate, SPOT, spot, snap, seek, plain, halves, frames, align, cover, read, refine, free, CELL, HEIGHTS, Pic, template, scan, findGrid, occupied, dims };
