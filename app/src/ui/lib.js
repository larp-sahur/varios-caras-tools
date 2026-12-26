'use strict';
const LANG = new URLSearchParams(location.search).get('lang') === 'pt' ? 'pt' : 'en', PTL = LANG === 'pt', LOC = PTL ? 'pt-BR' : 'en-US'; document.documentElement.lang = LOC;
/** Textos em inglês no código; português vem de data/pt.js. */
const tr = (s, ...a) => String((PTL && window.PT && window.PT[s]) || s).replace(/\{(\d)\}/g, (_, i) => a[i] ?? '');
const nm = x => (PTL && x.p) || x.n;
/** Uma sugestão de item: imagem, nome e, nos únicos, a base embaixo, como no jogo. */
const sgItem = (x, s = 28) => [itemImg({ ...x, quiet: 1 }, s), h('span', { class: 'sgn' }, h('span', { class: x.kind === 'U' ? 'r-unique' : '' }, nm(x)), x.kind === 'U' && x.bases?.length ? h('span', { class: 'dim sm' }, x.bases.join(tr(' or '))) : PTL && x.p && x.p !== x.n ? h('span', { class: 'faint sm' }, x.n) : null)];
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
/** Cria elementos sem innerHTML: todo texto vindo do site ou do jogo entra como texto puro. */
function h(tag, a, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(a || {})) { if (v === null || v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (['value', 'checked', 'disabled', 'selected'].includes(k)) e[k] = v; else e.setAttribute(k, v); } e.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false).map(x => (x instanceof Node ? x : document.createTextNode(String(x))))); return e; }
const fill = (e, ...k) => { e.replaceChildren(...k.flat(9).filter(x => x !== null && x !== undefined && x !== false)); return e; };
const NF = [new Intl.NumberFormat(LOC, { maximumFractionDigits: 0 }), new Intl.NumberFormat(LOC, { maximumFractionDigits: 1 }), new Intl.NumberFormat(LOC, { maximumFractionDigits: 2 }), new Intl.NumberFormat(LOC, { maximumFractionDigits: 3 })];
const nf = v => (v === null || v === undefined || !Number.isFinite(+v) ? '-' : NF[Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : Math.abs(v) >= 0.1 ? 2 : 3].format(v));
const CUR = { ex: ['https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lBZGRNb2RUb1JhcmUiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/ad7c366789/CurrencyAddModToRare.png', 'ex'], div: ['https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lNb2RWYWx1ZXMiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/2986e220b3/CurrencyModValues.png', 'div'], chaos: ['https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lSZXJvbGxSYXJlIiwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/c0ca392a78/CurrencyRerollRare.png', 'chaos'] };
const curImg = (src, alt) => { if (src && window.iconSrc) src = window.iconSrc(src); if (!src) return h('span', { class: 'dim' }, ' ' + alt); const i = h('img', { class: 'cur', src, alt, title: alt }); i.addEventListener('error', () => i.replaceWith(h('span', { class: 'dim' }, ' ' + alt)), { once: true }); return i; };
/** Mostra em divine quando vale 1 ou mais (ou na moeda escolhida em Ajustes). */
function unit(ex, rates, show = window.SHOW || 'auto') { const d = rates?.divine; if (show === 'chaos' && rates?.chaos) return ['chaos', ex / rates.chaos]; return d && (show === 'divine' || (show === 'auto' && ex >= d)) ? ['div', ex / d] : ['ex', ex]; }
const money = (ex, rates, show) => { if (ex === null || ex === undefined) return h('span', { class: 'dim' }, '-'); const [u, v] = unit(ex, rates, show); return h('span', { class: 'price num' }, nf(v), ' ', curImg(CUR[u][0], CUR[u][1])); };
const range = (a, b, rates) => { const [u, v] = unit(b, rates), k = u === 'div' ? rates.divine : u === 'chaos' ? rates.chaos : 1; const x = nf(a / k), y = nf(v); return h('span', { class: 'price num' }, x === y ? x : tr('{0} to {1}', x, y), ' ', curImg(CUR[u][0], CUR[u][1])); };
const ago = t => { const m = Math.max(0, (Date.now() - t) / 6e4); return m < 1 ? tr('now') : m < 60 ? `${Math.floor(m)} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`; };
const pct = v => (v === null || v === undefined ? h('span', { class: 'faint' }, '-') : h('span', { class: v > 0.005 ? 'good' : v < -0.005 ? 'bad' : 'dim' }, (v > 0 ? '+' : '') + NF[Math.abs(v) < 0.1 ? 1 : 0].format(v * 100) + '%'));
const svgEl = (t, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); return e; };
const icon = d => { const s = svgEl('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }); s.append(svgEl('path', { d })); return s; };
const ICO = { x: 'M3.5 3.5l9 9M12.5 3.5l-9 9', pin: 'M6 2h4l-.5 5 2.5 2.5H4L6.500 7zM8 9.500V14', home: 'M2.500 7.500L8 3l5.500 4.500V13h-11z', min: 'M3 8h10', max: 'M3.500 3.500h9v9h-9z' };
const ibtn = (i, title, onclick) => h('button', { class: 'ibtn', title, 'aria-label': title, onclick }, icon(ICO[i]));
/** Desenhos próprios, em traço, para abas e para item sem imagem. */
const GL = {
  orb: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM8.500 10.500a4 4 0 0 1 4-3', ess: 'M12 3c3 4 5.500 6.500 5.500 10.500a5.500 5.500 0 0 1-11 0C6.500 10.500 9.500 8.500 12 3zM12 12.500c1.500 1.500 2 2.300 2 3.300a2 2 0 0 1-4 0c0-1 .8-1.800 2-3.300z', rune: 'M7 3h10l2 4v10l-2 4H7l-2-4V7zM12 7v10M12 9l3 2.500M12 13l-3 2.500', omen: 'M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z', gem: 'M7 4h10l4 5-9 11L3 9zM3 9h18M9 9l3 11 3-11', key: 'M8 4a4.500 4.500 0 1 0 0 9a4.500 4.500 0 0 0 0-9zM11.500 11.500L20 20M17 17l2.500-2.500M14.500 14.500l2-2', bone: 'M8.500 15.500l7-7M8.500 15.500a2.500 2.500 0 1 0-3 .5a2.500 2.500 0 1 0 2.500 3a2.500 2.500 0 0 0 .5-3.500zM15.500 8.500a2.500 2.500 0 1 0 3-.5a2.500 2.500 0 1 0-2.500-3a2.500 2.500 0 0 0-.5 3.500z', metal: 'M6 8h12l3 9H3zM6 8l2 4h8l2-4M8 12l-5 5M16 12l5 5',
  sword: 'M20 4l-9 9M20 4l-1 4-7 7M20 4l-4 1-7 7M7 11l6 6M9.500 14.500L4 20', bow: 'M6 3c8 2 13 7 15 15M6 3l15 15M4 20l10-10M4 20v-4M4 20h4', staff: 'M5 21l9.500-11M17 3a4 4 0 1 0 0 8a4 4 0 0 0 0-8z', chest: 'M8 4L4 6l1 5 2 .5V20h10v-8.500l2-.5 1-5-4-2c-1 2-2 3-4 3s-3-1-4-3z', helm: 'M5 19v-8a7 7 0 0 1 14 0v8h-5v-5h-4v5zM12 4v6', boots: 'M8 4h6v9l6 3v4H8zM8 17h12', gloves: 'M8 20v-5l-4-5 2-1.500 3 3V4h2.500v6V3.500H14V10V5h2.500v6V8H19v6l-2 6z', shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM12 3v18',
  ring: 'M12 9a6 6 0 1 0 0 12a6 6 0 0 0 0-12zM9 3h6l1.500 2.500L12 9 7.500 5.500z', amulet: 'M5 3c0 6 3 9 7 10c4-1 7-4 7-10M12 13l3 3.500-3 4.500-3-4.500z', belt: 'M8 9H2v6h6M16 9h6v6h-6M8 7h8v10H8zM12 10v4', flask: 'M9.500 3h5M10.500 3v5L6 16a3.500 3.500 0 0 0 3 5h6a3.500 3.500 0 0 0 3-5l-4.500-8V3M8 14h8', map: 'M5 3h14v18H5zM8 7h8M8 11h5M11 14l5 4M16 14l-5 4', jewel: 'M12 3l8 5v8l-8 5-8-5V8zM4 8l8 4 8-4M12 12v9',
  building: 'M4 20h16M6 20V9l6-5 6 5v11M10 20v-5h4v5M9 11h6', chars: 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM4 21c0-4.500 3.500-7 8-7s8 2.500 8 7', ritual: 'M12 3l7 6-2.500 9.500h-9L5 9zM12 3v7M5 9l7 3 7-3M12 12v6.500', mercado: 'M3 3v18h18M7 15l4-5 3 3 6-8', busca: 'M10 4a6 6 0 1 0 0 12a6 6 0 0 0 0-12zM14.500 14.500L20 20', stash: 'M3 4h18v16H3zM9 4v16M15 4v16M3 9.300h18M3 14.600h18', lucro: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 16.500v-9M8.500 11L12 7.500l3.500 3.500', craft: 'M4 20l9-9M9 7l5-4 7 7-4 4-2-2-1 1-4-4z', avaliacoes: 'M4 4h8l8.500 8.500-8 8L4 12zM8 8h.01', trocas: 'M4 8h15l-4-4M20 16H5l4 4', atlas: 'M6 4a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM18 8a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM9 16a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM8 6.700l8 2.600M16.500 11.500l-6 5M6.500 8l2 8', valor: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 7.500a4.500 4.500 0 1 0 0 9a4.500 4.500 0 0 0 0-9zM12 10v4', ajustes: 'M4 7h8M18 7h2M15 4.500v5M4 12h2M12 12h8M9 9.500v5M4 17h8M18 17h2M15 14.500v5',
};
const glyph = (k, size = 24) => { const s = svgEl('svg', { width: size, height: size, viewBox: '0 0 24 24', class: 'gly', 'aria-hidden': 'true' }); s.append(svgEl('path', { d: GL[k] || GL.orb })); return s; };
const GCLS = [[/^(Bow|Crossbow|Quiver|bows|quivers)$/, 'bow'], [/Staff|staff|Wand|Sceptre|Talisman/, 'staff'], [/Sword|Axe|Mace|Dagger|Claw|Spear|Flail|swords/, 'sword'], [/Body Armour|chests/, 'chest'], [/Helmet|helmets/, 'helm'], [/Boots|boots/, 'boots'], [/Gloves|gloves/, 'gloves'], [/Shield|Buckler|Focus|Targe/, 'shield'], [/Ring|rings/, 'ring'], [/Amulet|amulets/, 'amulet'], [/Belt|belts/, 'belt'], [/Flask|Charm/, 'flask'], [/Jewel/, 'jewel'], [/Gem|gem/, 'gem'], [/Omen/, 'omen'], [/SoulCore|Rune/, 'rune'], [/Key/, 'key'], [/Map|Tower|Breachstone|Logbook|Relic/, 'map']];
function glyphKey(x) { const n = x.n || '', c = x.c || x.cat || ''; if (/Essence of/.test(n)) return 'ess'; if (/^Omen of|Saga$/.test(n)) return 'omen'; if (/Jawbone|Collarbone|Cranium|Vertebrae|(^| )Rib$/.test(n)) return 'bone'; if (/^Bloodvial|Liquid /.test(n)) return 'flask'; for (const [re, k] of GCLS) if (re.test(c)) return k; if (/(Iron|Hide|Gold|Leather|Silver|Copper|Alloy|Bloodstone|Thread|Resin)$/.test(n)) return 'metal'; if (/Rune|Core of/.test(n)) return 'rune'; return 'orb'; }
/** Imagem do item; sem imagem, ou se ela falhar, entra o desenho da categoria. */
function itemImg(x, size = 28) { const tag = e => { if (!x.quiet && (x.n || x.card)) TIPS.set(e, { n: x.n, icon: x.icon, c: x.c, card: x.card, hit: x.hit, note: x.note }); return e; }; const g = () => tag(h('span', { class: 'ii', style: `width:${size}px;height:${size}px` }, glyph(glyphKey(x), Math.round(size * 0.82)))); if (!x.icon) return g(); const i = h('img', { class: 'ii', src: x.icon, alt: '', loading: 'lazy', style: `width:${size}px;height:${size}px` }); i.addEventListener('error', () => i.replaceWith(g()), { once: true }); return tag(i); }
/** Número mostrado. O interno (package.json) só pode crescer, senão o atualizador ignora: a 1.0 é a 2.0.0 por dentro, a 1.1 é a 2.1.0. Antes da 2.0.0 os dois eram iguais. */
const verText = v => String(v || '').replace(/^\d+/, m => (m > 1 ? m - 1 : m)).replace(/^(\d+\.\d+)\.0$/, '$1');
function spark(v, w = 90, hh = 24) { const s = svgEl('svg', { width: w, height: hh, viewBox: `0 0 ${w} ${hh}`, 'aria-hidden': 'true' }); if (v.length < 2) return s; const a = Math.min(...v), b = Math.max(...v), k = b - a || 1; const up = v.at(-1) >= v[0]; s.append(svgEl('polyline', { points: v.map((y, i) => `${(i / (v.length - 1) * (w - 4) + 2).toFixed(1)},${(hh - 3 - (y - a) / k * (hh - 6)).toFixed(1)}`).join(' '), fill: 'none', stroke: up ? '#8fc475' : '#e27a62', 'stroke-width': 1.5, 'stroke-linejoin': 'round' })); return s; }
/** Gráfico de preço por hora, com leitura ao passar o mouse. */
function chart(series, rates, { height = 190, useDiv } = {}) {
  const box = h('div', { style: 'position:relative' }); if (series.length < 2) return fill(box, h('p', { class: 'dim sm' }, tr('Not much history yet. It grows every hour.')));
  const key = useDiv ? 'div' : 'ex', W = 420, H = height, L = 46, R = 8, T = 10, B = 22; const s = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': tr('Price history'), style: 'display:block' });
  const v = series.map(p => p[key]); let a = Math.min(...v), b = Math.max(...v); if (a === b) { a *= 0.95; b *= 1.05; } const pad = (b - a) * 0.08; a = Math.max(0, a - pad); b += pad; const t0 = series[0].h, t1 = series.at(-1).h; const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = y => T + (b - y) / (b - a) * (H - T - B);
  const txt = (x, y, t, an) => { const e = svgEl('text', { x, y, fill: '#9aa3a8', 'font-size': 12, 'text-anchor': an }); e.textContent = t; return e; };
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
  const line = (o, text, badges, nums = true, extra) => { const r = h('div', { class: 'f' + (o.on ? ' on' : '') }, h('input', { type: 'checkbox', checked: !!o.on, 'aria-label': text, onchange: e => { o.on = e.target.checked; o.skip = false; r.classList.toggle('on', o.on); } }), h('label', { class: 't', onclick: e => { if (e.target.closest('button')) return; $('input[type=checkbox]', r).click(); } }, badges, text, mult(o), extra), nums ? num(o, 'min', tr('min')) : h('span'), nums ? num(o, 'max', tr('max')) : h('span')); return r; };
  // relevância para o preço, e quanto o atributo multiplica o valor quando isso já foi medido
  const REL = { key: tr('Key'), good: tr('Good'), low: tr('Low') }, rel = o => o.lv && (o.score > 0) && h('span', { class: 'badge rel-' + o.lv, title: [{ key: tr('Matters a lot for the price'), good: tr('Helps the price'), low: tr('Adds little to the price') }[o.lv], o.why].filter(Boolean).join(': ') }, REL[o.lv]);
  const mult = o => (o.mult ? h('span', { class: 'mult num ' + (o.mult.x >= 1.05 ? 'good' : o.mult.x < 0.95 ? 'bad' : 'dim'), title: o.mult.why }, ' ×' + nf(Math.round(o.mult.x * 100) / 100)) : null);
  const out = [], x = model.misc || {}, byRel = [...model.stats].sort((a, b) => !!a.covered - !!b.covered || (b.score ?? -1) - (a.score ?? -1));
  for (const [k, l] of [['mapTier', tr('Waystone tier')], ['ilvl', tr('Item level')], ['sockets', tr('Sockets')], ['quality', tr('Quality')], ['gemLevel', tr('Gem level')], ['gemSockets', tr('Gem sockets')]]) if (x[k]) out.push(line(x[k], l));
  for (const p of model.props) out.push(line(p, p.label + (p.value ? ` ${nf(p.value)}` : ''), p.on || p.lv !== 'low' ? rel(p) : null));
  for (const s of byRel) { const b = [rel(s)]; if (s.tier) b.push(h('span', { class: `badge t-${s.tier}`, title: tr('Modifier tier') }, 'T' + s.tier)); if (TYPE[s.type]) b.push(h('span', { class: `badge y-${s.type}` }, TYPE[s.type])); out.push(line(s, s.text, b, s.option === undefined && (s.value !== null && s.value !== undefined || s.manual), s.manual ? h('button', { class: 'txt sm', title: tr('Kick'), onclick: () => { model.stats.splice(model.stats.indexOf(s), 1); onEnter('redraw'); } }, tr('remove')) : null)); }
  if (!collapsed) return h('div', { class: 'filters' }, out);
  const off = out.filter(r => !r.classList.contains('on')); if (off.length < 3) return h('div', { class: 'filters' }, out);
  const box = h('div', { class: 'filters' }, out.filter(r => r.classList.contains('on')), h('button', { class: 'txt sm', style: 'margin:3px 0 0 16px', onclick: () => { onEnter('expand'); } }, tr('Show {0} more filters', off.length))); return box;
}
function estimateBox(e, rates, instant) {
  if (!e) return h('div', { class: 'dim' }, tr('Not enough listings for an estimate.'));
  return [h('div', { class: 'row', style: 'align-items:baseline;gap:12px' }, h('span', { class: 'big' }, money(e.mid, rates)), h('span', { class: 'dim' }, tr('from '), range(e.low, e.high, rates))),
    h('div', { class: 'sm dim', style: 'margin-top:5px' }, instant ? tr('Instant estimate from the local model, using {0} similar items you\'ve seen. Confidence: {1}.', e.n, tr(e.level)) : tr('{0} {1} sampled. Confidence: {2}.{3}', e.n, e.n === 1 ? tr('seller') : tr('sellers'), tr(e.level), e.removed?.length ? ` ${e.removed.length} ${e.removed.length === 1 ? tr('suspicious price ignored') : tr('suspicious prices ignored')}.` : ''))];
}
const VCOL = { '-1': 'pl', 0: '', 1: 'r-magic', 4: 'v-fire', 5: 'v-cold', 6: 'v-ligh', 7: 'v-chaos' };
const segs = l => l.map(([t, c]) => h('span', { class: VCOL[c] ?? '' }, c === -1 ? kwText(t) : t));
const FLAGN = { Unidentified: tr('Unidentified'), Corrupted: tr('Corrupted'), 'Twice Corrupted': tr('Twice Corrupted'), Mirrored: tr('Mirrored'), Sanctified: tr('Sanctified'), Desecrated: tr('Desecrated') };
const MODN = { enchant: tr('Enchant'), rune: tr('Augment'), implicit: tr('Implicit'), fractured: tr('Fractured'), desecrated: tr('Desecrated'), crafted: tr('Crafted'), mutated: tr('Mutated') };
/** Corpo do item como no site: propriedades, requisitos e cada modificador com tier e faixa. `hit` = ids pesquisados; `ln` = torna as linhas clicáveis (busca). */
function itemBody(c, hit, ln) {
  const at = (cls, s) => { const a = ln && s ? ln(s) : {}; return { ...a, class: [cls, a.class].filter(Boolean).join(' ') || null }; }, pk = p => (ln && PROPK[p[0]?.[0]?.replace(/: $/, '')]) || null;
  const rng = t => t.range.map(([a, b]) => `${nf(a)}-${nf(b)}`).join(' / '); const mod = m => h('div', at('cm c-' + m.type + (hit?.has(m.id) ? ' hit' : ''), ln && modLine(m)), h('span', { class: 'ct', title: m.tiers.map(t => [t.name, t.lvl && tr('level {0}', t.lvl)].filter(Boolean).join(', ')).join('\n') }, m.tiers.map(t => t.tier).filter(Boolean).join('+') || (MODN[m.type] ? MODN[m.type] : '')), h('span', { class: 'cx' }, m.slot && h('span', { class: 'faint sm' }, m.slot + ': '), kwText(m.text, c.kw)), h('span', { class: 'cr' }, m.tiers.map(rng).filter(Boolean).join(' + ')), (e => e && exBox(e))(explain(m.text)));
  const top = c.mods.filter(m => ['enchant', 'rune', 'implicit'].includes(m.type)), rest = c.mods.filter(m => !top.includes(m)); const block = (...x) => { const y = x.flat(3).filter(Boolean); return y.length ? h('div', { class: 'cb' }, y) : null; };
  return h('div', { class: 'cc' }, h('div', { class: 'cn r-' + c.rarity }, c.name && h('div', null, c.name), h('div', null, c.type)),
    block(c.props.map(p => h('div', at('', pk(p) && { key: pk(p), label: p[0][0].replace(/: $/, ''), v: parseFloat(p[1]?.[0]) || 0 }), segs(p))), c.dps > 0 && h('div', { class: 'cd' }, [[tr('DPS'), c.dps, 'dps'], [tr('Physical'), c.pdps, 'pdps'], [tr('Elemental'), c.edps, 'edps']].filter(x => x[1]).map(([a, b, k]) => h('span', at('', { key: k, label: k === 'dps' ? a : a + ' ' + tr('DPS'), v: b }), h('span', { class: 'pl' }, a + ' '), nf(b))))),
    block(c.ilvl > 0 && h('div', at('', { key: 'ilvl', label: tr('Item Level'), v: c.ilvl }), h('span', { class: 'pl' }, tr('Item Level') + ': '), c.ilvl), c.reqs.length > 0 && h('div', null, h('span', { class: 'pl' }, tr('Requires') + ' '), c.reqs.map((q, i) => [i ? h('span', { class: 'pl' }, ', ') : null, segs(q.map(([t, k]) => [t.replace(/: $/, ' '), k]))])), c.sockets > 0 && h('div', null, h('span', { class: 'pl' }, tr('Sockets') + ': '), c.sockets, c.socketed.length > 0 && h('span', { class: 'pl' }, ` (${c.socketed.map(s => s.n).join(', ')})`))),
    block(c.skills.map(p => h('div', null, segs(p)))), block(top.map(mod)), block(rest.map(mod)), c.pool && block(h('div', { class: 'pl' }, tr('Rolls from {0} possible modifiers:', c.pool.n)), c.pool.l.map(x => h('div', { class: 'r-magic' }, kwText(x), (e => e && exBox(e))(explain(x)))), c.pool.n > c.pool.l.length && h('div', { class: 'pl' }, tr('and {0} more', c.pool.n - c.pool.l.length))), block(c.flags.map(f => h('div', { class: f === 'Mirrored' ? 'r-magic' : f === 'Sanctified' ? 'r-rare' : 'bad' }, FLAGN[f] || f))), c.desc && h('div', { class: 'cb pl', style: 'white-space:pre-line' }, kwText(c.desc, c.kw)), c.flavour && h('div', { class: 'cb r-unique' }, c.flavour));
}
/* ---- tooltips: itens em qualquer tela, palavras-chave dentro delas e trava com Alt (liga/desliga); Shift explica as palavras sublinhadas */
const TIPS = new WeakMap(), INFO = new Map(); let KW = null, KWD = null, KRE = null, alt = false, shift = false, over = null, tips = [], src = null, wait = 0;
const kwLoad = () => (KW ??= api.call('keywords').then(d => { d.terms = new Map(); d.byName = new Map(Object.entries(d.kw).filter(([, v]) => !/UNUSED/.test(v[0])).map(([k, v]) => [v[0], k])); const add = (t, id) => { if (t.length > 3 && !/^Skills?$/.test(t) && d.kw[id] && !d.terms.has(t)) d.terms.set(t, id); }; for (const id in d.kw) add(d.kw[id][0], id); for (const t in d.alias) add(t, d.alias[t]); const esc = [...d.terms.keys()].sort((a, b) => b.length - a.length).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); for (const n in d.sk) if (!d.kw['sk:' + n]) d.kw['sk:' + n] = [n, d.sk[n]]; KRE = new RegExp(`(?<!\\w)(?:${esc.join('|')})(?!\\w)`, 'g'); KWD = d; }).catch(() => { KW = null; }));
const AFF = /^Grants (Lesser|Moderate|Greater) (\w+) Affinity$/i, AFTAG = { fire: tr('Fire'), cold: tr('Cold'), lightning: tr('Lightning'), chaos: tr('Chaos'), physical: tr('Physical'), minion: tr('Minion'), life: tr('Life'), mana: tr('Mana'), armour: tr('Armour'), evasion: tr('Evasion'), energy_shield: tr('Energy shield'), critical: tr('Critical'), speed: tr('Speed'), aura: tr('Aura'), attack: tr('Attack'), caster: tr('Caster'), resistance: tr('Resistance'), ailment: tr('Ailment'), curse: tr('Curse') };
/** Linha que só dá o nome de outra coisa (afinidade, passiva, legado, keystone): devolve o que essa coisa faz. */
function explain(text) {
  const d = KWD; if (!d) return null; const t = text.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1').trim(); let m = t.match(AFF);
  if (m) { const a = d.aff[t.slice(7).toLowerCase()]; return a && { head: tr('One bonus per equipped item with this modifier type: {0}', AFTAG[a[0]] || a[0]), l: a.slice(1), num: 1 }; }
  if ((m = t.match(/^Allocates (.+)$/)) && d.pas[m[1]]) return { l: d.pas[m[1]] };
  if (d.pas[t]) return { l: d.pas[t] }; const id = d.byName.get(t); return id && /^[A-Z]/.test(t) ? { l: d.kw[id][1].replace(/^Legacy of .+? which grants /, '').split('\n').filter(Boolean) } : null;
}
const exBox = e => h(e.num ? 'ol' : 'div', { class: 'ex' }, e.head && h('div', { class: 'pl' }, e.head), e.l.map(x => h(e.num ? 'li' : 'div', null, kwText(x))));
/** Texto com as palavras-chave marcadas. `own` = palavras que o site marcou neste item. */
function kwText(text, own) {
  const gs = KWD && text.match(/^(Grants Skill: (?:Level [\d()-]+ )?)([^[\]]+)$/); if (gs && KWD.sk[gs[2]]) return [gs[1], h('span', { class: 'kw', 'data-kw': 'sk:' + gs[2] }, gs[2])];
  text = text.replace(AFF, 'Grants $1 $2 [AffinityModifier|Affinity]');
  const d = KWD; if (!d) return text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, a, b) => b || a); const span = (t, id) => (d.kw[id] ? h('span', { class: 'kw', 'data-kw': id }, t) : t);
  const plain = t => { const o = []; let p = 0; const mine = own && Object.keys(own).find(w => d.kw[own[w]] && !d.terms.has(w) && t.includes(w)); if (mine) { const at = t.indexOf(mine); return [...plain(t.slice(0, at)), span(mine, own[mine]), ...plain(t.slice(at + mine.length))]; } for (const m of t.matchAll(KRE)) { o.push(t.slice(p, m.index), span(m[0], d.terms.get(m[0]))); p = m.index + m[0].length; } o.push(t.slice(p)); return o.filter(Boolean); };
  const out = []; let k = 0; for (const m of text.matchAll(/\[([^\]|]+)(?:\|([^\]]+))?\]/g)) { out.push(...plain(text.slice(k, m.index)), span(m[2] || d.kw[m[1]]?.[0] || m[1], m[1])); k = m.index + m[0].length; } out.push(...plain(text.slice(k))); return out;
}
const lockHint = () => h('div', { class: 'tl' }, h('span', { class: 'l0' }, tr('Alt: lock this box')), h('span', { class: 'l1' }, tr('Locked. Alt: unlock. Shift: explain words')));
/** Coloca a caixa perto do alvo, sempre dentro da janela, em qualquer zoom. */
function placeTip(t, el) {
  document.body.append(t); const r = el.getBoundingClientRect(), b = t.getBoundingClientRect(), k = b.width / t.offsetWidth || 1, W = document.documentElement.getBoundingClientRect().width, H = innerHeight, right = r.right + b.width + 10 < W, left = r.left - b.width - 10 > 0; let x, y;
  if (r.width < W * 0.45 && (right || left)) { x = right ? r.right + 8 : r.left - b.width - 8; y = r.top - 10; } else if (left) { x = r.left - b.width - 8; y = r.top - 20; } else { x = r.left + 12; y = r.bottom + 6 + b.height < H ? r.bottom + 6 : r.top - b.height - 6; }
  t.style.left = Math.max(6, Math.min(W - b.width - 6, x)) / k + 'px'; t.style.top = Math.max(6, Math.min(H - b.height - 6, y)) / k + 'px'; if (alt) t.classList.add('locked');
}
function closeTips(from = 0) { for (const t of tips.splice(from)) t.remove(); if (!from) { alt = false; src = null; clearTimeout(wait); } }
async function openItemTip(el, t) {
  await kwLoad(); let d = t.card ? { card: t.card } : INFO.get(t.n); if (!d) { try { d = await api.call('itemInfo', t.n); } catch { d = null; } INFO.set(t.n, d || {}); } if (src !== el || !el.isConnected) return; const card = d?.card; if (!card && !t.note?.length) return;
  const box = h('div', { class: 'cardx tip' }, card && h('div', { class: 'cim' }, itemImg({ icon: t.icon || card.icon, n: card.type, c: t.c, quiet: 1 }, 56)), card && itemBody(card, t.hit), d?.ex != null && h('div', { class: 'cb' }, tr('Exchange price') + ' ', money(d.ex, d.rates)), t.note?.length ? h('div', { class: 'cb bad' }, t.note.map(x => h('div', null, x))) : null, lockHint()); tips = [box]; placeTip(box, el);
}
/** Caixa montada por outra tela (a árvore, por exemplo): entra na mesma trava com Alt e nas explicações com Shift. */
function showTip(box, at, owner) { closeTips(); src = owner; tips = [box]; placeTip(box, at); }
function openKw(el) { const id = el.dataset.kw, d = KWD?.kw[id]; if (!d) return; const lvl = tips.findIndex(t => t.contains(el)) + 1; if (tips[lvl]?.dataset.of === id) return; closeTips(lvl); if (!lvl) src = el; const box = h('div', { class: 'cardx tip kwt', 'data-of': id }, h('div', { class: 'cn' }, d[0]), h('div', { class: 'kd' }, kwText(d[1])), lockHint()); tips.push(box); placeTip(box, el); }
/** Item sob o mouse: o próprio ícone ou a linha/botão que tem um só ícone (as runas encaixadas, em .gr, só contam quando o mouse está nelas). */
function tipOf(t) { for (let x = t.closest('tr,button,.row,.ii,.cfh'); x; x = x.parentElement?.closest('tr,button,.row,.cfh')) { const all = x.matches('.ii') ? [x] : [...x.querySelectorAll('.ii')].filter(i => TIPS.has(i) && !i.closest('.gr')); if (all.length > 1) return null; if (all.length && TIPS.has(all[0])) return [x, TIPS.get(all[0])]; } return null; }
document.addEventListener('mouseover', e => {
  if (!(e.target instanceof Element)) return; const k = over = e.target.closest('.kw'); if (k && (shift || matchMedia('(hover:none)').matches)) return hoverKw(k); if (tips.some(t => t.contains(e.target)) || (alt && tips.length)) return;
  const f = tipOf(e.target); if (!f) return closeTips(); if (f[0] === src) return; closeTips(); src = f[0]; wait = setTimeout(() => openItemTip(f[0], f[1]), 110);
});
document.addEventListener('mouseleave', () => { if (!alt) closeTips(); });
/** Alt liga e desliga a trava da caixa aberta. */
function toggleLock() { if (!tips.length) return; if (alt) return closeTips(); alt = true; for (const t of tips) t.classList.add('locked'); }
/** As explicações das palavras sublinhadas só existem enquanto Shift está apertado. */
function setShift(v) { if (v === shift) return; shift = v; if (v) { if (over?.isConnected) hoverKw(over); return; } const k = tips.findIndex(t => t.classList.contains('kwt')); if (k > 0 || (k === 0 && !alt)) closeTips(k); }
const hoverKw = k => { if (alt && !tips.some(t => t.contains(k))) return; clearTimeout(wait); openKw(k); };
addEventListener('keydown', e => { if (e.key === 'Shift') setShift(true); if (e.key === 'Escape' && alt) closeTips(); if (e.key === 'Alt') { e.preventDefault(); if (!e.repeat && !e.ctrlKey) toggleLock(); } }); addEventListener('keyup', e => { if (e.key === 'Shift') setShift(false); if (e.key === 'Alt') e.preventDefault(); }); addEventListener('blur', () => { setShift(false); if (alt) closeTips(); });
// sobre o jogo a janela não tem foco: o processo principal avisa. Com foco, as teclas acima já cuidam disso.
api.on('alt', v => { if (v && !document.hasFocus()) toggleLock(); }); api.on('shift', v => { if (!document.hasFocus()) setShift(v); });
document.addEventListener('scroll', e => { if (!tips.some(t => t.contains(e.target))) closeTips(); }, true); document.addEventListener('mousedown', e => { if (!tips.some(t => t.contains(e.target))) closeTips(); }, true);
kwLoad();
const clsOf = l => l.card?.props?.[0]?.[0]?.[0] || '';
const CURK = { exalted: 'ex', divine: 'div', chaos: 'chaos' };
const priceOf = l => (l.price ? [nf(l.price.amount), ' ', curImg(l.curIcon || CUR[CURK[l.price.currency]]?.[0], l.curName || l.price.currency)] : '-');
const instantB = l => (l.instant ? h('span', { class: 'badge y-pseudo', title: tr('Instant buyout, no whisper') }, tr('instant')) : null);
/** Preço, vendedor e botões de um anúncio. */
function listingSide(l, r, sus, bare, ln) {
  const at = ln && l.ex ? ln(priceLine(l)) : {};
  return [!bare && h('div', { ...at, class: ['cpx', at.class].filter(Boolean).join(' '), title: at.class ? tr('Sort by price') : null }, priceOf(l)), !bare && l.price && l.ex && { ex: 'exalted', div: 'divine', chaos: 'chaos' }[unit(l.ex, r.rates)[0]] !== l.price.currency ? h('div', { class: 'dim sm' }, '≈ ', money(l.ex, r.rates)) : null, instantB(l), l.fee > 0 && h('div', { class: 'dim sm' }, tr('Gold fee: {0}', nf(l.fee))), h('div', { class: 'cut', title: l.seller }, h('span', { class: 'dot ' + (l.online ? (l.afk ? 'afk' : 'on') : '') }), l.seller.split('#')[0]), h('div', { class: 'dim sm' }, l.online ? (l.afk ? tr('away') : tr('online')) : tr('offline'), ', ', ago(l.at)), l.gone && h('div', { class: 'bad sm' }, tr('(sold)')), sus && h('div', { class: 'bad sm' }, tr('(suspicious price, left out of the estimate)')),
    l.whisper && h('button', { class: 'sm', onclick: async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(l.whisper); b.textContent = tr('Copied'); } catch { b.textContent = tr('Couldn’t copy'); } } }, tr('Copy whisper')), l.instant && r.url && h('button', { class: 'sm', onclick: () => api.call('open', r.url) }, tr('Buy on site'))];
}
/** Resultado em cartões, como no site oficial. `x` = { ln, cmp } na aba de busca. */
function listingCards(r, hit, x) {
  const bad = new Set(r.estimate?.removed || []);
  return h('div', { class: 'cards' + (x?.sorted ? ' sorting' : '') }, r.rows.map(l => h('article', { class: 'cardx' + (bad.has(l.id) || l.gone ? ' out' : '') }, h('div', { class: 'cim' }, itemImg({ icon: l.card.icon, n: l.card.type, c: clsOf(l), quiet: 1 }, 84)), itemBody(l.card, hit, x?.ln), h('div', { class: 'cp' }, listingSide(l, r, bad.has(l.id), false, x?.ln), x?.cmp && cmpBtn(l, x.cmp)))));
}
function listingTable(r, hit, x) {
  const bad = new Set(r.estimate?.removed || []);
  return h('table', null, h('thead', null, h('tr', null, h('th', null, 'Item'), h('th', x?.ln ? { ...x.ln(priceLine()), title: tr('Sort by price') } : null, tr('Price')), h('th', { class: 'r' }, tr('Match')), h('th', { class: 'r' }, tr('Level')), h('th', null, tr('Seller')), h('th', { class: 'r' }, tr('Listed')), x?.cmp && h('th'))), h('tbody', null, r.rows.map(l => h('tr', { class: 'click' + (bad.has(l.id) || l.gone ? ' out' : '') },
    h('td', { style: 'width:40px' }, itemImg({ icon: l.card?.icon, n: l.type, c: clsOf(l), card: l.card, hit }, 30)), h('td', { class: 'price' }, priceOf(l)), h('td', { class: 'r dim' }, Math.round(l.sim * 100) + '%'), h('td', { class: 'r dim' }, l.ilvl || '-'), h('td', { class: 'cut', style: 'max-width:120px' }, instantB(l) || h('span', { class: l.online ? '' : 'faint' }, l.seller.split('#')[0])), h('td', { class: 'r dim' }, ago(l.at)), x?.cmp && h('td', { class: 'r' }, cmpBtn(l, x.cmp))))));
}

