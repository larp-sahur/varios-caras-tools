'use strict';
// Aba Screenshare: transmite uma janela para quem tiver o código e assiste a quem está transmitindo, uma coisa, outra ou as duas ao mesmo tempo. O vídeo vai direto entre os apps (WebRTC).
const SH = { v: null, src: null, err: '', busy: false, in: '', setup: false, tab: 'host', seq: 0, tag: '', ppl: null };
// Sessões que não dependem umas das outras: HO transmite; cada item de VS assiste a uma pessoa e tem o seu player, o seu chat e, se quiser, a sua janela.
const HO = { id: 'host', on: false, code: '', pending: '', name: '', cam: null, peers: new Map(), asks: [], kicked: false }, VS = [], SHMAX = 4;
const shCall = (x, op, a) => api.call('share', op, x.id, a), shPost = (x, m) => shCall(x, 'post', m).catch(() => {}), shLeave = x => shCall(x, 'stop').catch(() => {});
api.call('share', 'stop').catch(() => {}); // a página recarregou, por exemplo ao trocar o idioma: fecha o que ficou aberto
addEventListener('pagehide', () => { for (const x of VS) x.win?.close(); });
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
const shPrev = h('video', { autoplay: '', playsinline: '', class: 'shvid' }); shPrev.muted = true;
const SHI = { pause: 'M5.5 3v10M10.5 3v10', play: 'M5 3l7.5 5L5 13z', sync: 'M13 8a5 5 0 1 1-1.6-3.7M13 2v3h-3', vol: 'M2.5 6.2v3.6H5L8.5 13V3L5 6.2zM10.8 6a3 3 0 0 1 0 4M12.6 4.2a5.5 5.5 0 0 1 0 7.6', mute: 'M2.5 6.2v3.6H5L8.5 13V3L5 6.2zM11 6.2l3.4 3.6M14.4 6.2L11 9.8', full: 'M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3', exit: 'M6 3v3H3M13 6h-3V3M10 13v-3h3M3 10h3v3', pop: 'M7 3H3v10h10V9M9.5 3H13v3.5M13 3L7.5 8.5', back: 'M7 3H3v10h10V9M8 4.5V8h3.5M8 8l5-5' };
/** O player de quem assiste, com os controles do app: embaixo do vídeo na aba, por cima dele na tela cheia e na janela separada, onde somem com o mouse parado. */
function shPlayer(x) {
  const btn = (on, cls = '') => h('button', { type: 'button', class: 'shb ' + cls, onclick: on }), v = x.vid = h('video', { autoplay: '', playsinline: '', class: 'shvid', ondblclick: () => x.full() }); v.volume = SH.v.volume;
  x.inFull = () => x.play.ownerDocument.fullscreenElement === x.play;
  x.full = () => { const d = x.play.ownerDocument; (x.inFull() ? d.exitFullscreen() : x.play.requestFullscreen()).catch(() => {}); };
  /** Volta para o ao vivo: descarta o que ficou guardado no player e continua do quadro mais novo. */
  x.sync = () => { const m = v.srcObject; if (!m) return; x.hold = false; v.srcObject = null; v.srcObject = m; v.play().catch(() => {}); x.bar(); };
  const pause = btn(() => (v.paused ? x.sync() : v.pause())), sync = btn(x.sync, 'txt'), mute = btn(() => { v.muted = !v.muted; }), full = btn(x.full), pop = btn(() => (x.win ? shBack(x) : shPop(x)));
  const vol = h('input', { type: 'range', min: 0, max: 100, 'aria-label': tr('Volume'), oninput: e => { v.volume = e.target.value / 100; v.muted = false; }, onchange: e => shSave({ volume: e.target.value / 100 }) });
  x.play = h('div', { class: 'shplay' }, v, h('div', { class: 'shbar' }, pause, sync, h('span', { class: 'grow' }), mute, vol, pop, full)); x.btn = { pause, sync, mute, full, pop };
  x.bar = () => {
    const set = (b, ic, t, txt) => { if (b.dataset.i === ic) return; b.dataset.i = ic; b.title = t; if (!txt) b.setAttribute('aria-label', t); fill(b, icon(SHI[ic]), txt); }, off = v.muted || !v.volume, f = x.inFull();
    set(pause, x.hold ? 'play' : 'pause', x.hold ? tr('Resume') : tr('Pause')); set(sync, 'sync', tr('Skips any delay and goes back to live'), tr('Sync')); set(mute, off ? 'mute' : 'vol', off ? tr('Unmute') : tr('Mute')); set(full, f ? 'exit' : 'full', f ? tr('Exit full screen') : tr('Full screen')); set(pop, x.win ? 'back' : 'pop', x.win ? tr('Bring back to the app') : tr('Open in a separate window'));
    vol.value = off ? 0 : Math.round(v.volume * 100); x.play.classList.toggle('held', x.hold);
  };
  // Pausa de verdade (botão ou tecla de mídia). Redesenhar a aba ou mudar de janela também pausa por um instante, mas aí o vídeo já voltou quando o evento chega.
  v.addEventListener('pause', () => { if (!x.on || !v.paused) return; if (v.isConnected) { x.hold = true; x.bar(); } else shResume(x); }); // fora da tela (outra parte da aba), o som continua
  v.addEventListener('play', () => { if (x.hold) { x.hold = false; x.bar(); } }); v.addEventListener('volumechange', x.bar);
  let idle; const hide = () => x.play.classList.add('idle'), move = () => { x.play.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(hide, 2500); };
  for (const e of ['mousemove', 'mousedown', 'keydown']) x.play.addEventListener(e, move); x.play.addEventListener('mouseleave', hide);
  x.play.addEventListener('fullscreenchange', () => { x.bar(); move(); if (x.on && !x.inFull()) shDraw(); }); x.bar();
}
const shResume = x => { if (!x.hold && x.vid.srcObject && x.vid.paused) x.vid.play().catch(() => {}); };
/** Leva o player para uma janela só dele. É o mesmo player, então o vídeo não recomeça e o chat continua na aba. */
function shPop(x) {
  if (x.win) return x.win.focus(); const n = VS.indexOf(x) * 40, w = open('about:blank', 'shpop' + x.id, `width=860,height=484,left=${80 + n},top=${80 + n}`); if (!w) return;
  if (x.inFull()) document.exitFullscreen().catch(() => {}); x.win = w; const d = w.document; d.title = shTag(x.code) + ' - Vários Caras Tools'; d.documentElement.lang = document.documentElement.lang;
  const css = d.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('style.css', location.href).href; d.head.append(css); d.body.className = 'shpop'; d.body.append(x.play); shResume(x); x.bar();
  w.addEventListener('pagehide', () => { if (x.win === w) shBack(x); }); shDraw();
}
/** Traz o player de volta para a aba. Fechar a janela faz o mesmo, sem parar de assistir. */
function shBack(x) { const w = x.win; if (!w) return; x.win = null; document.adoptNode(x.play); w.close(); x.bar(); shDraw(); }
/** Códigos salvos: a etiqueta aparece no lugar do código em todo o app. */
const shTag = code => SH.v.saved.find(s => s.code === code)?.tag || code, shSaved = async saved => { await shSave({ saved }); for (const x of VS) if (x.win) x.win.document.title = shTag(x.code) + ' - Vários Caras Tools'; shDraw(); };
async function shKeep(e, raw) {
  e.preventDefault(); const code = shClean(raw), l = SH.v.saved, tag = SH.tag.trim() || code, has = l.some(s => s.code === code); SH.err = ''; if ($('#shname')) SH.v.name = $('#shname').value;
  if (code.length < 4) { SH.err = tr('Type the code to save: 4 to 16 letters or numbers.'); return shDraw(); } if (!has && l.length >= 50) { SH.err = tr('You can save up to {0} codes.', 50); return shDraw(); }
  SH.tag = ''; if (SH.tab === 'view' || !VS.length) SH.in = ''; await shSave({ name: SH.v.name }); return shSaved(has ? l.map(s => (s.code === code ? { code, tag } : s)) : [...l, { code, tag }]);
}
const shKeepForm = raw => h('form', { class: 'row wrap', onsubmit: e => shKeep(e, raw()) }, h('input', { id: 'shtag', placeholder: tr('Tag or name'), maxlength: 24, value: SH.tag, 'aria-label': tr('Tag or name'), oninput: e => { SH.tag = e.target.value; } }), h('button', { type: 'submit' }, tr('Save code')));
/** Quais códigos salvos estão ao vivo agora; null enquanto não dá para saber. */
let shOnAir = null, shTabOn; const shWatchLive = on => { if (on === shTabOn) return; shTabOn = on; api.call('share', 'live', on).catch(() => {}); };
api.on('live', l => { shOnAir = l; shDraw(); });
const shDot = code => { if (!shOnAir) return null; const on = shOnAir.includes(code), t = on ? tr('Sharing now') : tr('Not sharing now'); return h('i', { class: 'shdot' + (on ? ' on' : ''), role: 'img', title: t, 'aria-label': t }); };
const shList = () => SH.v.saved.length > 0 && h('div', { class: 'shsaved' }, h('h3', null, tr('Saved codes')), SH.v.saved.map(s => h('div', { class: 'row' }, shDot(s.code), h('div', { class: 'grow', title: s.tag }, h('div', { class: 'cut' }, s.tag, shOnAir?.includes(s.code) && h('span', { class: 'good sm' }, '  ' + tr('Live'))), s.tag !== s.code && h('div', { class: 'dim sm cut' }, s.code)),
  h('button', { class: 'pri', 'aria-label': tr('Watch') + ' ' + s.tag, onclick: () => shJoin(s.code) }, tr('Watch')), ibtn('pen', tr('Rename') + ' ' + s.tag, () => { SH.in = s.code; SH.tag = s.tag; shDraw(); $('#shtag')?.focus(); }), ibtn('x', tr('Remove') + ' ' + s.tag, () => shSaved(SH.v.saved.filter(o => o.code !== s.code))))));
