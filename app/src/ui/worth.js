'use strict';
// Characters: valor estimado do equipamento. Nada é buscado sem um clique.
const WT = { d: null, key: '' }; const wtKey = () => [CH.id, CH.set.slots, CH.set.specs].join('|'), wtArgs = () => [CH.id, CH.set.slots, CH.set.specs];
async function wtLoad() { const k = wtKey(); let d = null; try { d = await api.call('worth', 'view', ...wtArgs()); } catch (e) { d = { fail: e.message }; } if (k !== wtKey()) return; WT.d = d; WT.key = k; wtDraw(); }
const wtDo = async op => { try { const d = await api.call('worth', op, ...wtArgs()); if (d) { WT.d = d; WT.key = wtKey(); } } catch (e) { if (WT.d) WT.d.error = e.message; } wtDraw(); };
api.on('worth', d => { if (WT.d) Object.assign(WT.d, { running: d.running, mode: d.mode, wait: d.wait, step: d.step, of: d.of, error: d.error }); if (d.tick) return wtDraw(true); if (CH.d) wtLoad(); });
const wtState = d => d.wait ? tr('Item {0} of {1}, waiting {2} s for the trade site’s limit', Math.min(d.step + 1, d.of), d.of, d.wait) : tr('Item {0} of {1}', Math.min(d.step + 1, d.of), d.of);
/** Redesenha só as partes do valor, sem mexer no resto da aba. */
function wtDraw(tick) { const s = $('#wts'); if (tick) { if (s && WT.d) s.textContent = wtState(WT.d); return; } const b = $('#wtb'), i = $('#wti'); if (b) fill(b, wtBar()); if (i) fill(i, wtItem()); }
const wtOk = () => WT.d && WT.key === wtKey();
const WTM = [['quick', tr('Quick search')], ['broad', tr('Broad search')]], wtHot = m => S.keys[m] || '';
/** Um total por modo de busca, os mesmos dois do Ctrl+D e do Ctrl+Shift+D. */
function wtSum(m, name) {
  const d = WT.d, t = d.sum[m], mine = d.running && d.mode === m;
  return h('div', { class: 'wtm' }, h('div', { class: 'dim sm' }, name), t.n ? h('div', null, h('b', { style: 'font-size:19px' }, money(t.total, d.rates)), h('span', { class: 'dim sm' }, '  ', tr('from '), range(t.low, t.high, d.rates))) : h('div', { class: 'faint', style: 'font-size:17px' }, tr('not estimated yet')),
    h('div', { class: 'row wrap', style: 'gap:6px 10px;margin-top:6px' }, mine ? [h('button', { class: 'sm', onclick: () => wtDo('stop') }, tr('Stop')), h('span', { class: 'dim sm', id: 'wts', role: 'status' }, wtState(d))] : t.todo ? [h('button', { class: 'sm pri', disabled: d.running, onclick: () => wtDo(m) }, t.n || t.none ? tr('Estimate the {0} missing', t.todo) : tr('Estimate all')), h('span', { class: 'faint sm' }, tr('Uses {0} trade searches', t.todo))] : null, t.none ? h('span', { class: 'dim sm' }, m === 'quick' ? tr('{0} with nothing similar for sale, not in the total. Try the broad search.', t.none) : tr('{0} with nothing similar for sale, not in the total.', t.none)) : null));
}
function wtBar() {
  if (WT.d?.fail) return h('div', { class: 'err sm', role: 'alert' }, tr('The value couldn’t be calculated: {0}', WT.d.fail)); if (!wtOk()) return null; const d = WT.d, best = x => x.quick?.mid || x.broad?.mid || 0, rows = Object.entries(d.items).filter(([, x]) => x.quick || x.broad || x.runes).sort((a, b) => best(b[1]) + b[1].runes - best(a[1]) - a[1].runes), val = (e, x) => h('span', { class: 'wtv' }, e?.mid ? money(e.mid + x.runes, d.rates) : h('span', { class: 'faint sm' }, e ? tr('nothing similar') : '-'));
  return [h('div', { style: 'margin-bottom:6px' }, h('b', null, tr('Equipment value')), S.keys.quick && h('span', { class: 'faint sm' }, '  ', S.keys.broad ? tr('Point at an item and press {0} (quick) or {1} (broad) to check its price like in the game.', S.keys.quick, S.keys.broad) : tr('Point at an item and press {0} to check its price like in the game.', S.keys.quick))), h('div', { class: 'wtms' }, WTM.map(x => wtSum(...x))),
    d.runes || d.bare ? h('div', { class: 'dim sm', style: 'margin-top:6px' }, d.runes ? [tr('Both totals include the socketed runes: '), money(d.runes, d.rates)] : null, d.bare ? (d.runes ? '. ' : '') + tr('Runes with no market price, not counted: {0}', d.bare) : '') : null, d.error && h('div', { class: 'err sm', role: 'alert' }, d.error),
    rows.length ? h('details', { style: 'margin-top:6px', open: WT.open, ontoggle: e => { WT.open = e.target.open; } }, h('summary', { class: 'sm' }, tr('Value by item')), h('div', { style: 'margin-top:4px' }, h('div', { class: 'wtr faint sm' }, h('span', { class: 'grow' }), WTM.map(([, n]) => h('span', { class: 'wtv' }, n))), rows.map(([i, x]) => { const it = CH.d.items[i]; return it && h('button', { class: 'txt wtr', 'data-item': `${CH.id}|${i}`, onclick: () => { CH.item = i; drawChars(); } }, h('span', { class: 'grow cut r-' + it.card.rarity }, it.card.name || it.card.type, h('span', { class: 'faint sm' }, '  ', x.slot === 'Jewel' ? tr('Jewel') : eqName(x.slot.replace(' Swap', '')))), val(x.quick, x), val(x.broad, x)); }))) : null];
}
/** Valor da peça aberta no painel da direita, nos dois modos. */
function wtItem() {
  const x = wtOk() && WT.d.items?.[CH.item]; if (!x || (!x.can && !x.runes)) return null; const d = WT.d;
  const one = (m, n) => { const e = x[m]; return h('div', { style: 'margin-bottom:10px' }, h('div', { class: 'row', style: 'gap:8px' }, h('span', { class: 'grow' }, h('span', { class: 'dim sm' }, n, ' '), e?.mid ? h('b', null, money(e.mid, d.rates)) : null), h('button', { class: 'sm', disabled: x.busy[m], title: tr('Opens the same price check as in the game'), onclick: () => wtPrice(`${CH.id}|${CH.item}`, m) }, x.busy[m] ? tr('Searching…') : wtHot(m) || tr('Estimate value'))),
    e?.mid ? h('div', { class: 'dim sm' }, tr('from '), range(e.low, e.high, d.rates)) : null, e ? h('div', { class: 'faint sm', style: 'margin-top:2px' }, e.mid ? tr('{0} similar for sale. Confidence: {1}.', nf(e.total), tr(e.level)) : e.total ? tr('The similar listings have no usable price.') : m === 'quick' ? tr('Nothing similar for sale. Try the broad search.') : tr('Nothing similar for sale. That is common for very good items, so it could be worth a lot.'), ' ', tr('Checked {0}.', ago(e.at)), e.url && [' ', h('button', { class: 'txt sm', style: 'padding:0', onclick: () => api.call('open', e.url) }, tr('See the similar items'))]) : null); };
  return h('div', { class: 'cfi', style: 'padding:10px 12px;margin-top:10px' }, h('div', { style: 'margin-bottom:8px' }, h('b', null, tr('Estimated value'))), x.can && WTM.map(y => one(...y)), x.runes ? h('div', { class: 'dim sm' }, tr('Socketed runes: '), money(x.runes, d.rates)) : null);
}
/** Abre a consulta de preço do jogo para um item importado. */
const wtPrice = (at, mode) => { const [id, item] = at.split('|'); closeTips(); api.call('charPrice', id, item, mode).catch(e => { if (WT.d) { WT.d.error = e.message; wtDraw(); } }); };
/** Um atalho como "Ctrl+Shift+D" bate com a tecla apertada? */
const keyHit = (k, e) => { if (!k) return false; const p = k.split('+'), x = p.pop().toLowerCase(), has = n => p.some(q => n.includes(q)); return (e.key.toLowerCase() === x || e.code.toLowerCase() === 'key' + x) && has(['Ctrl', 'Control', 'CommandOrControl', 'CmdOrCtrl']) === e.ctrlKey && has(['Shift']) === e.shiftKey && has(['Alt']) === e.altKey; };
// com o app em foco, os atalhos de preço valem para o item sob o mouse (ou o aberto no painel)
addEventListener('keydown', e => {
  if (cur !== 'chars' || e.repeat) return; const mode = ['quick', 'broad', 'inspect'].find(m => keyHit(S.keys[m], e)); if (!mode) return;
  const hot = [...document.querySelectorAll('[data-item]:hover')].at(-1)?.dataset.item || (!CH.all && CH.view === 'gear' && CH.d?.items[CH.item] ? `${CH.id}|${CH.item}` : ''); if (!hot) return; e.preventDefault(); wtPrice(hot, mode);
});
