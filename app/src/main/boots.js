'use strict';
// Controla a análise de botas. Nada roda sem clique; para ao sair da aba. Sem dependência do Electron.
const K = require('../core/boots'), P = require('../core/profit'), G = require('../core/gamedata'), C = require('../core/craft'); const { toEx } = require('../core/estimate'), { phrase } = require('../core/builds');
const wait = ms => new Promise(r => setTimeout(r, ms)); const PRICE = new Map(); for (const i of G.items) if (i.x && !PRICE.has(i.n)) PRICE.set(i.n, i.x);
const LIST = ['available', 'securable', 'onlineleague', 'online', 'any'], EACH = 8, FRESH = 24 * 36e5;
class Boots {
  constructor(o) { Object.assign(this, o); this.run = 0; this.running = false; this.wait = 0; this.step = 0; this.total = 0; this.cat = null; this.error = null; this.league = null; }
  #load() { const l = this.settings().league; if (l !== this.league) { this.stop(); this.league = l; this.d = { cats: (this.read(l + '-botas') || {}).cats || {} }; this.error = null; } }
  #px = n => { const x = PRICE.get(n); return x ? this.exchange.price(x)?.ex ?? null : null; };
  /** Tipo de anúncio escolhido para as análises. */
  get listing() { const l = this.settings().bootsListing; return LIST.includes(l) ? l : 'securable'; }
  stop() { this.run++; this.running = false; this.wait = 0; this.step = 0; }
  #st() { return { running: this.running, wait: this.wait, step: this.step, total: this.total, cat: this.cat }; }
  view() { this.#load(); return { ...this.#st(), each: EACH, listing: this.listing, rates: this.exchange.rates(), error: this.error, cats: Object.fromEntries(K.CATS.map(c => [c, this.#one(c)])) }; }
  /** Resultado de um tipo de bota. */
  #one(cat) {
    const d = this.d.cats[cat], ok = d?.at && Date.now() - d.at < FRESH * 7; if (!ok) return { at: null, bases: [] }; const use = K.usage(this.builds(), cat);
    const bases = (d.base || []).map(l => ({ ...l, ex: toEx(l.price, this.rateOf), curIcon: l.price && G.iconUrl(G.byTag.get(l.price.currency)), curName: l.price && G.byTag.get(l.price.currency)?.n })).filter(l => l.ex).sort((a, b) => a.ex - b.ex);
    const r = K.analyse(d.rows || [], d.gone, cat, use), two = f => { const l = (d.rows || []).filter(x => f(x.band)); return l.length ? l.filter(x => Object.keys(x.mods).filter(k => /^#% to (Fire|Cold|Lightning) Resistance$/.test(k)).length > 1).length / l.length : 0; }, lab = x => ({ ...x, t: K.label(x.k, x.val) }); const same = d.snaps.filter(s => (s.l || 'securable') === (d.listing || 'securable')); return { at: d.at, listing: d.listing || 'securable', snaps: same.length, span: same.length > 1 ? (same.at(-1).at - same[0].at) / 36e5 : 0, builds: use.n, bases, baseUrl: d.baseUrl, baseTotal: d.baseTotal, n: r.n, hiN: r.hiN, pre: r.mods.filter(x => x.side === 'P' && x.good).slice(0, 7).map(lab), suf: r.mods.filter(x => x.side === 'S' && x.good).slice(0, 8).map(lab), skip: r.mods.filter(x => !x.good && x.hi >= 0.08).sort((a, b) => b.hi - a.hi).slice(0, 8).map(lab), res2: { hi: two(b => b >= K.HI), lo: two(b => b < K.HI) }, types: r.bases.slice(0, 6).map(b => ({ ...b, icon: G.iconUrl(G.find(b.b, 'I')) })), rising: K.outlook(same, r, use, cat).map(x => ({ ...x, t: K.label(x.k) })),
      ideas: (d.ideas || []).map(t => { const mine = bases.find(b => b.card?.base === t.base) || bases[0], ev = mine && t.odds ? K.cost(t.odds, mine.ex, this.#px) : null; return { id: t.id, label: t.goal.map(([k, v]) => phrase(k, v)).join(', '), base: t.base, baseEx: mine?.ex ?? null, other: mine && mine.card?.base !== t.base ? mine.card?.base : null, sell: t.s?.quick ?? null, likely: t.s?.likely ?? null, listings: t.s?.total ?? null, url: t.url, ev, profit: ev && t.s?.quick ? t.s.quick - ev.per : null, state: !t.s ? 'new' : !t.s.n ? 'none' : !t.odds ? 'sim' : !t.odds.length ? 'rare' : !mine ? 'base' : !ev ? 'mat' : '' }; }).sort((a, b) => (b.profit ?? -1e9) - (a.profit ?? -1e9)) };
  }
  /** Espera vaga no limite do site, deixando folga para as buscas do usuário. */
  async #slot(id) { for (;;) { if (id !== this.run) return false; const ms = Math.max(this.trade.lim.search.waitMs(2), this.trade.lim.fetch.waitMs(2)); if (ms <= 0) { this.wait = 0; return true; } this.wait = Math.ceil(ms / 1000); this.update({ tick: true, ...this.#st() }); await wait(Math.min(ms, 1000)); } }
  async #do(id, f) { for (let n = 0; ; ) { if (!(await this.#slot(id))) return null; try { return await f(); } catch (e) { if (e.code === 'RATE') { await wait(1500); continue; } if (++n >= 2) throw e; } } }
  async #get(id, model, n) { const s = await this.#do(id, () => this.trade.search(model, this.league, 'profit')); if (!s) return null; const rows = []; for (let i = 0; i < Math.min(n, s.ids.length); i += 10) { const l = await this.#do(id, () => this.trade.listings(s, i, 10)); if (!l) return null; rows.push(...l); } this.step++; this.update({ tick: true, ...this.#st() }); return { s, rows }; }
  /** `cats`: os tipos a ler, um de cada vez. Cada um é salvo assim que termina, então parar no meio não perde os prontos. */
  scan(on, cats) {
    this.#load(); if (!on) { this.stop(); return this.view(); } const list = (cats || []).filter(c => K.CATS.includes(c)); if (this.running || !list.length) return this.view(); const id = ++this.run, league = this.league; this.running = true; this.error = null; this.step = 0; this.total = list.length * EACH; const live = () => id === this.run && league === this.league;
    (async () => { for (const [i, c] of list.entries()) { this.cat = c; this.step = i * EACH; if (!(await this.#read(id, c, live)) || !live()) return; } this.running = false; this.step = 0; this.cat = null; this.update(this.view()); })().catch(e => { if (id !== this.run) return; this.running = false; this.error = e.message; this.diag?.('botas', e.stack); this.update(this.view()); }); return this.view();
  }
  async #read(id, cat, live) {
    const link = (m, s) => (this.link ? this.link(m, s) : s.url), div = this.exchange.rates()?.divine || 200, at0 = this.step, old = this.d.cats[cat] || { snaps: [] }, listing = this.listing, set = m => { m.listing = listing; return m; }, nd = { snaps: old.snaps, at: Date.now(), listing }, mine = l => K.catOf(l.card?.base) === cat; const bm = set(K.baseModel(cat)), b = await this.#get(id, bm, 20); if (!b || !live()) return false;
    nd.base = b.rows.map(l => ({ ...l, good: K.goodBase(l) })).filter(l => l.good && !l.gone && l.price && mine(l)).slice(0, 12); nd.baseUrl = link(bm, b.s); nd.baseTotal = b.s.total;
    // o que sumiu desde a leitura anterior: vendido ou retirado
    if (old.qs && (old.listing || 'securable') === listing && Date.now() - old.at > 36e5) { const by = new Map(old.rows.map(r => [r.id, r])), chk = []; for (const q of old.qs) { try { const l = await this.#do(id, () => this.trade.listings({ ...q, why: 'profit' }, 0, 10)); if (!l) return false; const here = new Set(l.filter(x => !x.gone).map(x => x.id)); if (!here.size) continue; for (const i of q.ids.slice(0, 10)) if (by.has(i)) chk.push({ mods: by.get(i).mods, gone: !here.has(i) }); } catch { /* a busca antiga expirou */ } } if (chk.length >= 10) nd.gone = chk; }
    const rows = [], qs = []; for (const [i, band] of K.BANDS.entries()) { const g = await this.#get(id, set(K.bandModel(band, div, cat)), 20); if (!g || !live()) return false; for (const l of g.rows) if (!l.gone && mine(l)) rows.push(K.slim(l, i, this.rateOf)); qs.push({ id: g.s.id, ids: g.s.ids.slice(0, 20) }); } nd.rows = rows; nd.qs = qs;
    const r = K.analyse(rows, nd.gone, cat, K.usage(this.builds(), cat)); if (rows.length >= 20) { nd.snaps = [...old.snaps, { ...K.snap(rows, r, nd.at), l: listing }]; while (nd.snaps.length > 2 && nd.snaps[0].at < Date.now() - 14 * 864e5) nd.snaps.shift(); nd.snaps = nd.snaps.slice(-60); }
    const top = [...C.BASE.values()].filter(x => x.type === 'Boots' && K.catOf(x.n) === cat).sort((a, b) => (b.req.level || 0) - (a.req.level || 0))[0].n, base = r.bases.map(x => x.b).find(x => C.BASE.has(x)) || top; nd.ideas = K.ideas(r, base, cat).map(t => ({ ...t, base, model: undefined, m: set(t.model) })); this.d.cats[cat] = nd; this.update(this.view());
    for (const t of nd.ideas) { const g = await this.#get(id, t.m, 10); if (!g || !live()) return false; t.s = { ...P.summarize(g.rows.filter(mine), g.s.total, this.rateOf), top: undefined, under: undefined, ids: undefined }; t.url = link(t.m, g.s); this.update(this.view()); } this.step = at0 + EACH;
    for (const t of nd.ideas) { if (!live()) return false; const o = await K.simulate(t, nd.base[0]?.good.el || 'Fire', 3000); t.odds = o[base] || []; delete t.m; this.update(this.view()); }
    this.write(this.league + '-botas', this.d); return true;
  }
}
module.exports = { Boots };
