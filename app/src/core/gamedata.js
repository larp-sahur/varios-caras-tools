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
const iconUrl = it => (it && it.i ? ICON + it.i : null);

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

module.exports = { items, stats, strings, byName, byTag, byExchange, find, statByRef, matchers, norm, iconUrl, idToStat };
