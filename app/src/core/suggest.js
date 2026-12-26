'use strict';
// Sugestões de nome: cada item uma vez só, com a base embaixo, como no jogo. Os dados trazem um único uma vez por base, contando as versões Runeforged e Runemastered.
const G = require('./gamedata'), C = require('./craft'), INFO = require('../data/info.json');
const FORGED = /^Rune(master|forg)ed /, plain = b => (b || '').replace(FORGED, '');
/** Únicos com o mesmo nome e efeitos diferentes em cada base: são itens separados. */
const SPLIT = new Set(['Grand Spectrum']);
let UNI = null, NAMES = null;
const GEAR = new Set(['Body Armour', 'Helmet', 'Gloves', 'Boots', 'Shield', 'Buckler', 'Focus', 'Quiver', 'Warstaff', 'Staff', 'Wand', 'Sceptre', 'Bow', 'Crossbow', 'Spear', 'Flail', 'Dagger', 'Claw', 'Talisman', 'One Hand Sword', 'Two Hand Sword', 'One Hand Axe', 'Two Hand Axe', 'One Hand Mace', 'Two Hand Mace', 'Ring', 'Amulet', 'Belt']);
/** Base de equipamento que o jogo não tem mais ou ainda não tem: nem imagem nem dados de craft. O site recusa a busca por ela. */
const gone = i => i.s === 'I' && GEAR.has(i.c) && !C.BASE.has(plain(i.n)) && !G.iconUrl(i);
/** Os únicos por nome (vários trocaram de base: vale a de agora): { it: entrada que representa, bases: bases atuais, many: aparece em mais de uma base }. */
function uniques() {
  if (UNI) return UNI; UNI = new Map(); const by = new Map();
  for (const i of G.items) if (i.s === 'U' && i.n !== 'INCOMPLETE') { const k = i.n + (SPLIT.has(i.n) ? '|' + i.b : ''); (by.get(k) || by.set(k, []).get(k)).push(i); }
  for (const [k, l] of by) { const cur = l.filter(i => C.BASE.has(plain(i.b))), ok = cur.length ? cur : l, it = l.find(i => i.b && i.b === INFO.uq[i.n]?.[0]) || ok.find(i => !FORGED.test(i.b || '')) || ok[0]; UNI.set(k, { it, bases: [...new Set(ok.map(i => plain(i.b)).filter(Boolean))], many: l.length > 1 }); }
  return UNI;
}
const uniqueOf = i => uniques().get(i.n + (SPLIT.has(i.n) ? '|' + i.b : ''));
/** Busca pelo nome, em inglês ou português: primeiro o que começa com o texto. */
function suggest(q, max = 12) {
  q = q.toLowerCase().trim(); if (q.length < 2) return []; const r = [], seen = new Set();
  for (const [i, a, b] of (NAMES ??= G.items.map(i => [i, i.n.toLowerCase(), (i.p || '').toLowerCase()]))) {
    const s = a.startsWith(q) || b.startsWith(q) ? 0 : a.includes(q) || b.includes(q) ? 1 : -1; if (s < 0) continue; // o nome primeiro: é o teste mais barato
    const u = i.s === 'U' ? uniqueOf(i) : null; if (i.s === 'U' && !u) continue; if (gone(i)) continue; const k = i.s + '|' + i.n + '|' + (u ? u.it.b : ''); if (seen.has(k)) continue;
    seen.add(k); r.push([s, i.n.length, { it: u ? u.it : i, bases: u ? u.bases : [], many: !!u?.many }]);
  }
  return r.sort((x, y) => x[0] - y[0] || x[1] - y[1]).slice(0, max).map(x => x[2]);
}
module.exports = { suggest, uniqueOf };
