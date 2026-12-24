'use strict';
// Procura oportunidades de lucro: câmbio (preços negociados) e site de trade (preços anunciados).
const G = require('./gamedata'); const ODDS = require('../data/odds.json'); const { EX, DIV, CHAOS } = require('./exchange'); const { toEx } = require('./estimate'); const { tr } = require('./i18n');

// ---------- mercados vigiados
const st = ref => G.statByRef.get(ref); const stat = (ref, type, min) => ({ on: true, ref, types: st(ref).t, type, min: String(min) });
const LIFE = v => stat('+# total maximum Life', 'pseudo', v), RES = v => stat('#% total Elemental Resistance', 'pseudo', v), MS = v => stat('#% increased Movement Speed', 'explicit', v);
const CHAOS_RES = v => stat('#% total to Chaos Resistance', 'pseudo', v), RAR = v => stat('#% increased Rarity of Items found', 'explicit', v), SKILL = (k, v) => stat(`# to Level of all ${k} Skills`, 'explicit', v);
const model = o => ({ v: 2, mode: 'manual', name: null, baseRef: o.base || '', listing: 'securable', raw: { type_filters: { ...(o.cat ? { category: { option: o.cat } } : {}), rarity: { option: o.rarity || 'normal' }, ...(o.ilvl ? { ilvl: { min: String(o.ilvl) } } : {}) }, misc_filters: { corrupted: { option: 'false' }, mirrored: { option: 'false' } }, trade_filters: { collapse: { option: 'true' } }, ...(o.eq ? { equipment_filters: o.eq } : {}) }, groups: [{ type: 'and', stats: o.stats || [] }], sort: { price: 'asc' }, stats: [], props: [], misc: {} });
const BASES = {
  helmets: ['Ancestral Tiara', 'Freebooter Cap', 'Imperial Greathelm', 'Grinning Mask', 'Gladiatorial Helm', 'Cryptic Crown'], chests: ['Vile Robe', 'Slipstrike Vest', 'Soldier Cuirass', 'Sleek Jacket', 'Death Mail', 'Zenith Vestments', 'Corsair Coat', 'Warlord Cuirass'],
  gloves: ['Sirenscale Gloves', 'Polished Bracers', 'Massive Mitts', 'Secured Wraps', 'Blacksteel Gauntlets', 'Adherent Cuffs'], boots: ['Sekhema Sandals', 'Drakeskin Boots', 'Tasalian Greaves', 'Daggerfoot Shoes', 'Blacksteel Sabatons', 'Cryptic Leggings'],
  rings: ['Prismatic Ring', 'Breach Ring', 'Amethyst Ring', 'Gold Ring'], amulets: ['Gold Amulet', 'Solar Amulet', 'Stellar Amulet', 'Bloodstone Amulet'], belts: ['Heavy Belt', 'Utility Belt', 'Ornate Belt'], bows: ['Obliterator Bow', 'Gemini Bow', 'Warmonger Bow', 'Guardian Bow'], quivers: ['Visceral Quiver', 'Broadhead Quiver', 'Primed Quiver', 'Volant Quiver'],
  swords: ['Messer', 'Balanced Longsword', 'Imperial Sword', 'Tyrant Blade', 'Molten Shortsword', 'Khanda'],
};
const MARKETS = [['helmets', 'Helmets'], ['chests', 'Body armours'], ['gloves', 'Gloves'], ['boots', 'Boots'], ['rings', 'Rings'], ['amulets', 'Amulets'], ['belts', 'Belts'], ['bows', 'Bows'], ['quivers', 'Quivers'], ['swords', 'Swords']];
const dps = v => ({ pdps: { min: String(v) } });
const DONE = [
  ['helmets', 'Helmet: life 100+, resistances 60+', { cat: 'armour.helmet', stats: [LIFE(100), RES(60)] }], ['chests', 'Body armour: life 130+, resistances 60+', { cat: 'armour.chest', stats: [LIFE(130), RES(60)] }], ['chests', 'Body armour: energy shield 700+', { cat: 'armour.chest', eq: { es: { min: '700' } } }],
  ['gloves', 'Gloves: life 90+, resistances 60+', { cat: 'armour.gloves', stats: [LIFE(90), RES(60)] }], ['boots', 'Boots: 35% speed, life 80+, resistances 60+', { cat: 'armour.boots', stats: [MS(35), LIFE(80), RES(60)] }], ['rings', 'Ring: life 70+, resistances 80+', { cat: 'accessory.ring', stats: [LIFE(70), RES(80)] }],
  ['amulets', 'Amulet: +3 all spell skills', { cat: 'accessory.amulet', stats: [stat('# to Level of all Spell Skills', 'explicit', 3)] }], ['amulets', 'Amulet: +3 all projectile skills', { cat: 'accessory.amulet', stats: [stat('# to Level of all Projectile Skills', 'explicit', 3)] }], ['belts', 'Belt: life 140+, resistances 70+', { cat: 'accessory.belt', stats: [LIFE(140), RES(70)] }],
  ['bows', 'Bow: 450+ physical DPS', { cat: 'weapon.bow', eq: dps(450) }], ['quivers', 'Quiver: bow damage 40+, attack speed 10+', { cat: 'armour.quiver', stats: [stat('#% increased Damage with Bow Skills', 'explicit', 40), stat('#% increased Attack Speed', 'explicit', 10)] }], ['swords', 'One-hand sword: 400+ physical DPS', { cat: 'weapon.onesword', eq: dps(400) }, 'One Hand Sword'], ['swords', 'Two-hand sword: 700+ physical DPS', { cat: 'weapon.twosword', eq: dps(700) }, 'Two Hand Sword'],
];
// combinações menos óbvias: poucos vendedores, compradores específicos
const NICHE = [
  ['helmets', 'Helmet: rarity 15+, resistances 60+', { cat: 'armour.helmet', stats: [RAR(15), RES(60)] }], ['chests', 'Body armour: spirit 50+, life 100+', { cat: 'armour.chest', stats: [stat('# to Spirit', 'explicit', 50), LIFE(100)] }], ['gloves', 'Gloves: attack speed 10+, life 80+', { cat: 'armour.gloves', stats: [stat('#% increased Attack Speed', 'explicit', 10), LIFE(80)] }],
  ['boots', 'Boots: 35% speed, rarity 15+', { cat: 'armour.boots', stats: [MS(35), RAR(15)] }], ['rings', 'Ring: rarity 15+, resistances 50+', { cat: 'accessory.ring', stats: [RAR(15), RES(50)] }], ['amulets', 'Amulet: +3 all minion skills', { cat: 'accessory.amulet', stats: [SKILL('Minion', 3)] }], ['amulets', 'Amulet: +3 all melee skills', { cat: 'accessory.amulet', stats: [SKILL('Melee', 3)] }],
  ['belts', 'Belt: life 100+, chaos resistance 20+', { cat: 'accessory.belt', stats: [LIFE(100), CHAOS_RES(20)] }],
];
const MODES = ['exchange', 'base', 'craft', 'under', 'niche'];
function targets(groups, modes = MODES) {
  const out = []; for (const [g] of MARKETS) { if (!groups.includes(g)) continue; for (const b of modes.includes('base') || modes.includes('craft') ? BASES[g] || [] : []) { const boots = g === 'boots'; out.push({ id: 'base:' + b, kind: 'base', group: g, name: b, label: b, sub: boots ? 'ilvl 82+, 35% speed' : 'ilvl 82+', model: model({ base: b, ilvl: 82, ...(boots ? { rarity: 'nonunique', stats: [MS(35)] } : {}) }) }); } for (const [gg, l, o, cls, niche] of [...(modes.includes('craft') || modes.includes('under') ? DONE : []), ...(modes.includes('niche') ? NICHE.map(x => [x[0], x[1], x[2], undefined, true]) : [])]) if (gg === g) out.push({ id: 'done:' + l, kind: 'done', group: g, name: l, label: l, sub: '', cls, niche: !!niche, model: model({ rarity: 'nonunique', ...o }) }); } return out;
}

