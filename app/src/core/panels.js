'use strict';
// Acha na tela inteira o painel de recompensas da Expedition e o de opções do Well of Souls, pelo desenho deles. Sem marcação do usuário.

/** Maior trecho seguido de `ok(i)` numa linha de n pontos, aceitando falhas de até `gap`. */
function run(n, ok, gap) { let best = null, a = -1, last = -1; for (let i = 0; i <= n; i++) { if (i < n && ok(i)) { if (a < 0) a = i; last = i; } else if (a >= 0 && (i === n || i - last > gap)) { if (!best || last - a > best[1] - best[0]) best = [a, last]; a = -1; } } return best; }
const mid = l => [...l].sort((a, b) => a - b)[l.length >> 1];

/** Expedition: tiras claras de papel, uma por recompensa, alinhadas. `S`: altura da tela do jogo, que numa imagem recortada não é a da imagem. `t`: brilho da imagem, 1 é o normal. */
function strips(d, W, H, S, t, wide) {
  const st = Math.max(1, Math.round(S / 540)), n = Math.floor((wide ? W : Math.min(W, H * 0.9)) / st), rows = []; const paper = (x, y) => { const k = (y * W + x) * 4, r = d[k], g = d[k + 1], b = d[k + 2]; return r > 125 * t && g > 118 * t && b > 95 * t && r - b < 70 * t && r >= b - 6; };
  for (let y = 0; y < H; y += st) { const q = run(n, i => paper(i * st, y), Math.ceil(S * 0.035 / st)); if (q && (q[1] - q[0]) * st > S * 0.24 && (q[1] - q[0]) * st < S * 0.6) { let c = 0; for (let i = q[0]; i <= q[1]; i++) if (paper(i * st, y)) c++; if (c / (q[1] - q[0] + 1) > 0.46) rows.push({ y, a: q[0] * st, b: q[1] * st }); } }
  if (!rows.length) return null; const list = []; for (const r of rows) { const l = list[list.length - 1]; if (l && r.y - l.y1 <= Math.max(st * 3, S * 0.008)) { l.y1 = r.y; l.r.push(r); } else list.push({ y0: r.y, y1: r.y, r: [r] }); }
  const ok = list.filter(b => b.y1 - b.y0 > S * 0.011 && b.y1 - b.y0 < S * 0.07).map(b => ({ ...b, a: mid(b.r.map(x => x.a)), b: mid(b.r.map(x => x.b)) })); if (!ok.length) return null;
  // as tiras têm as mesmas bordas
  const right = mid(ok.map(b => b.b)), left = mid(ok.map(b => b.a)), same = ok.filter(b => Math.abs(b.b - right) < S * 0.06 && Math.abs(b.a - left) < S * 0.05); if (!same.length) return null; const pad = Math.round(S * 0.004), x = Math.max(0, Math.min(...same.map(b => b.a)) - pad), y = Math.max(0, same[0].y0 - pad), x1 = Math.min(W, right + pad * 2), y1 = Math.min(H, same[same.length - 1].y1 + pad);
  if (same.length > 2) { const p = mid(same.slice(1).map((b, k) => b.y0 - same[k].y0)), hh = mid(same.map(b => b.y1 - b.y0)); for (let k = same.length - 1; k > 0; k--) { const g = same[k].y0 - same[k - 1].y0, m = Math.round(g / p); if (p > hh && m > 1 && m < 6 && Math.abs(g / p - m) < 0.15) for (let z = m - 1; z > 0; z--) { const y0 = Math.round(same[k - 1].y0 + g * z / m); same.splice(k, 0, { ...same[k - 1], y0, y1: y0 + hh }); } } }
  // o nome fica encostado à direita, longe dos símbolos das runas: anda para a esquerda até o primeiro vão largo
  const bars = same.map(b => { const th = b.y1 - b.y0, a0 = Math.round(b.y0 + th * 0.16), a1 = Math.round(b.y1 - th * 0.14), end = right - Math.round(S * 0.003), ink = q => { let n = 0; for (let r = a0; r <= a1; r++) { const k = (r * W + q) * 4; if (d[k] + d[k + 1] + d[k + 2] < 270 * t) n++; } return n >= 2; }; let from = end, last = end; for (let q = end; q > b.a; q--) { if (ink(q)) { from = q; last = q; } else if (last - q > S * 0.034) break; } const l = Math.max(b.a, from - Math.round(S * 0.008)); return { x: l - x, y: b.y0 - y, w: end + Math.round(S * 0.004) - l, h: th }; }).filter(b => b.w > S * 0.03);
  // lista de verdade: tiras da mesma altura, no formato certo e a espaços iguais, todas com texto à direita
  const hs = same.map(b => b.y1 - b.y0), h = mid(hs), gaps = same.slice(1).map((b, k) => b.y0 - same[k].y0), pitch = gaps.length ? mid(gaps) : 0, form = (right - left) / Math.max(1, h);
  const good = same.length > 1 && form > 9 && form < 18 && hs.every(v => Math.abs(v - h) <= Math.max(st * 2, h * 0.25)) && pitch < h * 1.7 && gaps.every(g => Math.abs(g / pitch - Math.round(g / pitch)) < 0.15) && bars.length === same.length;
  return { x, y, w: x1 - x, h: y1 - y, n: same.length, bars, good };
}
/** A tela inteira com o brilho normal quase sempre basta. Depois, imagem mais escura ou mais clara (HDR, gama do jogo) e imagem recortada, em que só aparece parte da tela. */
function rewards(d, W, H) {
  const T = [1, 0.8, 0.65, 0.5, 1.2, 1.4], SC = []; for (let q = 420; q < 2600; q *= 1.17) SC.push(q);
  const best = (l, wide) => l.map(([q, t]) => [strips(d, W, H, q, t, wide), q]).filter(r => r[0]?.good).sort((a, b) => b[0].n - a[0].n)[0], every = (q, wide) => best(T.map(t => [q, t]), wide);
  let f = every(H); if (!f) { f = best(SC.map(q => [q, 1]), true) || best(SC.flatMap(q => T.slice(1).map(t => [q, t])), true); if (f) f = every(f[1], true); }
  const r = f ? f[0] : strips(d, W, H, H, 1); if (r) delete r.good; return r;
}



