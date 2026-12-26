'use strict';
// Janela que toca um tom contínuo: electron tom.js <título> <frequência>
const { app, BrowserWindow } = require('electron'); const [title, hz] = process.argv.slice(-2);
app.setPath('userData', require('path').join(require('os').tmpdir(), 'tom' + hz)); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.whenReady().then(async () => { const w = new BrowserWindow({ width: 500, height: 300, title }); w.on('page-title-updated', e => e.preventDefault()); await w.loadURL('data:text/html,<body>' + hz);
  console.log(title, await w.webContents.executeJavaScript(`(async()=>{const c=new AudioContext(),o=c.createOscillator();o.frequency.value=${+hz};o.connect(c.destination);o.start();await c.resume();return c.state})()`, true)); });
