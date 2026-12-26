'use strict';
const { tr } = require('./i18n');
const { Limiter } = require('./ratelimit');
const { toQuery, size, shrink } = require('./filters');
const { matchStat, toNum } = require('./parser');
const BIG = /too complex/i;
const BASE = 'https://www.pathofexile.com';

class Trade {
  constructor({ fetch, now, sleep }) {
    this.fetch = fetch; this.now = now || (() => Date.now());
    this.lim = { search: new Limiter(now, sleep), fetch: new Limiter(now, sleep), exchange: new Limiter(now, sleep) };
    this.cache = new Map(); this.used = []; // últimas consultas que gastam o limite, com o motivo
  }
  async #json(kind, url, body, why) {
    if (this.lim[kind] && !why) { const e = new Error('Consulta sem pedido do usuário bloqueada'); e.code = 'AUTO'; throw e; }
    const key = kind + url + (body ? JSON.stringify(body) : '');
    const c = this.cache.get(key); if (c && why !== 'alert' && this.now() - c.t < 5 * 60e3) return c.d;
    const run = () => { if (this.lim[kind]) { this.used.unshift({ at: this.now(), kind, why }); this.used.length = Math.min(this.used.length, 200); } return this.fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) } : { headers: { Accept: 'application/json' } }); };
    const res = this.lim[kind] ? await this.lim[kind].run(run, { maxWait: 15000 }) : await run();
    if (this.lim[kind]) this.onUse?.(Object.fromEntries(Object.keys(this.lim).map(k => [k, this.lim[k].dump()])));
    let d = null; try { d = await res.json(); } catch { /* corpo não-JSON */ }
    if (res.status === 429) { const e = new Error(tr('The site asked for a {0} s pause.', Math.ceil(this.lim[kind].waitMs() / 1000))); e.code = 'RATE'; throw e; }
    if (d?.error) { const e = new Error(d.error.message || tr('Trade site error')); e.code = 'API'; e.status = res.status; throw e; }
    if (!res.ok || !d) { const e = new Error(res.status === 403 ? tr('pathofexile.com refused the request (403). Open the site in your browser and try again later.') : tr('pathofexile.com answered HTTP {0}', res.status)); e.code = 'HTTP'; e.status = res.status; throw e; }
    this.cache.set(key, { t: this.now(), d }); if (this.cache.size > 200) this.cache.delete(this.cache.keys().next().value);
    return d;
  }
  /** O site usa o caminho com o reino (/poe2/); se ele mudar, tenta o caminho sem o reino. */
  async #realm(kind, path, league, body, why) {
    const l = encodeURIComponent(league);
    try { return await this.#json(kind, `${BASE}/api/trade2/${path}/poe2/${l}`, body, why); } catch (e) { if (e.status !== 404) throw e; return this.#json(kind, `${BASE}/api/trade2/${path}/${l}`, body, why); }
  }
  async leagues() {
    const d = await this.#json('data', `${BASE}/api/trade2/data/leagues`);
    return d.result.filter(l => !l.realm || l.realm === 'poe2').map(l => l.id);
  }
  async filters() { const d = await this.#json('data', `${BASE}/api/trade2/data/filters`); if (!Array.isArray(d.result) || !d.result.length) throw new Error('filters'); return d.result; }
  async stats() { const d = await this.#json('data', `${BASE}/api/trade2/data/stats`); if (!Array.isArray(d.result) || !d.result[0]?.entries?.length) throw new Error('stats'); return d.result; }
  /** `why`: a ação do usuário que pediu a consulta. Sem ela, nada sai. */
  async search(model, league, why) {
    // o site limita o tamanho da busca de quem não está logado, e o limite muda: ao ser recusada, solta o atributo menos importante e tenta de novo
    // único com várias bases vai só pelo nome, para pegar todas; se o site não aceitar, usa a base atual
    const typed = x => (x.name && !x.baseRef && x.baseAlt ? { ...x, baseRef: x.baseAlt } : null);
    let m = (this.needBase && typed(model)) || model, d = null; const cut = [], drop = () => { const x = shrink(m); if (x) { m = x.model; cut.push(x.cut.replace(/\n/g, ' / ')); } return !!x; };
    while (this.big && this.now() - this.big.t < 30 * 60e3 && size(toQuery(m)) >= this.big.n && drop());
    for (let n = 0; !d; n++) try { d = await this.#realm('search', 'search', league, toQuery(m), why); } catch (e) {
      if (!BIG.test(e.message)) { const x = e.code === 'API' && typed(m); if (!x) throw e; m = x; d = await this.#realm('search', 'search', league, toQuery(m), why); this.needBase = true; continue; } if (!m.groups) this.big = { n: size(toQuery(m)), t: this.now() };
      if (n < 3 && drop()) continue; const x = new Error(m.groups?.some(g => ['weight', 'weight2'].includes(g.type)) ? tr('The trade site only accepts weighted sums from users logged in on its page. Use a "count" group instead.') : tr('The trade site rejected this search for having too many filters. Turn some off and try again.')); x.code = 'BIG'; throw x;
    }
    return { why, model: m, cut, id: d.id, ids: d.result || [], total: d.total ?? (d.result || []).length, url: `${BASE}/trade2/search/poe2/${encodeURIComponent(league)}/${d.id}` };
  }
  async listings(search, from = 0, n = 10) {
    const ids = search.ids.slice(from, from + Math.min(n, 10));
    if (!ids.length) return [];
    const d = await this.#json('fetch', `${BASE}/api/trade2/fetch/${ids.join(',')}?query=${search.id}&realm=poe2`, null, search.why);
    const l = d.result.filter(Boolean).map(parseListing); this.onListings?.(l); return l;
  }
  /** Uso do limite nos últimos 5 minutos. */
  usage() { const t = this.now(), w = k => this.lim[k].waitMs(); return { left: Object.fromEntries(Object.keys(this.lim).map(k => [k, this.lim[k].left()])), wait: Math.ceil(Math.max(w('search'), w('fetch'), w('exchange')) / 1000), searches: this.used.filter(u => u.kind !== 'fetch' && t - u.at < 3e5).length, last: this.used.filter(u => u.kind !== 'fetch').slice(0, 8) }; }
  async bulk(tag, have, league, why, minimum) {
    const body = { engine: 'new', query: { status: { option: 'online' }, have, want: [tag], ...(minimum ? { minimum } : {}) }, sort: { have: 'asc' } };
    const d = await this.#realm('exchange', 'exchange', league, body, why);
    const rows = Object.values(d.result || {}).flatMap(r => (r.listing?.offers || []).map(o => ({
      seller: r.listing.account.name, char: r.listing.account.lastCharacterName, afk: r.listing.account.online?.status === 'afk', at: Date.parse(r.listing.indexed),
      currency: o.exchange.currency, pay: o.exchange.amount, get: o.item.amount, stock: o.item.stock, unit: o.exchange.amount / o.item.amount })));
    return { id: d.id, total: d.total, rows, url: `${BASE}/trade2/exchange/poe2/${encodeURIComponent(league)}/${d.id}` };
  }
}

const unmark = s => String(s).replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1');
const MODK = ['enchantMods', 'runeMods', 'implicitMods', 'fracturedMods', 'explicitMods', 'mutatedMods', 'desecratedMods', 'craftedMods'];
/** Linha de propriedade como o jogo mostra: [[texto, cor], ...]. Cores: 1 alterado, 4 fogo, 5 frio, 6 raio, 7 caos. */
function propLine(p) {
  const name = unmark(p.name || ''), v = (p.values || []).map(x => [unmark(x[0]), x[1] || 0]); if (!v.length) return [[name, -1]];
  if (p.displayMode === 3 || /\{\d\}/.test(name)) return name.split(/(\{\d\})/).filter(Boolean).map(t => { const m = t.match(/^\{(\d)\}$/); return m ? v[+m[1]] || ['', 0] : [t, -1]; });
  const vals = v.flatMap((x, i) => (i ? [[', ', -1], x] : [x])); return p.displayMode === 1 ? [...vals, [' ' + name, -1]] : [...(name ? [[name + ': ', -1]] : []), ...vals];
}
/** Tiers, nomes e faixas que formam uma linha de modificador, no formato novo (objeto) ou antigo (texto + hashes). */
function modInfo(it, k, m, i) {
  const key = k.replace('Mods', ''), ext = it.extended || {}, h = ext.hashes?.[key], hash = typeof m === 'object' ? (m.hash || '').replace(/^stat\./, '') : h?.[i]?.[0]; let src = typeof m === 'object' && m.mods?.some(x => x.tier || x.name) ? m.mods : null; if (!src) { const e = h?.find(x => x[0] === hash) || h?.[i]; src = (e?.[1] || []).map(j => ext.mods?.[key]?.[j]).filter(Boolean); if (!src.length && typeof m === 'object') src = m.mods || []; }
  const rng = x => (x.magnitudes || []).filter(q => !q.hash || !hash || q.hash.replace(/^stat\./, '') === hash).map(q => [+q.min, +q.max]).filter(q => Number.isFinite(q[0]) && q[0] !== q[1]); return src.map(x => ({ tier: x.tier || '', name: x.name || '', lvl: x.level || null, range: rng(x) }));
}
/** Tudo que o site mostra no cartão do item. */
function card(it, l) {
  const mods = []; for (const k of MODK) for (const [i, m] of (it[k] || []).entries()) mods.push({ type: k.replace('Mods', ''), text: unmark(typeof m === 'string' ? m : m.description), id: typeof m === 'object' ? (m.hash || '').replace(/^stat\./, '') : it.extended?.hashes?.[k.replace('Mods', '')]?.[i]?.[0] || '', tiers: modInfo(it, k, m, i) }); const x = it.extended || {};
  const kw = {}; for (const m of JSON.stringify([it.properties, it.requirements, it.additionalProperties, it.descrText, ...MODK.map(k => it[k])]).matchAll(/\[([^\]|["]+)(?:\|([^\]["]+))?\]/g)) kw[m[2] || m[1]] = m[1];
  return { kw, name: it.name || '', type: it.typeLine || it.baseType || '', base: it.baseType || '', rarity: String(it.rarity || it.frameTypeId || '').toLowerCase() || ['normal', 'magic', 'rare', 'unique', 'gem', 'currency'][it.frameType] || 'normal', icon: it.icon || null, w: it.w || 1, h: it.h || 1, ilvl: it.ilvl || 0, stack: it.stackSize || 0, props: (it.properties || []).map(propLine), extra: (it.additionalProperties || []).map(propLine), reqs: (it.requirements || []).map(propLine), skills: (it.grantedSkills || []).map(propLine), mods,
    sockets: (it.sockets || []).length, socketed: (it.socketedItems || []).map(s => ({ n: s.typeLine || s.baseType || s.name || '', icon: s.icon || null })), flavour: (it.flavourText || []).map(unmark).join(' ').trim(), desc: unmark(it.descrText || it.secDescrText || ''), flags: [it.identified === false && 'Unidentified', it.corrupted && 'Corrupted', it.doubleCorrupted && 'Twice Corrupted', it.duplicated && 'Mirrored', it.sanctified && 'Sanctified', it.desecrated && 'Desecrated'].filter(Boolean), dps: x.dps || 0, pdps: x.pdps || 0, edps: x.edps || 0, note: it.note || '', league: it.league || '' };
}
/** Página do site só com este anúncio (vendedor, base e nível do item), onde quem está logado viaja ao esconderijo e compra. É só um link: o app não consulta nada. */
function buyUrl(it, l) {
  const league = it.league, seller = l.account?.name, type = it.baseType || it.typeLine; if (!l.fee || !league || !seller || !type) return null;
  const q = { query: { status: { option: 'securable' }, ...(it.name && /unique/i.test(it.rarity) ? { name: it.name } : {}), type, stats: [{ type: 'and', filters: [] }], filters: { trade_filters: { filters: { account: { input: seller } } }, ...(it.ilvl ? { type_filters: { filters: { ilvl: { min: it.ilvl, max: it.ilvl } } } } : {}) } }, sort: { price: 'asc' } };
  return `${BASE}/trade2/search/poe2/${encodeURIComponent(league)}?q=${encodeURIComponent(JSON.stringify(q))}`;
}
function parseListing(r) {
  const it = r.item, l = r.listing, mods = [];
  for (const k of ['enchantMods', 'runeMods', 'implicitMods', 'fracturedMods', 'explicitMods', 'mutatedMods', 'desecratedMods', 'craftedMods']) for (const [i, m] of (it[k] || []).entries()) {
    const old = typeof m === 'string' ? it.extended?.hashes?.[k.replace('Mods', '')]?.[i]?.[0] : null; // formato antigo: ids à parte, na mesma ordem
    const text = unmark(typeof m === 'string' ? m : m.description);
    // números fixos do texto ("com pelo menos 200 de Destreza") não são rolagem: conta só o que varia, como no item lido
    let nums = (text.match(/-?\d+(?:,\d{3})*(?:\.\d+)?/g) || []).map(toNum); if (nums.length > 1) { const r = matchStat(text)?.rolls; if (r?.length) nums = r.map(x => x.v); }
    mods.push({ type: k.replace('Mods', ''), text, id: typeof m === 'object' && m.hash ? m.hash.replace(/^stat\./, '') : old, value: nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null, tier: m.mods?.[0]?.tier || null });
  }
  return { id: r.id, name: it.name || '', type: it.typeLine, rarity: it.rarity, ilvl: it.ilvl, corrupted: !!it.corrupted, quality: null, icon: it.icon, mods, card: card(it, l),
    ext: it.extended ? { dps: it.extended.dps, pdps: it.extended.pdps, edps: it.extended.edps, ar: it.extended.ar, ev: it.extended.ev, es: it.extended.es } : {},
    price: l.price ? { amount: l.price.amount, currency: l.price.currency } : null, instant: !!l.fee, fee: l.fee || 0, seller: l.account?.name || '?', char: l.account?.lastCharacterName || '',
    online: !!l.account?.online, afk: l.account?.online?.status === 'afk', at: Date.parse(l.indexed), whisper: l.whisper || null, buy: buyUrl(it, l), gone: !!r.gone };
}
module.exports = { Trade, parseListing, unmark, BASE };
