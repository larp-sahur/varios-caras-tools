'use strict';
// Resultados da busca: clicar numa linha ordena por ela, Ctrl+clique a põe na busca, e a comparação de itens lado a lado.
let bSort = null, bCmp = [], bCmpOn = false, bNote = null, STX = null; const CMPMAX = 5;
const PROPK = { Armour: 'ar', Evasion: 'ev', 'Evasion Rating': 'ev', 'Energy Shield': 'es', 'Critical Hit Chance': 'crit', 'Attacks per Second': 'aps' };
const cleanT = t => t.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1');
const numsOf = t => (cleanT(t).match(/[+-]?\d+(?:\.\d+)?/g) || []).map(Number);
/** O mesmo atributo vindo de fontes diferentes (explícito, fraturado, profanado) é a mesma linha; runas, encantamentos e implícitos ficam à parte. */
const famOf = m => { const t = cleanT(m.text); if (!m.id) return m.type + ':' + t.replace(/[+-]?\d+(?:\.\d+)?/g, '#'); const i = m.id.indexOf('.'), p = m.id.slice(0, i); return (['explicit', 'fractured', 'desecrated', 'crafted'].includes(p) ? 'mod' : p) + (/^Bonded:/.test(t) ? '~' : '') + m.id.slice(i); };
/** Os números que rolam, sem os fixos do texto ("com pelo menos 200 de Destreza"), quando o modelo do site diz quais são. */
function rollsOf(text, t) { const n = numsOf(text), k = (t.match(/#/g) || []).length; if (!k || k >= n.length) return n; const m = cleanT(text).match(new RegExp('^' + t.replace(/^[+-]/, '').split('#').map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([+-]?\\d+(?:\\.\\d+)?)').replace(/\bincreased\b/g, '(?:increased|reduced)').replace(/\bmore\b/g, '(?:more|less)') + '$', 'i')); return m ? m.slice(1).map(Number) : n; }
/** Valor de uma linha com o sinal do site: "10% reduced" conta como -10 num atributo que o site chama de "increased". */
function lineVal(m) { const t = STX?.get(m.id)?.[1] || '', n = rollsOf(m.text, t); if (!n.length) return 1; const v = n.reduce((a, b) => a + b, 0) / n.length; return (/\breduced\b/.test(m.text) && /\bincreased\b/.test(t)) || (/\bless\b/.test(m.text) && /\bmore\b/.test(t)) ? -v : v; }
/** Valor de uma propriedade que só vem escrita no cartão, como "5.00%" de chance de crítico. */
const propVal = (l, k) => parseFloat(l.card.props.find(p => PROPK[cleanT(p[0]?.[0] || '').replace(/: $/, '')] === k)?.[1]?.[0]) || null;
/** Valor do anúncio na linha escolhida; null quando o item não tem. */
function sortVal(l, s) { if (s.fam) { const m = l.card.mods.filter(x => famOf(x) === s.fam); return m.length ? m.reduce((a, x) => a + lineVal(x), 0) : null; } const v = s.key === 'price' ? l.ex : s.key === 'ilvl' ? l.ilvl : ['crit', 'aps'].includes(s.key) ? propVal(l, s.key) : l.card[s.key] || l.ext?.[s.key]; return v || null; }
function sortRows(rows, s) { if (!s) return rows; return rows.map(l => [l, sortVal(l, s)]).sort((a, b) => (a[1] === null) - (b[1] === null) || (s.dir === 'desc' ? b[1] - a[1] : a[1] - b[1])).map(x => x[0]); }
const statTexts = async () => { if (!STX) try { STX = new Map((await statList()).map(x => [x[0], x])); } catch { /* sem a lista, vale o texto da linha */ } };
const inSearch = id => B.groups.filter(g => g.type !== 'not').flatMap(g => g.stats).find(s => (s.id ? [s.id] : s.types?.[s.type] || []).includes(id));
/** Id que já está na busca para esta linha, mesmo que o item a tenha por outra fonte. */
const searchId = s => (inSearch(s.id) ? s.id : ['explicit', 'fractured', 'desecrated', 'crafted'].map(p => p + s.id.slice(s.id.indexOf('.'))).find(x => s.fam.startsWith('mod.') && inSearch(x)) || s.id);
function putStat(s, min) {
  const id = searchId(s); let f = inSearch(id);
  if (!f) { const x = STX?.get(id); let g = B.groups.find(y => y.type === 'and'); if (!g) B.groups.push(g = { type: 'and', stats: [] }); f = { on: true, id, text: x ? (PTL && x[2]) || x[1] : s.label.replace(/[+-]?\d+(?:\.\d+)?/g, '#'), type: x?.[3].id || id.split('.')[0], label: x?.[3].label || id.split('.')[0] }; g.stats.push(f); }
  f.on = true; delete f.auto; if (min !== undefined) f.min = String(min); openG.add('stats'); return id;
}
/** Clique numa linha: maior primeiro (no preço, o menor), depois menor primeiro, depois a ordem original. */
async function lineClick(s, e) {
  if (getSelection()?.toString()) return; await statTexts();
  if ((e.ctrlKey || e.metaKey) && s.key !== 'price') {
    const v = Math.round((s.fam ? lineVal(s.m) : s.v) * 100) / 100, has = s.fam ? numsOf(s.m.text).length > 0 : true;
    if (s.fam) { if (!s.id) return; putStat(s, has ? v : undefined); } else { const g = FL.find(x => x.filters.some(f => f.id === s.key)); if (!g) return; cell(g.id, s.key).min = String(v); openG.add(g.id); }
    bNote = has ? tr('Added to your search: {0}, at least {1}', s.fam ? s.label.replace(/[+-]?\d+(?:\.\d+)?/g, '#') : s.label, nf(v)) : tr('Added to your search: {0}', s.label); return drawBusca();
  }
  const same = bSort && bSort.key === s.key; const first = s.key === 'price' && sortOn(s) !== 'asc' ? 'asc' : 'desc'; // já em ordem de preço, o clique inverte
  bSort = !same ? { ...s, dir: first } : (s.key === 'price' ? bSort.dir === 'asc' : bSort.dir === 'desc') ? { ...bSort, dir: bSort.dir === 'asc' ? 'desc' : 'asc' } : null; bNote = null; drawBusca(); $('#br').scrollTop = 0;
}
/** Busca no site inteiro com a linha como ordem. O site só ordena por atributo que esteja na busca, então ele entra nela. */
function sortAll() { const s = bSort; let k = s.key; if (s.fam) { const was = inSearch(searchId(s))?.on, id = putStat(s); if (!was) inSearch(id).auto = true; k = 'stat.' + id; } B.sort = { [k]: s.dir }; if (k === 'price') delete B.sortText; else B.sortText = s.label.replace(/[+-]?\d+(?:\.\d+)?/g, '#'); doB(); }
/** Antes de cada busca: sai o atributo que só entrou para uma ordem anterior (`auto`, sem mínimo nem máximo), e a ordem por atributo que não está mais na busca volta ao preço. */
function fixSort() { const k = Object.keys(B.sort)[0]; for (const g of B.groups) g.stats = g.stats.filter(s => !(s.auto && 'stat.' + s.id !== k && !s.min && !s.max)); if (k.startsWith('stat.') && !inSearch(k.slice(5))?.on) { B.sort = { price: 'asc' }; delete B.sortText; } }
/** Direção da ordem em uso nesta linha: a do clique ou, sem ela, a que o site usou para estes resultados. */
let bSite = null; const sortOn = s => (bSort ? (bSort.key === s.key ? bSort.dir : '') : bSite && (s.fam ? bSite.fam === s.fam : bSite.k === s.key) ? bSite.dir : '');
const setSite = sort => { const [k, dir] = Object.entries(sort)[0], id = k.startsWith('stat.') ? k.slice(5) : ''; bSite = k === 'indexed' ? null : { k, dir, fam: id && famOf({ id, text: '', type: id.split('.')[0] }) }; };
/** Atributos de uma linha clicável do cartão. */
const lineAttr = s => ({ class: 'ln' + (sortOn(s) ? ' srt ' + sortOn(s) : ''), role: 'button', tabindex: 0, onclick: e => lineClick(s, e), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lineClick(s, e); } } });
const priceLine = l => ({ key: 'price', label: tr('Price'), v: l?.ex });
const modLine = m => { const f = famOf(m); return { key: f, fam: f, id: m.id, m, label: cleanT(m.text).replace(/\n/g, ' ') }; };
const cmpOf = r => ({ has: l => bCmp.some(x => x.l.id === l.id), full: () => bCmp.length >= CMPMAX, flip: l => { const i = bCmp.findIndex(x => x.l.id === l.id); if (i >= 0) bCmp.splice(i, 1); else if (bCmp.length < CMPMAX) bCmp.push({ l, r: { rates: r.rates, url: r.url } }); if (!bCmp.length) bCmpOn = false; drawBusca(); } });
function cmpBtn(l, c) { const on = c.has(l), no = !on && c.full(); return h('button', { class: 'sm cmpb' + (on ? ' on' : ''), 'aria-pressed': String(on), disabled: no, title: no ? tr('Up to {0} items at once', CMPMAX) : null, onclick: e => { e.stopPropagation(); c.flip(l); } }, on ? tr('Comparing') : tr('Compare')); }
// ---- o personagem selecionado em Characters: o que ele veste e o que muda nos números dele
const GA = new Map(); let gaBusy = '', gaErr = ''; const gaWho = () => CH.id + '|' + (chCur()?.main || ''), gaKey = l => gaWho() + '|' + l.id, cmpSlot = {}, chCur = () => CH.l?.find(c => c.id === CH.id);
async function gaLoad() {
  if (!CH.l) { if (gaBusy === 'l') return; gaBusy = 'l'; try { await loadChars(); } catch { /* sem personagens */ } gaBusy = ''; return drawBusca(); }
  if (CH.mb) return; const need = CH.id ? bCmp.map(x => x.l).filter(l => !GA.has(gaKey(l))) : [], k = need.map(gaKey).join(); if (!need.length || gaBusy === k) return; const id = CH.id, who = gaWho(); gaBusy = k; gaErr = '';
  try { const r = await api.call('charCmp', id, need.map(l => l.card)); need.forEach((l, i) => GA.set(who + '|' + l.id, { why: r?.why || '', base: r?.base, s: r?.items[i] || [] })); } catch (e) { gaErr = e.message; need.forEach(l => GA.set(who + '|' + l.id, { why: 'engine', s: [] })); }
  if (gaBusy === k) gaBusy = ''; if (bCmpOn) drawBusca();
}
/** Espaço do personagem em que o item é comparado; anéis podem ir em mais de um. */
const gaPick = l => { const s = GA.get(gaKey(l))?.s || []; return s.find(x => cmpSlot[x.slot]) || s[0] || null; };
function cmpBar() {
  if (!bCmp.length) return null; if (!CH.l) gaLoad(); const l = CH.l || [], one = bCmp.length < 2 && !l.length;
  return h('div', { class: 'cmpbar stick' }, h('span', { class: 'dim sm' }, tr('Compare: {0}', bCmp.length)), bCmp.map(x => h('button', { class: 'txt', title: tr('Remove from comparison'), 'aria-label': tr('Remove from comparison'), onclick: () => cmpOf(x.r).flip(x.l) }, itemImg({ icon: x.l.card.icon, n: x.l.card.type, c: clsOf(x.l), quiet: 1 }, 30))),
    l.length ? h('label', { class: 'row sm', style: 'gap:6px;min-width:0' }, tr('with'), select(l.map(c => [c.id, chN(c)]), CH.id, v => { chOpen(v); drawBusca(); }, { 'aria-label': tr('Character to compare with'), style: 'max-width:210px' })) : CH.l && h('button', { class: 'txt sm', onclick: () => go('chars') }, tr('Import a character to compare with your gear')), CH.id && l.length ? chMain(CH.id) : null, h('span', { class: 'grow' }),
    h('button', { class: 'sm pri', disabled: one && !bCmpOn, title: one ? tr('Pick at least two items') : null, onclick: () => { bCmpOn = !bCmpOn; drawBusca(); $('#br').scrollTop = 0; } }, bCmpOn ? tr('Back to listings') : tr('Side by side')), h('button', { class: 'txt sm', onclick: () => { bCmp = []; bCmpOn = false; drawBusca(); } }, tr('Clear')));
}
function sortBar() {
  const note = bNote && h('div', { class: 'cmpbar', role: 'status' }, h('span', { class: 'grow' }, bNote), h('button', { class: 'sm', onclick: doB }, tr('Search now')), h('button', { class: 'txt sm', onclick: () => { bNote = null; drawBusca(); } }, tr('Close')));
  const more = bSort && bRes.total > bRes.rows.length;
  return [note, bSort && h('div', { class: 'cmpbar', role: 'status' }, h('span', { class: 'grow' }, h('b', null, bSort.label.replace(/[+-]?\d+(?:\.\d+)?/g, '#')), ' ', h('span', { class: 'dim sm' }, bSort.dir === 'desc' ? tr('highest first, among the {0} loaded', bRes.rows.length) : tr('lowest first, among the {0} loaded', bRes.rows.length))),
    more && (!bSort.fam || bSort.id) && h('button', { class: 'sm pri', title: tr('Uses one trade search'), onclick: sortAll }, bSort.dir === 'desc' ? tr('Find the highest of all {0}', nf(bRes.total)) : tr('Find the lowest of all {0}', nf(bRes.total))), h('button', { class: 'txt sm', onclick: () => { bSort = null; drawBusca(); } }, tr('Undo sort')))];
}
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
/** Lista de números com as resistências no lugar dos "Max Hit", na posição deles. */
function resRows(l) {
  const lab = r => r.l.replace(/\^x[0-9A-Fa-f]{6}|\^\d/g, '').replace(/:$/, ''), seen = {}, all = (l || []).map(r => { const k = lab(r) + (/%/.test(r.v || '') ? '%' : ''); seen[k] = (seen[k] || 0) + 1; return { ...r, n: lab(r), k: k + seen[k] }; }), res = all.filter(r => /^(Fire|Cold|Lightning|Chaos) Resistance$/.test(r.n)), rest = all.filter(r => !res.includes(r)), at = rest.findIndex(r => /Max Hit$/.test(r.n)), i = at >= 0 ? at : rest.findIndex(r => r.n === 'Effective Hit Pool') + 1;
  const hitSep = rest.some(r => /Max Hit$/.test(r.n) && r.sep), out = rest.slice(0, i); res.forEach((r, q) => out.push({ ...r, sep: q === res.length - 1 && (hitSep || at < 0) })); return [...out, ...rest.slice(i).filter(r => !/Max Hit$/.test(r.n))];
}
let bTry = null;
/** Painel que ocupa o lugar dos filtros durante a comparação: os números do personagem com o item escolhido. null = sem personagem ou sem cálculo. */
function cmpSide() {
  const ch = chCur(); if (!ch || !bCmp.length) return null; const l = (bCmp.find(x => x.l.id === bTry) || bCmp[0]).l, g = GA.get(gaKey(l)); if (g && !g.base) return null;
  const s = gaPick(l), now = resRows(g?.base), after = new Map(resRows(s?.st).map(r => [r.k, r])), sign = new Map((s?.l || []).map(gaLine).filter(Boolean).map(x => [x.k + (/%$/.test(x.v) ? '%' : ''), x.good])), have = new Set(now.map(r => r.k)), txt = v => String(v || '').replace(/\^x[0-9A-Fa-f]{6}|\^\d/g, '');
  const rows = [...now, ...[...after.values()].filter(r => !have.has(r.k)).map(r => ({ ...r, v: '0', add: 1 }))].filter(r => r.v !== undefined && !r.c);
  return h('div', { style: 'display:flex;flex-direction:column;min-height:0;gap:8px' }, h('div', null, h('b', null, chN(ch)), h('div', { class: 'dim sm' }, chS(ch))),
    h('div', { class: 'cmptry', role: 'group', 'aria-label': tr('Item to try on') }, bCmp.map(x => h('button', { class: 'sm' + (x.l === l ? ' on' : ''), 'aria-pressed': String(x.l === l), onclick: () => { bTry = x.l.id; drawBusca(); } }, itemImg({ icon: x.l.card.icon, n: x.l.card.type, c: clsOf(x.l), quiet: 1 }, 24), h('span', { class: 'cut' }, x.l.card.name || x.l.card.type)))),
    h('div', { class: 'scroll grow', id: 'bl', 'data-side': '1', style: 'padding-right:8px' }, !g ? h('p', { class: 'msg' }, tr('Calculating…')) : [s && h('p', { class: 'faint sm', style: 'margin:0 4px 6px' }, tr('Now, and with this item in: {0}', BDS[s.slot] || s.slot)), !s?.st && h('p', { class: 'dim sm', style: 'margin:0 4px 6px' }, tr('This item can’t be equipped by this character, so nothing changes.')), rows.map(r => { const a = s?.st ? after.get(r.k) : r, v = a ? txt(a.v) : '0', o = txt(r.v), dif = v !== o, q = dif ? sign.get(r.n + (/%/.test(o + v) ? '%' : '')) || 0 : 0; return [h('div', { class: 'bdst' }, h('span', null, bdTxt(r.l.replace(/:$/, ''))), h('span', { class: 'num', style: 'text-align:right' }, dif ? [h('span', { class: 'dim' }, o, ' → '), h('b', { class: q > 0 ? 'good' : q < 0 ? 'bad' : '' }, v)] : h('b', null, bdTxt(r.v)))), r.sep && h('div', { style: 'height:9px' })]; })]));
}
function cmpView() {
  gaLoad(); const picks = bCmp.map(x => x.l), ch = chCur(), got = picks.map(gaPick), worn = []; got.forEach(s => { if (s?.worn && !worn.some(w => w.slot === s.slot)) worn.push({ slot: s.slot, id: 'eq:' + s.slot, card: s.worn.card, cls: s.worn.cls, ex: null, ilvl: s.worn.card.ilvl }); });
  const cols = [...worn, ...picks], wait = ch && picks.some(l => !GA.has(gaKey(l))), why = ch && picks.map(l => GA.get(gaKey(l))?.why).find(Boolean), opts = [...new Set(picks.flatMap(l => (GA.get(gaKey(l))?.s.length > 1 ? GA.get(gaKey(l)).s.map(s => s.slot) : [])))], sn = s => BDS[s] || s;
  const delta = new Map(); got.forEach((s, i) => { for (const t of s?.l || []) { const g = gaLine(t); if (!g || /Max Hit$/.test(g.k)) continue; if (!delta.has(g.k)) delta.set(g.k, picks.map(() => null)); delta.get(g.k)[i] = g; } });
  const rows = cmpRows(cols), row = r => h('tr', null, h('th', { scope: 'row' }, r.l, r.tag && h('span', { class: 'faint sm' }, ' ' + r.tag)), r.c.map((c, i) => h('td', { class: (c?.best ? 'best' : c ? '' : 'faint') + (r.low ? ' cmpp' : '') + (i < worn.length ? ' eqd' : '') }, !c ? '-' : r.low ? [h('div', null, priceOf(cols[i])), { ex: 'exalted', div: 'divine', chaos: 'chaos' }[unit(cols[i].ex, bCmp[i - worn.length].r.rates)[0]] !== cols[i].price.currency && h('div', { class: 'dim sm' }, '≈ ', money(cols[i].ex, bCmp[i - worn.length].r.rates))] : c.t)));
  const head = t => h('tr', { class: 'cmph' }, h('th', { colspan: cols.length + 1 }, t)), none = got.filter(s => s && !s.worn).map(s => sn(s.slot));
  return [h('div', { class: 'row wrap', style: 'margin:0 8px 8px;gap:6px 12px' }, h('p', { class: 'dim sm grow', style: 'margin:0;min-width:220px' }, tr('The best value in each line is highlighted: the highest, or the lowest for price.'), ch && none.length ? ' ' + tr('{0} has nothing equipped in: {1}.', chN(ch), [...new Set(none)].join(', ')) : ''), opts.length > 1 && h('label', { class: 'row sm', style: 'gap:6px' }, tr('Replacing'), select(opts.map(o => [o, sn(o)]), opts.find(o => cmpSlot[o]) || opts[0], v => { for (const o of opts) delete cmpSlot[o]; cmpSlot[v] = 1; drawBusca(); }, { 'aria-label': tr('Replacing') }))),
    h('div', { class: 'cmpw' }, h('table', { class: 'cmpt' }, h('thead', null, h('tr', null, h('th'), worn.map(w => h('th', { class: 'eqd' }, h('div', { class: 'sm', style: 'color:var(--amber)' }, tr('Equipped')), itemImg({ icon: w.card.icon, n: w.card.type, c: w.cls, card: w.card }, 60), h('div', { class: 'r-' + w.card.rarity }, w.card.name || w.card.type), w.card.name && h('div', { class: 'dim sm' }, w.card.type), h('div', { class: 'faint sm' }, sn(w.slot)))), bCmp.map(x => h('th', null, itemImg({ icon: x.l.card.icon, n: x.l.card.type, c: clsOf(x.l), card: x.l.card }, 60), h('div', { class: 'r-' + x.l.card.rarity }, x.l.card.name || x.l.card.type), x.l.card.name && h('div', { class: 'dim sm' }, x.l.card.type), h('button', { class: 'txt sm', onclick: () => cmpOf(x.r).flip(x.l) }, tr('remove')))))),
      h('tbody', null, rows.filter(r => r.low).map(row), ch && head(tr('What changes on {0}', chN(ch))),
        ch && (wait ? h('tr', null, h('td', { colspan: cols.length + 1, class: 'dim' }, tr('Calculating…'))) : why ? h('tr', null, h('td', { colspan: cols.length + 1, class: 'dim' }, why === 'code' ? tr('This character was imported by an older version. Import its code again in Characters to see how its numbers change.') : tr('The numbers couldn’t be calculated for this character.'), gaErr ? ' ' + gaErr : '')) : delta.size ? [...delta].map(([k, v]) => h('tr', null, h('th', { scope: 'row' }, bdLab(k)), worn.map(() => h('td', { class: 'faint eqd' }, '-')), v.map(g => h('td', { class: !g ? 'faint' : g.good > 0 ? 'good' : g.good < 0 ? 'bad' : '' }, g ? [g.v, g.p && h('span', { class: 'sm' }, ` (${g.p})`)] : '-')))) : h('tr', null, h('td', { colspan: cols.length + 1, class: 'dim' }, tr('No change in the numbers shown.')))),
        ch && head(tr('Item lines')), rows.filter(r => !r.low).map(row), h('tr', null, h('th', { scope: 'row' }, tr('Seller')), worn.map(() => h('td', { class: 'faint eqd' }, '-')), bCmp.map(x => h('td', { class: 'cmps' }, listingSide(x.l, x.r, false, true)))))))];
}
