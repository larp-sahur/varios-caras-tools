'use strict';
// Ficha de qualquer item pelo nome, no mesmo formato do cartão de anúncio. Efeitos de únicos, gemas e runas vêm do Path of Building 2 (MIT).
const I = require('../data/info.json'), G = require('./gamedata'), { tr } = require('./i18n');
const C = require('./craft');
/** Efeito das moedas de craft, em texto próprio. */
const CUR = {
  trans: 'Upgrades a normal item to magic with one modifier.', aug: 'Adds one modifier to a magic item.', regal: 'Upgrades a magic item to rare and adds one modifier.', alch: 'Upgrades a normal or magic item to rare with four new modifiers.', exalt: 'Adds one random modifier to a rare item.', chaos: 'Removes one random modifier from a rare item and adds a new one.', annul: 'Removes one random modifier.', divine: 'Rerolls the values of the modifiers within their tiers.', frac: 'Fractures one random modifier on a rare item with at least four, locking it.', vaal: 'Corrupts the item with an unpredictable result. A corrupted item can’t be crafted further.', forge: 'Marks one modifier you choose on a rare item. The Reforging Bench turns the mark into a random fractured modifier.', vial: 'Marks one suffix you choose. The Reforging Bench turns it into a fractured Bloodforged modifier.', bone: 'Adds a hidden desecrated modifier to a rare item. Reveal it at the Well of Souls and pick one of three.',
};
const OME = { side: s => (s === 'P' ? 'The next use adds only a prefix.' : 'The next use adds only a suffix.'), rside: s => (s === 'P' ? 'The next use removes only a prefix.' : 'The next use removes only a suffix.'), two: () => 'The next use adds two modifiers.', homog: () => 'The next use adds a modifier that shares a type with one already on the item.', whittle: () => 'The next use removes the lowest-level modifier.', des: () => 'The next use removes only the desecrated modifier.', lord: () => 'Guarantees a modifier from this Abyssal Lord among the options.', echo: () => 'Lets you reroll the three options once.' };
const blank = (name, type, rarity) => ({ name, type, base: type, rarity, icon: null, w: 1, h: 1, ilvl: 0, stack: 0, props: [], extra: [], reqs: [], skills: [], mods: [], sockets: 0, socketed: [], flavour: '', desc: '', flags: [], dps: 0, pdps: 0, edps: 0, note: '', league: '' });
const mod = (type, text) => ({ type, text, id: '', tiers: [] }), line = (a, b) => [[a + ': ', -1], [String(b), 0]];
/** Base: a do Path of Building ou, para as que ele não tem (Runeforged, por exemplo), a do RePoE. */
const baseOf = n => C.BASE.get(n) || (I.bi[n]?.st && { type: G.find(n, 'I')?.c || '', st: I.bi[n].st, req: I.bi[n].req || {}, imp: I.bi[n].imp || '' }) || null;
const impl = s => { const l = (s || '').split('\n').filter(Boolean), v = l.filter(t => /^\{variant:/.test(t)).map(t => t.replace(/^\{[^}]*\}/, '')); return { fixed: l.filter(t => !/^\{variant:/.test(t)), pool: v }; };
const poolOf = l => { const u = [...new Set(l)]; return { n: u.length, l: u.slice(0, 14) }; };
function baseInto(c, n) { const b = baseOf(n); if (!b) return false; if (b.st.BlockChance) c.props.push(line(tr('Block chance'), b.st.BlockChance + '%')); c.props.push([[tr(b.type), -1]]); for (const [k, l] of [['Armour', 'Armour'], ['Evasion', 'Evasion'], ['EnergyShield', 'Energy shield'], ['Ward', 'Runic ward']]) if (b.st[k]) c.props.push(line(tr(l), b.st[k])); if (b.st.PhysicalMax) c.props.push(line(tr('Physical damage'), `${b.st.PhysicalMin}-${b.st.PhysicalMax}`)); if (b.st.AttackRateBase) c.props.push(line(tr('Attacks/s'), b.st.AttackRateBase)); if (b.st.CritChanceBase) c.props.push(line(tr('Critical chance'), b.st.CritChanceBase + '%')); if (b.req.level) c.reqs.push([['Level: ', -1], [String(b.req.level), 0]]); for (const [k, l] of [['str', 'Str'], ['dex', 'Dex'], ['int', 'Int']]) if (b.req[k]) c.reqs.push([[String(b.req[k]), 0], [' ' + l, -1]]); return true; }
function info(n) {
  if (!n) return null; const items = G.items.filter(i => i.n === n), it = items.find(i => i.i) || items[0]; let c;
  if (I.uq[n]) { const [b, lvl, imp, mods, fl, , pool] = I.uq[n]; c = blank(n, b, 'unique'); baseInto(c, b); if (lvl) c.reqs = [[['Level: ', -1], [lvl, 0]], ...c.reqs.filter(r => r[0][0] !== 'Level: ')]; c.mods = [...imp.map(t => mod('implicit', t)), ...mods.map(t => mod('explicit', t))]; c.flavour = fl; if (pool?.length) c.pool = poolOf(pool); else if (!c.mods.length && !c.props.length) c.desc = I.bi[b]?.d || ''; const u = items.find(i => i.s === 'U'); return { card: { ...c, icon: G.iconUrl(u || it) }, x: null }; }
  if (it?.s === 'U') return { card: { ...blank(n, it.b || '', 'unique'), icon: G.iconUrl(it), desc: tr('No effect data for this item yet.') }, x: null };
  if (I.gem[n] || it?.s === 'G') { const g = I.gem[n]; c = blank('', n, 'gem'); if (g) { c.props.push([[[g[0], g[1]].filter(Boolean).join(', '), -1]]); c.desc = g[2]; } else c.desc = tr('No effect data for this item yet.'); }
  else if (I.rn[n]) { c = blank('', n, 'currency'); const by = new Map(); for (const [slot, ls, lvl] of I.rn[n]) { const k = ls.join('\n'); if (!by.has(k)) by.set(k, []); by.get(k).push(slot); if (lvl && !c.reqs.length) c.reqs.push([['Level: ', -1], [String(lvl), 0]]); } for (const [t, slots] of by) c.mods.push({ ...mod('rune', t), slot: slots.join(', ') }); }
  else if (baseOf(n)) { c = blank('', n, 'normal'); baseInto(c, n); const im = impl(baseOf(n).imp); c.mods = im.fixed.map(t => mod('implicit', t)); if (im.pool.length) c.pool = poolOf(im.pool); }
  else {
    c = blank('', n, 'currency'); const m = C.METHODS.find(x => x.name === n && x.id !== 'scour'), o = C.OMENS.find(x => x.n === n);
    if (m?.op === 'ess') { c.desc = tr(m.rare ? 'Removes one random modifier from a rare item and adds this one:' : 'Upgrades a magic item to rare and adds this modifier:'); for (const [cls, t] of C.essenceText(n)) c.mods.push({ ...mod('crafted', t), slot: cls }); } else if (m) { c.desc = tr(CUR[m.op]); if (m.min) c.props.push(line(tr('Minimum modifier level'), m.min)); if (m.cap < 100) c.props.push(line(tr('Maximum item level'), m.cap)); } else if (o) c.desc = Object.entries(o.f).map(([k, v]) => tr(OME[k](v))).join(' ');
    else if (!it) return null;
  }
  const bi = I.bi[n]; if (bi && !c.desc && !c.mods.length) c.desc = [bi.d, bi.u].filter(Boolean).join('\n\n');
  return { card: { ...c, icon: G.iconUrl(it) }, x: it?.x || null, pt: it?.p || null };
}
/** O que cada passiva dá, para linhas como "Allocates X". */
let PAS = null; const passives = () => { if (!PAS) { PAS = {}; const t = require('../data/tree/tree.json'); for (const n of Object.values(t.nodes)) if (['not', 'key'].includes(n.t) && n.s.length && !PAS[n.n]) PAS[n.n] = n.s; } return PAS; };
module.exports = { info, keywords: () => ({ kw: I.kw, alias: I.alias, aff: I.aff, pas: passives(), sk: I.sk }), CUR, OME };
