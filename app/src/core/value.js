'use strict';
// O que dá valor a um item: nota de cada atributo pelo tipo de item, pela rolagem perto do teto daquele tipo e pelo que combina com o resto do item.
const C = require('./craft'), { matchStat } = require('./parser'), { tr } = require('./i18n');

const ALIAS = { Warstaff: 'Quarterstaff', TrapTool: 'Trap' }, SHIELD = ['Targe', 'Crest Shield', 'Tower Shield'];
const typesOf = c => (c === 'Shield' ? SHIELD : [ALIAS[c] || c]);
const MELEE = /^(One|Two) Hand|Warstaff|Claw|Dagger|Flail|Spear|Talisman/, GEAR = new Set(['Amulet', 'Ring', 'Belt', 'Body Armour', 'Boots', 'Gloves', 'Helmet', 'Shield', 'Buckler', 'Focus', 'Quiver']);

/** Interesse geral do mercado por atributo, de 0 a 10. A primeira regra que casar vale. */
const COMMON = [
  [/requirements?$|Light Radius|per enemy killed|Thorns|(Stun|Ailment|Freeze) Threshold|Duration of|Duration on you|per Enemy Hit|Attribute Requirements/i, 0.8],
  [/to Level of all/, 10], [/Surpassing chance to fire an additional|additional (Arrow|Projectile)/, 9.5], [/Movement Speed$/, 10], [/to Spirit$|increased Spirit$/, 9.5], [/^#% increased maximum Life$|Maximum (Elemental|Fire|Cold|Lightning|Chaos) Resistance/, 8.5],
  [/Gain #% of Damage as Extra|Attacks with this Weapon Penetrate|Damage Penetrates/, 8], [/Rarity of Items/, 7.5], [/Critical (Spell )?Damage Bonus/, 7], [/Critical Hit Chance/, 6.5], [/(Attack|Cast|Skill) Speed/, 7], [/more Spell Damage|Spell Damage/, 6.5],
  [/to maximum Life$|total maximum Life/, 6.5], [/Maximum (Frenzy|Power|Endurance) Charges/, 8.5], [/Reservation Efficiency/, 7.5], [/applies to (Elemental|Chaos) Damage/, 5], [/increased (Elemental|Physical|Chaos|Fire|Cold|Lightning|Projectile|Melee|Minion)?\s?Damage/, 5], [/Minions|Companions/, 5], [/Allies in your Presence/, 5],
  [/^Adds # to #/, 5], [/Chaos Resistance/, 6], [/Resistance/, 5], [/maximum Energy Shield/, 5], [/Deflection|Recouped/, 4.5], [/Cooldown Recovery/, 5], [/maximum Mana/, 4], [/Leech/, 2], [/to all Attributes|total to Attributes/, 3], [/to (Strength|Dexterity|Intelligence)/, 2], [/Accuracy/, 2.5], [/Regenerat/, 2.5], [/Armour|Evasion/, 3], [/Flask|Charm/, 3],
];
/** Onde o mesmo atributo vale mais ou menos que o normal. */
const SLOT = {
  Ring: [[/^Adds # to # .*to Attacks/, 6], [/Rarity of Items/, 8.5], [/total to Chaos Resistance|Chaos Resistance/, 7], [/Elemental Resistance|total Elemental/, 7], [/maximum Mana$/, 4.5], [/Level of all Spell/, 9]],
  Amulet: [[/Rarity of Items/, 8], [/^#% increased maximum Energy Shield/, 6.5], [/total Elemental/, 5]],
  Belt: [[/total maximum Life/, 8], [/total Elemental/, 7], [/Chaos Resistance/, 6.5], [/Charm (Slot|Charges)|Flask Charges|Flasks gain/, 4]],
  'Body Armour': [[/total maximum Life/, 8], [/total Elemental/, 6], [/to Spirit/, 9.5], [/Reservation Efficiency/, 8]],
  Boots: [[/total maximum Life/, 7], [/total Elemental/, 7], [/Chaos Resistance/, 6.5]],
  Gloves: [[/Attack Speed/, 8.5], [/Critical Hit Chance/, 7], [/^Adds # to #/, 5.5], [/total Elemental/, 6]],
  Helmet: [[/Critical Hit Chance/, 6.5], [/total Elemental/, 6]],
  Quiver: [[/Damage with Bow Skills/, 7], [/Attack Speed/, 8], [/^Adds # to #/, 5.5], [/Projectile Speed|Pierce/, 3]],
  Wand: [[/Cast Speed$/, 7.5], [/Critical Hit Chance for Spells/, 7]], Staff: [[/Cast Speed$/, 7.5], [/Critical Hit Chance for Spells/, 7]], Focus: [[/Cast Speed$/, 7.5], [/Critical Hit Chance for Spells/, 7]],
  Sceptre: [[/Allies in your Presence deal/, 6.5], [/Allies in your Presence have #% increased (Attack|Cast) Speed/, 6.5]],
  TowerAugment: [[/additional random Modifier/, 10], [/four additional Abysses|three additional/, 9.5], [/Verisium Remnant/, 9], [/Effectiveness/, 8.5], [/Quantity|Rarity of Items/, 8], [/Rare Monsters/, 7.5], [/Monster Rarity|additional (Breach|Abysses)/, 7], [/Unique Boss/, 6], [/Splinters|Tribute|Experience|Runic|Pack Size/, 6], [/Gold/, 4], [/Shrine|Essence|Strongbox|Rogue Exile|Azmeri|Summoning Circle|Rare Chest|Magic Monsters/, 2.5], [/./, 4.5]],
};
const interest = (ref, cls) => { for (const [re, w] of SLOT[cls] || []) if (re.test(ref)) return w; if (MELEE.test(cls) || cls === 'Bow' || cls === 'Crossbow') { if (/^(#% increased Critical Hit Chance|#% to Critical (Hit Chance|Damage Bonus))/.test(ref)) return 6; if (/^#% increased Elemental Damage with Attacks/.test(ref)) return 7; } for (const [re, w] of COMMON) if (re.test(ref)) return w; return 3.5; };

const TOP = new Map();
/** Maior valor que cada atributo alcança neste tipo de item. */
function top(cls) {
  let o = TOP.get(cls); if (o) return o; TOP.set(cls, o = {}); const bs = new Map(), ts = typesOf(cls); for (const b of C.BASE.values()) if (ts.includes(b.type)) bs.set(b.type + [...b.tags].sort(), b);
  for (const b of bs.values()) for (const k of ['e', 'd', 'c']) for (const { m } of C.pool(b.n, k)) for (const line of m.text.split('\n')) { const s = matchStat(line.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '$2')); if (!s || !s.rolls.length) continue; const v = Math.abs(s.rolls.reduce((a, q) => a + q.v, 0) / s.rolls.length); o[s.st.r] = Math.max(o[s.st.r] || 0, v); }
  return o;
}
const DEF = { ar: 'Armour', ev: 'Evasion', es: 'EnergyShield', ward: 'Ward' }, DEFMAX = new Map();
/** Defesa alta para o tipo: a melhor base com os modificadores no teto, por volta de 2,7 vezes o valor puro. */
function defTop(cls, k) { const id = cls + k; if (!DEFMAX.has(id)) { let v = 0; for (const b of C.BASE.values()) if (typesOf(cls).includes(b.type)) v = Math.max(v, b.st?.[DEF[k]] || 0); DEFMAX.set(id, v * 2.7); } return DEFMAX.get(id); }

/** Para que tipo de build o atributo serve. */
const kindOf = ref => (/Minion|Companion|Allies in your Presence/.test(ref) ? 'minion' : /Spell|Cast Speed|Arcane Surge/.test(ref) ? 'spell' : /Attack|Melee|Bow|Projectile|Arrow|Accuracy|Quiver|Leech.*Physical/.test(ref) ? 'attack' : null);
const KINDN = { minion: () => tr('minion builds'), spell: () => tr('spell builds'), attack: () => tr('attack builds') };
const elOf = ref => (/Skills?|Damage/.test(ref) && !/Resistance/.test(ref) && ref.match(/\b(Fire|Cold|Lightning|Chaos|Physical)\b/)?.[1]) || null;

const LEVELS = [[5, 'key'], [3, 'good'], [0, 'low']], levelOf = s => LEVELS.find(x => s >= x[0])[1];
/** Aproveitamento da rolagem, 0 a 1. */
function quality(f, cls) {
  const v = Math.abs(f.value ?? 0), t = f.pseudo ? 0 : top(cls)[f.ref]; if (f.ref === '#% total Elemental Resistance') return Math.min(1, v / 100); if (f.ref === '+# total maximum Life') return Math.min(1, v / ((top(cls)['# to maximum Life'] || 150) * 0.95)); if (f.ref === '#% total to Chaos Resistance') return Math.min(1, v / 27); if (f.ref === '+# total to Attributes') return Math.min(1, v / 90);
  if (/additional random Modifier/.test(f.ref)) return Math.min(1, v / 2); if (cls === 'TowerAugment') return 0.7 + (f.roll ?? 60) * 0.003; // tablets quase só têm um tier: o que muda é a rolagem
  if (t && v) return Math.min(1, v / t); if (f.tier) return Math.max(0.2, 1.15 - f.tier * 0.15); return f.roll !== undefined ? 0.5 + f.roll / 200 : 0.7;
}
/**
 * Dá nota aos filtros do modelo: `score` (0 a 10), `lv` (key, good, low) e `why`. Devolve os candidatos do mais ao menos importante.
 */
function rank(m, it) {
  const cls = it.category, props = m.props.filter(p => ['dps', 'pdps', 'edps', 'ar', 'ev', 'es', 'ward', 'spirit'].includes(p.key)), stats = m.stats.filter(f => !f.covered && (f.pseudo || f.value !== null && f.value !== undefined));
  const raw = stats.map(f => ({ f, w: interest(f.ref, cls), q: quality(f, cls), kind: kindOf(f.ref), el: elOf(f.ref) }));
  for (const x of raw) x.s = x.w * x.q ** (/Movement Speed/.test(x.f.ref) ? 2.4 : /to Level of all/.test(x.f.ref) ? 0.9 : 1.25);
  // o lado do item: ataque, magia ou lacaios, pelo atributo mais forte de cada um
  const sum = {}; for (const x of raw) if (x.kind) sum[x.kind] = (sum[x.kind] || 0) + x.s; const main = Object.entries(sum).sort((a, b) => b[1] - a[1])[0]?.[0], els = {}; for (const x of raw) if (x.el) els[x.el] = (els[x.el] || 0) + 1; const crit = raw.filter(x => /Critical/.test(x.f.ref)).length;
  for (const x of raw) {
    const f = x.f, why = [tr('{0}% of the best roll on this item type', Math.round(x.q * 100))]; if (x.w <= 2.5) why.push(tr('few buyers look for it'));
    if (x.kind && main && x.kind !== main && sum[main] > sum[x.kind] * 1.3) { x.s *= 0.55; why.push(tr('doesn’t fit the rest of the item, which suits {0}', KINDN[main]())); } else if (x.kind && raw.filter(y => y.kind === x.kind && y.s > 2).length > 1) { x.s *= 1.1; why.push(tr('goes with other stats for {0}', KINDN[x.kind]())); }
    if (x.el && els[x.el] > 1) x.s *= 1.08; if (/Critical/.test(f.ref) && crit > 1) x.s *= 1.1; if (f.type === 'fractured') { x.s *= 1.15; why.push(tr('fractured, so it’s locked for crafting')); }
    f.score = Math.min(10, Math.round(x.s * 10) / 10); f.lv = levelOf(f.score); f.why = why.join('; ');
  }
  for (const p of props) {
    if (/dps$/.test(p.key)) { p.score = p.on ? 10 : 0; p.why = p.on ? tr('damage sets the price of this weapon') : ''; }
    else if (p.key === 'spirit') { p.score = Math.min(10, Math.round(9.5 * Math.min(1, p.value / 210) ** 1.25 * 10) / 10); p.why = ''; }
    else { const t = defTop(cls, p.key), q = t ? Math.min(1, p.value / t) : 0.5; p.score = Math.round((p.key === 'es' ? 8 : 6.5) * q ** 1.25 * 10) / 10; p.why = tr('{0}% of a very high value for this item type', Math.round(q * 100)); }
    if (p.score) p.lv = levelOf(p.score);
  }
  // o que vem da base, das runas ou de encanto não é do item em si: só entra quando muda muito o preço
  const own = f => !['rune', 'enchant', 'implicit'].includes(f.type) || (f.score >= 6 && /to Level of all|additional (Arrow|Projectile)/.test(f.ref)); for (const f of stats) if (!own(f)) { delete f.score; delete f.lv; delete f.why; }
  return [...props.filter(p => p.score > 0), ...stats.filter(own)].sort((a, b) => b.score - a.score);
}
/** Quantos filtros ligar. A rápida fica com os relevantes; a ampla solta os de menor nota. */
function choose(m, it) {
  const l = rank(m, it), broad = m.mode === 'broad', tablet = it.category === 'TowerAugment', best = l[0]?.score || 0, max = broad ? 3 : tablet ? 3 : 5; for (const x of [...m.props, ...m.stats]) if (x.score !== undefined || l.includes(x)) x.on = false;
  let on = l.filter(x => x.score >= Math.max(2.6, Math.min(3.6, best * 0.42))).slice(0, max); if (broad && on.length > 2) on = on.slice(0, Math.max(2, on.length - 1)); if (!on.length && best >= 1) on = l.slice(0, it.rarity === 'magic' || !GEAR.has(it.category) ? 1 : 2); for (const x of on) x.on = true;
  m.plain = GEAR.has(it.category) && it.rarity === 'rare' && !l.some(x => x.score >= 4); return l;
}
/** Peso do atributo ao comparar itens parecidos: o que manda no preço conta mais. */
const share = (ref, cls) => 0.25 + interest(ref, cls) / 6;

/** Quanto cada atributo do item mexeu no preço, entre os anúncios deste tipo que o usuário já viu. Regressão no logaritmo do preço, só com amostra e sinal suficientes. */
function drivers(rows, f, min = 40) {
  if (rows.length < min) return []; const ks = Object.keys(f).filter(k => { const n = rows.filter(r => r.f[k]).length; return n >= 10 && rows.length - n >= 10; }).slice(0, 14); if (!ks.length) return [];
  const n = rows.length, y = rows.map(r => Math.log(r.p)), my = y.reduce((a, b) => a + b, 0) / n, med = ks.map(k => { const v = rows.filter(r => r.f[k]).map(r => r.f[k]).sort((a, b) => a - b); return v[v.length >> 1]; }), X = rows.map(r => ks.map((k, i) => Math.min(2.5, (r.f[k] || 0) / med[i]))), mx = ks.map((_, i) => X.reduce((a, x) => a + x[i], 0) / n), d = ks.length;
  const A = ks.map((_, i) => ks.map((_, j) => X.reduce((s, x) => s + (x[i] - mx[i]) * (x[j] - mx[j]), 0) + (i === j ? 3 : 0))), I = A.map((_, i) => A.map((_, j) => +(i === j))), b = ks.map((_, i) => X.reduce((s, x, r) => s + (x[i] - mx[i]) * (y[r] - my), 0));
  for (let i = 0; i < d; i++) { let p = i; for (let r = i + 1; r < d; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [I[i], I[p]] = [I[p], I[i]]; const v = A[i][i]; if (Math.abs(v) < 1e-9) return []; for (let j = 0; j < d; j++) { A[i][j] /= v; I[i][j] /= v; } for (let r = 0; r < d; r++) if (r !== i) { const q = A[r][i]; for (let j = 0; j < d; j++) { A[r][j] -= q * A[i][j]; I[r][j] -= q * I[i][j]; } } }
  const beta = I.map(r => r.reduce((s, v, j) => s + v * b[j], 0)), res = X.reduce((s, x, r) => s + (y[r] - my - x.reduce((a, v, i) => a + (v - mx[i]) * beta[i], 0)) ** 2, 0) / Math.max(1, n - d - 1);
  return ks.map((k, i) => { const x = Math.min(2.5, f[k] / med[i]), se = Math.sqrt(Math.max(1e-9, res * I[i][i])); return { k, x: Math.exp(Math.max(-3, Math.min(3, beta[i] * x))), t: Math.abs(beta[i]) / se, n }; }).filter(o => o.t > 2.5 && Math.abs(Math.log(o.x)) > 0.12).sort((a, b) => Math.abs(Math.log(b.x)) - Math.abs(Math.log(a.x)));
}
/** Soma as resistências elementais e de caos, como a busca faz, para comparar com a linha de total. */
const ELE = [['#% to all Elemental Resistances', 3, 0], ['#% to Fire Resistance', 1, 0], ['#% to Cold Resistance', 1, 0], ['#% to Lightning Resistance', 1, 0], ['#% to Chaos Resistance', 0, 1], ['#% to Fire and Chaos Resistances', 1, 1], ['#% to Cold and Chaos Resistances', 1, 1], ['#% to Lightning and Chaos Resistances', 1, 1]];
const fold = f => { const o = { ...f }; let e = 0, c = 0; for (const [k, a, b] of ELE) if (o[k]) { e += o[k] * a; c += o[k] * b; delete o[k]; } if (e) o['#% total Elemental Resistance'] = e; if (c) o['#% total to Chaos Resistance'] = c; if (o['# to maximum Life']) { o['+# total maximum Life'] = o['# to maximum Life']; delete o['# to maximum Life']; } return o; };
module.exports = { fold, rank, choose, interest, share, top, drivers };
