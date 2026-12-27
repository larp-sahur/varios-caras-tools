'use strict';
// Busca do jogo (Ctrl+F no baú, no vendedor e nas árvores). Regras que o jogo entende: cada termo entre aspas, espaço entre aspas = E, | = OU, ! no começo = sem isso; ponto, \d, [conjuntos] e parênteses valem.
// Nada além disso é usado (nem ^ e $, que não estão confirmados). Os modificadores vêm de data/regex.json, com o texto do jogo em inglês e português.
const D = require('../data/regex.json'), STR = require('../data/strings.json');
const MAX = 250, CATS = ['way', 'tablet', 'relic', 'gear'];
const L = l => (l === 'pt' ? 1 : 0);
/** Propriedades do alto do mapa: [chave, nome em data/strings.json, texto em inglês]. */
const lab = (k, l) => (STR[l][k] || '').trim();
const PROPS = [['rarity', 'WAYSTONE_RARITY', 'Item Rarity:'], ['pack', 'WAYSTONE_PACK_SIZE', 'Pack Size:'], ['mrarity', 'WAYSTONE_MONSTER_RARITY', 'Monster Rarity:'], ['eff', 'WAYSTONE_EFFECTIVENESS', 'Monster Effectiveness:'], ['drop', 'WAYSTONE_DROP_CHANCE', 'Waystone Drop Chance:']];
const propLine = (p, l) => { const s = l === 'pt' ? lab(p[1], 'pt') : p[2]; return s ? s + ' +#%' : ''; };
const FIXED = {
  en: { way: ['Waystone (Tier #)', 'Revives Available: #', 'Monster Level: #', 'Magic Monsters: +#%', 'Rare Monsters: +#%', 'Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.'], tablet: ['# uses remaining', 'Adds a Mirror of Delirium to a Map', 'Can be used in a personal Map Device to add modifiers to a Map.'], relic: [], gear: ['Quality: +#%', 'Armour: #', 'Evasion Rating: #', 'Energy Shield: #', 'Physical Damage: #-#', 'Critical Hit Chance: #%', 'Attacks per Second: #', 'Requires: Level #, # Str, # Dex, # Int', 'Requires: Level #', 'Limited to: #', 'Sockets: S S'] },
  pt: { way: ['Pedra-guia (Nível #)', 'Renascimentos Disponíveis: #', 'Nível dos Monstros: #', 'Monstros Mágicos: +#%', 'Monstros Raros: +#%'], tablet: ['Restam # utilizações'], relic: [], gear: ['QUALITY', 'ARMOUR', 'EVASION', 'ENERGY_SHIELD', 'PHYSICAL_DAMAGE', 'CRIT_CHANCE', 'ATTACK_SPEED', 'REQUIRES'].map(k => lab(k, 'pt') + ' #') },
};
const COMMON = { en: ['Rarity: Rare', 'Rarity: Magic', 'Rarity: Normal', 'Item Level: #', 'Corrupted', 'Note: ~b/o # exalted'], pt: ['Raridade: Raro', 'Raridade: Mágico', 'Raridade: Normal', 'Nível do Item: #', 'Corrompido', 'Nota: ~b/o # exalted'] };
const memo = new Map(); const once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
/** Tudo o que pode aparecer num item da categoria, uma frase por posição, em minúsculas e com um número no lugar do #. */
const corpus = (cat, l) => once(`c|${cat}|${l}`, () => { const i = L(l), c = D[cat]; return [...new Set([...c.mods.map(m => m[i]), ...c.extra.map(e => e[i]), ...(c.types || []).map(t => t[i]), ...(cat === 'way' ? PROPS.map(p => propLine(p, l)) : []), ...FIXED[l][cat], ...COMMON[l]].filter(Boolean))]; });
const flat = s => s.toLowerCase().replace(/#/g, '55');
/** Acentos e sinais viram ponto: a busca acha a frase com qualquer teclado e nada precisa de barra. */
const dot = s => s.replace(/[^a-z0-9 ,%':-]/g, '.');
const others = (cat, l, line) => once(`o|${cat}|${l}|${line}`, () => corpus(cat, l).filter(x => x !== line));
const low = new Map(), flatOf = x => { let v = low.get(x); if (v === undefined) low.set(x, v = flat(x)); return v; };
/** Frases da lista que o termo também acha; para de procurar quando já passou de `most`. */
const hits = (re, list, most = Infinity) => { const r = new RegExp(re), out = []; for (const x of list) if (r.test(flatOf(x)) && out.push(x) > most) break; return out; };

/** Número maior ou igual a `min`. Serve no meio de um número maior, que também é maior que o mínimo. `hi`: o maior valor que o modificador costuma ter. */
function atLeast(min, hi = 999) {
  const s = String(min), n = s.length, set = (a, b = 9) => (a === 0 && b === 9 ? '\\d' : a === b ? String(a) : b - a === 1 ? `[${a}${b}]` : `[${a}-${b}]`), out = [];
  for (let i = n - 1; i >= 0; i--) { const d = +s[i] + (i === n - 1 ? 0 : 1); if (d > 9) continue; out.push(s.slice(0, i) + set(d) + '\\d'.repeat(n - 1 - i)); }
  // 20 = 2\d|[3-9]\d: junta quando o resto é todo zero
  const z = /^(\d)(0+)$/.exec(s); const list = z ? [set(+z[1]) + '\\d'.repeat(n - 1)] : out; if (Math.max(hi * 1.5, min) >= 10 ** n) list.push('\\d'.repeat(n + 1)); return list.length > 1 ? `(${list.join('|')})` : list[0];
}
/** Um inteiro entre a e b (0 a 19), com o que vem depois do número já fechado por quem chama. */
function between(a, b) { const c = (x, y) => (x === y ? String(x) : y - x === 1 ? `[${x}${y}]` : `[${x}-${y}]`), l = []; if (a <= 9) l.push(c(a, Math.min(b, 9))); if (b >= 10) l.push('1' + c(Math.max(a, 10) - 10, b - 10)); return l.length > 1 ? `(${l.join('|')})` : l[0]; }

const MINLEN = 5;
/** Pedaços de um texto, do mais curto ao mais longo; entre iguais, primeiro os que começam em palavra. */
function pieces(seg, max = 26) { const s = dot(seg.toLowerCase()), out = []; for (let n = MINLEN; n <= Math.min(max, s.length); n++) { const a = []; for (let i = 0; i + n <= s.length; i++) { const p = s.slice(i, i + n); if (p[0] === ' ' || p[n - 1] === ' ' || p[0] === '.' || p[n - 1] === '.' || p.replace(/[^a-z]/g, '').length < 5) continue; a.push([i === 0 || s[i - 1] === ' ' ? 0 : 1, p]); } a.sort((x, y) => x[0] - y[0]); out.push(...a.map(x => x[1])); } return out; }
/** Dois pedaços na mesma linha, para frases que só mudam em lugares separados. */
function pairs(seg) { const s = dot(seg.toLowerCase()), w = [...s.matchAll(/[^ ]+/g)].map(m => m.index), out = []; for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) for (const [a, b] of [[4, 5], [6, 7], [9, 10]]) { const x = s.slice(w[i], Math.min(w[i] + a, w[j])).trim(), y = s.slice(w[j], w[j] + b).trim(); if (x.length > 2 && y.length > 2) out.push(x + '.*' + y); } return out.sort((a, b) => a.length - b.length); }
/** O menor termo que acha `line` e mais nada. Quando não dá, o que confunde menos, com a lista do que também acende. */
function term(cat, l, line, min = 0, hi = 0) {
  return once(`t|${cat}|${l}|${line}|${min}|${hi}`, () => {
    const O = others(cat, l, line), k = line.indexOf('#'), num = min > 0 && k >= 0 && line.indexOf('#', k + 1) < 0; let best = null;
    const look = (list, wrap, show) => { for (const p of list) { const probe = wrap(p), h = hits(probe, O, best ? best.also.length : Infinity); if (!best || h.length < best.also.length) best = { re: show(p), also: h }; if (!h.length) return true; } return false; };
    if (!num) { const segs = line.split('#'), all = segs.flatMap(s => pieces(s)).sort((a, b) => a.length - b.length), id = x => x; if (!all.length) all.push(segs.map(s => dot(s.toLowerCase().trim())).sort((a, b) => b.length - a.length)[0]); if (look(all, id, id)) return best; look(pairs(line.replace(/#/g, '')).filter(p => new RegExp(p).test(flat(line))), id, id); return best; }
    const A = line.slice(0, k), B = line.slice(k + 1), N = atLeast(min, hi), sep = B ? dot(B[0]) : '', rest = B.slice(1), done = [];
    if (rest.trim().length > 2) { best = null; if (look([...pieces(rest), ...pairs(rest)], p => `\\d${sep}.*${p}`, p => `${N}${sep}.*${p}`)) return best; done.push(best); }
    if (A.trim().length > 2) { best = null; if (look([...pieces(A), ...pairs(A)], p => `${p}.*\\d${sep}`, p => `${p}.*${N}${sep}`)) return best; done.push(best); }
    return done.filter(Boolean).sort((a, b) => a.also.length - b.also.length)[0] || { re: N + sep, also: [] };
  });
}
const words = s => String(s || '').split(',').map(x => x.replace(/["\r\n]/g, '').trim()).filter(Boolean).slice(0, 20);
const int = (v, a, b) => { const n = Math.round(+v); return v === '' || v == null || !isFinite(n) ? null : Math.min(b, Math.max(a, n)); };

/** Estado da tela -> { text, len, max, also: [[modificador, [outras frases que também acendem]]] }. */
function build(s) {
  const cat = CATS.includes(s?.cat) ? s.cat : 'way', l = s?.lang === 'pt' ? 'pt' : 'en', i = L(l), c = D[cat], groups = [], also = [], by = new Map(c.mods.map(m => [m[0], m]));
  const mod = x => { const m = by.get(x.t); if (!m) return null; const v = int(x.min, 0, 9999), t = term(cat, l, m[i], m[4] && v ? v : 0, m[4]); if (t.also.length) also.push([m[i], t.also.slice(0, 3)]); return t.re; };
  const uniq = a => [...new Set(a.filter(Boolean))], or = a => { if (a.length) groups.push(a.join('|')); };
  const R = { en: { normal: 'normal', magic: 'magic', rare: 'rare', unique: 'unique' }, pt: { normal: 'normal', magic: 'm.gico', rare: 'raro', unique: '.nico' } }[l], rar = ['normal', 'magic', 'rare', 'unique'].filter(r => s.rarity?.includes(r)).map(r => R[r]);
  if (rar.length) groups.push((l === 'pt' ? 'raridade: ' : 'rarity: ') + (rar.length > 1 ? `(${rar.join('|')})` : rar[0]));
  if (cat === 'way') {
    const a = int(s.tierMin, 1, 16), b = int(s.tierMax, 1, 16); if (a || b) { const x = a || 1, y = b || 16; if (!(x === 1 && y === 16)) groups.push((l === 'pt' ? 'vel ' : 'tier ') + between(Math.min(x, y), Math.max(x, y)) + '\\)'); }
    const r = int(s.revMin, 0, 6), q = int(s.revMax, 0, 6); if (r != null || q != null) { const x = r ?? 0, y = q ?? 9; groups.push((l === 'pt' ? 'veis: ' : 'available: ') + between(Math.min(x, y), Math.max(x, y))); }
    for (const p of PROPS) { const v = int(s.props?.[p[0]], 0, 999), line = propLine(p, l); if (v && line) groups.push(term(cat, l, line, v, 200).re); }
  }
  if (cat === 'tablet') { or(uniq((c.types || []).filter(t => s.types?.includes(t[0])).map(t => { const n = dot(t[i].toLowerCase()); return l === 'pt' ? n : n.replace(/ tablet$/, '.*tablet'); }))); const u = int(s.uses, 0, 99); if (u) groups.push(l === 'pt' ? `resta.* ${atLeast(u, 20)} utiliz` : `${atLeast(u, 20)} uses? rem`); }
  const want = uniq((s.want || []).map(mod)); if (s.all) groups.push(...want); else or(want); or(words(s.inc));
  const no = uniq([...(s.avoid || []).map(mod), ...words(s.exc)]);
  if (s.corr === 'yes') groups.push(l === 'pt' ? 'corrompido' : 'corrupted'); if (s.corr === 'no') no.unshift(l === 'pt' ? 'corrompido' : 'corrupted');
  if (no.length) groups.push('!' + no.join('|')); const text = groups.map(g => `"${g}"`).join(' '); return { text, len: text.length, max: MAX, also };
}
/** O jogo, simulado: usado nos testes para conferir a busca contra o texto de um item. */
function match(text, item) { const lines = item.toLowerCase().split('\n'); return [...text.matchAll(/"([^"]*)"/g)].every(([, g]) => { const no = g[0] === '!', r = new RegExp((no ? g.slice(1) : g).toLowerCase()); return lines.some(x => r.test(x)) !== no; }); }
/** Os mais procurados aparecem primeiro na lista de equipamentos; o resto vem na ordem dos dados, do que mais tipos de item podem ter ao que menos podem. */
const FIRST = ['#% increased Movement Speed', '+# to maximum Life', '+# to maximum Energy Shield', '+#% to Fire Resistance', '+#% to Cold Resistance', '+#% to Lightning Resistance', '+#% to Chaos Resistance', '+#% to all Elemental Resistances', '+# to Spirit', '#% increased Rarity of Items found', '+# to Strength', '+# to Dexterity', '+# to Intelligence', '+# to all Attributes', '#% increased Attack Speed', '#% increased Cast Speed', '#% increased Physical Damage', '#% increased Spell Damage', '#% increased Critical Hit Chance', '+# to maximum Mana'];
const rank = m => { const i = FIRST.indexOf(m[0]); return i < 0 ? 99 : i; };
/** O que a tela mostra de uma categoria. */
const view = (cat, l) => { const i = L(l), c = D[cat]; return { cat, mods: (cat === 'gear' ? [...c.mods].sort((a, b) => rank(a) - rank(b)) : c.mods).map(m => ({ t: m[0], n: m[i], g: m[2], lo: m[3], hi: m[4], c: m[5] })), types: (c.types || []).map(t => [t[0], t[i]]), classes: (c.classes || []).map(t => t[i]), props: cat === 'way' ? PROPS.map(p => [p[0], propLine(p, l).replace(/: \+#%$/, '')]).filter(p => p[1]) : [] }; };
module.exports = { build, match, view, term, atLeast, between, corpus, CATS, MAX, D };
