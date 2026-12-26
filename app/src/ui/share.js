'use strict';
// Aba Share screen: transmite uma janela para quem tiver o código e assiste a quem está transmitindo, uma coisa, outra ou as duas ao mesmo tempo. O vídeo vai direto entre os apps (WebRTC).
const SH = { v: null, src: null, err: '', busy: false, in: '', setup: false, tab: 'host' };
// Duas sessões que não dependem uma da outra: HO transmite, VI assiste.
const HO = { role: 'host', on: false, code: '', pending: '', name: '', cam: null, peers: new Map(), asks: [], kicked: false }, VI = { role: 'view', on: false, busy: false, live: false, hold: false, peers: new Map(), asks: [] };
const shCall = (x, op, a) => api.call('share', op, x.role, a), shPost = (x, m) => shCall(x, 'post', m).catch(() => {}), shLeave = x => shCall(x, 'stop').catch(() => {});
shLeave(HO); shLeave(VI); // a página recarregou, por exemplo ao trocar o idioma: fecha o que ficou aberto
const SHERR = { pass: tr('Wrong group password. Type it again.'), setup: tr('The server has no group password set yet.'), gone: tr('Nobody is sharing with this code right now. Check the code, or try again when the person starts.'), full: tr('The room is full.'), blocked: tr('Too many wrong attempts. Try again in 10 minutes.'), net: tr('Couldn’t reach the server. Check your internet connection.'), many: tr('You created too many rooms. Try again in an hour.'), taken: tr('Someone else is already sharing with this code. Choose another one.') };
const SHEND = { host: tr('The screen share has ended.'), removed: tr('You were removed from this screen share.'), refused: tr('Your request was declined.'), time: tr('The room reached its time limit.'), net: tr('The connection to the server dropped.') };
/** Qualidades: altura, quadros por segundo e o máximo de bits por segundo para cada pessoa. */
const SHQ = { '1080p60': [1080, 60, 8e6], '1080p30': [1080, 30, 5e6], '720p60': [720, 60, 4.5e6], '720p30': [720, 30, 2.5e6], '480p30': [480, 30, 1.2e6] };
const shQ = () => SHQ[SH.v?.quality] || SHQ['1080p60'], shSize = () => { const [y, f] = shQ(); return { width: { max: y * 16 / 9 | 0 }, height: { max: y }, frameRate: { ideal: f, max: f } }; };
const shSave = async p => { Object.assign(SH.v, p); try { SH.v = await api.call('share', 'setup', p); } catch { /* vale até fechar o app */ } };
/** Muda a qualidade, inclusive com gente assistindo. */
async function shSetQ(quality) {
  await shSave({ quality }); const t = HO.cam?.getVideoTracks()[0]; if (!t) return; await t.applyConstraints(shSize()).catch(() => {});
  for (const p of HO.peers.values()) if (p.tx) { const q = p.tx.sender.getParameters(); if (q.encodings?.[0]) { q.encodings[0].maxBitrate = shQ()[2]; q.encodings[0].maxFramerate = shQ()[1]; await p.tx.sender.setParameters(q).catch(() => {}); } }
}
const shQSel = () => h('label', { class: 'shopt' }, tr('Quality'), select(Object.entries(SHQ).map(([k, [y, f, b]]) => [k, tr('{0}p at {1} FPS (up to {2} Mbps per person)', y, f, nf(b / 1e6))]), SH.v.quality, shSetQ));
const shSound = (on, off) => h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: SH.v.sound && !off, disabled: !!off, onchange: e => { shSave({ sound: e.target.checked }); on?.(e.target.checked); } }), tr('Share the sound'));
const shVideo = h('video', { autoplay: '', playsinline: '', class: 'shvid', ondblclick: () => shFull() }), shPrev = h('video', { autoplay: '', playsinline: '', class: 'shvid' }); shPrev.muted = true;
// Pausa de verdade (botão ou tecla de mídia). Redesenhar a aba também pausa por um instante, mas aí o vídeo já voltou quando o evento chega.
shVideo.addEventListener('pause', () => { if (VI.on && shVideo.isConnected && shVideo.paused) { VI.hold = true; shBar(); } }); shVideo.addEventListener('play', () => { if (VI.hold) { VI.hold = false; shBar(); } });
/** Volta para o ao vivo: descarta o que ficou guardado no player e continua do quadro mais novo. */
const shSync = () => { const m = shVideo.srcObject; if (!m) return; VI.hold = false; shVideo.srcObject = null; shVideo.srcObject = m; shVideo.play().catch(() => {}); shBar(); };
// O player de quem assiste, com os controles do app: embaixo do vídeo na janela, por cima dele na tela cheia, onde somem com o mouse parado.
const SHI = { pause: 'M5.5 3v10M10.5 3v10', play: 'M5 3l7.5 5L5 13z', sync: 'M13 8a5 5 0 1 1-1.6-3.7M13 2v3h-3', vol: 'M2.5 6.2v3.6H5L8.5 13V3L5 6.2zM10.8 6a3 3 0 0 1 0 4M12.6 4.2a5.5 5.5 0 0 1 0 7.6', mute: 'M2.5 6.2v3.6H5L8.5 13V3L5 6.2zM11 6.2l3.4 3.6M14.4 6.2L11 9.8', full: 'M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3', exit: 'M6 3v3H3M13 6h-3V3M10 13v-3h3M3 10h3v3' };
const shInFull = () => document.fullscreenElement === shPlay;
const shFull = () => { if (VI.on) (shInFull() ? document.exitFullscreen() : shPlay.requestFullscreen()).catch(() => {}); };
const shBtn = (on, cls = '') => h('button', { type: 'button', class: 'shb ' + cls, onclick: on });
const shBPause = shBtn(() => (shVideo.paused ? shSync() : shVideo.pause())), shBSync = shBtn(() => shSync(), 'txt'), shBMute = shBtn(() => { shVideo.muted = !shVideo.muted; }), shBFull = shBtn(() => shFull());
const shVol = h('input', { type: 'range', min: 0, max: 100, 'aria-label': tr('Volume'), oninput: e => { shVideo.volume = e.target.value / 100; shVideo.muted = false; }, onchange: e => shSave({ volume: e.target.value / 100 }) });
const shPlay = h('div', { class: 'shplay' }, shVideo, h('div', { class: 'shbar' }, shBPause, shBSync, h('span', { class: 'grow' }), shBMute, shVol, shBFull));
function shBar() {
  const set = (b, ic, t, txt) => { if (b.dataset.i === ic) return; b.dataset.i = ic; b.title = t; if (!txt) b.setAttribute('aria-label', t); fill(b, icon(SHI[ic]), txt); }, off = shVideo.muted || !shVideo.volume;
  set(shBPause, VI.hold ? 'play' : 'pause', VI.hold ? tr('Resume') : tr('Pause')); set(shBSync, 'sync', tr('Skips any delay and goes back to live'), tr('Sync')); set(shBMute, off ? 'mute' : 'vol', off ? tr('Unmute') : tr('Mute')); set(shBFull, shInFull() ? 'exit' : 'full', shInFull() ? tr('Exit full screen') : tr('Full screen'));
  shVol.value = off ? 0 : Math.round(shVideo.volume * 100); shPlay.classList.toggle('held', VI.hold);
}
let shIdle; const shMove = () => { shPlay.classList.remove('idle'); clearTimeout(shIdle); shIdle = setTimeout(() => shPlay.classList.add('idle'), 2500); };
for (const e of ['mousemove', 'mousedown', 'keydown']) shPlay.addEventListener(e, shMove);
shVideo.addEventListener('volumechange', shBar); document.addEventListener('fullscreenchange', () => { shBar(); shMove(); if (VI.on && !shInFull()) shDraw(); });
/** A mesma limpeza que o app faz antes de usar um código. */
const shClean = c => String(c || '').normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
const shDraw = () => { shWho(); shSign(); if (cur === 'tela') drawShare(); };
function shEnd(x, msg = '') {
  for (const p of x.peers.values()) p.pc.close(); x.peers.clear(); fill(x.log); x.msg.value = ''; SH.err = msg;
  if (x === HO) { SH.busy = false; x.cam?.getTracks().forEach(t => t.stop()); shPrev.srcObject = null; Object.assign(x, { on: false, code: '', pending: '', cam: null, asks: [], kicked: false }); SH.src = null; }
  else { shVideo.srcObject = null; if (shInFull()) document.exitFullscreen().catch(() => {}); Object.assign(x, { on: false, busy: false, live: false, hold: false }); }
  shDraw();
}
const shStop = x => { const o = x === HO ? VI : HO; if (o.on) SH.tab = o.role; shLeave(x); shEnd(x); };
/** Sinais no topo do app, em qualquer aba: um enquanto transmite, outro enquanto assiste. Clicar abre a transmissão. */
const shSignBtn = (x, cls, ic) => { const n = h('span', { class: 'num' }), b = h('button', { class: 'shsign ' + cls, hidden: '', onclick: () => { SH.tab = x.role; if (cur === 'tela') shDraw(); else go('tela'); } }, h('i'), icon(ic), n); b.n = n; return b; };
const shSHost = shSignBtn(HO, 'host', 'M2 3h12v8H2zM6 13.5h4M8 11v2.5'), shSView = shSignBtn(VI, 'view', 'M1.5 8S4 3.8 8 3.8 14.5 8 14.5 8 12 12.2 8 12.2 1.5 8 1.5 8zM8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z');
$('.top .grow').before(shSHost, shSView);
function shSign() {
  const n = [...HO.peers.values()].filter(p => p.state === 'connected').length, set = (b, on, t, k) => { b.hidden = !on; b.title = t; b.setAttribute('aria-label', t); b.n.textContent = k; };
  set(shSHost, HO.on, tr('You are sharing your screen. Watching: {0}', n) + (HO.asks.length ? '. ' + tr('Waiting for you to accept: {0}', HO.asks.length) : ''), n || ''); shSHost.classList.toggle('ask', HO.asks.length > 0);
  set(shSView, VI.on && VI.live, tr('You are watching a screen'), '');
}
async function loadShare() { try { SH.v = await api.call('share', 'view'); SH.in ||= SH.v.last; } catch (e) { SH.err = e.message; } shDraw(); }
/** O código é da pessoa e não muda: sem um, não dá para começar. */
async function shStart(e) {
  e.preventDefault(); const code = shClean($('#shcode').value); if (code.length < 4) { SH.err = tr('Choose a code with 4 to 16 letters or numbers.'); return shDraw(); }
  await shSave({ code }); return shSources();
}
async function shSources() { SH.busy = true; SH.err = ''; shDraw(); try { SH.src = await api.call('share', 'sources'); if (!SH.src.length) { SH.src = null; SH.err = tr('No window to share was found.'); } } catch (e) { SH.src = null; SH.err = e.message; } SH.busy = false; shDraw(); }
/** Primeiro a imagem, depois a sala: se a captura falhar, nenhum código é criado. */
async function shHost(s) {
  SH.busy = true; shDraw();
  const grab = async sound => { const audio = await shCall(HO, 'pick', { id: s.id, sound }); return navigator.mediaDevices.getDisplayMedia({ audio: audio && { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: shSize() }); };
  // sem aparelho de som, ou se a captura do som falhar, compartilha só o vídeo
  try { HO.cam = await grab(true).catch(() => grab(false)); }
  catch { return shEnd(HO, tr('Couldn’t capture this window. Make sure it isn’t minimized and try again.')); }
  const t = HO.cam.getVideoTracks()[0]; t.contentHint = 'motion'; t.addEventListener('ended', () => { shLeave(HO); shEnd(HO, tr('The shared window was closed.')); }); shPrev.srcObject = HO.cam; const a = HO.cam.getAudioTracks()[0]; if (a) { a.enabled = SH.v.sound; a.addEventListener('ended', () => { HO.cam?.removeTrack(a); shDraw(); }); } Object.assign(HO, { on: true, name: s.name }); SH.tab = 'host'; SH.src = null; SH.busy = false; shDraw();
  try { HO.pending = await shCall(HO, 'open'); } catch (e) { shEnd(HO, e.message); }
}
async function shJoin() {
  if (!SH.in.trim()) return; if (HO.code && shClean(SH.in) === HO.code) { SH.err = tr('This is your own code. Type the code of the person you want to watch.'); return shDraw(); }
  try { SH.v = await api.call('share', 'setup', { name: $('#shname')?.value ?? SH.v.name, last: SH.in }); } catch { /* o nome é opcional */ }
  shVideo.muted = false; shVideo.volume = SH.v.volume; Object.assign(VI, { on: true, busy: true, live: false }); SH.err = ''; SH.tab = 'view'; shDraw(); try { await shCall(VI, 'open', SH.in); } catch (e) { shEnd(VI, e.message); }
}
/** H.264 na frente: é o que as placas de vídeo codificam sozinhas, então pesa menos no jogo. */
function shCodec(tx) { const c = RTCRtpSender.getCapabilities('video')?.codecs || [], k = x => (/H264/i.test(x.mimeType) ? 0 : 1); try { tx.setCodecPreferences([...c].sort((a, b) => k(a) - k(b))); } catch { /* fica o padrão */ } }
/** Começa na metade do máximo, até 4 Mbps, em vez de 0,3: sem isso a imagem leva uns 10 segundos para ficar nítida. Se a internet não aguentar, cai sozinho. */
const shFast = t => String(t).replace(/^(a=fmtp:\d+ (?!apt=)(?!.*useinbandfec).*)$/gm, '$1;x-google-start-bitrate=' + Math.round(Math.min(4e6, shQ()[2] / 2) / 1e3));
/** Música e efeitos em estéreo: o padrão das chamadas é voz em mono. */
const shStereo = t => String(t).replace(/^(a=fmtp:\d+ .*useinbandfec=1.*)$/gm, '$1;stereo=1;maxaveragebitrate=128000');
// Chat: vai direto entre os apps, junto com o vídeo, sem passar pelo servidor. Quem compartilha repassa as mensagens e põe o nome de quem escreveu.
for (const x of [HO, VI]) { x.log = h('div', { class: 'shlog', role: 'log', 'aria-label': tr('Chat') }); x.msg = h('input', { maxlength: 300, placeholder: tr('Write a message'), 'aria-label': tr('Write a message') }); }
/** No máximo tantas mensagens a cada 5 segundos. Quem escreve é segurado antes, com o texto no campo; quem compartilha confere com folga. */
const shRate = max => { let n = 0, t0 = 0; return () => { const now = Date.now(); if (now - t0 > 5000) { t0 = now; n = 0; } return ++n <= max; }; }; HO.may = shRate(8); VI.may = shRate(8);
const shOpen = x => [...x.peers.values()].filter(p => p.chat?.readyState === 'open');
function shSay({ log }, name, text, me) {
  const end = log.scrollHeight - log.scrollTop - log.clientHeight < 40; log.append(h('div', null, h('b', me ? { class: 'me' } : null, name), ' ', text));
  while (log.childElementCount > 200) log.firstChild.remove(); if (end || me) log.scrollTop = log.scrollHeight;
}
function shSend(e, x) {
  e.preventDefault(); const text = x.msg.value.trim(), to = shOpen(x); if (!text || !to.length || !x.may()) return; x.msg.value = '';
  for (const p of to) p.chat.send(JSON.stringify(x === HO ? { name: SH.v.name, host: true, text } : { text })); shSay(x, tr('You'), text, true);
}
/** Quem compartilha conta a cada pessoa quem está na sala, só quando muda. "me" é a posição de quem recebe. */
function shWho() {
  if (!HO.on) return; const on = shOpen(HO), who = on.map(p => p.name || '');
  on.forEach((p, me) => { const t = JSON.stringify({ who, me, host: SH.v.name || '' }); if (p.sent !== t) { p.sent = t; p.chat.send(t); } });
}
const shName = (x, or) => (typeof x === 'string' && x.trim().slice(0, 24)) || or;
const shRoom = w => h('div', { class: 'shroom' }, h('h3', null, tr('In the room: {0}', w.names.length + 1)), h('div', null, h('span', null, w.host, ' ', h('span', { class: 'dim sm' }, tr('sharing'))), w.names.map((n, i) => h('span', null, n, i === w.me && h('span', { class: 'dim sm' }, ' ' + tr('you'))))));
/** Liga o canal do chat de uma pessoa. */
function shChan(x, p, c) {
  p.chat = c; const may = shRate(20), host = x === HO; c.addEventListener('open', shDraw); c.addEventListener('close', shDraw);
  c.addEventListener('message', e => {
    if (![...x.peers.values()].includes(p) || (host && !may())) return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (!host && Array.isArray(m?.who)) { p.who = { names: m.who.slice(0, 16).map(n => shName(n, tr('Someone'))), me: m.me, host: shName(m.host, tr('Host')) }; return shDraw(); }
    const text = typeof m?.text === 'string' ? m.text.trim().slice(0, 300) : ''; if (!text) return;
    if (!host) return shSay(x, m.host ? tr('{0} (sharing)', shName(m.name, tr('Host'))) : shName(m.name, tr('Someone')), text);
    shSay(x, p.name || tr('Someone'), text); for (const o of shOpen(x)) if (o !== p) o.chat.send(JSON.stringify({ name: p.name, text }));
  });
}
const shChat = x => { const on = shOpen(x).length > 0; x.msg.disabled = !on; return h('div', { class: 'shchat' }, h('h3', null, tr('Chat')), x.log, h('form', { class: 'row', onsubmit: e => shSend(e, x) }, x.msg, h('button', { type: 'submit', disabled: !on }, tr('Send')))); };
async function shPeer(x, id, ice) {
  const host = x === HO, pc = new RTCPeerConnection({ iceServers: ice }), p = { pc, name: x.asks.find(a => a.id === id)?.name || '', state: 'new', wait: [], q: Promise.resolve() }; x.asks = x.asks.filter(a => a.id !== id); x.peers.set(id, p);
  const sig = data => shPost(x, { t: 'sig', to: id, data });
  pc.addEventListener('icecandidate', e => { if (e.candidate) sig({ ice: e.candidate.toJSON() }); });
  pc.addEventListener('connectionstatechange', () => { if (x.peers.get(id) !== p) return; p.state = pc.connectionState; if (p.state === 'connected') x.live = true; if (p.state === 'failed') { if (!host) { shLeave(x); return shEnd(x, tr('Couldn’t connect to the other computer. The network may be blocking it.')); } shPost(x, { t: 'drop', id }); pc.close(); x.peers.delete(id); } shDraw(); });
  if (!host) { pc.addEventListener('track', e => { p.media ||= new MediaStream(); p.media.addTrack(e.track); if (shVideo.srcObject !== p.media) shVideo.srcObject = p.media; }); pc.addEventListener('datachannel', e => { if (e.channel.label === 'chat' && !p.chat) { shChan(x, p, e.channel); shDraw(); } }); x.busy = false; return shDraw(); }
  shChan(x, p, pc.createDataChannel('chat')); const a = x.cam.getAudioTracks()[0]; if (a) pc.addTransceiver(a, { direction: 'sendonly', streams: [x.cam] }); // antes do vídeo: a versão 1.12 mostra só a última faixa que recebe
  const tx = p.tx = pc.addTransceiver(x.cam.getVideoTracks()[0], { direction: 'sendonly', streams: [x.cam], sendEncodings: [{ maxBitrate: shQ()[2], maxFramerate: shQ()[1] }] }); shCodec(tx); { const q = tx.sender.getParameters(); q.degradationPreference = 'balanced'; await tx.sender.setParameters(q).catch(() => {}); } await pc.setLocalDescription(); sig({ sdp: pc.localDescription.toJSON() }); shDraw();
}
/** As mensagens de cada pessoa são tratadas em ordem; o que chega antes da descrição espera por ela. */
function shSig(x, id, d) {
  const p = x.peers.get(id) || (x === VI ? [...x.peers.values()][0] : null); if (!p || !d) return;
  p.q = p.q.then(async () => {
    if (d.ice) return p.pc.remoteDescription ? p.pc.addIceCandidate(d.ice) : p.wait.push(d.ice); if (!d.sdp) return;
    await p.pc.setRemoteDescription(x === HO ? { type: d.sdp.type, sdp: shFast(d.sdp.sdp) } : d.sdp); for (const c of p.wait.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
    if (x === VI && d.sdp.type === 'offer') { { const n = await p.pc.createAnswer(); await p.pc.setLocalDescription({ type: 'answer', sdp: shStereo(n.sdp) }); } await shPost(x, { t: 'sig', to: id, data: { sdp: p.pc.localDescription.toJSON() } }); }
  }).catch(() => {});
}
api.on('share', m => {
  const x = m.role === 'host' ? HO : VI; if (!x.on) return;
  if (m.t === 'ready') x.code = x.pending || '';
  else if (m.t === 'ask') { x.asks.push({ id: m.id, name: m.name || tr('Someone') }); shAuto(); }
  else if (m.t === 'start') shPeer(x, m.id, m.ice).catch(e => { if (x === VI) { shLeave(x); shEnd(x, e.message); } });
  else if (m.t === 'sig') return shSig(x, m.from, m.data);
  else if (m.t === 'left') { x.asks = x.asks.filter(a => a.id !== m.id); x.peers.get(m.id)?.pc.close(); x.peers.delete(m.id); shAuto(); }
  else if (m.t === 'end') return shEnd(x, SHEND[m.why] || SHEND.net);
  else if (m.t === 'error') { if (m.code === 'full' && x === HO) SH.err = SHERR.full; else { if (m.code === 'pass') SH.setup = true; return shEnd(x, SHERR[m.code] || SHERR.net); } }
  shDraw();
});
const shOut = (id, on) => { shPost(HO, { t: on ? 'accept' : 'drop', id }); if (!on) { HO.asks = HO.asks.filter(a => a.id !== id); HO.peers.get(id)?.pc.close(); HO.peers.delete(id); } SH.err = ''; shDraw(); };
/** Aceita quem está esperando, se quem compartilha marcou para aceitar todos. */
const shAuto = () => { if (HO.on && SH.v.auto) for (const a of HO.asks) shPost(HO, { t: 'accept', id: a.id }); };
/** Remover alguém desliga o aceite automático: senão a pessoa voltaria na hora com o mesmo código. */
const shKick = id => { if (SH.v.auto) { HO.kicked = true; shSave({ auto: false }); } shOut(id, false); };
const shAutoBox = () => h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: SH.v.auto, onchange: e => { HO.kicked = false; shSave({ auto: e.target.checked }); shAuto(); shDraw(); } }), tr('Accept everyone automatically'));
function shSetup() {
  const p = h('input', { type: 'password', id: 'shpass', 'aria-label': tr('Group password') });
  const ok = async e => { e.preventDefault(); if (!p.value) return p.focus(); try { SH.v = await api.call('share', 'setup', { pass: p.value }); SH.setup = false; SH.err = ''; } catch (x) { SH.err = x.message; } shDraw(); };
  return h('form', { class: 'shform', onsubmit: ok }, h('h3', null, tr('Group password')), h('p', { class: 'dim' }, tr('Type it once to share or watch. No account needed. It stays encrypted on this computer.')), h('div', { class: 'row' }, p, h('button', { class: 'pri', type: 'submit' }, tr('Save')), SH.setup && SH.v.hasPass && h('button', { type: 'button', onclick: () => { SH.setup = false; SH.err = ''; shDraw(); } }, tr('Cancel'))));
}
const SHST = { connected: tr('watching'), disconnected: tr('reconnecting…') };
function shHosting() {
  const on = [...HO.peers];
  return h('div', { class: 'shlive' }, h('div', { class: 'shbox' }, shPrev, h('div', { class: 'dim sm' }, tr('You are sharing: {0}', HO.name)), shChat(HO)), h('div', { class: 'shside' },
    HO.code ? h('div', null, h('div', { class: 'dim sm' }, tr('Your code')), h('div', { class: 'row' }, h('b', { class: 'shcode num' }, HO.code), h('button', { onclick: async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(HO.code); b.textContent = tr('Copied'); } catch { /* dá para digitar */ } } }, tr('Copy'))), h('p', { class: 'dim sm' }, tr('Always the same. It works while you are sharing.'))) : h('p', { class: 'dim' }, tr('Creating the room…')),
    HO.asks.map(a => h('div', { class: 'shask' }, h('span', { class: 'grow' }, tr('{0} wants to watch', a.name)), h('button', { class: 'pri', onclick: () => shOut(a.id, true) }, tr('Accept')), h('button', { onclick: () => shOut(a.id, false) }, tr('Decline')))),
    shQSel(), shSound(on => { const a = HO.cam?.getAudioTracks()[0]; if (a) a.enabled = on; }, !HO.cam.getAudioTracks().length), !HO.cam.getAudioTracks().length && h('p', { class: 'dim sm' }, tr('No sound: the shared program couldn’t be captured. With a whole screen, the game must be open.')),
    shAutoBox(), HO.kicked && h('p', { class: 'dim sm' }, tr('Turned off because you removed someone, who could come back with the same code.')),
    h('h3', null, tr('Watching: {0} of 8', on.length)), on.map(([id, p]) => h('div', { class: 'row' }, h('span', { class: 'grow' }, p.name, ' ', h('span', { class: 'dim sm' }, SHST[p.state] || tr('connecting…'))), h('button', { onclick: () => shKick(id) }, tr('Remove')))), h('button', { class: 'shstop', onclick: () => shStop(HO) }, tr('Stop sharing'))));
}
const shSide = p => p?.chat && h('div', { class: 'shside' }, p.who && shRoom(p.who), shChat(VI));
const shWatching = () => { shBar(); return VI.live ? h('div', { class: 'shlive' }, h('div', { class: 'shbox shwatch' }, shPlay, h('div', { class: 'row' }, h('button', { onclick: () => shStop(VI) }, tr('Leave')))), shSide([...VI.peers.values()][0])) : h('div', null, h('p', null, VI.peers.size ? tr('Connecting to the other computer…') : VI.busy ? tr('Waiting for the person sharing to accept you…') : ''), h('button', { onclick: () => shStop(VI) }, tr('Cancel'))); };
const shPick = () => h('div', null, h('p', { class: 'dim' }, tr('Choose what to share. The game’s window is safer: a whole screen also shows notifications and other windows.')), h('div', { class: 'shopts' }, shQSel(), h('div', null, shSound(), h('div', { class: 'dim sm' }, tr('Only the sound of the window you share, without Discord or other programs. With a whole screen, only the game’s sound.')), shAutoBox(), h('div', { class: 'dim sm' }, tr('Anyone with the code and the group password joins without asking.')))), h('div', { class: 'shsrc' }, SH.src.map(s => h('button', { disabled: SH.busy, onclick: () => shHost(s) }, h('img', { src: s.img, alt: '' }), h('span', { class: 'cut' }, s.screen ? tr('Whole screen: {0}', s.name) : s.name)))), h('div', { class: 'row' }, h('button', { onclick: shSources }, tr('Refresh')), h('button', { onclick: () => { SH.src = null; shDraw(); } }, tr('Cancel'))));
const shCardHost = () => h('section', null, h('h3', null, tr('Share your screen')), h('p', { class: 'dim' }, tr('Choose your code. It stays the same, so up to 8 people can use it to join whenever you are sharing.')), h('form', { class: 'row wrap', onsubmit: shStart }, h('input', { id: 'shcode', placeholder: tr('Your code'), maxlength: 16, value: SH.code ?? SH.v.code, 'aria-label': tr('Your code'), oninput: e => { SH.code = e.target.value; } }), h('button', { class: 'pri', type: 'submit', disabled: SH.busy }, tr('Choose what to share'))));
const shCardView = () => h('section', null, h('h3', null, tr('Watch someone')), h('p', { class: 'dim' }, tr('Type the person’s code. They approve you.')), h('form', { class: 'row wrap', onsubmit: e => { e.preventDefault(); shJoin(); } }, h('input', { id: 'shin', placeholder: tr('Code'), maxlength: 20, value: SH.in, 'aria-label': tr('Code'), oninput: e => { SH.in = e.target.value.toUpperCase(); } }), h('input', { id: 'shname', placeholder: tr('Your name (optional)'), maxlength: 24, value: SH.v.name, 'aria-label': tr('Your name (optional)') }), h('button', { class: 'pri', type: 'submit' }, tr('Watch'))));
const shHome = () => h('div', { class: 'shtwo' }, shCardHost(), shCardView(), h('p', { class: 'dim sm shnote' }, h('button', { class: 'txt sm', onclick: () => { SH.setup = true; SH.err = ''; shDraw(); } }, tr('Change the group password'))));
/** Com uma das sessões aberta, cada uma tem a sua parte na aba, e dá para começar a outra sem parar esta. */
function shBody() {
  const start = f => (!SH.v.hasPass || SH.setup ? shSetup() : f()); if (!HO.on && !VI.on) return start(SH.src ? shPick : shHome);
  const tab = (k, l, n) => h('button', { class: SH.tab === k ? 'on' : '', 'aria-pressed': String(SH.tab === k), onclick: () => { SH.tab = k; SH.err = ''; shDraw(); } }, l, n > 0 && h('b', { class: 'shnum' }, n));
  return [h('div', { class: 'tabs shtabs' }, tab('host', HO.on ? tr('Your screen') : tr('Share your screen'), SH.tab === 'host' ? 0 : HO.asks.length), tab('view', VI.on ? tr('Watching') : tr('Watch someone'))),
    SH.tab === 'host' ? (HO.on ? shHosting() : start(SH.src ? shPick : () => h('div', { class: 'shtwo' }, shCardHost()))) : VI.on ? shWatching() : start(() => h('div', { class: 'shtwo' }, shCardView()))];
}
function drawShare() {
  if (!SH.v) return page('tela', tr('Share screen'), null, h('p', { class: 'bad' }, SH.err));
  if (shInFull() && VI.on) return; // redesenhar tiraria da tela cheia; a aba se atualiza na saída
  const typing = [HO, VI].find(x => document.activeElement === x.msg), top = [HO, VI].map(x => x.log.scrollTop), was = [HO, VI].map(x => x.log.isConnected);
  page('tela', tr('Share screen'), null, SH.err && h('p', { class: 'bad', role: 'alert' }, SH.err), shBody());
  for (const [v, on] of [[shPrev, true], [shVideo, !VI.hold]]) if (on && v.isConnected && v.srcObject && v.paused) v.play().catch(() => {});
  [HO, VI].forEach((x, i) => { if (x.log.isConnected) x.log.scrollTop = was[i] ? top[i] : x.log.scrollHeight; }); if (typing?.msg.isConnected) typing.msg.focus(); // redesenhar não atrapalha quem está escrevendo
}
