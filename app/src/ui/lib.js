'use strict';
const LANG = new URLSearchParams(location.search).get('lang') === 'pt' ? 'pt' : 'en', PTL = LANG === 'pt', LOC = PTL ? 'pt-BR' : 'en-US'; document.documentElement.lang = LOC;
/** Textos em inglês no código; português vem de data/pt.js. */
const tr = (s, ...a) => String((PTL && window.PT && window.PT[s]) || s).replace(/\{(\d)\}/g, (_, i) => a[i] ?? '');
const nm = x => (PTL && x.p) || x.n;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
/** Cria elementos sem innerHTML: todo texto vindo do site ou do jogo entra como texto puro. */
function h(tag, a, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(a || {})) { if (v === null || v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (['value', 'checked', 'disabled', 'selected'].includes(k)) e[k] = v; else e.setAttribute(k, v); } e.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false).map(x => (x instanceof Node ? x : document.createTextNode(String(x))))); return e; }
const fill = (e, ...k) => { e.replaceChildren(...k.flat(9).filter(x => x !== null && x !== undefined && x !== false)); return e; };
const NF = [new Intl.NumberFormat(LOC, { maximumFractionDigits: 0 }), new Intl.NumberFormat(LOC, { maximumFractionDigits: 1 }), new Intl.NumberFormat(LOC, { maximumFractionDigits: 2 }), new Intl.NumberFormat(LOC, { maximumFractionDigits: 3 })];
const nf = v => (v === null || v === undefined || !Number.isFinite(+v) ? '-' : NF[Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : Math.abs(v) >= 0.1 ? 2 : 3].format(v));
const CUR = { ex: ['https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lBZGRNb2RUb1JhcmUiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/ad7c366789/CurrencyAddModToRare.png', 'ex'], div: ['https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lNb2RWYWx1ZXMiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/2986e220b3/CurrencyModValues.png', 'div'] };
const curImg = (src, alt) => { if (!src) return h('span', { class: 'dim' }, ' ' + alt); const i = h('img', { class: 'cur', src, alt, title: alt }); i.addEventListener('error', () => i.replaceWith(h('span', { class: 'dim' }, ' ' + alt)), { once: true }); return i; };
/** Mostra em divine quando vale 1 ou mais (ou na moeda escolhida em Ajustes). */
function unit(ex, rates, show = window.SHOW || 'auto') { const d = rates?.divine; return d && (show === 'divine' || (show === 'auto' && ex >= d)) ? ['div', ex / d] : ['ex', ex]; }
const money = (ex, rates, show) => { if (ex === null || ex === undefined) return h('span', { class: 'dim' }, '-'); const [u, v] = unit(ex, rates, show); return h('span', { class: 'price num' }, nf(v), ' ', curImg(CUR[u][0], CUR[u][1])); };
const range = (a, b, rates) => { const [u, v] = unit(b, rates), k = u === 'div' ? rates.divine : 1; const x = nf(a / k), y = nf(v); return h('span', { class: 'price num' }, x === y ? x : tr('{0} to {1}', x, y), ' ', curImg(CUR[u][0], CUR[u][1])); };
const ago = t => { const m = Math.max(0, (Date.now() - t) / 6e4); return m < 1 ? tr('now') : m < 60 ? `${Math.floor(m)} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`; };
const pct = v => (v === null || v === undefined ? h('span', { class: 'faint' }, '-') : h('span', { class: v > 0.005 ? 'good' : v < -0.005 ? 'bad' : 'dim' }, (v > 0 ? '+' : '') + NF[Math.abs(v) < 0.1 ? 1 : 0].format(v * 100) + '%'));
const svgEl = (t, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); return e; };
const icon = d => { const s = svgEl('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }); s.append(svgEl('path', { d })); return s; };
const ICO = { x: 'M3.5 3.5l9 9M12.5 3.5l-9 9', pin: 'M6 2h4l-.5 5 2.5 2.5H4L6.500 7zM8 9.500V14', home: 'M2.500 7.500L8 3l5.500 4.500V13h-11z', min: 'M3 8h10', max: 'M3.500 3.500h9v9h-9z' };
const ibtn = (i, title, onclick) => h('button', { class: 'ibtn', title, 'aria-label': title, onclick }, icon(ICO[i]));
function spark(v, w = 90, hh = 24) { const s = svgEl('svg', { width: w, height: hh, viewBox: `0 0 ${w} ${hh}`, 'aria-hidden': 'true' }); if (v.length < 2) return s; const a = Math.min(...v), b = Math.max(...v), k = b - a || 1; const up = v.at(-1) >= v[0]; s.append(svgEl('polyline', { points: v.map((y, i) => `${(i / (v.length - 1) * (w - 4) + 2).toFixed(1)},${(hh - 3 - (y - a) / k * (hh - 6)).toFixed(1)}`).join(' '), fill: 'none', stroke: up ? '#8fc475' : '#e27a62', 'stroke-width': 1.5, 'stroke-linejoin': 'round' })); return s; }
/** Gráfico de preço por hora, com leitura ao passar o mouse. */
function chart(series, rates, { height = 190, useDiv } = {}) {
  const box = h('div', { style: 'position:relative' }); if (series.length < 2) return fill(box, h('p', { class: 'dim sm' }, tr('Not much history yet. It grows every hour.')));
  const key = useDiv ? 'div' : 'ex', W = 420, H = height, L = 46, R = 8, T = 10, B = 22; const s = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': tr('Price history'), style: 'display:block' });
  const v = series.map(p => p[key]); let a = Math.min(...v), b = Math.max(...v); if (a === b) { a *= 0.95; b *= 1.05; } const pad = (b - a) * 0.08; a = Math.max(0, a - pad); b += pad; const t0 = series[0].h, t1 = series.at(-1).h; const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = y => T + (b - y) / (b - a) * (H - T - B);
  const txt = (x, y, t, an) => { const e = svgEl('text', { x, y, fill: '#9aa3a8', 'font-size': 14, 'text-anchor': an }); e.textContent = t; return e; };
  for (let i = 0; i < 4; i++) { const y = a + (b - a) * (i + 0.5) / 4; s.append(svgEl('line', { x1: L, x2: W - R, y1: Y(y), y2: Y(y), stroke: '#2b3533' }), txt(L - 6, Y(y) + 4, nf(y), 'end')); }
  const day = t => new Date(t * 1000).toLocaleDateString(LOC, { day: '2-digit', month: '2-digit' }), hr = t => new Date(t * 1000).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }), long = t1 - t0 > 40 * 3600;
  for (let i = 0; i < 4; i++) { const t = t0 + (t1 - t0) * i / 3; s.append(txt(X(t), H - 6, long ? day(t) : hr(t), i === 0 ? 'start' : i === 3 ? 'end' : 'middle')); }
  s.append(svgEl('polyline', { points: series.map(p => `${X(p.h).toFixed(1)},${Y(p[key]).toFixed(1)}`).join(' '), fill: 'none', stroke: '#f2b632', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  const line = svgEl('line', { y1: T, y2: H - B, stroke: '#ffffff', visibility: 'hidden' }), dot = svgEl('circle', { r: 3.5, fill: '#f2b632', stroke: '#0b0f10', 'stroke-width': 2, visibility: 'hidden' }); s.append(line, dot);
  const read = h('div', { class: 'sm dim num', style: 'min-height:18px;margin-top:4px' }); const show = p => { read.textContent = tr('{0} {1}: {2} {3}, {4} traded that hour', day(p.h), hr(p.h), nf(p[key]), useDiv ? 'div' : 'ex', nf(p.q)); };
  s.addEventListener('mousemove', e => { const r = s.getBoundingClientRect(), t = t0 + ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (t1 - t0); const p = series.reduce((m, q) => (Math.abs(q.h - t) < Math.abs(m.h - t) ? q : m)); line.setAttribute('x1', X(p.h)); line.setAttribute('x2', X(p.h)); dot.setAttribute('cx', X(p.h)); dot.setAttribute('cy', Y(p[key])); line.setAttribute('visibility', 'visible'); dot.setAttribute('visibility', 'visible'); show(p); });
  show(series.at(-1)); return fill(box, s, read);
}
const TYPE = { pseudo: tr('total'), implicit: tr('implicit'), fractured: tr('fractured'), desecrated: tr('desecrated'), crafted: tr('crafted'), enchant: tr('enchant'), rune: tr('rune'), sanctum: tr('relic'), skill: tr('skill') };
const LISTING = [['securable', tr('Instant buyout')], ['available', tr('Instant or online')], ['online', tr('Online only')], ['any', tr('All')]];
const select = (opts, value, onchange, a = {}) => h('select', { ...a, onchange: e => onchange(e.target.value) }, opts.map(([v, t]) => h('option', { value: v, selected: v === (value ?? '') }, t)));
const link = (label, url) => h('button', { class: 'txt sm', onclick: () => api.call('open', url).catch(() => {}) }, label);

/** Editor de filtros usado na avaliação e na busca manual. */
function filterEditor(model, onEnter, collapsed = false) {
  const num = (o, k, ph) => h('input', { type: 'number', step: 'any', placeholder: ph, value: o[k] ?? '', 'aria-label': ph === tr('min') ? tr('Minimum') : tr('Maximum'), oninput: e => { o[k] = e.target.value === '' ? undefined : +e.target.value; if (!o.on) { o.on = true; const r = e.target.closest('.f'); r.classList.add('on'); $('input[type=checkbox]', r).checked = true; } }, onkeydown: e => e.key === 'Enter' && onEnter() });
  const line = (o, text, badges, nums = true, extra) => { const r = h('div', { class: 'f' + (o.on ? ' on' : '') }, h('input', { type: 'checkbox', checked: !!o.on, 'aria-label': text, onchange: e => { o.on = e.target.checked; r.classList.toggle('on', o.on); } }), h('label', { class: 't', onclick: e => { if (e.target.closest('button')) return; $('input[type=checkbox]', r).click(); } }, badges, text, extra), nums ? num(o, 'min', tr('min')) : h('span'), nums ? num(o, 'max', tr('max')) : h('span')); return r; };
  const out = [], x = model.misc || {};
  for (const [k, l] of [['mapTier', tr('Waystone tier')], ['ilvl', tr('Item level')], ['sockets', tr('Sockets')], ['quality', tr('Quality')], ['gemLevel', tr('Gem level')], ['gemSockets', tr('Gem sockets')]]) if (x[k]) out.push(line(x[k], l));
  for (const p of model.props) out.push(line(p, p.label + (p.value ? ` ${nf(p.value)}` : '')));
  for (const s of model.stats) { const b = []; if (s.tier) b.push(h('span', { class: `badge t-${s.tier}`, title: tr('Modifier tier') }, 'T' + s.tier)); if (TYPE[s.type]) b.push(h('span', { class: `badge y-${s.type}` }, TYPE[s.type])); out.push(line(s, s.text, b, s.option === undefined && (s.value !== null && s.value !== undefined || s.manual), s.manual ? h('button', { class: 'txt sm', title: tr('Kick'), onclick: () => { model.stats.splice(model.stats.indexOf(s), 1); onEnter('redraw'); } }, tr('remove')) : null)); }
  if (!collapsed) return h('div', { class: 'filters' }, out);
  const off = out.filter(r => !r.classList.contains('on')); if (off.length < 3) return h('div', { class: 'filters' }, out);
  const box = h('div', { class: 'filters' }, out.filter(r => r.classList.contains('on')), h('button', { class: 'txt sm', style: 'margin:3px 0 0 16px', onclick: () => { onEnter('expand'); } }, tr('Show {0} more filters', off.length))); return box;
}
function estimateBox(e, rates, instant) {
  if (!e) return h('div', { class: 'dim' }, tr('Not enough listings for an estimate.'));
  return [h('div', { class: 'row', style: 'align-items:baseline;gap:12px' }, h('span', { class: 'big' }, money(e.mid, rates)), h('span', { class: 'dim' }, tr('from '), range(e.low, e.high, rates))),
    h('div', { class: 'sm dim', style: 'margin-top:5px' }, instant ? tr('Instant estimate from the local model, using {0} similar items you\'ve seen. Confidence: {1}.', e.n, tr(e.level)) : tr('{0} {1} sampled. Confidence: {2}.{3}', e.n, e.n === 1 ? tr('seller') : tr('sellers'), e.level, e.removed?.length ? ` ${e.removed.length} ${e.removed.length === 1 ? tr('suspicious price ignored') : tr('suspicious prices ignored')}.` : ''))];
}
function listingTable(r) {
  const bad = new Set(r.estimate?.removed || []);
  return h('table', null, h('thead', null, h('tr', null, h('th', null, tr('Price')), h('th', { class: 'r' }, tr('Match')), h('th', { class: 'r' }, tr('Level')), h('th', null, tr('Seller')), h('th', { class: 'r' }, tr('Listed')))), h('tbody', null, r.rows.map(l => h('tr', { class: bad.has(l.id) || l.gone ? 'out' : '', title: [l.name, l.type, ...l.mods.map(m => m.text), l.gone ? tr('(sold)') : bad.has(l.id) ? tr('(suspicious price, left out of the estimate)') : ''].filter(Boolean).join('\n') },
    h('td', { class: 'price' }, l.price ? [nf(l.price.amount), ' ', curImg(l.curIcon, l.curName || l.price.currency)] : '-'), h('td', { class: 'r dim' }, Math.round(l.sim * 100) + '%'), h('td', { class: 'r dim' }, l.ilvl || '-'), h('td', { class: 'cut', style: 'max-width:120px' }, l.instant ? h('span', { class: 'badge y-pseudo', title: tr('Instant buyout, no whisper') }, tr('instant')) : h('span', { class: l.online ? '' : 'faint' }, l.seller.split('#')[0])), h('td', { class: 'r dim' }, ago(l.at))))));
}

/** Ficha de uma node do Atlas: boss, como chegar e loot próprio com preço. */
function nodeCard(n, refresh) {
  const row = d => { const val = d.ex !== null ? money(d.ex, n.rates) : d.checked ? h('span', { class: 'faint sm' }, tr('no listings')) : d.canSearch ? h('button', { class: 'sm', onclick: async e => { const b = e.target; b.disabled = true; b.textContent = tr('Searching…'); try { refresh(await api.call('dropPrice', n.id, d.name)); } catch (x) { b.textContent = tr('Try again'); b.title = x.message; b.disabled = false; } } }, tr('Get price')) : h('span', { class: 'faint' }, '-');
    return h('div', { class: 'row', style: 'padding:7px 0;border-top:1px solid var(--bd)' }, d.icon && h('img', { src: d.icon, alt: '', style: 'width:30px;height:30px;object-fit:contain;flex:none', onerror: e => e.target.remove() }), h('div', { class: 'grow' }, h('span', { class: d.unique ? 'r-unique' : '' }, d.name), d.unique && d.base && h('span', { class: 'faint sm' }, '  ' + d.base), PTL && d.pt && d.pt !== d.name && h('div', { class: 'faint sm' }, d.pt)), d.always && h('span', { class: 'badge y-pseudo' }, tr('guaranteed')), !d.sure && h('span', { class: 'badge', title: tr('Only one source lists it, or sources disagree') }, tr('unsure')), val); };
  return h('div', null, n.boss.length ? h('div', { style: 'line-height:1.45' }, h('b', null, n.boss.join(', '))) : null, n.how && h('p', { class: 'dim', style: 'margin:5px 0;line-height:1.45' }, tr(n.how)), n.note && h('p', { style: 'margin:5px 0;line-height:1.45' }, tr(n.note)),
    n.common ? h('p', { class: 'dim', style: 'line-height:1.45' }, tr('Regular map. No exclusive loot found for this boss: it uses the core drop pool.')) : null, n.drops.length ? h('div', { style: 'margin-top:10px' }, n.drops.map(row)) : null);
}
