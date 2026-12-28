'use strict';
const { tr } = require('./i18n');
// Transforma um item lido em um modelo de busca editável, com escolhas automáticas.
const G = require('./gamedata');
const V = require('./value');

const CATEGORY = { 'Amulet': 'accessory.amulet', 'Ring': 'accessory.ring', 'Belt': 'accessory.belt', 'Body Armour': 'armour.chest', 'Boots': 'armour.boots', 'Gloves': 'armour.gloves', 'Helmet': 'armour.helmet',
  'Shield': 'armour.shield', 'Buckler': 'armour.buckler', 'Focus': 'armour.focus', 'Quiver': 'armour.quiver', 'Bow': 'weapon.bow', 'Crossbow': 'weapon.crossbow', 'Claw': 'weapon.claw', 'Dagger': 'weapon.dagger',
  'One Hand Axe': 'weapon.oneaxe', 'One Hand Mace': 'weapon.onemace', 'One Hand Sword': 'weapon.onesword', 'Two Hand Axe': 'weapon.twoaxe', 'Two Hand Mace': 'weapon.twomace', 'Two Hand Sword': 'weapon.twosword',
  'Sceptre': 'weapon.sceptre', 'Staff': 'weapon.staff', 'Wand': 'weapon.wand', 'Warstaff': 'weapon.warstaff', 'Spear': 'weapon.spear', 'Flail': 'weapon.flail', 'Talisman': 'weapon.talisman', 'TrapTool': 'weapon.trap',
  'Jewel': 'jewel', 'Charm': 'flask.charm', 'Flask': 'flask', 'Relic': 'sanctum.relic', 'Map': 'map.waystone', 'TowerAugment': 'map.tablet', 'Active Skill Gem': 'gem.activegem', 'Support Skill Gem': 'gem.supportgem', 'MetaSkillGem': 'gem.metagem' };
const WEAPON = /^weapon\.(?!sceptre|wand|staff)/;
const ARMOUR = /^armour\.(?!quiver)/;

