'use strict';
// Atualiza a base da aba Filter (filtro do NeverSink, MIT). Uso: node tools/update-filter.js [repositorio.tar.gz]
const fs = require('fs'), path = require('path'), L = require('../src/core/lootfilter'), D = path.join(__dirname, '../src/data/filter');
(async () => {
  const gz = process.argv[2] ? fs.readFileSync(process.argv[2]) : Buffer.from(await (await fetch('https://codeload.github.com/NeverSinkDev/NeverSink-Filter-for-PoE2/tar.gz/refs/heads/main')).arrayBuffer());
  const P = L.fromTar(gz), used = new Set(P.looks.map(l => l.CustomAlertSound?.match(/"([^"]+)"/)?.[1]).filter(Boolean)); fs.mkdirSync(D, { recursive: true }); fs.writeFileSync(path.join(D, 'base.json'), JSON.stringify(P));
  for (const [n, b] of L.untar(gz)) { const f = n.split('/').pop(); if (used.has(f)) fs.writeFileSync(path.join(D, f), b); if (/^[^/]+\/LICENSE$/.test(n)) fs.writeFileSync(path.join(D, 'LICENSE'), b); }
  console.log(P.ver, P.rules.length, 'regras', Object.keys(P.styles).length, 'estilos', P.looks.length, 'aparências', [...used].join(', '));
})();
