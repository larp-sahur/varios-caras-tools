'use strict';
const { app, BrowserWindow, ipcMain, globalShortcut, clipboard, screen, shell, Tray, Menu, nativeImage, net, dialog, Notification, desktopCapturer, safeStorage, session } = require('electron');
const path = require('path'), fs = require('fs');
const G = require('../core/gamedata');
const Runeshapes = require('../core/runeshapes');
const { tr, setLang } = require('../core/i18n');
const { parseItem } = require('../core/parser');
const F = require('../core/filters');
const { Trade, BASE } = require('../core/trade');
const { Exchange } = require('../core/exchange');
const { swings, gear, slug } = require('../core/swing');
const { estimate, features, Learner, toEx, similarity } = require('../core/estimate');
const { links, wiki } = require('../core/links');
const Atlas = require('../core/atlas');
const win32 = require('./win32');
const { Store } = require('./store');
const { LogTail, guess } = require('./logtail');
const Scan = require('./scan');
const { Stash } = require('./stash');
let share, online, live, boots, ritual, sales, chars, building, gauge, worth; const { Building } = require('./building'); const { Alerts } = require('../core/alerts'), { Characters } = require('../core/character'), unzip = b => new Promise((ok, no) => require('zlib').inflate(b, { maxOutputLength: 30e6 }, (e, r) => (e ? no(e) : ok(r.toString('utf8'))))); const { Sales } = require('../core/sales'); const { Boots } = require('./boots'); const { Profit } = require('./profit');
const { Updater } = require('./updater'); const { Share } = require('./share'), { Online, Live } = require('./online');
let gameIcon; const { GameIcon } = require('./gameicon'); const { Cleanup } = require('./cleanup'), { Uninstaller } = require('./uninstall'); const Value = require('../core/value'); const Suggest = require('../core/suggest'); const Remember = require('../core/remember'); const { Craft, dispatch } = require('./craftctl');