/** Ficha de uma node do Atlas: boss, como chegar e loot próprio com preço. */
function nodeCard(n, refresh) {
  const row = d => { const val = d.ex !== null ? money(d.ex, n.rates) : d.checked ? h('span', { class: 'faint sm' }, tr('no listings')) : d.canSearch ? h('button', { class: 'sm', onclick: async e => { const b = e.target; b.disabled = true; b.textContent = tr('Searching…'); try { refresh(await api.call('dropPrice', n.id, d.name)); } catch (x) { b.textContent = tr('Try again'); b.title = x.message; b.disabled = false; } } }, tr('Get price')) : h('span', { class: 'faint' }, '-');
    return h('div', { class: 'row', style: 'padding:7px 0;border-top:1px solid var(--bd)' }, itemImg({ icon: d.icon, n: d.name, c: d.c }, 32), h('div', { class: 'grow' }, h('span', { class: d.unique ? 'r-unique' : '' }, d.name), d.unique && d.base && h('span', { class: 'faint sm' }, '  ' + d.base), PTL && d.pt && d.pt !== d.name && h('div', { class: 'faint sm' }, d.pt)), d.always && h('span', { class: 'badge y-pseudo' }, tr('guaranteed')), !d.sure && h('span', { class: 'badge', title: tr('Only one source lists it, or sources disagree') }, tr('unsure')), val); };
  return h('div', null, n.boss.length ? h('div', { style: 'line-height:1.45' }, h('b', null, n.boss.join(', '))) : null, n.how && h('p', { class: 'dim', style: 'margin:5px 0;line-height:1.45' }, tr(n.how)), n.note && h('p', { style: 'margin:5px 0;line-height:1.45' }, tr(n.note)),
    n.common ? h('p', { class: 'dim', style: 'line-height:1.45' }, tr('Regular map. No exclusive loot found for this boss: it uses the core drop pool.')) : null, n.drops.length ? h('div', { style: 'margin-top:10px' }, n.drops.map(row)) : null);
}

/** Como estimar o preço dos únicos: vale para Stash value e Ritual value. */
const priceBy = (v, after) => h('label', { class: 'row sm dim', style: 'gap:8px;flex-wrap:wrap' }, tr('Price uniques by'), select([['cheap', tr('Cheapest listings')], ['sold', tr('Last 10 sold')]], v || 'cheap', async x => { await api.call('settings', { priceBy: x }); after(x); }, { 'aria-label': tr('Price uniques by'), style: 'padding:4px 8px' }));
/** As duas estimativas de um único, para comparar. */
function twoPrices(x, r) {
  const s = x.sold, c = x.cheap === null || x.cheap === undefined ? null : [tr('Cheapest listings: '), money(x.cheap, r), x.listings ? tr(' ({0} for sale)', nf(x.listings)) : ''], v = !s ? null : s.n ? [tr('Last sold: '), money(s.ex, r), s.n > 1 ? [' (', tr('{0} seen, ', s.n), money(s.lo, r), tr(' to '), money(s.hi, r), ')'] : tr(' (1 seen)')] : s.watching ? tr('Last sold: none seen yet, watching {0} listings', s.watching) : null;
  return [c, c && v ? h('br') : null, v];
}
