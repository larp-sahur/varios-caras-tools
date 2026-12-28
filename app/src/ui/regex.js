'use strict';
// Aba Regex: monta a busca do jogo (Ctrl+F) a partir dos modificadores escolhidos e a cola no jogo. A montagem fica em core/regex.js.
const RX = { v: null, cat: 'way', lang: LANG, st: {}, saved: [], out: null, q: '', only: false, note: '', err: false, n: 0 };
const RXC = [['way', tr('Waystones')], ['tablet', tr('Tablets')], ['relic', tr('Relics')], ['gear', tr('Gear')]];
const rxS = () => (RX.st[RX.cat] ??= {});
const loadRegex = async () => { if (RX.v) { if (!$('.pbody', pages.regex)) drawRegex(); return; } const d = await api.call('regex', 'open'); Object.assign(RX, { st: d.st || {}, saved: d.saved || [], cat: d.cat || 'way', lang: d.lang || LANG }); await rxView(); };
/** Lista da categoria e do idioma escolhidos, e a busca refeita. */
async function rxView() { RX.v = await api.call('regex', 'view', { cat: RX.cat, lang: RX.lang }); RX.out = await api.call('regex', 'build', { ...rxS(), cat: RX.cat, lang: RX.lang }); drawRegex(); }
let rxT; const rxChange = () => { RX.note = ''; clearTimeout(rxT); rxT = setTimeout(async () => { const n = ++RX.n, o = await api.call('regex', 'build', { ...rxS(), cat: RX.cat, lang: RX.lang }); if (n !== RX.n) return; RX.out = o; rxSide(); }, 120); };
const rxSet = (k, v) => { rxS()[k] = v; rxChange(); };
const rxOf = (k, t) => (rxS()[k] || []).find(x => x.t === t);
/** Quero, não quero ou tanto faz. O mínimo digitado vale para os dois. */
function rxPick(k, m, min) { const s = rxS(), other = k === 'want' ? 'avoid' : 'want', had = rxOf(k, m.t); s[other] = (s[other] || []).filter(x => x.t !== m.t); s[k] = (s[k] || []).filter(x => x.t !== m.t); if (!had) s[k].push({ t: m.t, min: min || '' }); rxChange(); rxList(); }
const rxNum = (v, on, a) => h('input', { type: 'number', class: 'rxn', min: 0, value: v ?? '', oninput: e => on(e.target.value), ...a });
function rxRow(m) {
  const w = rxOf('want', m.t), a = rxOf('avoid', m.t), x = w || a, box = m.hi ? rxNum(x?.min, v => { const y = rxOf('want', m.t) || rxOf('avoid', m.t); if (y) { y.min = v; rxChange(); } }, { placeholder: m.lo === m.hi ? String(m.hi) : `${m.lo}-${m.hi}`, title: tr('Minimum value. Leave it empty for any value.'), 'aria-label': tr('Minimum: {0}', m.n) }) : h('span');
  const b = (k, l, c) => h('button', { class: 'rxb ' + c + (rxOf(k, m.t) ? ' on' : ''), 'aria-pressed': String(!!rxOf(k, m.t)), onclick: () => rxPick(k, m, box.value) }, l);
  return h('div', { class: 'rxr' + (w ? ' w' : a ? ' a' : '') }, box, h('span', { class: 'rxt' }, m.n), b('want', tr('Want'), 'w'), b('avoid', tr('Avoid'), 'a'));
}
function rxList() {
  const box = $('#rxl'); if (!box) return; const s = rxS(), q = RX.q.toLowerCase().split(/\s+/).filter(Boolean), c = s.cls ?? '', on = m => rxOf('want', m.t) || rxOf('avoid', m.t), ty = RX.cat === 'tablet' && s.types?.length ? RX.v.types.map(([k], i) => (s.types.includes(k) ? i : -1)).filter(i => i >= 0) : null, own = m => ty && m.c.length < RX.v.types.length;
  const l = RX.v.mods.filter(m => (!RX.only || on(m)) && (c === '' || RX.cat !== 'gear' || m.c.includes(+c)) && (!ty || on(m) || ty.some(i => m.c.includes(i))) && q.every(w => m.n.toLowerCase().includes(w))), cut = l.slice(0, 150), shared = cut.filter(m => !own(m));
  // com o tipo de tabuleta escolhido, os modificadores só dele vêm primeiro
  const g = RX.cat === 'gear' ? [['', cut]] : [...(ty ? RX.v.types.map(([, n], i) => [n, cut.filter(m => own(m) && m.c[0] === i)]) : []), [tr('Prefixes'), shared.filter(m => m.g !== 'S')], [tr('Suffixes'), shared.filter(m => m.g === 'S')]];
  fill(box, g.map(([t, r]) => r.length ? [t && h('h4', null, t), r.map(rxRow)] : null), !l.length && h('p', { class: 'dim' }, tr('Nothing found.')), l.length > cut.length && h('p', { class: 'dim sm' }, tr('{0} more. Type part of the name to find them.', l.length - cut.length)));
}
const rxChips = (k, list, then) => h('div', { class: 'row wrap' }, list.map(([v, l]) => { const on = () => (rxS()[k] || []).includes(v), b = h('button', { class: on() ? 'on' : '', 'aria-pressed': String(on()), onclick: () => { const o = rxS()[k] || []; rxSet(k, on() ? o.filter(x => x !== v) : [...o, v]); b.classList.toggle('on', on()); b.setAttribute('aria-pressed', String(on())); then?.(); } }, l); return b; }));
const rxSel = (k, list, label) => h('select', { 'aria-label': label, onchange: e => rxSet(k, e.target.value) }, list.map(([v, l]) => h('option', { value: v, selected: String(rxS()[k] ?? '') === v ? true : null }, l)));
const rxTo = (a, b, from, to, label) => { const n = [['', tr('Any')], ...Array.from({ length: to - from + 1 }, (_, i) => [String(from + i), String(from + i)])]; return h('div', { class: 'row' }, rxSel(a, n, tr('{0}, from', label)), tr('to'), rxSel(b, n, tr('{0}, to', label))); };
function rxDetails() {
  const s = rxS(), v = RX.v, f = (l, x, w) => h('div', { class: w ? 'rxp w' : 'rxp' }, h('span', { class: 'dim' }, l), x), rar = [['normal', tr('Normal')], ['magic', tr('Magic')], ['rare', tr('Rare')], ...(RX.cat === 'gear' || RX.cat === 'relic' ? [['unique', tr('Unique')]] : [])];
  return h('div', { class: 'rxd' }, f(tr('Rarity'), rxChips('rarity', rar), 1), RX.cat !== 'relic' && f(tr('Corrupted'), rxSel('corr', [['', tr('Any')], ['yes', tr('Yes')], ['no', tr('No')]], tr('Corrupted'))),
    RX.cat === 'way' && [f(tr('Tier'), rxTo('tierMin', 'tierMax', 1, 16, tr('Tier'))), f(tr('Revives'), rxTo('revMin', 'revMax', 0, 6, tr('Revives'))), v.props.map(([k, l]) => f(l, h('div', { class: 'row' }, rxNum(s.props?.[k], x => rxSet('props', { ...rxS().props, [k]: x }), { placeholder: tr('min.'), 'aria-label': tr('Minimum: {0}', l) }), '%')))],
    RX.cat === 'tablet' && [f(tr('Type'), rxChips('types', v.types, rxList), 1), f(tr('Uses left'), rxNum(s.uses, x => rxSet('uses', x), { placeholder: tr('min.'), 'aria-label': tr('Uses left') }))],
    f(tr('Must contain'), h('input', { value: s.inc || '', placeholder: tr('any of: word, word'), 'aria-label': tr('Must contain'), oninput: e => rxSet('inc', e.target.value) }), 1), f(tr('Must not contain'), h('input', { value: s.exc || '', placeholder: tr('word, word'), 'aria-label': tr('Must not contain'), oninput: e => rxSet('exc', e.target.value) }), 1));
}
const rxSay = (t, err = false) => { RX.note = t; RX.err = err; rxSide(); };
const rxDo = (op, text) => api.call('regex', op, text).then(() => rxSay(op === 'copy' ? tr('Copied. In game, press Ctrl+F and paste.') : ''), e => rxSay(e.message, true));
function rxSide() {
  const box = $('#rxo'); if (!box) return; const o = RX.out || { text: '', len: 0, max: 250, also: [] }, over = o.len > o.max, off = !o.text || over;
  fill(box, h('div', { class: 'rxout' + (o.text ? '' : ' dim'), tabindex: 0, 'aria-label': tr('Search text') }, o.text || tr('Choose what you want to see or avoid.')), h('div', { class: 'row' }, h('span', { class: 'num sm ' + (over ? 'err' : 'dim') }, `${o.len} / ${o.max}`), h('span', { class: 'grow' }), h('button', { class: 'txt', onclick: () => { RX.st[RX.cat] = {}; RX.note = ''; rxView(); } }, tr('Clear'))),
    over && h('p', { class: 'err sm' }, tr('Too long: the game accepts up to {0} characters. Remove some options or split it into two searches.', o.max)),
    h('div', { class: 'row wrap' }, h('button', { class: 'pri', disabled: off ? true : null, title: tr('Opens the game’s search with Ctrl+F and pastes the text'), onclick: () => rxDo('use', o.text) }, tr('Use in game')), h('button', { disabled: o.text ? null : true, onclick: () => rxDo('copy', o.text) }, tr('Copy'))),
    RX.note ? h('p', { class: RX.err ? 'err sm' : 'good sm', role: 'status' }, RX.note) : h('p', { class: 'dim sm' }, tr('Open the stash or a vendor in game before clicking Use in game. Matching items light up.')),
    o.also.length ? h('details', { class: 'sm' }, h('summary', null, tr('Some choices also light up similar modifiers ({0})', o.also.length)), o.also.map(([a, l]) => h('p', null, h('b', null, a), h('br'), h('span', { class: 'dim' }, l.join(' · '))))) : null,
    h('h4', null, tr('Saved searches')), h('div', { class: 'row' }, h('input', { id: 'rxn', maxlength: 40, placeholder: tr('Name'), 'aria-label': tr('Name'), onkeydown: e => { if (e.key === 'Enter') rxSave(); } }), h('button', { disabled: o.text ? null : true, onclick: rxSave }, tr('Save'))),
    RX.saved.map(x => h('div', { class: 'rxs' }, h('button', { class: 'txt', title: x.text, onclick: () => { RX.cat = x.cat; RX.lang = x.lang; RX.st[x.cat] = structuredClone(x.st); RX.note = ''; rxView(); } }, x.name), h('span', { class: 'dim sm' }, RXC.find(c => c[0] === x.cat)?.[1]), h('span', { class: 'grow' }), h('button', { class: 'txt', disabled: x.text.length > 250 ? true : null, onclick: () => rxDo('use', x.text) }, tr('Use in game')), ibtn('x', tr('Delete {0}', x.name), async () => { RX.saved = await api.call('regex', 'drop', x.id); rxSide(); }))));
}
async function rxSave() { const i = $('#rxn'), name = i.value.trim(); if (!name || !RX.out?.text) { i.focus(); return; } RX.saved = await api.call('regex', 'save', { name, cat: RX.cat, lang: RX.lang, st: rxS() }); rxSide(); }
function drawRegex() {
  const s = rxS(), lang = h('select', { 'aria-label': tr('Game language'), onchange: e => { RX.lang = e.target.value; rxView(); } }, [['en', 'English'], ['pt', 'Português']].map(([v, l]) => h('option', { value: v, selected: RX.lang === v ? true : null }, l)));
  page('regex', 'Regex', [h('div', { class: 'tabs vtabs' }, RXC.map(([k, l]) => h('button', { class: RX.cat === k ? 'on' : '', 'aria-pressed': String(RX.cat === k), onclick: () => { RX.cat = k; RX.q = ''; RX.note = ''; rxView(); } }, l))), h('label', { class: 'row dim sm' }, tr('Game language'), lang)],
    h('div', { class: 'rx' }, h('div', null, rxDetails(), h('div', { class: 'row wrap rxf' }, h('input', { class: 'rxq', value: RX.q, placeholder: tr('Find a modifier'), 'aria-label': tr('Find a modifier'), oninput: e => { RX.q = e.target.value; rxList(); } }),
      RX.cat === 'gear' && h('select', { 'aria-label': tr('Item type'), title: tr('Shows only the modifiers this item type can have. It doesn’t change the search.'), onchange: e => { rxS().cls = e.target.value; rxList(); } }, h('option', { value: '' }, tr('Any item type')), RX.v.classes.map((l, i) => h('option', { value: i, selected: String(s.cls ?? '') === String(i) ? true : null }, l))),
      h('label', { class: 'row sm' }, h('input', { type: 'checkbox', checked: RX.only ? true : null, onchange: e => { RX.only = e.target.checked; rxList(); } }), tr('Only chosen')), h('label', { class: 'row sm' }, tr('Wanted modifiers:'), h('select', { onchange: e => rxSet('all', e.target.value === 'all') }, h('option', { value: 'any' }, tr('any of them')), h('option', { value: 'all', selected: s.all ? true : null }, tr('all of them'))))), h('div', { id: 'rxl' })), h('div', { id: 'rxo' })));
  rxList(); rxSide();
}