const DEV = !app.isPackaged;
// Pasta e identificação sem acento: cabeçalhos HTTP e alguns caminhos do Windows só aceitam ASCII.
const DATA = DEV && process.env.VC_DATA ? process.env.VC_DATA : path.join(app.getPath('appData'), 'Varios Caras Tools');
if (!fs.existsSync(DATA)) for (const old of ['Leonh Tools', 'leonh-tools']) { const o = path.join(app.getPath('appData'), old); if (fs.existsSync(path.join(o, 'ajustes.json'))) { try { fs.mkdirSync(DATA, { recursive: true }); for (const f of fs.readdirSync(o)) if (f.endsWith('.json')) fs.copyFileSync(path.join(o, f), path.join(DATA, f)); } catch { /* começa do zero */ } break; } }
app.setPath('userData', DATA);
app.setName('Varios Caras Tools'); app.userAgentFallback = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) VariosCarasTools/${app.getVersion()} Chrome/${process.versions.chrome} Electron/${process.versions.electron}`; app.setAppUserModelId('br.varioscaras.tools');
if (!app.requestSingleInstanceLock()) { app.quit(); return; }
const GAME = 'Path of Exile 2';
const UI = path.join(__dirname, '..', 'ui');

// Diagnóstico local (sem dados de itens): ajuda a achar problemas de atalho e janela.
const logFile = path.join(app.getPath('userData'), 'diagnostico.log');
function diag(...a) { try { fs.mkdirSync(path.dirname(logFile), { recursive: true }); if (fs.existsSync(logFile) && fs.statSync(logFile).size > 3e5) fs.unlinkSync(logFile); fs.appendFileSync(logFile, `${new Date().toISOString()} ${a.join(' ')}\n`); } catch { /* sem permissão de escrita */ } }
process.on('uncaughtException', e => diag('erro', e.stack)); process.on('unhandledRejection', e => diag('promessa', e?.stack || e));

const DEFAULTS = {
  language: 'en', autoUpdate: true, online: true, shareLive: true, seenVersion: '', uiScale: 115, profit: null, stash: { type: 'stash', cols: 12, rows: 12, rects: {} },
  league: '', listing: 'available', quickPct: 10, broadPct: 25, alertCards: true, alertSound: true, autoSearch: true, fullLimit: false, cheapest: false, remember: true, memo: null, show: 'auto', popup: 'cursor', logPath: '', logOn: true, tradeCards: true, tradeMins: 5, startup: false, historyDays: 7, ritualSpot: null, bootsListing: 'securable', priceBy: 'cheap', regions: {}, thanks: 'Thanks, good luck!',
  keys: { quick: 'Ctrl+D', broad: 'Ctrl+Shift+D', inspect: 'Ctrl+Alt+D', compare: 'Ctrl+Alt+G', wiki: 'Ctrl+Shift+W', expedition: 'Ctrl+Alt+E', ritual: 'Ctrl+Alt+R', well: 'Ctrl+Alt+W', atlas: 'Ctrl+Alt+A', stash: 'Ctrl+Alt+S', temple: 'Ctrl+Alt+T', regex: 'Ctrl+Alt+F', home: 'Shift+F1' },
};
const news = require('../core/changelog');
let store, S, trade, exchange, learner, log, tray, homeWin, popup, scanWin, tradeWin;
let leagues = [], state = { item: null, model: null, at: 0 }, evals = [], bookmarks = [], trades = [];
const searches = new Map();
let gameActive = false, pinned = false, keyErrors = {}, busyCopy = false, quitting = false, popupSince = 0;

let httpFetch = (url, o = {}) => net.fetch(url, { ...o, credentials: 'include', signal: AbortSignal.timeout(25000) });
if (DEV && process.env.VC_MOCK) httpFetch = require(path.resolve(process.env.VC_MOCK)).fetch;

const rateOf = tag => { const it = G.byTag.get(tag); return it?.x ? exchange.price(it.x)?.ex ?? null : null; };
const OPENS = new Set(['item', 'empty', 'node', 'pinned', 'scan', 'cards']); // só isto abre uma janela que ainda não existe
const send = (w, ch, d) => { if (!w) return; if (w.post) { if (w.made() || OPENS.has(ch)) w.post(ch, d); } else if (!w.isDestroyed()) w.webContents.send(ch, d); };
const all = (ch, d) => [homeWin, popup, scanWin, tradeWin].forEach(w => send(w, ch, d));
const itemView = it => it && ({ n: it.n, p: it.p, t: it.t, icon: G.iconUrl(it), c: it.c || (it.s === 'U' && G.find((it.b || '').replace(/^Rune(master|forg)ed /, ''), 'I')?.c) || undefined, x: !!it.x });
const saveSettings = () => store.write('ajustes', S);

// ---------- janelas
const zoom = () => Math.max(1, Math.min(1.75, (S.uiScale || 115) / 100));
function applyZoom() { for (const w of [homeWin, popup, scanWin, tradeWin]) if (w && !w.isDestroyed()) w.webContents.setZoomFactor(zoom()); if (popup?.isVisible()) placePopup(); }
/** Aba Temple: endereço da página e os links dela que podem abrir no navegador. */
const TEMPLE_URL = require('url').pathToFileURL(path.join(UI, '../temple/index.html')).href, TEMPLE = ['https://github.com/HonorCodes/a-temple-solver', 'https://buymeacoffee.com/honorcodes', 'https://pathofexile2.com/en/community/post/26966'];
function makeWin(file, o = {}) {
  const w = new BrowserWindow({ show: false, frame: false, backgroundColor: '#00000000', transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, ...o,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false } });
  if (o.alwaysOnTop !== false) w.setAlwaysOnTop(true, 'screen-saver');
  w.loadFile(path.join(UI, file), { query: { lang: S.language } }); w.setMenu(null);
  w.webContents.on('render-process-gone', (_e, d) => { diag('tela fechou', file, d.reason, d.exitCode); if (d.reason !== 'clean-exit' && !quitting) setTimeout(() => { if (!w.isDestroyed()) w.reload(); }, 2000); });
  w.webContents.on('did-finish-load', () => w.webContents.setZoomFactor(zoom()));
  w.webContents.on('did-fail-load', (_e, c, m) => diag('falha ao carregar', file, c, m));
  w.webContents.setWindowOpenHandler(({ url, frameName }) => { if (w === homeWin && url === 'about:blank' && frameName.startsWith('shpop')) return { action: 'allow', overrideBrowserWindowOptions: { frame: true, transparent: false, alwaysOnTop: false, skipTaskbar: false, resizable: true, minWidth: 320, minHeight: 200, autoHideMenuBar: true, backgroundColor: '#000000', icon: path.join(__dirname, '..', 'data', 'icon.png') } }; if (TEMPLE.includes(url)) shell.openExternal(url).catch(() => {}); return { action: 'deny' }; }); w.webContents.on('did-create-window', c => { c.removeMenu(); c.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); c.webContents.on('will-navigate', e => e.preventDefault()); }); w.webContents.on('will-navigate', e => e.preventDefault()); w.webContents.on('will-frame-navigate', e => { if (!e.isMainFrame && !e.url.startsWith(TEMPLE_URL)) e.preventDefault(); });
  return w;
}
/** Janela criada só no primeiro uso, para não gastar memória com o jogo aberto. O que chega antes de ela carregar espera na fila. */
function lazyWin(file, o, init) {
  let w = null, wait = null; const made = () => !!w && !w.isDestroyed();
  const need = () => { if (made()) return w; w = makeWin(file, o); init?.(w); wait = [['settings', S]]; w.webContents.once('did-finish-load', () => { const l = wait; wait = null; for (const [ch, d] of l) send(w, ch, d); }); return w; };
  const own = { made, post: (ch, d) => { need(); if (wait) wait.push([ch, d]); else w.webContents.send(ch, d); }, isDestroyed: () => !made(), isVisible: () => made() && w.isVisible(), isFocused: () => made() && w.isFocused(), hide: () => { if (made()) w.hide(); } };
  return new Proxy(own, { get(t, k) { if (k in t) return t[k]; const x = need(), v = x[k]; return typeof v === 'function' ? v.bind(x) : v; } });
}
function createWindows() {
  const wa = screen.getPrimaryDisplay().workArea; homeWin = makeWin('home.html', { width: Math.min(wa.width - 40, Math.round(1180 * zoom())), height: Math.min(wa.height - 40, Math.round(760 * zoom())), minWidth: 900, minHeight: 560, transparent: false, backgroundColor: '#0c0a08', resizable: true, maximizable: true, minimizable: true, skipTaskbar: false, alwaysOnTop: false, hasShadow: true, title: 'Vários Caras Tools', icon: path.join(__dirname, '..', 'data', 'icon.png') });
  homeWin.on('close', e => { if (!quitting) { e.preventDefault(); homeWin.hide(); } });
  for (const [e, seen] of [['show', true], ['restore', true], ['hide', false], ['minimize', false]]) homeWin.on(e, () => { live?.sync({ seen }); send(homeWin, 'seen', seen); });
  homeWin.on('hide', () => { if (profit?.running) { profit.stop(); send(homeWin, 'profit', profit.view()); } if (stash?.running) send(homeWin, 'stashRows', stash.market(false)); });
  popup = lazyWin('popup.html', { width: 460, height: 720 });
  scanWin = lazyWin('scan.html', { focusable: false }, w => w.setIgnoreMouseEvents(true));
  tradeWin = lazyWin('trades.html', { width: 340, height: 200 });
}
function showHome(tab) { homeWin.show(); homeWin.focus(); if (tab) send(homeWin, 'tab', tab); }
function placePopup() {
  const c = screen.getCursorScreenPoint(), a = screen.getDisplayNearestPoint(c).workArea, w = Math.min(a.width - 16, Math.round(460 * zoom())), h = Math.min(Math.round(760 * zoom()), a.height - 24);
  let x = S.popup === 'center' ? a.x + (a.width - w) / 2 : S.popup === 'right' ? a.x + a.width - w - 12 : S.popup === 'left' ? a.x + 12 : c.x > a.x + a.width / 2 ? c.x - w - 30 : c.x + 30;
  let y = S.popup === 'cursor' ? c.y - 180 : a.y + (a.height - h) / 2;
  x = Math.max(a.x + 8, Math.min(x, a.x + a.width - w - 8)); y = Math.max(a.y + 8, Math.min(y, a.y + a.height - h - 8));
  popup.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: Math.round(h) });
}
function showPopup() { if (!pinned || !popup.isVisible()) placePopup(); popup.showInactive(); popupSince = Date.now(); syncEsc(); }
function hidePopup() { if (!popup.isVisible()) return; const had = popup.isFocused(); pinned = false; popup.hide(); syncEsc(); if (had) focusGame(); }
function hideScan() { if (scanWin.isVisible()) scanWin.hide(); syncEsc(); }
function syncEsc() { const need = (popup.isVisible() || scanWin.isVisible()) && (gameActive || popup.isFocused()); const has = globalShortcut.isRegistered('Escape'); if (need && !has) globalShortcut.register('Escape', () => { hidePopup(); hideScan(); }); else if (!need && has) globalShortcut.unregister('Escape'); }
function focusGame() { return win32 ? win32.focus(GAME) : false; }

// ---------- atalhos: só valem com o jogo em foco
const ACTIONS = { quick: () => check('quick'), broad: () => check('broad'), inspect: () => check('inspect'), compare: () => check('compare'), wiki: () => openWiki(), expedition: () => scan('expedition'), ritual: () => scan('ritual'), well: () => scan('well'), atlas: () => scanNode(), stash: () => captureStash(), temple: () => captureTemple(), regex: () => { hidePopup(); hideScan(); showHome('regex'); }, home: () => (homeWin.isVisible() && homeWin.isFocused() ? homeWin.hide() : showHome()) };
let keysOn = false;
function setKeys(on) {
  if (on === keysOn) return; keysOn = on;
  for (const k of Object.values(S.keys)) if (k) try { globalShortcut.unregister(k); } catch { /* combinação inválida */ }
  if (!on) return; keyErrors = {};
  for (const [a, k] of Object.entries(S.keys)) if (k) { let ok = false; try { ok = globalShortcut.register(k, ACTIONS[a]); } catch { ok = false; } if (!ok) keyErrors[a] = true; }
  if (Object.keys(keyErrors).length) diag('atalhos recusados', Object.keys(keyErrors).join()); send(homeWin, 'keyErrors', keyErrors);
}
let altWas = false, shiftWas = false;
function pollGame() {
  if (!win32) return;
  const t = win32.foregroundTitle(), was = gameActive; gameActive = t === GAME; if (gameActive !== was) { diag(gameActive ? 'jogo em foco' : 'jogo sem foco'); if (gameActive) gameIcon.late().then(u => { if (u) send(homeWin, 'gameIcon', u); }).catch(() => {}); }
  setKeys(gameActive || popup.isFocused());
  const alt = popup.isVisible() && win32.altDown(); if (alt !== altWas) { altWas = alt; send(popup, 'alt', alt); }
  const shift = popup.isVisible() && win32.shiftDown(); if (shift !== shiftWas) { shiftWas = shift; send(popup, 'shift', shift); }
  if (popup.isVisible() && !pinned && Date.now() - popupSince > 350 && win32.mouseDown()) { const c = screen.getCursorScreenPoint(), b = popup.getBounds(); if (c.x < b.x || c.y < b.y || c.x > b.x + b.width || c.y > b.y + b.height) hidePopup(); }
  if (scanWin.isVisible() && Date.now() - scanSince > 600 && win32.mouseDown()) hideScan();
  syncEsc(); syncTrades();
}

// ---------- avaliação
const isItem = t => /^(Item Class: |Classe do Item: |Rarity: |Raridade: )/.test(t);
const readClip = async () => { try { return (await clipboard.readText()) || ''; } catch { return ''; } };
const writeClip = async t => { try { await clipboard.writeText(t); } catch (e) { diag('área de transferência', e.message); } };
async function copyItem() {
  if (!win32) return readClip();
  let old = await readClip(); if (isItem(old)) old = '';
  clipboard.clear(); let t = '';
  for (let go = 0; go < 2 && !isItem(t) && win32.foregroundTitle() === GAME; go++) { await win32.copy(); for (let i = 0; i < 8; i++) { await new Promise(r => setTimeout(r, 40)); t = await readClip(); if (isItem(t)) break; } }
  if (old) await writeClip(old); else if (isItem(t)) clipboard.clear();
  return isItem(t) ? t : '';
}
async function check(mode) {
  if (busyCopy) return; busyCopy = true;
  try { const text = await copyItem(); diag('atalho', mode, text ? 'item lido' : 'nenhum item'); if (!text) { showPopup(); send(popup, 'empty', {}); return; } openItem(text, mode); showPopup(); } finally { busyCopy = false; }
}
/** Arma de um personagem importado: o código não traz o dano, então o motor calcula. */
async function weapon(it) { if (!/[Bb]ow|Mace|Staff|staff|Spear|Sword|Axe|Dagger|Claw|Flail|Talisman/.test(it.cls || '')) return null; gauge ??= newGauge(); return gauge.weapon(it.card); }
const skillDps = new Map(), gemIcon = n => { const G = require('../core/gamedata'); return G.iconUrl(G.find(n, 'G')) || G.skillIcon(n); };
const newGauge = () => new Building({ inflate: unzip, read: () => [], write() {}, diag, tr, icon: () => null, lua: process.env.VC_LUA });
async function openWiki() {
  if (busyCopy) return; busyCopy = true;
  try { const text = await copyItem(), it = text && parseItem(text), url = it && wiki(it); diag('atalho wiki', url || 'nenhum item'); if (url) return shell.openExternal(url); showPopup(); send(popup, 'empty', text ? { reason: tr('I couldn\'t find this item\'s name.') } : {}); } finally { busyCopy = false; }
}
function openItem(text, mode = 'quick') {
  const it = parseItem(text); if (!it) { send(popup, 'empty', { reason: tr('That text isn\'t an item I recognize (English and Portuguese clients).') }); return false; }
  const cheap = mode === 'cheap' || (mode === 'quick' && S.cheapest); const model = Remember.build(it, cheap ? 'cheap' : mode === 'compare' ? 'quick' : mode, S), aside = ['inspect', 'compare'].includes(mode);
  state = { item: it, model, at: Date.now() };
  send(popup, 'item', { ...payload(), view: aside ? mode : 'price', auto: (S.autoSearch || cheap) && !aside });
  return true;
}
const learnKey = it => it.uniq?.n || it.category || it.baseRef;
function payload() {
  const it = state.item, m = state.model, p = it.props;
  const o = { item: { name: it.name, base: it.base, baseRef: it.baseRef, uniq: it.uniq?.n, rarity: it.rarity, itemClass: it.itemClass, category: it.category, icon: G.iconUrl(it.uniq || it.info), props: p, flags: it.flags, sockets: it.sockets, note: it.note, unknown: it.unknown,
    mods: it.mods.map(x => ({ text: x.text, type: x.type, tier: x.tier, affix: x.affix, value: x.value, lo: x.lo, hi: x.hi, negate: x.negate })) }, model: m, links: links(it), rates: exchange.rates(), league: S.league, lang: it.lang };
  if (m.exchangeIds) { const pr = exchange.price(m.exchangeIds); o.market = pr && { ...pr, band: exchange.band(m.exchangeIds), stack: p.stack || 1, series: exchange.series(m.exchangeIds) }; o.marketBusy = !!exchange.busy; }
  else if (['rare', 'magic', 'unique'].includes(it.rarity) && !it.flags.unidentified) { const f = features(it.mods, p, G.idToStat), cls = it.uniq ? null : it.category; o.instant = learner.predict({ league: S.league, key: learnKey(it), f, imp: cls ? k => Value.share(k, cls) : null }); if (cls) o.drivers = Value.drivers(learner.of(S.league, learnKey(it)).map(r => ({ p: r.p, f: Value.fold(r.f) })), Value.fold(f)).map(({ k, x, n }) => ({ k, x, n })); }
  if (it.flags.unidentified && it.rarity === 'unique' && !it.uniq) o.candidates = G.items.filter(x => x.s === 'U' && x.b === it.baseRef && x.n !== 'INCOMPLETE').map(itemView);
  return o;
}
async function doSearch(model, own = true) {
  if (!S.league) throw new Error(tr('Choose a league at the top of the main window.'));
  const at = { league: S.league, it: own ? state.item : null, worth: own ? state.worth : null }, s = await trade.search(model, at.league, own ? 'check' : 'search'), key = s.id + at.league; searches.set(key, { ...at, s, model: s.model, rows: [] }); if (searches.size > 30) searches.delete(searches.keys().next().value);
  return fetchMore(key, 0, own);
}
async function fetchMore(key, from, own) {
  const q = searches.get(key); if (!q) throw new Error(tr('Search expired. Search again.'));
  const rows = await trade.listings(q.s, from, 10); q.rows.push(...rows.filter(r => !q.rows.some(x => x.id === r.id)));
  if (q.model.groups) q.model.stats = F.groupStats(q.model);
  // o item, o personagem e a liga de quando a busca começou: outro item pode ter sido aberto enquanto o site respondia
  const it = own && q.league === S.league ? q.it : null;
  learnRows(it, rows);
  const est = estimate(q.rows, q.model, rateOf);
  if (it && from === 0 && q.worth) worth.note(q.worth, q.model.mode, est, q.s, q.model);
  if (it && from === 0 && est) addEval({ name: it.uniq?.n || it.name || it.baseRef, base: it.baseRef, rarity: it.rarity, icon: G.iconUrl(it.uniq || it.info), ex: est.mid, low: est.low, high: est.high, level: est.level, text: it.raw });
  return { key, cut: q.s.cut, total: q.s.total, url: q.s.url, shown: from + rows.length, max: q.s.ids.length, rows: q.rows.map(l => ({ ...l, ex: toEx(l.price, rateOf), sim: similarity(l, q.model), curIcon: l.price && G.iconUrl(G.byTag.get(l.price.currency)), curName: l.price && G.byTag.get(l.price.currency)?.n })), estimate: est, rates: exchange.rates() };
}
/** O que cada atributo acrescenta: repete a busca sem ele e compara os preços. Só quando o usuário pede, uma busca por atributo. */
async function probe(model, mid) {
  const it = state.item, league = S.league, l = Remember.boxes(model).filter(([, b]) => b.on && b.score > 0).sort((a, b) => b[1].score - a[1].score).slice(0, 3), out = []; if (!it || !(mid > 0) || !l.length) return { out, error: '' };
  for (const [key, b] of l) { b.on = false; let m; try { m = structuredClone(model); } finally { b.on = true; } try { const s = await trade.search(m, league, 'check'), rows = await trade.listings(s, 0, 10); if (S.league !== league) break; learnRows(it, rows); const e = estimate(rows, s.model, rateOf); if (e) out.push({ key, ex: e.mid, x: mid / e.mid }); } catch (e) { return { out, error: e.message }; } if (state.item !== it) break; }
  return { out, error: '' };
}
function learnRows(it, rows) { if (!rows.length) return; const k = it ? learnKey(it) : null; for (const l of rows) { const ex = toEx(l.price, rateOf); if (ex && k && !l.gone && ['rare', 'magic', 'unique'].includes(it.rarity)) learner.add({ i: l.id, l: S.league, k, p: ex, t: Date.now(), f: features(l.mods, l.ext, G.idToStat) }); } store.later('aprendizado', () => learner.dump()); }
function addEval(e) { const same = evals.findIndex(x => x.text === e.text && x.league === S.league); if (same >= 0) evals.splice(same, 1); evals.unshift({ ...e, at: Date.now(), league: S.league, rate: exchange.rates()?.divine || null }); evals.length = Math.min(evals.length, 300); store.later('avaliacoes', () => evals); send(homeWin, 'evals', evals); }

// ---------- mercado
const { catOf } = require('../core/marketcat');
function marketList() {
  const seen = new Set(), out = [];
  for (const it of G.items) { if (!it.x || seen.has(it.x[0])) continue; seen.add(it.x[0]); const p = exchange.price(it.x); if (!p) continue; const s = exchange.series(it.x); const last = s.at(-1); const ref = h => { const target = p.newest - h * 3600; const c = s.filter(z => Math.abs(z.h - target) <= 5 * 3600).sort((a, b) => Math.abs(a.h - target) - Math.abs(b.h - target))[0]; return c && c.ex ? p.ex / c.ex - 1 : null; };
    out.push({ ...itemView(it), id: it.x[0], cat: catOf(it), ex: p.ex, traded: p.traded, d1: last ? ref(23) : null, d7: ref(24 * 6.8), spark: spark(s) }); }
  return { rows: out.sort((a, b) => b.ex - a.ex), rates: exchange.rates(), newest: Math.max(0, ...Object.keys(exchange.hours).map(Number)), hours: Object.keys(exchange.hours).length, want: exchange.wanted(S.historyDays).length, busy: !!exchange.busy, error: exchange.error, league: S.league };
}
const spark = s => { const n = 24, step = Math.max(1, s.length / n); return Array.from({ length: Math.min(n, s.length) }, (_, i) => s[Math.floor(i * step)].ex); };
let exTimer = null, exAt = 0;
/** Avisa as telas do preço novo. Durante um download longo, no máximo a cada 3 s. */
function exchangeChanged() { const ms = exchange.busy && Date.now() - exAt < 3e3 ? 3e3 : 400; if (exTimer && ms > 400) return; clearTimeout(exTimer); exTimer = setTimeout(() => { exTimer = null; exAt = Date.now(); stash?.reprice(); ritual?.reprice(); if (panels.expedition?.labels.length) send(homeWin, 'panel', panelView('expedition')); all('market', {}); if (popup.isVisible() && state.model?.exchangeIds) send(popup, 'refresh', payload()); }, 400); }
/** `quiet`: a conferência de 10 em 10 minutos, que só mexe nas telas se veio algo novo. */
const syncMarket = quiet => { if (!S.league) return; const state = () => [Math.max(0, ...Object.keys(exchange.hours).map(Number)), exchange.hours && Object.keys(exchange.hours).length, exchange.error].join(), was = state(); return exchange.sync(S.historyDays).catch(() => {}).then(() => { if (!quiet || state() !== was) exchangeChanged(); }); };

// ---------- leitura de tela
let scanBusy = false, scanSince = 0;
const gameDisplay = () => screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
let lastRead = null;
/** Última leitura da Expedition e do Well of Souls, para as abas do Value Scanner. */
const panels = {};
const panelView = kind => { const p = panels[kind]; return { kind, rates: exchange.rates(), item: state.item && Date.now() - state.at < 10 * 60e3 && ['rare', 'magic'].includes(state.item.rarity) ? state.item.name || state.item.base || '' : null, ...(p ? { ...p, mods: p.mods?.length || 0, labels: mark(p.labels.map(l => (l.x ? { ...l, ex: exchange.price(l.x) ? exchange.price(l.x).ex * l.qty : null } : l))) } : {}) }; };
function setPanel(kind, p) { panels[kind] = { labels: [], ...panels[kind], ...p }; send(homeWin, 'panel', panelView(kind)); }
const mark = labels => { const best = Math.max(0, ...labels.map(l => l.ex || 0)); return labels.map(l => ({ ...l, best: best > 0 && l.ex === best })); };
const shotUrl = img => 'data:image/jpeg;base64,' + (img.getSize().width > 1600 ? img.resize({ width: 1600, quality: 'better' }) : img).toJPEG(85).toString('base64');
/** Acha e recorta o painel. A área que alguém marcou em versões antigas só vale quando ele não aparece. */
function findPanel(kind, full) { const auto = Scan.panel(kind, full), region = auto || S.regions[kind] || null; diag('leitura', kind, auto ? 'painel achado' : region ? 'área marcada' : 'painel não achado'); if (!region) throw new Error(kind === 'well' ? tr('Well of Souls panel not found. Open it with the options revealed and try again.') : tr('Expedition reward list not found. Open it and try again.')); return region; }
/** Lê um print aberto na aba. */
async function readPanel(kind, full) { setPanel(kind, { busy: true, error: '' }); try { const region = findPanel(kind, full), img = cropTo(full, region); setPanel(kind, { url: shotUrl(img), at: Date.now(), labels: [], title: '', mods: null }); const r = await readArea(kind, img, region, null); lastRead = null; setPanel(kind, { ...r, busy: false }); } catch (e) { diag('leitura', kind, e.stack || e); setPanel(kind, { busy: false, error: e.message }); } return true; }
/** Well of Souls: preço do último item conferido com cada opção já lida. */
async function pricePanel() { const p = panels.well; if (!p?.mods?.length || p.busy) return false; setPanel('well', { busy: true, error: '' }); try { const r = await readArea('well', null, null, { mods: p.mods }, labels => { setPanel('well', { labels: [...labels] }); return true; }); setPanel('well', { ...r, busy: false }); } catch (e) { diag('leitura', 'well', e.stack || e); setPanel('well', { busy: false, error: e.message }); } return true; }
const cropTo = (img, r) => { const { width: w, height: h } = img.getSize(); return img.crop({ x: Math.round(r.x * w), y: Math.round(r.y * h), width: Math.max(8, Math.round(r.w * w)), height: Math.max(8, Math.round(r.h * h)) }); };
async function scan(kind, toTab) {
  if (scanBusy) return; const again = lastRead?.kind === kind && scanWin.isVisible() && Date.now() - lastRead.at < 2 * 60e3 ? lastRead : null; lastRead = null; let region = again?.region || { x: 0.3, y: 0.08, w: 0.4, h: 0.05 };
  scanBusy = true; let d = gameDisplay();
  try {
    hidePopup(); if (!again && scanWin.isVisible()) { scanWin.hide(); await new Promise(r => setTimeout(r, 60)); }
    diag('leitura', kind); let img = null; if (!again) {
      if (homeWin.isVisible() && homeWin.isFocused()) { homeWin.hide(); await new Promise(r => setTimeout(r, 300)); } let full = await Scan.capture(d, { x: 0, y: 0, w: 1, h: 1 }); if (kind === 'ritual') { await readRitual(full); return; }
      // o mouse pode estar num monitor e o jogo em outro
      if (!Scan.panel(kind, full)) for (const o of screen.getAllDisplays()) if (o.id !== d.id) { const f = await Scan.capture(o, { x: 0, y: 0, w: 1, h: 1 }); if (Scan.panel(kind, f)) { d = o; full = f; break; } }
      region = findPanel(kind, full);
      img = cropTo(full, region); setPanel(kind, { url: shotUrl(img), at: Date.now(), labels: [], title: '', error: '', mods: null });
    }
    setPanel(kind, { busy: true, error: '' }); if (toTab) showHome(kind); else showScan(d, { kind, region, busy: true, labels: [] });
    let gone = false; const r = await readArea(kind, img, region, again, labels => { setPanel(kind, { labels: [...labels] }); if (toTab) return true; if (!scanWin.isVisible()) { gone = true; return false; } send(scanWin, 'scan', { kind, region, busy: true, labels, rates: exchange.rates() }); return true; });
    const { labels, title } = r; setPanel(kind, { ...r, busy: false }); if (toTab) { lastRead = null; return; }
    if (gone || !scanWin.isVisible()) { lastRead = null; return; } // fechou a leitura: não reabre nem busca mais
    showScan(d, { kind, region, labels: labels.filter(l => !l.miss), title, rates: exchange.rates() }); scanSince = Date.now();
  } catch (e) { diag('leitura', kind, e.stack || e); if (kind !== 'ritual') setPanel(kind, { busy: false, error: e.message }); if (toTab) { showHome(kind); return; } showScan(d, { kind, region, labels: [], title: e.message }); scanSince = Date.now(); } finally { scanBusy = false; }
}
/** webp -> PNG: quem sabe abrir webp é a janela, não o processo principal. */
const decodeWebp = async b => { const u = await homeWin.webContents.executeJavaScript(`new Promise((ok, no) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); ok(c.toDataURL('image/png')); }; i.onerror = () => no(new Error('webp')); i.src = 'data:image/webp;base64,${b.toString('base64')}'; })`); return Buffer.from(u.split(',')[1], 'base64'); };
const makeArt = () => Scan.makeArt(path.join(store.dir, 'icones'), decodeWebp, httpFetch);
/** Ritual: nada por cima do jogo. Captura, abre a aba Ritual e já consulta os itens que só têm preço no site. */
async function readRitual(img, loose) {
  showHome('ritual'); send(homeWin, 'ritual', { busy: true }); try { const v = await ritual.ritual(img, { spot: S.ritualSpot, loose }); if (!loose) { S.ritualSpot = ritual.spot; saveSettings(); } send(homeWin, 'ritual', v); ritual.market(true, 'missing'); send(homeWin, 'ritualRows', ritual.view()); return v; } catch (e) { diag('ritual', e.stack || e); send(homeWin, 'ritual', { error: e.message }); return null; }
}
/** Lê uma área e devolve as etiquetas. `img`: a área recortada. */
async function readArea(kind, img, region, again, step) {
  const labels = []; let title = '', ask = false, read = null;
  if (kind === 'expedition') {
    const rows = await Scan.readRewards(img, region?.bars); for (const r of rows) { if (!r.item) { const w = r.text.split(/\s+/), ok = s => /^[("']?[a-zà-ú]{3}/i.test(s), t = w.slice(Math.max(0, w.findIndex(ok)), w.findLastIndex(s => ok(s) || /^\d+\)$/.test(s)) + 1).join(' '); labels.push({ box: r.box, miss: true, text: /[a-z]{3}/i.test(t) ? t : tr('Line that couldn’t be read'), ex: null, qty: 1 }); continue; } const p = r.item.x && exchange.price(r.item.x); labels.push({ box: r.box, text: r.item.n, p: r.item.p, x: r.item.x || null, icon: r.item.icon || G.iconUrl(r.item), c: r.item.c, unsure: !r.sure, ex: p ? p.ex * r.qty : null, qty: r.qty }); } title = rows.some(r => r.item) ? '' : tr('No rewards recognized in that area.');
  } else {
    const mods = again ? again.mods : (await Scan.readMods(img)).slice(0, 4); read = mods; if (!mods.length) title = tr('No modifiers recognized in that area.');
    const fresh = state.item && Date.now() - state.at < 10 * 60e3 && ['rare', 'magic'].includes(state.item.rarity) ? state : null;
    if (mods.length && !fresh) title = tr('Price check the item first (Ctrl+D) to see its price with each option.');
    if (mods.length && fresh && !again) { ask = true; lastRead = { kind, mods, region, at: Date.now() }; title = tr('Press {0} again to look up prices. Uses {1} searches.', S.keys.well || tr('the hotkey'), mods.length); }
    // a mesma seleção da busca rápida, mesmo que a última consulta tenha sido a mais barata ou a exata
    const own = fresh && (['quick', 'broad'].includes(fresh.model.mode) ? fresh.model : Remember.build(fresh.item, 'quick', S));
    for (const o of mods) {
      const lab = { box: o.box, text: o.text, ex: null, note: fresh && !again ? '?' : undefined }; labels.push(lab); if (!fresh || !again) continue;
      const fs = o.mods.map(m => { const st = m.st, ids = [...new Set([...(st.t.desecrated || []), ...(st.t.explicit || [])])], f = F.rollFilter({ ref: st.r, ids, value: m.value, negate: m.negate, option: m.option, type: 'desecrated', text: o.text }, 20); f.on = true; f.score = 99; return f; }); // nota alta: se o site achar a busca grande, a opção é a última a sair
      try { const r = await trade.search({ ...own, useBase: false, stats: [...own.stats, ...fs] }, S.league, 'well'); const rows = await trade.listings(r, 0, 10); const e = estimate(rows, own, rateOf); lab.ex = e?.mid ?? null; lab.note = e ? tr('{0} listings', r.total) : tr('no similar listings'); } catch (e) { lab.note = e.message; if (e.code === 'RATE') { title = e.message; break; } }
      if (step?.(labels) === false) break;
    }
  }
  const best = Math.max(...labels.map(l => l.ex || 0)); labels.forEach(l => { l.best = best > 0 && l.ex === best; }); diag('leitura', kind, labels.length, 'etiquetas', title);
  return { labels, title, ask, mods: read };
}
function showScan(d, data) { scanWin.setBounds(d.bounds); send(scanWin, 'scan', data); if (!scanWin.isVisible()) scanWin.showInactive(); scanSince = Date.now(); syncEsc(); }

// ---------- trades
function onLog(e) { if (e.type !== 'trade') return; trades.unshift({ id: Date.now() + '' + Math.random(), ...e, ts: Date.now() }); trades.length = Math.min(trades.length, 100); all('trades', trades); syncTrades(true); }
const openTrades = () => trades.filter(t => !t.out && !t.done && Date.now() - t.ts < (S.tradeMins || 5) * 60e3).slice(0, 3);
// ---------- avisos de item novo
let alerts, alCards = [];
/** Item novo numa busca que o usuário mandou acompanhar: notificação do Windows e, com o jogo em foco (que esconde notificações), um cartão pequeno. */
function onAlert(a, rows, n) {
  const l = rows[0], p = l.price ? `${l.price.amount} ${{ exalted: 'ex', divine: 'div' }[l.price.currency] || l.price.currency}` : '', name = [l.name, l.type].filter(Boolean).join(', '); diag('aviso', a.label, n, 'novos');
  if (Notification.isSupported()) { const t = new Notification({ title: n > 1 ? tr('{0} new items: {1}', n, a.label) : tr('New item: {0}', a.label), body: [name, p, l.seller?.split('#')[0]].filter(Boolean).join('\n'), silent: !S.alertSound }); t.on('click', () => openAlert(a.id)); notes.add(t); t.on('close', () => notes.delete(t)); t.show(); }
  if (S.alertCards && gameActive) { alCards = [{ alert: 1, id: l.id, of: a.id, item: name, price: p, label: n > 1 ? tr('{0}, and {1} more', a.label, n - 1) : a.label, icon: l.card?.icon, url: a.url, whisper: l.whisper, ts: Date.now() }, ...alCards.filter(c => c.of !== a.id)].slice(0, 2); if (S.alertSound) shell.beep(); syncTrades(true); setTimeout(() => syncTrades(), 31e3); }
}
const notes = new Set(); const openAlert = id => { showHome(); send(homeWin, 'alertOpen', id); };
const alView = d => { const rates = exchange.rates(); return { ...d, list: d.list.map(a => ({ ...a, rates, hits: a.hits.map(l => ({ ...l, ex: toEx(l.price, rateOf), curIcon: l.price && G.iconUrl(G.byTag.get(l.price.currency)), curName: l.price && G.byTag.get(l.price.currency)?.n })) })) }; };
function syncTrades(fresh) {
  alCards = alCards.filter(c => Date.now() - c.ts < 30e3); const o = [...alCards, ...(S.tradeCards ? openTrades() : [])], want = o.length && (gameActive || tradeWin.isFocused());
  if (want) { if (fresh || !tradeWin.isVisible()) { const b = gameDisplay().workArea; tradeWin.setBounds({ x: b.x + 16, y: Math.round(b.y + b.height * 0.32), width: Math.round(340 * zoom()), height: Math.round((24 + o.length * 132) * zoom()) }); send(tradeWin, 'cards', o); if (!tradeWin.isVisible()) tradeWin.showInactive(); } } else if (tradeWin.isVisible()) tradeWin.hide();
}
/** Um clique = uma mensagem ou comando no chat. */
let lastCmd = 0;
async function chat(text) {
  if (!win32) return false; if (Date.now() - lastCmd < 400) return false; lastCmd = Date.now(); if (!focusGame()) throw new Error(tr('Path of Exile 2 isn\'t open.'));
  const old = await readClip(); await new Promise(r => setTimeout(r, 90)); if (win32.foregroundTitle() !== GAME) throw new Error(tr('Couldn\'t focus the game.'));
  await writeClip(text.replace(/[\r\n]+/g, ' ')); await win32.enter(); await new Promise(r => setTimeout(r, 40)); await win32.paste(); await new Promise(r => setTimeout(r, 40)); await win32.enter(); setTimeout(() => (old ? writeClip(old) : clipboard.clear()), 250); return true;
}

/** Aba Regex: um clique abre a busca do jogo (Ctrl+F) e cola o texto nela. O que estava na área de transferência volta depois. */
async function pasteSearch(text) {
  if (Date.now() - lastCmd < 400) return false; lastCmd = Date.now(); if (!focusGame()) throw new Error(tr('Path of Exile 2 isn\'t open.')); homeWin.hide();
  const old = await readClip(); await new Promise(r => setTimeout(r, 150)); if (win32.foregroundTitle() !== GAME) { showHome('regex'); throw new Error(tr('Couldn\'t focus the game.')); }
  await writeClip(text); await win32.find(); await new Promise(r => setTimeout(r, 90)); await win32.paste(); setTimeout(() => (old ? writeClip(old) : clipboard.clear()), 300); return true;
}
const rxText = t => String(t || '').replace(/[\r\n]+/g, ' ').slice(0, 2000);
/** Aba Regex: escolhas de cada categoria e buscas salvas ficam em regex.json. */
let filterCtl;
/** Criada no primeiro uso: a base tem meio megabyte e só interessa a quem abre a aba Filter. */
const filterTab = () => (filterCtl ??= new (require('./filterctl').FilterCtl)({ dir: store.dir, docs: () => app.getPath('documents'), read: k => store.read(k), write: (k, d) => store.write(k, d), price: x => exchange.price(x), rates: () => exchange.rates(), parse: parseItem, fetch: (u, o) => httpFetch(u, { ...o, credentials: 'omit' }), send: d => send(homeWin, 'filter', d), show: d => shell.openPath(d), pick: async o => (await dialog.showOpenDialog(homeWin, o)).filePaths[0] || null, ask: async m => (await dialog.showMessageBox(homeWin, { type: 'question', message: m, buttons: [tr('Replace'), tr('Cancel')], defaultId: 1, cancelId: 1 })).response === 0 }));
async function regexOp(op, a) {
  const Regex = require('../core/regex'), d = store.read('regex', null) || {}, put = p => store.write('regex', Object.assign(d, p));
  if (op === 'open') return { st: d.st || {}, saved: d.saved || [], cat: Regex.CATS.includes(d.cat) ? d.cat : 'way', lang: d.lang || S.language };
  if (op === 'view') return Regex.view(a.cat, a.lang);
  if (op === 'build') { const { cat, lang, ...st } = a; if (!Regex.CATS.includes(cat)) return null; put({ cat, lang, st: { ...d.st, [cat]: st } }); return Regex.build(a); }
  if (op === 'save') { const x = { id: Date.now().toString(36), name: String(a.name).trim().slice(0, 40), cat: a.cat, lang: a.lang, st: a.st, text: Regex.build({ ...a.st, cat: a.cat, lang: a.lang }).text }; put({ saved: [...(d.saved || []).filter(y => y.name !== x.name), x].slice(-60) }); return d.saved; }
  if (op === 'drop') { put({ saved: (d.saved || []).filter(x => x.id !== a) }); return d.saved; }
  if (op === 'copy') { await writeClip(rxText(a)); return true; }
  if (op === 'use') { const t = rxText(a); if (t.length > Regex.MAX) throw new Error(tr('Too long: the game accepts up to {0} characters. Remove some options or split it into two searches.', Regex.MAX)); return pasteSearch(t); }
  return null;
}

// ---------- idioma
function applyLang() { setLang(S.language); for (const [w, f] of [[homeWin, 'home.html'], [popup, 'popup.html'], [scanWin, 'scan.html'], [tradeWin, 'trades.html']]) if (w && !w.isDestroyed()) w.loadFile(path.join(UI, f), { query: { lang: S.language, tab: '' } }); makeTray(); }
function makeTray() { if (!tray) { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'data', 'tray.png')).resize({ width: 16, height: 16 })); tray.setToolTip('Vários Caras Tools'); tray.on('click', () => showHome()); } tray.setContextMenu(Menu.buildFromTemplate([{ label: tr('Open Vários Caras Tools'), click: () => showHome() }, { label: tr('App settings'), click: () => showHome('app') }, { type: 'separator' }, { label: tr('Quit'), click: () => app.quit() }])); }

// ---------- stash por imagem
let stash, profit, craft, updater, cleanup, uninst;
/** Temple Builder: captura a tela inteira do jogo e manda para o planejador, que acha o tabuleiro, as cartas da esquerda e os medalhões da direita. */
async function captureTemple() {
  try { hidePopup(); hideScan(); if (homeWin.isVisible() && homeWin.isFocused()) { homeWin.hide(); await new Promise(r => setTimeout(r, 300)); } else await new Promise(r => setTimeout(r, 40)); const png = (await Scan.capture(gameDisplay(), { x: 0, y: 0, w: 1, h: 1 })).toPNG(); showHome('temple'); send(homeWin, 'templeShot', { png }); } catch (e) { diag('temple', e.message); showHome('temple'); send(homeWin, 'templeShot', { error: e.message }); }
}
async function captureStash() {
  try { hidePopup(); hideScan(); await new Promise(r => setTimeout(r, 40)); const d = gameDisplay(); const img = await Scan.capture(d, { x: 0, y: 0, w: 1, h: 1 }); showHome('stash'); send(homeWin, 'stashShot', { busy: true }); send(homeWin, 'stashShot', await stash.load(img, true)); } catch (e) { diag('stash', e.message); showHome('stash'); send(homeWin, 'stashShot', { error: e.message }); }
}
async function openStash(kind, data) {
  if (kind === 'screen') { homeWin.hide(); await new Promise(r => setTimeout(r, 350)); try { return await stash.load(await Scan.capture(gameDisplay(), { x: 0, y: 0, w: 1, h: 1 }), true); } finally { showHome('stash'); } }
  let img; if (kind === 'file') { const r = await dialog.showOpenDialog(homeWin, { filters: [{ name: 'PNG, JPG', extensions: ['png', 'jpg', 'jpeg'] }], properties: ['openFile'] }); if (!r.filePaths[0]) return null; img = nativeImage.createFromPath(r.filePaths[0]); } else img = nativeImage.createFromBuffer(Buffer.from(data));
  if (img.isEmpty()) throw new Error(tr("Couldn't open that image. Use PNG or JPG.")); return stash.load(img, false);
}
/** Preço de mercado de um item: anúncios (únicos) ou ofertas de jogadores (itens empilháveis). */
/** Cola uma vez o que o usuário copiou: código do Path of Building ou o nome da conta de quem é a última build. */
async function pasteBuild() { const { codes, whoIs } = require('../core/builds'), t = (await readClip()).slice(0, 5e6); if (codes(t).length) return profit.buildsOp('add', t); if (t.length < 400 && whoIs(t)) return profit.buildsOp('who', t); throw new Error(tr('No build code copied. Copy one on poe.ninja, then press the button.')); }
/** Procura um item pelo nome. Alguns únicos só existem corrompidos: sem nenhum resultado, tenta de novo com eles. */
async function findNamed(it, why, league = S.league) { const u = it.s === 'U' && Suggest.uniqueOf(it), m = F.byName(u ? { ...u.it, many: u.many } : it, S.listing); let s = await trade.search(m, league, why); if (!s.total && m.misc.corrupted === false) { m.misc = {}; s = await trade.search(m, league, why); } return { m, s }; }
async function marketPrice(it) {
  const lg = S.league;
  if (it.s !== 'U' && it.t) { const r = await trade.bulk(it.t, it.t === 'exalted' ? ['divine', 'chaos'] : it.t === 'divine' ? ['exalted', 'chaos'] : ['exalted', 'divine', 'chaos'], lg, 'stash'); const v = r.rows.map(x => toEx({ amount: x.unit, currency: x.currency }, rateOf)).filter(Boolean).sort((a, b) => a - b); while (v.length > 4 && v[0] < v[2] * 0.4) v.shift(); return { ex: v.length ? v[Math.min(2, v.length - 1)] : null, total: r.total }; }
  const { m, s } = await findNamed(it, 'stash', lg), rows = await trade.listings(s, 0, 10), e = estimate(rows, m, rateOf); if (it.s === 'U') { const k = Sales.key(it); try { await sales.check(lg, k, rows.filter(l => !l.gone).map(l => l.id), ids => trade.listings({ id: s.id, ids, why: 'stash' }, 0, 10)); } catch (x) { if (x.code !== 'RATE') diag('vendidos', x.message); } sales.note(lg, k, rows); } const low = Math.min(...rows.filter(l => !l.gone).map(l => toEx(l.price, rateOf)).filter(Boolean)); return { ex: e?.mid ?? null, total: s.total, low: isFinite(low) ? low : null, url: s.url };
}

// ---------- atlas
const dropPrices = new Map();
function nodeView(n) {
  return { id: n.id, name: n.name, group: n.group, boss: n.boss, how: n.how, note: n.note || '', common: !!n.common, rates: exchange.rates(), drops: Atlas.loot(n).map(d => { const c = dropPrices.get(S.league + d.name), live = c && Date.now() - c.at < 30 * 60e3 ? c : null; return { name: d.name, pt: d.item?.p, sure: d.sure, always: d.always, icon: G.iconUrl(d.item), unique: d.item?.s === 'U', base: d.item?.b, c: d.item?.c || (d.item?.b && G.find(d.item.b, 'I')?.c), ex: d.item?.x ? exchange.price(d.item.x)?.ex ?? null : live?.ex ?? null, checked: !!live || !!d.item?.x, total: live?.total, canSearch: !!d.item && !d.item.x }; }) };
}
async function priceDrop(id, name) {
  const d = Atlas.loot(Atlas.byId.get(id)).find(x => x.name === name); if (!d?.item) throw new Error(tr('No search data for this item.'));
  const lg = S.league, { m, s } = await findNamed(d.item, 'atlas', lg), e = estimate(await trade.listings(s, 0, 10), m, rateOf); dropPrices.set(lg + name, { at: Date.now(), ex: e?.mid ?? null, total: s.total }); return nodeView(Atlas.byId.get(id));
}
let nodeBusy = false;
async function scanNode() {
  if (nodeBusy) return; nodeBusy = true;
  try {
    hidePopup(); hideScan(); const c = screen.getCursorScreenPoint(), d = screen.getDisplayNearestPoint(c), w = 0.46, hh = 0.62; const x = Math.max(0, Math.min(1 - w, (c.x - d.bounds.x) / d.bounds.width - w / 2)), y = Math.max(0, Math.min(1 - hh, (c.y - d.bounds.y) / d.bounds.height - hh / 2));
    const img = await Scan.capture(d, { x, y, w, h: hh }); showPopup(); send(popup, 'node', { busy: true }); const n = Atlas.matchNode(await Scan.readAround(img)); diag('atlas', n ? n.name : 'node não reconhecida'); send(popup, 'node', { node: n && nodeView(n) });
  } catch (e) { diag('atlas', e.stack || e); showPopup(); send(popup, 'node', { error: e.message }); } finally { nodeBusy = false; }
}

// ---------- limpeza
function makeCleanup(Kind = Cleanup) { const env = process.env, p = n => app.getPath(n), roaming = p('appData'), home = p('home'), low = path.join(home, 'AppData', 'LocalLow'); return new Kind({ hide: ['varioscarastools'], dirs: { home, windows: env.SystemRoot || 'C:\\Windows', files: env.ProgramW6432 || env.ProgramFiles, files86: env['ProgramFiles(x86)'], common: env.CommonProgramW6432 || env.CommonProgramFiles, common86: env['CommonProgramFiles(x86)'], programdata: env.ProgramData, pub: env.PUBLIC && path.join(env.PUBLIC, 'Desktop'), local: process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), roaming, low, documents: p('documents'), saved: path.join(home, 'Saved Games'), desktop: p('desktop'), menu: path.join(roaming, 'Microsoft', 'Windows', 'Start Menu') }, backups: path.join(p('userData'), 'copias-registro'), shortcut: f => shell.readShortcutLink(f).target, trash: f => shell.trashItem(f), diag }); }
/** Aba Uninstall: listar, abrir o desinstalador do programa, procurar o que ficou e apagar os escolhidos (com confirmação). */
async function uninstOp(op, a) {
  if (process.platform !== 'win32' && !uninst) throw new Error(tr('Cleanup only works on Windows.')); uninst ||= makeCleanup(Uninstaller);
  const run = async f => { try { return await f(); } catch (e) { if (e.message === 'busy') throw new Error(tr('A scan is already running.')); diag('desinstalar', e.stack || e); throw new Error(e.message === 'gone' ? tr('This program is no longer on the list. Refresh it.') : tr('Couldn’t read the list of installed programs. Try again.')); } };
  const ask = async (yes, message, detail) => (await dialog.showMessageBox(homeWin, { type: 'warning', buttons: [tr('Cancel'), yes], defaultId: 0, cancelId: 0, noLink: true, title: tr('Uninstall'), message, detail })).response === 1;
  if (op === 'list') return run(() => uninst.apps());
  if (op === 'start') { const x = uninst.all?.find(q => q.key === a); if (!x) throw new Error(tr('This program is no longer on the list. Refresh it.')); if (!(await ask(tr('Uninstall'), tr('Uninstall {0}?', x.name), [require('../core/uninstall').shared(x) ? tr('Other programs may need this.') : '', tr('Its own uninstaller opens first. After that, you choose which leftovers to delete.')].filter(Boolean).join('\n\n')))) return null; return run(() => uninst.start(a)); }
  if (op === 'present') return uninst.present();
  if (op === 'force') return uninst.app ? ask(tr('Continue'), tr('Remove {0} without its uninstaller?', uninst.app.name), tr('Use this only if the uninstaller doesn’t work. Close the program first. You still choose what to delete on the next screen.')) : false;
  if (op === 'scan') return run(() => uninst.scan());
  if (op === 'open') { const f = uninst.pathOf(a); if (f) shell.showItemInFolder(f); return !!f; }
  if (op === 'backup') { const e = await shell.openPath(uninst.backups); if (e) throw new Error(e); return true; }
  if (op === 'run') {
    const forever = a?.forever === true, ids = Array.isArray(a?.ids) ? a.ids.filter(x => typeof x === 'string') : [], l = (uninst.last?.items || []).filter(i => ids.includes(i.id)); if (!l.length) return null; const may = l.filter(i => i.group === 'maybe'), more = may.length - 8;
    const ok = await ask(forever ? tr('Delete permanently') : tr('Delete'), tr('Delete {0} items?', l.length), [may.length ? tr('These may be shared with other programs or have files you want:') + '\n' + may.slice(0, 8).map(i => '• ' + (i.path || i.key)).join('\n') + (more > 0 ? '\n' + tr('and {0} more', more) : '') : '', forever ? tr('Everything selected is deleted permanently and can’t be restored, except registry entries, which are backed up first.') : tr('Files go to the Recycle Bin. Registry entries are backed up first.'), tr('Windows may ask for administrator permission.')].filter(Boolean).join('\n\n'));
    return ok ? run(() => uninst.clean(l.map(i => i.id), forever)) : null;
  }
  return null;
}
/** Aba Cleanup: procurar, apagar os escolhidos (com confirmação), mostrar na pasta e abrir as cópias do registro. */
async function cleanOp(op, a) {
  if (process.platform !== 'win32') throw new Error(tr('Cleanup only works on Windows.')); cleanup ||= makeCleanup(); const run = async f => { try { return await f(); } catch (e) { if (e.message === 'busy') throw new Error(tr('A scan is already running.')); diag('limpeza', e.stack || e); throw new Error(tr('Couldn’t read the list of installed programs. Try again.')); } };
  if (op === 'scan') return run(() => cleanup.scan());
  if (op === 'open') { const f = cleanup.pathOf(a); if (f) shell.showItemInFolder(f); return !!f; }
  if (op === 'backup') { const e = await shell.openPath(cleanup.backups); if (e) throw new Error(e); return true; }
  if (op === 'run') {
    const forever = a?.forever === true, ids = Array.isArray(a?.ids) ? a.ids.filter(x => typeof x === 'string') : [], l = (cleanup.last?.items || []).filter(i => ids.includes(i.id)); if (!l.length) return null; const saves = l.filter(i => i.group === 'saves').length, unk = l.filter(i => i.group === 'unknown'), more = unk.length - 8;
    const r = await dialog.showMessageBox(homeWin, { type: 'warning', buttons: [tr('Cancel'), forever ? tr('Delete permanently') : tr('Delete')], defaultId: 0, cancelId: 0, noLink: true, title: tr('Cleanup'), message: tr('Delete {0} items?', l.length), detail: [saves ? tr('{0} of them may have saves or settings.', saves) : '', unk.length ? tr('The app doesn’t know what these belong to. If an installed program uses one, it may lose its settings or stop working:') + '\n' + unk.slice(0, 8).map(i => '• ' + i.name + (i.used ? ' (' + tr('still used by {0}', i.used) + ')' : '')).join('\n') + (more > 0 ? '\n' + tr('and {0} more', more) : '') : '', l.some(i => i.group === 'cache') ? tr('Temporary files and caches are deleted permanently. Files in use are kept.') : '', l.some(i => i.group !== 'cache') ? (forever ? tr('Everything selected is deleted permanently and can’t be restored, except registry entries, which are backed up first.') : tr('Files go to the Recycle Bin. Registry entries are backed up first.')) : ''].filter(Boolean).join('\n\n') });
    return r.response === 1 ? run(() => cleanup.clean(l.map(i => i.id), forever)) : null;
  }
  return null;
}

// ---------- IPC
const fullLimit = () => { for (const k in trade.lim) trade.lim[k].full = !!S.fullLimit; };
const h = (ch, fn) => ipcMain.handle(ch, async (_e, ...a) => { try { return { ok: await fn(...a) }; } catch (e) { if (e?.code !== 'RATE') diag('erro', ch, e?.stack || e); return { err: e?.name === 'TimeoutError' ? tr('The site took too long to answer.') : /net::ERR|fetch failed/i.test(e?.message) ? tr('Can\'t reach the site.') : e?.message || (typeof e === 'string' && e.slice(0, 200)) || tr('Unexpected error'), code: e?.code }; } });
const OPEN = ['https://www.twitch.tv/Jestra1220', 'https://docs.google.com/spreadsheets/d/16YU8mSS7TdLPdmOunVjiPn_NrKVGfcnMkuMQDy8jgZA/', 'https://poe.ninja/poe2/', 'https://images.findagrave.com/photos/2007/185/16721994_118375877259.jpg', 'https://www.pathofexile.com/', 'https://poe2db.tw/', 'https://www.poe2wiki.net/', 'https://beta.craftofexile.com/'];
function ipc() {
  h('poe', startPoe);
  h('init', () => ({ poe: poeOn, seen: homeWin.isVisible() && !homeWin.isMinimized(), settings: S, share: !!share.url, online: online.n, leagues, evals, bookmarks, trades, keyErrors, version: app.getVersion(), windows: !!win32, icons: Scan.iconState(path.join(store.dir, 'icones')), learned: learner.rows.length, logGuess: log.path, logOk: !!log.timer }));
  h('settings', async patch => {
    const before = S; S = { ...S }; for (const k of Object.keys(patch)) if (k in DEFAULTS) S[k] = patch[k]; saveSettings(); if ('fullLimit' in patch) { fullLimit(); send(homeWin, 'use'); }
    if (patch.language && patch.language !== before.language) setTimeout(applyLang, 50);
    if (patch.uiScale) applyZoom(); if ('online' in patch) online.set(S.online); if ('shareLive' in patch && S.shareLive !== before.shareLive) share.quiet();
    if (patch.keys) { const o = { ...before.keys }; for (const k of Object.values(o)) try { globalShortcut.unregister(k); } catch { /* inválido */ } keysOn = false; setKeys(gameActive); }
    if (patch.league !== undefined && patch.league !== before.league) { stash.reprice(true); ritual.reprice(true); exchange.setLeague(S.league); if (panels.well?.labels.length) { panels.well.labels = panels.well.labels.map(l => ({ ...l, ex: null, note: '', best: false })); send(homeWin, 'panel', panelView('well')); } exchangeChanged(); all('market', {}); syncMarket(); } if (patch.historyDays) syncMarket(); if (patch.priceBy) { stash.reprice(); ritual.reprice(); }
    if ('startup' in patch && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!S.startup, args: ['--hidden'], path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath });
    if ('logPath' in patch || 'logOn' in patch) { if (S.logOn && poeOn) log.start(S.logPath); else log.stop(); } all('settings', S); return { settings: S, logOk: !!log.timer };
  });
  h('leagues', loadLeagues);
  h('testKeys', keys => { const bad = {}; const used = {}; for (const [a, k] of Object.entries(keys)) { if (!k) continue; if (used[k]) { bad[a] = tr('already used'); continue; } used[k] = 1; if (Object.values(S.keys).includes(k) && keysOn) continue; try { if (globalShortcut.register(k, () => {})) globalShortcut.unregister(k); else bad[a] = tr('in use by another program'); } catch { bad[a] = tr('invalid'); } } return bad; });
  h('paste', (text, mode) => { const ok = openItem(text, mode); if (!ok) throw new Error(tr('Paste the text of an item copied in game with Ctrl+C.')); pinned = true; showPopup(); send(popup, 'pinned', true); return true; });
  h('remodel', (mode, from, reset) => { if (!state.item) return null; const ls = state.model?.listing; if (reset) { S.memo = Remember.forget(state.item, S); saveSettings(); } state.model = Remember.build(state.item, mode, S); if (from && !reset) Remember.carry(state.item, from, state.model, S); if (ls) state.model.listing = ls; state.at = Date.now(); return payload(); });
  h('search', (model, own) => { if (own && state.item) { state.model = model; state.at = Date.now(); const memo = Remember.learn(state.item, model, S); if (memo) S.memo = memo; if (S.remember && model.listing && model.listing !== S.listing) { S.listing = model.listing; all('settings', S); } if (memo || S.remember) saveSettings(); } return doSearch(model, own); });
  h('probe', (model, mid) => probe(model, mid));
  h('more', (key, from, own) => fetchMore(key, from, own));
  h('bulk', async tag => { const r = await trade.bulk(tag, tag === 'exalted' ? ['divine', 'chaos'] : tag === 'divine' ? ['exalted', 'chaos'] : ['exalted', 'divine', 'chaos'], S.league, 'offers'); return { ...r, rows: r.rows.map(x => ({ ...x, ex: toEx({ amount: x.unit, currency: x.currency }, rateOf), icon: G.iconUrl(G.byTag.get(x.currency)) })).sort((a, b) => (a.ex ?? 1e9) - (b.ex ?? 1e9)).slice(0, 20) }; });
  // Combinações de runas dos Vestígios: a média, pela quantidade, das 3 últimas horas em que cada recompensa foi trocada no câmbio.
  h('remnants', () => { const at = new Map(), v = x => { if (!x) return null; if (!at.has(x[0])) at.set(x[0], exchange.recent(x)); return at.get(x[0]); }; return { runes: Runeshapes.runes, rates: exchange.rates(), newest: Math.max(0, ...Object.keys(exchange.hours).map(Number)), rows: Runeshapes.combos().map(({ it, x, ...c }) => { const p = v(x); return { ...c, ex: p ? p.ex * c.qty : null, div: p ? p.div * c.qty : null, n: c.n, hours: p?.n || 0, late: p?.late || 0, wide: !!p?.wide }; }) }; });
  h('market', marketList); h('syncMarket', async () => { const top = () => Math.max(0, ...Object.keys(exchange.hours).map(Number)), was = top(); exchange.error = null; await syncMarket(); return { fresh: top() > was, newest: top(), error: exchange.error || null }; });
  // Preços de equipamentos: um arquivo pronto por liga, atualizado de hora em hora no repositório do app. Só é baixado com a aba aberta, no máximo a cada 30 min.
  h('swingGear', async force => {
    const l = S.league, k = 'equip-' + slug(l), old = store.read(k); let f = old, error = null;
    if (force || !old || old.league !== l || Date.now() - old.got > 30 * 6e4) {
      try { const r = await httpFetch(`https://raw.githubusercontent.com/larp-sahur/varios-caras-tools/data/${slug(l)}.json`, { credentials: 'omit' }); if (r.status === 404) throw new Error(tr('no equipment prices for this league yet')); if (!r.ok) throw new Error('HTTP ' + r.status); const d = await r.json(); if (d.v !== 1 || d.league !== l || !d.items?.length) throw new Error(tr('no equipment prices for this league yet')); f = { ...d, got: Date.now() }; store.write(k, f); } catch (e) { error = e.message; if (old?.league !== l) f = null; }
    }
    if (f && Date.now() - f.at > 3 * 864e5) { f = null; error = tr('the equipment prices are more than three days old'); }
    return { rows: f ? gear(f, exchange.rates()).map(r => { const it = (G.byName.en.get(r.name) || []).filter(i => i.s === 'U').sort((a, b) => (b.b === r.base) - (a.b === r.base))[0] || G.find(r.name, 'I') || G.find(r.base, 'I'); return { ...itemView(it), ...r, n: r.name, uniq: /^Unique/.test(r.cat), ...(it ? {} : { icon: /^https:\/\/web\.poecdn\.com\//.test(r.art) ? r.art : null, c: G.find((r.base || '').replace(/^Rune(master|forg)ed /, ''), 'I')?.c }) }; }) : [], at: f?.at || null, rates: exchange.rates() || (f?.rates ? { divine: f.rates.exalted, chaos: f.rates.chaos ? f.rates.exalted / f.rates.chaos : null, exalted: 1 } : null), error };
  });
  h('swings', () => { const seen = new Set(), l = []; for (const it of G.items) if (it.x && !seen.has(it.x[0])) { seen.add(it.x[0]); l.push({ id: it.x[0], ids: it.x, item: it }); } return { rows: swings(l, exchange).map(({ item, ...r }) => ({ ...r, ...itemView(item), id: r.id, cat: catOf(item) })), rates: exchange.rates(), newest: Math.max(0, ...Object.keys(exchange.hours).map(Number)), busy: !!exchange.busy, error: exchange.error }; });
  h('series', id => { const it = G.byExchange.get(id); return it && { item: itemView(it), price: exchange.price(it.x), band: exchange.band(it.x), series: exchange.series(it.x), rates: exchange.rates() }; });
  h('seriesOf', k => { const it = G.items[k]; return it?.x ? { price: exchange.price(it.x) } : null; });
  h('findItems', q => Suggest.suggest(String(q)).map(({ it, bases, many }) => ({ ...itemView(it), k: G.items.indexOf(it), kind: it.s, base: it.b, bases, many, cat: it.c })));
  h('findStats', q => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (q.length < 3) return []; const r = []; for (const st of G.stats) { const t = [st.r, st.p?.[0]?.s || ''].map(x => x.toLowerCase()); if (t.some(x => w.every(y => x.includes(y)))) r.push(st); } return r.sort((a, b) => (b.t.pseudo ? 1 : 0) - (a.t.pseudo ? 1 : 0) || a.r.length - b.r.length).slice(0, 14).map(st => ({ ref: st.r, pt: st.p?.[0]?.s, opts: st.opt ? st.m.slice(0, 400).map(m => ({ s: m.s, v: m.v })) : null, types: Object.fromEntries(Object.entries(st.t)), inv: !!st.inv })); });
  h('statList', async () => { const T = require('../core/tradestats'), c = store.read('atributos'); let l = c?.list; if (!c || Date.now() - c.at > 864e5) try { l = await trade.stats(); store.write('atributos', { at: Date.now(), list: l }); } catch (e) { diag('atributos', e.message); } return T.pack(l || T.fallback()); });
  h('filters', async () => { const c = store.read('filtros'); if (c && Date.now() - c.at < 864e5) return c.list; try { const list = await trade.filters(); store.write('filtros', { at: Date.now(), list }); return list; } catch { return c?.list || require('../core/tradefilters'); } });
  h('bookmark', (op, x) => { if (op === 'add') bookmarks.unshift({ id: Date.now() + '', ...x, league: S.league }); else if (op === 'del') bookmarks = bookmarks.filter(b => b.id !== x); store.write('favoritos', bookmarks); return bookmarks; });
  h('clearEvals', () => { evals = []; store.write('avaliacoes', evals); return evals; });
  h('forget', () => { learner = new Learner(); store.write('aprendizado', learner.dump()); return 0; });
  h('alerts', () => alView(alerts.view())); h('alertAdd', o => { if (!S.league) throw new Error(tr('Choose a league at the top of the main window.')); const id = alerts.add(o || {}); return { id, d: alView(alerts.view()) }; }); h('alertOp', (id, op, v) => alView(alerts.op(id, op, v)));
  h('alertCard', (id, op) => { const c = alCards.find(x => x.id === id); if (!c) return false; if (op === 'copy') clipboard.writeText(c.whisper || ''); if (op === 'site' && c.url) shell.openExternal(c.url); if (op === 'open') openAlert(c.of); alCards = alCards.filter(x => x !== c); syncTrades(true); return true; });
  h('chars', () => chars.list()); h('char', id => chars.one(id)); h('charName', (id, n) => chars.rename(id, n)); h('charFav', (id, v) => chars.fav(id, v)); h('charDrop', id => chars.drop(id)); h('charUpdate', async (id, force) => { const x = await readClip(), r = await chars.update(id, x, !!force); if (r.main) try { const s = (await charDps(r.id)).l.find(s => (s.gem || s.n) === r.main.n); if (s) r.list = await charMain(r.id, `${s.g}:${s.k}`); } catch (e) { diag('principal', e.message); } return { ...r, link: r.why === 'none' && /poe\.ninja/.test(x) }; }); h('charSimilar', (id, i) => chars.similar(id, i)); h('charAdd', async t => { const x = typeof t === 'string' ? t : await readClip(); if (x.length < 600) { const p = chars.page(x); if (p) return p; } const r = await chars.add(x); return { ...r, link: !r.n && !r.bad && /poe\.ninja/.test(x) }; });
  h('worth', (op, id, set, sp, again) => (op === 'stop' ? (worth.stop(), worth.view(id, set, sp)) : op === 'quick' || op === 'broad' ? worth.start(id, set, sp, op, again === true) : worth.view(id, set, sp)));
  h('charPrice', async (id, item, mode) => { const it = chars.one(id)?.items[item]; if (!it) return false; const { gameText } = require('../core/character'), ok = openItem(gameText(it.card, await weapon(it)), ['quick', 'broad', 'inspect'].includes(mode) ? mode : 'quick'); if (ok) state.worth = require('./worth').keyOf(it); pinned = false; placePopup(); pinned = true; showPopup(); send(popup, 'pinned', true); return ok; });
  // DPS por habilidade, guardado enquanto o app estiver aberto: o id muda quando o código muda
  const charDps = async id => {
    if (skillDps.has(id)) return skillDps.get(id); const code = chars.one(id) && chars.code(id); if (!code) return { why: 'code', l: [] };
    try { gauge ??= newGauge(); const d = await gauge.skillDps(id, code), l = d.l.map(x => ({ ...x, icon: gemIcon(x.gem || x.n) || gemIcon(x.n) })), r = { why: '', l, main: d.main ? `${d.main.g}:${d.main.k}` : '' }; if (skillDps.size > 40) skillDps.clear(); skillDps.set(id, r); return r; } catch (e) { diag('dps', e.message); return { why: 'engine', l: [] }; }
  };
  h('charDps', charDps);
  /** Escolhe a habilidade principal, "grupo:habilidade" da lista de charDps. Vazio volta à do código. */
  const charMain = async (id, key) => { const d = key ? await charDps(id) : null, x = d?.l.find(s => `${s.g}:${s.k}` === key); if (key && !x) throw new Error(tr('This skill couldn’t be calculated.')); if (!x || key === d.main) return chars.setMain(id, null); const m = { g: x.g, k: x.k, n: x.gem || x.n }; return chars.setMain(id, { ...m, stats: await gauge.mainStats(id, chars.code(id), m) }); };
  h('charMain', charMain);
  /** O que muda no personagem ao vestir cada item. `quick`: só o que ele veste no lugar, sem esperar o motor de cálculo. */
  const wearCmp = async (id, cards, quick) => {
    const c = chars.one(id); if (!c || !Array.isArray(cards)) return null; const { slotsOf } = require('../core/character'), worn = c.slots[0]?.slots || {}, code = chars.code(id); let r = null, why = code ? '' : 'code'; cards = cards.slice(0, 8);
    if (code && !quick) try { gauge ??= newGauge(); r = await gauge.against(id, code, cards, chars.main(id)); } catch (e) { diag('comparar', e.message); why = 'engine'; }
    const items = cards.map((x, i) => (r?.l[i]?.cmp || slotsOf(x).map(slot => ({ slot, l: null }))).map(s => ({ slot: s.slot, l: s.l, st: s.st || null, worn: c.items[worn[s.slot]] ? { cls: c.items[worn[s.slot]].cls, card: { ...c.items[worn[s.slot]].card } } : null })));
    // o código não traz o dano da arma vestida: o motor calcula, para comparar com o da outra
    if (r) for (const s of items.flat()) if (s.worn && !s.worn.card.dps) { const w = await weapon(s.worn); if (w?.aps) { const v = l => Math.round(l.reduce((a, k) => a + (w[k] ? (w[k][0] + w[k][1]) / 2 : 0), 0) * w.aps); Object.assign(s.worn.card, { pdps: v(['Physical']), edps: v(['Fire', 'Cold', 'Lightning']), dps: v(['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos']) }); } }
    return { why, base: r?.base || null, items };
  };
  h('charCmp', (id, cards) => wearCmp(id, cards));
  h('charMine', id => { const l = chars.setMine(id || null); send(homeWin, 'chars', l); return l; });
  /** O item aberto no popup contra o personagem principal; com um só personagem importado, é ele. */
  h('itemCmp', async quick => {
    if (!state) return null; const it = state.item, l = chars.list(), me = l.find(c => c.mine) || (l.length === 1 ? l[0] : null), o = { chars: l.map(({ id, name, skill, asc, cls, level }) => ({ id, name, skill, asc, cls, level })), me: me?.id || null, card: state.card || require('../core/character').cardOf(it) };
    if (it.flags.unidentified) return { ...o, why: 'unid', items: [] }; if (!me) return { ...o, why: 'none', items: [] };
    if (!require('../core/character').slotsOf(o.card).length && !/^(Life |Mana )?Flask|^Charm/.test(it.category)) return { ...o, why: 'gear', items: [] };
    const r = await wearCmp(me.id, [o.card], !!quick); return { ...o, why: r?.why || '', items: r?.items[0] || [], done: !quick };
  });
  /** Um anúncio da aba Market search no mesmo popup do atalho. */
  h('cardCmp', card => {
    if (!card?.type) return false; const { gameText } = require('../core/character'), plain = v => (typeof v === 'string' ? v.replace(/\[(?:[^\]|]+\|)?([^\]]+)\]/g, '$1') : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v), c = plain(card);
    if (!openItem(gameText(c), 'compare')) return false; state.card = c; pinned = false; placePopup(); pinned = true; showPopup(); send(popup, 'pinned', true); return true;
  });
  h('building', async (op, a) => { if (op === 'import' && a?.clip) a = { text: await readClip() }; if (op === 'import' && a?.char) { const c = chars.code(a.char); if (!c) throw new Error(tr('This character was imported by an older version. Import its code again in Characters first.')); a = { text: c, main: chars.main(a.char), name: chars.list().find(x => x.id === a.char)?.name }; } if (op === 'export') { const c = await building.run('code', a); clipboard.writeText(c); return c.length; } return building.run(op, a); });
  h('tree', () => require('fs').promises.readFile(path.join(__dirname, '..', 'data', 'tree', 'tree.json'), 'utf8').then(JSON.parse));
  h('chat', async (id, cmd) => { const t = trades.find(x => x.id === id); if (!t) return false; const who = t.who; const c = { invite: `/invite ${who}`, trade: `/tradewith ${who}`, kick: `/kick ${who}`, hideout: `/hideout ${who}`, wait: `@${who} One moment, please.`, thanks: `@${who} ${S.thanks}` }[cmd]; if (cmd === 'done') { t.done = true; all('trades', trades); syncTrades(true); return true; } if (!c) return false; const ok = await chat(c); if (cmd === 'thanks') { t.done = true; all('trades', trades); } syncTrades(true); return ok; });
  h('update', () => updater.view()); h('changelog', () => ({ list: news.LIST, fresh: S.seenVersion === app.getVersion() ? [] : news.since(S.seenVersion, app.getVersion()) })); h('updateCheck', () => updater.check()); h('updateAccept', () => updater.accept()); h('updateLater', () => updater.later()); h('itemInfo', n => { const r = require('../core/iteminfo').info(n); return r && { ...r, ex: r.x ? exchange.price(r.x)?.ex ?? null : null, rates: exchange.rates() }; }); h('keywords', () => require('../core/iteminfo').keywords()); h('craft', (f, ...a) => dispatch(craft, f, ...a)); h('profit', () => profit.view()); h('boots', () => boots.view()); h('bootsScan', (on, cats) => boots.scan(on, cats)); h('profitBuilds', (op, a) => (op === 'paste' ? pasteBuild() : profit.buildsOp(op, a))); h('profitDeal', (op, a) => profit.deal(op, a)); h('profitCfg', p => profit.config(p)); h('profitScan', (on, force, only) => profit.scan(on, force, only)); h('stashOpen', openStash); h('stashGrid', o => stash.grid(o)); h('stashRead', o => stash.read(o)); h('stashLock', (on, o) => stash.lock(!!on, o)); h('stashSet', (id, p) => stash.set(id, p)); h('stashMarket', (on, only) => stash.market(on, only));
  h('tradeUse', () => trade.usage()); h('nodes', q => (q ? Atlas.search(q) : Atlas.special).map(nodeView)); h('node', id => nodeView(Atlas.byId.get(id))); h('dropPrice', priceDrop);
  h('stashRes', v => { S.stash = { ...S.stash, res: /^\d{3,5}x\d{3,5}$/.test(v) ? v : '' }; saveSettings(); return S.stash.res; }); h('regex', regexOp); h('filter', (...a) => filterTab().op(...a)); h('filterFind', q => filterTab().op('find', q));
  h('templeRead', () => { if (!focusGame()) throw new Error(tr('Path of Exile 2 isn\'t open.')); homeWin.hide(); setTimeout(captureTemple, 700); return true; });
  h('scan', (kind, toTab) => { if (!focusGame()) throw new Error(tr('Path of Exile 2 isn\'t open.')); homeWin.hide(); setTimeout(() => scan(kind, !!toTab), 700); return true; });
  const pickImage = async data => { let img; if (data) img = nativeImage.createFromBuffer(Buffer.from(data)); else { const r = await dialog.showOpenDialog(homeWin, { filters: [{ name: 'PNG, JPG', extensions: ['png', 'jpg', 'jpeg'] }], properties: ['openFile'] }); if (!r.filePaths[0]) return null; img = nativeImage.createFromPath(r.filePaths[0]); } if (img.isEmpty()) throw new Error(tr("Couldn't open that image. Use PNG or JPG.")); return img; };
  // abas do Value Scanner
  const PANEL = ['expedition', 'well']; h('panel', kind => (PANEL.includes(kind) ? panelView(kind) : null)); h('panelFrom', async (kind, data) => { if (!PANEL.includes(kind)) return false; const img = await pickImage(data); return !!img && readPanel(kind, img); }); h('panelPrice', () => pricePanel());
  h('ritual', () => ritual.shot()); h('ritualFrom', async data => { const img = await pickImage(data); return !!img && !!(await readRitual(img, true)); }); h('ritualSet', (id, p) => ritual.set(id, p)); h('ritualAdd', (id, k) => ritual.add(id, k)); h('ritualMarket', (on, only) => ritual.market(on, only));
  h('icons', () => Scan.downloadIcons(path.join(store.dir, 'icones'), httpFetch, s => send(homeWin, 'icons', s)));
  // o ícone do jogo instalado, para a aba dele; sem o jogo no PC, a janela usa um desenho próprio
  h('gameIcon', () => gameIcon.get());
  h('pickLog', async () => { const r = await dialog.showOpenDialog(homeWin, { title: tr('Choose Client.txt'), filters: [{ name: 'Client.txt', extensions: ['txt'] }], properties: ['openFile'] }); return r.filePaths[0] || null; });
  h('clean', cleanOp); h('uninst', uninstOp);
  h('open', url => { if (typeof url === 'string' && OPEN.some(o => url.startsWith(o))) return shell.openExternal(url); throw new Error(tr('Address not allowed.')); });
  h('share', async (op, a, b) => { // nas operações de uma sessão, "a" é a sessão (host, v1, v2...) e "b" o conteúdo
    if (op === 'view') return share.view(); if (op === 'turn') return share.turn(); if (op === 'setup') { const v = share.setup(a || {}); live.sync(); return v; } if (op === 'live') { live.sync({ tab: a === true, seen: homeWin.isVisible() && !homeWin.isMinimized() }); return null; } if (op === 'sources') return share.sources(); if (op === 'pick') { share.pick = { id: String(b?.id || ''), pid: b?.sound ? soundPid(String(b.id)) : 0 }; return !!share.pick.pid; }
    if (op === 'open') return share.connect(a, b); if (op === 'post') return share.post(a, b); if (op === 'stop') return share.stop(a); return null;
  });
  h('pin', v => { pinned = !!v; return pinned; }); h('hide', () => hidePopup()); h('home', tab => { hidePopup(); showHome(tab); }); h('win', op => { if (op === 'min') homeWin.minimize(); else if (op === 'max') homeWin.isMaximized() ? homeWin.unmaximize() : homeWin.maximize(); else homeWin.hide(); });
}
/** De quem é o som: do programa dono da janela. Ao compartilhar a tela inteira, só o do jogo. O id "applicationLoopback" é do Chromium (media/audio/audio_device_description.h) e o Electron o repassa; exige Windows 10 2004 ou mais novo. */
let gameSource = ''; const soundPid = id => { const w = (id.startsWith('window:') ? id : gameSource).split(':')[1]; return (w && win32?.pid(w | 0)) || 0; };
/** Janelas e telas que dá para compartilhar, com o jogo primeiro. As janelas deste app ficam de fora. */
async function shareSources() {
  const own = new Set(BrowserWindow.getAllWindows().map(w => w.getMediaSourceId().split(':')[1])), l = await desktopCapturer.getSources({ types: ['window', 'screen'], thumbnailSize: { width: 320, height: 180 } });
  gameSource = l.find(s => s.name === GAME && s.id.startsWith('window:'))?.id || ''; const rank = s => (s.name === GAME ? 0 : s.id.startsWith('screen:') ? 1 : 2); return l.filter(s => s.name && (s.id.startsWith('screen:') || !own.has(s.id.split(':')[1]))).sort((a, b) => rank(a) - rank(b)).map(s => ({ id: s.id, name: s.name, screen: s.id.startsWith('screen:'), img: s.thumbnail.isEmpty() ? '' : s.thumbnail.toDataURL() }));
}
async function loadLeagues() {
  leagues = await trade.leagues(); store.write('ligas', leagues);
  if (!S.league || !leagues.includes(S.league)) { const cur = leagues.find(l => !/^(Standard|Hardcore)$|^HC |SSF|Ruthless/.test(l)); S.league = cur || 'Standard'; saveSettings(); exchange.setLeague(S.league); syncMarket(); }
  all('leagues', { leagues, league: S.league }); return leagues;
}

