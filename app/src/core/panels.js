'use strict';
// Acha na tela inteira o painel de recompensas da Expedition e o de opções do Well of Souls, pelo desenho deles. Sem marcação do usuário.

/** Maior trecho seguido de `ok(i)` numa linha de n pontos, aceitando falhas de até `gap`. */
function run(n, ok, gap) { let best = null, a = -1, last = -1; for (let i = 0; i <= n; i++) { if (i < n && ok(i)) { if (a < 0) a = i; last = i; } else if (a >= 0 && (i === n || i - last > gap)) { if (!best || last - a > best[1] - best[0]) best = [a, last]; a = -1; } } return best; }
const mid = l => [...l].sort((a, b) => a - b)[l.length >> 1];

/** Expedition: tiras claras de papel, uma por recompensa, alinhadas no painel da esquerda. Devolve a área das tiras, em pixels. */
function rewards(d, W, H) {
  const st = Math.max(1, Math.round(H / 540)), n = Math.floor(Math.min(W, H * 0.9) / st), rows = []; const paper = (x, y) => { const k = (y * W + x) * 4, r = d[k], g = d[k + 1], b = d[k + 2]; return r > 125 && g > 118 && b > 95 && r - b < 70 && r >= b - 6; };
  for (let y = 0; y < H; y += st) { const q = run(n, i => paper(i * st, y), Math.ceil(H * 0.035 / st)); if (q && (q[1] - q[0]) * st > H * 0.24 && (q[1] - q[0]) * st < H * 0.6) { let c = 0; for (let i = q[0]; i <= q[1]; i++) if (paper(i * st, y)) c++; if (c / (q[1] - q[0] + 1) > 0.46) rows.push({ y, a: q[0] * st, b: q[1] * st }); } }
  if (!rows.length) return null; const strips = []; for (const r of rows) { const l = strips[strips.length - 1]; if (l && r.y - l.y1 <= Math.max(st * 3, H * 0.008)) { l.y1 = r.y; l.r.push(r); } else strips.push({ y0: r.y, y1: r.y, r: [r] }); }
  const ok = strips.filter(b => b.y1 - b.y0 > H * 0.011 && b.y1 - b.y0 < H * 0.07).map(b => ({ ...b, a: mid(b.r.map(x => x.a)), b: mid(b.r.map(x => x.b)) })); if (!ok.length) return null;
  // as tiras têm as mesmas bordas
  const right = mid(ok.map(b => b.b)), left = mid(ok.map(b => b.a)), same = ok.filter(b => Math.abs(b.b - right) < H * 0.06 && Math.abs(b.a - left) < H * 0.05); if (!same.length) return null; const pad = Math.round(H * 0.004), x = Math.max(0, Math.min(...same.map(b => b.a)) - pad), y = Math.max(0, same[0].y0 - pad), x1 = Math.min(W, right + pad * 2), y1 = Math.min(H, same[same.length - 1].y1 + pad);
  // o nome fica encostado à direita, longe dos símbolos das runas: anda para a esquerda até o primeiro vão largo
  const bars = same.map(b => { const t = b.y1 - b.y0, a0 = Math.round(b.y0 + t * 0.16), a1 = Math.round(b.y1 - t * 0.14), end = right - Math.round(H * 0.003), ink = q => { let n = 0; for (let r = a0; r <= a1; r++) { const k = (r * W + q) * 4; if (d[k] + d[k + 1] + d[k + 2] < 270) n++; } return n >= 2; }; let from = end, last = end; for (let q = end; q > b.a; q--) { if (ink(q)) { from = q; last = q; } else if (last - q > H * 0.034) break; } const l = Math.max(b.a, from - Math.round(H * 0.008)); return { x: l - x, y: b.y0 - y, w: end + Math.round(H * 0.004) - l, h: t }; }).filter(b => b.w > H * 0.03);
  return { x, y, w: x1 - x, h: y1 - y, n: same.length, bars };
}

/** Well of Souls: o espaço do item, sempre 2×4, tem uma borda verde-limão brilhante; as opções ficam na caixa logo abaixo, em proporção fixa a ele. */
function well(d, W, H) {
  const st = Math.max(1, Math.round(H / 720)), lime = (x, y) => { const k = (y * W + x) * 4, r = d[k], g = d[k + 1], b = d[k + 2]; return g > 92 && r > g * 0.76 && r <= g + 4 && b < g * 0.56; }, near = (x, y) => { for (const e of [-2, -1, 0, 1, 2]) { const q = x + e * st; if (q >= 0 && q < W && lime(q, y)) return true; } return false; }, cols = [], n = Math.floor(H / st);
  for (let x = st; x < W - st; x += st) { const q = run(n, i => near(x, i * st), Math.ceil(H * 0.03 / st)); if (!q) continue; const len = (q[1] - q[0]) * st; if (len < H * 0.1 || len > H * 0.45) continue; let c = 0; for (let i = q[0]; i <= q[1]; i++) if (near(x, i * st)) c++; if (c / (q[1] - q[0] + 1) > 0.5) cols.push({ x, a: q[0] * st, b: q[1] * st, c }); }
  let best = null; for (const p of cols) for (const q of cols) { const u = q.x - p.x; if (u < H * 0.06 || u > H * 0.24 || Math.abs(p.a - q.a) > u * 0.35) continue; const top = Math.min(p.a, q.a), low = Math.max(p.b, q.b), bot = top + u * 1.88; if ((low - top) / u < 1.35 || (low - top) / u > 2.3) continue; let dark = 0, t = 0; for (let i = 1; i < 10; i++) for (let j = 1; j < 14; j++) { const k = (Math.round(top + (bot - top) * j / 14) * W + Math.round(p.x + u * i / 10)) * 4; t++; if (!(d[k + 1] > 90 && d[k + 1] > d[k + 2] + 40)) dark++; } if (dark / t < 0.85) continue; const s = (p.c + q.c) * st / H + dark / t; if (!best || s > best.s) best = { s, cx: (p.x + q.x) / 2, u, top, bot }; }
  if (!best) return null; const { cx, u, bot } = best, x = Math.max(0, Math.round(cx - u * 2.08)), y = Math.max(0, Math.round(bot + u * 0.1)), x1 = Math.min(W, Math.round(cx + u * 2.08)), y1 = Math.min(H, Math.round(bot + u * 2.08)); return x1 - x > 60 && y1 - y > 40 ? { x, y, w: x1 - x, h: y1 - y, slot: best } : null;
}
module.exports = { rewards, well };
