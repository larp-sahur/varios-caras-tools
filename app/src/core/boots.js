'use strict';
// Botas: base azul boa e barata, modificadores mais procurados, o que está subindo e o que craftar.
const G = require('./gamedata'), C = require('./craft'), P = require('./profit'), B = require('./builds'); const { matchStat } = require('./parser'), { toEx } = require('./estimate'), { getLang } = require('./i18n');
const st = r => G.statByRef.get(r), stat = (ref, type, min) => ({ on: true, ref, types: st(ref).t, type, min: String(min) });
const LIFE = '+# total maximum Life', RES = '#% total Elemental Resistance', MS = '#% increased Movement Speed';
const ELEM = ['Fire', 'Cold', 'Lightning', 'Chaos'], T2 = { Fire: 36, Cold: 36, Lightning: 36, Chaos: 20 }, T1 = { Fire: 41, Cold: 41, Lightning: 41, Chaos: 24 };
const BANDS = [[0.1, 0.4], [0.4, 1.2], [1.2, 4], [4, null]], HI = 2; // faixas de preço em divines; da terceira em diante conta como cara
// Seis tipos de bota, pelo atributo exigido. As puras de nível alto pedem 78+; as mistas, até 59 de cada.
const CATS = ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'];
const catOf = b => { const t = [...(C.BASE.get(b)?.tags || [])].find(x => /^(str|dex|int).*_armour$/.test(x)); const k = t && t.replace('_armour', ''); return CATS.includes(k) ? k : null; };
const needs = cat => Object.fromEntries(cat.split('_').map((a, _, l) => [a, { min: l.length > 1 ? '30' : '60' }]));
const gen = t => t.replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/\s+/g, ' ').trim();
/** Prefixo ou sufixo de cada texto de modificador de bota, pela tabela de crafts. */
const SIDE = (() => { const m = new Map(), b = [...C.BASE.values()].filter(x => x.type === 'Boots'); for (const x of b) for (const k of ['e', 'd']) { let p = []; try { p = C.pool(x.n, k); } catch { /* sem este tipo */ } for (const { m: q } of p) for (const l of q.text.split('\n')) { const g = gen(l.replace(/\(([-\d.]+)-([-\d.]+)\)/g, '$1')); if (/Stun Threshold$/.test(g)) { m.set(g, 'S'); continue; } if (!m.has(g)) m.set(g, q.side); } } return m; })();
/**
 * O que os guias de build pedem em botas: 3 essencial, 2 bom, 1 depende da build, 0 ninguém procura. Sem regra: null, decide o mercado.
 * Resumo próprio de guias lidos em 24/12/2026: Mobalytics (Mortar Totems Warbringer, Spark Comet Stormweaver, Djinn Sorceress, Shockburst, Warp Stormweaver),
 * PoE Vault (Stampede Titan, Poison Pathfinder, Flicker Martial Artist) e Ranked Boost (craft de botas).
 */
