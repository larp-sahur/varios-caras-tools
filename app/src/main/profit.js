'use strict';
// Controla a varredura do mercado e junta as oportunidades. Sem dependência do Electron: a prévia web usa o mesmo arquivo.
const P = require('../core/profit'), G = require('../core/gamedata'); const { toEx } = require('../core/estimate');
const wait = ms => new Promise(r => setTimeout(r, ms));
const DEF = { capital: 75, reserve: 25, perOp: 15, risk: 'medium', groups: P.MARKETS.map(m => m[0]), minRoi: 15 };
class Profit {
  constructor(o) { Object.assign(this, o); this.run = 0; this.on = false; /* só calcula depois que o usuário pede */ this.running = false; this.results = {}; this.league = null; this.wait = 0; this.error = null; }
  #load() { const l = this.settings().league; if (l !== this.league) { this.stop(); this.on = false; this.league = l; this.results = this.read(l) || {}; } }
  #cfg() { const c = { ...DEF, ...(this.settings().profit || {}) }, d = this.exchange.rates()?.divine || 200; return { ...c, minRoi: c.minRoi / 100, minEx: Math.max(1, d * 0.02), minVolEx: d * 2 }; }
  config(p) { const n = { ...DEF, ...(this.settings().profit || {}) }; for (const k in DEF) if (p[k] !== undefined) n[k] = p[k]; n.capital = Math.max(1, +n.capital || 75); n.reserve = Math.max(0, Math.min(90, +n.reserve || 0)); n.perOp = Math.max(1, Math.min(100, +n.perOp || 15)); n.minRoi = Math.max(1, Math.min(500, +n.minRoi || 15)); this.save({ profit: n }); return this.view(); }
  find() { this.on = true; return this.view(); }
  view() {
    this.#load(); if (!this.on) return { idle: true, cfg: { ...DEF, ...(this.settings().profit || {}) }, markets: P.MARKETS, ops: [], running: false }; const cfg = this.#cfg(), rates = this.exchange.rates(), list = P.targets(cfg.groups), now = Date.now(), fresh = Object.fromEntries(Object.entries(this.results).filter(([, s]) => now - s.at < 24 * 36e5)); const ops = [...P.exchangeOps(this.exchange, cfg), ...P.listingOps(fresh, list, cfg)].map(o => ({ ...o, url: this.results[o.target]?.url })), pl = rates ? P.plan(ops, cfg, rates.divine) : null;
    const lst = l => ({ ...l, ex: toEx(l.price, this.rateOf), curIcon: l.price && G.iconUrl(G.byTag.get(l.price.currency)), curName: l.price && G.byTag.get(l.price.currency)?.n });
    const slim = o => ({ ...o, item: undefined, s: o.s && { ...o.s, top: (o.s.top || []).map(lst) }, icon: G.iconUrl(o.item || G.items.find(i => i.n === o.title && i.i)) || (o.type === 'base' && o.s?.top?.[0]?.icon) || null, c: o.item?.c || (o.type === 'base' ? G.find(o.title, 'I')?.c : undefined), p: o.item?.p, key: o.item?.x?.[0], score: o.conf ? P.score(o) : 0 }); const todo = this.#todo(list);
    return { cfg: { ...DEF, ...(this.settings().profit || {}) }, rates, ops: ops.map(slim).sort((a, b) => b.score - a.score || (b.room || 0) - (a.room || 0)), plan: pl && { ...pl, rows: pl.rows.map(r => ({ ...r, o: slim(r.o) })) }, cats: P.byCategory(fresh, list, cfg).map(x => ({ ...x, bases: x.bases.map(o => slim({ ...o, url: this.results[o.target]?.url })), items: x.items.map(o => slim({ ...o, url: this.results[o.target]?.url })) })), scanned: list.filter(t => fresh[t.id]).length, total: list.length, left: todo.length, oldest: Math.min(now, ...list.map(t => fresh[t.id]?.at || now)), running: this.running, wait: this.wait, error: this.error, hours: Object.keys(this.exchange.hours).length, markets: P.MARKETS };
  }
  #todo(list) { const old = Date.now() - 45 * 60e3; return list.filter(t => { const s = this.results[t.id]; return !(s?.at > old) || (s.n && !s.top); }); }
  stop() { this.run++; this.running = false; this.wait = 0; }
  scan(on, force) {
    this.#load(); if (!on) { this.stop(); return this.view(); } if (this.running) return this.view(); this.on = true; const id = ++this.run, league = this.league; this.running = true; this.error = null; const list = P.targets(this.#cfg().groups), queue = force ? [...list] : this.#todo(list);
    (async () => {
      let bad = 0; while (id === this.run && queue.length) { const ms = Math.max(this.trade.lim.search.waitMs(2), this.trade.lim.fetch.waitMs(2)); if (ms > 0) { this.wait = Math.ceil(ms / 1000); this.update({ running: true, wait: this.wait, left: queue.length }); await wait(Math.min(ms, 1000)); continue; } this.wait = 0; const t = queue[0];
        try { const s = await this.trade.search(t.model, league, 'profit'), rows = await this.trade.listings(s, 0, 10); if (id !== this.run) return; this.results[t.id] = { ...P.summarize(rows, s.total, this.rateOf, this.results[t.id]), url: this.link ? this.link(t.model, s) : s.url }; queue.shift(); bad = 0; this.write(league, this.results); this.update(this.view()); } catch (e) { if (e.code === 'RATE') { await wait(1500); continue; } this.error = e.message; queue.push(queue.shift()); if (++bad >= 3) break; } }
      if (id === this.run) { this.running = false; this.wait = 0; this.update(this.view()); }
    })().catch(e => { this.running = false; this.diag?.('lucro', e.stack); }); return this.view();
  }
}
module.exports = { Profit, DEF };
