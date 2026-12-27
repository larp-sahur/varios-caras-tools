'use strict';
// Avalia um inventário ou aba do stash a partir de uma imagem.
const { Worker } = require('worker_threads'), path = require('path'), fs = require('fs');
const { nativeImage } = require('electron');
const { tr } = require('../core/i18n'); const Scan = require('./scan'), G = require('../core/gamedata'); const { CELL, HEIGHTS, SPOT, spot } = require('../core/slots');
const { Sales } = require('../core/sales');
const wait = ms => new Promise(r => setTimeout(r, ms));
const VARIANT = /^(Runeforged|Runemastered|Refined) /, FORGED = /^(Runeforged|Runemastered) /;
/** Itens de um mesmo ícone, sem as versões de runeforge: a arte é igual, só jogador faz (o Ritual nunca oferece) e elas custam mais. Separa antes de juntar por nome, porque o único tem o mesmo nome nas duas. */
function plainItems(l) { const one = i => { const n = i.s === 'U' ? i.b : i.n; return FORGED.test(n || '') ? G.items.find(x => x.s === i.s && (i.s === 'U' ? x.n === i.n && !VARIANT.test(x.b || '') : x.n === n.replace(FORGED, ''))) || i : i; }; l = [...new Set(l.map(one))]; const plain = l.filter(i => !VARIANT.test(i.b || i.n)); return [...new Map((plain.length ? plain : l).map(i => [i.n, i])).values()]; }

