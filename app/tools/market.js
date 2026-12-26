'use strict';
// Roda no GitHub Actions uma vez por hora: lê os preços de únicos e tablets na API pública de economia do poe.ninja
// (https://poe.ninja/docs/api) e grava um arquivo só, que todos os apps baixam. Assim o poe.ninja recebe uma consulta por hora, não uma por usuário.
const fs = require('fs'), path = require('path');
const API = 'https://poe.ninja/poe2/api/economy', UA = 'VariosCarasTools-market/1.0 (+https://github.com/larp-sahur/varios-caras-tools/issues)';
const TYPES = ['UniqueWeapons', 'UniqueArmours', 'UniqueAccessories', 'UniqueFlasks', 'UniqueCharms', 'UniqueJewels', 'UniqueSanctumRelics', 'UniqueTablets', 'PrecursorTablets'];
const out = process.argv[2] || 'market', wait = ms => new Promise(r => setTimeout(r, ms));
async function get(u) { const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); if (!r.ok) throw Object.assign(new Error(`${r.status} ${u}`), { status: r.status }); return r.json(); }
(async () => {
  fs.mkdirSync(out, { recursive: true }); const leagues = await get(API + '/leagues'); console.log(JSON.stringify(leagues).slice(0, 1500));
  if (process.env.SHOW) { const d = await get(`${API}/stash/current/item/overview?league=${encodeURIComponent(leagues[0].id)}&type=UniqueArmours`); console.log(JSON.stringify(d.core).slice(0, 1500)); console.log(Object.keys(d), d.lines?.length); console.log(JSON.stringify(d.lines?.slice(0, 3)).slice(0, 5000)); console.log(JSON.stringify(d.items?.slice(0, 2)).slice(0, 1500)); return; }
})().catch(e => { console.error(e); process.exit(1); });
