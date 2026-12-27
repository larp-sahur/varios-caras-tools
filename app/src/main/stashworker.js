'use strict';
// Reconhecimento em segundo plano: o app e os atalhos continuam respondendo durante a leitura.
const { parentPort } = require('worker_threads'); const S = require('../core/slots');
let T = [];
parentPort.on('message', ({ n, op, a }) => {
  try {
    let r = null;
    if (op === 'reset') T = [];
    else if (op === 'icons') for (const i of a) { const t = S.template(i.id, i.px, i.pw, i.ph, i.w, i.h, i.cur); if (t) T.push(t); }
    else if (op === 'count') r = T.length;
    else if (op === 'grid') r = S.findGrid(a.data, a.W, a.H, a.cols, a.rows, a.cell);
    else if (op === 'locate') { for (const c of a.cells) { const g = S.locate(a.data, a.W, a.H, a.cols, a.rows, c); if (g && (!r || g.score > r.score)) r = g; if (r && r.items && r.full > 0.8) break; } }
    else if (op === 'spot') r = a.cell ? S.seek(a.data, a.W, a.H, a.type, a.cell, 0.6) : S.snap(a.data, a.W, a.H, a.type) || S.seek(a.data, a.W, a.H, a.type);
    else if (op === 'read') r = S.read(a.data, a.W, a.H, a.g, T, { auto: a.auto, ritual: a.ritual, home: a.home });
    else if (op === 'free') { const ok = new Set(a.ids); r = S.free(a.data, a.W, a.H, a.area, a.cell, T.filter(t => ok.has(t.id))); }
    parentPort.postMessage({ n, r });
  } catch (e) { parentPort.postMessage({ n, e: e.stack }); }
});
