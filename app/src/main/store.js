'use strict';
const fs = require('fs'), path = require('path');
class Store {
  constructor(dir) { this.dir = dir; fs.mkdirSync(dir, { recursive: true }); this.timers = {}; this.pending = {}; }
  file(n) { return path.join(this.dir, n.replace(/[^\w.-]/g, '_') + '.json'); }
  read(n, d = null) { try { return JSON.parse(fs.readFileSync(this.file(n), 'utf8')); } catch { return d; } }
  write(n, v) { const f = this.file(n); fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); }
  later(n, get, ms = 3000) { this.pending[n] = get; clearTimeout(this.timers[n]); this.timers[n] = setTimeout(() => this.flushOne(n), ms); }
  flushOne(n) { const g = this.pending[n]; delete this.pending[n]; if (g) try { this.write(n, g()); } catch { /* disco cheio ou sem permissão */ } }
  flush() { for (const n of Object.keys(this.pending)) this.flushOne(n); }
}
module.exports = { Store };