// ---------- anúncios
const med = v => { v = [...v].sort((a, b) => a - b); const n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
/** Até 3 anúncios, do mais barato para o mais caro, cada um de uma base diferente. */
function distinct(v) { const seen = new Set(), out = []; for (const { l } of v) { const b = l.card?.base || l.type || l.id; if (seen.has(b)) continue; seen.add(b); out.push(l); if (out.length === 3) break; } return out; }
/** Anúncios que custam bem menos que outros com modificadores iguais ou piores. O nível exigido por modificador mede a qualidade. */
const quality = l => (l.card?.mods || []).filter(m => ['explicit', 'fractured', 'desecrated', 'crafted'].includes(m.type)).reduce((a, m) => a + Math.max(0, ...m.tiers.map(t => t.lvl || 0)), 0);
function under(v) {
  const q = v.map(x => ({ ...x, q: quality(x.l) })), out = []; for (const x of q) { if (!x.instant || !x.q) continue; const comp = q.filter(y => y !== x && y.q && y.q <= x.q).map(y => y.ex); if (comp.length < 3) continue; const ref = med(comp); if (x.ex <= ref * 0.7) out.push({ l: x.l, ref, n: comp.length }); }
  return out.sort((a, b) => b.ref - a.ref).slice(0, 2);
}
/** Resume os anúncios mais baratos. Compra imediata tem preço real; anúncio por sussurro barato demais costuma ser isca. */
function summarize(rows, total, rateOf, prev, now = Date.now()) {
  const seen = new Set(), v = []; for (const l of rows) { const ex = toEx(l.price, rateOf); if (!ex || l.gone || seen.has(l.seller)) continue; seen.add(l.seller); v.push({ id: l.id, ex, instant: l.instant, at: l.at, seller: l.seller, l }); } v.sort((a, b) => a.ex - b.ex);
  while (v.length >= 4 && !v[0].instant && v[0].ex < med(v.slice(1, 6).map(x => x.ex)) * 0.4) v.shift(); if (!v.length) return { at: now, n: 0, total, ids: [] };
  const rest = v.slice(1), out = { at: now, n: v.length, total, low: v[0].ex, lowId: v[0].id, instant: v[0].instant, quick: rest.length ? rest[0].ex * 0.98 : null, likely: rest.length ? med(rest.slice(0, 5).map(x => x.ex)) : null, spread: rest.length > 1 ? rest[Math.min(4, rest.length - 1)].ex / rest[0].ex : null, fresh: v.filter(x => now - x.at < 864e5).length, ids: v.map(x => x.id), top: distinct(v), under: under(v) };
  // giro: anúncios da leitura anterior que sumiram (vendidos ou retirados)
  if (prev?.ids?.length && now - prev.at > 10 * 60e3) { const h = (now - prev.at) / 36e5, gone = prev.ids.filter(i => !out.ids.includes(i)).length; out.turn = { gone, of: prev.ids.length, hours: h }; } else if (prev?.turn) out.turn = prev.turn; return out;
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function confidence(s) { let c = clamp(s.n, 0, 8) / 8 * 40 + (s.spread ? (s.spread < 1.4 ? 30 : s.spread < 2 ? 18 : 6) : 0) + clamp(s.total, 0, 60) / 60 * 15 + (s.turn ? clamp(s.turn.gone / s.turn.of, 0, 0.5) * 30 : 0); if (s.n < 4) c = Math.min(c, 30); return { score: Math.round(c), level: c >= 65 ? 'high' : c >= 40 ? 'medium' : 'low' }; }
const liquidity = s => { if (s.turn && s.turn.hours > 0.15) { const d = s.turn.gone / s.turn.of / s.turn.hours * 24; return { level: d > 1 ? 'high' : d > 0.3 ? 'medium' : 'low', hours: s.turn.gone ? s.turn.hours * s.turn.of / s.turn.gone : null }; } return { level: s.fresh >= 6 ? 'medium' : 'low', hours: null }; };

// ---------- craft: valor esperado
const MARGIN = 0.5; // a simulação trata todo tier como igualmente provável; os melhores devem ser mais raros
const capConf = (c, ev) => { const score = Math.min(c.score, ev.p < 0.02 ? 30 : 55); return { score, level: score >= 40 ? 'medium' : 'low' }; };
/** Roteiro com menor custo médio por item vendável, contando as falhas como perda total. */
function craftEv(t, s, arr, cfg) {
  const px = cfg.priceOf; if (!px) return null; let best = null; for (const [x, y] of arr) { if (x.kind !== 'base' || !y.low) continue; for (const [route, sim, use] of (t.odds || ODDS[t.label])?.[x.name] || []) { const mats = Object.entries(use).map(([n, each]) => ({ n, each, ex: px(n) })); if (mats.some(m => !m.ex)) continue; const one = y.low + mats.reduce((a, m) => a + m.each * m.ex, 0), p = sim * MARGIN, per = one / p; if (!best || per < best.per) best = { route, base: x.name, baseEx: y.low, target: x.id, sim, p, one, per, mats, need: one / s.quick, n80: Math.ceil(Math.log(0.2) / Math.log(1 - p)) }; } }
  return best && { ...best, bank: best.n80 * best.one };
}
function listingOps(results, list, cfg) {
  const ops = [], byG = {}; for (const t of list) { const s = results[t.id]; if (s?.n) (byG[t.group] ??= []).push([t, s]); }
  for (const arr of Object.values(byG)) for (const [t, s] of arr) {
    if (s.quick && s.instant) { const p = s.quick - s.low, roi = p / s.low; if (roi >= cfg.minRoi && p >= cfg.minEx) ops.push({ id: 'flip:' + t.id, type: t.niche ? 'niche' : t.kind === 'base' ? 'base' : 'item', group: t.group, title: t.label, sub: t.sub, buy: s.low, quick: s.quick, likely: s.likely, profit: p, best: s.likely - s.low, roi, units: 1, conf: confidence(s), liq: liquidity(s), s, target: t.id, why: 'listed' }); }
    for (const u of s.under || []) { const ex = u.ref ? toEx(u.l.price, cfg.rateOf || (() => null)) : null; if (!ex) continue; const quick = u.ref * 0.9, p = quick - ex, roi = p / ex; if (roi < cfg.minRoi || p < cfg.minEx || (s.lowId === u.l.id && s.quick - s.low >= p)) continue; const c = Math.min(60, 25 + u.n * 5); ops.push({ id: 'under:' + u.l.id, type: 'under', group: t.group, title: t.label, sub: '', buy: ex, quick, likely: u.ref, profit: p, best: u.ref - ex, roi, units: 1, comps: u.n, conf: { score: c, level: c >= 40 ? 'medium' : 'low' }, liq: liquidity(s), s: { ...s, top: [u.l] }, target: t.id, why: 'listed' }); }
    if (t.kind === 'done' && !t.uniq && s.quick) { const bases = arr.filter(x => x[0].kind === 'base' && (!t.cls || G.find(x[0].name, 'I')?.c === t.cls)).sort((a, b) => a[1].low - b[1].low), b = bases[Math.floor(bases.length / 2)] || null, room = s.quick - (b ? b[1].low : 0); if (room >= cfg.minEx) { const ev = craftEv(t, s, arr, cfg); ops.push({ id: 'craft:' + t.id, type: 'craft', group: t.group, title: t.label, niche: t.niche, ev, base: b ? b[0].label : null, baseEx: b ? b[1].low : null, bases: bases.slice(0, 3).map(([x, y]) => ({ name: x.name, sub: x.sub, ex: y.low, room: s.quick - y.low, card: y.top?.[0]?.card, id: 'flip:' + x.id })), buy: ev ? ev.per : b ? b[1].low : null, quick: s.quick, likely: s.likely, room, profit: ev ? s.quick - ev.per : null, best: ev ? s.likely - ev.per : null, roi: ev ? s.quick / ev.per - 1 : null, units: 1, conf: ev ? capConf(confidence(s), ev) : confidence(s), liq: liquidity(s), s, target: t.id, why: 'listed' }); } }
  }
  return ops;
}

/** Linha de um alvo, com ou sem leitura, no mesmo formato das oportunidades. */
function rowOf(t, results, cfg) { const s = results[t.id], ok = !!s?.n, p = ok && s.quick ? s.quick - s.low : null; return { id: 'flip:' + t.id, type: t.kind === 'base' ? 'base' : 'item', group: t.group, title: t.label, sub: t.sub, target: t.id, why: 'listed', done: !!s, ...(ok ? { s, buy: s.low, quick: s.quick, likely: s.likely, profit: p, roi: p === null ? null : p / s.low, conf: confidence(s), liq: liquidity(s), pass: !!(s.instant && p !== null && p / s.low >= cfg.minRoi && p >= cfg.minEx) } : {}) }; }
/** Por categoria: as 3 bases mais promissoras e os itens prontos, mesmo os que não passam nos limites. */
function byCategory(results, list, cfg) {
  const row = t => rowOf(t, results, cfg);
  const val = o => (o.buy === undefined ? -1 : (o.pass ? 1e9 : 0) + Math.max(0, o.profit || 0) * W[o.conf.level] * (o.s.instant ? 1 : 0.3));
  return MARKETS.map(([g, l]) => { const all = list.filter(t => t.group === g).map(row); return { g, l, bases: all.filter(o => o.type === 'base').sort((a, b) => val(b) - val(a)).slice(0, 3), items: all.filter(o => o.type === 'item') }; }).filter(x => x.bases.length || x.items.length);
}

// ---------- câmbio: preços realmente negociados
function weighted(v) { v = [...v].sort((a, b) => a[0] - b[0]); const at = f => { const T = v.reduce((s, x) => s + x[1], 0) * f; let s = 0; for (const [x, w] of v) { s += w; if (s >= T) return x; } return null; }; return { q25: at(0.25), mid: at(0.5), q75: at(0.75) }; }
function exchangeOps(exchange, cfg) {
  const ops = [], hours = exchange.hours, keys = Object.keys(hours).map(Number).sort((a, b) => b - a); if (keys.length < 6) return ops; const top = keys[0], seen = new Set(), rate = exchange.rates(); if (!rate) return ops;
  for (const it of G.items) {
    if (!it.x || seen.has(it.x[0]) || it.x.some(x => [EX, DIV, CHAOS].includes(x))) continue; seen.add(it.x[0]); const s = exchange.series(it.x); if (s.length < 6) continue; const recent = s.filter(p => p.h > top - 4 * 3600), day = s.filter(p => p.h > top - 24 * 3600); if (!recent.length || !day.length) continue;
    const now = weighted(recent.map(p => [p.ex, p.q])).mid, all = weighted(s.map(p => [p.ex, Math.min(p.q, 5000)])), vol = day.reduce((a, p) => a + p.q, 0), value = vol * now; if (value < cfg.minVolEx) continue;
    const old = s.filter(p => p.h <= top - 4 * 3600 && p.h > top - 12 * 3600), slope = old.length ? now / weighted(old.map(p => [p.ex, p.q])).mid - 1 : 0, dip = all.mid / now - 1, liq = { level: value > 40 * cfg.minVolEx ? 'high' : value > 8 * cfg.minVolEx ? 'medium' : 'low', hours: null }, cap = Math.max(1, Math.floor(vol * 0.03));
    if (dip >= cfg.minRoi && now <= all.q25 * 1.03) { const sell = all.q25 > now * 1.02 ? all.q25 : (now + all.mid) / 2, c = clamp(45 + s.length / 2 - Math.max(0, -slope) * 400 - (all.q75 / all.q25 - 1) * 25, 5, 90); ops.push({ id: 'dip:' + it.x[0], type: 'dip', group: 'exchange', item: it, title: it.n, buy: now, quick: sell, likely: all.mid, profit: sell - now, best: all.mid - now, roi: sell / now - 1, units: cap, vol, slope, falling: slope < -0.03, conf: { score: Math.round(c), level: c >= 65 ? 'high' : c >= 40 ? 'medium' : 'low' }, liq, why: 'traded' }); }
    // mesma hora, moedas diferentes: compra numa, vende na outra
    const by = [[], [], []]; for (const h of keys) { if (h <= top - 24 * 3600) break; const r = exchange.ratesAt(h) || rate; for (const id of it.x) for (const [q, m, p] of hours[h][id] || []) { if (p / q < 3 && q / p < 3 && p !== q) { /* frações pequenas arredondam demais */ if (Math.min(p, q) < 20) continue; } if (p === q) continue; const w = m === 0 ? r.divine : m === 1 ? r.chaos : 1; if (w) by[m].push([p / q * w, q]); } }
    const px = by.map((v, m) => { const q = v.reduce((a, x) => a + x[1], 0); return q * now >= cfg.minVolEx && v.length >= 5 ? { m, ex: weighted(v).mid, q, n: v.length } : null; }).filter(Boolean); if (px.length > 1) { px.sort((a, b) => a.ex - b.ex); const a = px[0], b = px.at(-1), roi = b.ex / a.ex - 1; if (roi >= Math.max(0.04, cfg.minRoi / 2) && roi < 0.6) { const cur = ['divine', 'chaos', 'exalted'], c = clamp(30 + Math.min(a.n, b.n) * 1.5, 10, 70); ops.push({ id: 'spread:' + it.x[0], type: 'spread', group: 'exchange', item: it, title: it.n, from: cur[a.m], to: cur[b.m], buy: a.ex, quick: b.ex, likely: b.ex, profit: b.ex - a.ex, best: b.ex - a.ex, roi, units: Math.max(1, Math.floor(Math.min(a.q, b.q) * 0.03)), vol, conf: { score: Math.round(c), level: c >= 65 ? 'high' : c >= 40 ? 'medium' : 'low' }, liq, why: 'traded' }); } }
  }
  return ops;
}

// ---------- avaliação comercial
/** Prioridade: A exige margem, demanda medida e boa liquidez; C é aposta. */
function grade(o, cfg) {
  // queda no câmbio: o retorno pedido vale para a volta ao preço da semana; a venda rápida só precisa cobrir a operação
  const need = o.type === 'spread' ? cfg.minRoi / 2 : o.type === 'dip' ? 0.02 : cfg.minRoi; if (!(o.profit > 0) || !(o.roi >= need) || (o.type === 'dip' && !(o.best / o.buy >= cfg.minRoi))) return null; const proved = o.why === 'traded' || !!o.s?.turn;
  if (o.falling || o.conf.level === 'low' || (o.ev && o.ev.p < 0.02) || o.liq.level === 'low') return 'C'; if (o.type !== 'craft' && o.type !== 'under' && proved && o.roi >= cfg.minRoi / 2 && (o.conf.level === 'high' || o.liq.level === 'high')) return 'A'; return 'B';
}
/** Campos da análise: faixa de investimento, concorrência, dificuldade, tempo e tendência. */
function assess(o, cfg, divine, hist) {
  const invest = o.ev ? o.ev.bank : o.buy * (o.why === 'traded' ? Math.max(1, Math.min(o.units, Math.floor(cfg.capital * divine * cfg.perOp / 100 / o.buy) || 1)) : 1), d = invest / divine; return { ...o, grade: grade(o, cfg), invest, band: d <= 10 ? 'low' : d <= 30 ? 'medium' : 'high', rival: o.why === 'traded' ? null : o.s.total < 20 ? 'low' : o.s.total < 100 ? 'medium' : 'high', hard: o.type === 'craft' ? (o.ev && o.ev.p >= 0.05 ? 'medium' : 'high') : 'low', trend: trend(hist) };
}
/** Compara a primeira e a última leitura guardadas. */
function trend(h) { if (!h || h.length < 2) return null; const a = h[0], b = h.at(-1), f = k => (a[k] > 0 && b[k] > 0 ? b[k] / a[k] - 1 : null); return { hours: (b.at - a.at) / 36e5, low: f('low'), likely: f('likely'), total: f('total') }; }
/** Mercados que mudaram entre leituras: preço subindo, caindo ou anúncios se acumulando. */
function watch(results, list) { const out = []; for (const t of list) { const x = trend(results[t.id]?.hist); if (!x || x.hours < 0.15) continue; const why = x.total > 0.25 && !(x.likely > 0.05) ? 'crowded' : x.likely > 0.1 ? 'rising' : x.likely < -0.1 ? 'falling' : null; if (why) out.push({ target: t.id, group: t.group, title: t.label, why, ...x }); } return out.sort((a, b) => Math.abs(b.likely || b.total) - Math.abs(a.likely || a.total)).slice(0, 8); }

// ---------- alocação do capital
const W = { high: 1, medium: 0.65, low: 0.3 };
const score = o => (o.profit ?? 0) * Math.min(o.units || 1, 20) ** 0.5 * W[o.conf.level] * (0.5 + W[o.liq.level] / 2) * (o.falling ? 0.4 : 1) * (0.6 + Math.min(o.roi, 1));
/** Divide o capital: reserva, teto por operação e teto por tipo de mercado. */
function plan(ops, cfg, divine) {
  const cap = cfg.capital * divine, tied = cfg.tied || 0, free = Math.max(0, cap * (1 - cfg.reserve / 100) - tied), per = cap * cfg.perOp / 100, group = free * 0.45; let left = free; const used = {}, out = [];
  for (const o of ops.filter(o => o.profit > 0 && (cfg.risk === 'high' || o.conf.level !== 'low') && !(o.ev && o.ev.bank > cap * cfg.perOp / 100) && !(cfg.risk !== 'high' && o.falling)).sort((a, b) => score(b) - score(a))) { if (out.length >= 10) break; if (out.some(x => x.o.item && x.o.item === o.item)) continue; const max = Math.min(per, left, group - (used[o.type] || 0)), n = Math.min(o.units, Math.floor(max / o.buy + 1e-9)); if (n < 1) continue; const cost = n * o.buy; if (n * o.profit < cfg.minEx) continue; out.push({ o, n, cost, profit: n * o.profit, best: n * o.best }); left -= cost; used[o.type] = (used[o.type] || 0) + cost; }
  return { rows: out, reserve: Math.max(0, cap - free - tied), tied, invested: free - left, idle: left, profit: out.reduce((a, r) => a + r.profit, 0), best: out.reduce((a, r) => a + r.best, 0) };
}
module.exports = { ODDS, model, rowOf, grade, assess, trend, watch, under, craftEv, MARGIN, MODES, DONE, NICHE, byCategory, targets, summarize, listingOps, exchangeOps, plan, confidence, liquidity, score, MARKETS, BASES, med };
