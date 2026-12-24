'use strict';
// Reserva da lista de atributos do site: ordem, textos que diferem dos nossos e a marca "(Local)". uso: node tools/build-tradestats.js <stats.json do site>
const fs = require('fs'), G = require('../src/core/gamedata'); const raw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).result; const ours = new Map(); for (const [, id, text] of require('../src/core/tradestats').derive()) ours.set(id, text);
const order = [], text = {}; const seen = new Set(); for (const g of raw) { if (g.id === 'pseudo') continue; for (const e of g.entries) { const k = e.id.slice(e.id.indexOf('.') + 1); if (!seen.has(k)) { seen.add(k); order.push(k.replace('stat_', '')); } if (ours.has(e.id) && ours.get(e.id) !== e.text) text[k.replace('stat_', '')] = e.text; } }
fs.writeFileSync('src/data/tradestats.json', JSON.stringify({ order, text })); console.log(order.length, Object.keys(text).length, [...Object.entries(text)].slice(0, 12));
