'use strict';
const { tr } = require('./i18n');
// Fila que obedece aos cabeçalhos X-Rate-Limit-* do pathofexile.com, com folga de uma requisição.
class Limiter {
  constructor(now = () => Date.now(), sleep = ms => new Promise(r => setTimeout(r, ms))) {
    this.now = now; this.sleep = sleep; this.rules = [{ max: 1, per: 5000 }]; this.hits = []; this.until = 0; this.chain = Promise.resolve();
  }
  /** `reserve`: vagas deixadas livres para as consultas feitas à mão. */
  waitMs(reserve = 0) {
    const t = this.now(); let w = Math.max(0, this.until - t);
    for (const r of this.rules) {
      const inside = this.hits.filter(h => h > t - r.per);
      const room = Math.max(1, (r.max > 3 ? r.max - 1 : r.max) - Math.min(reserve, Math.floor(r.max / 2)));
      if (inside.length >= room) w = Math.max(w, inside[inside.length - room] + r.per - t + 150);
    }
    return w;
  }
  run(fn, { maxWait = Infinity } = {}) {
    const job = this.chain.then(async () => {
      const w = this.waitMs();
      if (w > maxWait) { const e = new Error(tr('Trade site request limit. Try again in {0} s.', Math.ceil(w / 1000))); e.code = 'RATE'; e.wait = w; throw e; }
      if (w > 0) await this.sleep(w);
      this.hits.push(this.now());
      const res = await fn();
      this.update(res.headers, res.status);
      return res;
    });
    this.chain = job.catch(() => {});
    return job;
  }
  update(h, status) {
    const get = k => (h && h.get ? h.get(k) : null);
    const names = get('x-rate-limit-rules');
    const longest = () => Math.max(...this.rules.map(r => r.per));
    if (names) {
      const rules = []; const t = this.now();
      for (const n of names.split(',')) {
        const lim = (get('x-rate-limit-' + n.trim().toLowerCase()) || '').split(','), st = (get('x-rate-limit-' + n.trim().toLowerCase() + '-state') || '').split(',');
        let prev = 0; // da janela curta para a longa: o que só a longa conta aconteceu antes da curta
        lim.map((l, i) => [...l.split(':').map(Number).slice(0, 2), st[i] || '']).filter(x => x[0]).sort((a, b) => a[1] - b[1]).forEach(([max, per, s]) => {
          rules.push({ max, per: per * 1000 });
          const [cur, , ban] = s.split(':').map(Number);
          if (ban) this.until = Math.max(this.until, t + ban * 1000);
          // o site contou mais que nós (navegador, outro programa): completa
          const mine = this.hits.filter(x => x > t - per * 1000).length;
          for (let k = mine; k < (cur || 0); k++) this.hits.push(t - prev); prev = per * 1000;
        });
      }
      if (rules.length) this.rules = rules;
      this.hits.sort((a, b) => a - b);
    }
    if (status === 429) { const ra = Number(get('retry-after')) || 60; this.until = Math.max(this.until, this.now() + ra * 1000); }
    const cut = this.now() - longest(); this.hits = this.hits.filter(x => x > cut);
  }
}
module.exports = { Limiter };
