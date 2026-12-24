'use strict';
// Base Finder (botas, capacetes e armaduras): base azul boa e barata, modificadores mais procurados, o que está subindo e o que craftar.
const G = require('./gamedata'), C = require('./craft'), P = require('./profit'), B = require('./builds'); const { matchStat } = require('./parser'), { toEx } = require('./estimate'), { getLang } = require('./i18n');
const st = r => G.statByRef.get(r), stat = (ref, type, min) => ({ on: true, ref, types: st(ref).t, type, min: String(min) });
const LIFE = '+# total maximum Life', RES = '#% total Elemental Resistance', MS = '#% increased Movement Speed';
const ELEM = ['Fire', 'Cold', 'Lightning', 'Chaos'], T2 = { Fire: 36, Cold: 36, Lightning: 36, Chaos: 20 }, T1 = { Fire: 41, Cold: 41, Lightning: 41, Chaos: 24 };
const BANDS = [[0.1, 0.4], [0.4, 1.2], [1.2, 4], [4, null]], HI = 2; // faixas de preço em divines; da terceira em diante conta como cara
// Seis tipos de bota, pelo atributo exigido. As puras de nível alto pedem 78+; as mistas, até 59 de cada.
const CATS = ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'];
const catOf = b => { const t = [...(C.BASE.get(b)?.tags || [])].find(x => /^(str|dex|int).*_armour$/.test(x)); const k = t && t.replace('_armour', ''); return CATS.includes(k) ? k : null; };
/** Peças que a aba cobre. `pure` separa as bases puras das mistas pelo atributo exigido (as mistas chegam a 59, 63 e 67; as de três atributos, a 72). */
const KIND = { boots: { type: 'Boots', cat: 'armour.boots', pure: 60, each: 8 }, helmet: { type: 'Helmet', cat: 'armour.helmet', pure: 70, each: 9 }, chest: { type: 'Body Armour', cat: 'armour.chest', pure: 75, each: 9 } };
/** Identificador de peça e tipo: 'dex' é bota; as outras levam o nome na frente, como 'helmet:dex'. */
const split = id => { const [a, b] = String(id || '').split(':'); return b === undefined ? ['boots', a] : [a, b]; }, idOf = (kind, cat) => (kind === 'boots' ? cat : kind + ':' + cat);
const IDS = Object.keys(KIND).flatMap(k => CATS.map(c => idOf(k, c)));
const needs = id => { const [k, cat] = split(id); return Object.fromEntries(cat.split('_').map((a, _, l) => [a, { min: String(l.length > 1 ? 30 : KIND[k].pure) }])); };
const gen = t => t.replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/\s+/g, ' ').trim();
const flat1 = t => t.replace(/\(([-\d.]+)-([-\d.]+)\)/g, '$1');
/** Prefixo ou sufixo de cada texto de modificador da peça, pela tabela de crafts. */
const SIDES = Object.fromEntries(Object.entries(KIND).map(([kind, K]) => { const m = new Map(), b = [...C.BASE.values()].filter(x => x.type === K.type); for (const x of b) for (const k of ['e', 'd']) { let p = []; try { p = C.pool(x.n, k); } catch { /* sem este tipo */ } for (const { m: q } of p) for (const l of q.text.split('\n')) { const g = gen(flat1(l)); if (/Stun Threshold$/.test(g)) { m.set(g, 'S'); continue; } if (!m.has(g)) m.set(g, q.side); } } return [kind, m]; }));
// ---------- defesa principal
const same = (n, k) => String(n).replace(/:\s*$/, '').replace(/ Rating$/, '').replace(' ', '').toLowerCase() === k.toLowerCase(); const DEF = { ar: 'Armour', ev: 'Evasion', es: 'EnergyShield' }, PCT = /^\([\d.]+-[\d.]+\)% increased (Armour|Evasion Rating|Energy Shield|Armour and Evasion|Armour and Energy Shield|Evasion and Energy Shield)$/, FLAT = /^\+\([\d.]+-[\d.]+\) to (Armour|Evasion Rating|maximum Energy Shield)$/;
/** Os dois prefixos de defesa de uma base (o de % e o fixo), do melhor tier para o pior. */
const defs = (() => { const memo = new Map(); return base => { if (memo.has(base)) return memo.get(base); const all = C.pool(base, 'e').map(x => x.m), lo = m => +m.text.match(/[\d.]+/)[0], pick = f => { const l = all.filter(m => m.side === 'P' && f(m)).sort((a, b) => b.lvl - a.lvl); return l.length > 1 ? { ref: gen(flat1(l[0].text.split('\n')[0])), t1: lo(l[0]), t2: lo(l[1]), mods: l } : null; }; const d = { pct: pick(m => PCT.test(m.text)), flat: pick(m => m.text.split('\n').every(x => FLAT.test(x))) }; memo.set(base, d); return d; }; })();
/** Base de nível mais alto do tipo: dela saem os tiers e o tamanho da defesa. */
const topBase = id => { const [k, cat] = split(id); return [...C.BASE.values()].filter(x => x.type === KIND[k].type && catOf(x.n) === cat).sort((a, b) => (b.req.level || 0) - (a.req.level || 0))[0].n; };
/** Filtro de defesa do site: `x` vezes a defesa da melhor base, só no que o tipo tem. */
const defMin = (id, x) => { const s = C.BASE.get(topBase(id)).st; return Object.fromEntries(Object.entries(DEF).filter(([, n]) => s[n]).map(([k, n]) => [k, { min: String(Math.floor(s[n] * x)) }])); };
/** Defesa total de um anúncio, em ar/ev/es. */
function defVal(l) { const out = {}; for (const k in DEF) { const p = (l.card?.props || []).find(q => same(q[0]?.[0], DEF[k])), v = +l.ext?.[k] || +String(p?.[1]?.[0] ?? '').split('.')[0].replace(/\D/g, ''); if (v) out[k] = v; } return out; }
/**
 * O que os guias de build pedem em botas: 3 essencial, 2 bom, 1 depende da build, 0 ninguém procura. Sem regra: null, decide o mercado.
 * Resumo próprio de guias lidos em 24/12/2026: Mobalytics (Mortar Totems Warbringer, Spark Comet Stormweaver, Djinn Sorceress, Shockburst, Warp Stormweaver),
 * PoE Vault (Stampede Titan, Poison Pathfinder, Flicker Martial Artist) e Ranked Boost (craft de botas).
 * Capacetes e armaduras: Ranked Boost (craft das duas peças), IGGM (melhores afixos), Mobalytics (Spark Comet Stormweaver, armadura de ES com Spirit),
 * PoE Vault (Lightning Arrow Deadeye, Ice Nova Comet, Minion Witch), Maxroll (Minion Army Infernalist, Corrupting Cry Warbringer) e Game8 (Duelist, Warrior).
 */
