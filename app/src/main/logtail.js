'use strict';
const fs = require('fs'), path = require('path'), { StringDecoder } = require('string_decoder');
const { parseLine } = require('../core/log');
const GUESS = [];
for (const d of ['C', 'D', 'E', 'F', 'G']) GUESS.push(`${d}:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2\\logs\\Client.txt`, `${d}:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt`, `${d}:\\SteamLibrary\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt`, `${d}:\\Steam\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt`, `${d}:\\Games\\Path of Exile 2\\logs\\Client.txt`);
const guess = () => GUESS.find(f => { try { return fs.statSync(f).isFile(); } catch { return false; } }) || '';
class LogTail {
  constructor(onEvent) { this.onEvent = onEvent; this.path = ''; this.timer = null; }
  start(p) {
    this.stop(); this.path = p; if (!p) return false;
    if (path.basename(p).toLowerCase() !== 'client.txt') return false;
    try { this.pos = fs.statSync(p).size; } catch { return false; }
    this.#clean(); this.timer = setInterval(() => this.#poll(), 500); return true;
  }
  stop() { clearInterval(this.timer); this.timer = null; }
  /** Uma leitura pode terminar no meio de uma letra acentuada: o decodificador guarda o pedaço para a próxima. */
  #clean() { this.rest = ''; this.dec = new StringDecoder('utf8'); }
  #read(a, b) { const fd = fs.openSync(this.path, 'r'); try { const buf = Buffer.alloc(b - a); const n = fs.readSync(fd, buf, 0, b - a, a); return this.dec.write(buf.subarray(0, n)); } finally { fs.closeSync(fd); } }
  #poll() {
    try {
      const { size } = fs.statSync(this.path); if (size < this.pos) { this.pos = 0; this.#clean(); } if (size === this.pos) return;
      let end = Math.min(size, this.pos + 4e6); const lines = (this.rest + this.#read(this.pos, end)).split('\n'); this.pos = end; this.rest = lines.pop();
      for (const l of lines) { const e = parseLine(l); if (e) this.onEvent(e, false); }
    } catch { /* o jogo pode estar recriando o arquivo */ }
  }
}
module.exports = { LogTail, guess };
