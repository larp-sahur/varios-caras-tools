'use strict';
// Valor estimado do equipamento de um personagem importado, com a mesma consulta do Ctrl+D no jogo. Só quando o usuário pede.
const G = require('../core/gamedata'), Remember = require('../core/remember'), { parseItem } = require('../core/parser'), { gameText } = require('../core/character'), { estimate } = require('../core/estimate');
const wait = ms => new Promise(r => setTimeout(r, ms)), OLD = 24 * 36e5, HIDE = /^(Flask|Charm)/;
/** Mesma peça, mesmo preço guardado, em qualquer personagem. */
const keyOf = it => { let h = 5381; const s = JSON.stringify([it.card.rarity, it.card.name, it.base, it.card.mods.filter(m => m.type !== 'rune').map(m => m.text)]); for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length.toString(36); };
const PRICED = ['rare', 'magic', 'unique', 'relic'];
/** Buscas para uma peça: a rápida do Ctrl+D e, se nada aparecer, a ampla do Ctrl+Shift+D. */
function plans(it, S, w) { const x = parseItem(gameText(it.card, w)); if (!x) return []; const q = Remember.build(x, S.cheapest ? 'cheap' : 'quick', S); if (S.cheapest) return [q]; const b = Remember.build(x, 'broad', S); return JSON.stringify({ ...q, mode: 0 }) === JSON.stringify({ ...b, mode: 0 }) ? [q] : [q, b]; }
class Worth {
  constructor(o) { Object.assign(this, o); this.run = 0; this.running = false; this.wait = 0; this.queue = []; this.now = null; this.error = ''; this.n = 0; this.of = 0; }
  get #mem() { const l = this.settings().league; if (this.l !== l) { this.l = l; this.m = this.read('valores-' + l) || {}; } return this.m; }
  #keep() { const m = this.#mem, k = Object.keys(m); if (k.length > 600) for (const x of k.sort((a, b) => m[a].at - m[b].at).slice(0, k.length - 500)) delete m[x]; this.write('valores-' + this.l, m); }
  /** Peças vestidas: [{ slot, id, it }]. Joias só as encaixadas em pontos que a build usa. */
  #worn(c, set = 0, sp = 0) { const o = [], seen = new Set(), put = (slot, id) => { const it = c.items[id]; if (it && !seen.has(id)) { seen.add(id); o.push({ slot, id, it }); } }; for (const [k, id] of Object.entries(c.slots[set]?.slots || {})) put(k, id); const s = c.specs[sp]; for (const [n, id] of Object.entries(s?.jewels || {})) if (s.nodes.includes(n)) put('Jewel', id); return o; }
  view(id, set, sp) {
    const c = this.char(id); if (!c) return null; const m = this.#mem, items = {}; let total = 0, low = 0, high = 0, n = 0, none = 0, todo = 0, q = 0, runes = 0;
    for (const { slot, id: i, it } of this.#worn(c, set, sp)) {
      const k = keyOf(it), r = m[k], rn = it.card.socketed.reduce((a, s) => a + (this.exchange.price(G.find(s.n, 'I')?.x)?.ex || 0), 0), can = PRICED.includes(it.card.rarity), skip = !can || (HIDE.test(slot) && !it.uniq); runes += rn; items[i] = { slot, runes: rn, skip, can, ...(r || {}), old: r ? Date.now() - r.at > OLD : false, busy: this.now === k || this.queue.some(x => x.k === k) };
      if (r?.mid) { total += r.mid; low += r.low; high += r.high; n++; } else if (r) none++; if (!skip && (!r || items[i].old)) { todo++; q += this.settings().cheapest || it.uniq ? 1 : 2; }
    }
    return { id, items, total: total + runes, low: low + runes, high: high + runes, runes, n, none, todo, q, rates: this.exchange.rates(), ...this.#st() };
  }
  #st() { return { running: this.running, wait: this.wait, step: this.n, of: this.of, error: this.error }; }
  stop() { this.run++; this.running = false; this.wait = 0; this.queue = []; this.now = null; this.update({ end: true, ...this.#st() }); }
  /** Guarda o preço de uma consulta feita com o Ctrl+D em cima da peça. */
  note(key, e, s) { this.#mem[key] = { at: Date.now(), total: s.total, url: s.url, ...(e ? { low: e.low, mid: e.mid, high: e.high, n: e.n, level: e.level } : { level: 'low' }) }; this.#keep(); this.update({ item: true, ...this.#st() }); }
  /** Consulta as peças que faltam ou estão com preço velho. */
  start(id, set, sp) {
    const c = this.char(id); if (!c || !this.settings().league) return null; const m = this.#mem, l = this.#worn(c, set, sp).filter(x => PRICED.includes(x.it.card.rarity) && !(HIDE.test(x.slot) && !x.it.uniq)).map(x => ({ k: keyOf(x.it), it: x.it })).filter(x => (!m[x.k] || Date.now() - m[x.k].at > OLD) && x.k !== this.now && !this.queue.some(y => y.k === x.k));
    this.queue.push(...l); if (!this.running && this.queue.length) { this.running = true; this.error = ''; this.n = 0; this.#go(++this.run); } this.of = this.n + this.queue.length + (this.now ? 1 : 0); return this.view(id, set, sp);
  }
  /** Espera vaga no limite do site, deixando folga para as buscas do usuário. */
  async #slot(id) { for (;;) { if (id !== this.run) return false; const ms = Math.max(this.trade.lim.search.waitMs(2), this.trade.lim.fetch.waitMs(2)); if (ms <= 0) { this.wait = 0; return true; } this.wait = Math.ceil(ms / 1000); this.update({ tick: true, ...this.#st() }); await wait(Math.min(ms, 1000)); } }
  async #price(id, x) {
    const league = this.settings().league, ps = plans(x.it, this.settings(), await this.weapon?.(x.it)); for (const [i, model] of ps.entries()) { if (!(await this.#slot(id))) return null; const s = await this.trade.search(model, league, 'check'); if (!s.ids.length) { if (i < ps.length - 1) continue; return { at: Date.now(), total: 0, url: s.url, level: 'low' }; }
      if (!(await this.#slot(id))) return null; const rows = await this.trade.listings(s, 0, 10), e = estimate(rows, model, this.rateOf); if (!e && i < ps.length - 1) continue;
      return { at: Date.now(), total: s.total, url: s.url, wide: i > 0, ...(e ? { low: e.low, mid: e.mid, high: e.high, n: e.n, level: i > 0 && e.level === 'high' ? 'medium' : e.level } : { level: 'low' }) }; }
    return null;
  }
  async #go(id) {
    let bad = 0; while (id === this.run && this.queue.length) {
      const x = this.queue.shift(); this.now = x.k; this.update({ item: true, ...this.#st() });
      try { const lg = this.settings().league, r = await this.#price(id, x); if (id !== this.run) return; if (r && lg === this.settings().league) { this.#mem[x.k] = r; this.#keep(); } this.n++; bad = 0; } catch (e) { if (id !== this.run) return; if (e.code === 'RATE') { this.queue.unshift(x); await wait(1500); continue; } this.diag?.('valor', e.message); if (++bad >= 2) { this.error = e.message; this.queue = []; } else this.queue.push(x); }
      this.now = null; this.update({ item: true, ...this.#st() });
    }
    if (id === this.run) { this.running = false; this.now = null; this.wait = 0; this.update({ end: true, ...this.#st() }); }
  }
}
module.exports = { Worth, plans, keyOf };
