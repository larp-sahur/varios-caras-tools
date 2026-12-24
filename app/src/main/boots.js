'use strict';
// Controla a análise de botas. Nada roda sem clique; para ao sair da aba. Sem dependência do Electron.
const K = require('../core/boots'), P = require('../core/profit'), G = require('../core/gamedata'), C = require('../core/craft'); const { toEx } = require('../core/estimate'), { phrase } = require('../core/builds');
const wait = ms => new Promise(r => setTimeout(r, ms)); const PRICE = new Map(); for (const i of G.items) if (i.x && !PRICE.has(i.n)) PRICE.set(i.n, i.x);
const TOTAL = 9, FRESH = 24 * 36e5;
class Boots {
  constructor(o) { Object.assign(this, o); this.run = 0; this.running = false; this.wait = 0; this.step = 0; this.error = null; this.league = null; }
  #load() { const l = this.settings().league; if (l !== this.league) { this.stop(); this.league = l; this.d = this.read(l + '-botas') || {}; this.d.snaps ??= []; this.error = null; } }
  #px = n => { const x = PRICE.get(n); return x ? this.exchange.price(x)?.ex ?? null : null; };
  stop() { this.run++; this.running = false; this.wait = 0; this.step = 0; }
  view() {
    this.#load(); const d = this.d, rates = this.exchange.rates(), use = K.usage(this.builds()), ok = d.at && Date.now() - d.at < FRESH * 7, out = { rates, running: this.running, wait: this.wait, step: this.step, total: TOTAL, error: this.error, at: ok ? d.at : null, snaps: d.snaps.length, span: d.snaps.length > 1 ? (d.snaps.at(-1).at - d.snaps[0].at) / 36e5 : 0, builds: use.n }; if (!ok) return out;
    const bases = (d.base || []).map(l => ({ ...l, ex: toEx(l.price, this.rateOf), curIcon: l.price && G.iconUrl(G.byTag.get(l.price.currency)), curName: l.price && G.byTag.get(l.price.currency)?.n })).filter(l => l.ex).sort((a, b) => a.ex - b.ex);
    const r = K.analyse(d.rows || [], d.gone), lab = x => ({ ...x, t: K.label(x.k, x.val) }); return { ...out, bases, baseUrl: d.baseUrl, baseTotal: d.baseTotal, n: r.n, hiN: r.hiN, pre: r.mods.filter(x => x.side === 'P').slice(0, 7).map(lab), suf: r.mods.filter(x => x.side === 'S').slice(0, 7).map(lab), types: r.bases.slice(0, 6).map(b => ({ ...b, icon: G.iconUrl(G.find(b.b, 'I')) })), rising: K.outlook(d.snaps, r, use).map(x => ({ ...x, t: K.label(x.k) })),
      ideas: (d.ideas || []).map(t => { const mine = bases.find(b => b.card?.base === t.base) || bases[0], ev = mine && t.odds ? K.cost(t.odds, mine.ex, this.#px) : null; return { id: t.id, label: t.goal.map(([k, v]) => phrase(k, v)).join(', '), base: t.base, baseEx: mine?.ex ?? null, other: mine && mine.card?.base !== t.base ? mine.card?.base : null, sell: t.s?.quick ?? null, likely: t.s?.likely ?? null, listings: t.s?.total ?? null, url: t.url, ev, profit: ev && t.s?.quick ? t.s.quick - ev.per : null, state: !t.s ? 'new' : !t.s.n ? 'none' : !t.odds ? 'sim' : !t.odds.length ? 'rare' : !mine ? 'base' : !ev ? 'mat' : '' }; }).sort((a, b) => (b.profit ?? -1e9) - (a.profit ?? -1e9)) };
  }
  /** Espera vaga no limite do site, deixando folga para as buscas do usuário. */
  async #slot(id) { for (;;) { if (id !== this.run) return false; const ms = Math.max(this.trade.lim.search.waitMs(2), this.trade.lim.fetch.waitMs(2)); if (ms <= 0) { this.wait = 0; return true; } this.wait = Math.ceil(ms / 1000); this.update({ tick: true, running: true, wait: this.wait, step: this.step, total: TOTAL }); await wait(Math.min(ms, 1000)); } }
  async #do(id, f) { for (let n = 0; ; ) { if (!(await this.#slot(id))) return null; try { return await f(); } catch (e) { if (e.code === 'RATE') { await wait(1500); continue; } if (++n >= 2) throw e; } } }
  async #get(id, model, n) { const s = await this.#do(id, () => this.trade.search(model, this.league, 'profit')); if (!s) return null; const rows = []; for (let i = 0; i < Math.min(n, s.ids.length); i += 10) { const l = await this.#do(id, () => this.trade.listings(s, i, 10)); if (!l) return null; rows.push(...l); } this.step++; this.update({ tick: true, running: true, wait: 0, step: this.step, total: TOTAL }); return { s, rows }; }
  scan(on) {
    this.#load(); if (!on) { this.stop(); return this.view(); } if (this.running) return this.view(); const id = ++this.run, league = this.league; this.running = true; this.error = null; this.step = 0; const live = () => id === this.run && league === this.league, link = (m, s) => (this.link ? this.link(m, s) : s.url), div = this.exchange.rates()?.divine || 200;
    (async () => {
      const old = this.d, nd = { snaps: old.snaps, at: Date.now() }; const bm = K.baseModel(), b = await this.#get(id, bm, 20); if (!b || !live()) return;
      nd.base = b.rows.map(l => ({ ...l, good: K.goodBase(l) })).filter(l => l.good && !l.gone && l.price).slice(0, 12); nd.baseUrl = link(bm, b.s); nd.baseTotal = b.s.total;
      // o que sumiu desde a leitura anterior: vendido ou retirado
      if (old.qs && Date.now() - old.at > 36e5) { const by = new Map(old.rows.map(r => [r.id, r])), chk = []; for (const q of old.qs) { try { const l = await this.#do(id, () => this.trade.listings({ ...q, why: 'profit' }, 0, 10)); if (!l) return; const here = new Set(l.filter(x => !x.gone).map(x => x.id)); if (!here.size) continue; for (const i of q.ids.slice(0, 10)) if (by.has(i)) chk.push({ mods: by.get(i).mods, gone: !here.has(i) }); } catch { /* a busca antiga expirou */ } } if (chk.length >= 10) nd.gone = chk; }
      const rows = [], qs = []; for (const [i, band] of K.BANDS.entries()) { const g = await this.#get(id, K.bandModel(band, div), 20); if (!g || !live()) return; for (const l of g.rows) if (!l.gone) rows.push(K.slim(l, i, this.rateOf)); qs.push({ id: g.s.id, ids: g.s.ids.slice(0, 20) }); } nd.rows = rows; nd.qs = qs;
      const r = K.analyse(rows, nd.gone); if (rows.length >= 20) { nd.snaps = [...old.snaps, K.snap(rows, r, nd.at)]; while (nd.snaps.length > 2 && nd.snaps[0].at < Date.now() - 14 * 864e5) nd.snaps.shift(); nd.snaps = nd.snaps.slice(-60); }
      const base = r.bases.map(x => x.b).find(x => C.BASE.has(x)) || 'Drakeskin Boots'; nd.ideas = K.ideas(r, base).map(t => ({ ...t, base, model: undefined, m: t.model })); this.d = nd; this.update(this.view());
      for (const t of nd.ideas) { const g = await this.#get(id, t.m, 10); if (!g || !live()) return; t.s = { ...P.summarize(g.rows, g.s.total, this.rateOf), top: undefined, under: undefined, ids: undefined }; t.url = link(t.m, g.s); this.update(this.view()); } this.step = TOTAL;
      for (const t of nd.ideas) { if (!live()) return; const o = await K.simulate(t, nd.base[0]?.good.el || 'Fire', 3000); t.odds = o[base] || []; delete t.m; this.update(this.view()); }
      this.write(league + '-botas', this.d); if (live()) { this.running = false; this.step = 0; this.update(this.view()); }
    })().catch(e => { if (id !== this.run) return; this.running = false; this.error = e.message; this.diag?.('botas', e.stack); this.update(this.view()); }); return this.view();
  }
}
module.exports = { Boots };
