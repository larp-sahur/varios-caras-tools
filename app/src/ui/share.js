'use strict';
// Aba Share screen: transmite uma janela para quem tiver o código, ou assiste a quem está transmitindo. O vídeo vai direto entre os apps (WebRTC).
const SH = { v: null, mode: '', src: null, code: '', cam: null, peers: new Map(), asks: [], err: '', busy: false, in: '', live: false, setup: false };
const SHERR = { pass: tr('Wrong group password. Type it again.'), setup: tr('The server has no group password set yet.'), gone: tr('Code not found. Check it, or ask for a new one.'), full: tr('The room is full.'), blocked: tr('Too many wrong attempts. Try again in 10 minutes.'), net: tr('Couldn’t reach the server. Check your internet connection.'), many: tr('You created too many rooms. Try again in an hour.'), taken: tr('Couldn’t create the room. Try again.') };
const SHEND = { host: tr('The screen share has ended.'), removed: tr('You were removed from this screen share.'), refused: tr('Your request was declined.'), time: tr('The room reached its time limit.'), net: tr('The connection to the server dropped.') };
const shVideo = h('video', { autoplay: '', playsinline: '', class: 'shvid', ondblclick: () => shFull() }); shVideo.muted = true;
const shFull = () => (document.fullscreenElement ? document.exitFullscreen() : shVideo.requestFullscreen()).catch(() => {});
const shCode = c => c.slice(0, 4) + '-' + c.slice(4);
const shDraw = () => { if (cur === 'tela') drawShare(); };
function shEnd(msg = '') { for (const p of SH.peers.values()) p.pc.close(); SH.peers.clear(); SH.cam?.getTracks().forEach(t => t.stop()); shVideo.srcObject = null; if (document.fullscreenElement === shVideo) document.exitFullscreen().catch(() => {}); Object.assign(SH, { mode: '', code: '', cam: null, asks: [], err: msg, busy: false, live: false, src: null }); shDraw(); }
const shStop = () => { api.call('share', 'stop').catch(() => {}); shEnd(); };
async function loadShare() { try { SH.v = await api.call('share', 'view'); } catch (e) { SH.err = e.message; } shDraw(); }
async function shSources() { SH.busy = true; SH.err = ''; shDraw(); try { SH.src = await api.call('share', 'sources'); if (!SH.src.length) { SH.src = null; SH.err = tr('No window to share was found.'); } } catch (e) { SH.src = null; SH.err = e.message; } SH.busy = false; shDraw(); }
/** Primeiro a imagem, depois a sala: se a captura falhar, nenhum código é criado. */
async function shHost(s) {
  SH.busy = true; shDraw();
  try { await api.call('share', 'pick', s.id); SH.cam = await navigator.mediaDevices.getDisplayMedia({ audio: false, video: { width: { max: 1920 }, height: { max: 1080 }, frameRate: { ideal: 60, max: 60 } } }); }
  catch { return shEnd(tr('Couldn’t capture this window. Make sure it isn’t minimized and try again.')); }
  const t = SH.cam.getVideoTracks()[0]; t.contentHint = 'motion'; t.addEventListener('ended', () => { api.call('share', 'stop').catch(() => {}); shEnd(tr('The shared window was closed.')); }); shVideo.srcObject = SH.cam; SH.mode = 'host'; SH.src = null; SH.name = s.name;
  try { SH.pending = await api.call('share', 'host'); } catch (e) { shEnd(e.message); }
}
async function shJoin() { if (!SH.in.trim()) return; try { SH.v = await api.call('share', 'setup', { name: $('#shname')?.value ?? SH.v.name }); } catch { /* o nome é opcional */ } Object.assign(SH, { mode: 'view', busy: true, err: '', live: false, src: null }); shDraw(); try { await api.call('share', 'join', SH.in); } catch (e) { shEnd(e.message); } }
/** H.264 na frente: é o que as placas de vídeo codificam sozinhas, então pesa menos no jogo. */
function shCodec(tx) { const c = RTCRtpSender.getCapabilities('video')?.codecs || [], k = x => (/H264/i.test(x.mimeType) ? 0 : 1); try { tx.setCodecPreferences([...c].sort((a, b) => k(a) - k(b))); } catch { /* fica o padrão */ } }
/** Começa em 4 Mbps em vez de 0,3: sem isso a imagem leva uns 10 segundos para ficar nítida. Se a internet não aguentar, cai sozinho. */
const shFast = t => String(t).replace(/^(a=fmtp:\d+ (?!apt=).*)$/gm, '$1;x-google-start-bitrate=4000');
async function shPeer(id, ice) {
  const host = SH.mode === 'host', pc = new RTCPeerConnection({ iceServers: ice }), p = { pc, name: SH.asks.find(a => a.id === id)?.name || '', state: 'new', wait: [], q: Promise.resolve() }; SH.asks = SH.asks.filter(a => a.id !== id); SH.peers.set(id, p);
  const sig = data => api.call('share', 'post', { t: 'sig', to: id, data }).catch(() => {});
  pc.addEventListener('icecandidate', e => { if (e.candidate) sig({ ice: e.candidate.toJSON() }); });
  pc.addEventListener('connectionstatechange', () => { if (SH.peers.get(id) !== p) return; p.state = pc.connectionState; if (p.state === 'connected') SH.live = true; if (p.state === 'failed') { if (!host) { api.call('share', 'stop').catch(() => {}); return shEnd(tr('Couldn’t connect to the other computer. The network may be blocking it.')); } api.call('share', 'post', { t: 'drop', id }).catch(() => {}); pc.close(); SH.peers.delete(id); } shDraw(); });
  if (!host) { pc.addEventListener('track', e => { shVideo.srcObject = new MediaStream([e.track]); }); SH.busy = false; return shDraw(); }
  const tx = pc.addTransceiver(SH.cam.getVideoTracks()[0], { direction: 'sendonly', streams: [SH.cam], sendEncodings: [{ maxBitrate: 8e6, maxFramerate: 60 }] }); shCodec(tx); { const q = tx.sender.getParameters(); q.degradationPreference = 'balanced'; await tx.sender.setParameters(q).catch(() => {}); } await pc.setLocalDescription(); sig({ sdp: pc.localDescription.toJSON() }); shDraw();
}
/** As mensagens de cada pessoa são tratadas em ordem; o que chega antes da descrição espera por ela. */
function shSig(id, d) {
  const p = SH.peers.get(id) || (SH.mode === 'view' ? [...SH.peers.values()][0] : null); if (!p || !d) return;
  p.q = p.q.then(async () => {
    if (d.ice) return p.pc.remoteDescription ? p.pc.addIceCandidate(d.ice) : p.wait.push(d.ice); if (!d.sdp) return;
    await p.pc.setRemoteDescription(SH.mode === 'host' ? { type: d.sdp.type, sdp: shFast(d.sdp.sdp) } : d.sdp); for (const c of p.wait.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
    if (SH.mode === 'view' && d.sdp.type === 'offer') { await p.pc.setLocalDescription(); await api.call('share', 'post', { t: 'sig', to: id, data: { sdp: p.pc.localDescription.toJSON() } }); }
  }).catch(() => {});
}
api.on('share', m => {
  if (!SH.mode) return;
  if (m.t === 'ready') { SH.code = SH.pending || ''; SH.busy = false; }
  else if (m.t === 'ask') SH.asks.push({ id: m.id, name: m.name || tr('Someone') });
  else if (m.t === 'start') shPeer(m.id, m.ice).catch(e => { if (SH.mode === 'view') { api.call('share', 'stop').catch(() => {}); shEnd(e.message); } });
  else if (m.t === 'sig') return shSig(m.from, m.data);
  else if (m.t === 'left') { SH.asks = SH.asks.filter(a => a.id !== m.id); SH.peers.get(m.id)?.pc.close(); SH.peers.delete(m.id); }
  else if (m.t === 'end') return shEnd(SHEND[m.why] || SHEND.net);
  else if (m.t === 'error') { if (m.code === 'full' && SH.mode === 'host') SH.err = SHERR.full; else { if (m.code === 'pass') SH.setup = true; return shEnd(SHERR[m.code] || SHERR.net); } }
  shDraw();
});
const shOut = (id, on) => { api.call('share', 'post', { t: on ? 'accept' : 'drop', id }).catch(() => {}); if (!on) { SH.asks = SH.asks.filter(a => a.id !== id); SH.peers.get(id)?.pc.close(); SH.peers.delete(id); } SH.err = ''; shDraw(); };
function shSetup() {
  const p = h('input', { type: 'password', id: 'shpass', 'aria-label': tr('Group password') });
  const ok = async e => { e.preventDefault(); if (!p.value) return p.focus(); try { SH.v = await api.call('share', 'setup', { pass: p.value }); SH.setup = false; SH.err = ''; } catch (x) { SH.err = x.message; } shDraw(); };
  return h('form', { class: 'shform', onsubmit: ok }, h('h3', null, tr('Group password')), h('p', { class: 'dim' }, tr('Type it once to share or watch. No account needed. It stays encrypted on this computer.')), h('div', { class: 'row' }, p, h('button', { class: 'pri', type: 'submit' }, tr('Save')), SH.setup && SH.v.hasPass && h('button', { type: 'button', onclick: () => { SH.setup = false; SH.err = ''; shDraw(); } }, tr('Cancel'))));
}
const SHST = { connected: tr('watching'), disconnected: tr('reconnecting…') };
function shHosting() {
  const on = [...SH.peers];
  return h('div', { class: 'shlive' }, h('div', { class: 'shbox' }, shVideo, h('div', { class: 'dim sm' }, tr('You are sharing: {0}', SH.name))), h('div', { class: 'shside' },
    SH.code ? h('div', null, h('div', { class: 'dim sm' }, tr('Invite code')), h('div', { class: 'row' }, h('b', { class: 'shcode num' }, shCode(SH.code)), h('button', { onclick: async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(shCode(SH.code)); b.textContent = tr('Copied'); } catch { /* dá para digitar */ } } }, tr('Copy'))), h('p', { class: 'dim sm' }, tr('The code stops working when you stop sharing.'))) : h('p', { class: 'dim' }, tr('Creating the room…')),
    SH.asks.map(a => h('div', { class: 'shask' }, h('span', { class: 'grow' }, tr('{0} wants to watch', a.name)), h('button', { class: 'pri', onclick: () => shOut(a.id, true) }, tr('Accept')), h('button', { onclick: () => shOut(a.id, false) }, tr('Decline')))),
    h('h3', null, tr('Watching: {0} of 4', on.length)), on.map(([id, p]) => h('div', { class: 'row' }, h('span', { class: 'grow' }, p.name, ' ', h('span', { class: 'dim sm' }, SHST[p.state] || tr('connecting…'))), h('button', { onclick: () => shOut(id, false) }, tr('Remove')))), h('button', { class: 'shstop', onclick: shStop }, tr('Stop sharing'))));
}
const shWatching = () => (SH.live ? h('div', { class: 'shbox shwatch' }, shVideo, h('div', { class: 'row' }, h('button', { onclick: shFull }, tr('Full screen')), h('button', { onclick: shStop }, tr('Leave')))) : h('div', null, h('p', null, SH.peers.size ? tr('Connecting to the other computer…') : SH.busy ? tr('Waiting for the person sharing to accept you…') : ''), h('button', { onclick: shStop }, tr('Cancel'))));
const shPick = () => h('div', null, h('p', { class: 'dim' }, tr('Choose what to share. The game’s window is safer: a whole screen also shows notifications and other windows.')), h('div', { class: 'shsrc' }, SH.src.map(s => h('button', { disabled: SH.busy, onclick: () => shHost(s) }, h('img', { src: s.img, alt: '' }), h('span', { class: 'cut' }, s.screen ? tr('Whole screen: {0}', s.name) : s.name)))), h('div', { class: 'row' }, h('button', { onclick: shSources }, tr('Refresh')), h('button', { onclick: () => { SH.src = null; shDraw(); } }, tr('Cancel'))));
const shHome = () => h('div', { class: 'shtwo' },
  h('section', null, h('h3', null, tr('Share your screen')), h('p', { class: 'dim' }, tr('Choose a window and send the code to up to 4 people. You approve each one. Video only, without sound.')), h('button', { class: 'pri', disabled: SH.busy, onclick: shSources }, tr('Choose what to share'))),
  h('section', null, h('h3', null, tr('Watch someone')), h('p', { class: 'dim' }, tr('Type the code you received. The person sharing approves you.')), h('form', { class: 'row wrap', onsubmit: e => { e.preventDefault(); shJoin(); } }, h('input', { id: 'shin', placeholder: 'ABCD-EFGH', maxlength: 12, value: SH.in, 'aria-label': tr('Invite code'), oninput: e => { SH.in = e.target.value.toUpperCase(); } }), h('input', { id: 'shname', placeholder: tr('Your name (optional)'), maxlength: 24, value: SH.v.name, 'aria-label': tr('Your name (optional)') }), h('button', { class: 'pri', type: 'submit' }, tr('Watch')))),
  h('p', { class: 'dim sm shnote' }, tr('The video goes straight between the computers, so people in the same room may see each other’s IP address.'), ' ', h('button', { class: 'txt sm', onclick: () => { SH.setup = true; SH.err = ''; shDraw(); } }, tr('Change the group password'))));
function drawShare() {
  if (!SH.v) return page('tela', tr('Share screen'), null, h('p', { class: 'bad' }, SH.err));
  const body = SH.mode === 'host' ? shHosting() : SH.mode === 'view' ? shWatching() : !SH.v.hasPass || SH.setup ? shSetup() : SH.src ? shPick() : shHome();
  page('tela', tr('Share screen'), null, SH.err && h('p', { class: 'bad', role: 'alert' }, SH.err), body); if (shVideo.isConnected && shVideo.srcObject && shVideo.paused) shVideo.play().catch(() => {});
}
