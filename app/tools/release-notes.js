'use strict';
// Texto da release no GitHub, a partir de src/data/changelog.json. uso: node tools/release-notes.js 1.16.0 > notas.md
const { LIST } = require('../src/core/changelog'), v = process.argv[2], e = LIST.find(x => x.v === v); if (!e) { console.error('sem novidades para ' + v); process.exit(1); }
const l = a => a.map(x => '- ' + x).join('\n'); console.log(`Windows installer: download Varios-Caras-Tools-Setup-${v}.exe below.\n\n## What's new\n\n${l(e.en)}\n\n## Novidades\n\n${l(e.pt)}`);
