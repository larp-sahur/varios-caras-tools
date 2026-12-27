'use strict';
const path = require('path');
const D = path.join(__dirname, '..', 'data');
const items = require(path.join(D, 'items.json'));
const stats = require(path.join(D, 'stats.json'));
const rawStrings = require(path.join(D, 'strings.json'));

const strings = {};
for (const l of Object.keys(rawStrings)) {
  strings[l] = {};
  for (const [k, v] of Object.entries(rawStrings[l])) strings[l][k] = v && v.re ? new RegExp(v.re) : v;
}
const ICON = 'https://web.poecdn.com/gen/image/';
for (const i of items) if (/^https?:/.test(i.i || '')) i.i = null; // sem imagem no servidor oficial: usa o ícone desenhado
// sem ícone nos dados: o da versão comum (runeforge não muda a arte), a imagem que vem com o app ou a que o site de trade já mostrou
const ART = require('../data/art.json'), FORGED = /^(Runeforged|Runemastered) /, withIcon = new Map(), seen = new Map(); const plainArt = new Set(items.filter(i => i.s === 'I' && i.i).map(i => i.i)); for (const i of items) if (i.s === 'U' && ART['U|' + i.n] && plainArt.has(i.i)) i.i = null; /* único que veio com a imagem da base */ for (const i of items) if (i.b && ART[i.s + '|' + i.n + '|' + i.b]) i.i = null; /* mesmo nome, imagem diferente em cada base */ for (const i of items) if (i.i && !withIcon.has(i.s + '|' + i.n)) withIcon.set(i.s + '|' + i.n, i.i);
const artUrl = v => (!v ? null : v[0] === '@' ? 'https://cdn.poe2db.tw/image/' + v.slice(1) : `../data/art/${v}.webp`), skillIcon = n => artUrl(ART['S|' + n]);
/** Imagem de equipamento que não vem do servidor oficial: arquivo do app ou caminho '@…' no poe2db. */
const byBase = it => (it.b && ART[it.s + '|' + it.n + '|' + it.b]) || null, artOf = it => byBase(it) || (it.i || it.s === 'G' || FORGED.test(it.n) || FORGED.test(it.b || '') || withIcon.has(it.s + '|' + it.n) ? null : ART[it.s + '|' + it.n] || null);
const ownIcon = it => { if (!it) return null; if (it.i) return ICON + it.i; if (byBase(it)) return artUrl(byBase(it)); const k = it.s + '|' + it.n.replace(FORGED, ''), o = withIcon.get(k); return o ? ICON + o : seen.get(k) || artUrl(ART[k]) || null; };
/** A imagem do item ou, se ele não tem uma, a de um item da mesma classe. */
const iconUrl = it => it ? ownIcon(it) || classIcon(it.c) : null;
/** Imagem oficial de um item comum da mesma classe, para o que ainda não tem a sua. */
const kinds = new Map(), classIcon = c => { if (!kinds.has(c)) { const i = items.find(x => x.i && x.s === 'I' && x.c === c && !FORGED.test(x.n)); kinds.set(c, i ? ICON + i.i : null); } return kinds.get(c); };
/** Guarda o ícone oficial de um anúncio que apareceu numa busca, se ainda não temos. Devolve true se é novo. */
function learnIcon(name, base, rarity, url) { if (!/^https:\/\/web\.poecdn\.com\//.test(url || '')) return false; const u = rarity === 'unique', n = String((u ? name : base) || '').replace(FORGED, ''), it = n && (byName.en.get(n) || []).find(i => (i.s === 'U') === u), k = it && it.s + '|' + n; if (!k || it.i || seen.has(k) || withIcon.has(k) || (ART[k] && ART[k][0] !== '@')) return false; seen.set(k, url); return true; }
const icons = { dump: () => [...seen], load: l => { for (const [k, u] of l || []) if (/^https:\/\/web\.poecdn\.com\//.test(u)) seen.set(k, u); } };

const byName = { en: new Map(), pt: new Map() };
const byTag = new Map(), byExchange = new Map();
for (const it of items) {
  for (const l of ['en', 'pt']) {
    const n = (l === 'pt' && it.p) || it.n;
    if (!byName[l].has(n)) byName[l].set(n, []);
    byName[l].get(n).push(it);
  }
  if (it.t && !byTag.has(it.t)) byTag.set(it.t, it);
  if (it.x) for (const x of it.x) byExchange.set(x, it);
}
const find = (name, kind, lang = 'en') => (byName[lang].get(name) || byName.en.get(name) || []).find(i => !kind || kind.includes(i.s));

const statByRef = new Map(stats.map(s => [s.r, s]));
const matchers = { en: new Map(), pt: new Map() };
const norm = s => s.replace(/\+(?=#)/g, '').replace(/\s*\n\s*/g, '\n').replace(/[ \t]+/g, ' ').trim();
for (const st of stats) {
  for (const l of ['en', 'pt']) for (const m of (l === 'pt' && st.p) || st.m) {
    const k = norm(m.s);
    // "Allocates X" / "+N to Level of all X": a versão com opção tem prioridade
    if (!matchers[l].has(k) || m.v !== undefined) matchers[l].set(k, { st, m });
  }
}
const idToStat = new Map();
for (const st of stats) for (const ids of Object.values(st.t)) for (const id of ids) if (!idToStat.has(id)) idToStat.set(id, st);

module.exports = { items, stats, strings, byName, byTag, byExchange, find, statByRef, matchers, norm, iconUrl, ownIcon, artUrl, classIcon, artOf, skillIcon, learnIcon, icons, idToStat };