class Stash {
  constructor({ market, ...o }) { Object.assign(this, o); this.marketFn = market; this.img = null; this.rows = []; this.unknown = []; this.prices = new Map(); this.want = new Set(); this.run = 0; this.running = false; this.eng = o.engine || { calls: new Map(), n: 0, loaded: 0 }; /* o reconhecedor é um só para Stash e Ritual */ }
  #call(op, a, move) {
    if (!this.eng.w) { this.eng.w = new Worker(path.join(__dirname, 'stashworker.js')); this.eng.w.on('message', m => { const c = this.eng.calls.get(m.n); this.eng.calls.delete(m.n); if (m.e) { this.diag('stash', m.e); c[1](new Error(tr("Couldn't read the image."))); } else c[0](m.r); }); this.eng.w.on('error', e => { this.diag('stash', e.stack); for (const c of this.eng.calls.values()) c[1](e); this.eng.calls.clear(); this.eng.w = null; this.eng.loaded = 0; }); this.eng.w.unref(); }
    return new Promise((ok, no) => { const n = ++this.eng.n; this.eng.calls.set(n, [ok, no]); this.eng.w.postMessage({ n, op, a }, move || []); });
  }
  async #templates() {
    const st = Scan.iconState(this.dir); if (st.have < st.total * 0.5) throw new Error(tr('Download the item icons first, in Settings.')); if (this.art) await Promise.race([this.art().catch(() => {}), wait(6000)]); const n = st.have + Scan.artCount(this.dir); if (this.eng.loaded === n) return; await this.#call('reset'); let b = [];
    const flush = async () => { if (b.length) { const x = b; b = []; await this.#call('icons', x, x.map(i => i.px.buffer)); } };
    for (const [id, items] of Scan.allIcons()) { const f = Scan.fileOf(this.dir, id); if (!fs.existsSync(f)) continue; const im = nativeImage.createFromPath(f); if (im.isEmpty()) continue; const { data, width, height } = Scan.rgba(im), it = items[0]; b.push({ id, px: Uint8Array.from(data), pw: width, ph: height, w: it.w || 1, h: it.h || 1, cur: items.some(i => i.t || i.x) }); if (b.length >= 60) { await flush(); await wait(0); } }
    await flush(); this.eng.loaded = n;
  }
  /**
   * Resolução do jogo escolhida pelo usuário, diferente da tela capturada: ou o jogo está esticado na tela inteira, ou numa janela desse tamanho.
   * Fica com a versão em que a janela do baú aparece melhor; sem nenhuma, vale a tela esticada.
   */
  async fit(img, res, type) {
    const [w, h] = (/^\d+x\d+$/.test(res || '') ? res.split('x').map(Number) : []), { width: W, height: H } = img.getSize(); if (!w || (w === W && h === H)) return img;
    this.res = true; const whole = img.resize({ width: w, height: h, quality: 'best' }); if (w > W || h > H || !SPOT[type] || type === 'special') return whole;
    const a = Scan.rgba(whole), g = await this.#call('spot', { data: a.data, W: w, H: h, type }), b = Scan.rgba(img), k = await this.#call('spot', { data: b.data, W, H, type, cell: h * CELL }); if (!k || (g && g.full >= k.full)) return whole;
    const s = spot(type, w, h), c = (v, m) => Math.max(0, Math.min(m, Math.round(v))); return img.crop({ x: c(k.x - s.x, W - w), y: c(k.y - s.y, H - h), width: w, height: h });
  }
  /** Imagem nova. `screen`: captura da tela inteira, em que o tamanho da célula é conhecido. */
  async load(img, screen) {
    this.res = false; if (screen) img = await this.fit(img, this.settings().stash.res, this.settings().stash.type); this.market(false); this.img = img; this.px = null; this.rows = []; this.unknown = []; const { width: W, height: H } = img.getSize(); this.full = screen || (HEIGHTS.includes(H) && W / H > 1.45); const small = W > 1600 ? img.resize({ width: 1600, quality: 'better' }) : img; const s = this.settings().stash;
    return { w: W, h: H, url: 'data:image/jpeg;base64,' + small.toJPEG(82).toString('base64'), full: this.full, slot: Math.round(H * CELL), type: s.type, cols: s.cols, rows: s.rows, ...(await this.grid(s)) };
  }
  #pixels() { return (this.px ??= Scan.rgba(this.img)); }
  /** Posição travada pelo usuário para um tipo de aba. Vale em qualquer resolução de mesma proporção; imagem recortada não conta. */
  locked({ type, cols, rows }) { const l = this.settings().stash.locks?.[`${type}:${cols}x${rows}`]; if (!l || !this.img) return null; const { width: W, height: H } = this.img.getSize(); return Math.abs((W / H) / l.ratio - 1) < 0.005 ? { rect: l.rect, slot: l.slot && Math.round(l.slot * H) } : null; }
  /** Trava ou solta a posição. Travada, a leitura usa sempre esse ponto, sem procurar a grade. */
  lock(on, { type, cols, rows, rect, slot }) {
    const locks = { ...this.settings().stash.locks }, k = `${type}:${cols}x${rows}`; if (!on) delete locks[k]; else { const n = v => typeof v === 'number' && v >= -0.02 && v <= 1.02; if (!this.img || !rect || ![rect.x, rect.y, rect.w, rect.h].every(n)) throw new Error(tr('Open a screenshot first.')); const { width: W, height: H } = this.img.getSize(); locks[k] = { rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h }, ratio: W / H, ...(type === 'special' ? { slot: (slot || H * CELL) / H } : {}) }; }
    this.save({ type, cols, rows, locks }); return { locked: !!on };
  }
  /** Posição da grade: a que o usuário já confirmou para este tamanho de tela ou uma busca automática. */
  async grid({ type, cols, rows }) {
    this.fixed = false; if (!this.img) return { rect: null };
    // tela inteira: baú e inventário têm lugar fixo, conferido na hora. Se a interface for outra (controle, pasta de abas), a grade é procurada
    if (this.full && type !== 'custom') { const p = this.#pixels(), g = await this.#call('spot', { data: p.data, W: p.width, H: p.height, type }) || (this.res && type !== 'special' ? spot(type, p.width, p.height) : null); /* resolução escolhida: vale o lugar padrão, e a leitura confere pelos itens */ if (g) { this.fixed = true; return { rect: { x: g.x / p.width, y: g.y / p.height, w: g.w / p.width, h: g.h / p.height }, sure: true, fixed: true, ...(type === 'special' ? { slot: Math.round(p.height * CELL) } : {}) }; } }
    const lk = this.locked({ type, cols, rows }); if (lk) return { rect: lk.rect, sure: true, locked: true, ...(lk.slot ? { slot: lk.slot } : {}) }; const p = this.#pixels(), key = `${type}:${cols}x${rows}:${p.width}x${p.height}`, old = this.settings().stash.rects[key]; if (old) return { rect: old, sure: true }; if (type === 'special') return { rect: { x: 0.02, y: 0.12, w: 0.34, h: 0.6 }, sure: false };
    const cell = this.full && type !== 'custom' ? p.height * CELL * (cols === 24 ? 0.5 : 1) : undefined; const g = await this.#call('grid', { data: p.data, W: p.width, H: p.height, cols, rows, cell });
    return g ? { rect: { x: g.x / p.width, y: g.y / p.height, w: g.w / p.width, h: g.h / p.height }, sure: g.sure } : { rect: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, sure: false };
  }
  async read({ type, cols, rows, rect, slot, moved }) {
    if (!this.img) throw new Error(tr('Open a screenshot first.')); this.market(false); await this.#templates(); const fix = this.fixed && !moved, lk = fix ? null : this.locked({ type, cols, rows }); if (lk) { rect = lk.rect; slot = lk.slot || slot; } const p = this.#pixels(), W = p.width, H = p.height, a = { x: rect.x * W, y: rect.y * H, w: rect.w * W, h: rect.h * H }; let r, unitW, unitH;
    if (type === 'special') { const ids = [...Scan.allIcons()].filter(([, v]) => v.some(i => i.t || i.x)).map(([k]) => k); r = await this.#call('free', { data: p.data, W, H, area: a, cell: slot || H * CELL, ids }); } else { r = await this.#call('read', { data: p.data, W, H, g: { ...a, cols, rows }, auto: !moved && !lk && !fix, home: this.full && type !== 'custom' ? type : null }); const g = r.grid; unitW = g.w / cols; unitH = g.h / rows; for (const f of r.found) { f.x = g.x + f.c * unitW; f.y = g.y + f.r * unitH; f.px = unitW; } r.unknown = r.unknown.map(u => ({ x: (g.x + u.c * unitW) / W, y: (g.y + u.r * unitH) / H, w: unitW / W, h: unitH / H })); rect = { x: g.x / W, y: g.y / H, w: g.w / W, h: g.h / H }; }
    const icons = Scan.allIcons(); let id = 0;
    this.rows = r.found.map(f => { const o = this.#options(f, icons); const it = o.list[0]; return { id: ++id, box: { x: f.x / W, y: f.y / H, w: f.px * f.w / W, h: f.px * f.h / H }, options: o.list.map(i => G.items.indexOf(i)), key: G.items.indexOf(it), sure: f.sure && !o.shared, shared: o.shared, score: f.s, qty: 1, qtySure: true, on: true, f }; });
    this.note = null; await this.#counts(p, this.rows.filter(x => this.#kind(x) === 'currency' && x.f.w === 1 && x.f.h === 1)); this.rows.forEach(x => delete x.f); this.unknown = r.unknown;
    // palpite incerto e caro não entra no total sem o usuário confirmar
    const div = this.exchange.rates()?.divine; let held = 0; if (div) for (const x of this.rows) if (!x.sure && (this.#price(x).unit ?? 0) >= div) { x.on = false; held++; } if (held) this.note = [this.note, tr('Uncertain items worth 1 Divine or more start unticked. Tick them if they are right.')].filter(Boolean).join(' ');
    const s = this.settings().stash; this.save({ type, cols, rows, rects: !lk && !fix && (moved || r.found.length > 2) ? { ...s.rects, [`${type}:${cols}x${rows}:${W}x${H}`]: rect } : s.rects }); this.diag('stash', type, this.rows.length, 'itens', this.unknown.length, 'desconhecidos');
    return { ...this.view(), rect, locked: !!lk, fixed: fix };
  }
  /**
   * Lê a janela do Ritual numa imagem da tela inteira, sem marcação: a janela é achada pela grade de 12×10 e pelos enfeites dos itens.
   * `spot`: onde ela estava da última vez nesta mesma tela, para quando uma dica do jogo cobre quase tudo. `loose`: imagem recortada, em que a altura da tela não se sabe.
   */
  async ritual(img, { spot = null, loose = false } = {}) {
    this.market(false); await this.#templates(); const cols = 12, rows = 10, { width: FW, height: FH } = img.getSize(), px = Scan.rgba(img), main = FH * CELL, cells = [main, ...(loose ? HEIGHTS.filter(h => h !== FH && h * CELL * rows < FH && h * CELL * cols < FW).sort((a, b) => (b === 1080) - (a === 1080) || b - a).map(h => h * CELL) : [])];
    let at = await this.#call('locate', { data: px.data, W: FW, H: FH, cols, rows, cells }); if (!at || !at.items || at.full < 0.55) at = spot && spot.W === FW && spot.H === FH ? { x: spot.x, y: spot.y, w: main * cols, h: main * rows, old: true } : null; if (!at) throw new Error(tr('Ritual window not found. Open it, move the mouse off the items and try again.'));
    this.spot = at.old ? spot : { W: FW, H: FH, x: at.x, y: at.y }; const cell = at.w / cols, x0 = Math.max(0, Math.floor(at.x - cell)), y0 = Math.max(0, Math.floor(at.y - cell)), x1 = Math.min(FW, Math.ceil(at.x + at.w + cell)), y1 = Math.min(FH, Math.ceil(at.y + at.h + cell)); this.img = img.crop({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }); const p = this.px = Scan.rgba(this.img), W = p.width, H = p.height;
    const best = { n: rows, r: await this.#call('read', { data: p.data, W, H, g: { x: at.x - x0, y: at.y - y0, w: at.w, h: at.h, cols, rows }, ritual: true }) };
    const { r, n } = best, g = r.grid, uw = g.w / cols, uh = g.h / n, icons = Scan.allIcons(), box = f => ({ x: (g.x + f.c * uw) / W, y: (g.y + f.r * uh) / H, w: uw * (f.w || 1) / W, h: uh * (f.h || 1) / H }); let id = 0;
    const all = r.found.map(f => { const o = this.#options(f, icons); f.x = g.x + f.c * uw; f.y = g.y + f.r * uh; f.px = uw; return { id: ++id, boxes: [box(f)], options: o.list.map(i => G.items.indexOf(i)), key: G.items.indexOf(o.list[0]), sure: f.sure && !o.shared, shared: o.shared, score: f.s, qty: 1, qtySure: true, on: true, held: !!f.gold, f }; });
    this.note = null; await this.#counts(p, all.filter(x => this.#kind(x) === 'currency' && x.f.w === 1 && x.f.h === 1)); this.rows = [];
    // o mesmo item em dois lugares vira uma linha só, com a quantidade somada
    for (const x of all) { delete x.f; const o = this.rows.find(y => y.key === x.key && y.sure === x.sure); if (o) { o.boxes.push(...x.boxes); o.qty += x.qty; o.qtySure &&= x.qtySure; o.held ||= x.held; } else this.rows.push(x); }
    this.unknown = r.unknown.map(u => ({ ...box(u), id: ++id })); this.hover = !!r.hover; this.diag('ritual', all.length, 'itens', this.unknown.length, 'desconhecidos', r.frames || 0, 'molduras'); return this.shot();
  }
  /** Imagem e resultado, para a aba Ritual. */
  shot() { if (!this.img) return null; const { width: w, height: h } = this.img.getSize(); return { url: 'data:image/jpeg;base64,' + this.img.toJPEG(88).toString('base64'), w, h, at: Date.now(), ...this.view() }; }
  /** O usuário diz o que é um espaço não reconhecido. */
  add(uid, key) { const u = this.unknown.find(x => x.id === uid); if (!u || !G.items[key]) return this.view(); this.unknown = this.unknown.filter(x => x !== u); const o = this.rows.find(y => y.key === key), b = { x: u.x, y: u.y, w: u.w, h: u.h }; if (o?.boxes) { o.boxes.push(b); o.qty++; } else this.rows.push({ id: uid, boxes: [b], options: [key], key, sure: true, shared: false, qty: 1, qtySure: true, on: true }); return this.view(); }
  #options(f, icons) {
    const top = f.alt[0].s, list = []; let shared = false;
    f.alt.filter(a => a.s > top - 0.07).forEach((a, k) => { const v = plainItems(icons.get(a.id) || []); v.sort((x, y) => this.#vol(y) - this.#vol(x) || x.n.length - y.n.length); if (k === 0) shared = v.filter(i => i.x || i.s === 'U').length > 1; for (const i of v) if (!list.includes(i)) list.push(i); }); return { list: list.slice(0, 12), shared };
  }
  #vol(i) { return i.x ? this.exchange.price(i.x)?.traded || (i.n === 'Exalted Orb' ? 1e12 : 0) : 0; }
  #kind(r) { const i = G.items[r.key]; return i.s === 'U' ? 'unique' : i.x || i.t ? 'currency' : 'gear'; }

  // ---------- quantidades: dígitos brancos no canto superior esquerdo
  async #counts(p, rows) {
    if (!rows.length) return; let read; try { read = await Scan.digits(); } catch (e) { this.diag('stash', e.message); this.note = tr('Stack sizes could not be read. Check the quantities.'); for (const r of rows) r.qtySure = false; return; }
    for (const r of rows) { const c = r.f.px, at = [r.f.x + c * 0.03, r.f.y + c * 0.02, c * 0.62, c * 0.33]; const a = digitImage(p, at, 150), b = digitImage(p, at, 195); if (!a && !b) continue; const x = a ? await read(a) : '', y = b ? await read(b) : ''; const v = +(x.length && y.length ? (x === y ? x : x.length > y.length ? x : y) : x || y); if (v > 0 && v < 100000) { r.qty = v; r.qtySure = x === y; } else r.qtySure = false; }
  }

  // ---------- preços
  #price(r) { const it = G.items[r.key], ex = it.x ? this.exchange.price(it.x)?.ex ?? null : null, m = this.prices.get(this.settings().league + '|' + it.n + '|' + (it.b || '')); const sold = !it.x && it.s === 'U' && this.sales ? this.sales.last(this.settings().league, Sales.key(it), this.rateOf) : null, live = m && Date.now() - m.at < 30 * 60e3 ? m : null, by = this.settings().priceBy === 'sold' && sold?.ok ? 'sold' : 'cheap'; return { ex, market: live, sold, by, unit: ex ?? (by === 'sold' ? sold.ex : live?.ex ?? null) }; }
  view() {
    const rate = this.exchange.rates(), rows = this.rows.map(r => { const it = G.items[r.key], p = this.#price(r), kind = this.#kind(r), unit = p.unit; return { ...r, kind, n: it.n, p: it.p, base: it.s === 'U' ? it.b : null, icon: G.iconUrl(it), options: r.options.map(k => ({ k, n: G.items[k].n, p: G.items[k].p })), ex: p.ex, market: p.ex === null ? (p.by === 'sold' ? p.sold.ex : p.market?.ex ?? null) : p.market?.ex ?? null, by: p.by, cheap: p.market?.ex ?? null, sold: p.sold, checked: !!p.market, marketable: kind !== 'gear' && (kind === 'unique' || !!it.t), listings: p.market?.total, low: p.market?.low ?? null, url: p.market?.url || null, value: unit === null ? null : unit * r.qty }; });
    const sum = f => rows.filter(r => r.on).reduce((a, r) => a + (f(r) ?? 0) * r.qty, 0); const todo = this.#todo().filter(k => !this.running || this.want.has(k));
    return { rows, note: this.note || null, unknown: this.unknown, hover: !!this.hover, rates: rate, total: sum(r => r.ex ?? r.market), exchange: sum(r => r.ex), market: sum(r => r.market), missing: this.#todo().filter(k => this.#price({ key: k }).ex === null).length, noPrice: rows.filter(r => r.on && r.kind !== 'gear' && r.value === null).length, running: this.running, priceBy: this.settings().priceBy === 'sold' ? 'sold' : 'cheap', left: todo.length, wait: this.wait || 0 };
  }
  #todo() { const m = new Map(); for (const r of this.rows) { const it = G.items[r.key], k = this.#kind(r); if (!r.on || k === 'gear' || (k === 'currency' && !it.t)) continue; const p = this.#price(r); if (!p.market) { const v = (p.ex ?? 1e9) * r.qty; m.set(r.key, Math.max(m.get(r.key) || 0, v)); } } return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]); }
  /** Só a pedido: consulta o site item a item, deixando vaga para as buscas do usuário. `only`: 'missing' (sem preço no câmbio), o id de uma linha, ou tudo. */
  market(on, only) {
    if (on && only === 'again') { this.trade.cache?.clear(); for (const r of this.rows) if (this.#kind(r) === 'unique') this.prices.delete(this.#id(G.items[r.key])); only = 'missing'; }
    if (!on) { this.want.clear(); this.run++; this.running = false; this.wait = 0; return this.view(); } const row = this.rows.find(r => r.id === only); for (const k of row ? [row.key] : this.#todo()) if (row || only !== 'missing' || this.#price({ key: k }).ex === null) this.want.add(k); if (this.running || !this.want.size) return this.view(); const id = ++this.run; this.running = true;
    (async () => {
      let bad = 0; const failed = new Set();
      while (id === this.run) {
        const k = this.#todo().find(x => this.want.has(x) && !failed.has(x)); if (k === undefined) break; const it = G.items[k], lims = it.s !== 'U' && it.t ? [this.trade.lim.exchange] : [this.trade.lim.search, this.trade.lim.fetch]; const ms = Math.max(...lims.map(l => l.waitMs(2, 0))); if (ms > 0) { this.wait = Math.ceil(ms / 1000); this.update(this.view()); await wait(Math.min(ms, 1000)); continue; } this.wait = 0;
        const league = this.settings().league; try { const v = await this.marketFn(it); this.prices.set(league + '|' + it.n + '|' + (it.b || ''), { ...v, at: Date.now() }); bad = 0; } catch (e) { if (e.code === 'RATE') { await wait(1500); continue; } failed.add(k); this.error = e.message; if (++bad >= 3) break; } if (id === this.run) this.update(this.view());
      }
      if (id === this.run) { this.running = false; this.want.clear(); this.wait = 0; this.update({ ...this.view(), error: bad >= 3 ? this.error : null }); }
    })().catch(e => this.diag('stash', e.stack)); return this.view();
  }
  set(id, p) { const r = this.rows.find(x => x.id === id); if (r) { if (p.remove) this.rows.splice(this.rows.indexOf(r), 1); if (p.key !== undefined && G.items[p.key]) { r.key = p.key; if (!r.options.includes(p.key)) r.options.unshift(p.key); if (!r.sure) r.on = true; r.sure = true; r.shared = false; } if (p.qty !== undefined) { r.qty = Math.max(0, Math.min(1e6, Math.floor(+p.qty) || 0)); r.qtySure = true; } if (p.on !== undefined) r.on = !!p.on; } return this.view(); }
  #id(it) { return this.settings().league + '|' + it.n + '|' + (it.b || ''); }
  /** Preço de mercado já consultado há menos de 30 min; não faz busca. */
  known(it) { const m = this.prices.get(this.#id(it)); return m && Date.now() - m.at < 30 * 60e3 ? m : null; }
  /** Consulta um item no site (gasta uma busca) ou devolve o que já se sabe. */
  async ask(it) { const k = this.known(it); if (k) return k; const id = this.#id(it), m = { ...(await this.marketFn(it)), at: Date.now() }; this.prices.set(id, m); return m; }
  reprice(stop) { if (stop) this.market(false); if (this.rows.length) this.update(this.view()); }
  clear() { this.market(false); this.rows = []; this.unknown = []; this.img = this.px = null; return true; }
}

/** Recorte binário e ampliado só com os dígitos; null se não houver número. */
function digitImage(p, [x0, y0, w, h], thr) {
  const TH = 60, k = TH / h, TW = Math.round(w * k), m = new Uint8Array(TW * TH); const px = (x, y) => { x = Math.max(0, Math.min(p.width - 1, x)); y = Math.max(0, Math.min(p.height - 1, y)); const o = (y * p.width + x) * 4, a = p.data[o], b = p.data[o + 1], c = p.data[o + 2], mn = Math.min(a, b, c); return Math.max(a, b, c) - mn > 70 ? 0 : mn; };
  for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) { const fx = x0 + (i + 0.5) / k - 0.5, fy = y0 + (j + 0.5) / k - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy; m[j * TW + i] = (px(ix, iy) * (1 - u) + px(ix + 1, iy) * u) * (1 - v) + (px(ix, iy + 1) * (1 - u) + px(ix + 1, iy + 1) * u) * v > thr ? 1 : 0; }
  const lab = new Int32Array(TW * TH), comps = []; for (let s = 0; s < m.length; s++) { if (!m[s] || lab[s]) continue; const id = comps.length + 1, st = [s]; lab[s] = id; const c = { id, x0: TW, x1: 0, y0: TH, y1: 0, n: 0 }; while (st.length) { const q = st.pop(), x = q % TW, y = (q / TW) | 0; c.n++; c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y); for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (a >= 0 && b >= 0 && a < TW && b < TH && m[b * TW + a] && !lab[b * TW + a]) { lab[b * TW + a] = id; st.push(b * TW + a); } } comps.push(c); }
  const tall = comps.filter(c => { const hh = c.y1 - c.y0 + 1, ww = c.x1 - c.x0 + 1; return hh > TH * 0.38 && hh < TH * 0.93 && ww < hh * 1.15 && c.n > hh * 3; }).sort((a, b) => a.x0 - b.x0); if (!tall.length || tall[0].x0 > TW * 0.42) return null; const keep = [tall[0]], H0 = tall[0].y1 - tall[0].y0; for (const c of tall.slice(1)) { const l = keep.at(-1); if (c.x0 - l.x1 < H0 * 0.45 && Math.abs(c.y1 - l.y1) < H0 * 0.2 && Math.abs(c.y0 - l.y0) < H0 * 0.25) keep.push(c); }
  const x1 = keep.at(-1).x1, a = keep[0].x0, PW = x1 - a + 41, PH = TH + 40, out = Buffer.alloc(PW * PH * 4, 255), ids = new Set(keep.map(c => c.id)); for (let j = 0; j < TH; j++) for (let i = a; i <= x1; i++) if (ids.has(lab[j * TW + i])) { const o = ((j + 20) * PW + i - a + 20) * 4; out[o] = out[o + 1] = out[o + 2] = 0; } return nativeImage.createFromBitmap(out, { width: PW, height: PH }).toPNG();
}
module.exports = { plainItems, Stash, digitImage };
