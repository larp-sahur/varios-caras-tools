'use strict';
// Contador de pessoas com o app aberto: uma conexão com o servidor (pasta server/) que só mantém o sinal de vida. Não envia nome, código nem nada do jogo.
const PING = 5 * 60e3, FIRST = 30e3, LAST = 30 * 60e3;
class Online {
  constructor({ url, send, WS = globalThis.WebSocket, rnd = Math.random }) { Object.assign(this, { url, send, WS, rnd }); this.n = null; this.ws = null; this.on = false; this.fails = 0; }
  set(on) { if (on && !this.on && this.url) { this.on = true; this.fails = 0; this.open(); } else if (!on) this.stop(); }
  get path() { return '/online'; }
  hello() { /* não se identifica */ }
  /** O valor que veio na mensagem, ou undefined se não for uma. */
  take(m) { return Number.isInteger(m?.n) && m.n > 0 ? m.n : undefined; }
  tell(n) { if (n !== this.n) { this.n = n; this.send(n); } }
  open() {
    clearTimeout(this.again); let ws, beat, live = true, heard = true; const at = Date.now(), t = setTimeout(() => end(), 15e3);
    const end = () => { if (!live) return; live = false; clearInterval(beat); clearTimeout(t); try { ws?.close(); } catch { /* já fechou */ } if (this.ws !== ws || !this.on) return; this.ws = null; this.tell(null); if (Date.now() - at > PING) this.fails = 0; this.retry(); };
    try { ws = new this.WS(this.url + this.path); } catch { live = false; clearTimeout(t); this.ws = null; return this.retry(); } this.ws = ws;
    ws.addEventListener('message', e => { if (!live || this.ws !== ws) return; heard = true; if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; } const v = this.take(m); if (v !== undefined) { clearTimeout(t); this.tell(v); } });
    ws.addEventListener('open', () => { this.hello(ws); beat = setInterval(() => { if (!heard) return end(); heard = false; try { ws.send('ping'); } catch { end(); } }, PING); beat.unref?.(); }); ws.addEventListener('close', end); ws.addEventListener('error', end);
  }
  /** Tenta de novo cada vez mais devagar, e nem todos ao mesmo tempo: o limite diário do servidor é o mesmo do compartilhamento de tela. */
  retry() { this.again = setTimeout(() => this.open(), Math.min(LAST, FIRST * 2 ** this.fails++) * (0.75 + this.rnd() / 2)); this.again.unref?.(); }
  stop() { this.on = false; clearTimeout(this.again); const w = this.ws; this.ws = null; this.tell(null); try { w?.close(); } catch { /* já fechou */ } }
}
/** Quais dos códigos salvos estão transmitindo agora. Só fica ligado com a aba aberta e a janela à vista. Quem transmite não fica sabendo. */
class Live extends Online {
  constructor({ codes, pass, ...o }) { super({ ...o, send: l => o.send(l && JSON.parse(l)) }); Object.assign(this, { codes, pass }); this.tab = false; this.seen = false; }
  get path() { return '/live'; }
  hello(ws) { this.sent = this.codes().join(); ws.send(JSON.stringify({ pass: this.used = this.pass(), codes: this.codes() })); }
  take(m) { if (m?.error) { if (m.error === 'pass') this.refused = this.used; this.on = false; return undefined; } return Array.isArray(m?.live) ? JSON.stringify(m.live.filter(c => typeof c === 'string')) : undefined; }
  /** Liga, desliga ou manda a lista nova, conforme a aba, a janela, a senha e os códigos salvos. Uma senha recusada não é tentada de novo. */
  sync(p = {}) {
    Object.assign(this, p); const l = this.codes(), pass = this.pass(), want = this.tab && this.seen && l.length > 0 && !!pass && pass !== this.refused;
    if (this.on && this.ws && pass !== this.used && this.used !== undefined) this.stop(); this.set(want);
    if (want && this.ws?.readyState === 1 && l.join() !== this.sent) { this.sent = l.join(); this.ws.send(JSON.stringify({ codes: l })); }
  }
  stop() { this.used = undefined; super.stop(); }
}
module.exports = { Online, Live };
