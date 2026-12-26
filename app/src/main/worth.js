'use strict';
// Valor estimado do equipamento de um personagem importado, com a mesma consulta do Ctrl+D no jogo. Só quando o usuário pede.
const G = require('../core/gamedata'), Remember = require('../core/remember'), { parseItem } = require('../core/parser'), { gameText } = require('../core/character'), { estimate } = require('../core/estimate');
const wait = ms => new Promise(r => setTimeout(r, ms)), OLD = 24 * 36e5, HIDE = /^(Flask|Charm)/;
/** Mesma peça, mesmo preço guardado, em qualquer personagem. */
const keyOf = it => { let h = 5381; const s = JSON.stringify([it.card.rarity, it.card.name, it.base, it.card.mods.filter(m => m.type !== 'rune').map(m => m.text), ...(it.card.flags.includes('Twice Corrupted') ? [2] : [])]); for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length.toString(36); };
const PRICED = ['rare', 'magic', 'unique', 'relic'];
const MODES = ['quick', 'broad'];
/** Busca de uma peça: a rápida do Ctrl+D ou a ampla do Ctrl+Shift+D. */
function plan(it, S, mode, w) { const x = parseItem(gameText(it.card, w)); return x && Remember.build(x, mode === 'quick' && S.cheapest ? 'cheap' : mode, S); }
/** Muda quando a escolha dos atributos muda: preços feitos com a escolha antiga entram na lista do que falta consultar. */
const VER = 3, old = e => !e || e.v !== VER || Date.now() - e.at > OLD;
/** Os atributos que definiram o preço, do mais ao menos importante. */
const why = m => [...m.props, ...m.stats].filter(x => x.on && x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map(x => (x.label ? `${x.label} ${x.value}` : x.text).replace(/\n/g, ' / '));
/** Preços guardados antes de a rápida e a ampla serem separadas. */
const both = r => (!r ? {} : r.at ? { [r.wide ? 'broad' : 'quick']: r } : r), newest = r => Math.max(0, ...MODES.map(m => both(r)[m]?.at || 0));
class Worth {
  constructor(o) { Object.assign(this, o); this.run = 0; this.running = false; this.wait = 0; this.queue = []; this.now = null; this.error = ''; this.n = 0; this.of = 0; }
  get #mem() { const l = this.settings().league; if (this.l !== l) { this.l = l; this.m = this.read('valores-' + l) || {}; } return this.m; }
  #keep() { const m = this.#mem, k = Object.keys(m); if (k.length > 600) for (const x of k.sort((a, b) => newest(m[a]) - newest(m[b])).slice(0, k.length - 500)) delete m[x]; this.write('valores-' + this.l, m); }
  /** Peças vestidas: [{ slot, id, it }]. Joias só as encaixadas em pontos que a build usa. */
  #worn(c, set = 0, sp = 0) { const o = [], seen = new Set(), put = (slot, id) => { const it = c.items[id]; if (it && !seen.has(id)) { seen.add(id); o.push({ slot, id, it }); } }; for (const [k, id] of Object.entries(c.slots[set]?.slots || {})) put(k, id); const s = c.specs[sp]; for (const [n, id] of Object.entries(s?.jewels || {})) if (s.nodes.includes(n)) put('Jewel', id); return o; }
  #rune(n) { return this.exchange.price(G.find(n, 'I')?.x)?.ex || 0; }
  view(id, set, sp) {
    const c = this.char(id); if (!c) return null; const m = this.#mem, items = {}, sum = Object.fromEntries(MODES.map(k => [k, { total: 0, low: 0, high: 0, n: 0, none: 0, todo: 0, all: 0, at: 0 }])); let runes = 0, bare = 0;
    for (const { slot, id: i, it } of this.#worn(c, set, sp)) {
      const k = keyOf(it), r = both(m[k]), rl = it.card.socketed.map(s => this.#rune(s.n)), rn = rl.reduce((a, b) => a + b, 0), can = PRICED.includes(it.card.rarity), skip = !can || (HIDE.test(slot) && !it.uniq), o = items[i] = { slot, runes: rn, skip, can, busy: {} }; runes += rn; bare += rl.filter(x => !x).length;
      for (const q of MODES) { const e = r[q], t = sum[q]; o[q] = e || null; o.busy[q] = this.now === q + k || this.queue.some(x => x.id === q + k); if (e?.mid) { t.total += e.mid; t.low += e.low; t.high += e.high; t.n++; } else if (e) t.none++; if (!skip) { t.all++; if (old(e)) t.todo++; } if (e && (!t.at || e.at < t.at)) t.at = e.at; }
    }
    for (const q of MODES) for (const k of ['total', 'low', 'high']) sum[q][k] += runes; return { id, items, sum, runes, bare, rates: this.exchange.rates(), ...this.#st() };
  }
  #st() { return { running: this.running, mode: this.mode, wait: this.wait, step: this.n, of: this.of, error: this.error }; }
  stop() { this.run++; this.running = false; this.wait = 0; this.queue = []; this.now = null; this.update({ end: true, ...this.#st() }); }
  #put(k, mode, r) { this.#mem[k] = { ...both(this.#mem[k]), [mode]: r }; this.#keep(); }
  /** Guarda o preço de uma consulta feita com o Ctrl+D (rápida) ou Ctrl+Shift+D (ampla) em cima da peça. */
  note(key, mode, e, s, model) { if (mode === 'cheap' && this.settings().cheapest) mode = 'quick'; if (!MODES.includes(mode)) return; this.#put(key, mode, { v: VER, by: model ? why(model) : [], craft: !!model?.craft, plain: !!model?.plain, at: Date.now(), total: s.total, url: s.url, ...(e ? { low: e.low, mid: e.mid, high: e.high, n: e.n, level: e.level } : { level: 'low' }) }); this.update({ item: true, ...this.#st() }); }
  /** Consulta, num dos modos, as peças que faltam ou estão com preço velho; com `again`, todas. Uma busca por peça. O preço anterior fica até o novo chegar. */
  start(id, set, sp, mode, again = false) {
    const c = this.char(id); if (!c || !this.settings().league || !MODES.includes(mode)) return null; const m = this.#mem, l = this.#worn(c, set, sp).filter(x => PRICED.includes(x.it.card.rarity) && !(HIDE.test(x.slot) && !x.it.uniq)).map(x => ({ k: keyOf(x.it), id: mode + keyOf(x.it), it: x.it, mode })).filter(x => { const e = both(m[x.k])[mode]; return (again || old(e)) && x.id !== this.now && !this.queue.some(y => y.id === x.id); });
    this.queue.push(...l); if (!this.running && this.queue.length) { this.running = true; this.error = ''; this.n = 0; this.mode = mode; this.#go(++this.run); } this.of = this.n + this.queue.length + (this.now ? 1 : 0); return this.view(id, set, sp);
  }
  /** Espera vaga no limite do site, deixando folga para as buscas do usuário. */
  async #slot(id) { for (;;) { if (id !== this.run) return false; const ms = Math.max(this.trade.lim.search.waitMs(2, 0), this.trade.lim.fetch.waitMs(2, 0)); if (ms <= 0) { this.wait = 0; return true; } this.wait = Math.ceil(ms / 1000); this.update({ tick: true, ...this.#st() }); await wait(Math.min(ms, 1000)); } }
  async #price(id, x) {
    const model = plan(x.it, this.settings(), x.mode, await this.weapon?.(x.it)); if (!model) return { v: VER, at: Date.now(), total: 0, level: 'low' }; if (!(await this.#slot(id))) return null;
    const s = await this.trade.search(model, this.settings().league, 'check'), o = { v: VER, by: why(s.model || model), craft: !!model.craft, plain: !!model.plain, at: Date.now(), total: s.total, url: s.url, level: 'low' }; if (!s.ids.length) return o; if (!(await this.#slot(id))) return null;
    const e = estimate(await this.trade.listings(s, 0, 10), s.model || model, this.rateOf); return e ? { ...o, low: e.low, mid: e.mid, high: e.high, n: e.n, level: e.level } : o;
  }
  async #go(id) {
    let bad = 0; while (id === this.run && this.queue.length) {
      const x = this.queue.shift(); this.now = x.id; this.mode = x.mode; this.update({ item: true, ...this.#st() });
      try { const lg = this.settings().league, r = await this.#price(id, x); if (id !== this.run) return; if (r && lg === this.settings().league) this.#put(x.k, x.mode, r); this.n++; bad = 0; } catch (e) { if (id !== this.run) return; if (e.code === 'RATE') { this.queue.unshift(x); await wait(1500); continue; } this.diag?.('valor', e.message); if (++bad >= 2) { this.error = e.message; this.queue = []; } else this.queue.push(x); }
      this.now = null; this.update({ item: true, ...this.#st() });
    }
    if (id === this.run) { this.running = false; this.now = null; this.wait = 0; this.update({ end: true, ...this.#st() }); }
  }
}
module.exports = { Worth, plan, keyOf };
