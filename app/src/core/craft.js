'use strict';
// Oficina: emulador, chances e simulador de craft. Modificadores do Path of Building 2 (MIT).
// Os pesos reais não são públicos: cada tier vale o mesmo e o usuário pode mudar o peso de cada família.
const D = require('../data/craft.json'), { tr } = require('./i18n');
const M = D.mods.map((m, i) => ({ i, id: m[0], side: m[1], affix: m[2], text: m[3], lvl: m[4], g: m[5], w: m[6], tags: m[7], kind: m[8], dom: m[9], key: m[1] + ':' + m[5] }));
// marcas da reforja, no lugar de um modificador até a bancada revelar: ficam no fim da lista e nunca saem num sorteio
const MARKS = ['Forgemark', 'Greater Forgemark', 'Perfect Forgemark', 'Bloodmark'].map((text, k) => { const m = { i: M.length, id: 'mark' + k, side: null, affix: 'Marked', text, lvl: 1, g: '_mark', w: [], tags: [], kind: 'm', dom: '-', key: '_mark', min: [0, 35, 50, 0][k], vial: k === 3 }; M.push(m); return m; });
const marked = it => it.mods.some(x => M[x.i].kind === 'm');
const BASE = new Map(D.bases.map(b => [b[0], { n: b[0], type: b[1], sub: b[2], tags: new Set(b[3]), imp: b[4], req: b[5], st: b[6] }]));
const DOM = { Jewel: 'j', Flask: 'f', Charm: 'c' }, ECLASS = { 'Tower Shield': 'TowerShield', 'Crest Shield': 'CrestShield', Quarterstaff: 'Warstaff', Trap: 'TrapTool' };
const JEWEL = ['Ring', 'Amulet', 'Belt'], ARM = ['Body Armour', 'Boots', 'Gloves', 'Helmet', 'Buckler', 'Focus', 'Targe', 'Crest Shield', 'Tower Shield'];
const kindOf = b => (b.type === 'Jewel' ? 'jewel' : b.type === 'Belt' ? 'belt' : JEWEL.includes(b.type) ? 'jewellery' : ARM.includes(b.type) ? 'armour' : DOM[b.type] ? 'none' : 'weapon');
let WEIGHT = {}; const setWeights = w => { WEIGHT = w || {}; POOL.clear(); };
const spawn = (m, b) => { for (const [t, v] of m.w) if (b.tags.has(t)) return v; return 0; };
const POOL = new Map(), ALL = new Map(), KINDS = new Map(); for (const m of M) (KINDS.get(m.kind) || KINDS.set(m.kind, []).get(m.kind)).push(m);
/** O que pode sair na base, sem os pesos que o usuário escolheu na aba Craft: é o que o preço e o Base Finder usam. */
function possible(base, kind = 'e') { const k = base + kind; let p = ALL.get(k); if (p) return p; const b = BASE.get(base), dom = DOM[b.type] || 'i'; p = (KINDS.get(kind) || []).filter(m => m.dom === '*' || m.dom === dom).map(m => ({ m, w: spawn(m, b) })).filter(x => x.w > 0); ALL.set(k, p); return p; }
/** Todos os modificadores possíveis para a base, com o peso já ajustado. */
function pool(base, kind = 'e') { const k = base + kind; let p = POOL.get(k); if (p) return p; p = possible(base, kind).map(({ m, w }) => ({ m, w: w * (WEIGHT[m.key] ?? 1) })).filter(x => x.w > 0); POOL.set(k, p); return p; }

const max = it => (it.rarity === 'rare' ? (BASE.get(it.base).type === 'Jewel' ? 2 : 3) : it.rarity === 'magic' ? 1 : 0);
const count = (it, s) => it.mods.reduce((n, x) => n + (x.side === s), 0);
const open = (it, s) => max(it) - count(it, s);
const ranges = t => [...t.matchAll(/\((-?[\d.]+)-(-?[\d.]+)\)/g)];
const roll = (m, R, o = {}) => ({ i: m.i, side: m.side || o.side, r: ranges(m.text).map(() => R()), ...o });
const show = x => { let k = 0; return M[x.i].text.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, b) => { const p = Math.max((a.split('.')[1] || '').length, (b.split('.')[1] || '').length), lo = +a, hi = +b, u = 10 ** p, n = Math.round((hi - lo) * u); return ((Math.round(lo * u) + Math.min(n, Math.floor((x.r[k++] ?? 0.5) * (n + 1)))) / u).toFixed(p); }); };
const make = (base, ilvl = 82) => ({ base, ilvl, rarity: 'normal', mods: [], corrupted: false, ench: null, reforged: false });
const clone = it => ({ ...it, mods: it.mods.map(x => ({ ...x })) });

