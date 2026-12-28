'use strict';
// Aba Filter: guarda os filtros do usuário, grava na pasta do jogo e baixa a base nova quando ele pede. A lógica fica em core/lootfilter.js.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const L = require('../core/lootfilter'), G = require('../core/gamedata'), { tr } = require('../core/i18n'); const DIR = path.join(__dirname, '../data/filter');
const RAW = "https://raw.githubusercontent.com/NeverSinkDev/NeverSink-Filter-for-PoE2/main/NeverSink's%20filter%202%20-%200-SOFT.filter", TAR = 'https://codeload.github.com/NeverSinkDev/NeverSink-Filter-for-PoE2/tar.gz/refs/heads/main';
const CLS = { 'Active Skill Gem': 'Skill Gems', MetaSkillGem: 'Skill Gems', 'Support Skill Gem': 'Support Gems', Currency: 'Stackable Currency', SoulCore: 'Augment', Omen: 'Omen', TowerAugment: 'Tablet', Warstaff: 'Quarterstaves', Focus: 'Foci', Staff: 'Staves', TrapTool: 'Traps', BrequelFruit: 'Wombgifts', PinnacleKey: 'Pinnacle Keys', VaultKey: 'Vault Keys', MapFragment: 'Map Fragments', MiscMapItem: 'Misc Map Items', ExpeditionLogbook: 'Expedition Logbooks', Breachstone: 'Map Fragments', Map: 'Waystones', UncutSkillGem: 'Uncut Skill Gems', Incubator: 'Incubators', AssassinCoin: 'Coin', QuestItem: 'Quest Items', Boots: 'Boots', Gloves: 'Gloves' };
/** Nome simples, sem acento: é o que aparece na lista do jogo. */
const file = n => n.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/[. ]+$/, '').trim().slice(0, 60) || 'Varios Caras', safe = n => /^[\w .()-]{1,80}\.(mp3|wav|ogg)$/i.test(n);
/** Regras que mostram a cara de cada estilo. */
const SAMPLE = [['currency|s', 'Divine Orb'], ['currency|b', 'Chaos Orb'], ['currency|d', 'Regal Orb'], ['uniques|t2', 'Heavy Belt']];
let bases; const baseOf = n => { bases ??= require('../core/craft').BASE; return bases.get(n); };
/** Classe, tamanho e defesas da base, como o filtro do jogo enxerga. */
function shape(n) {
  const lv = n.match(/^(Uncut .+ Gem) \(Level (\d+)\)$/), it = G.byName.en.get(n)?.find(x => x.s !== 'U'), b = baseOf(n), st = b?.st || {}, d = { ar: st.Armour || 0, ev: st.Evasion || 0, es: st.EnergyShield || 0 }; if (!it && !b) return null; const c = it?.c || b.type;
  const cls = c === 'Shield' ? (d.es ? 'Crest Shields' : d.ev ? 'Targes' : 'Tower Shields') : c === 'Flask' ? (/Mana/.test(n) ? 'Mana Flasks' : 'Life Flasks') : CLS[c] || (/(s|x)$/.test(c) ? c : c === 'Body Armour' ? 'Body Armours' : c + 's');
  return { n: lv ? lv[1] : n, cls, w: it?.w || 1, h: it?.h || 1, ...d, tier: +(n.match(/^Waystone \(Tier (\d+)\)/)?.[1] || 0), ...(lv ? { gem: +lv[2], ilvl: +lv[2] } : {}) };
}
class FilterCtl {
  constructor(o) { Object.assign(this, o); this.P = null; this.undo = []; }
  base() { if (!this.P) { const own = JSON.parse(fs.readFileSync(path.join(DIR, 'base.json'), 'utf8')), got = this.read('filtro-base'); this.P = got?.v === own.v && newer(got.ver, own.ver) ? got : own; } return this.P; }
  data() { if (!this.d) { const d = this.read('filtros'); this.d = d?.list?.length ? d : { cur: 0, list: [L.blank()] }; this.d.cur = Math.min(this.d.cur || 0, this.d.list.length - 1); for (const p of this.d.list) for (const [k, v] of Object.entries(L.blank())) p[k] ??= v; } return this.d; }
  get prof() { const d = this.data(); return d.list[d.cur]; }
  keep() { this.write('filtros', this.d); }
  folder() { return this.d.dir || path.join(this.docs(), 'My Games', 'Path of Exile 2'); }
  text() { return L.build(this.base(), this.prof); }
  view(all) {
    const P = this.base(), p = this.prof, r = L.rules(P, p), sum = t => crypto.createHash('sha1').update(t).digest('hex');
    return { name: p.name, level: p.level, style: p.style, opt: p.opt, own: p.own, raw: p.raw, list: this.d.list.map(x => x.name), cur: this.d.cur, undo: this.undo.length, saved: p.saved === sum(this.text()) && !!p.saved, savedAt: p.savedAt || 0, file: file(p.name), dir: this.folder(), dirOk: fs.existsSync(this.folder()), rawOnly: !!p.rawOnly, rates: this.rates(), ver: P.ver, next: newer(this.d.next, P.ver) ? this.d.next : '', rules: r.filter(x => !x.own || !x.k.startsWith('raw|')).map(x => ({ ...x, edit: p.edits[x.k] })), rawN: r.filter(x => x.k.startsWith('raw|')).length,
      ...(all ? { secs: P.secs, styles: Object.keys(P.styles), samples: Object.fromEntries(Object.entries(P.styles).map(([s, l]) => [s, SAMPLE.map(([k, n]) => [n, P.looks[l[0].l[P.rules.findIndex(x => x.k === k)]]]).filter(x => x[1])])), levels: L.LEVELS, sets: { colors: L.COLORS, shapes: L.SHAPES, nums: Object.keys(L.NUM), bools: Object.keys(L.BOOL) }, info: this.info(), weapons: L.names(P.rules.find(x => /\|hideweaponsbytype$/.test(x.k))?.c.find(l => /^Class\b/.test(l)) || ''), classes: [...new Set(P.rules.flatMap(x => x.c.filter(l => /^Class\b/.test(l)).flatMap(L.names)))].sort() } : {}) };
  }
  /** Imagem, nome traduzido e preço do câmbio de cada base citada nas regras. */
  info() { const o = {}, add = n => { if (o[n]) return; const it = G.byName.en.get(n)?.find(x => x.s !== 'U') || G.byName.en.get(n)?.[0]; if (it) o[n] = { icon: G.iconUrl(it), c: it.c, p: it.p, ex: it.x ? this.price(it.x)?.ex ?? null : null }; }; for (const r of L.rules(this.base(), this.prof)) for (const l of r.cond) if (/^BaseType\b/.test(l)) L.names(l).forEach(add); return o; }
  /** Guarda o estado de antes para o Desfazer. Uma sequência rápida no mesmo ajuste (arrastar a cor) conta como um passo. */
  mark(key) { const now = Date.now(); if (key && key === this.key && now - this.at < 1500) { this.at = now; return; } this.key = key; this.at = now; this.undo.push(JSON.stringify([this.d.cur, this.prof])); if (this.undo.length > 50) this.undo.shift(); }
  async op(op, a, b) {
    const P = this.base(), d = this.data(), done = () => { this.keep(); return this.view(); };
    switch (op) {
      case 'open': { this.look(); return this.view(true); }
      case 'info': return this.info();
      case 'level': if (!L.LEVELS[a]) return null; this.mark(); this.prof.level = a; return done();
      case 'style': if (!P.styles[a]) return null; this.mark(); this.prof.style = a; return done();
      case 'opt': { this.mark('opt'); const o = this.prof.opt; if ('size' in a) o.size = Math.max(-15, Math.min(15, Math.round(+a.size) || 0)); if ('vol' in a) o.vol = Math.max(0, Math.min(200, Math.round(+a.vol))); if ('min' in a) o.min = Math.max(0, Math.min(45, Math.round(+a.min) || 0)); if ('alpha' in a) o.alpha = Math.max(10, Math.min(100, Math.round(+a.alpha) || 100)); if ('build' in a) { const l = x => (Array.isArray(x) ? x.map(String).slice(0, 40) : []); o.build = { w: l(a.build?.w), a: l(a.build?.a), camp: !!a.build?.camp }; } for (const k of ['mute', 'nobeam', 'noicon', 'notext', 'noborder', 'nobg']) if (k in a) o[k] = !!a[k]; return done(); }
      case 'edit': this.mark('e' + a + Object.keys(b)[0] + Object.keys(b.look || {})); for (const k of [].concat(a)) L.edit(P, this.prof, k, b); return done();
      case 'move': this.mark(); if (!L.move(P, this.prof, a.base, a.from, a.to)) throw new Error(tr('This rule has no item list.')); return done();
      case 'reset': this.mark(); if (a) for (const k of [].concat(a)) delete this.prof.edits[k]; else { this.prof.edits = {}; this.prof.opt = {}; } return done();
      case 'own': this.mark(b ? 'own' : ''); this.prof.own = (a || []).slice(0, 200).map(r => ({ id: /^\w{1,12}$/.test(r.id) ? r.id : crypto.randomBytes(4).toString('hex'), name: String(r.name || '').slice(0, 60), act: L.ACT.includes(r.act) ? r.act : 'off', cond: (r.cond || []).filter(L.okCond), look: Object.fromEntries(Object.entries(r.look || {}).filter(([n, v]) => L.LOOK.includes(n) && L.okLook(n, v))) })); return done();
      case 'raw': { const e = L.lint(a); if (e.length) return { errors: e.slice(0, 5) }; this.mark(); this.prof.raw = String(a).slice(0, 5e5); return done(); }
      case 'undo': { const s = this.undo.pop(); this.key = null; if (s) { const [i, p] = JSON.parse(s); if (d.list[i]) { d.list[i] = p; d.cur = i; } } return done(); }
      case 'pick': if (d.list[a]) d.cur = a; this.undo = []; return done();
      case 'new': { const p = b ? structuredClone(this.prof) : L.blank(); p.name = this.free(String(a || '').trim().slice(0, 40) || 'Filter'); delete p.saved; delete p.savedAt; d.cur = d.list.push(p) - 1; this.undo = []; return done(); }
      case 'rename': { const n = String(a || '').trim().slice(0, 40); if (n && n !== this.prof.name) { this.prof.name = this.free(n, this.prof); delete this.prof.saved; } return done(); }
      case 'delete': d.list.splice(d.cur, 1); if (!d.list.length) d.list.push(L.blank()); d.cur = 0; this.undo = []; return done();
      case 'save': return this.save();
      case 'show': return this.show(this.folder());
      case 'folder': { const r = await this.pick({ title: tr('Choose the game’s filter folder'), defaultPath: this.folder(), properties: ['openDirectory'] }); if (r) d.dir = r; return done(); }
      case 'import': { const f = await this.pick({ filters: [{ name: 'Filter', extensions: ['filter', 'txt'] }], properties: ['openFile'] }); if (!f) return null; if (fs.statSync(f).size > 5e6) throw new Error(tr('This file is not an item filter.')); return this.importText(fs.readFileSync(f, 'utf8'), path.basename(f).replace(/\.\w+$/, '')); }
      case 'sound': { const f = await this.pick({ filters: [{ name: 'MP3, WAV, OGG', extensions: ['mp3', 'wav', 'ogg'] }], properties: ['openFile'] }); if (!f) return null; const n = path.basename(f).replace(/[^\w .()-]/g, '_'); if (!safe(n) || fs.statSync(f).size > 5e6) throw new Error(tr('Choose an MP3, WAV or OGG file of up to 5 MB.')); fs.mkdirSync(this.sounds(), { recursive: true }); fs.copyFileSync(f, path.join(this.sounds(), n)); return n; }
      case 'find': { const q = String(a || '').toLowerCase().trim(); if (q.length < 2) return []; const seen = new Set(); const ok = this.known(); return G.items.filter(x => x.s !== 'U' && ok.has(x.n) && !seen.has(x.n) && (x.n.toLowerCase().includes(q) || (x.p || '').toLowerCase().includes(q)) && seen.add(x.n)).slice(0, 40).map(x => ({ n: x.n, p: x.p, icon: G.iconUrl(x), c: x.c })); }
      case 'sim': { const r = L.rules(P, this.prof); return (a || []).slice(0, 200).map(x => { const s = shape(x.n); return s && { ...x, item: { ...s, ...x, n: s.n }, ...L.judge(r, { identified: x.rarity === 'Normal', ...s, ...x, n: s.n }), icon: G.iconUrl(G.byName.en.get(x.n)?.find(y => y.s !== 'U')), p: G.byName.en.get(x.n)?.[0]?.p }; }); }
      case 'drops': return drops(a?.kind, a?.area);
      case 'item': { const it = this.parse(a), s = it && shape(it.baseRef || ''); if (!s) throw new Error(tr('Paste the text of an item copied in game with Ctrl+C.')); const R = { normal: 'Normal', magic: 'Magic', rare: 'Rare', unique: 'Unique' }[it.rarity] || 'Normal'; return { n: it.baseRef, rarity: R, ilvl: it.ilvl || s.ilvl || 1, q: it.props?.quality || 0, sockets: it.sockets || 0, stack: it.stack || 1, corrupted: !!it.flags.corrupted, mirrored: !!it.flags.mirrored, identified: !it.flags.unidentified, ench: it.mods.some(m => m.type === 'enchant'), ...(it.props?.gemLevel ? { gem: it.props.gemLevel } : {}) }; }
      case 'check': return this.look(true);
      case 'update': { const r = await this.fetch(TAR); if (!r.ok) throw new Error('HTTP ' + r.status); const N = L.fromTar(Buffer.from(await r.arrayBuffer())); if (N.rules.length < 100) throw new Error(tr('The downloaded filter is not valid.')); this.write('filtro-base', N); this.P = N; d.next = ''; this.keep(); return this.view(true); }
      default: throw new Error('filter');
    }
  }
  free(n, me) { const has = x => this.d.list.some(p => p !== me && file(p.name).toLowerCase() === file(x).toLowerCase()); let k = n, i = 2; while (has(k)) k = `${n} ${i++}`; return k; }
  importText(text, name) { const r = L.fromFile(this.base(), text, this.free(name.slice(0, 40))); if (!r) throw new Error(tr('This file is not an item filter.')); if (r.known < this.base().rules.length / 3) { const e = L.lint(text); if (e.length) throw new Error(tr('This filter has a line the app doesn’t know (line {0}: {1}).', e[0].line, e[0].text)); r.prof.raw = text; r.prof.rawOnly = true; } this.d.cur = this.d.list.push(r.prof) - 1; this.undo = []; this.keep(); return { ...this.view(), imported: { known: r.known, total: r.total, raw: !!r.prof.rawOnly } }; }
  sounds() { return path.join(this.dir, 'filtro-sons'); }
  /** Um pedido pequeno por dia, só com a aba aberta: há versão nova da base? Baixar fica para o clique. */
  async look(now) {
    const d = this.data(); if (!now && Date.now() - (d.asked || 0) < 864e5) return { next: d.next || '' };
    try { const r = await this.fetch(RAW, { headers: { Range: 'bytes=0-1500' } }); if (!r.ok) throw new Error('HTTP ' + r.status); const v = (await r.text()).slice(0, 1500).match(/^# VERSION:\s*(\S+)/m)?.[1]; d.asked = Date.now(); d.next = v && newer(v, this.base().ver) ? v : ''; this.keep(); if (d.next) this.send({ next: d.next }); } catch (e) { if (now) throw e; }
    return { next: d.next || '', ver: this.base().ver };
  }
  /** Grava na pasta do jogo. Um arquivo de mesmo nome que não saiu daqui só é trocado se o usuário confirmar. */
  /** Nomes que o filtro publicado já usa. Um nome que o jogo não conhece pode impedir o filtro inteiro de carregar. */
  known() { const P = this.base(); if (this.k?.P !== P) this.k = { P, l: new Set(P.rules.flatMap(r => r.c.filter(l => /^BaseType\b/.test(l)).flatMap(L.names))) }; return this.k.l; }
  async save() {
    const P = this.base(), p = this.prof, dir = this.folder(); if (!fs.existsSync(dir)) throw new Error(tr('The game’s folder was not found. Choose it in Start.')); const f = path.join(dir, file(p.name) + '.filter'), text = this.text(), bad = L.lint(text)[0]; if (bad) throw new Error(tr('This filter has a line the app doesn’t know (line {0}: {1}).', bad.line, bad.text));
    if (fs.existsSync(f)) { const fd = fs.openSync(f, 'r'), b = Buffer.alloc(80); let n; try { n = fs.readSync(fd, b, 0, 80, 0); } finally { fs.closeSync(fd); } if (!b.toString('utf8', 0, n).startsWith(L.MARK) && !await this.ask(tr('{0} already exists and was not made by this app. Replace it?', path.basename(f)))) return null; }
    const lost = []; for (const n of new Set(L.rules(P, p).filter(r => r.act === 'show').flatMap(r => [r.look.CustomAlertSound, r.look.CustomAlertSoundOptional]).filter(Boolean).flatMap(L.names))) { if (!safe(n)) continue; const to = path.join(dir, n); if (fs.existsSync(to)) continue; const from = [this.sounds(), DIR].map(x => path.join(x, n)).find(x => fs.existsSync(x)); if (from) fs.copyFileSync(from, to); else lost.push(n); }
    fs.writeFileSync(f + '.tmp', text); fs.renameSync(f + '.tmp', f); p.saved = crypto.createHash('sha1').update(text).digest('hex'); p.savedAt = Date.now(); this.keep(); return { ...this.view(), file: path.basename(f), lost };
  }
}
/** "1.0.10" > "1.0.3b". */
function newer(a, b) { const p = v => (String(v || '').match(/\d+|[a-z]+/gi) || []).map(x => (/\d/.test(x) ? +x : x.toLowerCase().charCodeAt(0) / 1000)); const x = p(a), y = p(b); if (!x.length) return false; for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; }
/** Itens de exemplo para o simulador, sorteados entre as bases do jogo. */
function drops(kind = 'maps', area = 80) {
  const any = l => l[Math.floor(Math.random() * l.length)], of = (...c) => G.items.filter(x => x.s !== 'U' && c.includes(x.c)), out = [], put = (n, o = {}) => out.push({ n, rarity: 'Normal', ilvl: area, area, stack: 1, ...o });
  const gear = [...(bases ??= require('../core/craft').BASE).values()].filter(b => (b.req?.level || 0) <= area && (b.req?.level || 0) >= Math.min(area, 65) - 25 && !['Jewel', 'Flail', 'One Hand Axe', 'Two Hand Axe'].includes(b.type) && G.byName.en.has(b.n) && shape(b.n)), cur = of('Currency').map(x => x.n);
  const G1 = r => put(any(gear).n, { rarity: r, identified: r === 'Normal', ...(Math.random() < 0.15 ? { q: 5 + Math.floor(Math.random() * 20) } : {}), ...(Math.random() < 0.15 ? { sockets: 1 + Math.floor(Math.random() * 2) } : {}), un: r === 'Rare' ? Math.floor(Math.random() * 6) : 0 });
  if (kind === 'currency') { for (let i = 0; i < 26; i++) put(any(cur)); for (let i = 0; i < 10; i++) put(any(of('SoulCore', 'Omen')).n); }
  else if (kind === 'best') { for (const n of ['Mirror of Kalandra', 'Divine Orb', 'Perfect Exalted Orb', 'Chaos Orb', 'Exalted Orb', 'Orb of Annulment', 'Vaal Orb', 'Regal Orb', 'Scroll of Wisdom', "Gemcutter's Prism", 'Orb of Augmentation']) put(n); for (const n of ['Heavy Belt', 'Stellar Amulet', 'Sapphire Ring', 'Ruby', 'Silk Robe']) if (shape(n)) put(n, { rarity: 'Unique', identified: false }); for (const t of [15, 11, 5]) put(`Waystone (Tier ${t})`, { rarity: 'Rare', identified: false }); for (const x of of('TowerAugment').slice(0, 3)) put(x.n, { rarity: 'Magic', identified: false }); for (let i = 0; i < 8; i++) G1('Rare'); }
  else { for (let i = 0; i < 9; i++) G1('Normal'); for (let i = 0; i < 9; i++) G1('Magic'); for (let i = 0; i < 8; i++) G1('Rare'); G1('Unique'); for (const n of ['Scroll of Wisdom', 'Orb of Transmutation', 'Orb of Augmentation', 'Exalted Orb', 'Regal Orb']) put(n); if (area >= 65) for (let i = 0; i < 3; i++) put(`Waystone (Tier ${Math.max(1, Math.min(15, area - 64 - i))})`, { rarity: any(['Normal', 'Magic', 'Rare']) }); put(any(of('SoulCore')).n); put(area >= 60 ? 'Ultimate Life Flask' : 'Greater Mana Flask', { rarity: 'Magic' }); }
  return out.filter(x => shape(x.n));
}
module.exports = { FilterCtl, shape, drops, newer };
