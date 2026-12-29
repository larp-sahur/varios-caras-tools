'use strict';
// Servidor falso: respostas gravadas da API + câmbio sintético. Só para testes.
const fs = require('fs'), path = require('path'); const G = require('../src/core/gamedata');
const fx = n => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', n)));
const H = { 'x-rate-limit-policy': 'x', 'x-rate-limit-rules': 'Ip', 'x-rate-limit-ip': '5:10:60,15:60:300', 'x-rate-limit-ip-state': '1:10:0,1:60:0' };
const reply = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: H });
const calls = []; const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const M = 'Metadata/Items/', EX = M + 'Currency/CurrencyAddModToRare', DIV = M + 'Currency/CurrencyModValues', CH = M + 'Currency/CurrencyRerollRare';
function digest(h) {
  const L = 'Conquerors of Wraeclast', mk = (a, b, qa, qb) => ({ league: L, market_id: a + '|' + b, market_pair: [a, b], volume_traded: { [a]: qa, [b]: qb } }); const t = h / 86400, div = 210 + 25 * Math.sin(t) + 6 * Math.sin(t * 9);
  const out = [mk(DIV, EX, 100, Math.round(100 * div)), mk(CH, EX, 1000, 9000), mk(DIV, CH, 100, Math.round(100 * div / 9))];
  for (const it of G.items) if (it.x) for (const x of it.x) { const id = M + x; if ([EX, DIV, CH].includes(id)) continue; const k = hash(x), p = 10 ** ((k % 1000) / 1000 * 4 - 1.5) * (1 + 0.25 * Math.sin(t * 2 + k)); const q = 20 + k % 400; if (p >= 0.2) out.push(mk(id, EX, q, Math.max(1, Math.round(q * p)))); else out.push(mk(id, EX, q * 10, Math.max(1, Math.round(q * 10 * p)))); }
  return { next_change_id: h + 3600, markets: out };
}
function listing(i, q) {
  const f = q.query.stats.flatMap(g => g.filters), mods = f.filter(x => !x.id.startsWith('pseudo')).map(x => ({ description: `${Math.round((x.value?.min ?? 10) * (1 + (i % 5) * 0.06))} [Stat|${G.idToStat.get(x.id.split('|')[0])?.r.replace(/#/g, '').trim() || 'mod'}]`, hash: 'stat.' + x.id }));
  const pr = [[1, 'exalted'], [38, 'exalted'], [40, 'exalted'], [42, 'exalted'], [55, 'exalted'], [60, 'exalted'], [8, 'chaos'], [80, 'exalted'], [1, 'divine'], [2, 'divine']][i % 10];
  return { id: 'id' + i + hash(JSON.stringify(q)), listing: { method: 'psapi', indexed: new Date(Date.now() - i * 47 * 6e4).toISOString(), price: { type: '~b/o', amount: pr[0], currency: pr[1] }, fee: i % 3 ? 900 : undefined, account: { name: 'Vendedor' + i + '#0000', online: i % 2 ? null : { league: 'x' } } }, item: { name: 'Item ' + i, typeLine: 'Base', baseType: 'Base', rarity: 'Rare', ilvl: 78 + i % 6, explicitMods: mods, extended: { dps: 520 + i * 9, pdps: 300, ar: 1500 + i * 30 } } };
}
let last = null;
async function fetch(url, o = {}) {
  calls.push(url); await new Promise(r => setTimeout(r, 15));
  if (url.includes('web.poecdn.com/gen/image/') && process.env.VC_ICONS) { // arte real extraída do pacote do Valtrix, só para teste
    const D = process.env.VC_ICONS, N = (fetch.N ??= JSON.parse(fs.readFileSync(D + '/names.json'))), M2 = (fetch.M ??= new Map(G.items.filter(i => i.i).map(i => [i.i, i]))); const it = M2.get(url.split('/gen/image/')[1]); const CUR2 = { 'Exalted Orb': 'exalted', 'Divine Orb': 'divine', 'Chaos Orb': 'chaos', 'Orb of Alchemy': 'alch', 'Orb of Annulment': 'annul', 'Orb of Augmentation': 'aug', 'Orb of Chance': 'chance', 'Mirror of Kalandra': 'mirror', 'Regal Orb': 'regal', 'Orb of Transmutation': 'transmute', 'Vaal Orb': 'vaal' };
    const k = it && (N['unique:' + it.n] ?? N['socket:' + it.n] ?? N['essence:' + it.n] ?? N['base:' + it.n] ?? N['base:cur-' + CUR2[it.n]]); return new Response(fs.readFileSync(`${D}/png/${k ?? 'none'}.png`)); }
  if (url.includes('/data/leagues')) return reply({ result: ['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore'].map(id => ({ id, realm: 'poe2', text: id })) });
  if (url.includes('/currency-exchange/')) return reply(digest(+url.split('/').pop()));
  if (url.includes('/trade2/search/')) { last = JSON.parse(o.body); return reply({ id: 'Q' + hash(o.body), complexity: 5, result: Array.from({ length: 40 }, (_, i) => String(i)), total: 143 }); }
  if (url.includes('/trade2/fetch/')) return reply({ result: url.split('/fetch/')[1].split('?')[0].split(',').map(i => listing(+i, last)) });
  if (url.includes('/trade2/exchange/')) return reply(fx('trade2-exchange-greater-iron-rune-divine-exalted-chaos.json'));
  return new Response('', { status: 404 });
}
module.exports = { fetch, calls, digest };
if (process.env.VC_SHOTS) module.exports.run = async c => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), dir = process.env.VC_SHOTS; fs.mkdirSync(dir, { recursive: true });
  const shot = async (w, n) => { await wait(500); const i = await w.webContents.capturePage(); fs.writeFileSync(path.join(dir, n + '.png'), i.toPNG()); };
  for (const [n, w] of Object.entries({ home: c.homeWin, popup: c.popup, scan: c.scanWin })) w.webContents.on('console-message', (e) => console.log('[' + n + ']', e.message));
  const item = n => fs.readFileSync(path.join(__dirname, 'fixtures/items', n + '.txt'), 'utf8');
  const js = (w, code) => w.webContents.executeJavaScript(code);
  try {
    await wait(3500); await c.exchange.sync(7); await wait(900); c.showHome('mercado'); await shot(c.homeWin, 'mercado');
    const { parseLine } = require('../src/core/log'); c.onLog(parseLine('2026/12/24 10:00:00 1 2caa05ff [DEBUG Client 1] @From Buyer: Hi, I would like to buy your Doom Loop Gold Ring listed for 5 exalted in Conquerors of Wraeclast (stash tab "sales"; position: left 3, top 4)'), false);
    for (const [n, m] of [['rare-amulet-melee', 'quick'], ['rune', 'quick'], ['rare-body-crafted-res', 'inspect']]) { c.openItem(item(n), m); c.showPopup(); await wait(1500); await shot(c.popup, 'pop-' + n); }
    c.showHome('busca'); await wait(400); await js(c.homeWin, `(async()=>{const s=await api.call('findStats','maximum life');const r=await api.call('findStats','fire resistance');const mk=(x,t,m)=>({on:true,ref:x.ref,text:x.ref,types:x.types,type:t||Object.keys(x.types)[0],inv:x.inv,min:m});B.raw={type_filters:{category:{option:'accessory.ring'},ilvl:{min:75}},misc_filters:{corrupted:{option:'false'}}};B.groups=[{type:'and',stats:[mk(s[0],0,80)]},{type:'count',min:1,stats:[mk(r[0],0,30),mk(r[1],0,20)]}];await doB()})()`); await shot(c.homeWin, 'busca'); console.log('consulta', JSON.stringify(last.query), JSON.stringify(last.sort));
    for (const t of ['lucro', 'craft', 'avaliacoes', 'trocas', 'atlas', 'filter', 'temple', 'guide', 'tela', 'ajustes', 'app', 'ritual', 'expedition', 'well', 'stash']) { c.showHome(t); await shot(c.homeWin, t); }
    // as listas da aba Loot Filter cabem na janela: se crescerem para fora dela, não há como rolar
    c.showHome('filter'); for (const v of ['base', 'over', 'rules', 'themes', 'sim', 'own']) { const l = await js(c.homeWin, `(()=>{FL2.view='${v}';drawFilter();const b=$('.pbody',pages.filter).getBoundingClientRect().bottom;return [...pages.filter.querySelectorAll('.pbody .scroll,.flsim')].filter(e=>e.getBoundingClientRect().bottom>b+1).length})()`); if (l) console.log('FALHA: lista do filtro sem rolagem em', v); }
    if (process.env.VC_ICONS) {
      let t = Date.now(); const st = await c.Scan.downloadIcons(path.join(c.app.getPath('userData'), 'icones'), fetch); console.log('ícones', JSON.stringify(st), Date.now() - t + 'ms'); await js(c.homeWin, `(async()=>{I.icons=(await api.call('init')).icons})()`); const { nativeImage } = require('electron');
      for (const [f, type, cols] of [['DumpSortCurrency', 'stash', 12], ['StashSearch1', 'quad', 24]]) { t = Date.now(); c.S.stash = { ...c.S.stash, type, cols, rows: cols }; const png = fs.readFileSync(process.env.VC_SHOTDIR + '/' + f + '.png'); await js(c.homeWin, `stOpen('data', Uint8Array.from(atob('${png.toString('base64')}'),x=>x.charCodeAt(0)).buffer)`); for (let i = 0; i < 80 && !(await js(c.homeWin, '!!ST.d||!!ST.err')); i++) await wait(250); console.log(f, Date.now() - t + 'ms', await js(c.homeWin, `ST.err||JSON.stringify({n:ST.d.rows.length,unk:ST.d.unknown.length,total:Math.round(ST.d.total),priced:ST.d.rows.filter(r=>r.kind!=='gear').map(r=>r.n+(r.sure?'':'?')+' x'+r.qty+(r.qtySure?'':'?'))})`)); await wait(4000); await shot(c.homeWin, 'stash-' + f); }
    }
    const { BrowserWindow } = require('electron'); const page = async (html, h = 330) => { const w = new BrowserWindow({ show: false, width: 620, height: h, frame: false }); await w.loadURL('data:text/html,' + encodeURIComponent('<body style="margin:0;background:#1c1610;color:#d8c9a4;font:21px Georgia,serif;padding:14px 18px;line-height:44px">' + html)); w.showInactive(); await wait(400); const i = await w.webContents.capturePage(); w.destroy(); return i; };
    console.log('OCR rewards', (await c.Scan.readRewards(await page("3x Gemcutter's Prism<br>1x Exalted Orb<br>2x Greater Iron Rune<br>5x Orb of Annulment"))).map(x => x.qty + '×' + x.item.n).join(' | ')); console.log('OCR atlas', c.Atlas.matchNode(await c.Scan.readAround(await page('Sacred Reservoir<br>Zahmir, the Blade Sovereign')))?.name);
    c.S.language = 'pt'; c.applyLang(); await wait(1500); c.showHome('ajustes'); await shot(c.homeWin, 'pt-ajustes'); c.showHome('busca'); await wait(500); await shot(c.homeWin, 'pt-busca'); c.openItem(item('rare-amulet-melee'), 'quick'); c.showPopup(); await wait(1500); await shot(c.popup, 'pt-pop');
  } catch (e) { console.log('FALHA', e); } c.app.exit(0);
};
