'use strict';
// Roda no GitHub Actions uma vez por hora: lê os preços de únicos e tablets na API pública de economia do poe.ninja
// (https://poe.ninja/docs/api) e grava um arquivo por liga, que o app baixa. Assim o poe.ninja recebe uma leitura por hora, e não uma por usuário.
const fs = require('fs'), path = require('path');
const { slug } = require('../src/core/swing'), G = require('../src/core/gamedata');
const API = 'https://poe.ninja/poe2/api/economy', UA = 'VariosCarasTools-market/1.0 (+https://github.com/larp-sahur/varios-caras-tools/issues)';
const TYPES = ['UniqueWeapons', 'UniqueArmours', 'UniqueAccessories', 'UniqueFlasks', 'UniqueCharms', 'UniqueJewels', 'UniqueSanctumRelics', 'UniqueTablets', 'PrecursorTablets'];
const out = process.argv[2] || 'market', wait = ms => new Promise(r => setTimeout(r, ms));
async function get(u) { const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} ${u}`), { status: r.status }); return r.json(); }
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const leagues = (await get(API + '/leagues')).filter(l => !/early access/i.test(l.id)).slice(0, 4);
  for (const l of leagues) {
    const items = [], n = {}; let rates = null, fail = 0;
    for (const type of TYPES) {
      try {
        const d = await get(`${API}/stash/current/item/overview?league=${encodeURIComponent(l.id)}&type=${type}`); rates ??= d.core?.rates || null; n[type] = d.lines?.length || 0;
        for (const x of d.lines || []) if (x.primaryValue > 0 && x.listingCount >= 5) items.push([x.name, x.baseType || '', type, x.category || '', +x.primaryValue.toPrecision(4), x.listingCount, x.corrupted ? 1 : 0, (x.sparkLine?.data || []).map(v => (v === null ? null : Math.round(v * 10) / 10)), x.variant || '', G.byName.en.has(x.name) || G.byName.en.has(x.baseType) && !/^Unique/.test(type) ? '' : x.icon || '']);
      } catch (e) { console.error(e.message); if (e.status === 429 || e.status === 403) throw e; fail++; }
      await wait(1200);
    }
    console.log(l.id, items.length, 'itens,', fail, 'falhas', JSON.stringify(n));
    if (fail > 2) throw new Error('leitura incompleta: o arquivo anterior continua valendo'); // nada é enviado
    if (items.length) fs.writeFileSync(path.join(out, slug(l.id) + '.json'), JSON.stringify({ v: 1, at: Date.now(), league: l.id, source: 'https://poe.ninja/poe2/economy', rates, items }));
  }
})().catch(e => { console.error(e.message); process.exit(1); });
