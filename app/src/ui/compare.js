'use strict';
// Resultados da busca: clicar numa linha ordena por ela, Ctrl+clique a põe na busca, e a comparação de itens lado a lado.
let bSort = null, bCmp = [], bCmpOn = false, bNote = null, STX = null; const CMPMAX = 5;
const PROPK = { Armour: 'ar', Evasion: 'ev', 'Evasion Rating': 'ev', 'Energy Shield': 'es' };
const cleanT = t => t.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1');
const numsOf = t => (cleanT(t).match(/[+-]?\d+(?:\.\d+)?/g) || []).map(Number);
/** O mesmo atributo vindo de fontes diferentes (explícito, fraturado, profanado) é a mesma linha; runas, encantamentos e implícitos ficam à parte. */
const famOf = m => { const t = cleanT(m.text); if (!m.id) return m.type + ':' + t.replace(/[+-]?\d+(?:\.\d+)?/g, '#'); const i = m.id.indexOf('.'), p = m.id.slice(0, i); return (['explicit', 'fractured', 'desecrated', 'crafted'].includes(p) ? 'mod' : p) + (/^Bonded:/.test(t) ? '~' : '') + m.id.slice(i); };
/** Valor de uma linha com o sinal do site: "10% reduced" conta como -10 num atributo que o site chama de "increased". */
function lineVal(m) { const n = numsOf(m.text), t = STX?.get(m.id)?.[1] || ''; if (!n.length) return 1; const v = n.reduce((a, b) => a + b, 0) / n.length; return (/\breduced\b/.test(m.text) && /\bincreased\b/.test(t)) || (/\bless\b/.test(m.text) && /\bmore\b/.test(t)) ? -v : v; }
/** Valor do anúncio na linha escolhida; null quando o item não tem. */
function sortVal(l, s) { if (s.fam) { const m = l.card.mods.filter(x => famOf(x) === s.fam); return m.length ? m.reduce((a, x) => a + lineVal(x), 0) : null; } const v = s.key === 'ilvl' ? l.ilvl : l.card[s.key] || l.ext?.[s.key]; return v || null; }
function sortRows(rows, s) { if (!s) return rows; return rows.map(l => [l, sortVal(l, s)]).sort((a, b) => (a[1] === null) - (b[1] === null) || (s.dir === 'desc' ? b[1] - a[1] : a[1] - b[1])).map(x => x[0]); }
const statTexts = async () => { if (!STX) try { STX = new Map((await statList()).map(x => [x[0], x])); } catch { /* sem a lista, vale o texto da linha */ } };
const inSearch = id => B.groups.filter(g => g.type !== 'not').flatMap(g => g.stats).find(s => (s.id ? [s.id] : s.types?.[s.type] || []).includes(id));
/** Id que já está na busca para esta linha, mesmo que o item a tenha por outra fonte. */
const searchId = s => (inSearch(s.id) ? s.id : ['explicit', 'fractured', 'desecrated', 'crafted'].map(p => p + s.id.slice(s.id.indexOf('.'))).find(x => s.fam.startsWith('mod.') && inSearch(x)) || s.id);
function putStat(s, min) {
  const id = searchId(s); let f = inSearch(id);
  if (!f) { const x = STX?.get(id); let g = B.groups.find(y => y.type === 'and'); if (!g) B.groups.push(g = { type: 'and', stats: [] }); f = { on: true, id, text: x ? (PTL && x[2]) || x[1] : s.label.replace(/[+-]?\d+(?:\.\d+)?/g, '#'), type: x?.[3].id || id.split('.')[0], label: x?.[3].label || id.split('.')[0] }; g.stats.push(f); }
  f.on = true; if (min !== undefined) f.min = String(min); openG.add('stats'); return id;
}
/** Clique numa linha: maior primeiro, depois menor primeiro, depois a ordem original. */
async function lineClick(s, e) {
  if (getSelection()?.toString()) return; await statTexts();
  if (e.ctrlKey || e.metaKey) {
    const v = Math.round((s.fam ? lineVal(s.m) : s.v) * 100) / 100, has = s.fam ? numsOf(s.m.text).length > 0 : true;
    if (s.fam) { if (!s.id) return; putStat(s, has ? v : undefined); } else { const g = FL.find(x => x.filters.some(f => f.id === s.key)); if (!g) return; cell(g.id, s.key).min = String(v); openG.add(g.id); }
    bNote = has ? tr('Added to your search: {0}, at least {1}', s.fam ? s.label.replace(/[+-]?\d+(?:\.\d+)?/g, '#') : s.label, nf(v)) : tr('Added to your search: {0}', s.label); return drawBusca();
  }
  const same = bSort && bSort.key === s.key; bSort = !same ? { ...s, dir: 'desc' } : bSort.dir === 'desc' ? { ...bSort, dir: 'asc' } : null; bNote = null; drawBusca(); $('#br').scrollTop = 0;
}
/** Busca no site inteiro com a linha como ordem. O site só ordena por atributo que esteja na busca, então ele entra nela. */
function sortAll() { const s = bSort; let k = s.key; if (s.fam) k = 'stat.' + putStat(s); B.sort = { [k]: s.dir }; B.sortText = s.label.replace(/[+-]?\d+(?:\.\d+)?/g, '#'); doB(); }
/** Ordem por atributo que saiu da busca não vale mais: volta ao preço. */
function fixSort() { const k = Object.keys(B.sort)[0]; if (k.startsWith('stat.') && !inSearch(k.slice(5))?.on) { B.sort = { price: 'asc' }; delete B.sortText; } }
/** Atributos de uma linha clicável do cartão. */
const lineAttr = s => ({ class: 'ln' + (bSort && bSort.key === s.key ? ' srt ' + bSort.dir : ''), role: 'button', tabindex: 0, onclick: e => lineClick(s, e), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lineClick(s, e); } } });
const modLine = m => { const f = famOf(m); return { key: f, fam: f, id: m.id, m, label: cleanT(m.text).replace(/\n/g, ' ') }; };
const cmpOf = r => ({ has: l => bCmp.some(x => x.l.id === l.id), full: () => bCmp.length >= CMPMAX, flip: l => { const i = bCmp.findIndex(x => x.l.id === l.id); if (i >= 0) bCmp.splice(i, 1); else if (bCmp.length < CMPMAX) bCmp.push({ l, r: { rates: r.rates, url: r.url } }); if (!bCmp.length) bCmpOn = false; drawBusca(); } });
function cmpBtn(l, c) { const on = c.has(l), no = !on && c.full(); return h('button', { class: 'sm cmpb' + (on ? ' on' : ''), 'aria-pressed': String(on), disabled: no, title: no ? tr('Up to {0} items at once', CMPMAX) : null, onclick: e => { e.stopPropagation(); c.flip(l); } }, on ? tr('Comparing') : tr('Compare')); }
function cmpBar() {
  if (!bCmp.length) return null;
  return h('div', { class: 'cmpbar' }, h('span', { class: 'dim sm' }, tr('Compare: {0}', bCmp.length)), bCmp.map(x => h('button', { class: 'txt', title: tr('Remove from comparison'), 'aria-label': tr('Remove from comparison'), onclick: () => cmpOf(x.r).flip(x.l) }, itemImg({ icon: x.l.card.icon, n: x.l.card.type, c: clsOf(x.l), quiet: 1 }, 30))), h('span', { class: 'grow' }),
    h('button', { class: 'sm pri', disabled: bCmp.length < 2 && !bCmpOn, title: bCmp.length < 2 ? tr('Pick at least two items') : null, onclick: () => { bCmpOn = !bCmpOn; drawBusca(); $('#br').scrollTop = 0; } }, bCmpOn ? tr('Back to listings') : tr('Side by side')), h('button', { class: 'txt sm', onclick: () => { bCmp = []; bCmpOn = false; drawBusca(); } }, tr('Clear')));
}
function sortBar() {
  const note = bNote && h('div', { class: 'cmpbar', role: 'status' }, h('span', { class: 'grow' }, bNote), h('button', { class: 'sm', onclick: doB }, tr('Search now')), h('button', { class: 'txt sm', onclick: () => { bNote = null; drawBusca(); } }, tr('Close')));
  const more = bSort && bRes.total > bRes.rows.length;
  return [note, bSort && h('div', { class: 'cmpbar', role: 'status' }, h('span', { class: 'grow' }, h('b', null, bSort.label.replace(/[+-]?\d+(?:\.\d+)?/g, '#')), ' ', h('span', { class: 'dim sm' }, bSort.dir === 'desc' ? tr('highest first, among the {0} loaded', bRes.rows.length) : tr('lowest first, among the {0} loaded', bRes.rows.length))),
    more && (!bSort.fam || bSort.id) && h('button', { class: 'sm pri', title: tr('Uses one trade search'), onclick: sortAll }, bSort.dir === 'desc' ? tr('Find the highest of all {0}', nf(bRes.total)) : tr('Find the lowest of all {0}', nf(bRes.total))), h('button', { class: 'txt sm', onclick: () => { bSort = null; drawBusca(); } }, tr('Undo sort')))];
}
/** Linhas da comparação: [{ l: rótulo, tag, c: [{ t, v } | null por item], low }]. */
function cmpRows(list) {
  const rows = [], by = new Map(), at = (key, l, tag) => { if (!by.has(key)) { const r = { l, tag, c: list.map(() => null) }; by.set(key, r); rows.push(r); } return by.get(key); };
  const put = (key, l, i, t, v, tag) => { at(key, l, tag).c[i] = { t, v }; };
  list.forEach((l, i) => { if (l.ex) at('price', tr('Price')).low = true; if (l.ex) put('price', tr('Price'), i, null, l.ex); });
  for (const [k, n] of [['dps', tr('DPS')], ['pdps', tr('Physical')], ['edps', tr('Elemental')]]) list.forEach((l, i) => { if (l.card[k]) put(k, n, i, nf(l.card[k]), l.card[k]); });
  list.forEach((l, i) => { for (const p of l.card.props) { const lab = p[0][0].replace(/: $/, ''), t = p.slice(1).map(x => x[0]).join(''); if (!t || !/: $/.test(p[0][0])) continue; put('p' + lab, cleanT(lab), i, t, p.length === 2 && /^[+\d.%]+$/.test(t) ? parseFloat(t.replace('+', '')) : null); } });
  list.forEach((l, i) => { if (l.ilvl) put('ilvl', tr('Item Level'), i, String(l.ilvl), l.ilvl); }); list.forEach((l, i) => { if (l.card.sockets) put('sock', tr('Sockets'), i, String(l.card.sockets), l.card.sockets); });
  const order = m => (['enchant', 'rune', 'implicit'].includes(m.type) ? 1 : 0);
  for (const pass of [0, 1]) list.forEach((l, i) => { for (const m of l.card.mods) { if (order(m) !== pass) continue; const f = 'm' + famOf(m), old = by.get(f)?.c[i], n = numsOf(m.text), v = n.length ? lineVal(m) : null; const r = at(f, cleanT(m.text).replace(/[+-]?\d+(?:\.\d+)?/g, '#'), pass ? MODN[m.type] : null); r.mod = true; r.c[i] = old && v !== null ? { v: old.v + v, t: nf(old.v + v) } : { v, t: n.length ? (cleanT(m.text).match(/[+-]?\d+(?:\.\d+)?%?/g) || []).join(' - ') : '✓' }; } });
  for (const r of rows) { const v = r.c.filter(Boolean).map(x => x.v).filter(x => x !== null); if (!v.length) continue; const top = r.low ? Math.min(...v) : Math.max(...v); if (v.some(x => x !== top) || v.length < list.length) for (const x of r.c) if (x && x.v === top) x.best = true; }
  // o que mais itens têm em comum vem antes, dentro dos modificadores
  const cnt = r => r.c.filter(Boolean).length, mods = rows.filter(r => r.mod && !r.tag).sort((a, b) => cnt(b) - cnt(a)); return [...rows.filter(r => !r.mod), ...mods, ...rows.filter(r => r.mod && r.tag)];
}
function cmpView() {
  const list = bCmp.map(x => x.l); return [h('p', { class: 'dim sm', style: 'margin:0 8px 8px' }, tr('The best value of each line is highlighted: the highest, or the lowest for price.')), h('div', { class: 'cmpw' }, h('table', { class: 'cmpt' }, h('thead', null, h('tr', null, h('th'), bCmp.map(x => h('th', null, itemImg({ icon: x.l.card.icon, n: x.l.card.type, c: clsOf(x.l), card: x.l.card }, 60), h('div', { class: 'r-' + x.l.card.rarity }, x.l.card.name || x.l.card.type), x.l.card.name && h('div', { class: 'dim sm' }, x.l.card.type), h('button', { class: 'txt sm', onclick: () => cmpOf(x.r).flip(x.l) }, tr('remove')))))),
    h('tbody', null, cmpRows(list).map(r => h('tr', null, h('th', { scope: 'row' }, r.l, r.tag && h('span', { class: 'faint sm' }, ' ' + r.tag)), r.c.map((c, i) => h('td', { class: (c?.best ? 'best' : c ? '' : 'faint') + (r.low ? ' cmpp' : '') }, !c ? '-' : r.low ? [h('div', null, priceOf(list[i])), { ex: 'exalted', div: 'divine', chaos: 'chaos' }[unit(list[i].ex, bCmp[i].r.rates)[0]] !== list[i].price.currency && h('div', { class: 'dim sm' }, '≈ ', money(list[i].ex, bCmp[i].r.rates))] : c.t)))),
      h('tr', null, h('th', { scope: 'row' }, tr('Seller')), bCmp.map(x => h('td', { class: 'cmps' }, listingSide(x.l, x.r, false, true)))))))];
}
