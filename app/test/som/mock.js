'use strict';
// Confere, no Windows, que o som captado é só o do programa compartilhado.
const base = require('../mock');
const cap = (src, sound) => `(async()=>{const l=await api.call('share','sources');const s=l.find(x=>${src});if(!s)return {err:'sem fonte',l:l.map(x=>x.name)};
 const audio=await api.call('share','pick','host',{id:s.id,sound:${sound}});const m=await navigator.mediaDevices.getDisplayMedia({audio:audio&&{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:true});
 const r={name:s.name,audio,tracks:m.getTracks().map(t=>t.kind+':'+t.readyState+':'+t.label.slice(0,30))};const t=m.getAudioTracks()[0];
 if(t){const c=new AudioContext();await c.resume();const a=c.createAnalyser();a.fftSize=8192;a.smoothingTimeConstant=0;c.createMediaStreamSource(new MediaStream([t])).connect(a);await new Promise(r=>setTimeout(r,2500));const b=new Float32Array(a.frequencyBinCount);a.getFloatFrequencyData(b);const at=f=>Math.round(Math.max(...b.slice(Math.round(f*8192/c.sampleRate)-2,Math.round(f*8192/c.sampleRate)+3)));r.jogo=at(440);r.outro=at(1500);r.st=t.readyState+' '+t.muted}
 m.getTracks().forEach(t=>t.stop());return r})().catch(e=>({err:String(e)}))`;
module.exports = { ...base, run: async ({ app, homeWin }) => {
  const w = typeof homeWin === 'function' ? homeWin() : homeWin; let bad = 0; await new Promise(r => setTimeout(r, 8000));
  const go = async (n, src, sound, ok) => { const r = await w.webContents.executeJavaScript(cap(src, sound), true), good = !r.err && ok(r); if (!good) bad++; console.log(good ? 'ok' : 'FALHA', n, JSON.stringify(r)); };
  const only = (a, b) => r => r[a] > -50 && r[b] < r[a] - 40;
  try {
    await go('janela do jogo', "x.name==='Path of Exile 2'", true, only('jogo', 'outro'));
    await go('janela do outro programa', "x.name==='Outro programa'", true, only('outro', 'jogo'));
    await go('tela inteira: só o jogo', 'x.screen', true, only('jogo', 'outro'));
    await go('som desligado', "x.name==='Path of Exile 2'", false, r => !r.audio && r.tracks.length === 1);
  } catch (e) { bad++; console.log('FALHA', e); }
  console.log('FIM', bad); app.exit(bad ? 1 : 0);
} };
