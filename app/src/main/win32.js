'use strict';
// Janela em foco, teclas e mouse no Windows, pelo módulo native/janela.c. Nada aqui lê a memória do jogo.
let api = null;
if (process.platform === 'win32') {
  const n = require('./janela.node');
  const VK = { CTRL: 0x11, ENTER: 0x0d, C: 0x43, F: 0x46, V: 0x56 };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const combo = async vk => { const had = n.chord(vk); await wait(14); n.key(vk, 1); if (!had) { await wait(12); n.key(VK.CTRL, 1); } };
  api = {
    pid: n.pid, foregroundTitle: n.foreground, focus: n.focus,
    copy: () => combo(VK.C), paste: () => combo(VK.V), find: () => combo(VK.F),
    enter: async () => { n.key(VK.ENTER, 0); await wait(12); n.key(VK.ENTER, 1); },
    altDown: () => n.held(0x12), shiftDown: () => n.held(0x10),
    mouseDown: () => n.held(1) || n.held(2),
  };
}
module.exports = api;