/** O que pode entrar: respeita vagas, família repetida, nível do item e nível mínimo da orb. */
function adds(it, o = {}) {
  const have = new Set(it.mods.map(x => M[x.i].g)), sides = (o.side ? [o.side] : ['P', 'S']).filter(s => o.force || open(it, s) > 0); if (!sides.length) return [];
  let l = pool(it.base).filter(x => sides.includes(x.m.side) && x.m.lvl <= it.ilvl && x.m.lvl >= (o.min || 0) && !have.has(x.m.g)); if (o.homog) { const tags = new Set(it.mods.flatMap(x => M[x.i].tags)); l = l.filter(x => x.m.tags.some(t => tags.has(t))); } return l;
}
function pick(l, R) { let t = 0; for (const x of l) t += x.w; if (!t) return null; let r = R() * t; for (const x of l) { r -= x.w; if (r < 0) return x.m; } return l[l.length - 1].m; }
function removes(it, o = {}) { let l = it.mods.map((x, k) => k).filter(k => !it.mods[k].fr && (!o.side || it.mods[k].side === o.side) && (!o.des || it.mods[k].des)); if (o.whittle && l.length) { const lo = Math.min(...l.map(k => M[it.mods[k].i].lvl)); l = l.filter(k => M[it.mods[k].i].lvl === lo); } return l; }

// ---------- métodos
const orb = (id, n, mins) => ['', 'Greater ', 'Perfect '].map((p, k) => ({ id: id + k, op: id, name: p + n, min: mins[k], tab: 'cur' }));
const one = (id, name, tab = 'cur') => ({ id, op: id, name, tab });
const METHODS = [...orb('trans', 'Orb of Transmutation', [0, 44, 70]), ...orb('aug', 'Orb of Augmentation', [0, 44, 70]), ...orb('regal', 'Regal Orb', [0, 35, 50]), one('alch', 'Orb of Alchemy'), ...orb('exalt', 'Exalted Orb', [0, 35, 50]), ...orb('chaos', 'Chaos Orb', [0, 35, 50]), one('annul', 'Orb of Annulment'), one('divine', 'Divine Orb'), one('frac', 'Fracturing Orb'), one('vaal', 'Vaal Orb'), one('scour', 'New white base', 'cur')];
const RARE_E = /^Perfect |Hysteria|Delirium|Horror|Insanity|the Abyss|the Breach/; for (const [n] of D.essences) METHODS.push({ id: 'e:' + n, op: 'ess', name: n, tab: 'ess', rare: RARE_E.test(n) });
for (const [p, min, cap] of [['Gnawed', 0, 64], ['Preserved', 0, 999], ['Ancient', 40, 999]]) for (const [n, k] of [['Jawbone', ['weapon']], ['Rib', ['armour']], ['Collarbone', ['jewellery', 'belt']], ['Cranium', ['jewel']]]) if (n !== 'Cranium' || p === 'Preserved') METHODS.push({ id: `b:${p} ${n}`, op: 'bone', name: `${p} ${n}`, tab: 'des', min, cap, kinds: k });
const MARK = { weapon: ['Crimson Iron', 'Sanguine Iron', 'Sovereign Iron'], armour: ['Scarlet Hide', 'Incurable Hide', 'Undying Hide'], jewellery: ['Vermilion Gold', 'Auric Gold', 'Eternal Gold'], jewel: ['Raw Bloodstone'] }; MARK.belt = MARK.armour;
const MARKN = Object.entries(MARK).filter(([k]) => k !== 'belt').flatMap(([k, l]) => l.map((n, i) => ({ id: 'f:' + n, op: 'forge', name: n, tab: 'ref', min: [0, 35, 50][i], kinds: k === 'armour' ? ['armour', 'belt'] : [k] }))); METHODS.push(...MARKN);
for (const [n, k] of [['Bloodvial of Komaki', ['weapon']], ['Bloodvial of Eldra', ['armour', 'belt']], ['Bloodvial of Rithva', ['jewellery']]]) METHODS.push({ id: 'v:' + n, op: 'vial', name: n, tab: 'ref', kinds: k });
const BY = new Map(METHODS.map(m => [m.id, m]));
const LORD = { 'Omen of the Sovereign': 'ulaman_mod', 'Omen of the Liege': 'amanamu_mod', 'Omen of the Blackblooded': 'kurgal_mod' };
const O = (n, ops, f) => ({ n: 'Omen of ' + n, ops, f });
const OMENS = [O('Sinistral Exaltation', ['exalt'], { side: 'P' }), O('Dextral Exaltation', ['exalt'], { side: 'S' }), O('Greater Exaltation', ['exalt'], { two: 1 }), O('Homogenising Exaltation', ['exalt'], { homog: 1 }), O('Sinistral Coronation', ['regal'], { side: 'P' }), O('Dextral Coronation', ['regal'], { side: 'S' }), O('Homogenising Coronation', ['regal'], { homog: 1 }), O('Sinistral Erasure', ['chaos'], { rside: 'P' }), O('Dextral Erasure', ['chaos'], { rside: 'S' }), O('Whittling', ['chaos'], { whittle: 1 }), O('Sinistral Annulment', ['annul'], { rside: 'P' }), O('Dextral Annulment', ['annul'], { rside: 'S' }), O('Light', ['annul'], { des: 1 }), O('Sinistral Crystallisation', ['essr'], { rside: 'P' }), O('Dextral Crystallisation', ['essr'], { rside: 'S' }), O('Sinistral Necromancy', ['bone'], { side: 'P' }), O('Dextral Necromancy', ['bone'], { side: 'S' }), ...Object.entries(LORD).map(([n, t]) => ({ n, ops: ['bone'], f: { lord: t } })), O('Abyssal Echoes', ['bone'], { echo: 1 })];
const omensFor = m => { const op = m.op === 'ess' ? (m.rare ? 'essr' : 'ess') : m.op; return OMENS.filter(o => o.ops.includes(op)).map(o => o.n); };
const flags = (m, names) => { const ok = omensFor(m); return Object.assign({}, ...OMENS.filter(o => (names || []).includes(o.n) && ok.includes(o.n)).map(o => o.f)); };
const essMod = (it, m) => { const b = BASE.get(it.base), e = D.essences.find(x => x[0] === m.name); return (e?.[2][ECLASS[b.type] || b.type] || []).map(i => M[i]).filter(x => x.side); };
/** Texto da essência por classe, juntando classes com o mesmo efeito. */
function essenceText(n) { const e = D.essences.find(x => x[0] === n), by = new Map(); for (const [cls, l] of Object.entries(e?.[2] || {})) { const t = l.map(i => M[i].text).join('\n'); if (!by.has(t)) by.set(t, []); by.get(t).push(cls.replace(/([a-z])([A-Z])/g, '$1 $2')); } return [...by].map(([t, c]) => [c.join(', '), t]); }
const canFrac = it => it.mods.filter(x => !x.des && !x.fr);

