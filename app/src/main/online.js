'use strict';
// Contador de pessoas com o app aberto: uma conexão com o servidor (pasta server/) que só mantém o sinal de vida. Não envia nome, código nem nada do jogo.
const PING = 5 * 60e3, FIRST = 30e3, LAST = 30 * 60e3;
class Online {
  constructor({ url, send, WS = globalThis.WebSocket, rnd = Math.random }) { Object.assign(this, { url, send, WS, rnd }); this.n = null; this.ws = null; this.on = false; this.fails = 0; }
  set(on) { if (on && !this.on && this.url) { this.on = true; this.fails = 0; this.open(); } else if (!on) this.stop(); }
  tell(n) { if (n !== this.n) { this.n = n; this.send(n); } }
  open() {
    clearTimeout(this.again); let ws, beat, live = true, heard = true; const at = Date.now(), t = setTimeout(() => end(), 15e3);
    const end = () => { if (!live) return; live = false; clearInterval(beat); clearTimeout(t); try { ws?.close(); } catch { /* já fechou */ } if (this.ws !== ws || !this.on) return; this.ws = null; this.tell(null); if (Date.now() - at > PING) this.fails = 0; this.retry(); };
    try { ws = new this.WS(this.url + '/online'); } catch { live = false; clearTimeout(t); this.ws = null; return this.retry(); } this.ws = ws;
    ws.addEventListener('message', e => { if (!live || this.ws !== ws) return; heard = true; if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; } if (Number.isInteger(m?.n) && m.n > 0) { clearTimeout(t); this.tell(m.n); } });
    ws.addEventListener('open', () => { beat = setInterval(() => { if (!heard) return end(); heard = false; try { ws.send('ping'); } catch { end(); } }, PING); beat.unref?.(); }); ws.addEventListener('close', end); ws.addEventListener('error', end);
  }
  /** Tenta de novo cada vez mais devagar, e nem todos ao mesmo tempo: o limite diário do servidor é o mesmo do compartilhamento de tela. */
  retry() { this.again = setTimeout(() => this.open(), Math.min(LAST, FIRST * 2 ** this.fails++) * (0.75 + this.rnd() / 2)); this.again.unref?.(); }
  stop() { this.on = false; clearTimeout(this.again); const w = this.ws; this.ws = null; this.tell(null); try { w?.close(); } catch { /* já fechou */ } }
}
module.exports = { Online };
