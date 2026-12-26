// Servidor do compartilhamento de tela: apresenta um app ao outro. O vídeo não passa por aqui.
// Mensagens (JSON por WebSocket em /v1/<código>):
//   app -> servidor: hello {role, pass, name} | accept {id} | drop {id} | sig {to, data}
//   servidor -> app: ready | wait | ask {id, name} | start {id, ice} | sig {from, data} | left {id} | end {why} | error {code}
const CODE = /^[A-HJ-NP-Z2-9]{8}$/;
const HELLO_MS = 15e3, TRIES = 10, BLOCK_MS = 10 * 60e3, MAX_MSG = 64 * 1024, MAX_SIGS = 400, MAX_WAITING = 6;
const GB_HOUR = 1.35; // pior caso por espectador: 2,5 Mbps o tempo todo pelo TURN, com folga
const month = () => new Date().toISOString().slice(0, 7);

export default {
  async fetch(req, env) {
    const code = new URL(req.url).pathname.match(/^\/v1\/([^/]+)$/)?.[1];
    if (!code) return new Response('ok');
    if (!CODE.test(code)) return new Response('not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    return env.ROOM.get(env.ROOM.idFromName(code)).fetch(req);
  },
};

/** Compara sem revelar, pelo tempo de resposta, quantas letras estavam certas. */
export async function same(a, b) {
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))));
  const [x, y] = await Promise.all([h(a), h(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}

/** Uma sala por código. Quem transmite abre; os outros esperam até serem aceitos. */
export class Room {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  get guard() { return this.env.GUARD.get(this.env.GUARD.idFromName('global')); }
  ask(path, body) { return this.guard.fetch('https://guard/' + path, { method: 'POST', body: JSON.stringify(body) }).then(r => r.json()); }
  all() { return this.ctx.getWebSockets().map(ws => ({ ws, ...ws.deserializeAttachment() })).filter(x => !x.bye); }
  host() { return this.all().find(x => x.role === 'host'); }
  send(ws, m) { try { ws.send(JSON.stringify(m)); } catch { /* já saiu */ } }
  set(ws, p) { ws.serializeAttachment({ ...ws.deserializeAttachment(), ...p }); }
  shut(ws, m) { if (m) this.send(ws, m); this.set(ws, { bye: true }); try { ws.close(1000); } catch { /* já fechou */ } }

  async fetch(req) {
    if (this.all().length > 16) return new Response('full', { status: 429 });
    const [client, ws] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ id: crypto.randomUUID(), at: Date.now(), n: 0, ip: req.headers.get('CF-Connecting-IP') || '' });
    await this.arm(); return new Response(null, { status: 101, webSocket: client });
  }
  /** Próximo horário em que há algo a encerrar: quem não se apresentou ou a sala que chegou ao tempo máximo. */
  async arm() { const l = this.all(); if (!l.length) return; await this.ctx.storage.setAlarm(Math.max(Date.now() + 500, Math.min(...l.map(x => x.at + (x.role ? this.env.MAX_HOURS * 3600e3 : HELLO_MS))))); }
  async alarm() {
    const now = Date.now();
    for (const x of this.all()) if (!x.role && now >= x.at + HELLO_MS) this.shut(x.ws, { t: 'error', code: 'late' });
    const h = this.host(); if (h && now >= h.at + this.env.MAX_HOURS * 3600e3) { await this.close('time'); return; }
    await this.arm();
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_MSG) return this.shut(ws, { t: 'error', code: 'bad' });
    let m; try { m = JSON.parse(raw); } catch { return this.shut(ws, { t: 'error', code: 'bad' }); }
    const me = ws.deserializeAttachment(); if (!me || me.bye || !m) return;
    if (!me.role) return m.t === 'hello' && !me.busy ? this.hello(ws, me, m) : this.shut(ws, { t: 'error', code: 'bad' });
    if (m.t === 'sig') {
      if (me.n >= MAX_SIGS * (me.role === 'host' ? 4 : 1)) return this.shut(ws, { t: 'error', code: 'bad' }); this.set(ws, { n: me.n + 1 });
      const to = me.role === 'host' ? this.all().find(x => x.id === m.to && x.on) : me.on ? this.host() : null; if (to) this.send(to.ws, { t: 'sig', from: me.id, data: m.data }); return;
    }
    if (me.role !== 'host') return;
    const v = this.all().find(x => x.role === 'view' && x.id === m.id); if (!v) return;
    if (m.t === 'drop') { this.shut(v.ws, { t: 'end', why: v.on ? 'removed' : 'refused' }); await this.count(v); }
    if (m.t === 'accept' && !v.on) {
      if (this.all().filter(x => x.on).length >= +this.env.MAX_VIEWERS) return this.send(ws, { t: 'error', code: 'full' });
      this.set(v.ws, { on: Date.now() }); const ice = await this.ice(); this.send(v.ws, { t: 'start', id: v.id, ice }); this.send(ws, { t: 'start', id: v.id, ice });
    }
  }
  async hello(ws, me, m) {
    this.set(ws, { busy: true }); const no = code => this.shut(ws, { t: 'error', code });
    if (!this.env.GROUP_PASSWORD) return no('setup');
    if ((await this.ask('blocked', { ip: me.ip })).blocked) return no('blocked');
    if (!(await same(m.pass, this.env.GROUP_PASSWORD))) { await this.ask('fail', { ip: me.ip }); return no('pass'); }
    const name = String(m.name || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 24) || '?', host = this.host();
    if (m.role === 'host') { if (host) return no('taken'); this.set(ws, { role: 'host', name }); this.send(ws, { t: 'ready' }); return this.arm(); }
    if (!host) { await this.ask('fail', { ip: me.ip }); return no('gone'); }
    if (this.all().filter(x => x.role === 'view' && !x.on).length >= MAX_WAITING) return no('full');
    this.set(ws, { role: 'view', name }); this.send(ws, { t: 'wait' }); this.send(host.ws, { t: 'ask', id: me.id, name }); return this.arm();
  }
  /** Endereços para a conexão. O TURN só entra se estiver configurado e abaixo do limite do mês. */
  async ice() {
    const stun = [{ urls: ['stun:stun.cloudflare.com:3478'] }], { TURN_KEY_ID: id, TURN_KEY_API_TOKEN: key } = this.env; if (!id || !key) return stun;
    try {
      const live = this.all().filter(x => x.on).length * this.env.MAX_HOURS * GB_HOUR; if ((await this.ask('use', { gb: 0 })).gb + live > +this.env.TURN_LIMIT_GB) return stun;
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: Math.round(this.env.MAX_HOURS * 3600) }), signal: AbortSignal.timeout(5000) });
      const l = r.ok ? (await r.json()).iceServers : null; return Array.isArray(l) && l.length ? l : stun;
    } catch { return stun; }
  }
  /** Soma ao mês o tempo de quem assistiu, como se todo o vídeo tivesse passado pelo TURN. */
  async count(v) { if (v.on) await this.ask('use', { gb: (Date.now() - v.on) / 3600e3 * GB_HOUR }); }
  async close(why) { const l = this.all(); for (const x of l) this.shut(x.ws, { t: 'end', why }); for (const x of l) await this.count(x); }
  async webSocketClose(ws) {
    const me = ws.deserializeAttachment(); if (!me || me.bye) return; this.set(ws, { bye: true }); try { ws.close(1000); } catch { /* já fechou */ }
    if (me.role === 'host') return this.close('host');
    if (me.role === 'view') { const h = this.host(); if (h) this.send(h.ws, { t: 'left', id: me.id }); await this.count(me); }
  }
  webSocketError(ws) { return this.webSocketClose(ws); }
}

/** Único para todas as salas: tentativas erradas por endereço e o uso estimado do TURN no mês. */
export class Guard {
  constructor(ctx) { this.ctx = ctx; this.bad = new Map(); }
  async fetch(req) {
    const op = new URL(req.url).pathname.slice(1), b = await req.json(), now = Date.now();
    if (op === 'use') { const k = 'gb-' + month(), gb = ((await this.ctx.storage.get(k)) || 0) + Math.max(0, +b.gb || 0); if (b.gb > 0) await this.ctx.storage.put(k, gb); return Response.json({ gb }); }
    const l = (this.bad.get(b.ip) || []).filter(t => now - t < BLOCK_MS);
    if (op === 'fail') { l.push(now); this.bad.set(b.ip, l); if (this.bad.size > 5000) this.bad.delete(this.bad.keys().next().value); }
    return Response.json({ blocked: l.length >= TRIES });
  }
}