/** Tudo o que é do Path of Exile 2 (atalhos, log do jogo, avisos, ligas e preços) só começa quando o usuário abre a aba dele, e segue ligado até o app fechar. */
let poeOn = false;
function startPoe() {
  if (!poeOn) {
    poeOn = true; diag('Path of Exile 2 ligado'); if (S.logOn) log.start(S.logPath);
    alerts.start(); loadLeagues().catch(e => send(homeWin, 'netError', e.message)); syncMarket(); setInterval(() => syncMarket(true), 10 * 60e3); setInterval(() => loadLeagues().catch(() => {}), 3 * 3600e3);
    setTimeout(() => { if (Scan.iconState(path.join(store.dir, 'icones')).have) makeArt().catch(e => diag('artes', e.message)); }, 10e3); if (win32) setInterval(pollGame, 120);
  }
  return { logOk: !!log.timer };
}
app.on('second-instance', () => showHome());
app.on('window-all-closed', () => {});
app.on('before-quit', () => { quitting = true; share?.stop(); online?.stop(); live?.stop(); building?.stop(); gauge?.stop(); store?.flush(); globalShortcut.unregisterAll(); log?.stop(); });
app.whenReady().then(async () => {
  store = new Store(app.getPath('userData')); const saved = store.read('ajustes', {}); S = { ...DEFAULTS, ...saved, keys: Object.fromEntries(Object.entries(DEFAULTS.keys).map(([k, v]) => [k, saved.keys?.[k] ?? v])) }; if (!Object.keys(saved).length) { S.seenVersion = app.getVersion(); saveSettings(); } // instalação nova: nada a anunciar
  if (!saved.v13) { S.autoSearch = true; S.v13 = true; store.write('ajustes', S); } // 1.12: apertar o atalho já é pedir o preço, então a busca volta a vir ligada (uma vez; depois vale o que o usuário escolher)
  leagues = store.read('ligas', []); evals = store.read('avaliacoes', []); bookmarks = store.read('favoritos', []);
  learner = new Learner(store.read('aprendizado')); trade = new Trade({ fetch: httpFetch }); { const d = store.read('limite', {}); for (const k in trade.lim) trade.lim[k].load(d[k]); } fullLimit(); G.icons.load(store.read('icones-vistos', [])); trade.onListings = l => { let n = 0; for (const x of l) if (G.learnIcon(x.card?.name, x.card?.base, x.card?.rarity, x.card?.icon)) n++; if (n) store.later('icones-vistos', () => G.icons.dump()); }; trade.onUse = d => { store.later('limite', () => d); send(homeWin, 'use'); };
  exchange = new Exchange({ fetch: httpFetch, load: l => store.read('cambio-' + l), save: (l, d) => store.write('cambio-' + l, d), onChange: exchangeChanged }); if (S.league) exchange.setLeague(S.league);
  setLang(S.language); sales = new Sales({ read: l => store.read('vendidos-' + l), write: (l, d) => store.later('vendidos-' + l, () => d) });
  alerts = new Alerts({ trade, settings: () => S, read: () => store.read('avisos', []), write: l => store.later('avisos', () => l, 1000), hit: onAlert, update: d => send(homeWin, 'alerts', alView(d)), diag });
  chars = new Characters({ inflate: unzip, read: () => store.read('personagens', []), write: l => store.write('personagens', l) });
  building = new Building({ inflate: unzip, read: () => store.read('builds', []), write: l => store.later('builds', () => l, 800), diag, tr, icon: gemIcon, lua: process.env.VC_LUA });
  stash = new Stash({ art: makeArt, sales, rateOf, dir: path.join(store.dir, 'icones'), settings: () => S, save: p => { S.stash = { ...S.stash, ...p }; saveSettings(); }, exchange, trade, market: marketPrice, diag, update: d => send(homeWin, 'stashRows', d) });
  ritual = new Stash({ art: makeArt, sales, rateOf, engine: stash.eng, dir: path.join(store.dir, 'icones'), settings: () => ({ ...S, stash: { type: 'ritual', cols: 12, rows: 10, rects: {} } }), save() {}, exchange, trade, market: marketPrice, diag, update: d => send(homeWin, 'ritualRows', d) });
  profit = new Profit({ inflate: unzip, settings: () => S, save: p => { Object.assign(S, p); saveSettings(); }, read: l => store.read('lucro-' + l), write: (l, d) => store.later('lucro-' + l, () => d), exchange, trade, rateOf, diag, update: d => send(homeWin, 'profit', d) });
  worth = new (require('./worth').Worth)({ settings: () => S, char: id => chars.one(id), read: k => store.read(k), write: (k, d) => store.later(k, () => d), exchange, trade, rateOf, diag, weapon, update: d => send(homeWin, 'worth', d) });
  boots = new Boots({ settings: () => S, builds: () => profit.stored(), read: l => store.read('lucro-' + l), write: (l, d) => store.later('lucro-' + l, () => d), exchange, trade, rateOf, diag, update: d => send(homeWin, 'boots', d) });
  craft = new Craft({ read: () => store.read('oficina'), write: d => store.write('oficina', d), exchange, parse: parseItem, update: d => send(homeWin, 'craft', d) });
  let au = null; if (app.isPackaged) try { au = require('electron-updater').autoUpdater; } catch (e) { diag('atualizador', e.message); }
  updater = new Updater({ au, app, enabled: () => S.autoUpdate, diag, update: d => send(homeWin, 'update', d), notes: async v => { const r = await net.fetch(news.url(v), { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); } }); updater.start();
  share = new Share({ hidden: () => !S.shareLive, url: (DEV && process.env.VC_SHARE) || require('../data/share.json').url, read: () => store.read('tela'), write: d => store.write('tela', d), seal: s => safeStorage.encryptString(s).toString('base64'), open: s => safeStorage.decryptString(Buffer.from(s, 'base64')), send: m => { send(homeWin, 'share', m); if (m.t === 'ask' && !share.view().auto && (!homeWin.isFocused() || homeWin.isFullScreen()) && Notification.isSupported()) { const n = new Notification({ title: tr('{0} wants to watch', m.name || tr('Someone')), body: tr('Click to accept or decline.') }); n.on('click', () => showHome('tela')); n.show(); } }, sources: shareSources, fetch: (...a) => net.fetch(...a), diag });
  live = new Live({ url: share.url, codes: () => share.view().saved.map(s => s.code), pass: () => share.pass, send: l => send(homeWin, 'live', l) });
  online = new Online({ url: DEV ? process.env.VC_SHARE : share.url, send: n => send(homeWin, 'online', n) }); setTimeout(() => online.set(S.online && !quitting), 4000); // em desenvolvimento não conta
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => { const p = share.pick; share.pick = null; try { cb(p?.id && req.frame === homeWin?.webContents.mainFrame ? { video: { id: p.id, name: '' }, ...(p.pid && { audio: 'applicationLoopback:' + p.pid }) } : null); } catch { /* pedido recusado */ } });
  log = new LogTail(onLog); createWindows(); ipc(); if (!S.logPath) S.logPath = guess(); gameIcon = new GameIcon({ file: path.join(store.dir, 'icone-jogo.ico'), log: () => S.logPath });
  makeTray();
  if (!process.argv.includes('--hidden')) { homeWin.once('ready-to-show', () => showHome()); setTimeout(() => { if (!homeWin.isVisible()) showHome(); }, 5000).unref?.(); }
  diag('início', app.getVersion(), process.platform, win32 ? 'win32 ok' : 'sem win32');
  if (DEV && process.env.VC_MOCK) require(path.resolve(process.env.VC_MOCK)).run?.({ app, openItem, showPopup, showHome, onLog, scan, popup, homeWin, scanWin, tradeWin, send, S, exchange, openTrades, Scan, stash, applyLang, showScan, screen, Atlas, nodeView, captureTemple });
});
