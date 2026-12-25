'use strict';
// Texto da release no GitHub, a partir de src/data/changelog.json. uso: node tools/release-notes.js 2.0.0 > notas.md (--name: só o número mostrado)
const { LIST, shown } = require('../src/core/changelog'), v = process.argv[2], e = LIST.find(x => x.v === v); if (!e) { console.error('sem novidades para ' + v); process.exit(1); }
const l = a => a.map(x => '- ' + x).join('\n'); console.log(process.argv[3] === '--name' ? shown(v) : `Windows installer: download Varios-Caras-Tools-Setup.exe below.\n\n## What's new\n\n${l(e.en)}\n\n## Novidades\n\n${l(e.pt)}`);