/** Well of Souls: o espaço do item, sempre 2×4, tem uma borda verde-limão brilhante; as opções ficam na caixa logo abaixo, em proporção fixa a ele. */
function well(d, W, H) {
  const st = Math.max(1, Math.round(H / 720)), lime = (x, y) => { const k = (y * W + x) * 4, r = d[k], g = d[k + 1], b = d[k + 2]; return g > 92 && r > g * 0.76 && r <= g + 4 && b < g * 0.56; }, near = (x, y) => { for (const e of [-2, -1, 0, 1, 2]) { const q = x + e * st; if (q >= 0 && q < W && lime(q, y)) return true; } return false; }, cols = [], n = Math.floor(H / st);
  for (let x = st; x < W - st; x += st) { const q = run(n, i => near(x, i * st), Math.ceil(H * 0.03 / st)); if (!q) continue; const len = (q[1] - q[0]) * st; if (len < H * 0.1 || len > H * 0.45) continue; let c = 0; for (let i = q[0]; i <= q[1]; i++) if (near(x, i * st)) c++; if (c / (q[1] - q[0] + 1) > 0.5) cols.push({ x, a: q[0] * st, b: q[1] * st, c }); }
  let best = null; for (const p of cols) for (const q of cols) { const u = q.x - p.x; if (u < H * 0.06 || u > H * 0.24 || Math.abs(p.a - q.a) > u * 0.35) continue; const top = Math.min(p.a, q.a), low = Math.max(p.b, q.b), bot = top + u * 1.88; if ((low - top) / u < 1.35 || (low - top) / u > 2.3) continue; let dark = 0, t = 0; for (let i = 1; i < 10; i++) for (let j = 1; j < 14; j++) { const k = (Math.round(top + (bot - top) * j / 14) * W + Math.round(p.x + u * i / 10)) * 4; t++; if (!(d[k + 1] > 90 && d[k + 1] > d[k + 2] + 40)) dark++; } if (dark / t < 0.85) continue; const s = (p.c + q.c) * st / H + dark / t; if (!best || s > best.s) best = { s, cx: (p.x + q.x) / 2, u, top, bot }; }
  if (!best) return null; const { cx, u, bot } = best, x = Math.max(0, Math.round(cx - u * 2.08)), y = Math.max(0, Math.round(bot + u * 0.1)), x1 = Math.min(W, Math.round(cx + u * 2.08)), y1 = Math.min(H, Math.round(bot + u * 2.08)); return x1 - x > 60 && y1 - y > 40 ? { x, y, w: x1 - x, h: y1 - y, slot: best } : null;
}
module.exports = { rewards, well };