const GUIDE = [
  [/^#% increased (Armour|Evasion Rating|Energy Shield|Armour and Evasion|Armour and Energy Shield|Evasion and Energy Shield|Armour, Evasion and Energy Shield)$/, () => 3], [/^# to (Armour|Evasion Rating|maximum Energy Shield)$/, () => 2], [/^# to maximum Life$/, c => (c === 'int' ? 2 : 3)], [/^# to maximum Mana$/, () => 1],
  [/^#% to (Fire|Cold|Lightning) Resistance$/, () => 3], [/^#% to (Chaos Resistance|(Fire|Cold|Lightning) and Chaos Resistances|all Elemental Resistances)$/, () => 2], [/^#% of Armour also applies to Elemental Damage$/, c => (c.includes('str') ? 3 : 0)], [/^Gain Deflection Rating equal to #% of Evasion Rating$/, c => (c.includes('dex') ? 3 : 0)], [/^#% increased Rarity of Items found$/, () => 2],
  [/^# to (Strength|Dexterity|Intelligence)( and (Strength|Dexterity|Intelligence))?$/, () => 1], [/^#% increased Energy Shield Recharge Rate$/, c => (c.includes('int') ? 1 : 0)], [/to Stun Threshold$/, () => 0], [/^# Life Regeneration per second$/, () => 0], [/^#% reduced Attribute Requirements$/, () => 0],
];
/** O que muda por peça; o resto vale o de cima. Precisão, espinhos e afins só contam se a build pedir ou o preço subir. */
const FLATDEF = [/^# to (Armour|Evasion Rating|maximum Energy Shield)$/, () => 3], SPIRITEFF = /Spirit Reservation Efficiency/;
const EXTRA = { boots: [], helmet: [FLATDEF, [/^# to Level of all Minion Skills$/, c => (c.includes('int') ? 3 : 1)], [/^#% increased Critical Hit Chance$/, () => 2], [/^#% increased Critical Damage Bonus$/, () => 1], [/^#% increased Mana Cost Efficiency$/, () => 1], [SPIRITEFF, () => 2], [/^# to Accuracy Rating$/, () => 0], [/Light Radius$/, () => 0]],
  chest: [FLATDEF, [/^# to Spirit$/, () => 3], [SPIRITEFF, () => 3], [/Damage from Deflected Hits$/, c => (c.includes('dex') ? 2 : 0)], [/^Hits have #% reduced Critical Hit Chance against you$/, () => 2], [/Thorns damage$/, () => 1]] };
const guideOf = (k, id) => { const [kind, cat] = split(id), r = [...EXTRA[kind], ...GUIDE].find(x => x[0].test(k)); return r ? r[1](cat || '') : null; };
/** Diferença de presença entre caras e baratas maior que o acaso: 1 sobe o preço, -1 é coisa de bota barata, 0 não muda. */
const effect = (h, nh, l, nl) => { if (!nh || !nl) return 0; const p = (h * nh + l * nl) / (nh + nl), sd = Math.sqrt(p * (1 - p) * (1 / nh + 1 / nl)); const z = sd ? (h - l) / sd : 0; return z > 1.64 ? 1 : z < -1.64 ? -1 : 0; };
const model = (id, o) => { const [k, cat] = split(id), m = P.model({ cat: KIND[k].cat, ...o }); if (cat) m.raw.req_filters = needs(id); return m; };
/** Base azul: resistência de tier 2 ou melhor e, na bota, 35% de velocidade; nas outras, defesa principal de tier 2 ou melhor (fixa ou em %). */
function baseModel(id, ilvl) {
  const boot = split(id)[0] === 'boots', m = model(id, { rarity: 'magic', ilvl, stats: boot ? [stat(MS, 'explicit', 35)] : [] }); if (!boot) { const d = defs(topBase(id)); m.groups.push({ type: 'count', min: '1', stats: [d.pct, d.flat].filter(Boolean).map(x => stat(x.ref, 'explicit', x.t2)) }); }
  m.groups.push({ type: 'count', min: '1', stats: ELEM.map(e => stat(`#% to ${e} Resistance`, 'explicit', T2[e])) }); return m;
}
/** Raros para comparar caros e baratos. O piso (30% de velocidade ou 1,5x a defesa da melhor base) tira o que ninguém usaria. */
function bandModel([a, b], div, id) { const boot = split(id)[0] === 'boots', m = model(id, { rarity: 'rare', ...(boot ? { stats: [stat(MS, 'explicit', 30)] } : { eq: defMin(id, 1.5) }) }); m.raw.trade_filters.price = { min: String(Math.max(1, Math.round(a * div))), ...(b ? { max: String(Math.round(b * div)) } : {}) }; m.raw.trade_filters.indexed = { option: '3days' }; return m; }
/** Confere de novo cada anúncio: o filtro do site aceita também o que só passa somando fontes. */
function goodBase(l, id) {
  const ex = (l.card?.mods || []).filter(m => m.type === 'explicit'), boot = split(id)[0] === 'boots'; if (l.rarity && l.rarity !== 'Magic') return null; let def = null;
  if (boot) { if (!ex.some(m => /^\+?35% increased Movement Speed$/.test(m.text))) return null; }
  else { const d = defs(topBase(id)), hyb = ex.flatMap(m => m.text.split('\n')).some(t => /to maximum (Life|Mana)$/.test(t)); for (const kind of ['pct', 'flat']) { const f = d[kind]; if (!f || hyb) continue; for (const t of ex.flatMap(m => m.text.split('\n'))) if (gen(t) === f.ref) { const v = +t.match(/[\d.]+/)[0]; if (v >= f.t2) def = { kind, v, tier: v >= f.t1 ? 1 : 2 }; } } if (!def) return null; }
  for (const m of ex) { const r = m.text.match(/^\+(\d+)% to (Fire|Cold|Lightning|Chaos) Resistance$/); if (r && +r[1] >= T2[r[2]]) return { el: r[2], v: +r[1], tier: +r[1] >= T1[r[2]] ? 1 : 2, ...(def ? { def, val: defVal(l) } : {}) }; } return null;
}
/** Melhor compra: entre as que custam quase o mesmo que a mais barata, a de maior nível de item (82+ libera tudo), a de mais defesa (fora das botas) e a de melhor resistência. */
function best(l, id) { if (!l.length) return null; const min = Math.min(...l.map(x => x.ex)), s = C.BASE.get(topBase(id)).st, d = x => Object.entries(x.good.val || {}).reduce((a, [k, v]) => a + (s[DEF[k]] ? v / s[DEF[k]] : 0), 0), lv = x => Math.min(82, x.ilvl || 0); return l.filter(x => x.ex <= Math.max(min * 1.5, min + 5)).sort((a, b) => lv(b) - lv(a) || d(b) - d(a) || a.good.tier - b.good.tier || a.ex - b.ex)[0].id; }
const DEFN = [['ar', 'Armour'], ['ev', 'Evasion'], ['es', 'Energy Shield']]; const defOf = b => { const s = C.BASE.get(b)?.st || {}; const k = Object.keys(s).join(' ').toLowerCase(); return DEFN.filter(([, n]) => k.includes(n.toLowerCase())).map(x => x[0]).join('/') || ''; };
/** Resumo leve de um anúncio, para guardar. */
function slim(l, band, rateOf, id) { const mods = {}, SIDE = SIDES[split(id)[0]]; for (const m of l.card?.mods || []) { if (!['explicit', 'fractured', 'desecrated', 'crafted'].includes(m.type)) continue; for (const t of m.text.split('\n')) { const k = gen(t); if (k === gen('35% increased Movement Speed')) continue; const from = (m.tiers || []).map(x => (x.tier || '')[0]).filter(Boolean); if (/Stun Threshold$/.test(k) && from.length && !from.includes('S')) continue; /* veio de carona no prefixo de defesa */ const v = t.match(/\d+(?:\.\d+)?/); mods[k] = v ? +v[0] : 1; if (!SIDE.has(k)) { const s = (m.tiers?.[0]?.tier || '')[0]; if (s === 'P' || s === 'S') SIDE.set(k, s); } } } return { id: l.id, band, ex: toEx(l.price, rateOf), base: l.card?.base || l.type, mods }; }

const med = P.med, pct = (a, b) => (b ? a / b : 0);
/** Fora das botas, os prefixos mistos de defesa trazem um pouco de vida, mana ou defesa de carona: não servem para dizer que valor as peças caras têm. */
const whole = (id, k, v) => { if (split(id)[0] === 'boots') return true; if (/^# to maximum (Life|Mana)$/.test(k)) return v > 49; if (ISDEF.test(k)) return k.startsWith('#%') ? v > 42 : v >= (defs(topBase(id)).flat?.t1 || 0) * 0.5; return true; };
const ISDEF = /^(#% increased (Armour|Evasion Rating|Energy Shield|Armour and Evasion|Armour and Energy Shield|Evasion and Energy Shield)|# to (Armour|Evasion Rating|maximum Energy Shield))$/;
/** Procura: o quanto cada modificador aparece mais nas botas caras que nas baratas. */
function analyse(rows, gone, cat, use) {
  const SIDE = SIDES[split(cat)[0]];
  const hi = rows.filter(r => r.band >= HI), lo = rows.filter(r => r.band < HI), m = new Map(); for (const r of rows) for (const k in r.mods) { const x = m.get(k) || { k, side: SIDE.get(k) || '', hi: 0, lo: 0, v: [], g: 0, s: 0 }; r.band >= HI ? (x.hi++, x.v.push(r.mods[k])) : x.lo++; m.set(k, x); }
  if (gone) for (const r of gone) for (const k in r.mods) { const x = m.get(k); if (x) { x.s++; if (r.gone) x.g++; } }
  const mods = [...m.values()].map(x => { const h = pct(x.hi, hi.length), l = pct(x.lo, lo.length), v = x.v.filter(n => whole(cat, x.k, n)).sort((a, b) => a - b); return { k: x.k, side: x.side, hi: h, lo: l, lift: (h + 0.03) / (l + 0.03), n: x.hi + x.lo, val: v.length ? v[Math.floor((v.length - 1) * 0.25)] : null, top: v.at(-1) ?? null, sold: x.s >= 3 ? x.g / x.s : null, soldN: x.s }; }).filter(x => x.hi > 0 && x.n >= 3).map(x => { const g = guideOf(x.k, cat), e = effect(x.hi, hi.length, x.lo, lo.length), u = use?.n >= 3 ? use.share(x.k) : null; const good = g === 0 ? false : g >= 2 || e > 0 || (u !== null && u >= 0.25); return { ...x, g, e, u, good, score: (g || 0) * 1 + (u || 0) * 4 + e * 1.2 + Math.max(-0.6, Math.min(0.9, Math.log2(x.lift) * 0.5)) + x.hi * 0.5 + (x.sold === null ? 0 : x.sold - 0.5) }; });
  const bs = {}; for (const r of rows) { const b = (bs[r.base] ??= { b: r.base, hi: 0, lo: 0 }); r.band >= HI ? b.hi++ : b.lo++; }
  return { n: rows.length, hiN: hi.length, mods: mods.sort((a, b) => b.score - a.score), bases: Object.values(bs).map(b => ({ b: b.b, def: defOf(b.b), hi: pct(b.hi, hi.length), lo: pct(b.lo, lo.length), n: b.hi + b.lo })).filter(b => b.n > 1 && b.hi > 0).sort((a, b) => b.hi * (b.hi + 0.02) / (b.lo + 0.02) - a.hi * (a.hi + 0.02) / (a.lo + 0.02)) };
}
/** Uso nas botas das builds coladas. */
function usage(builds, id) { const [kind, cat] = split(id); const n = new Set(), m = {}; for (const b of builds) for (const it of b.items) if (it.cls === KIND[kind].type && it.mods && (!cat || catOf(it.base) === cat)) { n.add(b.id); for (const k of new Set(it.mods)) (m[k] ??= new Set()).add(b.id); } return { n: n.size, share: k => pct(m[k]?.size || 0, n.size), keys: Object.keys(m) }; }
/**
 * O que está subindo e o que pode subir. Medido: compara leituras guardadas com pelo menos 12 h de distância.
 * Sinal antecipado: streamers usam mais do que o mercado oferece, ou some da venda mais rápido que a média.
 */
function outlook(snaps, now, use, cat) {
  const SIDE = SIDES[split(cat)[0]];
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
function ideas(r, base, id, good) {
  const kind = split(id)[0], boot = kind === 'boots'; // fora das botas a defesa já está no piso do item pronto, então não entra como meta
  const ok = r.mods.filter(x => x.good !== false && (boot || !ISDEF.test(x.k))).map(x => ({ ...x, ref: x.k === '# to maximum Life' ? LIFE : refOf(x.k) })).filter(x => x.ref && x.val && x.hi >= 0.08), pre = ok.filter(x => x.side === 'P').slice(0, 2), suf = ok.filter(x => x.side === 'S' && !isRes(x.k)).slice(0, 1), min = x => [x.ref, Math.max(1, Math.floor(x.val * 0.9))], res = [RES, 66], out = [];
  if (pre[0]) out.push([min(pre[0]), res]); if (pre[1]) out.push([min(pre[0]), min(pre[1])]); if (suf[0]) out.push([min(suf[0]), ...(pre[0] ? [min(pre[0])] : [res])]);
  if (!out.length && !boot) out.push([res]);
  const seen = new Set(), eq = boot ? null : Object.fromEntries(Object.entries(DEF).map(([k, n]) => [k, C.view(start(base, 'Fire', good?.def)).stats.find(q => same(q[0], n))?.[1]]).filter(x => +x[1]).map(([k, v]) => [k, { min: String(Math.floor(+v / 10) * 10) }]));
  return out.map(g => ({ id: (boot ? 'botas:' : kind + ':') + g.map(x => x.join('=')).join('|'), cls: KIND[kind].type, goal: g, bases: [base], ...(eq ? { eq } : {}), model: model(id, { rarity: 'nonunique', ...(eq ? { eq } : {}), stats: [...(boot ? [stat(MS, 'explicit', 35)] : []), ...g.map(([k, v]) => stat(k, k === LIFE || k === RES ? 'pseudo' : 'explicit', v))] }) })).filter(t => new Set(t.goal.map(g => g[0])).size === t.goal.length && !seen.has(t.id) && seen.add(t.id));
}
/** Peça azul para começar a simulação: resistência de tier 2 e velocidade de 35% (bota) ou a defesa principal. */
function start(base, el = 'Fire', def) { const boot = C.BASE.get(base).type === 'Boots', d = boot ? null : defs(base), f = d && (d[def?.kind || 'pct'] || d.pct || d.flat), ms = boot ? C.M.find(m => m.key === 'P:MovementVelocity' && /^35%/.test(m.text)) : f.mods[def?.tier === 1 ? 0 : 1], rs = C.M.find(m => m.key === `S:${el}Resistance` && (el === 'Chaos' ? /\(20-23\)/ : /\(36-40\)/).test(m.text)), b = C.make(base, 82); return { ...b, rarity: 'magic', mods: [C.roll(ms, () => (boot ? 0.99 : 0.5)), C.roll(rs, () => 0.5)] }; }
const simulate = (t, good, N, pause, R) => B.simulate({ ...t, start: start(t.bases[0], good?.el || (typeof good === 'string' ? good : 'Fire'), good?.def) }, N, pause, R);
/** Melhor roteiro: custo médio por bota pronta, contando falhas como perda. */
function cost(odds, baseEx, px) { let best = null; for (const [route, sim, use] of odds || []) { const mats = Object.entries(use).map(([n, each]) => ({ n, each, ex: px(n) })); if (mats.some(m => !m.ex)) continue; const one = baseEx + mats.reduce((a, m) => a + m.each * m.ex, 0), p = sim * P.MARGIN, per = one / p; if (!best || per < best.per) best = { route, p, one, per, mats, n80: Math.ceil(Math.log(0.2) / Math.log(1 - p)) }; } return best && { ...best, bank: best.n80 * best.one }; }
/** Texto do modificador no idioma do app; com `v`, mostra o valor mínimo típico. */
function label(k, v) { const m = getLang() === 'pt' && matchStat(k.replace(/#/g, '7')), s = (m && !m.negate && m.st.p?.[0]?.s) || k; let first = true; return s.replace(/\+?#(%?)/g, (_, p) => { if (first && v) { first = false; return v + p + '+'; } return 'X' + p; }); }
module.exports = { KIND, IDS, split, idOf, topBase, defs, best, guideOf, effect, CATS, catOf, label, BANDS, HI, T2, baseModel, bandModel, goodBase, slim, analyse, usage, outlook, snap, ideas, start, simulate, cost, gen, defOf, LIFE, RES };
