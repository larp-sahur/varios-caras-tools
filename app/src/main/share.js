'use strict';
// Compartilhar tela: fala com o servidor de conexão (pasta server/) e guarda a senha do grupo, cifrada pelo Windows. O vídeo em si é do WebRTC, em ui/share.js.
const { randomInt } = require('crypto');
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 8 }, () => ABC[randomInt(ABC.length)]).join(''), cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
class Share {
  constructor({ url, read, write, seal, open, send, sources, WS = globalThis.WebSocket, diag = () => {} }) { Object.assign(this, { url, read, write, seal, open, send, sources, WS, diag }); this.ws = { host: null, view: null }; this.pick = null; }
  get name() { return this.read()?.name || ''; }
  get pass() { const p = this.read()?.pass; try { return p ? this.open(p) : ''; } catch { return ''; } }
  view() { return { ready: !!this.url, name: this.name, hasPass: !!this.pass, quality: this.read()?.quality || '1080p60', sound: this.read()?.sound !== false, volume: this.read()?.volume ?? 1, auto: this.read()?.auto === true }; }
  /** Nome (opcional, para quem compartilha saber quem está pedindo), senha do grupo, qualidade, som, volume e aceitar todos sem perguntar. */
  setup({ name, pass, ...o }) { const d = { ...this.read() }; if (['1080p60', '1080p30', '720p60', '720p30', '480p30'].includes(o.quality)) d.quality = o.quality; if (typeof o.sound === 'boolean') d.sound = o.sound; if (typeof o.auto === 'boolean') d.auto = o.auto; if (o.volume >= 0 && o.volume <= 1) d.volume = +o.volume; if (typeof name === 'string') d.name = name.trim().slice(0, 24); if (typeof pass === 'string' && pass) d.pass = this.seal(pass.slice(0, 200)); this.write(d); return this.view(); }
  /** Abre a sala (role host) ou entra em uma (role view); as duas podem ficar abertas juntas. Só acontece depois de um clique. */
  connect(role, code) {
    role = role === 'host' ? 'host' : 'view'; this.stop(role); const say = m => this.send({ ...m, role }); code = role === 'host' ? newCode() : cleanCode(code); if (code.length !== 8 || [...code].some(c => !ABC.includes(c))) { say({ t: 'error', code: 'gone' }); return ''; }
    let ws; try { ws = new this.WS(`${this.url}/v1/${code}`); } catch (e) { this.diag('tela', e.message); say({ t: 'error', code: 'net' }); return ''; }
    this.ws[role] = ws; let over = false; const mine = () => this.ws[role] === ws, end = m => { if (over) return; over = true; clearInterval(beat); clearTimeout(slow); if (mine()) { this.ws[role] = null; say(m); } try { ws.close(); } catch { /* já fechou */ } };
    const beat = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 30e3), slow = setTimeout(() => end({ t: 'error', code: 'net' }), 12e3);
    ws.addEventListener('open', () => ws.send(JSON.stringify({ t: 'hello', role, pass: this.pass, name: this.name })));
    ws.addEventListener('message', e => { if (e.data === 'pong' || !mine()) return; let m; try { m = JSON.parse(e.data); } catch { return; } clearTimeout(slow); if (m.t === 'end' || (m.t === 'error' && !(role === 'host' && m.code === 'full'))) return end(m); say(m); });
    ws.addEventListener('close', () => end({ t: 'end', why: 'net' })); ws.addEventListener('error', () => end({ t: 'error', code: 'net' }));
    return code;
  }
  post(role, m) { const w = this.ws[role]; if (w?.readyState === 1 && ['accept', 'drop', 'sig'].includes(m?.t)) w.send(JSON.stringify(m)); }
  stop(role) { const w = this.ws[role]; if (role in this.ws) this.ws[role] = null; if (role === 'host') this.pick = null; try { w?.close(); } catch { /* já fechou */ } }
}
module.exports = { Share, newCode, cleanCode };
