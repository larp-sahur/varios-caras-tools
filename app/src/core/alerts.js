'use strict';
// Avisos de item novo: repete uma busca escolhida pelo usuário e avisa quando aparece um anúncio que ainda não tinha visto.
// Só roda para as buscas que ele ligou, e sempre deixa vagas do limite do site para as consultas feitas à mão.
const EVERY = [30, 60, 120, 300, 900], MAX = 10, RESERVE = 4, SEEN = 600, HITS = 40;
class Alerts {
  constructor({ trade, settings, read, write, hit, update, diag = () => {}, now = Date.now }) { Object.assign(this, { trade, settings, hit, update, diag, now }); this.write = write; this.l = (read() || []).filter(a => a?.model); this.busy = false; this.timer = null; for (const a of this.l) { a.at = 0; a.err = ''; } }
  #save() { this.write(this.l); }
  start() { this.timer ??= setInterval(() => this.tick(), 3000); this.timer.unref?.(); }
  stop() { clearInterval(this.timer); this.timer = null; }
  view() { return { max: MAX, every: EVERY, list: this.l.map(({ seen, model, ...a }) => ({ ...a, model, ready: !!seen, n: a.hits.length, here: a.league === this.settings().league })) }; }
  add({ label, title, model, every = 60 }) { if (this.l.filter(a => a.on).length >= MAX) return null; const a = { id: this.now().toString(36) + this.l.length, label: String(label || '').slice(0, 60), title: title || '', model: structuredClone(model), league: this.settings().league, every: EVERY.includes(+every) ? +every : 60, on: true, at: 0, last: 0, err: '', fresh: 0, hits: [], seen: null, url: '' }; this.l.unshift(a); this.#save(); setTimeout(() => this.tick(), 0).unref?.(); return a.id; }
  op(id, op, v) {
    const a = this.l.find(x => x.id === id); if (op === 'pause') for (const x of this.l) x.on = false; if (a && op === 'on') { a.on = !!v && (a.on || this.l.filter(x => x.on).length < MAX); a.at = 0; a.err = ''; if (a.on && this.now() - a.last > 36e5) a.seen = null; } if (a && op === 'every' && EVERY.includes(+v)) a.every = +v; if (a && op === 'read') a.fresh = 0; if (a && op === 'clear') { a.hits = []; a.fresh = 0; } if (a && op === 'drop') this.l = this.l.filter(x => x !== a);
    this.#save(); return this.view();
  }
  /** A busca do usuário, só com o que foi anunciado na última hora e do mais novo para o mais antigo. */
  #model(a) { const m = structuredClone(a.model); m.raw = { ...m.raw, trade_filters: { ...(m.raw?.trade_filters || {}), indexed: { option: '1hour' } } }; m.sort = a.plain ? { price: 'asc' } : { indexed: 'desc' }; return m; }
  async tick() {
    if (this.busy) return; const t = this.now(), a = this.l.filter(x => x.on && x.at <= t).sort((x, y) => x.at - y.at)[0]; if (!a || this.trade.lim.search.waitMs(RESERVE) > 0) return; this.busy = true;
    try {
      const s = await this.trade.search(this.#model(a), a.league, 'alert'), first = !a.seen, old = new Set(a.seen || []), fresh = s.ids.filter(i => !old.has(i)); let rows = []; if (!first && fresh.length) rows = (await this.trade.listings({ ...s, ids: fresh }, 0, 10)).filter(l => !l.gone);
      if (!this.l.includes(a)) return; a.seen = [...new Set([...s.ids, ...(a.seen || [])])].slice(0, SEEN); a.url = s.url; a.last = this.now(); a.err = ''; a.bad = 0; a.at = t + a.every * 1000;
      if (rows.length && a.on) { a.hits = [...rows, ...a.hits.filter(h => !rows.some(r => r.id === h.id))].slice(0, HITS); a.fresh += rows.length; this.hit(a, rows, fresh.length); }
    } catch (e) {
      if (e.code === 'API' && !a.plain) { a.plain = true; a.at = t; } else if (e.code === 'RATE') a.at = t + Math.max(5000, e.wait || 0); else { a.bad = (a.bad || 0) + 1; a.err = e.message; a.at = t + Math.min(15 * 60e3, a.every * 1000 * 2 ** Math.min(a.bad, 5)); this.diag('aviso', e.message); }
    } finally { this.busy = false; this.#save(); this.update(this.view()); }
  }
}
module.exports = { Alerts, EVERY, MAX };
