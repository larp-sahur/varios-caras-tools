'use strict';
// Itens do câmbio do jogo cujo preço sobe e desce bastante na semana e que têm negócio de sobra. Só usa o histórico oficial que o app já baixa.
const BIN = 4 * 3600;
const quant = (v, q) => { const s = [...v].sort((a, b) => a - b), k = (s.length - 1) * q, i = Math.floor(k); return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (k - i); };
const med3 = v => v.map((x, i) => (i && i < v.length - 1 ? [v[i - 1], x, v[i + 1]].sort((a, b) => a - b)[1] : x));
/** Blocos de 4 h com a média por volume: as últimas 24 h vêm de hora em hora e o resto a cada 4 h, e sem isso o dia de hoje pesaria mais. Horas com quase nada negociado saem. */
function bins(series, key) {
  const pts = series.filter(p => p[key] > 0 && p.q > 0); if (!pts.length) return []; const least = quant(pts.map(p => p.q), 0.5) * 0.1, m = new Map();
  for (const p of pts) { if (p.q < least) continue; const b = Math.floor(p.h / BIN), e = m.get(b) || [0, 0]; e[0] += p[key] * p.q; e[1] += p.q; m.set(b, e); }
  return [...m].sort((a, b) => a[0] - b[0]).map(([b, [s, q]]) => ({ h: b * BIN, v: s / q }));
}
/** Quantas vezes o preço virou, contando só movimentos de pelo menos `min`. */
function legs(v, min) {
  let n = 0, dir = 0, hi = v[0], lo = v[0];
  for (const x of v) { if (dir >= 0) hi = Math.max(hi, x); if (dir <= 0) lo = Math.min(lo, x); if (dir !== 1 && x - lo >= min) { dir = 1; n++; hi = x; } else if (dir !== -1 && hi - x >= min) { dir = -1; n++; lo = x; } }
  return n;
}
/** Piso e teto (10% e 90%, para um pico isolado não contar), amplitude, onde o preço de agora está e idas e vindas. */
function measure(b, now) {
  if (b.length < 10 || !(now > 0)) return null; const v = b.map(x => x.v), s = med3(v), lo = quant(s, 0.1), hi = quant(s, 0.9); if (!(lo > 0) || !(hi > lo)) return null;
  const n = legs(s, (hi - lo) * 0.6); return { lo, hi, swing: hi / lo - 1, pos: Math.max(0, Math.min(1, (now - lo) / (hi - lo))), change: now / v[0] - 1, legs: n, way: n >= 3 ? 'both' : s.at(-1) > s[0] ? 'up' : 'down', pts: v, days: Math.max(1, Math.round((b.at(-1).h - b[0].h) / 86400)) };
}
/** Amplitude vale até 150%; mais negócio e ir e voltar (em vez de só cair ou só subir) põem na frente. */
const score = r => Math.min(r.swing, 1.5) * (r.day >= 100 ? 1.5 : r.day >= 20 ? 1.2 : 1) * (r.way === 'both' ? 1.25 : 0.5);
/** items: [{ id, ids, item }]. `day`: quanto foi negociado em 24 h, em divine. */
function swings(items, exchange, { minSwing = 0.1, minDay = 2 } = {}) {
  const rates = exchange.rates(), out = []; if (!rates) return out;
  for (const { id, ids, item } of items) {
    const p = exchange.price(ids); if (!p?.traded || !(p.ex > 0)) continue; const day = p.traded * p.ex / rates.divine; if (day < minDay) continue;
    // o que custa perto de um divine ou mais é medido em divine: senão a queda do exalted pareceria alta do item
    const div = p.ex >= rates.divine * 0.3 && Math.abs(p.ex / rates.divine - 1) > 1e-9, k = div ? rates.divine : 1, m = measure(bins(exchange.series(ids), div ? 'div' : 'ex'), p.ex / k); if (!m || m.swing < minSwing) continue;
    out.push({ id, item, ex: p.ex, ...m, lo: m.lo * k, hi: m.hi * k, div, vol: p.traded, day });
  }
  return out.map(r => ({ ...r, score: score(r) })).sort((a, b) => b.score - a.score);
}
module.exports = { swings, measure, bins, legs };