/** Por que o método não serve agora, ou null. */
function why(it, m, f = {}, marks) {
  const b = BASE.get(it.base), r = it.rarity; if (m.id === 'scour') return null; if (it.corrupted) return tr('The item is corrupted.'); if (m.op !== 'forge' && m.op !== 'vial' && marked(it)) return tr('Reveal the marked modifiers first.'); if (m.min && it.ilvl < m.min) return tr('Item level must be at least {0}.', m.min); if (m.kinds && !m.kinds.includes(kindOf(b))) return tr('Not for this item class.'); const need = x => tr({ normal: 'Needs a normal item.', magic: 'Needs a magic item.', rare: 'Needs a rare item.' }[x]); const flask = b.type === 'Flask' || b.type === 'Charm';
  switch (m.op) {
    case 'trans': return r !== 'normal' ? need('normal') : null; case 'aug': return r !== 'magic' ? need('magic') : adds(it, m).length ? null : tr('No room for another modifier.'); case 'regal': return flask ? tr('Not for this item class.') : r !== 'magic' ? need('magic') : null; case 'alch': return flask ? tr('Not for this item class.') : r === 'rare' ? tr('Needs a normal or magic item.') : null;
    case 'exalt': return r !== 'rare' ? need('rare') : adds(it, { ...f, min: m.min }).length ? null : tr('No room for another modifier.'); case 'chaos': return r !== 'rare' ? need('rare') : removes(it, { side: f.rside, whittle: f.whittle }).length ? null : tr('Nothing to remove.'); case 'annul': return r === 'normal' ? need('magic') : removes(it, { side: f.rside, des: f.des }).length ? null : tr('Nothing to remove.');
    case 'divine': return it.mods.some(x => x.r.length) || ranges(b.imp).length ? null : tr('No values to roll.'); case 'frac': return r !== 'rare' ? need('rare') : it.mods.some(x => x.fr) ? tr('It already has a fractured modifier.') : canFrac(it).length < 4 ? tr('Needs 4 modifiers that aren’t desecrated.') : null; case 'vaal': return null;
    case 'ess': { const e = essMod(it, m); if (!e.length) return tr('This essence does nothing on this item class.'); if (m.rare ? r !== 'rare' : r !== 'magic') return need(m.rare ? 'rare' : 'magic'); if (it.mods.some(x => x.cr)) return tr('It already has a crafted modifier.'); return e.some(x => essFit(it, x, m, f).length) ? null : tr('It already has a modifier of this family.'); }
    case 'bone': return r !== 'rare' ? need('rare') : it.ilvl > m.cap ? tr('Item level must be at most {0}.', m.cap) : it.mods.some(x => x.des) ? tr('It already has a desecrated modifier.') : boneSides(it, f).length ? null : tr('No room for another modifier.');
    case 'forge': case 'vial': return r !== 'rare' ? need('rare') : it.reforged || it.mods.some(x => x.fr) ? tr('An item with a fractured modifier can’t be reforged.') : marks && !markable(it, m, marks).length ? (m.op === 'vial' ? tr('Mark one suffix on the item first.') : tr('Mark modifiers on the item first.')) : null;
  } return null;
}
/** Vagas possíveis para a essência: null = usa vaga livre; índice = modificador que sai. */
function essFit(it, e, m, f) { const same = it.mods.findIndex(x => M[x.i].g === e.g); if (!m.rare) return same < 0 ? [null] : []; return removes(it, { side: f.rside }).filter(k => (same < 0 || same === k) && (it.mods[k].side === e.side || open(it, e.side) > 0)); }
const boneSides = (it, f) => (f.side ? [f.side] : ['P', 'S']).filter(s => open(it, s) > 0 || removes(it, { side: s }).length);
const markable = (it, m, marks) => { const l = marks.filter(k => it.mods[k] && !it.mods[k].des && !it.mods[k].fr && M[it.mods[k].i].kind !== 'm' && (m.op !== 'vial' || it.mods[k].side === 'S')); return m.op === 'vial' ? l.slice(0, 1) : l; };
/** Opções do Poço: uma é sempre de um lorde do Abismo, as outras saem da lista comum mais a dos lordes. */
function reveal(it, m, f, R) {
  const sides = boneSides(it, f), full = sides.filter(s => open(it, s) > 0), side = (full.length ? full : sides)[Math.floor(R() * (full.length || sides.length))]; if (!side) return null; let cut = null; if (open(it, side) < 1) { const l = removes(it, { side }); cut = l[Math.floor(R() * l.length)]; }
  const base = cut === null ? it : { ...it, mods: it.mods.filter((_, k) => k !== cut) }, have = new Set(base.mods.map(x => M[x.i].g)), ok = x => x.m.side === side && x.m.lvl <= it.ilvl && x.m.lvl >= (m.min || 0) && !have.has(x.m.g), des = pool(it.base, 'd').filter(ok), lord = f.lord ? des.filter(x => x.m.tags.includes(f.lord)) : des; let all = [...pool(it.base).filter(ok), ...des]; const out = []; for (let k = 0; k < 3; k++) { const l = (k ? all : lord.length ? lord : all).filter(x => !out.some(y => y.g === x.m.g)); const p = pick(l, R); if (p) out.push(p); } return { side, cut, opts: out };
}
/** Bancada de reforja: cada marca vira um modificador fraturado do mesmo lado, com o nível mínimo da marca. */
function bench(it0, R = Math.random) {
  if (!marked(it0)) return null; const it = clone(it0), l = it.mods; it.mods = l.filter(x => M[x.i].kind !== 'm'); const got = new Map();
  for (const x of l) { const k = M[x.i]; if (k.kind !== 'm') continue; const p = pick(k.vial ? pool(it.base, 'b').filter(q => q.m.lvl <= it.ilvl) : adds(it, { side: x.side, min: k.min }), R); if (p) { const n = roll(p, R, { fr: true, side: x.side }); it.mods.push(n); got.set(x, n); } }
  it.mods = l.map(x => (M[x.i].kind === 'm' ? got.get(x) : x)).filter(Boolean); it.reforged = true; return it;
}
/** Aplica o método. `o.hold`: só põe as marcas, sem revelar; sem isso, a reforja vai até o fim (chances e simulador). `choose` escolhe entre as opções do Poço (padrão: a primeira). Devolve o item novo ou null. */
function apply(it0, id, o = {}, R = Math.random, choose) {
  const m = BY.get(id), f = flags(m, o.omens), marks = o.marks || []; if (!m || why(it0, m, f, marks)) return null; const it = clone(it0), add = (q = {}) => { const p = pick(adds(it, { ...q, min: m.min }), R); if (p) it.mods.push(roll(p, R)); return p; }, cut = q => { const l = removes(it, q); if (l.length) it.mods.splice(l[Math.floor(R() * l.length)], 1); };
  switch (m.op) {
    case 'scour': return make(it.base, it.ilvl); case 'trans': it.rarity = 'magic'; add(); break; case 'aug': add(); break; case 'regal': it.rarity = 'rare'; add(f); break; case 'alch': it.rarity = 'rare'; it.mods = []; for (let k = 0; k < 4; k++) add(); break; case 'exalt': add(f); if (f.two) add(f); break; case 'chaos': cut({ side: f.rside, whittle: f.whittle }); add(); break; case 'annul': cut({ side: f.rside, des: f.des }); if (f.two) cut({ side: f.rside, des: f.des }); break;
    case 'divine': for (const x of it.mods) if (!x.fr) x.r = x.r.map(() => R()); it.ir = R(); break; case 'frac': { const l = canFrac(it); l[Math.floor(R() * l.length)].fr = true; break; }
    case 'vaal': { it.corrupted = true; const w = Math.floor(R() * 3); if (w === 1) { const p = pick(pool(it.base, 'c').filter(x => x.m.lvl <= it.ilvl), R); if (p) it.ench = roll(p, R); } else if (w === 2) { const n = 1 + Math.floor(R() * 2); for (let k = 0; k < n; k++) { cut({}); add(); } } break; }
    case 'ess': { const l = essMod(it, m).flatMap(e => essFit(it, e, m, f).map(k => [e, k])), [e, k] = l[Math.floor(R() * l.length)]; it.rarity = 'rare'; if (k !== null) it.mods.splice(k, 1); it.mods.push(roll(e, R, { cr: true })); break; }
    case 'bone': { const v = reveal(it, m, f, R); if (!v || !v.opts.length) return null; if (v.cut !== null) it.mods.splice(v.cut, 1); if (choose === 'ask') return { ask: v, item: it }; let p = choose ? choose(v.opts, it) : v.opts[0]; if (f.echo && choose && !choose.better) { const v2 = reveal(it0, m, { ...f, side: v.side }, R); if (v2?.opts.length) p = choose(v2.opts.filter(x => !it.mods.some(y => M[y.i].g === x.g)).concat(p), it); } it.mods.push(roll(p, R, { des: true })); break; }
    case 'forge': case 'vial': { const k = MARKS[m.op === 'vial' ? 3 : [0, 35, 50].indexOf(m.min)]; for (const n of markable(it, m, marks)) it.mods[n] = { i: k.i, side: it.mods[n].side, r: [] }; return o.hold ? it : bench(it, R); }
  } return it;
}

