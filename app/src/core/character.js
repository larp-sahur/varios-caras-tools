'use strict';
// Aba Characters: transforma um código do Path of Building em personagem completo (itens, gemas, passivas e números).
const G = require('./gamedata'), { CATEGORY } = require('./filters'), { matchStat } = require('./parser'), B = require('./builds');
const { attr, unx, bytes, codes, hash } = B.raw;
const tag = (x, re) => (x.match(re) || [''])[0], ids = s => String(s || '').split(',').map(x => x.trim()).filter(x => /^\d+$/.test(x));
const KIND = { rune: 'rune', enchant: 'enchant', implicit: 'implicit', fractured: 'fractured', desecrated: 'desecrated', crafted: 'crafted', mutated: 'mutated' };
/** Base de um item mágico ou normal, cujo nome vem junto com o prefixo e o sufixo. */
function baseIn(s) { const w = s.split(' '); for (let n = w.length; n; n--) for (let i = 0; i + n <= w.length; i++) { const b = G.find(w.slice(i, i + n).join(' '), 'I'); if (b) return b; } return null; }
/** Um item do Path of Building no formato do cartão que o app já desenha. */
function readItem(body) {
  const ranges = Object.fromEntries([...body.matchAll(/<ModRange\b[^>]*>/g)].map(m => [attr(m[0], 'id'), +attr(m[0], 'range')])), l = unx(body.replace(/<[^>]*>/g, '')).split('\n').map(x => x.trim()).filter(Boolean), r = (l[0] || '').match(/^Rarity: (\w+)/); if (!r) return null;
  const rarity = { relic: 'unique' }[r[1].toLowerCase()] || r[1].toLowerCase(), two = ['rare', 'unique'].includes(rarity) && l[2] && !/^[\w ]+: /.test(l[2]), name = two ? l[1] : '', type = (two ? l[2] : l[1] || '').replace(/^Superior /, ''), info = two ? G.find(type, 'I') : baseIn(type), uq = rarity === 'unique' ? (G.byName.en.get(name) || []).find(i => i.s === 'U') : null;
  const f = k => { const x = l.find(y => y.startsWith(k + ': ')); return x ? x.slice(k.length + 2) : ''; }, at = l.findIndex(x => /^Implicits: \d+/.test(x)), imp = at < 0 ? 0 : +l[at].slice(11), vars = new Set(l.map(x => x.match(/^Selected (?:Alt )?Variant(?: \w+)?: (\d+)/)?.[1]).filter(Boolean)), mods = [], flags = new Set();
  const ver = f('Selected Version'), bas = f('Selected Base Variant'), grp = Object.fromEntries(l.map(x => x.match(/^Selected Variant Group: (\d+)=(\d+)/)).filter(Boolean).map(m => [m[1], m[2]])), has = (t, k, v) => { const m = t.match(new RegExp(`\\{${k}:([\\d,]+)\\}`)); return !m || !v || m[1].split(',').includes(v); };
  if (at >= 0) l.slice(at + 1).forEach((x, i) => {
    if (/^(Corrupted|Mirrored|Sanctified|Twice Corrupted)$/.test(x)) { flags.add(x); return; } const t = (x.match(/^(\{[^}]*\})+/) || [''])[0], v = t.match(/\{variant:([\d,]+)\}/); if (!has(t, 'version', ver) || !has(t, 'base', bas)) return; const gp = t.match(/\{group:([\d,]+)\}/); if (gp && v && Object.keys(grp).length) { if (!gp[1].split(',').some(q => v[1].split(',').includes(grp[q]))) return; } else if (v && vars.size && !v[1].split(',').some(q => vars.has(q))) return; if (/\{disabled\}/.test(t)) return;
    const q = +(t.match(/\{range:([\d.]+)/)?.[1] ?? ranges[i + 1] ?? 0.5), text = x.slice(t.length).replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, b) => String(Math.round((+a + (b - a) * q) * (Number.isInteger(+a) && Number.isInteger(+b) ? 1 : 100)) / (Number.isInteger(+a) && Number.isInteger(+b) ? 1 : 100))); if (!text) return;
    const k = Object.keys(KIND).find(z => t.includes(`{${z}}`)); mods.push({ type: k || (i < imp ? 'implicit' : 'explicit'), text, id: '', tiers: [] }); });
  const num = k => { const v = parseFloat(f(k)); return v ? Math.round(v) : 0; }, props = [['Quality', '%'], ['Armour', ''], ['Evasion', ''], ['Energy Shield', ''], ['Runic Ward', ''], ['Spirit', '']].filter(([k]) => num(k)).map(([k, u]) => [[k + ': ', -1], [(k === 'Quality' ? '+' : '') + num(k) + u, 1]]);
  const runes = l.filter(x => /^Rune: /.test(x)).map(x => x.slice(6)).filter(x => x !== 'None'), lv = num('LevelReq');
  return { cls: info?.c || '', base: info?.n || type, uniq: uq?.n || null, card: { kw: {}, name, type, base: info?.n || type, rarity, icon: G.iconUrl(uq || info), w: info?.w || 1, h: info?.h || 1, ilvl: num('Item Level'), stack: 0, props, extra: [], reqs: lv ? [[['Level: ', -1], [String(lv), 0]]] : [], skills: [], mods, sockets: (f('Sockets').match(/S/g) || []).length, socketed: runes.map(n => ({ n, icon: G.iconUrl(G.find(n, 'I')) })), flavour: '', desc: '', flags: ['Corrupted', 'Twice Corrupted', 'Mirrored', 'Sanctified'].filter(x => flags.has(x)), dps: 0, pdps: 0, edps: 0, note: '', league: '' } };
}
/** Estados do item, um por linha, como o jogo escreve: quem foi corrompido duas vezes não repete a linha simples. */
const states = c => ['Twice Corrupted', 'Corrupted', 'Mirrored', 'Sanctified'].filter(f => c.flags.includes(f) && !(f === 'Corrupted' && c.flags.includes('Twice Corrupted')));
/** O contrário de readItem: um cartão (de anúncio, por exemplo) como texto que o motor de cálculo lê. */
function toRaw(c) {
  const clean = t => t.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1'), type = c.type.replace(/^Superior /, ''), q = c.props.map(p => p.map(x => x[0]).join('')).map(t => clean(t).match(/^Quality(?: \([^)]*\))?: \+?(\d+)%/)).find(Boolean), two = ['rare', 'unique'].includes(c.rarity) && c.name, imp = [], exp = [];
  for (const m of c.mods) for (const t of clean(m.text).split('\n')) if (t.trim()) (['enchant', 'rune', 'implicit'].includes(m.type) ? imp : exp).push(({ enchant: '{enchant}', rune: '{enchant}{rune}', fractured: '{fractured}', desecrated: '{desecrated}', crafted: '{crafted}', mutated: '{mutated}' }[m.type] || '') + t.trim());
  return ['Rarity: ' + c.rarity.toUpperCase(), ...(two ? [c.name, c.base || type] : [type]), c.ilvl ? 'Item Level: ' + c.ilvl : '', q ? 'Quality: ' + q[1] : '', c.sockets ? 'Sockets: ' + Array(c.sockets).fill('S').join(' ') : '', ...c.socketed.map(s => 'Rune: ' + s.n), 'Implicits: ' + imp.length, ...imp, ...exp, ...states(c)].filter(Boolean).join('\n');
}
/** Um item importado como o texto que o Ctrl+C do jogo dá, para passar pela mesma consulta de preço. `w`: números da arma, vindos do motor. */
function gameText(c, w) {
  const val = k => c.props.find(p => p[0][0] === k + ': ')?.[1]?.[0], cap = s => s[0].toUpperCase() + s.slice(1), sec = [], two = ['rare', 'unique'].includes(c.rarity) && c.name, p = [];
  if (val('Quality')) p.push('Quality: ' + val('Quality')); for (const [k, n] of [['Armour', 'Armour'], ['Evasion', 'Evasion Rating'], ['Energy Shield', 'Energy Shield'], ['Runic Ward', 'Runic Ward'], ['Spirit', 'Spirit']]) if (val(k)) p.push(`${n}: ${val(k)}`);
  if (w?.aps) { for (const k of ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos']) if (w[k]) p.push(`${k} Damage: ${Math.round(w[k][0])}-${Math.round(w[k][1])}`); if (w.crit) p.push(`Critical Hit Chance: ${w.crit.toFixed(2)}%`); p.push('Attacks per Second: ' + w.aps.toFixed(2)); }
  sec.push(['Rarity: ' + cap(c.rarity === 'relic' ? 'unique' : c.rarity), ...(two ? [c.name] : []), two ? c.base || c.type : c.type]); if (p.length) sec.push(p); if (c.sockets) sec.push(['Sockets: ' + Array(c.sockets).fill('S').join(' ')]); sec.push(['Item Level: ' + (c.ilvl || 1)]);
  const g = {}; for (const m of c.mods) (g[['enchant', 'rune', 'implicit'].includes(m.type) ? m.type : 'mods'] ??= []).push(...m.text.split('\n').map(t => t + (m.type === 'explicit' || m.type === 'mutated' ? '' : ` (${m.type})`))); for (const k of ['enchant', 'rune', 'implicit', 'mods']) if (g[k]) sec.push(g[k]);
  for (const f of states(c)) sec.push([f]); return sec.map(l => l.join('\n')).join('\n--------\n');
}
/** Um item copiado do jogo (parseItem) no formato de cartão, em inglês. */
function cardOf(it) {
  const p = it.props, two = ['rare', 'unique'].includes(it.rarity), type = it.baseRef || it.base, f = it.flags, en = m => (m.en || m.text).replace(/\((?:augmented|unscalable value|\.\.\.)\)/gi, '').trim();
  return { kw: {}, name: two ? it.uniq?.n || it.name : it.rarity === 'magic' ? it.name : '', type, base: type, rarity: it.rarity, icon: G.iconUrl(it.uniq || it.info), w: it.info?.w || 1, h: it.info?.h || 1, ilvl: p.ilvl || 0, stack: 0, extra: [], reqs: [], skills: [], sockets: it.sockets, socketed: [], flavour: '', desc: '', note: '', league: '',
    props: [['Quality', p.quality, '%'], ['Armour', p.ar, ''], ['Evasion', p.ev, ''], ['Energy Shield', p.es, ''], ['Runic Ward', p.ward, ''], ['Spirit', p.spirit, '']].filter(x => x[1]).map(([k, v, u]) => [[k + ': ', -1], [(k === 'Quality' ? '+' : '') + v + u, 1]]),
    mods: [...it.mods.map(m => ({ type: m.type, text: en(m), id: '', tiers: [] })), ...(it.lang === 'en' ? it.unknown.map(t => ({ type: 'explicit', text: t.replace(/(\d)\(-?[\d.]+--?[\d.]+\)/g, '$1'), id: '', tiers: [] })) : [])],
    flags: [f.twiceCorrupted ? 'Twice Corrupted' : f.corrupted && 'Corrupted', f.mirrored && 'Mirrored', f.sanctified && 'Sanctified'].filter(Boolean), dps: Math.round(p.dps || 0), pdps: Math.round(p.pdps || 0), edps: Math.round(p.edps || 0) };
}
/** Espaços em que um item entra, pela classe, para quando não há motor de cálculo. */
function slotsOf(card) {
  const k = CATEGORY[(G.find(card.base || card.type, 'I') || baseIn(card.type))?.c] || ''; const f = { 'accessory.amulet': ['Amulet'], 'accessory.ring': ['Ring 1', 'Ring 2'], 'accessory.belt': ['Belt'], 'armour.chest': ['Body Armour'], 'armour.boots': ['Boots'], 'armour.gloves': ['Gloves'], 'armour.helmet': ['Helmet'] }[k];
  return f || (/^armour\./.test(k) ? ['Weapon 2'] : /^weapon\./.test(k) ? ['Weapon 1'] : []);
}
/** Todos os conjuntos de um tipo, com o ativo na frente. */
const sets = (xml, re, act) => { const l = [...xml.matchAll(re)].map((m, i) => ({ id: attr(m[1], 'id') || String(i + 1), title: attr(m[1], 'title'), head: m[1], body: m[2] || '' })), a = l.find((s, i) => s.id === act || String(i + 1) === act) || l[0]; return a ? [a, ...l.filter(x => x !== a)] : []; };
/** Gema ou, para habilidades de itens e da ascendência, o ícone da habilidade. */
const gemIcon = n => G.iconUrl(G.find(n, 'G')) || G.skillIcon(n);
function gems(body) {
  return [...body.matchAll(/<Skill\b([^>]*)>([\s\S]*?)<\/Skill>/g)].filter(m => attr(m[1], 'removed') !== 'true').map(m => ({ label: attr(m[1], 'label'), slot: attr(m[1], 'slot'), from: (attr(m[1], 'source').match(/^(Tree|Item):/) || [attr(m[1], 'source')])[1]?.toLowerCase() || (attr(m[1], 'source') ? 1 : 0), src: (attr(m[1], 'source').match(/^Item:(\d+)/) || [])[1] || '', on: attr(m[1], 'enabled') !== 'false', gems: [...m[2].matchAll(/<Gem\b([^>]*)>/g)].map(g => { const n = attr(g[1], 'nameSpec'), i = G.find(n, 'G'); return { n: n || attr(g[1], 'skillId'), lvl: +attr(g[1], 'level') || 0, q: +attr(g[1], 'quality') || 0, on: attr(g[1], 'enabled') !== 'false', sup: i ? /Support/.test(i.c) : /Support/.test(attr(g[1], 'gemId') + attr(g[1], 'skillId')), icon: gemIcon(n), c: i?.c || 'Active Skill Gem', cor: attr(g[1], 'corrupted') === 'true' }; }).filter(g => g.n) })).filter(s => s.gems.length);
}
function spec(m) {
  const o = tag(m.body, /<AttributeOverride\b[^>]*>/), at = {}; for (const [k, a] of [['strNodes', 'Strength'], ['dexNodes', 'Dexterity'], ['intNodes', 'Intelligence']]) for (const i of ids(attr(o, k))) at[i] = a;
  const w = n => ids(attr(tag(m.body, new RegExp(`<WeaponSet${n}\\b[^>]*>`)), 'nodes')); return { title: m.title, ver: attr(m.head, 'treeVersion'), nodes: ids(attr(m.head, 'nodes')), w1: w(1), w2: w(2), attrs: at, variants: Object.fromEntries([...m.body.matchAll(/<VariantOverride\b[^>]*>/g)].map(v => [attr(v[0], 'nodeId'), attr(v[0], 'effectId')])), jewels: Object.fromEntries([...m.body.matchAll(/<Socket\b[^>]*>/g)].map(v => [attr(v[0], 'nodeId'), attr(v[0], 'itemId')]).filter(v => v[1] && v[1] !== '0')) };
}
function read(xml) {
  const b = tag(xml, /<Build\b[^>]*>/); if (!/<PathOfBuilding/.test(xml) || !b) return null;
  const body = (n) => (xml.match(new RegExp(`<${n}\\b[^>]*>[\\s\\S]*?</${n}>`)) || [''])[0], items = {}; const ib = body('Items'); for (const m of ib.matchAll(/<Item\b([^>]*)>([\s\S]*?)<\/Item>/g)) { const it = readItem(m[2]); if (it) items[attr(m[1], 'id')] = it; }
  const slots = sets(ib, /<ItemSet\b([^>]*)>([\s\S]*?)<\/ItemSet>/g, attr(tag(ib, /<Items\b[^>]*>/), 'activeItemSet')).map(s => ({ title: s.title, slots: Object.fromEntries([...s.body.matchAll(/<Slot\b[^>]*>/g)].map(x => [attr(x[0], 'name'), attr(x[0], 'itemId')]).filter(x => x[0] && items[x[1]])) }));
  const sb = body('Skills'), ss = sets(sb, /<SkillSet\b([^>]*)>([\s\S]*?)<\/SkillSet>/g, attr(tag(sb, /<Skills\b[^>]*>/), 'activeSkillSet')), tb = body('Tree');
  const specs = sets(tb, /<Spec\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Spec>)/g, attr(tag(tb, /<Tree\b[^>]*>/), 'activeSpec')).map(spec), asc = attr(b, 'ascendClassName'), stats = {}; for (const m of xml.matchAll(/<PlayerStat\b[^>]*>/g)) { const v = +attr(m[0], 'value'); if (Number.isFinite(v)) stats[attr(m[0], 'stat')] = v; }
  const skills = (ss.length ? ss : [{ title: '', body: sb }]).map(s => ({ title: s.title, groups: gems(s.body) })), main = skills[0]?.groups[(+attr(b, 'mainSocketGroup') || 1) - 1], first = main?.gems.find(g => !g.sup);
  if (!Object.keys(items).length && !specs.some(s => s.nodes.length)) return null;
  return { name: '', cls: attr(b, 'className') || '', asc: asc && asc !== 'None' ? asc : '', level: +attr(b, 'level') || 0, skill: first?.n || '', icon: first?.icon || null, stats, dps: [...xml.matchAll(/<FullDPSSkill\b[^>]*>/g)].map(m => ({ n: attr(m[0], 'stat'), v: +attr(m[0], 'value') || 0 })).filter(x => x.n && x.v), items, slots: slots.length ? slots : [{ title: '', slots: {} }], skills, specs, notes: unx(body('Notes').replace(/<[^>]*>/g, '')).replace(/\^x[0-9A-Fa-f]{6}|\^\d/g, '').trim().slice(0, 20000) };
}
/** Lê os códigos de um texto. Um código ruim não derruba os outros. */
async function readAll(text, inflate) { const out = []; let bad = 0; for (const c of codes(text).slice(0, 10)) { const who = B.charIn(text) || B.whoIs(text.slice(0, text.indexOf(c))); try { const r = read(await inflate(bytes(c))); if (r) out.push({ ...r, code: c, id: hash(c) + c.length.toString(36), name: who, at: Date.now() }); else bad++; } catch { bad++; } } return { chars: out, bad }; }
/** Busca pronta para achar no trade um item parecido. Não consulta nada: só preenche os filtros. */
function similar(it) {
  if (it.uniq) return { name: it.uniq, baseRef: it.base, title: it.uniq, cat: null, stats: [] }; const stats = []; for (const m of it.card.mods) { if (!['explicit', 'fractured', 'desecrated', 'crafted', 'implicit'].includes(m.type)) continue; const s = matchStat(m.text); if (!s || s.negate || s.option !== undefined || !s.rolls.length) continue; const t = m.type === 'implicit' ? 'implicit' : 'explicit', types = s.st.t; if (!types[t]) continue; const v = s.rolls.reduce((a, q) => a + q.v, 0) / s.rolls.length; stats.push({ on: m.type !== 'implicit' && stats.filter(x => x.on).length < 4, ref: s.st.r, text: s.st.r, types: { [t]: types[t] }, type: t, min: String(v > 3 ? Math.floor(v * 0.85) : v) }); }
  return { name: null, baseRef: '', title: it.card.name || it.card.type, cat: CATEGORY[it.cls] || null, stats };
}
/** De onde vem uma habilidade que não é gema: 'tree' se um ponto da build a concede, 'item' se está escrita em um item, '' se não dá para saber. */
/** O item que concede a habilidade: o indicado pelo Path of Building, o que a tem escrita (equipado primeiro) ou o que está no espaço dela. */
function giver(c, g, n) {
  if (g.src && c.items[g.src]) return g.src; const re = new RegExp(`^(?:Grants Skill:|Triggers?\\b).*?(?<![\\w'])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w'])`, 'i'), worn = c.slots.map(s => s.slots), at = g.slot && worn[0]?.[g.slot];
  const l = Object.keys(c.items).filter(i => c.items[i].card.mods.some(m => m.text.split('\n').some(t => re.test(t)))), on = w => l.find(i => Object.values(w).includes(i));
  return (at && l.includes(at) ? at : worn.map(on).find(Boolean)) || l[0] || (g.from === 'item' && at) || '';
}
let GR = null; const grants = () => { if (!GR) { GR = new Map(); const t = require('../data/tree/tree.json'); for (const i in t.nodes) if (t.nodes[i].k) GR.set(t.nodes[i].k, [...(GR.get(t.nodes[i].k) || []), i]); } return GR; };
function origin(c, g) {
  if (!g.from || g.from === 'tree') return g.from || ''; const n = g.gems.find(x => !x.sup)?.n; if (!n) return ''; const ids = grants().get(n) || []; if (ids.length && c.specs.some(s => ids.some(i => s.nodes.includes(i)))) return 'tree';
  return g.from === 'item' || giver(c, g, n) || Object.values(c.items).some(it => it.card.mods.some(m => m.text.includes(n))) ? 'item' : '';
}
/** Ícones atuais: um personagem importado antes de a imagem existir também passa a mostrá-la. */
function fresh(c) {
  const item = it => { const u = it.uniq && (G.byName.en.get(it.uniq) || []).find(i => i.s === 'U'); return { ...it, card: { ...it.card, icon: G.iconUrl(u || G.find(it.base, 'I')) || it.card.icon, socketed: it.card.socketed.map(s => ({ ...s, icon: G.iconUrl(G.find(s.n, 'I')) || s.icon })) } }; };
  return { ...c, icon: gemIcon(c.skill), items: Object.fromEntries(Object.entries(c.items).map(([k, v]) => [k, item(v)])), skills: c.skills.map(s => ({ ...s, groups: s.groups.map(g => { const from = origin(c, g), n = g.gems.find(x => !x.sup)?.n; return { ...g, from, item: from === 'item' && n ? giver(c, g, n) : '', gems: g.gems.map(x => ({ ...x, icon: gemIcon(x.n) || x.icon })) }; }) })) };
}
/** Mesma build: usado para não repetir quem foi importado antes com o id antigo. */
const sig = c => JSON.stringify([c.cls, c.asc, c.level, c.specs?.map(s => s.nodes), Object.values(c.items || {}).map(i => i.card.name + i.card.mods.map(m => m.text)), c.skills?.map(s => s.groups.map(g => g.gems.map(x => [x.n, x.lvl, x.q])))]);
const NAMED = 10 * 60e3;
/** Números que dependem da habilidade principal. */
const OFFENCE = ['CombinedDPS', 'TotalDPS', 'TotalDotDPS', 'AverageDamage', 'Speed', 'CritChance', 'CritMultiplier', 'HitChance', 'ManaCost'];
/** O personagem com a habilidade principal que o usuário escolheu no lugar da que veio no código. */
const withMain = c => { if (!c.main) return c; const s = { ...c.stats }; for (const k of OFFENCE) delete s[k]; return { ...c, skill: c.main.n, stats: { ...s, ...c.main.stats } }; };
class Characters {
  constructor({ inflate, read: get, write }) { this.inflate = inflate; this.get = get; this.write = write; this.l = null; }
  #all() { return (this.l ??= this.get() || []); }
  list() { return this.#all().map(withMain).map(({ id, name, cls, asc, level, skill, at, fav, main }) => ({ id, name, cls, asc, level, skill, icon: gemIcon(skill), at, fav: !!fav, mine: id === this.mine(), main: main ? `${main.g}:${main.k}` : '' })).sort((a, b) => b.fav - a.fav); }
  one(id) { const c = this.#all().find(x => x.id === id); if (!c) return null; const { code, ...r } = fresh(withMain(c)); return { ...r, full: !!code }; }
  main(id) { return this.#all().find(x => x.id === id)?.main || null; }
  /** Troca a habilidade principal: { g: grupo, k: habilidade do grupo, n: nome, stats }. null volta à do código. */
  setMain(id, m) { const c = this.#all().find(x => x.id === id); if (c) { if (m) c.main = m; else delete c.main; this.write(this.l); } return this.list(); }
  code(id) { return this.#all().find(x => x.id === id)?.code || null; }
  /** O personagem do usuário, com que o atalho compara os itens do jogo. Um só por vez; sem nenhum marcado, null. */
  mine() { return this.#all().find(x => x.mine)?.id || null; }
  setMine(id) { for (const c of this.#all()) if (c.id === id) c.mine = true; else delete c.mine; this.write(this.l); return this.list(); }
  fav(id, v) { const c = this.#all().find(x => x.id === id); if (c) { c.fav = !!v; this.write(this.l); } return this.list(); }
  async add(text) { const { chars, bad } = await readAll(String(text || '').slice(0, 5e6), this.inflate), l = this.#all(), was = []; let id = null, fresh = 0; if (chars.length === 1) this.#name(chars[0]);
    // cada código novo entra na lista; um código que já está lá só é aberto, sem mexer no que o usuário salvou
    for (const c of chars) { const o = l.find(x => x.id === c.id || (x.stats && sig(x) === sig(c))); if (o) { was.push(o.id); id ??= o.id; o.code ||= c.code; if (!o.name && c.name) o.name = c.name; } else { l.unshift(c); fresh++; id = c.id; } }
    if (l.length > 500) for (let i = l.length - 1; i >= 0 && l.length > 500; i--) if (!l[i].fav && !l[i].mine) l.splice(i, 1);
    if (chars.length) this.write(l); if (id) this.last = { id, at: Date.now() }; return { list: this.list(), id, n: chars.length, fresh, same: was.length, bad };
  }
  /** Endereço da página copiado: dá nome ao personagem recém-importado que está sem nome, ou guarda para o próximo código. Não consulta o site. */
  page(text) { const n = B.charIn(text); if (!n) return null; const l = this.#all(), c = this.last && Date.now() - this.last.at < NAMED ? l.find(x => x.id === this.last.id && !x.name) : null; if (c) { c.name = n; this.last = null; this.write(l); return { list: this.list(), id: c.id, who: n, named: true }; } this.who = { n, at: Date.now() }; return { list: this.list(), who: n, named: false }; }
  #name(c) { if (this.who && Date.now() - this.who.at < NAMED) { c.name = this.who.n; } this.who = null; }
  /** Troca os dados de um personagem pelos de um código novo, no mesmo lugar da lista, com o nome e a favorita que ele já tinha. `why`: none, bad, same, other (já é outro personagem salvo) ou cls (classe diferente, pede confirmação). */
  async update(id, text, force) {
    const l = this.#all(), i = l.findIndex(x => x.id === id), { chars: [c], bad } = await readAll(String(text || '').slice(0, 5e6), this.inflate); if (i < 0) return { why: 'gone', list: this.list() }; if (!c) return { why: bad ? 'bad' : 'none' };
    const old = l[i], same = x => x.id === c.id || (x.stats && sig(x) === sig(c)), o = l.find(x => x !== old && same(x)); if (o) return { why: 'other', who: o.name || [o.skill, o.asc || o.cls].filter(Boolean).join(' ') }; if (old.id === c.id) return { why: 'same' }; if (!force && old.cls && c.cls && old.cls !== c.cls) return { why: 'cls', from: old.cls, to: c.cls }; if (!old.name) this.#name(c);
    l[i] = { ...c, name: old.name || c.name, fav: old.fav, ...(old.mine ? { mine: true } : {}) }; this.write(l); return { list: this.list(), id: c.id, from: old.level, to: c.level, main: old.main };
  }
  rename(id, n) { const c = this.#all().find(x => x.id === id); if (c) { c.name = String(n || '').trim().slice(0, 40); this.write(this.l); } return this.list(); }
  drop(id) { this.l = this.#all().filter(c => c.id !== id); this.write(this.l); return this.list(); }
  similar(id, item) { const it = this.one(id)?.items[item]; return it ? similar(it) : null; }
}
module.exports = { Characters, read, readAll, readItem, toRaw, gameText, cardOf, slotsOf, similar, OFFENCE };
