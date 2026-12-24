'use strict';
// "Últimos vendidos": o site não publica vendas, então o app acompanha os anúncios de compra imediata que já viu.
// Quando um deles some do site, guarda o último preço. Pode ser venda ou anúncio retirado; se o mesmo item volta, sai da lista.
const { toEx } = require('./estimate');
const OPEN = 20, KEEP = 30, LAST = 10, MIN = 3, OLD = 14 * 864e5;
class Sales {
  constructor({ read, write, now = Date.now }) { this.read = read; this.write = write; this.now = now; this.league = null; this.d = {}; }
  #of(league) { if (league !== this.league) { this.league = league; this.d = this.read(league) || {}; } return this.d; }
  static key(it) { return it.n + '|' + (it.b || ''); }
  /** Anúncios vistos agora. */
  note(league, key, rows) {
    const e = (this.#of(league)[key] ??= { open: {}, sold: [] }), t = this.now(); for (const l of rows) { if (!l.id || !l.instant || l.gone || !l.price) continue; e.open[l.id] = { p: l.price, at: t }; e.sold = e.sold.filter(s => s.id !== l.id); }
    const ids = Object.keys(e.open).sort((a, b) => e.open[b].at - e.open[a].at); for (const i of ids.slice(OPEN)) delete e.open[i]; this.#keep();
  }
  /** Confere os que não apareceram na busca de agora. `fetch(ids)` devolve os que ainda existem. */
  async check(league, key, seen, fetch) {
    const e = this.#of(league)[key]; if (!e) return 0; const has = new Set(seen), ids = Object.keys(e.open).filter(i => !has.has(i)); let n = 0;
    for (let i = 0; i < ids.length; i += 10) { const part = ids.slice(i, i + 10), live = new Map((await fetch(part)).filter(l => !l.gone).map(l => [l.id, l])); if (this.league !== league) return n; const t = this.now(); for (const id of part) { const l = live.get(id), o = e.open[id]; if (!o) continue; if (l) { if (l.price) o.p = l.price; o.at = t; continue; } delete e.open[id]; if (t - o.at < OLD) { e.sold.push({ id, p: o.p, seen: o.at, at: t }); n++; } } }
    e.sold = e.sold.sort((a, b) => b.at - a.at).slice(0, KEEP); this.#keep(); return n;
  }
  /** Preço do meio dos últimos 10. `ok`: só com 3 ou mais dá para usar como preço. */
  last(league, key, rateOf) { const e = this.#of(league)[key], t = this.now(), v = (e?.sold || []).filter(s => t - s.at < OLD).slice(0, LAST).map(s => ({ ex: toEx(s.p, rateOf), at: s.at })).filter(s => s.ex), x = v.map(s => s.ex).sort((a, b) => a - b), m = x.length >> 1; return { n: x.length, ok: x.length >= MIN, ex: x.length ? (x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2) : null, lo: x[0] ?? null, hi: x.at(-1) ?? null, watching: Object.keys(e?.open || {}).length }; }
  #keep() { const t = this.now(); for (const k in this.d) { const e = this.d[k]; for (const i in e.open) if (t - e.open[i].at > OLD) delete e.open[i]; e.sold = e.sold.filter(s => t - s.at < OLD); if (!Object.keys(e.open).length && !e.sold.length) delete this.d[k]; } this.write(this.league, this.d); }
}
module.exports = { Sales };