// ---------- requisitos: grupos E, OU, NÃO e "pelo menos N"
const hit = (it, q) => (q.key === 'openP' ? open(it, 'P') >= (q.min || 1) : q.key === 'openS' ? open(it, 'S') >= (q.min || 1) : it.mods.some(x => M[x.i].key === q.key && M[x.i].lvl >= (q.min || 0)));
function met(it, goals) { for (const g of goals) { if (!g.reqs.length) continue; let n = 0; for (const q of g.reqs) if (hit(it, q)) n++; if (g.type === 'and' ? n < g.reqs.length : g.type === 'or' ? !n : g.type === 'not' ? n : n < (g.min || 1)) return false; } return true; }
/** No Poço, fica a opção que cumpre mais requisitos. */
const chooser = goals => function f(opts, it) { const zero = goals.reduce((a, g) => a + (g.type === 'not' ? -5 : 1) * g.reqs.filter(q => hit(it, q)).length, 0); let b = opts[0], s = -99; for (const p of opts) { const t = { ...it, mods: [...it.mods, { i: p.i, side: p.side, r: [] }] }, n = goals.reduce((a, g) => a + (g.type === 'not' ? -5 : 1) * g.reqs.filter(q => hit(t, q)).length, 0); if (n > s) { s = n; b = p; } } f.better = s > zero; return b; };
/** Marca para a bancada tudo que nenhum requisito pede. */
const junk = (it, goals) => it.mods.map((x, k) => k).filter(k => !it.mods[k].des && !it.mods[k].fr && !goals.some(g => g.type !== 'not' && g.reqs.some(q => M[it.mods[k].i].key === q.key && M[it.mods[k].i].lvl >= (q.min || 0))));
/** Chance de um uso cumprir os requisitos: exata quando só um modificador entra ou sai; senão null. */
function exact(it, id, o, goals) {
  const m = BY.get(id), f = flags(m, o.omens); if (f.two || !['trans', 'aug', 'regal', 'exalt', 'chaos', 'annul', 'frac'].includes(m.op) || why(it, m, f)) return null; const base = m.op === 'trans' ? { ...it, rarity: 'magic' } : m.op === 'regal' ? { ...it, rarity: 'rare' } : it;
  const enter = t => { const l = adds(t, { ...(m.op === 'chaos' ? {} : f), min: m.min }), W = l.reduce((a, x) => a + x.w, 0); if (!W) return met(t, goals) ? 1 : 0; let p = 0; for (const x of l) if (met({ ...t, mods: [...t.mods, { i: x.m.i, side: x.m.side, r: [] }] }, goals)) p += x.w / W; return p; };
  if (m.op === 'frac') { const l = canFrac(it).map(x => M[x.i].key), want = new Set(goals.flatMap(g => (g.type === 'not' ? [] : g.reqs.map(q => q.key)))); return l.filter(k => want.has(k)).length / l.length; } if (m.op === 'annul' || m.op === 'chaos') { const l = removes(it, { side: f.rside, whittle: f.whittle, des: f.des }); return l.reduce((a, k) => { const t = { ...it, mods: it.mods.filter((_, j) => j !== k) }; return a + (m.op === 'annul' ? (met(t, goals) ? 1 : 0) : enter(t)) / l.length; }, 0); } return enter(base);
}
/** Uma tentativa do roteiro. Rotas: 'next', 'end', 'restart' ou o número da etapa. */
function trial(start, steps, goals, R, used, cap = 3000) {
  let it = clone(start), k = 0, n = 0; const best = chooser(goals); while (n++ < cap) { const s = steps[k]; if (!s) return met(it, goals); const m = BY.get(s.id), marks = m && (m.op === 'forge' || m.op === 'vial') ? junk(it, goals) : []; const t = m && apply(it, s.id, { omens: s.omens, marks }, R, best); let done = false; if (t) { const q = m.op === 'forge' ? marks.length : 1; used[m.name] = (used[m.name] || 0) + q; for (const o of s.omens || []) if (omensFor(m).includes(o)) used[o] = (used[o] || 0) + 1; it = t; done = met(it, s.cond === 'goal' || s.cond === undefined ? goals : goals[s.cond] ? [goals[s.cond]] : []); if (s.cond === 'done') done = true; }
    const to = done ? s.yes || 'next' : s.no || 'next'; if (to === 'end') return met(it, goals); if (to === 'restart') { it = clone(start); used['@base'] = (used['@base'] || 0) + 1; k = 0; } else k = to === 'next' ? k + 1 : +to; } return null;
}

