'use strict';
// Comparação de itens: a parte que a aba Market search e o popup sobre o jogo têm em comum.
/** Textos dos atributos do site, quando a lista já foi baixada. */
let STX = null;
const cleanT = t => t.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1');
const numsOf = t => (cleanT(t).match(/[+-]?\d+(?:\.\d+)?/g) || []).map(Number);
/** Os números que rolam, sem os fixos do texto ("com pelo menos 200 de Destreza"), quando o modelo do site diz quais são. */
function rollsOf(text, t) { const n = numsOf(text), k = (t.match(/#/g) || []).length; if (!k || k >= n.length) return n; const m = cleanT(text).match(new RegExp('^' + t.replace(/^[+-]/, '').split('#').map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([+-]?\\d+(?:\\.\\d+)?)').replace(/\bincreased\b/g, '(?:increased|reduced)').replace(/\bmore\b/g, '(?:more|less)') + '$', 'i')); return m ? m.slice(1).map(Number) : n; }
/** Valor de uma linha com o sinal do site: "10% reduced" conta como -10 num atributo que o site chama de "increased". */
function lineVal(m) { const t = STX?.get(m.id)?.[1] || '', n = rollsOf(m.text, t); if (!n.length) return 1; const v = n.reduce((a, b) => a + b, 0) / n.length; return (/\breduced\b/.test(m.text) && /\bincreased\b/.test(t)) || (/\bless\b/.test(m.text) && /\bmore\b/.test(t)) ? -v : v; }
/** Chave de uma linha pelo texto: serve para anúncios e para itens importados, que não têm o id do site. */
const txtKey = m => (['rune', 'enchant', 'implicit'].includes(m.type) ? (m.type === 'implicit' ? 'i' : 'r') : 'm') + ':' + cleanT(m.text).replace(/[+-]?\d+(?:\.\d+)?/g, '#').toLowerCase();
/** "+13.6 Hit DPS (+15.0%)" do motor em partes. */
const gaLine = t => { const m = t.match(/^((?:\^x[0-9A-Fa-f]{6}|\^\d)*)([+-][\d.,]+%?) (.+?)(?: \(([+-][\d.,]+%)\))?$/); return m && { good: /33FF77/i.test(m[1]) ? 1 : /DD0022/i.test(m[1]) ? -1 : 0, v: m[2], k: m[3].replace(/\^x[0-9A-Fa-f]{6}|\^\d/g, ''), p: m[4] || '' }; };
/** Linhas da comparação: [{ l: rótulo, tag, c: [{ t, v } | null por item], low }]. */
function cmpRows(list) {
  const rows = [], by = new Map(), at = (key, l, tag) => { if (!by.has(key)) { const r = { l, tag, c: list.map(() => null) }; by.set(key, r); rows.push(r); } return by.get(key); };
  const put = (key, l, i, t, v, tag) => { at(key, l, tag).c[i] = { t, v }; };
  list.forEach((l, i) => { if (l.ex) at('price', tr('Price')).low = true; if (l.ex) put('price', tr('Price'), i, null, l.ex); });
  for (const [k, n] of [['dps', tr('DPS')], ['pdps', tr('Physical')], ['edps', tr('Elemental')]]) list.forEach((l, i) => { if (l.card[k]) put(k, n, i, nf(l.card[k]), l.card[k]); });
  list.forEach((l, i) => { for (const p of l.card.props) { const lab = cleanT(p[0][0]).replace(/: $/, '').replace('Evasion Rating', 'Evasion'), t = p.slice(1).map(x => x[0]).join(''); if (!t || !/: $/.test(p[0][0])) continue; put('p' + lab, lab, i, t, p.length === 2 && /^[+\d.%]+$/.test(t) ? parseFloat(t.replace('+', '')) : null); } });
  list.forEach((l, i) => { if (l.ilvl) put('ilvl', tr('Item Level'), i, String(l.ilvl), l.ilvl); }); list.forEach((l, i) => { if (l.card.sockets) put('sock', tr('Sockets'), i, String(l.card.sockets), l.card.sockets); });
  const order = m => (['enchant', 'rune', 'implicit'].includes(m.type) ? 1 : 0);
  for (const pass of [0, 1]) list.forEach((l, i) => { for (const m of l.card.mods) { if (order(m) !== pass) continue; const f = 'm' + txtKey(m), old = by.get(f)?.c[i], n = numsOf(m.text), v = n.length ? lineVal(m) : null; const r = at(f, cleanT(m.text).replace(/[+-]?\d+(?:\.\d+)?/g, '#'), pass ? MODN[m.type] : null); r.mod = true; r.c[i] = old && v !== null ? { v: old.v + v, t: nf(old.v + v) } : { v, t: n.length ? (cleanT(m.text).match(/[+-]?\d+(?:\.\d+)?%?/g) || []).join(' - ') : '✓' }; } });
  for (const r of rows) { const v = r.c.filter(Boolean).map(x => x.v).filter(x => x !== null); if (!v.length) continue; const top = r.low ? Math.min(...v) : Math.max(...v); if (v.some(x => x !== top) || v.length < list.length) for (const x of r.c) if (x && x.v === top) x.best = true; }
  // o que mais itens têm em comum vem antes, dentro dos modificadores
  const cnt = r => r.c.filter(Boolean).length, mods = rows.filter(r => r.mod && !r.tag).sort((a, b) => cnt(b) - cnt(a)); return [...rows.filter(r => !r.mod), ...mods, ...rows.filter(r => r.mod && r.tag)];
}
const bdLab = s => String(s || '').replace(/Effective Hit Pool/g, tr('Effective health'));
const BDS = { 'Weapon 1': tr('Main hand'), 'Weapon 2': tr('Off hand'), 'Weapon 1 Swap': tr('Main hand') + ' II', 'Weapon 2 Swap': tr('Off hand') + ' II', Helmet: tr('Helmet'), 'Body Armour': tr('Body armour'), Gloves: tr('Gloves'), Boots: tr('Boots'), Amulet: tr('Amulet'), 'Ring 1': tr('Ring') + ' 1', 'Ring 2': tr('Ring') + ' 2', 'Ring 3': tr('Ring') + ' 3', Belt: tr('Belt') };