/** A mesma limpeza que o app faz antes de usar um código. */
const shClean = c => String(c || '').normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
const shDraw = () => { shWho(); shSeen(); shSign(); if (cur === 'tela') drawShare(); };
function shEnd(x, msg = '') {
  for (const p of x.peers.values()) p.pc.close(); x.peers.clear(); fill(x.log); x.msg.value = ''; SH.err = msg;
  if (x === HO) { SH.busy = false; x.cam?.getTracks().forEach(t => t.stop()); shPrev.srcObject = null; Object.assign(x, { on: false, code: '', pending: '', cam: null, asks: [], kicked: false }); SH.src = null; if (!msg && SH.tab === 'host' && VS.length) SH.tab = VS[0].id; }
  else {
    const i = VS.indexOf(x); if (i >= 0) VS.splice(i, 1); x.on = false; if (x.inFull()) x.play.ownerDocument.exitFullscreen().catch(() => {}); x.vid.srcObject = null; const w = x.win; x.win = null; w?.close();
    if (msg) SH.in ||= x.code; if (SH.tab === x.id) SH.tab = msg ? 'view' : VS[0]?.id || (HO.on ? 'host' : 'view');
  }
  shDraw();
}
const shStop = x => { shLeave(x); shEnd(x); };
/** Sinais no topo do app, em qualquer aba: um enquanto transmite, outro enquanto assiste. Clicar abre a transmissão. */
const SHSCR = 'M2 3h12v8H2zM6 13.5h4M8 11v2.5', SHEYE = 'M1.5 8S4 3.8 8 3.8 14.5 8 14.5 8 12 12.2 8 12.2 1.5 8 1.5 8zM8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z';
const shSignBtn = (tab, cls, ic) => { const n = h('span', { class: 'num' }), b = h('button', { class: 'shsign ' + cls, hidden: '', onclick: () => { SH.tab = tab(); if (cur === 'tela') shDraw(); else go('tela'); } }, h('i'), icon(ic), n); b.n = n; return b; };
const shSHost = shSignBtn(() => 'host', 'host', SHSCR), shSView = shSignBtn(() => VS.find(x => x.live)?.id || 'view', 'view', SHEYE);
$('.top .grow').before(shSHost, shSView);
function shSign() {
  const n = [...HO.peers.values()].filter(p => p.state === 'connected').length, set = (b, on, t, k) => { b.hidden = !on; b.title = t; b.setAttribute('aria-label', t); b.n.textContent = k; };
  set(shSHost, HO.on, tr('You are sharing your screen. Watching: {0}', n) + (HO.asks.length ? '. ' + tr('Waiting for you to accept: {0}', HO.asks.length) : ''), n || ''); shSHost.classList.toggle('ask', HO.asks.length > 0);
  const l = VS.filter(x => x.live); set(shSView, l.length > 0, tr('You are watching: {0}', l.map(x => shTag(x.code)).join(', ')), l.length > 1 ? l.length : '');
}
async function loadShare() { try { SH.v = await api.call('share', 'view'); if (!SH.v.saved.some(s => s.code === SH.v.last)) SH.in ||= SH.v.last; } catch (e) { SH.err = e.message; } shDraw(); }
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
async function shJoin(raw = SH.in) {
  const code = shClean(raw); if (!code) return; const no = t => { SH.err = t; shDraw(); }, same = VS.find(x => x.code === code);
  if (HO.code && code === HO.code) return no(tr('This is your own code. Type the code of the person you want to watch.')); if (same) { SH.tab = same.id; return no(''); }
  if (VS.length >= SHMAX) return no(tr('You can watch up to {0} people at the same time.', SHMAX));
  const x = { id: 'v' + ++SH.seq, code, on: true, busy: true, live: false, hold: false, peers: new Map(), asks: [], win: null }; shPlayer(x); shTalk(x); VS.push(x); SH.err = ''; SH.in = ''; SH.tag = ''; SH.tab = x.id; const name = $('#shname')?.value ?? SH.v.name; shDraw();
  try { SH.v = await api.call('share', 'setup', { name, last: code }); } catch { /* o nome é opcional */ }
  if (x.on) try { await shCall(x, 'open', code); } catch (e) { shEnd(x, e.message); }
}
/** H.264 na frente: é o que as placas de vídeo codificam sozinhas, então pesa menos no jogo. */
function shCodec(tx) { const c = RTCRtpSender.getCapabilities('video')?.codecs || [], k = x => (/H264/i.test(x.mimeType) ? 0 : 1); try { tx.setCodecPreferences([...c].sort((a, b) => k(a) - k(b))); } catch { /* fica o padrão */ } }
/** Começa na metade do máximo, até 4 Mbps, em vez de 0,3: sem isso a imagem leva uns 10 segundos para ficar nítida. Se a internet não aguentar, cai sozinho. */
const shFast = t => String(t).replace(/^(a=fmtp:\d+ (?!apt=)(?!.*useinbandfec).*)$/gm, '$1;x-google-start-bitrate=' + Math.round(Math.min(4e6, shQ()[2] / 2) / 1e3));
/** Música e efeitos em estéreo: o padrão das chamadas é voz em mono. */
const shStereo = t => String(t).replace(/^(a=fmtp:\d+ .*useinbandfec=1.*)$/gm, '$1;stereo=1;maxaveragebitrate=128000');
// Chat: vai direto entre os apps, junto com o vídeo, sem passar pelo servidor. Quem compartilha repassa as mensagens e põe o nome de quem escreveu.
function shTalk(x) { x.may = shRate(8); x.log = h('div', { class: 'shlog', role: 'log', 'aria-label': tr('Chat') }); x.msg = h('input', { maxlength: 300, placeholder: tr('Write a message'), 'aria-label': tr('Write a message') }); }
/** No máximo tantas mensagens a cada 5 segundos. Quem escreve é segurado antes, com o texto no campo; quem compartilha confere com folga. */
const shRate = max => { let n = 0, t0 = 0; return () => { const now = Date.now(); if (now - t0 > 5000) { t0 = now; n = 0; } return ++n <= max; }; }; shTalk(HO);
const shOpen = x => [...x.peers.values()].filter(p => p.chat?.readyState === 'open');
let shAc = null, shLast = 0;
/** Notas de sino feitas aqui mesmo: [frequência, início, duração, volume]. */
function shBellNotes(ac, notes, at) { for (const [hz, w, len, vol] of notes) { const o = ac.createOscillator(), g = ac.createGain(), t = at + w; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .01); } }
/** Mensagem nova: um sino curto de duas notas. Mensagens seguidas não se sobrepõem. */
const SHMSG = [[1175, 0, .22, .13], [2350, 0, .09, .03], [1568, .085, .42, .13], [3136, .085, .14, .025]];
function shRing() { const now = Date.now(); if (SH.v?.ding === false || now - shLast < 600) return; shLast = now; try { shAc ||= new AudioContext(); shAc.resume(); shBellNotes(shAc, SHMSG, shAc.currentTime + .01); } catch { /* sem saída de som */ } }
const SHBELL = 'M8 2.2a3.6 3.6 0 0 1 3.600 3.600V9l1.400 2.300H3L4.400 9V5.800A3.600 3.600 0 0 1 8 2.200zM6.500 13.500h3';
const shBell = () => { const off = SH.v?.ding === false, t = off ? tr('Turn on notification sounds') : tr('Mute notification sounds'); return h('button', { class: 'ibtn shbell', title: t, 'aria-label': t, onclick: async () => { await shSave({ ding: off }); shDraw(); } }, icon(SHBELL + (off ? 'M2.500 2.500l11 11' : ''))); };
function shSay({ log }, name, text, me) {
  if (!me) shRing();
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
/** Dois tons curtos, feitos aqui mesmo: subindo quando alguém entra, descendo quando sai. */
function shTone(up, wait = 0) {
  if (SH.v?.ding === false) return; try {
    shAc ||= new AudioContext(); shAc.resume(); const t0 = shAc.currentTime + wait; (up ? [523, 784] : [659, 440]).forEach((hz, i) => {
      const o = shAc.createOscillator(), g = shAc.createGain(), t = t0 + i * .11; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .015); g.gain.exponentialRampToValueAtTime(.001, t + .24); o.connect(g).connect(shAc.destination); o.start(t); o.stop(t + .25); });
  } catch { /* sem saída de som */ }
}
/** Compara quem está em cada sala com a última vez. A primeira lista não faz som, nem o fim da transmissão. */
function shSeen() {
  for (const x of [HO, ...VS]) {
    const w = x !== HO && [...x.peers.values()][0]?.who, was = x.seen, now = x.seen = x === HO ? (HO.on ? shOpen(HO) : null) : w ? w.names.filter((n, i) => i !== w.me) : null; if (!was || !now) continue;
    const left = [...was], came = now.filter(n => { const i = left.indexOf(n); if (i >= 0) left.splice(i, 1); return i < 0; }); if (came.length) shTone(true); if (left.length) shTone(false, came.length ? .3 : 0);
  }
}
/** Pessoas na sala: um botão com o total; a lista só aparece com um clique, e fecha com outro, com Esc ou clicando fora. */
const SHPPL = 'M8 2.500a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400zM2.800 13.500c.300-3 2.400-4.300 5.200-4.300s4.900 1.300 5.200 4.300';
const shPplShut = () => { SH.ppl = null; $('.shmenu')?.remove(); $('.shpeople button')?.setAttribute('aria-expanded', 'false'); };
addEventListener('pointerdown', e => { if (SH.ppl && !e.target.closest?.('.shpeople')) shPplShut(); }); addEventListener('keydown', e => { if (e.key === 'Escape' && SH.ppl) { shPplShut(); $('.shpeople button')?.focus(); } });
function shPeople(x) {
  const w = x !== HO && [...x.peers.values()][0]?.who; if (x !== HO && !w) return null; const you = () => h('span', { class: 'dim sm' }, ' ' + tr('you')), open = SH.ppl === x.id;
  const l = x === HO ? [...HO.peers].map(([id, p]) => h('div', { class: 'row' }, h('span', { class: 'grow cut' }, p.name, p.state !== 'connected' && h('span', { class: 'dim sm' }, ' ' + (SHST[p.state] || tr('connecting…')))), ibtn('x', tr('Remove') + ' ' + p.name, () => shKick(id)))) : w.names.map((n, i) => h('div', { class: 'cut' }, n, i === w.me && you())), t = tr('In the room: {0}', l.length + 1);
  return h('div', { class: 'shpeople' }, h('button', { class: 'txt sm', title: t, 'aria-label': t, 'aria-expanded': String(open), onclick: () => { SH.ppl = open ? null : x.id; shDraw(); $('.shpeople button')?.focus(); } }, icon(SHPPL), h('span', { class: 'num' }, l.length + 1)),
    open && h('div', { class: 'shmenu', role: 'group', 'aria-label': t }, h('div', { class: 'dim sm' }, tr('Sharing')), h('div', { class: 'cut' }, x === HO ? SH.v.name || tr('Host') : w.host, x === HO && you()), h('div', { class: 'dim sm' }, tr('Watching: {0} of 8', l.length)), l.length ? l : h('div', { class: 'faint sm' }, tr('Nobody yet'))));
}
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
const shChat = x => { const on = shOpen(x).length > 0; x.msg.disabled = !on; return h('div', { class: 'shchat' }, h('div', { class: 'row' }, h('h3', { class: 'grow' }, tr('Chat')), shPeople(x), shBell()), x.log, h('form', { class: 'row', onsubmit: e => shSend(e, x) }, x.msg, h('button', { type: 'submit', disabled: !on }, tr('Send')))); };
async function shPeer(x, id, ice) {
  const host = x === HO, pc = new RTCPeerConnection({ iceServers: ice }), p = { pc, name: x.asks.find(a => a.id === id)?.name || '', state: 'new', wait: [], q: Promise.resolve() }; x.asks = x.asks.filter(a => a.id !== id); x.peers.set(id, p);
  const sig = data => shPost(x, { t: 'sig', to: id, data });
  pc.addEventListener('icecandidate', e => { if (e.candidate) sig({ ice: e.candidate.toJSON() }); });
  pc.addEventListener('connectionstatechange', () => { if (x.peers.get(id) !== p) return; p.state = pc.connectionState; if (p.state === 'connected') x.live = true; if (p.state === 'failed') { if (!host) { shLeave(x); return shEnd(x, tr('Couldn’t connect to the other computer. The network may be blocking it.')); } shPost(x, { t: 'drop', id }); pc.close(); x.peers.delete(id); } shDraw(); });
  if (!host) { pc.addEventListener('track', e => { p.media ||= new MediaStream(); p.media.addTrack(e.track); if (x.vid.srcObject !== p.media) x.vid.srcObject = p.media; }); pc.addEventListener('datachannel', e => { if (e.channel.label === 'chat' && !p.chat) { shChan(x, p, e.channel); shDraw(); } }); x.busy = false; return shDraw(); }
  shChan(x, p, pc.createDataChannel('chat')); const a = x.cam.getAudioTracks()[0]; if (a) pc.addTransceiver(a, { direction: 'sendonly', streams: [x.cam] }); // antes do vídeo: a versão 1.12 mostra só a última faixa que recebe
  const tx = p.tx = pc.addTransceiver(x.cam.getVideoTracks()[0], { direction: 'sendonly', streams: [x.cam], sendEncodings: [{ maxBitrate: shQ()[2], maxFramerate: shQ()[1] }] }); shCodec(tx); { const q = tx.sender.getParameters(); q.degradationPreference = 'balanced'; await tx.sender.setParameters(q).catch(() => {}); } await pc.setLocalDescription(); sig({ sdp: pc.localDescription.toJSON() }); shDraw();
}
/** As mensagens de cada pessoa são tratadas em ordem; o que chega antes da descrição espera por ela. */
function shSig(x, id, d) {
  const p = x.peers.get(id) || (x !== HO ? [...x.peers.values()][0] : null); if (!p || !d) return;
  p.q = p.q.then(async () => {
    if (d.ice) return p.pc.remoteDescription ? p.pc.addIceCandidate(d.ice) : p.wait.push(d.ice); if (!d.sdp) return;
    await p.pc.setRemoteDescription(x === HO ? { type: d.sdp.type, sdp: shFast(d.sdp.sdp) } : d.sdp); for (const c of p.wait.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
    if (x !== HO && d.sdp.type === 'offer') { { const n = await p.pc.createAnswer(); await p.pc.setLocalDescription({ type: 'answer', sdp: shStereo(n.sdp) }); } await shPost(x, { t: 'sig', to: id, data: { sdp: p.pc.localDescription.toJSON() } }); }
  }).catch(() => {});
}
api.on('share', m => {
  const x = m.sid === 'host' ? HO : VS.find(v => v.id === m.sid); if (!x?.on) return;
  if (m.t === 'ready') x.code = x.pending || '';
  else if (m.t === 'ask') { x.asks.push({ id: m.id, name: m.name || tr('Someone') }); shAuto(); }
  else if (m.t === 'start') shPeer(x, m.id, m.ice).catch(e => { if (x !== HO) { shLeave(x); shEnd(x, e.message); } });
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
const SHST = { disconnected: tr('reconnecting…') };
function shHosting() {
  return h('div', { class: 'shlive shhost' }, h('div', { class: 'shbox' }, shPrev, h('div', { class: 'row' }, h('span', { class: 'dim sm grow cut' }, tr('You are sharing: {0}', HO.name)), h('button', { class: 'shstop', onclick: () => shStop(HO) }, tr('Stop sharing'))), h('div', { class: 'shctl' },
    HO.code ? h('div', null, h('div', { class: 'dim sm' }, tr('Your code')), h('div', { class: 'row' }, h('b', { class: 'shcode num' }, HO.code), h('button', { onclick: async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(HO.code); b.textContent = tr('Copied'); } catch { /* dá para digitar */ } } }, tr('Copy'))), h('p', { class: 'dim sm' }, tr('Always the same. It works while you are sharing.'))) : h('p', { class: 'dim' }, tr('Creating the room…')),
    shQSel(), h('div', { class: 'shopt' }, shSound(on => { const a = HO.cam?.getAudioTracks()[0]; if (a) a.enabled = on; }, !HO.cam.getAudioTracks().length), !HO.cam.getAudioTracks().length && h('p', { class: 'dim sm' }, tr('No sound: the shared program couldn’t be captured. With a whole screen, the game must be open.')),
    shAutoBox(), HO.kicked && h('p', { class: 'dim sm' }, tr('Turned off because you removed someone, who could come back with the same code.'))))),
    h('div', { class: 'shside' }, HO.asks.map(a => h('div', { class: 'shask' }, h('span', { class: 'grow' }, tr('{0} wants to watch', a.name)), h('button', { class: 'pri', onclick: () => shOut(a.id, true) }, tr('Accept')), h('button', { onclick: () => shOut(a.id, false) }, tr('Decline')))), shChat(HO)));
}
const shSide = (x, p) => p?.chat && h('div', { class: 'shside' }, shChat(x));
const shAway = x => h('div', { class: 'shaway' }, h('p', null, tr('This screen is open in a separate window.')), h('div', { class: 'row' }, h('button', { onclick: () => x.win?.focus() }, tr('Show the window')), h('button', { onclick: () => shBack(x) }, tr('Bring back to the app'))));
function shWatching(x) {
  const out = l => h('div', { class: 'row' }, h('button', { onclick: () => shStop(x) }, l)); x.bar();
  return x.live ? h('div', { class: 'shlive' }, h('div', { class: 'shbox shwatch' }, x.win ? shAway(x) : x.play, out(tr('Leave')), !SH.v.saved.some(s => s.code === x.code) && shKeepForm(() => x.code)), shSide(x, [...x.peers.values()][0])) : h('div', null, h('p', null, x.peers.size ? tr('Connecting to the other computer…') : tr('Waiting for the person sharing to accept you…')), out(tr('Cancel')));
}
const shPick = () => h('div', null, h('p', { class: 'dim' }, tr('Choose what to share. The game’s window is safer: a whole screen also shows notifications and other windows.')), h('div', { class: 'shopts' }, shQSel(), h('div', null, shSound(), h('div', { class: 'dim sm' }, tr('Only the sound of the window you share, without Discord or other programs. With a whole screen, only the game’s sound.')), shAutoBox(), h('div', { class: 'dim sm' }, tr('Anyone with the code and the group password joins without asking.')))), h('div', { class: 'shsrc' }, SH.src.map(s => h('button', { disabled: SH.busy, onclick: () => shHost(s) }, h('img', { src: s.img, alt: '' }), h('span', { class: 'cut' }, s.screen ? tr('Whole screen: {0}', s.name) : s.name)))), h('div', { class: 'row' }, h('button', { onclick: shSources }, tr('Refresh')), h('button', { onclick: () => { SH.src = null; shDraw(); } }, tr('Cancel'))));
const shCardHost = () => h('section', null, h('h3', null, tr('Share your screen')), h('p', { class: 'dim' }, tr('Choose your code. It stays the same, so up to 8 people can use it to join whenever you are sharing.')), h('form', { class: 'row wrap', onsubmit: shStart }, h('input', { id: 'shcode', placeholder: tr('Your code'), maxlength: 16, value: SH.code ?? SH.v.code, 'aria-label': tr('Your code'), oninput: e => { SH.code = e.target.value; } }), h('button', { class: 'pri', type: 'submit', disabled: SH.busy }, tr('Choose what to share'))));
const shCardView = () => h('section', null, h('h3', null, tr('Watch someone')), h('p', { class: 'dim' }, tr('Type the person’s code. They approve you.')), h('form', { class: 'row wrap', onsubmit: e => { e.preventDefault(); shJoin(); } }, h('input', { id: 'shin', placeholder: tr('Code'), maxlength: 20, value: SH.in, 'aria-label': tr('Code'), oninput: e => { SH.in = e.target.value.toUpperCase(); } }), h('input', { id: 'shname', placeholder: tr('Your name (optional)'), maxlength: 24, value: SH.v.name, 'aria-label': tr('Your name (optional)'), oninput: e => { SH.v.name = e.target.value; }, onchange: e => shSave({ name: e.target.value }) }), h('button', { class: 'pri', type: 'submit' }, tr('Watch'))), shKeepForm(() => SH.in), shList());
const shHome = () => h('div', { class: 'shtwo' }, shCardHost(), shCardView());
/** Com alguma sessão aberta, cada uma tem a sua parte na aba, e dá para começar outra sem parar as demais. */
function shBody() {
  const start = f => (!SH.v.hasPass || SH.setup ? shSetup() : f()), one = c => () => h('div', { class: 'shtwo' }, c()); if (!HO.on && !VS.length) return start(SH.src ? shPick : shHome);
  const x = VS.find(v => v.id === SH.tab); if (!x && SH.tab !== 'host') SH.tab = 'view';
  const tab = (k, l, n, t) => h('button', { class: SH.tab === k ? 'on' : '', title: t, 'aria-label': t, 'aria-pressed': String(SH.tab === k), onclick: () => { SH.tab = k; SH.err = ''; shDraw(); } }, l, n > 0 && h('b', { class: 'shnum' }, n));
  return [h('div', { class: 'tabs shtabs' }, tab('host', [icon(SHSCR), h('span', null, HO.on ? tr('Sharing') : tr('Share'))], SH.tab === 'host' ? 0 : HO.asks.length, HO.on ? tr('Your screen') : tr('Share your screen')), VS.map(v => tab(v.id, [icon(SHEYE), h('span', null, shTag(v.code))], 0, tr('Watching: {0}', shTag(v.code)))), VS.length < SHMAX && (VS.length ? tab('view', icon('M8 3v10M3 8h10'), 0, tr('Watch one more')) : tab('view', tr('Watch someone')))),
    x ? shWatching(x) : SH.tab === 'host' ? (HO.on ? shHosting() : start(SH.src ? shPick : one(shCardHost))) : start(one(shCardView))];
}
function drawShare() {
  if (!SH.v) return page('tela', tr('Screenshare'), null, h('p', { class: 'bad' }, SH.err));
  if (VS.some(x => !x.win && x.inFull())) return; // redesenhar tiraria da tela cheia; a aba se atualiza na saída
  const all = [HO, ...VS], typing = all.find(x => document.activeElement === x.msg), top = all.map(x => x.log.isConnected && x.log.scrollTop), f = document.activeElement, at = ['shtag', 'shin', 'shname', 'shcode'].includes(f?.id) && [f.id, f.selectionStart, f.selectionEnd];
  page('tela', tr('Screenshare'), null, SH.err && h('p', { class: 'bad', role: 'alert' }, SH.err), shBody());
  if (shPrev.isConnected && shPrev.srcObject && shPrev.paused) shPrev.play().catch(() => {}); for (const x of VS) shResume(x);
  all.forEach((x, i) => { if (x.log.isConnected) x.log.scrollTop = top[i] === false ? x.log.scrollHeight : top[i]; }); if (typing?.msg.isConnected) typing.msg.focus(); if (at && $('#' + at[0])) { $('#' + at[0]).focus(); $('#' + at[0]).setSelectionRange(at[1], at[2]); } // redesenhar não atrapalha quem está escrevendo
}
