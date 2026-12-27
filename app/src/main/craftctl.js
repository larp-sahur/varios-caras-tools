'use strict';
// Liga a oficina (core/craft) aos preços do câmbio, à leitura de itens e ao inventário salvo.
const C = require('../core/craft'), G = require('../core/gamedata'), { tr } = require('../core/i18n');
const PRICE = new Map(); for (const i of G.items) if (i.x && !PRICE.has(i.n)) PRICE.set(i.n, i.x);
const ICONS = new Map(); for (const i of G.items) if (i.i && !ICONS.has(i.n)) ICONS.set(i.n, i);
const pic = n => G.iconUrl(ICONS.get(n));
const tick = () => new Promise(r => setTimeout(r, 0));
class Craft {
  constructor(o) { Object.assign(this, o); this.run = 0; this.db = null; }
  #db() { if (!this.db) { this.db = { inv: [], weights: {}, ...(this.read() || {}) }; C.setWeights(this.db.weights); } return this.db; }
  price(n) { if (this.db?.prices?.[n] !== undefined) return this.db.prices[n]; const x = PRICE.get(n); return x ? this.exchange.price(x)?.ex ?? null : null; }
  init() { const d = this.#db(); return { bases: [...C.BASE.values()].map(b => [b.n, b.type, b.sub, b.req.level || 0]), inv: d.inv.map(x => ({ id: x.id, at: x.at, name: x.name, v: { ...C.view(x.item), icon: pic(x.item.base) } })) }; }
  /** Tudo que a tela precisa para o item atual. */
  state(it, omens = [], marks = []) {
    this.#db(); const b = C.BASE.get(it.base), methods = C.METHODS.filter(m => C.fits(m, b)).map(m => ({ id: m.id, op: m.op, n: m.name, icon: pic(m.name), tab: m.tab, min: m.min, why: C.why(it, m, C.flags(m, omens), marks), ex: this.price(m.name), omens: C.omensFor(m, b), ...(m.op === 'rune' ? { text: C.runeLines(b, m.name).join('\n') } : m.qt ? { text: tr(C.QT[m.qt]) } : {}) }));
    return { item: it, v: { ...C.view(it), icon: pic(it.base) }, table: C.table(it), methods, omens: C.OMENS.map(o => ({ n: o.n, old: C.LEGACY.test(o.n), grp: C.omenGroup(o), icon: pic(o.n), ex: this.price(o.n) })), rates: this.exchange.rates() };
  }
  make(b, l) { return C.make(b, l); }
  gen(it, rarity) { return C.random(it.base, it.ilvl, rarity); }
  apply(it, id, o) { return { item: C.apply(it, id, { ...o, hold: true }) }; }
  /** Poço das Almas: mostra as opções do primeiro modificador por revelar, ou sorteia de novo com o Omen. */
  ask(it, k, again) { const n = C.ask(it, k, again); if (!n?.mods[k].opts?.length) throw new Error(tr('Nothing to reveal.')); return n; }
  reveal(it, k, i) { const n = C.reveal(it, k, i); if (!n) throw new Error(tr('Nothing to reveal.')); return n; }
  bench(it) { const n = C.bench(it); if (!n) throw new Error(tr('Nothing to reveal.')); return n; }
  toggle(it, i) { const r = C.toggle(it, i); if (!r) throw new Error(tr('No room for another modifier.')); return r; }
  edit(it, p) { const n = C.clone(it); if (p.frac !== undefined) n.mods[p.frac].fr = !n.mods[p.frac].fr; if (p.cut !== undefined) n.mods.splice(p.cut, 1); if (p.ilvl) n.ilvl = Math.max(1, Math.min(100, p.ilvl)); if (p.rarity) { n.rarity = p.rarity; const c = { normal: 0, magic: 1, rare: 3 }[p.rarity]; for (const s of ['P', 'S']) { let k = 0; n.mods = n.mods.filter(x => x.side !== s || ++k <= c); } } if (p.clean) { n.corrupted = false; n.ench = null; n.enx = undefined; n.sock = false; n.sanct = false; n.gone = false; n.uses = false; n.reforged = false; n.runes = (n.runes || []).slice(0, C.socks(n)); for (const x of n.mods) delete x.sc; }
    if (p.corrupt) n.corrupted = true; if (p.q !== undefined) n.q = Math.max(0, Math.min(C.maxQ(n) + 10, Math.round(p.q) || 0)); if (p.qt !== undefined) n.qt = C.QT[p.qt] ? p.qt : null; if (p.so !== undefined) { n.so = Math.max(0, Math.min(C.maxSock(C.BASE.get(n.base)), Math.round(p.so) || 0)); n.runes = (n.runes || []).slice(0, C.socks(n)); } if (p.unrune !== undefined) n.runes.splice(p.unrune, 1); if (p.val) { const [k, j, v] = p.val; if (n.mods[k]?.r[j] !== undefined) { n.mods[k].r = n.mods[k].r.map((x, q) => (q === j ? Math.max(0, Math.min(0.9999, +v || 0)) : x)); delete n.mods[k].sc; } } return n; }
  weight(key, v) { const d = this.#db(); if (v === 1 || !(v >= 0)) delete d.weights[key]; else d.weights[key] = v; C.setWeights(d.weights); this.write(d); return true; }
  text(it) { return C.text(it); }
  load(t) { const p = this.parse(t); if (!p) throw new Error(tr('This isn’t an item. Copy it in game with Ctrl+C.')); return C.fromParsed(p, t); }
  save(name, item) { const d = this.#db(); d.inv.unshift({ id: Date.now() + '', at: Date.now(), name, item }); d.inv = d.inv.slice(0, 200); this.write(d); return this.init().inv; }
  open(id) { return this.#db().inv.find(x => x.id === id)?.item; }
  drop(id) { const d = this.#db(); d.inv = d.inv.filter(x => x.id !== id); this.write(d); return this.init().inv; }
  /** Chance de um uso. Exata quando dá; senão, sorteia 20 mil vezes. */
  async calc(it, id, o, goals) {
    this.#db(); goals = goals.filter(g => g.reqs.length); const m = C.BY.get(id), run = ++this.run, cost = (this.price(m.name) ?? NaN) * (m.op === 'forge' ? Math.max(1, (o.marks || []).length) : 1) + (o.omens || []).filter(n => C.omensFor(m, C.BASE.get(it.base)).includes(n)).reduce((a, n) => a + (this.price(n) ?? NaN), 0), w = C.why(it, m, C.flags(m, o.omens), o.marks || []); const r = { cost: Number.isFinite(cost) ? cost : null, rates: this.exchange.rates() }; if (w) return { ...r, why: w }; if (!goals.length) return r;
    const e = C.exact(it, id, o, goals); if (e !== null) return { ...r, p: e, exact: true }; let ok = 0, n = 0; const best = C.chooser(goals), end = Date.now() + 2500; while (n < 20000 && Date.now() < end) { for (let k = 0; k < 400; k++, n++) { const t = C.apply(it, id, o, Math.random, best); if (t && C.met(t, goals)) ok++; } await tick(); if (run !== this.run) return { ...r, stale: true }; } return { ...r, p: ok / n, n, err: 1.96 * Math.sqrt(ok / n * (1 - ok / n) / n) };
  }
  stop() { this.run++; return true; }
  /** Simula o roteiro inteiro muitas vezes. */
  async sim(it, steps, goals, o = {}) {
    this.#db(); goals = goals.filter(g => g.reqs.length); if (!goals.length) throw new Error(tr('Add at least one requirement.')); if (!steps.length) throw new Error(tr('Add at least one step.')); const run = ++this.run, want = Math.max(50, Math.min(20000, o.n || 1000)), used = {}, costs = [], base = +o.base || 0; let ok = 0, n = 0, lost = 0; const names = new Set(steps.flatMap(s => [C.BY.get(s.id)?.name, ...(s.omens || [])])), px = { '@base': base }, no = []; for (const x of names) { if (!x || x === 'New white base') { px[x] = 0; continue; } const p = this.price(x); if (p === null) no.push(x); px[x] = p ?? 0; } const end = Date.now() + 30000; let last = 0;
    while (n < want && Date.now() < end) { const t0 = Date.now(); while (n < want && Date.now() - t0 < 40) { const u = {}; const r = C.trial(it, steps, goals, Math.random, u); n++; if (r) ok++; else if (r === null) lost++; let c = base; for (const k in u) { used[k] = (used[k] || 0) + u[k]; c += u[k] * (px[k] || 0); } costs.push(c); } await tick(); if (run !== this.run) return { stopped: true }; if (Date.now() - last > 250) { last = Date.now(); this.update({ sim: n / want }); } }
    costs.sort((a, b) => a - b); const total = costs.reduce((a, c) => a + c, 0); return { n, ok, lost, p: ok / n, avg: total / n, per: ok ? total / ok : null, median: costs[Math.floor(n / 2)], p90: costs[Math.floor(n * 0.9)], used: Object.entries(used).map(([k, v]) => ({ n: k, icon: pic(k), each: v / n, ex: px[k] ?? 0 })).sort((a, b) => b.each * b.ex - a.each * a.ex || b.each - a.each), noPrice: no, sale: +o.sale || 0, rates: this.exchange.rates() };
  }
}
const FN = ['init', 'state', 'make', 'gen', 'apply', 'ask', 'reveal', 'bench', 'toggle', 'edit', 'weight', 'text', 'load', 'save', 'open', 'drop', 'calc', 'stop', 'sim'];
module.exports = { Craft, dispatch: (c, f, ...a) => { if (!FN.includes(f)) throw new Error('craft'); return c[f](...a); } };