const GUIDE = [
  [/^#% increased (Armour|Evasion Rating|Energy Shield|Armour and Evasion|Armour and Energy Shield|Evasion and Energy Shield|Armour, Evasion and Energy Shield)$/, () => 3], [/^# to (Armour|Evasion Rating|maximum Energy Shield)$/, () => 2], [/^# to maximum Life$/, c => (c === 'int' ? 2 : 3)], [/^# to maximum Mana$/, () => 1],
  [/^#% to (Fire|Cold|Lightning) Resistance$/, () => 3], [/^#% to (Chaos Resistance|(Fire|Cold|Lightning) and Chaos Resistances|all Elemental Resistances)$/, () => 2], [/^#% of Armour also applies to Elemental Damage$/, c => (c.includes('str') ? 3 : 0)], [/^Gain Deflection Rating equal to #% of Evasion Rating$/, c => (c.includes('dex') ? 3 : 0)], [/^#% increased Rarity of Items found$/, () => 2],
  [/^# to (Strength|Dexterity|Intelligence)( and (Strength|Dexterity|Intelligence))?$/, () => 1], [/^#% increased Energy Shield Recharge Rate$/, c => (c.includes('int') ? 1 : 0)], [/to Stun Threshold$/, () => 0], [/^# Life Regeneration per second$/, () => 0], [/^#% reduced Attribute Requirements$/, () => 0],
];
const guideOf = (k, cat) => { const r = GUIDE.find(x => x[0].test(k)); return r ? r[1](cat || '') : null; };
/** Diferença de presença entre caras e baratas maior que o acaso: 1 sobe o preço, -1 é coisa de bota barata, 0 não muda. */
const effect = (h, nh, l, nl) => { if (!nh || !nl) return 0; const p = (h * nh + l * nl) / (nh + nl), sd = Math.sqrt(p * (1 - p) * (1 / nh + 1 / nl)); const z = sd ? (h - l) / sd : 0; return z > 1.64 ? 1 : z < -1.64 ? -1 : 0; };
const boots = o => ({ ...P.model({ cat: 'armour.boots', ...o }) });
/** Azul com 35% de velocidade e uma resistência de tier 2 ou melhor. */
function baseModel(cat) { const m = boots({ rarity: 'magic', stats: [stat(MS, 'explicit', 35)] }); if (cat) m.raw.req_filters = needs(cat); m.groups.push({ type: 'count', min: '1', stats: ELEM.map(e => stat(`#% to ${e} Resistance`, 'explicit', T2[e])) }); return m; }
function bandModel([a, b], div, cat) { const m = boots({ rarity: 'rare', stats: [stat(MS, 'explicit', 30)] }); if (cat) m.raw.req_filters = needs(cat); m.raw.trade_filters.price = { min: String(Math.max(1, Math.round(a * div))), ...(b ? { max: String(Math.round(b * div)) } : {}) }; m.raw.trade_filters.indexed = { option: '3days' }; return m; }
/** Confere de novo cada anúncio: o filtro do site aceita também o que só passa somando fontes. */
function goodBase(l) { const ex = (l.card?.mods || []).filter(m => m.type === 'explicit'), ms = ex.find(m => /^\+?35% increased Movement Speed$/.test(m.text)); if (!ms || l.rarity && l.rarity !== 'Magic') return null; for (const m of ex) { const r = m.text.match(/^\+(\d+)% to (Fire|Cold|Lightning|Chaos) Resistance$/); if (r && +r[1] >= T2[r[2]]) return { el: r[2], v: +r[1], tier: +r[1] >= T1[r[2]] ? 1 : 2 }; } return null; }
const DEFN = [['ar', 'Armour'], ['ev', 'Evasion'], ['es', 'Energy Shield']]; const defOf = b => { const s = C.BASE.get(b)?.st || {}; const k = Object.keys(s).join(' ').toLowerCase(); return DEFN.filter(([, n]) => k.includes(n.toLowerCase())).map(x => x[0]).join('/') || ''; };
/** Resumo leve de um anúncio, para guardar. */
function slim(l, band, rateOf) { const mods = {}; for (const m of l.card?.mods || []) { if (!['explicit', 'fractured', 'desecrated', 'crafted'].includes(m.type)) continue; for (const t of m.text.split('\n')) { const k = gen(t); if (k === gen('35% increased Movement Speed')) continue; const from = (m.tiers || []).map(x => (x.tier || '')[0]).filter(Boolean); if (/Stun Threshold$/.test(k) && from.length && !from.includes('S')) continue; /* veio de carona no prefixo de defesa */ const v = t.match(/\d+(?:\.\d+)?/); mods[k] = v ? +v[0] : 1; if (!SIDE.has(k)) { const s = (m.tiers?.[0]?.tier || '')[0]; if (s === 'P' || s === 'S') SIDE.set(k, s); } } } return { id: l.id, band, ex: toEx(l.price, rateOf), base: l.card?.base || l.type, mods }; }

const med = P.med, pct = (a, b) => (b ? a / b : 0);
/** Procura: o quanto cada modificador aparece mais nas botas caras que nas baratas. */
function analyse(rows, gone, cat, use) {
  const hi = rows.filter(r => r.band >= HI), lo = rows.filter(r => r.band < HI), m = new Map(); for (const r of rows) for (const k in r.mods) { const x = m.get(k) || { k, side: SIDE.get(k) || '', hi: 0, lo: 0, v: [], g: 0, s: 0 }; r.band >= HI ? (x.hi++, x.v.push(r.mods[k])) : x.lo++; m.set(k, x); }
  if (gone) for (const r of gone) for (const k in r.mods) { const x = m.get(k); if (x) { x.s++; if (r.gone) x.g++; } }
  const mods = [...m.values()].map(x => { const h = pct(x.hi, hi.length), l = pct(x.lo, lo.length), v = x.v.sort((a, b) => a - b); return { k: x.k, side: x.side, hi: h, lo: l, lift: (h + 0.03) / (l + 0.03), n: x.hi + x.lo, val: v.length ? v[Math.floor((v.length - 1) * 0.25)] : null, top: v.at(-1) ?? null, sold: x.s >= 3 ? x.g / x.s : null, soldN: x.s }; }).filter(x => x.hi > 0 && x.n >= 3).map(x => { const g = guideOf(x.k, cat), e = effect(x.hi, hi.length, x.lo, lo.length), u = use?.n >= 3 ? use.share(x.k) : null; const good = g === 0 ? false : g >= 2 || e > 0 || (u !== null && u >= 0.25); return { ...x, g, e, u, good, score: (g || 0) * 1 + (u || 0) * 4 + e * 1.2 + Math.max(-0.6, Math.min(0.9, Math.log2(x.lift) * 0.5)) + x.hi * 0.5 + (x.sold === null ? 0 : x.sold - 0.5) }; });
  const bs = {}; for (const r of rows) { const b = (bs[r.base] ??= { b: r.base, hi: 0, lo: 0 }); r.band >= HI ? b.hi++ : b.lo++; }
  return { n: rows.length, hiN: hi.length, mods: mods.sort((a, b) => b.score - a.score), bases: Object.values(bs).map(b => ({ b: b.b, def: defOf(b.b), hi: pct(b.hi, hi.length), lo: pct(b.lo, lo.length), n: b.hi + b.lo })).filter(b => b.n > 1 && b.hi > 0).sort((a, b) => b.hi * (b.hi + 0.02) / (b.lo + 0.02) - a.hi * (a.hi + 0.02) / (a.lo + 0.02)) };
}
/** Uso nas botas das builds coladas. */
function usage(builds, cat) { const n = new Set(), m = {}; for (const b of builds) for (const it of b.items) if (it.cls === 'Boots' && it.mods && (!cat || catOf(it.base) === cat)) { n.add(b.id); for (const k of new Set(it.mods)) (m[k] ??= new Set()).add(b.id); } return { n: n.size, share: k => pct(m[k]?.size || 0, n.size), keys: Object.keys(m) }; }
/**
 * O que está subindo e o que pode subir. Medido: compara leituras guardadas com pelo menos 12 h de distância.
 * Sinal antecipado: streamers usam mais do que o mercado oferece, ou some da venda mais rápido que a média.
 */
function outlook(snaps, now, use, cat) {
  const cur = snaps.at(-1), out = []; if (!cur) return out; const old = snaps.filter(s => cur.at - s.at >= 12 * 36e5), a = old[0], days = a ? (cur.at - a.at) / 864e5 : 0, soldAvg = med(now.mods.map(x => x.sold).filter(x => x !== null)); const keys = new Set([...now.mods.map(x => x.k), ...(use.n >= 3 ? use.keys : [])].filter(k => guideOf(k, cat) !== 0));
  for (const k of keys) {
    if (k === gen('35% increased Movement Speed')) continue; const x = now.mods.find(q => q.k === k), any = cur.any[k] || 0, u = use.n >= 3 ? use.share(k) : null, why = []; let s = 0, kind = 'early', share = null; const p0 = a?.mods[k], p1 = cur.mods[k];
    if (p0 && p1) { share = p1.hi - p0.hi; if (share >= 0.06) { s += share * 4; kind = 'measured'; why.push('trend'); } else if (share <= -0.06) s += share * 4; }
    if (x?.sold !== null && x?.sold !== undefined && soldAvg !== null && x.sold > soldAvg + 0.15) { s += x.sold - soldAvg; why.push('sold'); }
    if (u !== null && u >= 0.25 && u > any + 0.1) { s += (u - any) * 1.5; why.push('streamers'); }
    if (s > 0.1 && why.length) out.push({ k, side: SIDE.get(k) || '', s, kind, why, share, days, use: u, any, sold: x?.sold ?? null, soldAvg, now: p1?.hi ?? x?.hi ?? 0, next: kind === 'measured' && days >= 1 ? Math.min(1, p1.hi + share / days * 3 * 0.5) : null });
  }
  return out.sort((x, y) => (y.kind === 'measured') - (x.kind === 'measured') || y.s - x.s).slice(0, 8);
}
const snap = (rows, r, at) => { const any = {}; for (const x of rows) for (const k in x.mods) any[k] = (any[k] || 0) + 1; for (const k in any) any[k] = +(any[k] / rows.length).toFixed(3); return { at, any, mods: Object.fromEntries(r.mods.slice(0, 40).map(x => [x.k, { hi: +x.hi.toFixed(3) }])) }; };

const refOf = k => { const m = matchStat(k.replace(/#/, '7').replace(/#/g, '9')); return m && !m.negate && m.st.t.explicit ? m.st.r : null; };
const isRes = k => /^#% to (Fire|Cold|Lightning) Resistance$/.test(k);
/** Combinações para craftar a partir da base azul: junta os modificadores mais valiosos que o simulador conhece. */
function ideas(r, base, cat) {
  const ok = r.mods.filter(x => x.good !== false).map(x => ({ ...x, ref: x.k === '# to maximum Life' ? LIFE : refOf(x.k) })).filter(x => x.ref && x.val && x.hi >= 0.08), pre = ok.filter(x => x.side === 'P').slice(0, 2), suf = ok.filter(x => x.side === 'S' && !isRes(x.k)).slice(0, 1), min = x => [x.ref, Math.max(1, Math.floor(x.val * 0.9))], res = [RES, 66], out = [];
  if (pre[0]) out.push([min(pre[0]), res]); if (pre[1]) out.push([min(pre[0]), min(pre[1])]); if (suf[0]) out.push([min(suf[0]), ...(pre[0] ? [min(pre[0])] : [res])]);
  const seen = new Set(), M = o => { const m = boots(o); if (cat) m.raw.req_filters = needs(cat); return m; }; return out.map(g => ({ id: 'botas:' + g.map(x => x.join('=')).join('|'), cls: 'Boots', goal: g, bases: [base], model: M({ rarity: 'nonunique', stats: [stat(MS, 'explicit', 35), ...g.map(([k, v]) => stat(k, k === LIFE || k === RES ? 'pseudo' : 'explicit', v))] }) })).filter(t => new Set(t.goal.map(g => g[0])).size === t.goal.length && !seen.has(t.id) && seen.add(t.id));
}
/** Bota azul com 35% de velocidade e resistência tier 2, para começar a simulação. */
function start(base, el = 'Fire') { const ms = C.M.find(m => m.key === 'P:MovementVelocity' && /^35%/.test(m.text)), rs = C.M.find(m => m.key === `S:${el}Resistance` && (el === 'Chaos' ? /\(20-23\)/ : /\(36-40\)/).test(m.text)), b = C.make(base, 82); return { ...b, rarity: 'magic', mods: [C.roll(ms, () => 0.99), C.roll(rs, () => 0.5)] }; }
const simulate = (t, el, N, pause, R) => B.simulate({ ...t, start: start(t.bases[0], el) }, N, pause, R);
/** Melhor roteiro: custo médio por bota pronta, contando falhas como perda. */
function cost(odds, baseEx, px) { let best = null; for (const [route, sim, use] of odds || []) { const mats = Object.entries(use).map(([n, each]) => ({ n, each, ex: px(n) })); if (mats.some(m => !m.ex)) continue; const one = baseEx + mats.reduce((a, m) => a + m.each * m.ex, 0), p = sim * P.MARGIN, per = one / p; if (!best || per < best.per) best = { route, p, one, per, mats, n80: Math.ceil(Math.log(0.2) / Math.log(1 - p)) }; } return best && { ...best, bank: best.n80 * best.one }; }
/** Texto do modificador no idioma do app; com `v`, mostra o valor mínimo típico. */
function label(k, v) { const m = getLang() === 'pt' && matchStat(k.replace(/#/g, '7')), s = (m && !m.negate && m.st.p?.[0]?.s) || k; let first = true; return s.replace(/\+?#(%?)/g, (_, p) => { if (first && v) { first = false; return v + p + '+'; } return 'X' + p; }); }
module.exports = { guideOf, effect, CATS, catOf, label, BANDS, HI, T2, baseModel, bandModel, goodBase, slim, analyse, usage, outlook, snap, ideas, start, simulate, cost, gen, defOf, SIDE, LIFE, RES };
