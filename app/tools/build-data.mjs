// Gera src/data/*.json a partir dos dados abertos (MIT) do Exiled Exchange 2 / Price of Exile.
import fs from 'fs';
const [,, EE2, POE] = process.argv;
const rd = f => fs.readFileSync(f, 'utf8').trim().split('\n').map(l => JSON.parse(l));
const P = POE + '/games/poe2/public/data';
const en = rd(P + '/en/items.ndjson'), pt = rd(EE2 + '/renderer/public/data/pt/items.ndjson');
const ptName = new Map(pt.map(x => [x.namespace + '|' + x.refName, x.name]));
const ex = JSON.parse(fs.readFileSync(P + '/exchange-ids.json'));
const exBy = {}; for (const [id, n] of Object.entries(ex)) (exBy[n] ??= []).push(id);
const seen = new Set(), items = [];
for (const x of en) {
  const k = x.namespace + '|' + x.refName + '|' + (x.unique?.base || '');
  if (seen.has(k) || /DNT|UNUSED/.test(x.refName)) continue; seen.add(k);
  const o = { n: x.refName, s: x.namespace === 'UNIQUE' ? 'U' : x.namespace === 'GEM' ? 'G' : 'I', c: x.craftable?.category };
  const p = ptName.get(x.namespace + '|' + x.refName); if (p && p !== x.refName) o.p = p;
  if (x.tradeTag) o.t = x.tradeTag;
  if (x.unique) o.b = x.unique.base;
  if (x.icon?.startsWith('http')) o.i = x.icon.replace('https://web.poecdn.com/gen/image/', '');
  if (exBy[x.refName]) o.x = exBy[x.refName];
  if (x.w > 1 || x.h > 1) { o.w = x.w; o.h = x.h; }
  items.push(o);
}
const sen = rd(P + '/en/stats.ndjson'), spt = rd(EE2 + '/renderer/public/data/pt/stats.ndjson');
const ptS = new Map(spt.map(x => [x.ref, x.matchers]));
const m = a => a.map(q => { const o = { s: q.string.replace(/ +\n/g, '\n').trim() }; if (q.negate) o.g = 1; if (q.value !== undefined) o.v = q.value; return o; });
const stats = sen.map(x => {
  const o = { r: x.ref, b: x.better, m: m(x.matchers), t: x.trade?.ids || {} };
  if (x.trade?.inverted) o.inv = 1; if (x.trade?.option) o.opt = 1; if (x.dp) o.dp = 1;
  const p = ptS.get(x.ref); if (p) o.p = m(p); return o;
});
const strings = {};
for (const l of ['en', 'pt']) {
  const src = (l === 'en' ? P + '/en' : EE2 + '/renderer/public/data/pt') + '/client_strings.js';
  const mod = (await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(src)).toString('base64'))).default;
  strings[l] = Object.fromEntries(Object.entries(mod).map(([k, v]) => [k, v instanceof RegExp ? { re: v.source } : v]));
}
fs.writeFileSync('src/data/items.json', JSON.stringify(items));
fs.writeFileSync('src/data/stats.json', JSON.stringify(stats));
fs.writeFileSync('src/data/strings.json', JSON.stringify(strings));
console.log(items.length, 'itens', stats.length, 'mods', items.filter(x => x.p).length, 'nomes pt');
