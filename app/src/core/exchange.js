'use strict';
const { tr } = require('./i18n');
// Preços do Currency Exchange do próprio jogo: resumos por hora publicados pela GGG
// (https://www.pathofexile.com/developer/docs/reference, "Currency Exchange").
const API = 'https://web.poecdn.com/api/currency-exchange/poe2';
const H = 3600;
const EX = 'Currency/CurrencyAddModToRare', DIV = 'Currency/CurrencyModValues', CHAOS = 'Currency/CurrencyRerollRare';
const MONEY = [DIV, CHAOS, EX];
const short = id => id.replace(/^Metadata\/Items\//, '');

/** Resumo de uma hora -> { liga: { item: [[qtd, moedaPaga, qtdPaga], ...] } } só com as três moedas principais. */
function compact(digest, league) {
  const out = {};
  for (const m of digest.markets || []) {
    if (m.league !== league || m.market_pair?.length !== 2) continue;
    const [a, b] = m.market_pair;
    for (const [item, paid] of [[a, b], [b, a]]) {
      const i = short(item), p = short(paid), rp = MONEY.indexOf(p), ri = MONEY.indexOf(i);
      if (rp < 0 || (ri >= 0 && ri > rp)) continue;
      const qi = m.volume_traded?.[item] || 0, qp = m.volume_traded?.[paid] || 0;
      if (qi > 0 && qp > 0) (out[i] ??= []).push([qi, rp, qp]);
    }
  }
  return out;
}
const weightedMedian = v => { v = [...v].sort((a, b) => a[0] - b[0]); const half = v.reduce((s, x) => s + x[1], 0) / 2; let s = 0; for (const [x, w] of v) { s += w; if (s >= half) return x; } return null; };
const pair = (hr, id, r) => { const t = hr?.[id]?.find(x => x[1] === r); return t ? t[2] / t[0] : null; };

/** Taxas em exalted: usa a hora mais recente que as tenha. */
function rates(hours, upTo = Infinity) {
  let d = null, c = null, dc = null;
  for (const h of Object.keys(hours).map(Number).filter(h => h <= upTo).sort((a, b) => b - a)) {
    d ??= pair(hours[h], DIV, 2); c ??= pair(hours[h], CHAOS, 2); dc ??= pair(hours[h], DIV, 1); if (d && c && dc) break;
  }
  if (!d && dc && c) d = dc * c;
  return d ? { divine: d, chaos: c || null, exalted: 1 } : null;
}

/** Taxas de uma hora só. O resumo de uma hora não muda depois de pronto, então a conta é feita uma vez. */
const HOUR = new WeakMap(), hourRates = hr => { let r = HOUR.get(hr); if (r === undefined) HOUR.set(hr, r = rates({ 0: hr })); return r; };

/** Mediana ponderada; horas recentes pesam mais (meia-vida de 2 h) e param quando há volume suficiente. */
function price(hours, ids, span = 24) {
  if (!ids?.length) return null; // item que não é negociado na troca de moedas
  const keys = Object.keys(hours).map(Number).sort((a, b) => b - a); if (!keys.length) return null;
  const now = rates(hours); if (!now) return null;
  if (ids.includes(EX)) return { ex: 1, traded: null, newest: keys[0] };
  if (ids.includes(DIV)) return { ex: now.divine, traded: vol(hours, ids, span), newest: keys[0] };
  if (ids.includes(CHAOS) && now.chaos) return { ex: now.chaos, traded: vol(hours, ids, span), newest: keys[0] };
  const vals = []; let got = 0;
  for (const h of keys) {
    if (h < keys[0] - span * H || got >= 100) break;
    const w = 0.5 ** ((keys[0] - h) / H / 2), r = hourRates(hours[h]) || now;
    for (const id of ids) for (const [q, m, p] of hours[h][id] || []) { const worth = m === 0 ? r.divine : m === 1 ? (r.chaos || now.chaos) : 1; if (worth) { vals.push([p / q * worth, q * w]); got += q; } }
  }
  const ex = weightedMedian(vals);
  return ex === null ? null : { ex, traded: vol(hours, ids, span), newest: keys[0] };
}
/** Faixa em que saiu a maior parte das trocas (20% a 80%) nas últimas 24 h, com as recentes pesando mais. `wide`: trocas muito espalhadas.
 * Em 96 h de trocas reais, com a faixa abaixo de 1,1x o preço errava 3% a hora seguinte; acima de 3x, 31%. */
function band(hours, ids, span = 24) {
  if (!ids?.length || ids.some(i => MONEY.includes(i))) return null; const keys = Object.keys(hours).map(Number), top = Math.max(...keys), now = rates(hours); if (!now) return null; const v = [];
  for (const h of keys) { if (h <= top - span * H) continue; const w = 0.5 ** ((top - h) / H / 2), r = hourRates(hours[h]) || now; for (const id of ids) for (const [q, m, p] of hours[h][id] || []) { const worth = m === 0 ? r.divine : m === 1 ? (r.chaos || now.chaos) : 1; if (worth) v.push([p / q * worth, q * w]); } }
  if (v.length < 2) return null; v.sort((a, b) => a[0] - b[0]); const all = v.reduce((s, x) => s + x[1], 0), at = k => { let s = 0; for (const [x, w] of v) { s += w; if (s >= all * k) return x; } return v.at(-1)[0]; };
  const low = at(0.2), high = at(0.8); return { low, high, wide: high >= low * 2 };
}
function vol(hours, ids, span) { const k = Object.keys(hours).map(Number), top = Math.max(...k); let s = 0; for (const h of k) if (h > top - span * H) for (const id of ids) s += (hours[h][id] || []).reduce((a, t) => a + t[0], 0); return s; }

/** Série para o gráfico: um ponto por hora guardada. */
function series(hours, ids) {
  const out = [];
  for (const h of Object.keys(hours).map(Number).sort((a, b) => a - b)) {
    const r = hourRates(hours[h]) || rates(hours, h); if (!r) continue;
    let ex = null, q = 0;
    if (ids.includes(EX)) ex = 1; else {
      const v = []; for (const id of ids) for (const [n, m, p] of hours[h][id] || []) { const w = m === 0 ? r.divine : m === 1 ? r.chaos : 1; if (w) { v.push([p / n * w, n]); q += n; } }
      ex = weightedMedian(v);
    }
    if (ex) out.push({ h, ex, div: ex / r.divine, q });
  }
  return out;
}

/** Média das últimas `n` horas em que o item foi trocado, até 24 h atrás, com cada hora pesando pela quantidade trocada: uma venda solta não puxa o preço.
 * `late`: horas entre o resumo mais novo e a última troca. `wide`: as horas discordam muito entre si. */
function recent(hours, ids, n = 3) {
  if (!ids?.length) return null; const keys = Object.keys(hours).map(Number).sort((a, b) => b - a), v = [], coin = ids.includes(EX) ? r => 1 : ids.includes(DIV) ? r => r.divine : ids.includes(CHAOS) ? r => r.chaos : null;
  for (const h of keys) { if (v.length >= n || h <= keys[0] - 24 * H) break; const r = hourRates(hours[h]); if (!r) continue; if (coin) { const ex = coin(r); if (ex) v.push({ h, ex, div: ex / r.divine, q: 1 }); continue; } const p = series({ [h]: hours[h] }, ids)[0]; if (p) v.push(p); }
  if (!v.length) return null; const all = v.reduce((s, x) => s + x.q, 0), mean = k => v.reduce((s, x) => s + x[k] * x.q, 0) / all, ex = v.map(x => x.ex);
  return { ex: mean('ex'), div: mean('div'), n: v.length, late: (keys[0] - v[0].h) / H, wide: Math.max(...ex) >= Math.min(...ex) * 2 };
}

class Exchange {
  constructor({ fetch, load, save, now, onChange }) { Object.assign(this, { fetch, load, save, onChange }); this.now = now || (() => Date.now()); this.league = null; this.hours = {}; this.busy = null; this.error = null; }
  setLeague(l) { if (l === this.league) return; this.league = l; const s = this.load?.(l); this.hours = s?.hours || {}; this.error = null; this.busy = null; }
  /** Últimas 24 h completas e, até `days` dias, uma amostra a cada 4 h. */
  wanted(days = 7) {
    const newest = Math.floor((this.now() / 1000 - 120) / H) * H - H; const w = [];
    for (let i = 0; i < 24; i++) w.push(newest - i * H);
    for (let h = Math.floor((newest - 24 * H) / (4 * H)) * 4 * H; h > newest - days * 24 * H; h -= 4 * H) w.push(h);
    return w;
  }
  sync(days = 7) {
    if (!this.busy) { const p = this.#sync(days).finally(() => { if (this.busy === p) this.busy = null; }); this.busy = p; }
    return this.busy;
  }
  async #sync(days) {
    const league = this.league; if (!league) return;
    const want = this.wanted(days), oldest = Math.min(...want);
    for (const h of Object.keys(this.hours)) if (+h < oldest) delete this.hours[h];
    const miss = want.filter(h => !this.hours[h]); let ok = 0;
    for (let i = 0; i < miss.length; i += 3) {
      const res = await Promise.allSettled(miss.slice(i, i + 3).map(async h => {
        const r = await this.fetch(`${API}/${h}`); if (!r.ok) throw new Error('HTTP ' + r.status);
        const d = await r.json(); if (d.next_change_id <= h) throw new Error(tr('not published yet'));
        return [h, compact(d, league)];
      }));
      if (this.league !== league) return;
      for (const x of res) if (x.status === 'fulfilled') { this.hours[x.value[0]] = x.value[1]; ok++; } else this.error = x.reason.message;
      if (ok) this.onChange?.();
      if (!ok && i >= 0) break; // sem rede: não insiste
      if (i + 3 < miss.length) await new Promise(r => setTimeout(r, 100)); // cada hora tem uns 4 MB: um respiro entre elas para não pesar com o jogo aberto
    }
    if (ok) { this.error = null; this.save?.(league, { hours: this.hours }); }
  }
  rates() { return rates(this.hours); }
  ratesAt(h) { return this.hours[h] ? hourRates(this.hours[h]) : null; }
  price(ids) { return price(this.hours, ids); }
  band(ids) { return band(this.hours, ids); }
  recent(ids, n) { return recent(this.hours, ids, n); }
  series(ids) { return series(this.hours, ids); }
}
module.exports = { Exchange, compact, price, band, recent, rates, series, weightedMedian, EX, DIV, CHAOS };
