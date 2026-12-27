'use strict';
// Recompensas dos Vestígios (Remnants) da Expedition: as combinações de runas e a leitura da lista do jogo.
const G = require('./gamedata');
const { fold } = require('./fold'), D = require('../data/runeshapes.json');
const plain = n => n.replace(/ \((?:Level|Nível) \d+\)$/, ''), lvOf = n => +(/\((?:Level|Nível) (\d+)\)$/.exec(n)?.[1] || 0);
/** Nome da classe nos dados. */
const KIND = { Jewellery: 'Amulet', Sword: 'One Hand Sword', Quarterstaff: 'Warstaff' };
/** Recompensas que não são um item dos dados: a imagem oficial delas ou a de algo do mesmo tipo. */
const ART = { "Olroth's Boon": 1, "Vorana's Boon": 2, "Uhtred's Boon": 3, "Medved's Boon": 4, "Krillson's Bay Key": 'key-gold', 'Very Rare Unique item': 'mystery-unique', 'Rare Unique Item': 'mystery-unique', '5x Random Currency': 'mystery' };
function itemOf(n, p) {
  const it = G.find(n, ['I']) || G.find(plain(n), ['G', 'I']); if (it) return { it, x: it.n === n && it.x ? it.x : null, icon: G.iconUrl(it), c: it.c };
  if (n === 'Verisium Pile') { const v = G.find('Verisium', ['I']); return { it: null, x: null, icon: v && G.iconUrl(v), c: 'Currency' }; }
  const flux = /^Thaumaturgic Flux/.test(n) && G.find('Thaumaturgic Flux (Level 8)', ['I']); if (flux) return { it: null, x: null, icon: G.iconUrl(flux), c: flux.c };
  const a = ART[n], c = /^Unique /.test(n) ? KIND[n.slice(7)] || n.slice(7) : 'Currency'; return { it: null, x: null, icon: a ? G.artUrl(typeof a === 'number' ? `boon-${a}` : a) : G.classIcon(c), c };
}
let list, idx;
/** As combinações: nome, quantidade, nível da área e runas, na ordem do jogo. */
const combos = () => (list ??= D.combos.map(([n, p, qty, from, to, runes], i) => ({ i, n, p, qty, from, to, runes, ...itemOf(n, p) })));
/** Um item por nome, com todas as quantidades em que ele aparece. */
function rewards() {
  if (idx) return idx; const m = new Map(); for (const c of combos()) { const o = m.get(c.n); if (o) o.qtys.add(c.qty); else m.set(c.n, { ...c, lv: lvOf(c.n), qtys: new Set([c.qty]), keys: [...new Set([fold(plain(c.n)), fold(plain(c.p))])] }); }
  return (idx = [...m.values()]);
}
/** Trecho de `t` mais parecido com `k`: quantas letras diferem e onde termina. */
function near(k, t) { let a = new Array(t.length + 1).fill(0); for (let i = 1; i <= k.length; i++) { const b = [i]; for (let j = 1; j <= t.length; j++) b[j] = Math.min(a[j - 1] + (k[i - 1] === t[j - 1] ? 0 : 1), a[j] + 1, b[j - 1] + 1); a = b; } let e = 0; for (let j = 1; j < a.length; j++) if (a[j] < a[e]) e = j; return { d: a[e], end: e }; }
const TIER = /\b(greater|perfect|lesser|ancient|maior|perfeito|perfeita|menor|antiga)\b/, LV = /\b(?:skill |habilidade )?(?:[l1i]e[vy]e?[l1i]?|n[i1l]ve[l1i]?)\s*([0-9oilsz]{1,2})\b/, num = s => +s.replace(/o/g, '0').replace(/[il]/g, '1').replace(/s/g, '5').replace(/z/g, '2');
/** Linha lida da lista do jogo -> recompensa. Só aceita as que existem, então os símbolos das runas lidos como letras não atrapalham. */
function matchReward(text) {
  const t0 = fold(text).replace(/[()]/g, ' ').replace(/\s+/g, ' '), l = LV.exec(t0), lv = l ? num(l[1]) : 0, t = ` ${(l ? t0.replace(l[0], ' ') : t0).replace(/\s+/g, ' ').trim()} `; let best = null, tie = false;
  for (const r of rewards()) { if (r.lv !== lv) continue; for (const k0 of r.keys) { const k = ` ${k0} `, { d, end } = near(k, t); if (d > k0.length * 0.15) continue; const s = k0.length - 2.2 * d; if (!best || s > best.s) { tie = false; best = { r, s, d, end, k }; } else if (s === best.s && best.r !== r) tie = true; } }
  if (!best || tie) return null; const at = Math.max(0, best.end - best.k.length), rest = t.slice(0, at) + ' ' + t.slice(best.end); if (TIER.test(rest)) return null; // um tipo que não está na tabela não pode virar o comum
  // a quantidade é fixa em cada combinação; o número lido só escolhe entre as que existem
  const { r } = best, q = +(/(\d{1,2})\s*x\s*$/.exec(t.slice(0, at + 1))?.[1] || 0), sure = r.qtys.size === 1 || r.qtys.has(q); return { ...r, qty: r.qtys.has(q) ? q : Math.min(...r.qtys), sure, score: 1 - best.d / best.k.length };
}
module.exports = { combos, matchReward, runes: D.runes };
