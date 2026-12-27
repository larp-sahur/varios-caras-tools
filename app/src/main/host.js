'use strict';
// Trabalho pesado num processo à parte, com prioridade abaixo da do jogo. Parado por alguns minutos, o processo fecha e devolve a memória.
const { utilityProcess } = require('electron');
class Host {
  constructor(file, { idle = 3 * 60e3, diag = () => {} } = {}) { Object.assign(this, { file, idle, diag, calls: new Map(), n: 0, loaded: 0, w: null, timer: null, ends: [] }); }
  call(op, a) {
    clearTimeout(this.timer); const w = (this.w ??= this.#open());
    return new Promise((ok, no) => { const n = ++this.n; this.calls.set(n, [ok, no]); w.postMessage({ n, op, a }); });
  }
  #open() {
    const w = utilityProcess.fork(this.file, [], { serviceName: 'Vários Caras Tools' });
    w.on('message', m => { const c = this.calls.get(m.n); this.calls.delete(m.n); if (!this.calls.size) this.#rest(); if (!c) return; if (m.e) c[1](new Error(m.e)); else c[0](m.r); });
    w.on('exit', code => { if (this.w !== w) return; this.#gone(); if (code) this.diag('processo', this.file, 'fechou', code); });
    return w;
  }
  #rest() { clearTimeout(this.timer); this.timer = setTimeout(() => this.stop(), this.idle); this.timer.unref?.(); }
  #gone() { clearTimeout(this.timer); this.w = null; this.loaded = 0; const l = [...this.calls.values()]; this.calls.clear(); for (const c of l) c[1](new Error('closed')); for (const f of this.ends) f(); }
  /** Avisa quando o processo fecha: quem guarda dados dele solta também. */
  onEnd(f) { this.ends.push(f); }
  stop() { const w = this.w; if (!w) return; this.#gone(); w.kill(); }
}
module.exports = { Host };