const { RES, STR } = V;
const ATTR = { '# to Strength': 1, '# to Dexterity': 1, '# to Intelligence': 1, '# to all Attributes': 3, '# to Strength and Intelligence': 2, '# to Strength and Dexterity': 2, '# to Dexterity and Intelligence': 2 };
const LOCAL_DEF = /^(#% increased (Armour|Evasion|Energy Shield|Runic Ward)(, | and |\b)|# to (Armour|Evasion Rating|maximum Energy Shield|maximum Runic Ward)$)/;
const LOCAL_WEAPON = /^(#% increased Physical Damage$|Adds # to # (Physical|Fire|Cold|Lightning|Chaos) Damage$|#% increased Attack Speed$)/;

const floor = (v, dp) => (dp ? Math.floor(v * 100) / 100 : Math.floor(v));

function rollFilter(mod, pct, range) {
  const st = G.statByRef.get(mod.ref);
  const v = mod.value;
  const f = { kind: 'stat', id: mod.ids, ref: mod.ref, text: mod.text, type: mod.type, tier: mod.tier, affix: mod.affix, value: v, lo: mod.lo, hi: mod.hi, on: false, option: mod.option, inv: mod.negate !== !!(st && st.inv) };
  if (v === null || v === undefined) return f;
  const dp = !Number.isInteger(v) || st?.dp;
  const dir = (st?.b ?? 1) * (mod.negate ? -1 : 1);
  const d = Number.isInteger(v) && Math.abs(v) <= 5 ? 0 : (range && mod.hi !== undefined && mod.hi !== mod.lo ? Math.abs(mod.hi - mod.lo) : Math.abs(v)) * pct / 100; // único: a folga é parte da faixa dele, senão a rolagem no teto é comparada com as medianas
  if (dir > 0) f.min = v > 0 ? Math.max(floor(v - d, dp), 0) : floor(v - d, dp);
  else if (dir < 0) f.max = dp ? Math.ceil((v + d) * 100) / 100 : Math.ceil(v + d);
  else f.min = f.max = v;
  if (mod.hi !== undefined && mod.hi !== mod.lo) f.roll = Math.round((mod.negate ? mod.hi - v : v - mod.lo) / (mod.hi - mod.lo) * 100);
  return f;
}

/** Faixa de rolagem de um único, para itens cujo texto não traz a faixa (personagem importado, texto colado simples). */
function uniqueRanges(it) {
  const bare = it.mods.filter(m => m.lo === undefined && m.value !== null && m.value !== undefined && ['explicit', 'implicit'].includes(m.type)); if (!it.uniq || !bare.length) return; const { matchStat } = require('./parser'), c = require('./iteminfo').info(it.uniq.n)?.card; if (!c) return;
  const at = (t, k) => { const m = matchStat(t.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '$' + k)); return m?.rolls.length ? { ref: m.st.r, v: m.rolls.reduce((a, q) => a + q.v, 0) / m.rolls.length } : null; };
  for (const u of c.mods) { if (!/\(-?[\d.]+--?[\d.]+\)/.test(u.text)) continue; const a = at(u.text, 1), b = at(u.text, 2), m = a && b && a.ref === b.ref && bare.find(x => x.ref === a.ref && x.lo === undefined); if (m && a.v !== b.v && m.value >= Math.min(a.v, b.v) * 0.8 && m.value <= Math.max(a.v, b.v) * 1.3) { m.lo = Math.min(a.v, b.v); m.hi = Math.max(a.v, b.v); } }
}
/**
 * mode 'quick': base e valores próximos do item (10%). 'broad': só a categoria e folga de 25%.
 */
function buildFilters(it, opt = {}) {
  const mode = opt.mode || 'quick';
  const pct = mode === 'exact' ? 0 : mode === 'broad' ? (opt.broadPct ?? 25) : (opt.quickPct ?? 10);
  const cat = CATEGORY[it.category] || (/Tablet|Tabuleta/.test(it.itemClass) ? 'map.tablet' : '');
  const m = { mode, lang: it.lang, category: cat, rarity: it.rarity, baseRef: it.baseRef, name: null, useBase: true, stats: [], props: [], misc: {}, listing: opt.listing || 'available', currency: null, tag: null };
  uniqueRanges(it); const info = it.info;
  const p = it.props;
  if (info?.t) { m.tag = info.t; m.bulk = true; }
  if (info?.x) { m.exchangeIds = info.x; }
  if (it.uniq) { m.name = it.uniq.n; m.baseRef = it.uniq.b || it.baseRef; }
  if (m.bulk) return m;
  const prop = (key, group, label, v, on, dp) => { if (v) m.props.push({ kind: 'prop', key, group, label, value: Math.round(v * 100) / 100, min: floor(v * (1 - pct / 100), dp), on: !!on }); };

  if (it.flags.unidentified) m.misc.identified = false;
  m.misc.corrupted = it.flags.corrupted ? true : (it.rarity === 'unique' || it.rarity === 'rare' ? false : null);
  if (it.flags.mirrored) m.misc.mirrored = true;
  if (it.flags.sanctified) m.misc.sanctified = true;

  if (it.rarity === 'gem') {
    m.misc.gemLevel = p.gemLevel ? { min: p.gemLevel, on: p.gemLevel >= 18 } : null;
    m.misc.quality = p.quality ? { min: p.quality, on: p.quality >= 20 } : null;
    m.misc.gemSockets = it.sockets ? { min: it.sockets, on: it.sockets >= 4 } : null;
    return m;
  }
  // nenhum modificador pede mais que 82: pedir 84 só esconderia bases iguais
  if (p.ilvl) m.misc.ilvl = { min: it.rarity === 'normal' || it.rarity === 'magic' || it.mods.some(x => x.type === 'fractured') ? Math.min(82, p.ilvl) : p.ilvl, on: it.rarity === 'normal' && p.ilvl >= 75 };
  if (p.quality > 20) m.misc.quality = { min: p.quality, on: true };
  if (it.sockets) m.misc.sockets = { min: it.sockets, on: !['unique'].includes(it.rarity) && it.sockets > (/chest|two|staff|bow|talisman/.test(cat) ? 2 : 1) }; // só encaixe acima do normal muda o preço

  const gear = !['map.waystone', 'map.tablet', 'jewel', 'sanctum.relic', 'flask', 'flask.charm'].includes(cat);
  const weapon = WEAPON.test(cat), armour = ARMOUR.test(cat);
  if (it.rarity !== 'unique' && it.rarity !== 'normal' && !it.flags.unidentified && gear) m.useBase = false;
  if (weapon && p.aps) {
    const phys = p.pdps20 || p.pdps, mainPhys = phys >= p.edps;
    const total = phys + p.edps + p.cdps, rare = it.rarity !== 'unique';
    prop('dps', 'equipment_filters', tr('Total DPS'), total, rare && p.edps > 0.15 * total && phys > 0.15 * total);
    prop('pdps', 'equipment_filters', tr('Physical DPS'), phys, rare && phys > 0.85 * total);
    prop('edps', 'equipment_filters', tr('Elemental DPS'), p.edps, rare && !mainPhys && p.edps > 0.85 * total);
    prop('crit', 'equipment_filters', tr('Critical chance'), p.crit, false, true);
    prop('aps', 'equipment_filters', tr('Attacks/s'), p.aps, false, true);
    prop('reload_time', 'equipment_filters', tr('Reload'), 0);
  }
  if (armour) {
    const n = it.rarity !== 'unique';
    const d = k => p[k + '20'] || p[k] || 0, top = Math.max(d('ar'), d('ev'), d('es'));
    for (const [k, l] of [['ar', tr('Armour')], ['ev', tr('Evasion')], ['es', tr('Energy shield')], ['ward', tr('Runic ward')]]) prop(k, 'equipment_filters', p[k + '20'] ? tr('{0} at 20% quality', l) : l, d(k), n && it.rarity !== 'normal' && d(k) >= top * 0.5 && top > (k === 'es' ? 60 : 150));
    prop('block', 'equipment_filters', tr('Block'), p.block, false);
  }
  if (p.spirit) prop('spirit', 'equipment_filters', tr('Spirit'), p.spirit, it.rarity !== 'unique' && p.spirit > 100);
  if (cat === 'map.waystone') {
    m.useBase = true;
    if (p.nameLevel) m.misc.mapTier = { min: p.nameLevel, max: p.nameLevel, on: true };
    m.useBase = !p.nameLevel; // o tier já identifica
    for (const [k, l, v, on] of [['map_revives', tr('Revives'), p.revives], ['map_packsize', tr('Pack size'), p.packSize], ['map_magic_monsters', tr('Monster effectiveness'), p.monsterEff], ['map_rare_monsters', tr('Monster rarity'), p.monsterRarity], ['map_bonus', tr('Waystone chance'), p.dropChance], ['map_iir', tr('Item rarity'), p.itemRarity]]) prop(k, 'map_filters', l, v, false);
  }

  // pseudos
  const pseudo = (ref, label, v, on) => { const st = G.statByRef.get(ref); if (st && v) m.stats.push({ kind: 'stat', pseudo: true, id: st.t.pseudo, ref, text: label.replace('#', Math.round(v)), type: 'pseudo', value: v, min: floor(v * (1 - pct / 100)), on: !!on }); };
  const covered = new Set();
  if (gear && it.rarity !== 'unique' && !it.flags.unidentified) {
    let ele = 0, chaos = 0, life = 0, attr = 0, nEle = 0, str = 0;
    for (const mod of it.mods) {
      const r = RES.find(x => x[0] === mod.ref); const v = (mod.negate ? -1 : 1) * (mod.value || 0);
      if (r) { ele += v * r[1]; chaos += v * r[2]; if (r[1]) nEle++; covered.add(mod); }
      if (mod.ref === '# to maximum Life') life += v;
      if (STR[mod.ref]) str += v;
      if (ATTR[mod.ref]) attr += v * ATTR[mod.ref];
    }
    if (ele > 0) pseudo('#% total Elemental Resistance', tr('+#% total elemental resistance'), ele, ele >= 40);
    if (chaos > 0) pseudo('#% total to Chaos Resistance', tr('+#% total chaos resistance'), chaos, chaos >= 15);
    if (life > 0) { pseudo('+# total maximum Life', tr('+# total maximum life'), life + str * 2, life >= 60); covered.add(it.mods.find(x => x.ref === '# to maximum Life')); }
    if (attr > 0) pseudo('+# total to Attributes', tr('+# total attributes'), attr, false);
  }

  // tablet quase gasto vale menos: compara com os que têm usos parecidos
  if (cat === 'map.tablet') { const u = it.mods.map(x => x.text.match(/(\d+) uses? remaining/)?.[1]).find(Boolean), st = G.statByRef.get('# uses remaining'); if (u && st) m.stats.push({ kind: 'stat', pseudo: true, id: st.t.pseudo, ref: '# uses remaining', text: tr('{0} uses remaining', u), type: 'pseudo', value: +u, min: +u, ...(+u <= 6 ? { max: +u + 2 } : {}), on: +u <= 6 }); }
  // dano elemental somado nos ataques: quem compra um anel de ataque aceita qualquer mistura de elementos
  if (gear && !weapon && it.rarity !== 'unique' && !it.flags.unidentified) { const fl = it.mods.filter(x => /^Adds # to # (Cold|Fire|Lightning) damage to Attacks$/.test(x.ref) && !['rune', 'enchant', 'implicit'].includes(x.type)); if (fl.length >= 2) { const v = fl.reduce((a, x) => a + (x.value || 0), 0), ids = ['Cold', 'Fire', 'Lightning'].flatMap(e => { const t = G.statByRef.get(`Adds # to # ${e} damage to Attacks`)?.t || {}; return ['explicit', ...new Set(fl.map(x => x.type).filter(k => k !== 'explicit'))].flatMap(k => t[k] || []); }); m.stats.push({ kind: 'stat', pseudo: true, sum: true, parts: fl.map(x => x.value || 0).filter((x, _, a) => x >= Math.max(...a) / 2), id: ids, ref: 'Adds # to # elemental damage to Attacks', text: tr('{0} average elemental damage to attacks, in total', Math.round(v * 10) / 10), type: 'pseudo', value: v, min: floor(v * (1 - pct / 100)), on: false }); for (const x of fl) covered.add(x); } }

  // mods
  for (const mod of it.mods) {
    if (!mod.ids.length) continue;
    const f = rollFilter(mod, it.rarity === 'unique' ? Math.min(pct, 10) : pct, it.rarity === 'unique');
    if (covered.has(mod)) f.covered = true;
    if ((weapon && LOCAL_WEAPON.test(mod.ref)) || (armour && LOCAL_DEF.test(mod.ref))) f.covered = true;
    if (p.spirit && mod.ref === '#% increased Spirit') f.covered = true;
    f.weight = V.interest(mod.ref, it.category);
    m.stats.push(f);
  }
  const mods = m.stats.filter(f => !f.pseudo);
  if (it.rarity === 'unique') {
    // versão exata do único: só rolagens variáveis relevantes e mods extras (corrupção, profanado)
    const vary = mods.filter(f => f.roll !== undefined && Math.abs(f.hi - f.lo) / (Math.abs(f.hi) || 1) > 0.08);
    vary.sort((a, b) => b.weight - a.weight);
    if (mode === 'quick') vary.slice(0, 3).forEach(f => { if (f.roll >= 50 && f.weight >= 3) f.on = true; });
    mods.forEach(f => { if (f.type === 'enchant' || f.option !== undefined) f.on = true; });
  } else if (it.rarity !== 'normal') {
    V.choose(m, it);
  }
  // igual ao item: todos os modificadores dele, com o valor exato, na mesma base
  if (mode === 'exact') { m.useBase = !m.misc.mapTier; for (const p of m.props) p.on = false; for (const f of m.stats) f.on = !f.pseudo && !['rune', 'implicit', 'enchant'].includes(f.type); }
  m.open = openSides(it, gear || cat === 'jewel'); if (m.open) { if (mode === 'craft') craftModel(m, it); m.stats.push(...openStats(m.open, mode === 'craft')); }
  return m;
}
/** Vagas de prefixo e sufixo, ou null se o item não aceita mais craft ou não dá para saber. */
function openSides(it, ok) {
  if (!ok || !['magic', 'rare'].includes(it.rarity) || ['corrupted', 'mirrored', 'sanctified', 'unidentified'].some(k => it.flags[k])) return null;
  let l = it.sides;
  // texto sem os cabeçalhos do jogo (personagem importado): acha o lado de cada modificador na lista do Craft
  if (!l) { const own = it.mods.filter(x => !['rune', 'enchant', 'implicit'].includes(x.type)); if (it.unknown.length || !own.length) return null; try { const r = require('./craft').fromParsed(it); if (r.miss.length) return null; l = r.item.mods.map(x => x.side); } catch { return null; } }
  const max = it.rarity === 'magic' ? 1 : it.category === 'Jewel' ? 2 : 3, n = s => l.filter(x => x === s).length, p = max - n('P'), s = max - n('S');
  return p >= 0 && s >= 0 && p + s > 0 ? { p, s } : null;
}
/** Filtros de vagas. Na consulta normal vêm desligados: ligados, só entram anúncios com pelo menos as mesmas vagas. */
const openStats = (o, on) => [[o.p, '# Empty Prefix Modifiers', tr('1 open prefix'), tr('{0} open prefixes', o.p)], [o.s, '# Empty Suffix Modifiers', tr('1 open suffix'), tr('{0} open suffixes', o.s)]].filter(x => x[0]).map(([n, ref, one, many]) => ({ kind: 'stat', pseudo: true, open: true, id: G.statByRef.get(ref).t.pseudo, ref, text: n === 1 ? one : many, type: 'pseudo', value: n, min: n, on, score: 10 }));
/** Base para craft: mesma base e nível, os modificadores que valem manter e pelo menos as mesmas vagas. */
function craftModel(m, it) {
  m.useBase = true; m.craft = true; m.plain = false; m.misc.corrupted = false; m.misc.mirrored = false; if (m.misc.ilvl) { m.misc.ilvl.min = Math.min(82, m.misc.ilvl.min); m.misc.ilvl.on = true; }
  for (const x of [...m.props, ...m.stats]) x.on = false;
  for (const { f, w, q } of V.keep(m, it)) { f.on = true; f.covered = false; f.score = Math.max(1, Math.round(w * q * 10) / 10); f.lv = V.levelOf(Math.max(5, f.score)); f.why = tr('{0}% of the best roll on this item type', Math.round(q * 100)); }
}

const MODEL_VERSION = 1;
function emptyModel(over = {}) {
  return { v: MODEL_VERSION, mode: 'manual', category: '', rarity: 'any', baseRef: '', name: null, useBase: true, stats: [], props: [], misc: {}, listing: 'available', currency: null, ...over };
}

/** Modelo -> corpo do POST /api/trade2/search */
function toQuery(m) {
  if (m.groups) return groupQuery(m);
  const q = { status: { option: m.listing || 'available' }, stats: [{ type: 'and', filters: [] }], filters: {} };
  const set = (g, k, v) => { ((q.filters[g] ??= { filters: {} }).filters[k] = v); };
  if (m.name) q.name = m.name;
  if ((m.useBase || m.name) && m.baseRef) q.type = m.baseRef;
  else if (m.category) set('type_filters', 'category', { option: m.category });
  if (m.rarity === 'unique') set('type_filters', 'rarity', { option: 'unique' });
  else if (m.rarity === 'normal' || m.rarity === 'magic') set('type_filters', 'rarity', { option: m.rarity });
  else if (m.rarity === 'rare') set('type_filters', 'rarity', { option: m.mode === 'cheap' || m.mode === 'craft' ? 'rare' : 'nonunique' });
  const x = m.misc || {};
  const rng = f => { const o = {}; if (num(f.min)) o.min = +f.min; if (num(f.max)) o.max = +f.max; return o; };
  if (x.ilvl?.on) set('type_filters', 'ilvl', rng(x.ilvl));
  if (x.quality?.on) set('type_filters', 'quality', rng(x.quality));
  if (x.sockets?.on) set('equipment_filters', 'rune_sockets', rng(x.sockets));
  if (x.mapTier?.on) set('map_filters', 'map_tier', rng(x.mapTier));
  if (x.gemLevel?.on) set('misc_filters', 'gem_level', rng(x.gemLevel));
  if (x.gemSockets?.on) set('misc_filters', 'gem_sockets', rng(x.gemSockets));
  for (const k of ['corrupted', 'mirrored', 'identified', 'sanctified']) if (x[k] === true || x[k] === false) set('misc_filters', k, { option: String(x[k]) });
  for (const p of m.props || []) if (p.on) set(p.group, p.key, rng(p));
  for (const s of m.stats || []) {
    if (!s.on || !s.id?.length) continue;
    let r = rng(s);
    if (s.inv) { const o = {}; if (r.max !== undefined) o.min = -r.max; if (r.min !== undefined) o.max = -r.min; r = o; }
    const mk = id => ({ id: s.option !== undefined ? `${id}|${s.option}` : id, ...(Object.keys(r).length && s.option === undefined ? { value: r } : {}), disabled: false });
    // o site recusa soma com peso de quem não está logado: pede a mesma quantidade de elementos, cada um a partir da menor rolagem do item
    if (s.sum) { const each = Math.max(1, Math.floor(Math.min(...s.parts) * (num(s.min) ? +s.min : s.value) / s.value)); q.stats.push({ type: 'count', value: { min: s.parts.length }, filters: s.id.map(id => ({ id, value: { min: each }, disabled: false })) }); } else if (s.id.length === 1) q.stats[0].filters.push(mk(s.id[0]));
    else q.stats.push({ type: 'count', value: { min: 1 }, filters: s.id.map(mk) });
  }
  if (m.currency) set('trade_filters', 'price', { option: m.currency });
  if (num(m.priceMax) || num(m.priceMin)) set('trade_filters', 'price', { ...(m.currency ? { option: m.currency } : {}), ...(num(m.priceMin) ? { min: +m.priceMin } : {}), ...(num(m.priceMax) ? { max: +m.priceMax } : {}) });
  if (m.collapse !== false) set('trade_filters', 'collapse', { option: 'true' });
  return { query: q, sort: { price: 'asc' } };
}
/** Ids de um atributo: os escolhidos na lista do site trazem um `id`; os montados pelo app (Profit Finder, Characters) trazem `types`. */
const idsOf = s => (s.id ? [s.id] : s.types?.[s.type] || []);
/** Atributos de uma busca manual com mínimo, no formato que a estimativa compara com cada anúncio. */
const groupStats = m => m.groups.filter(g => ['and', 'count', 'if'].includes(g.type)).flatMap(g => g.stats.filter(s => s.on && num(s.min)).map(s => ({ on: true, value: +s.min, id: idsOf(s), option: s.option ?? (s.id?.includes('|') ? s.id.split('|')[1] : undefined), ...(String(idsOf(s)[0]).startsWith('pseudo.') ? { pseudo: true, ref: G.idToStat.get(idsOf(s)[0])?.r } : {}) })));
/** Busca manual: filtros no formato do site (`raw`) e grupos de atributos (and, not, if, count, weight). */
function groupQuery(m) {
  const q = { status: { option: m.listing || 'available' }, stats: [], filters: {} }; if (m.name) q.name = m.name; if (m.baseRef) q.type = m.baseRef;
  for (const [g, fs] of Object.entries(m.raw || {})) for (const [k, v] of Object.entries(fs)) { const o = {}; if (num(v.min)) o.min = +v.min; if (num(v.max)) o.max = +v.max; if (v.option) o.option = String(v.option); if (v.input) o.input = v.input; if (Object.keys(o).length) ((q.filters[g] ??= { filters: {} }).filters[k] = o); }
  for (const g of m.groups) {
    const main = { type: g.type, filters: [] }; if (g.type === 'count' || g.type === 'weight') { main.value = {}; if (num(g.min)) main.value.min = +g.min; if (num(g.max)) main.value.max = +g.max; if (g.type === 'count' && main.value.min === undefined && main.value.max === undefined) main.value.min = 1; }
    for (const s of g.stats) { if (!s.on) continue; const ids = idsOf(s), v = {}; let a = num(s.min) ? +s.min : undefined, b = num(s.max) ? +s.max : undefined; if (s.inv) [a, b] = [b === undefined ? undefined : -b, a === undefined ? undefined : -a]; if (a !== undefined) v.min = a; if (b !== undefined) v.max = b; if (g.type === 'weight') v.weight = num(s.weight) ? +s.weight : 1; const mk = id => ({ id: s.option !== undefined && s.option !== null ? `${id}|${s.option}` : id, ...(Object.keys(v).length ? { value: v } : {}), disabled: false }); if (ids.length > 1 && (g.type === 'and' || g.type === 'if')) q.stats.push({ type: 'count', value: { min: 1 }, filters: ids.map(mk) }); else main.filters.push(...ids.map(mk)); }
    if (main.filters.length) q.stats.push(main);
  }
  if (!q.stats.length) q.stats.push({ type: 'and', filters: [] }); return { query: q, sort: m.sort || { price: 'asc' } };
}
const num = v => v !== '' && v !== null && v !== undefined && Number.isFinite(+v);

/** Busca de um único pelo nome, sem olhar rolagem: sem os corrompidos, que costumam ser mais baratos, como na avaliação do item. */
const byName = (d, listing) => emptyModel({ rarity: d.s === 'U' ? 'unique' : 'any', name: d.s === 'U' ? d.n : null, baseRef: d.s !== 'U' ? d.n : d.many ? '' : d.b, ...(d.many ? { baseAlt: d.b } : {}), listing, misc: d.s === 'U' ? { corrupted: false } : {} });
/** Quantas condições de atributo a busca tem, contando cada alternativa. */
const size = q => q.query.stats.reduce((a, g) => a + g.filters.length, 0);
/** Uma cópia da busca sem o atributo ligado de menor peso, ou null se só restar um. Busca montada pelo usuário não é mexida. */
function shrink(m) { if (m.groups) return null; const l = (m.stats || []).filter(s => s.on && s.id?.length); if (l.length < 2 && !(l.length && m.props?.some(p => p.on))) return null; const v = s => s.score ?? s.weight ?? 0, w = l.reduce((a, s) => (v(s) <= v(a) ? s : a)), c = structuredClone(m); c.stats[m.stats.indexOf(w)].on = false; return { model: c, cut: w.text }; }
module.exports = { size, shrink, byName, buildFilters, toQuery, groupStats, emptyModel, CATEGORY, rollFilter };
