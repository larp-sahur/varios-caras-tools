'use strict';
// Aba Building: liga o motor de cálculo (src/engine, Path of Building 2, MIT) num processo à parte e guarda as builds do usuário.
const { spawn } = require('child_process'), path = require('path'), fs = require('fs'), zlib = require('zlib');
const { read, readItem, toRaw, similar, OFFENCE } = require('../core/character'), { raw: { bytes, codes }, whoIs } = require('../core/builds');
const DIR = path.join(__dirname, '..', 'engine', 'pob'), EXE = path.join(__dirname, '..', 'engine', 'bin', 'luajit.exe');
const EDIT = new Set('new load undo redo level notes class node attr variant resetTree spec equip active delItem addItem weaponSet edSave addGroup delGroup setGroup addGem setGem delGem main config custom'.split(' '));
const READ = new Set('state hoverNode power powerStats itemInfo bases edOpen edNew edSet edClose anoints gems bestSupports breakdown uniques'.split(' '));
const toCode = xml => zlib.deflateSync(Buffer.from(xml, 'utf8'), { level: 9 }).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
class Building {
  constructor({ inflate, read: get, write, diag, icon, tr, lua }) { Object.assign(this, { inflate, get, write, diag, icon, tr, lua: lua || (process.platform === 'win32' ? EXE : 'luajit') }); this.n = 0; this.wait = new Map(); this.cur = null; this.uq = null; }
  get l() { return (this._l ??= this.get() || []); }
  // ---- processo
  #start() {
    if (this.up) return this.up; const p = this.p = spawn(this.lua, ['../host.lua'], { cwd: DIR, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }); let buf = '', err = '';
    this.up = new Promise((ok, no) => {
      const dead = m => { if (this.p === p) { this.p = this.up = null; } const e = new Error(m); no(e); for (const w of this.wait.values()) w.no(e); this.wait.clear(); };
      p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8'); p.stderr.on('data', d => { err = (err + d).slice(-2000); }); p.stdin.on('error', () => {});
      p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const s = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(s); } catch { continue; } if (m.ready) { ok(); continue; } const w = this.wait.get(m.id); this.wait.delete(m.id); if (!w) continue; if (m.e) { this.diag('building', m.e.slice(0, 800)); w.no(new Error(m.e.split('\n')[0].replace(/^.*?\.lua:\d+: /, ''))); } else w.ok(m.r); } });
      p.on('error', e => { this.diag('building', e.message); dead(this.tr('The build engine couldn’t start.')); }); p.on('exit', c => { if (c) this.diag('building', 'saiu ' + c + ' ' + err); dead(this.tr('The build engine stopped. Open the build again.')); });
    }); return this.up;
  }
  async call(op, a) { await this.#start(); clearTimeout(this.idle); this.idle = setTimeout(() => this.stop(), 20 * 60e3); this.idle.unref?.(); const id = ++this.n; return new Promise((ok, no) => { const t = setTimeout(() => { this.wait.delete(id); this.stop(); no(new Error(this.tr('The build engine took too long and was restarted. Open the build again.'))); }, 90e3); const end = f => v => { clearTimeout(t); f(v); }; this.wait.set(id, { ok: end(ok), no: end(no) }); this.p.stdin.write(JSON.stringify({ id, op, a: a || {} }) + '\n'); }); }
  stop() { clearTimeout(this.idle); const p = this.p; this.p = this.up = null; this.open = false; p?.kill(); }
  // ---- builds guardadas
  list() { return this.l.map(({ id, name, cls, asc, level, skill, at }) => ({ id, name, cls, asc, level, skill, at })).sort((a, b) => b.at - a.at); }
  #keep(s, ch) { const b = this.l.find(x => x.id === this.cur); if (b) { Object.assign(b, { xml: s.xml, cls: ch.cls, asc: ch.asc, level: ch.level, skill: ch.skill, at: Date.now() }); this.write(this._l); } }
  #out(s, save) { const ch = read(s.xml) || { cls: '', asc: '', items: {}, slots: [{ slots: {} }], skills: [], specs: [{ nodes: [], w1: [], w2: [], attrs: {}, variants: {}, jewels: {} }], level: s.level }; if (save) this.#keep(s, ch); const { xml, ...r } = s; for (const g of r.skills?.l || []) for (const x of g.gems) x.icon = this.icon(x.n); return { ...r, ch: { cls: ch.cls, asc: ch.asc, items: ch.items, slots: ch.slots[0]?.slots || {}, spec: ch.specs[0] }, id: this.cur, list: this.list() }; }
  #card(r) { if (r?.raw) { const it = readItem(r.raw); r.card = it?.card || null; r.cls = it?.cls || ''; } return r; }
  async #add(name, make) { const old = this.cur, id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); this.cur = id; this.l.push({ id, name, xml: '', at: Date.now() }); try { this.open = false; const s = await make(); this.open = true; return this.#out(s, true); } catch (e) { this._l = this.l.filter(x => x.id !== id); this.cur = old; throw e; } }
  /** O que muda num personagem ao vestir cada item: { base, l: [{ cmp: [{ slot, old, l, st }] } | { bad }] }, em que base e st são a lista de números antes e depois. Usado pela comparação da busca, num motor à parte da build aberta. */
  against(key, code, cards, main) { return this.#turn(() => this.#against(key, code, cards, main)); }
  /** Números de ataque do personagem com outra habilidade como principal. */
  mainStats(key, code, main) { return this.#turn(async () => { await this.#fit(key, code, main); return (await this.call('nums', { k: OFFENCE })).v || {}; }); }
  /** { l, main }: DPS de cada habilidade do personagem, e qual o código marca como principal. Calculado como se cada uma fosse a principal. */
  skillDps(key, code) { return this.#turn(async () => { await this.#fit(key, code); const r = await this.call('skillDps'); if (r.err) this.diag('dps', r.err.slice(0, 300)); return { l: (Array.isArray(r.l) ? r.l : []).sort((a, b) => b.v - a.v), main: r.main }; }); }
  /** Um pedido por vez: dois personagens não podem dividir o motor no meio da conta. */
  #turn(f) { const p = (this.last || Promise.resolve()).then(f); this.last = p.catch(() => {}); return p; }
  async #fit(key, code, main) { if (main) key += `|${main.g}:${main.k}`; if (this.open && this.cur === key) return; this.open = false; await this.call('load', { xml: await this.inflate(bytes(code)) }); if (main) await this.call('main', { g: main.g, skill: main.k }); this.cur = key; this.open = true; }
  async #against(key, code, cards, main) {
    await this.#fit(key, code, main);
    const o = []; for (const c of cards) { try { const r = await this.call('wear', { raw: toRaw(c) }); o.push(r.bad ? { bad: true } : { cmp: r.cmp }); } catch (e) { if (!this.open) throw e; o.push({ bad: true }); } } return { base: await this.call('worn'), l: o };
  }
  /** Números de uma arma importada, que o código não traz. */
  async weapon(card) { try { return await this.call('weapon', { raw: toRaw(card) }); } catch { return null; } }
  // ---- pedidos da tela
  /** Um pedido por vez: abrir outra build espera a edição em andamento, senão ela seria guardada na build errada. */
  async run(op, a = {}) { return op === 'list' ? { list: this.list(), id: this.cur } : this.#turn(() => this.#run(op, a)); }
  async #run(op, a) {
    if (op === 'create') return this.#add(String(a.name || '').trim().slice(0, 60) || a.asc || a.cls, () => this.call('new', a));
    if (op === 'import') { const t = String(a.text || ''), c = codes(t)[0]; if (!c) throw new Error(this.tr('No build code copied. Copy one on poe.ninja or in Path of Building, then press the button.')); let xml; try { xml = await this.inflate(bytes(c)); } catch { throw new Error(this.tr('That code couldn’t be read. Copy it again.')); } const ch = read(xml); if (!ch) throw new Error(this.tr('That code isn’t a Path of Exile 2 build.')); return this.#add(a.name || whoIs(t.slice(0, t.indexOf(c))) || [ch.skill, ch.asc || ch.cls].filter(Boolean).join(' '), async () => { const s = await this.call('load', { xml }); return a.main ? this.call('main', { g: a.main.g, skill: a.main.k }) : s; }); }
    if (op === 'open') { const b = this.l.find(x => x.id === a.id); if (!b) throw new Error(this.tr('This build no longer exists.')); const old = this.cur; this.open = false; let s; try { s = await this.call('load', { xml: b.xml }); } catch (e) { this.cur = old; throw e; } this.cur = b.id; this.open = true; return this.#out(s, false); }
    if (op === 'rename') { const b = this.l.find(x => x.id === a.id); if (b) { b.name = String(a.name || '').trim().slice(0, 60) || b.name; this.write(this._l); } return { list: this.list(), id: this.cur }; }
    if (op === 'copy') { const b = this.l.find(x => x.id === a.id); return b && this.#add(this.tr('{0} (copy)', b.name), () => this.call('load', { xml: b.xml })); }
    if (op === 'remove') { this._l = this.l.filter(x => x.id !== a.id); if (this.cur === a.id) { this.cur = null; this.open = false; } this.write(this._l); return { list: this.list(), id: this.cur }; }
    if (op === 'similar') { const b = this.l.find(x => x.id === this.cur), it = b && read(b.xml)?.items[a.id]; return it ? similar(it) : null; }
    if (op === 'code') { const b = this.l.find(x => x.id === (a.id || this.cur)); return b ? toCode(b.xml) : ''; }
    if (!EDIT.has(op) && !READ.has(op) || op === 'new' || op === 'load') throw new Error('op ' + op);
    // o motor pode ter parado por falta de uso: reabre a build antes de continuar
    if (!this.open && !['gems', 'bases'].includes(op)) { const b = this.l.find(x => x.id === this.cur); if (!b) throw new Error(this.tr('Open a build first.')); await this.call('load', { xml: b.xml }); this.open = true; }
    if (op === 'uniques') { if (!this.uq) this.uq = await this.call('uniques'); return this.uq.map(({ raw, ...u }) => u); }
    if ((op === 'itemInfo' || op === 'edOpen') && a.un) { if (!this.uq) this.uq = await this.call('uniques'); a = { ...a, raw: this.uq.find(u => u.n === a.un)?.raw, unique: true }; }
    const r = await this.call(op, a); if (op === 'gems') return r.map(g => ({ ...g, icon: this.icon(g.n) })); if (op === 'bestSupports') r.l.forEach(g => { g.icon = this.icon(g.n); }); if (r && r.xml) return this.#out(r, EDIT.has(op)); return this.#card(r);
  }
}
module.exports = { Building, toCode };
