'use strict';
// Gera src/data/digits.json: os dez algarismos da fonte Fontin (a mesma do jogo, já embutida em src/ui/fonts.css), para core/digits.js.
// Uso: npx electron tools/build-digits.js
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path'), zlib = require('zlib'), SRC = path.join(__dirname, '..', 'src');
app.whenReady().then(async () => {
  const url = fs.readFileSync(path.join(SRC, 'ui/fonts.css'), 'utf8').match(/font-family:"Fontin";font-weight:400.*?url\((data:[^)]+)\)/)[1], w = new BrowserWindow({ show: false }); await w.loadURL('about:blank');
  const r = await w.webContents.executeJavaScript(`(async()=>{const E=48,W=40,H=48,B=36,L=4,f=new FontFace('F','url(${url})');await f.load();document.fonts.add(f);const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true}),adv=[],a=[];x.font=E+'px F';for(let d=0;d<10;d++){x.clearRect(0,0,W,H);x.fillText(d,L,B);const m=x.getImageData(0,0,W,H).data;for(let i=3;i<m.length;i+=4)a.push(m[i]);adv.push(+(x.measureText(d).width/E).toFixed(4))}return{E,W,H,B,L,adv,a}})()`);
  const px = zlib.deflateSync(Buffer.from(r.a), { level: 9 }).toString('base64'); delete r.a; fs.writeFileSync(path.join(SRC, 'data/digits.json'), JSON.stringify({ ...r, px }) + '\n'); app.exit(0);
});
