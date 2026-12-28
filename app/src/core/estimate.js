'use strict';
// Estimativa a partir de anúncios comparáveis e um modelo local (vizinhos próximos) que aprende com as consultas do usuário.
const { weightedMedian } = require('./exchange'), G = require('./gamedata'), V = require('./value');
const CUR = { exalted: 'exalted', divine: 'divine', chaos: 'chaos' };

/** Converte qualquer preço para exalted. rateOf(tag) devolve o valor de 1 unidade em exalted, ou null. */
function toEx(price, rateOf) { if (!price) return null; const r = price.currency === 'exalted' ? 1 : rateOf(price.currency); return r ? price.amount * r : null; }

/** Quão parecido o anúncio é com o item, só nos filtros ligados (0..1). O que pesa mais no preço conta mais. */
function similarity(l, model) {
  const on = (model.stats || []).filter(s => s.on && s.value && s.option === undefined && !s.open), pr = (model.props || []).filter(p => p.on && l.ext?.[p.key]); let s = 0, n = 0, tot = null; const w = f => (f.score ? 0.4 + f.score / 6 : 1), put = (f, v, x) => { if (!v) return; s += w(f) * ratio(Math.abs(v), Math.abs(x)); n += w(f); };
  for (const f of on) {
    if (f.sum) put(f, l.mods.filter(x => x.id && f.id.includes(x.id)).reduce((a, x) => a + Math.abs(x.value || 0), 0), f.value);
    else if (f.pseudo) { tot ??= V.fold(features(l.mods, null, G.idToStat, true)); put(f, tot[f.ref], f.value); }
    else put(f, l.mods.find(x => x.id && f.id.includes(x.id))?.value, f.value);
  }
  for (const p of pr) put(p, l.ext[p.key], p.value);
  return n ? s / n : 0.7;
}
const ratio = (a, b) => { const r = Math.min(a, b) / Math.max(a, b); return Number.isFinite(r) ? r * r : 0; };

/** Anúncio parado há dias mostra o que ninguém pagou: conta menos. */
const fresh = (at, now) => { const d = at ? (now - at) / 864e5 : 0; return d <= 2 ? 1 : Math.max(0.4, 1 - (d - 2) * 0.06); };
/** Só os mais baratos dizem o preço: os seguintes são cada vez mais caros, e carregar mais anúncios não pode encarecer o item. */
const NEAR = 10, FEW = 5;
function estimate(listings, model, rateOf, now = Date.now()) {
  const seen = new Set(); let rows = [], lost = 0;
  for (const l of listings) {
    const ex = toEx(l.price, rateOf); if (!ex && l.price?.amount > 0 && !l.gone) lost++; if (!ex || l.gone) continue;
    if (seen.has(l.seller)) continue; seen.add(l.seller); // um preço por vendedor
    rows.push({ ex, sim: similarity(l, model), std: !!CUR[l.price.currency], l });
  }
  rows.sort((a, b) => a.ex - b.ex);
  const removed = [];
  // iscas: muito abaixo dos próximos anúncios
  while (rows.length >= 4) { const next = rows.slice(1, 6).map(r => r.ex), med = next[Math.floor(next.length / 2)]; if (rows[0].ex < med * 0.4 || (!rows[0].std && rows[0].ex < med * 0.7)) removed.push(rows.shift()); else break; }
  if (!rows.length) return null; rows = rows.slice(0, NEAR);
  const n = rows.length, w = rows.map((r, i) => [r.ex, (0.35 + r.sim) / (1 + i * 0.18) * fresh(r.l.at, now)]);
  const mid = weightedMedian(w), low = rows[0].ex, high = rows[Math.min(n - 1, Math.max(1, Math.ceil(n * 0.6)))]?.ex ?? mid;
  const spread = high / Math.max(low, 1e-9), sim = rows.reduce((a, r) => a + r.sim, 0) / n;
  let score = Math.min(n, 10) / 10 * 45 + (spread < 1.5 ? 35 : spread < 2.5 ? 22 : spread < 4 ? 10 : 0) + sim * 20;
  if (n < 3) score = Math.min(score, 30); else if (n < FEW) score = Math.min(score, 67); // com poucos vendedores, preços iguais não provam nada
  if (lost >= n) score = Math.min(score, 30); // a maior parte dos preços ficou de fora
  return { low, mid, high, n, lost, removed: removed.map(r => r.l.id), score: Math.round(score), level: score >= 68 ? 'high' : score >= 42 ? 'medium' : 'low', few: n < FEW, source: 'anúncios' };
}

/** Características numéricas de um item: atributos por referência + DPS/defesas. `all`: com runas e encantos, que também entram nos totais do site. */
function features(mods, props, idToStat, all) {
  const f = {};
  for (const m of mods) { const ref = m.ref || (m.id && idToStat.get(m.id)?.r); if (!ref || (!all && ['rune', 'enchant'].includes(m.type))) continue; f[ref] = (f[ref] || 0) + Math.abs(m.value ?? 1); }
  // os anúncios já trazem dano e defesa com 20% de qualidade: o item precisa vir na mesma conta
  for (const k of ['dps', 'pdps', 'edps', 'ar', 'ev', 'es']) if (props?.[k]) f['@' + k] = k === 'dps' && props.pdps20 ? props.dps - props.pdps + props.pdps20 : props[k + '20'] || props[k];
  return f;
}
function likeness(a, b, imp) {
  let num = 0, den = 0;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const w = k[0] === '@' ? 2 : imp ? imp(k) : 1; den += w; if (a[k] && b[k]) num += w * ratio(a[k], b[k]); }
  return den ? num / den : 0;
}

class Learner {
  constructor(data) { this.rows = data?.rows || []; this.ids = new Set(this.rows.map(r => r.i)); }
  add(row) { if (this.ids.has(row.i)) { const o = this.rows.find(r => r.i === row.i); o.p = row.p; o.t = row.t; if (row.f) o.f = row.f; return; } this.rows.push(row); this.ids.add(row.i); if (this.rows.length > 20000) { const d = this.rows.splice(0, 2000); d.forEach(r => this.ids.delete(r.i)); } }
  /** Resposta instantânea, sem consultar o site. null quando não há base suficiente. */
  predict({ league, key, f, imp, now = Date.now() }) {
    const near = [];
    for (const r of this.rows) { if (r.l !== league || r.k !== key) continue; const age = (now - r.t) / 864e5; if (age > 14) continue; const s = likeness(f, r.f, imp); if (s >= 0.45) near.push([r.p, s ** 3 * 0.5 ** (age / 3), s]); }
    if (near.length < 6) return null;
    near.sort((a, b) => b[1] - a[1]); const top = near.slice(0, 15);
    const sorted = top.map(x => x[0]).sort((a, b) => a - b);
    const best = top.reduce((a, x) => a + x[2], 0) / top.length;
    return { low: sorted[Math.floor(sorted.length * 0.2)], mid: weightedMedian(top.map(x => [x[0], x[1]])), high: sorted[Math.floor(sorted.length * 0.75)], n: top.length, score: Math.round(best * 80), level: best > 0.75 && top.length >= 10 ? 'medium' : 'low', source: 'modelo local' };
  }
  /** Anúncios vistos deste tipo de item, ainda recentes. */
  of(league, key, now = Date.now()) { return this.rows.filter(r => r.l === league && r.k === key && r.p > 0 && now - r.t < 14 * 864e5); }
  dump() { return { rows: this.rows }; }
}
module.exports = { estimate, similarity, toEx, features, likeness, Learner };
