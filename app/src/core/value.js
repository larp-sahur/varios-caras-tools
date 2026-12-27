'use strict';
// O que dá valor a um item: nota de cada atributo pelo tipo de item, pela rolagem perto do teto daquele tipo e pelo que combina com o resto do item.
const C = require('./craft'), { matchStat } = require('./parser'), { tr } = require('./i18n');

const ALIAS = { Warstaff: 'Quarterstaff', TrapTool: 'Trap' }, SHIELD = ['Targe', 'Crest Shield', 'Tower Shield'];
const typesOf = c => (c === 'Shield' ? SHIELD : [ALIAS[c] || c]);
const MELEE = /^(One|Two) Hand|Warstaff|Claw|Dagger|Flail|Spear|Talisman/, GEAR = new Set(['Amulet', 'Ring', 'Belt', 'Body Armour', 'Boots', 'Gloves', 'Helmet', 'Shield', 'Buckler', 'Focus', 'Quiver']);

/** Interesse geral do mercado por atributo, de 0 a 10. A primeira regra que casar vale. */
const COMMON = [
  [/requirements?$|Requirements$|Light Radius|per enemy killed|when you kill an enemy|(Stun|Ailment|Freeze) Threshold|Duration of|Duration on you|per Enemy Hit|Penalty|Knockback|Hits against you have|Thorns/i, 0.8],
  [/Minions have #% increased Movement Speed|Duration$|Duration on Enemies$|(Freeze|Pin|Immobilisation|Stun) Buildup|Leech|Blind Effect|Slowing Potency|faster$/i, 2],
  [/additional random Modifier|to Level of all/, 10], [/Surpassing chance to fire an additional|additional (Arrow|Projectile)s?(?! when)|fire (two|2) additional Projectiles/, 9.5], [/Movement Speed$/, 10], [/to Spirit$|increased Spirit$/, 9.5], [/^#% increased maximum Life$|to (all )?Maximum (Elemental|Fire|Cold|Lightning|Chaos) Resistance|to all maximum Resistances/i, 8.5],
  [/Gain #% of Damage as Extra|Attacks with this Weapon Penetrate|Damage Penetrates/, 8], [/Maximum (Frenzy|Power|Endurance) Charges/, 8.5], [/Rarity of Items/, 7.5], [/Reservation Efficiency/, 7.5], [/more Spell Damage/, 7.5], [/to maximum Block chance|Quality of all Skills/, 7], [/Critical (Spell )?Damage Bonus/, 7], [/Critical Hit Chance/, 6.5], [/(Attack|Cast|Skill) Speed/, 7], [/Spell Damage/, 6.5],
  [/to maximum Life$|total maximum Life/, 6.5], [/^#% increased (maximum )?Energy Shield$|total increased maximum Energy Shield/, 6], [/to maximum number of Summoned|to (Shade|Trap|Buried Blade) Limit|double number of Projectiles|Loads an additional bolt|bonuses gained from Equipped Quiver|Grenade Skills have \+# Cooldown|additional Aftershock/, 6], [/taken from Mana before Life|additional Physical Damage Reduction|Prevent #% of Damage from Deflected/, 5.5], [/applies to (Elemental|Chaos) Damage/, 5],
  [/increased (Global )?(Elemental|Physical|Chaos|Fire|Cold|Lightning|Projectile|Melee|Minion|Attack)?\s?Damage|deal #% (increased|more) Damage/, 5], [/Magnitude|Infusions|Withered/, 5], [/Minions|Companions/, 5], [/Allies in your Presence/, 5],
  [/^Adds # to #|elemental damage to Attacks/, 5.5], [/Chaos Resistance/, 6], [/Resistance/, 5], [/maximum Energy Shield/, 5.5], [/Global Armour, Evasion and Energy Shield/, 5.5], [/Deflection|Recouped|Block chance|additional time from terrain|activate a second time|second Fissure|gain an additional (Frenzy|Power|Endurance) Charge/, 4.5], [/Cooldown Recovery/, 5], [/maximum Mana/, 4], [/to all Attributes/, 4], [/total to Attributes/, 3], [/Dodge Roll/, 4], [/to (Strength|Dexterity|Intelligence)/, 2], [/Accuracy/, 2], [/Regenerat/, 2], [/Armour|Evasion/, 3], [/Flask|Charm/, 2.5],
];
/** Onde o mesmo atributo vale mais ou menos que o normal. */
const CASTER = [[/Cast Speed$/, 7.5], [/Critical Hit Chance for Spells/, 7], [/Spell Damage$/, 7.5]];
const SLOT = {
  Ring: [[/^Minions have #% to/, 4], [/^Adds # to # .*to Attacks|elemental damage to Attacks/, 7.5], [/Rarity of Items/, 8.5], [/Chaos Resistance/, 7], [/Elemental Resistance/, 7], [/maximum Mana$/, 4.5], [/Level of all/, 9]],
  Amulet: [[/Rarity of Items/, 8], [/^#% increased maximum Energy Shield/, 7.5], [/to all Attributes/, 4.5], [/Elemental Resistance/, 5]],
  Belt: [[/total maximum Life/, 8], [/Elemental Resistance/, 7], [/Chaos Resistance/, 6.5], [/Charm Slot/, 5], [/Charm Charges|Flask Charges|Flasks gain|Charms gain/, 3.5]],
  'Body Armour': [[/total maximum Life/, 8], [/total Elemental/, 6.5], [/Reservation Efficiency/, 8]],
  Boots: [[/total maximum Life/, 7], [/total Elemental/, 7], [/Chaos Resistance/, 6.5]],
  Gloves: [[/Attack Speed/, 8.5], [/Critical Hit Chance/, 7], [/^Adds # to #|elemental damage to Attacks/, 7], [/total Elemental/, 6]],
  Helmet: [[/total Elemental/, 6.5], [/total maximum Life/, 7]],
  Quiver: [[/Damage with Bow Skills/, 7], [/Attack Speed/, 8], [/^Adds # to #|elemental damage to Attacks/, 6], [/Projectile Speed/, 4], [/Pierce/, 3]],
  Wand: CASTER, Staff: CASTER, Focus: CASTER, Shield: [[/Elemental Resistance/, 6.5], [/total maximum Life/, 7]], Buckler: [[/Elemental Resistance/, 6.5], [/total maximum Life/, 7]],
  Sceptre: [[/Allies in your Presence deal/, 6.5], [/Allies in your Presence have #% increased (Attack|Cast) Speed/, 6.5], [/Allies in your Presence have #% increased Critical/, 6], [/Minions have #% increased maximum Life/, 6.5]],
  Jewel: [[/Effect of Notable Passive Skills in Radius/, 9], [/Upgrades Radius/, 7], [/Effect of Small Passive Skills in Radius/, 6], [/^#% increased Movement Speed$/, 8], [/^#% increased Attack Speed$/, 7], [/^#% increased maximum Energy Shield$/, 6.5], [/^#% increased Critical Damage Bonus$/, 6.5], [/^#% increased (Attack|Spell|Elemental|Global Physical) Damage$|Cast Speed$|Minions have #% increased Attack and Cast/, 6.5], [/^#% increased (Lightning|Projectile|Melee) Damage$|Equipped Quiver|Magnitude of Shock|Minions deal #% increased Damage$|Minions have #% increased Critical/, 6], [/Recover #%/, 5], [/increased Damage with (Bows|Crossbows|Spears|Quarterstaves|Maces|Swords|Daggers)/, 5], [/Rare and Unique Enemies|^#% increased (Cold|Fire|Chaos) Damage$|Magnitude|Recouped/, 5], [/Accuracy|(Freeze|Stun|Pin) Buildup|Curses|Knockback|Threshold/, 1], [/Rage/, 4.5], [/^#% increased (Armour|Evasion Rating)$/, 3]],
  TowerAugment: [[/additional random Modifier/, 10], [/spawn an additional Rare Monster when Stabilised|rerolling Favours an additional time|Reroll Favours.*twice/, 10], [/four additional Abysses|three additional Breaches|additional Verisium Remnant/, 9.5], [/Effectiveness/, 8.5], [/Quantity of Waystones found|Simulacrum Splinters|Fracturing Mirrors|chance to be Omens|gain an additional Crystal|Effectiveness for each closed/, 8.5], [/Pits in Map are twice|Rare Monsters are spawned from Abysses|Duplicate Runic Monsters|Expeditions in Map have # Remnant|Runic Monsters in your Maps are Duplicated|increased chance to be Rare$/, 8], [/Quantity of (Items|Hiveblood|Wombgifts)|Rarity of Items/, 7.5], [/number of Rare (Expedition )?Monsters|Rare Monsters in Map have/, 7.5], [/Monster Rarity|Abyssal Modifiers|generate an additional Reward|Surpassing chance/, 7], [/Azmeri Spirit|Rogue Exile|cost no Tribute|grant #% increased Tribute|One Level higher|one Level higher|additional (Breach|Abysses)|Abyssal Depths|Boss encased/, 6], [/Pack Size|Unique Bosses|Desecrated Currency|Magic Monsters$|Artifacts|Logbooks|Reward Progress/, 5], [/Gold|Experience|Runic|Tribute|dissipat|Map Bosses/, 4], [/Shrine|Essence|Strongbox|Summoning Circle|Rare Chest|also counts as/, 2], [/./, 4]],
};
const plainInterest = (ref, cls) => { for (const [re, w] of SLOT[cls] || []) if (re.test(ref)) return w; if (MELEE.test(cls) || cls === 'Bow' || cls === 'Crossbow') { if (/^(#% increased Critical Hit Chance|#% to Critical (Hit Chance|Damage Bonus))/.test(ref)) return 6.5; if (/^#% increased Elemental Damage with Attacks/.test(ref)) return 7; } for (const [re, w] of COMMON) if (re.test(ref)) return w; return 3; };
/** Efeito que só vale em certas situações interessa a menos gente. */
const COND = /\b(when on|while on|while moving|while stationary|if you('ve| have)|during any|while your|within 2m|further than|Recently|with Spells that cost|while wielding)\b/;
const interest = (ref, cls) => plainInterest(ref, cls) * (cls !== 'TowerAugment' && COND.test(ref) ? 0.65 : 1);

const TOP = new Map();
/** Maior valor que cada atributo alcança neste tipo de item. */
function top(cls) {
  let o = TOP.get(cls); if (o) return o; TOP.set(cls, o = {}); const bs = new Map(), ts = typesOf(cls); for (const b of C.BASE.values()) if (ts.includes(b.type)) bs.set(b.type + [...b.tags].sort(), b);
  for (const b of bs.values()) for (const k of ['e', 'd', 'c']) for (const { m } of C.possible(b.n, k)) for (const line of m.text.split('\n')) { const s = matchStat(line.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '$2')); if (!s || !s.rolls.length) continue; const v = Math.abs(s.rolls.reduce((a, q) => a + q.v, 0) / s.rolls.length); o[s.st.r] = Math.max(o[s.st.r] || 0, v); }
  return o;
}
const DEF = { ar: 'Armour', ev: 'Evasion', es: 'EnergyShield', ward: 'Ward' }, DEFFLAT = { ar: '# to Armour', ev: '# to Evasion Rating', es: '# to maximum Energy Shield' }, MAX = new Map();
const memo = (id, f) => { if (!MAX.has(id)) MAX.set(id, f()); return MAX.get(id); };
/** Defesa de uma peça excelente deste tipo: a melhor base com defesa fixa e aumentada no teto, mais o híbrido e a qualidade. */
const defTop = (cls, k) => memo('d' + cls + k, () => { let v = 0; for (const b of C.BASE.values()) if (typesOf(cls).includes(b.type)) v = Math.max(v, b.st?.[DEF[k]] || 0); return v && (v + (top(cls)[DEFFLAT[k]] || 0)) * 2.5 * 1.2; });
/** Dano por segundo de uma arma excelente deste tipo. */
const dpsTop = cls => memo('w' + cls, () => { const o = top(cls); let v = 0; for (const b of C.BASE.values()) if (typesOf(cls).includes(b.type) && b.st?.PhysicalMax) v = Math.max(v, ((b.st.PhysicalMin + b.st.PhysicalMax) / 2 + (o['Adds # to # Physical Damage'] || 0)) * (1 + ((o['#% increased Physical Damage'] || 0) + 79) / 100) * (b.st.AttackRateBase || 1) * 1.44); return v * 0.8; });
/** Propriedades de waystone que contam no preço: [interesse, valor alto]. */
const STONE = { map_magic_monsters: [8.5, 45], map_rare_monsters: [8, 45], map_iir: [8, 40], map_bonus: [6.5, 120], map_packsize: [6, 40] };

/** Para que tipo de build o atributo serve. */
const kindOf = ref => (/Minion|Companion|Allies in your Presence/.test(ref) ? 'minion' : /Spell|Cast Speed|Arcane Surge/.test(ref) ? 'spell' : /Attack|Melee|Bow|Projectile|Arrow|Accuracy|Quiver|Leech.*Physical/.test(ref) ? 'attack' : null);
const KINDN = { minion: () => tr('minion builds'), spell: () => tr('spell builds'), attack: () => tr('attack builds') };
const elOf = ref => (/Skills?|Damage/.test(ref) && !/Resistance/.test(ref) && ref.match(/\b(Fire|Cold|Lightning|Chaos|Physical)\b/)?.[1]) || null;

const LEVELS = [[5, 'key'], [3, 'good'], [0, 'low']], levelOf = s => LEVELS.find(x => s >= x[0])[1];
/** Aproveitamento da rolagem, 0 a 1. */
function quality(f, cls) {
  const v = Math.abs(f.value ?? 0), t = f.pseudo ? 0 : top(cls)[f.ref]; if (f.ref === '#% total Elemental Resistance') return Math.min(1, v / 100); if (f.ref === '+# total maximum Life') return Math.min(1, v / ((top(cls)['# to maximum Life'] || 150) * 0.95)); if (f.sum) return Math.min(1, v / (1.3 * Math.max(1, ...Object.entries(top(cls)).filter(([k]) => /^Adds # to # (Cold|Fire|Lightning) damage to Attacks/.test(k)).map(x => x[1])))); if (f.ref === '#% total to Chaos Resistance') return Math.min(1, v / 27); if (f.ref === '+# total to Attributes') return Math.min(1, v / 90);
  if (/additional random Modifier/.test(f.ref)) return Math.min(1, v / 2); if (cls === 'TowerAugment') return 0.7 + (f.roll ?? 60) * 0.003; // tablets quase só têm um tier: o que muda é a rolagem
  if (t && v) return Math.min(1, v / t); if (f.tier) return Math.max(0.2, 1.15 - f.tier * 0.15); return f.roll !== undefined ? 0.5 + f.roll / 200 : 0.7;
}
/**
 * Dá nota aos filtros do modelo: `score` (0 a 10), `lv` (key, good, low) e `why`. Devolve os candidatos do mais ao menos importante.
 */
function rank(m, it) {
  const cls = it.category, props = m.props.filter(p => ['dps', 'pdps', 'edps', 'ar', 'ev', 'es', 'ward', 'spirit'].includes(p.key) || STONE[p.key]), stats = m.stats.filter(f => cls !== 'Map' && !f.covered && f.ref !== '# uses remaining' && (f.pseudo || f.value !== null && f.value !== undefined));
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
  // peça híbrida: cada defesa conta contra o teto dela e o total é a soma, senão evasão com escudo pareceria fraca
  const defs = props.filter(p => DEF[p.key]), dq = Math.min(1, defs.reduce((a, p) => a + (defTop(cls, p.key) ? p.value / defTop(cls, p.key) : 0), 0)), share1 = p => p.value / (defTop(cls, p.key) || 1e9) / (dq || 1);
  for (const p of props) {
    if (/dps$/.test(p.key)) { const q = Math.min(1, p.value / (dpsTop(cls) || p.value)); p.score = p.on ? Math.max(3, Math.round(10 * q ** 0.8 * 10) / 10) : 0; p.why = p.on ? tr('damage sets the price of this weapon') + '; ' + tr('{0}% of a very high value for this item type', Math.round(q * 100)) : ''; }
    else if (p.key === 'spirit') { p.score = Math.min(10, Math.round(9.5 * Math.min(1, p.value / 210) ** 1.25 * 10) / 10); p.why = ''; }
    else if (STONE[p.key]) { const [w, hi] = STONE[p.key], q = Math.min(1, p.value / hi); p.score = Math.round(w * q ** 1.25 * 10) / 10; p.why = tr('{0}% of a very high value for this item type', Math.round(q * 100)); }
    else { p.score = share1(p) < 0.3 ? 0 : Math.round((p.key === 'es' ? 9 : 7.5) * dq ** 1.2 * 10) / 10; p.why = tr('{0}% of a very high value for this item type', Math.round(dq * 100)); }
    if (p.score) p.lv = levelOf(p.score);
  }
  // o que vem da base, das runas ou de encanto não é do item em si: só entra quando muda muito o preço
  const own = f => !['rune', 'enchant', 'implicit'].includes(f.type) || (f.score >= 6 && /to Level of all|additional (Arrow|Projectile)/.test(f.ref)); for (const f of stats) if (!own(f)) { delete f.score; delete f.lv; delete f.why; }
  return [...props.filter(p => p.score > 0), ...stats.filter(own)].sort((a, b) => b.score - a.score);
}
const LOCAL = /^#% increased (Physical Damage|Armour|Evasion|Energy Shield)|^Adds # to # (Physical|Fire|Cold|Lightning) Damage$/;
/** Item que vale pela base de craft: um mágico, ou um raro com um modificador travado, em que uma única linha está perto do teto. */
function craftBase(m, it, l) {
  if (!GEAR.has(it.category) && !MELEE.test(it.category) && !['Bow', 'Crossbow', 'Wand', 'Staff', 'Sceptre'].includes(it.category) || (it.props?.ilvl || 0) < 65 || it.flags?.corrupted) return null;
  const own = m.stats.filter(f => !f.pseudo && (it.rarity === 'magic' ? !['rune', 'enchant', 'implicit'].includes(f.type) : f.type === 'fractured')).map(f => ({ f, w: LOCAL.test(f.ref) ? 7 : interest(f.ref, it.category), q: quality(f, it.category) })).filter(x => x.w >= 6 && x.q >= 0.75).sort((a, b) => b.w * b.q - a.w * a.q)[0];
  if (!own) return null; if (it.rarity === 'rare' && l.some(x => x !== own.f && x.type !== 'fractured' && !(x.pseudo && own.f.covered) && x.score >= 4.5)) return null; return own;
}
/** Modificadores que alguém manteria ao continuar o craft: os fraturados e os bons para este tipo de item, do melhor ao pior. */
function keep(m, it) {
  return m.stats.filter(f => !f.pseudo && !['rune', 'enchant', 'implicit'].includes(f.type)).map(f => ({ f, w: LOCAL.test(f.ref) ? 7 : interest(f.ref, it.category), q: quality(f, it.category) })).filter(x => x.f.type === 'fractured' || (x.w >= 5 && x.q >= 0.6)).sort((a, b) => (b.f.type === 'fractured') - (a.f.type === 'fractured') || b.w * b.q - a.w * a.q).slice(0, 3);
}
/** Quantos filtros ligar. O comprador paga por duas ou três linhas: a rápida fica com as relevantes, a ampla solta a de menor nota. */
function choose(m, it) {
  const l = rank(m, it), broad = m.mode === 'broad', stone = it.category === 'Map', jewel = it.category === 'Jewel', best = l[0]?.score || 0, max = broad ? 3 : 4; for (const x of [...m.props, ...m.stats]) if (x.score !== undefined || l.includes(x)) x.on = false;
  const min = stone ? 4 : jewel ? 2.6 : it.category === 'TowerAugment' ? 3.4 : Math.max(2.6, Math.min(3.6, best * 0.42)); let on = [], n = 0, def = false; for (const x of l) { if (x.score < min || n >= max) continue; on.push(x); if (DEF[x.key]) { if (def) continue; def = true; } n++; }
  if (broad && n > 2) { const last = [...on].reverse().find(x => !DEF[x.key]); on = on.filter(x => x !== last); }
  if (!on.length && best >= 1 && !stone) on = l.slice(0, it.rarity === 'magic' || !GEAR.has(it.category) ? 1 : 2); for (const x of on) x.on = true;
  const cb = craftBase(m, it, l); if (cb) { for (const x of [...m.props, ...m.stats]) x.on = false; const f = cb.f; f.on = true; f.score ??= Math.round(cb.w * cb.q * 10) / 10; f.lv = levelOf(Math.max(5, f.score)); f.covered = false; f.why = tr('{0}% of the best roll on this item type', Math.round(cb.q * 100)); m.useBase = true; m.craft = true; if (m.misc.ilvl) m.misc.ilvl.on = true; }
  m.plain = !m.craft && it.rarity === 'rare' && (GEAR.has(it.category) || m.props.some(p => p.key === 'dps')) && !l.some(x => x.score >= 4); return l;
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
const RES = [['#% to all Elemental Resistances', 3, 0], ['#% to Fire Resistance', 1, 0], ['#% to Cold Resistance', 1, 0], ['#% to Lightning Resistance', 1, 0],
  ['#% to Fire and Lightning Resistances', 2, 0], ['#% to Fire and Cold Resistances', 2, 0], ['#% to Cold and Lightning Resistances', 2, 0],
  ['#% to Chaos Resistance', 0, 1], ['#% to Fire and Chaos Resistances', 1, 1], ['#% to Cold and Chaos Resistances', 1, 1], ['#% to Lightning and Chaos Resistances', 1, 1], ['#% to All Resistances', 3, 1]];
/** Atributos que dão Força, e com ela vida. */
const STR = { '# to Strength': 1, '# to all Attributes': 1, '# to Strength and Intelligence': 1, '# to Strength and Dexterity': 1 };
const fold = f => { const o = { ...f }; let e = 0, c = 0; for (const [k, a, b] of RES) if (o[k]) { e += o[k] * a; c += o[k] * b; delete o[k]; } if (e) o['#% total Elemental Resistance'] = e; if (c) o['#% total to Chaos Resistance'] = c; if (o['# to maximum Life']) { o['+# total maximum Life'] = o['# to maximum Life'] + 2 * Object.keys(STR).reduce((a, k) => a + (o[k] || 0), 0); delete o['# to maximum Life']; } return o; };
module.exports = { RES, STR, fold, levelOf, keep, rank, choose, interest, share, top, drivers };
