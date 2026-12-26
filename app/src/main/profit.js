'use strict';
// Controla a varredura do mercado e junta as oportunidades. Sem dependência do Electron: a prévia web usa o mesmo arquivo.
const P = require('../core/profit'), G = require('../core/gamedata'), B = require('../core/builds'); const { toEx } = require('../core/estimate');
const wait = ms => new Promise(r => setTimeout(r, ms));
const DEF = { capital: 75, reserve: 25, perOp: 15, risk: 'medium', groups: P.MARKETS.map(m => m[0]), minRoi: 15, modes: P.MODES };
const PRICE = new Map(); for (const i of G.items) if (i.x && !PRICE.has(i.n)) PRICE.set(i.n, i.x);
class Profit {
  constructor(o) { Object.assign(this, o); this.run = 0; this.on = false; /* só calcula depois que o usuário pede */ this.running = false; this.results = {}; this.league = null; this.wait = 0; this.error = null; }
  #load() { const l = this.settings().league; if (l !== this.league) { this.stop(); this.on = false; this.league = l; this.results = this.read(l) || {}; const m = this.read(l + '-diario') || {}; this.seen = m.seen || {}; this.deals = m.deals || []; const b = this.read(l + '-builds') || {}; this.builds = b.builds || []; this.odds = b.odds || {}; } }
  #cfg() { const c = { ...DEF, ...(this.settings().profit || {}) }, d = this.exchange.rates()?.divine || 200; return { ...c, minRoi: c.minRoi / 100, minEx: Math.max(1, d * 0.02), minVolEx: d * 2, rateOf: this.rateOf, tied: this.deals.filter(x => !x.sold).reduce((a, x) => a + x.buy * x.qty, 0), priceOf: n => { const x = PRICE.get(n); return x ? this.exchange.price(x)?.ex ?? null : null; } }; }
  #keep() { this.write(this.league + '-diario', { seen: this.seen, deals: this.deals }); }
  #keepB() { this.write(this.league + '-builds', { builds: this.builds, odds: this.odds }); }
  /** Alvos tirados das builds coladas, mais as bases para craftar cada um. */
  #meta() { if (!this.builds.length) return []; const { list: all, bases } = B.targets(this.builds, P.model, P.BASES), list = all.filter(t => !t.uniq); for (const t of list) t.odds = this.odds[t.id]; const std = new Map(P.targets(P.MARKETS.map(m => m[0]), ['base']).map(t => [t.name, t])); return [...list, ...[...bases].map(([b, x]) => ({ ...(std.get(b) || { id: 'base:' + b, kind: 'base', group: x.group, name: b, label: b, sub: 'ilvl 82+', model: P.model({ base: b, ilvl: 82 }) }), ...(x.boots && !std.has(b) ? { sub: 'ilvl 82+, 35% speed', model: { ...std.get('Sekhema Sandals').model, baseRef: b } } : {}), fromBuild: true }))]; }
  #list(cfg) { const l = P.targets(cfg.groups, ['craft', 'niche']), ids = new Set(l.map(t => t.id)); return [...l, ...this.#meta().filter(t => !ids.has(t.id))]; }
  /** Builds: colar códigos, limpar ou tirar uma. */
  async buildsOp(op, a) {
    this.#load(); let note = ''; if (op === 'clear' || op === 'drop') { if (this.running && this.only) this.stop(); this.added = null; this.who = null; this.builds = op === 'clear' ? [] : this.builds.filter(b => b.id !== a); if (op === 'clear') this.odds = {}; }
    if (op === 'reset') { this.stop(); this.results = {}; this.write(this.league, this.results); } if (op === 'name') { const b = this.builds.find(x => x.id === a.id); if (b) b.name = String(a.name || '').trim().slice(0, 40); }
    if (op === 'who') { const n = B.whoIs(a), last = this.builds[0]; if (n) { if (last && !last.name && Date.now() - last.at < 3 * 60e3) last.name = n; else this.who = { n, at: Date.now() }; } }
    if (op === 'add') { const league = this.league, { builds, bad } = await B.readAll(a, this.inflate); if (league !== this.league) return this.view(); if (this.who && builds.length === 1 && !builds[0].name && Date.now() - this.who.at < 3 * 60e3) builds[0].name = this.who.n; this.who = null; for (const b of builds) if (b.name) { const o = this.builds.find(x => x.id === b.id); if (o && !o.name) o.name = b.name; } const have = new Set(this.builds.map(b => b.id)), fresh = builds.filter(b => !have.has(b.id) && have.add(b.id)); this.builds = [...fresh, ...this.builds].slice(0, 100); this.added = { n: fresh.length, same: builds.length - fresh.length, bad, at: Date.now() }; }
    this.on = true; this.#keepB(); return this.view();
  }
  /** Depois de ler os preços, simula o craft de cada alvo que tem preço. */
  async #sim(id) { for (const t of this.#meta()) { if (id !== this.run) return; if (!t.goal || !t.bases.length || this.odds[t.id] || !this.results[t.id]?.quick) continue; this.odds[t.id] = await B.simulate(t); this.#keepB(); if (id === this.run) this.update(this.view()); } }
  /** Diário: o que foi comprado, vendido e quanto rendeu de verdade. */
  deal(op, a = {}) { this.#load(); if (op === 'add') this.deals.unshift({ id: Date.now() + '' + Math.floor(Math.random() * 1e3), at: Date.now(), op: a.op, title: a.title, type: a.type, buy: Math.max(0, +a.buy || 0), qty: Math.max(1, Math.floor(+a.qty) || 1), quick: a.quick ?? null, likely: a.likely ?? null }); const d = this.deals.find(x => x.id === a.id); if (d && op === 'sell') { d.sold = Date.now(); d.sale = Math.max(0, +a.sale || 0); } if (d && op === 'edit') { if (a.buy !== undefined) d.buy = Math.max(0, +a.buy || 0); if (a.qty !== undefined) d.qty = Math.max(1, Math.floor(+a.qty) || 1); } if (d && op === 'reopen') { delete d.sold; delete d.sale; } if (d && op === 'drop') this.deals = this.deals.filter(x => x !== d); this.deals.length = Math.min(this.deals.length, 500); this.#keep(); return this.view(); }
  config(p) { const n = { ...DEF, ...(this.settings().profit || {}) }; for (const k in DEF) if (p[k] !== undefined) n[k] = p[k]; n.modes = P.MODES.filter(m => n.modes.includes(m)); n.capital = Math.max(1, +n.capital || 75); n.reserve = Math.max(0, Math.min(90, +n.reserve || 0)); n.perOp = Math.max(1, Math.min(100, +n.perOp || 15)); n.minRoi = Math.max(1, Math.min(500, +n.minRoi || 15)); this.save({ profit: n }); return this.view(); }
  find() { this.#load(); this.on = true; return this.view(); }
  /** Só craft: cada alvo com preço de venda, oferta, custo médio e lucro. Trocas de moeda, bases e itens prontos não entram. */
  view() {
    this.#load(); const cfg = this.#cfg(), rates = this.exchange.rates(), list = this.#list(cfg), bt = this.#meta(), now = Date.now(), fresh = Object.fromEntries(Object.entries(this.results).filter(([, s]) => now - s.at < 24 * 36e5)), left = this.#todo(list).length, metaLeft = this.#todo(bt).length, n = this.builds.length;
    const base = { cfg: { ...DEF, ...(this.settings().profit || {}) }, rates, markets: P.MARKETS, deals: this.deals, builds: this.#who(), added: this.added, total: list.length, metaLeft, left: this.running && this.only ? metaLeft : left, running: this.running, wait: this.wait, error: this.error, crafts: [], scanned: 0 }; if (!this.on) return { ...base, idle: true };
    const div = rates?.divine || 200, ops = new Map(P.listingOps(fresh, list, cfg).filter(o => o.type === 'craft').map(o => [o.target, o])), lst = l => ({ ...l, ex: toEx(l.price, this.rateOf), curIcon: l.price && G.iconUrl(G.byTag.get(l.price.currency)), curName: l.price && G.byTag.get(l.price.currency)?.n }), bases = new Set(list.filter(t => t.kind === 'base' && fresh[t.id]?.n).map(t => t.name));
    const crafts = list.filter(t => t.kind === 'done').map(t => { const s = fresh[t.id], odds = t.odds || P.ODDS[t.label], op = ops.get(t.id), o = { ...P.rowOf(t, fresh, cfg), type: 'craft', profit: null, roi: null, ...op, id: 'craft:' + t.id, url: this.results[t.id]?.url }; const v = s?.n ? P.assess(o, cfg, div, this.results[t.id]?.hist) : o; return { ...v, item: undefined, s: v.s && { ...v.s, top: (v.s.top || []).map(lst) }, build: !!t.build, cls: t.cls, uses: t.uses || 0, listings: s?.total ?? null, state: !s ? 'new' : !s.n ? 'none' : t.build && !this.odds[t.id] && this.running ? 'sim' : !odds || !Object.keys(odds).length ? 'rare' : !Object.keys(odds).some(b => bases.has(b)) ? 'base' : 'mat' }; });
    const val = o => (o.profit > 0 ? 1e6 + o.profit * (o.build ? 1 + o.uses / (n || 1) : 1) : o.ev ? 1e3 + Math.max(-900, o.profit / div) : o.uses); crafts.sort((a, b) => val(b) - val(a));
    return { ...base, crafts, scanned: list.filter(t => fresh[t.id]).length, oldest: Math.min(now, ...list.map(t => fresh[t.id]?.at || now)) };
  }
  /** Builds coladas nesta liga, para a análise de botas. */
  stored() { this.#load(); return this.builds; }
  #who() { const m = {}; for (const b of this.builds) m[b.cls] = (m[b.cls] || 0) + 1; return { n: this.builds.length, list: this.builds.map(b => ({ id: b.id, name: b.name || '', cls: b.cls, level: b.level, skill: b.skill || '' })), by: Object.entries(m).sort((a, b) => b[1] - a[1]) }; }
  #todo(list) { const old = Date.now() - 45 * 60e3; return list.filter(t => { const s = this.results[t.id]; return !(s?.at > old) || (s.n && !s.top); }); }
  stop() { this.run++; this.running = false; this.wait = 0; }
  scan(on, force, only) {
    this.#load(); if (!on) { this.stop(); return this.view(); } if (this.running) return this.view(); this.on = true; this.only = !!only; const id = ++this.run, league = this.league; this.running = true; this.error = null; const C = this.#cfg(), list = only ? this.#meta() : this.#list(C), queue = force ? [...list] : this.#todo(list);
    (async () => {
      let bad = 0; while (id === this.run && queue.length) { const ms = Math.max(this.trade.lim.search.waitMs(2, 0), this.trade.lim.fetch.waitMs(2, 0)); if (ms > 0) { this.wait = Math.ceil(ms / 1000); this.update({ running: true, wait: this.wait, left: queue.length }); await wait(Math.min(ms, 1000)); continue; } this.wait = 0; const t = queue[0];
        try { const s = await this.trade.search(t.model, league, 'profit'), rows = await this.trade.listings(s, 0, 10); if (id !== this.run) return; const old = this.results[t.id], r = P.summarize(rows, s.total, this.rateOf, old); this.results[t.id] = { ...r, hist: [...(old?.hist || []), { at: r.at, low: r.low || null, likely: r.likely || null, total: r.total }].slice(-20), url: this.link ? this.link(t.model, s) : s.url }; queue.shift(); bad = 0; this.write(league, this.results); this.update(this.view()); } catch (e) { if (e.code === 'RATE') { await wait(1500); continue; } this.error = e.message; queue.push(queue.shift()); if (++bad >= 3) break; } }
      if (id === this.run) await this.#sim(id); if (id === this.run) { this.running = false; this.wait = 0; this.update(this.view()); }
    })().catch(e => { if (id === this.run) this.running = false; this.diag?.('lucro', e.stack); }); return this.view();
  }
}
module.exports = { Profit, DEF };