// ---------- item: texto, números e importação
function stats(it) {
  const b = BASE.get(it.base), L = it.mods.filter(x => /^Local/.test(M[x.i].g) || M[x.i].tags.includes('defences')).flatMap(x => show(x).split('\n')), sum = re => L.reduce((a, l) => { const m = l.match(re); return a + (m ? +m[1] : 0); }, 0), out = [];
  for (const [k, n, w] of [['Armour', tr('Armour'), 'Armour'], ['Evasion', tr('Evasion'), 'Evasion'], ['EnergyShield', tr('Energy shield'), 'Energy Shield']]) if (b.st[k]) { const flat = sum(new RegExp(`^\\+?(\\d+) to (?:maximum )?${w}(?: Rating)?$`)), inc = L.reduce((a, l) => { const m = l.match(/^(\d+)% increased (.+)$/); return a + (m && m[2].includes(w) && !/while|if |from|per /.test(m[2]) ? +m[1] : 0); }, 0); out.push([n, Math.round((b.st[k] + flat) * (1 + inc / 100))]); }
  if (b.st.PhysicalMax) { const inc = sum(/^(\d+)% increased Physical Damage$/), as = sum(/^(\d+)% increased Attack Speed$/), ad = L.map(l => l.match(/^Adds (\d+) to (\d+) Physical Damage$/)).filter(Boolean), lo = (b.st.PhysicalMin + ad.reduce((a, m) => a + +m[1], 0)) * (1 + inc / 100), hi = (b.st.PhysicalMax + ad.reduce((a, m) => a + +m[2], 0)) * (1 + inc / 100), aps = (b.st.AttackRateBase || 1) * (1 + as / 100); out.push([tr('Physical damage'), `${Math.round(lo)}-${Math.round(hi)}`], [tr('Attacks/s'), aps.toFixed(2)], [tr('Physical DPS'), Math.round((lo + hi) / 2 * aps)]); } return out;
}
const TIER = new Map();
/** Posição do tier dentro da família, contada do melhor para o pior, como no jogo. */
function tierOf(base, i) { const m = M[i], k = base + m.kind + m.key; let l = TIER.get(k); if (!l) { const b = BASE.get(base), dom = DOM[b.type] || 'i'; l = M.filter(x => x.kind === m.kind && x.key === m.key && (x.dom === '*' || x.dom === dom) && (m.kind === 'x' || spawn(x, b))).map(x => x.lvl).sort((a, c) => c - a); TIER.set(k, l); } return Math.max(1, l.indexOf(m.lvl) + 1); }
const NAME = { P: 'Prefix', S: 'Suffix' };
function view(it) { const b = BASE.get(it.base), req = Math.max(b.req.level || 0, ...it.mods.map(x => Math.floor(M[x.i].lvl * 0.8)), 1); return { base: it.base, type: b.type, sub: b.sub, ilvl: it.ilvl, rarity: it.rarity, corrupted: it.corrupted, imp: b.imp && b.imp.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, c) => +(+a + (c - a) * (it.ir ?? 0.5)).toFixed(Math.max(...[a, c].map(x => (x.split('.')[1] || '').length)))), ench: it.ench && show(it.ench), req, stats: stats(it), open: [open(it, 'P'), open(it, 'S')], mods: it.mods.map((x, k) => ({ k, i: x.i, side: x.side, affix: M[x.i].affix, tier: tierOf(it.base, x.i), text: show(x), range: M[x.i].text, key: M[x.i].key, tags: M[x.i].tags, fr: !!x.fr, des: !!x.des, cr: !!x.cr, mark: M[x.i].kind === 'm' })).sort((a, c) => (a.side < c.side ? -1 : a.side > c.side ? 1 : 0)) }; }
function text(it) { const v = view(it), rar = v.rarity[0].toUpperCase() + v.rarity.slice(1), CL = { Boots: 'Boots', Gloves: 'Gloves', Focus: 'Foci', Staff: 'Staves', Quarterstaff: 'Quarterstaves' }, S = '--------'; return [`Item Class: ${CL[v.type] || v.type.replace('One Hand', 'One Hand').replace(/ Shield$/, '') .replace(/^(Tower|Crest)$/, 'Shield') + 's'}`, `Rarity: ${rar}`, ...(v.rarity === 'rare' ? ['New Item', v.base] : [v.rarity === 'magic' ? [v.mods.find(m => m.side === 'P')?.affix, v.base, v.mods.find(m => m.side === 'S')?.affix].filter(Boolean).join(' ') : v.base]), S, `Item Level: ${v.ilvl}`, ...(v.ench ? [S, v.ench + ' (enchant)'] : []), ...(v.imp ? [S, '{ Implicit Modifier }', v.imp] : []), ...(v.mods.length ? [S, ...v.mods.flatMap(m => [`{ ${m.fr ? 'Fractured ' : m.des ? 'Desecrated ' : m.cr ? 'Crafted ' : ''}${NAME[m.side]} Modifier "${m.affix}"${m.mark ? '' : ` (Tier: ${m.tier})`} }`, m.text])] : []), ...(v.corrupted ? [S, 'Corrupted'] : [])].join('\n'); }
const norm = s => s.replace(/\((-?[\d.]+)-(-?[\d.]+)\)|-?\d+(?:\.\d+)?/g, '#').replace(/^\+/, '').replace(/\+#/g, '#').toLowerCase().replace(/\breduced\b/g, 'increased').replace(/\bless\b/g, 'more');
/** Recebe o item já lido pelo leitor do app (inglês ou português) e acha cada modificador na lista. */
function fromParsed(p) {
  const base = [p.baseRef, (p.baseRef || '').replace(/^(Runeforged|Runemastered|Refined) /, '')].find(n => BASE.has(n)); if (!base) throw new Error(tr('This item isn’t in the craft list.')); if (p.rarity === 'unique') throw new Error(tr('Unique items can’t be crafted here.'));
  const it = make(base, p.ilvl || 82), miss = []; it.rarity = ['magic', 'rare'].includes(p.rarity) ? p.rarity : 'normal'; it.corrupted = !!p.corrupted; const b = BASE.get(base), dom = DOM[b.type] || 'i', groups = [];
  for (const m of p.mods) { if (!['explicit', 'fractured', 'desecrated', 'crafted'].includes(m.type) || /unrevealed/i.test(m.text)) continue; const last = groups.at(-1); if (last && m.affix && last.name === m.name && last.type === m.type && last.tier === m.tier && last.side === m.affix) last.l.push(m); else groups.push({ name: m.name, type: m.type, tier: m.tier, side: m.affix, l: [m] }); }
  for (const g of groups) { const want = g.l.map(x => norm(x.ref)), vals = g.l.map(x => Math.abs(x.value ?? 0)); const c = M.filter(m => (!g.side || m.side === g.side) && m.side && (m.dom === '*' || m.dom === dom) && m.kind !== 'c' && m.kind !== 'm').map(m => { const t = m.text.split('\n'); if (t.length !== want.length || !t.every(l => want.includes(norm(l)))) return null; let ok = 0; for (const l of t) { const j = want.indexOf(norm(l)), r = ranges(l)[0]; if (!r || (vals[j] >= Math.min(+r[1], +r[2]) - 0.01 && (vals[j] <= Math.max(+r[1], +r[2]) + 0.01 || g.l[j].ref.split('#').length > 2))) ok++; } return ok === t.length ? { m, s: (m.affix === g.name ? 4 : 0) + (spawn(m, b) ? 2 : 0) + (m.kind === (g.type === 'desecrated' ? 'd' : 'e') ? 1 : 0) } : null; }).filter(Boolean).sort((a, x) => x.s - a.s)[0];
    if (!c) { miss.push(...g.l.map(x => x.text)); continue; } it.mods.push({ i: c.m.i, side: c.m.side, r: ranges(c.m.text).map((r, k) => { const v = Math.abs(g.l[Math.min(k, g.l.length - 1)].value ?? 0), lo = +r[1], hi = +r[2]; return hi === lo ? 0.5 : Math.max(0, Math.min(0.999, (v - lo) / (hi - lo))); }), ...(g.type === 'fractured' ? { fr: true } : g.type === 'desecrated' ? { des: true } : g.type === 'crafted' ? { cr: true } : {}) }); }
  return { item: it, miss };
}
/** Lista de famílias da base, no formato de tabela. */
function table(it) {
  const have = new Map(it.mods.map(x => [x.i, x])), fam = new Map(); let T = 0; for (const k of ['e', 'd', 'b']) for (const { m, w } of pool(it.base, k)) { if (m.lvl > it.ilvl && k !== 'e') continue; const side = m.side || 'S', id = k + side + m.g; let f = fam.get(id); if (!f) fam.set(id, f = { kind: k, side, key: m.key, g: m.g, text: '', tags: m.tags, tiers: [], w: 0, mult: WEIGHT[m.key] ?? 1 }); f.tiers.push({ i: m.i, lvl: m.lvl, text: m.text, affix: m.affix, w, ok: m.lvl <= it.ilvl, on: have.has(m.i) }); if (m.lvl <= it.ilvl) { f.w += w; if (k === 'e') T += w; } }
  for (const f of fam.values()) { f.tiers.sort((a, b) => b.lvl - a.lvl); f.text = f.tiers.length > 1 ? (/\(-?[\d.]+-/.test(f.tiers[0].text) ? f.tiers[0].text.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '#') : f.tiers[0].text.replace(/\d+(\.\d+)?/g, '#')) : f.tiers[0].text; f.p = f.kind === 'e' && T ? f.w / T : null; } return [...fam.values()].sort((a, b) => a.text.replace(/^[+#%\s]+/, '').localeCompare(b.text.replace(/^[+#%\s]+/, '')));
}
/** Clique num tier: põe, troca ou tira. */
function toggle(it0, i, R = Math.random) { const it = clone(it0), m = M[i], k = it.mods.findIndex(x => x.i === i); if (k >= 0) { it.mods.splice(k, 1); return it; } const same = it.mods.findIndex(x => M[x.i].g === m.g); if (same >= 0) it.mods.splice(same, 1); const side = m.side || 'S'; if (it.rarity === 'normal') it.rarity = 'magic'; if (open(it, side) < 1 && it.rarity === 'magic' && !['Flask', 'Charm'].includes(BASE.get(it.base).type)) it.rarity = 'rare'; if (open(it, side) < 1) return null; it.mods.push(roll(m, R, { side, ...(m.kind === 'd' ? { des: true } : m.kind === 'b' ? { fr: true } : {}) })); return it; }
const markNames = it => MARK[kindOf(BASE.get(it.base))] || [];
module.exports = { M, BASE, METHODS, BY, OMENS, omensFor, flags, make, clone, pool, possible, adds, why, apply, bench, marked, exact, met, trial, junk, view, text, fromParsed, table, toggle, setWeights, tierOf, roll, chooser, essenceText, kindOf, markNames };
