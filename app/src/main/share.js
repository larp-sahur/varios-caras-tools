'use strict';
// Compartilhar tela: fala com o servidor de conexão (pasta server/) e guarda a senha do grupo, cifrada pelo Windows. O vídeo em si é do WebRTC, em ui/share.js.
const { randomBytes } = require('crypto');
/** Só letras sem acento e números, em maiúsculas: "João 1" e "joao-1" são o mesmo código. */
const cleanCode = s => String(s || '').normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16), goodCode = c => /^[A-Z0-9]{4,16}$/.test(c);
class Share {
  constructor({ url, read, write, seal, open, send, sources, fetch = globalThis.fetch, WS = globalThis.WebSocket, diag = () => {}, hidden = () => false }) { Object.assign(this, { hidden, url, read, write, seal, open, send, sources, fetch, WS, diag }); this.ws = {}; this.pick = null; }
  get name() { return this.read()?.name || ''; }
  get pass() { const p = this.read()?.pass; try { return p ? this.open(p) : ''; } catch { return ''; } }
  view() { return { ready: !!this.url, name: this.name, hasPass: !!this.pass, quality: this.read()?.quality || '1080p60', sound: this.read()?.sound !== false, volume: this.read()?.volume ?? 1, auto: this.read()?.auto === true, ding: this.read()?.ding !== false, code: this.read()?.code || '', last: this.read()?.last || '', saved: this.read()?.saved || [] }; }
  /** Nome (opcional, para quem compartilha saber quem está pedindo), senha do grupo, qualidade, som, volume, aceitar todos sem perguntar, som das mensagens, o código fixo desta pessoa, o último código que ela assistiu e os códigos salvos, cada um com a sua etiqueta. */
  setup({ name, pass, ...o }) { const d = { ...this.read() }; if (['1080p60', '1080p30', '720p60', '720p30', '480p30'].includes(o.quality)) d.quality = o.quality; if (typeof o.sound === 'boolean') d.sound = o.sound; for (const k of ['code', 'last']) if (goodCode(cleanCode(o[k]))) d[k] = cleanCode(o[k]); if (Array.isArray(o.saved)) { const m = new Map(); for (const s of o.saved) { const c = cleanCode(s?.code); if (goodCode(c)) m.set(c, String(s.tag || '').trim().slice(0, 24) || c); } d.saved = [...m].slice(0, 50).map(([code, tag]) => ({ code, tag })); } for (const k of ['auto', 'ding']) if (typeof o[k] === 'boolean') d[k] = o[k]; if (o.volume >= 0 && o.volume <= 1) d.volume = +o.volume; if (typeof name === 'string') d.name = name.trim().slice(0, 24); if (typeof pass === 'string' && pass) d.pass = this.seal(pass.slice(0, 200)); this.write(d); return this.view(); }
  /** Abre a sala (sid "host") ou entra em uma (qualquer outro sid); várias podem ficar abertas juntas. Só acontece depois de um clique. */
  connect(sid, code) {
    sid = String(sid); const role = sid === 'host' ? 'host' : 'view'; this.stop(sid); const say = m => this.send({ ...m, sid }); code = role === 'host' ? this.view().code : cleanCode(code); if (!goodCode(code)) { say({ t: 'error', code: 'gone' }); return ''; }
    let ws; try { ws = new this.WS(`${this.url}/v1/${code}`); } catch (e) { this.diag('tela', e.message); say({ t: 'error', code: 'net' }); return ''; }
    this.ws[sid] = ws; let over = false; const mine = () => this.ws[sid] === ws, end = m => { if (over) return; over = true; clearInterval(beat); clearTimeout(slow); if (mine()) { delete this.ws[sid]; say(m); } try { ws.close(); } catch { /* já fechou */ } };
    const beat = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 30e3), slow = setTimeout(() => end({ t: 'error', code: 'net' }), 12e3);
    ws.addEventListener('open', () => ws.send(JSON.stringify({ t: 'hello', role, pass: this.pass, name: this.name, ...(role === 'host' && { key: this.key(), ...(this.hidden() && { quiet: true }) }) })));
    ws.addEventListener('message', e => { if (e.data === 'pong' || !mine()) return; let m; try { m = JSON.parse(e.data); } catch { return; } clearTimeout(slow); if (m.t === 'end' || (m.t === 'error' && !(role === 'host' && m.code === 'full'))) return end(m); say(m); });
    ws.addEventListener('close', () => end({ t: 'end', why: 'net' })); ws.addEventListener('error', () => end({ t: 'error', code: 'net' }));
    return code;
  }
  /** Uso do TURN no mês, para Ajustes. Sem senha salva não há o que mostrar; uma senha recusada não é tentada de novo. */
  async turn() {
    const pass = this.pass; if (!this.url || !pass) return null; if (this.refused === pass) return { error: 'pass' };
    try { const r = await this.fetch(this.url.replace(/^ws/, 'http') + '/turn', { method: 'POST', body: JSON.stringify({ pass }), signal: AbortSignal.timeout(15e3) }), u = await r.json(); if (u.error === 'pass') this.refused = pass; return u; } catch (e) { this.diag('turn', e.message); return { error: 'net' }; }
  }
  /** Segredo sorteado uma vez, que prova ao servidor que é a mesma pessoa reabrindo o seu código. */
  key() { const d = this.read() || {}; if (d.key) return d.key; const key = randomBytes(16).toString('hex'); this.write({ ...d, key }); return key; }
  /** Mudou em Ajustes se os outros podem ver que está ao vivo: vale já para a transmissão aberta. */
  quiet() { const w = this.ws.host; if (w?.readyState === 1) w.send(JSON.stringify({ t: 'quiet', quiet: this.hidden() })); }
  post(sid, m) { const w = this.ws[sid]; if (w?.readyState === 1 && ['accept', 'drop', 'sig'].includes(m?.t)) w.send(JSON.stringify(m)); }
  /** Fecha uma sessão, ou todas. */
  stop(sid) { if (sid === undefined) { for (const k of Object.keys(this.ws)) this.stop(k); return; } const w = this.ws[sid]; delete this.ws[sid]; if (sid === 'host') this.pick = null; try { w?.close(); } catch { /* já fechou */ } }
}
module.exports = { Share, cleanCode };
