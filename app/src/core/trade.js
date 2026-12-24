'use strict';
const { tr } = require('./i18n');
const { Limiter } = require('./ratelimit');
const { toQuery } = require('./filters');
const BASE = 'https://www.pathofexile.com';

class Trade {
  constructor({ fetch, now, sleep }) {
    this.fetch = fetch; this.now = now || (() => Date.now());
    this.lim = { search: new Limiter(now, sleep), fetch: new Limiter(now, sleep), exchange: new Limiter(now, sleep) };
    this.cache = new Map();
  }
  async #json(kind, url, body) {
    const key = kind + url + (body ? JSON.stringify(body) : '');
    const c = this.cache.get(key); if (c && this.now() - c.t < 5 * 60e3) return c.d;
    const run = () => this.fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) } : { headers: { Accept: 'application/json' } });
    const res = this.lim[kind] ? await this.lim[kind].run(run, { maxWait: 15000 }) : await run();
    let d = null; try { d = await res.json(); } catch { /* corpo não-JSON */ }
    if (res.status === 429) { const e = new Error(tr('The site asked for a {0} s pause.', Math.ceil(this.lim[kind].waitMs() / 1000))); e.code = 'RATE'; throw e; }
    if (d?.error) { const e = new Error(d.error.message || tr('Trade site error')); e.code = 'API'; e.status = res.status; throw e; }
    if (!res.ok || !d) { const e = new Error(res.status === 403 ? tr('pathofexile.com refused the request (403). Open the site in your browser and try again later.') : tr('pathofexile.com answered HTTP {0}', res.status)); e.code = 'HTTP'; e.status = res.status; throw e; }
    this.cache.set(key, { t: this.now(), d }); if (this.cache.size > 200) this.cache.delete(this.cache.keys().next().value);
    return d;
  }
  /** O site usa o caminho com o reino (/poe2/); se ele mudar, tenta o caminho sem o reino. */
  async #realm(kind, path, league, body) {
    const l = encodeURIComponent(league);
    try { return await this.#json(kind, `${BASE}/api/trade2/${path}/poe2/${l}`, body); } catch (e) { if (e.status !== 404) throw e; return this.#json(kind, `${BASE}/api/trade2/${path}/${l}`, body); }
  }
  async leagues() {
    const d = await this.#json('data', `${BASE}/api/trade2/data/leagues`);
    return d.result.filter(l => !l.realm || l.realm === 'poe2').map(l => l.id);
  }
  async filters() { const d = await this.#json('data', `${BASE}/api/trade2/data/filters`); if (!Array.isArray(d.result) || !d.result.length) throw new Error('filters'); return d.result; }
  async stats() { const d = await this.#json('data', `${BASE}/api/trade2/data/stats`); if (!Array.isArray(d.result) || !d.result[0]?.entries?.length) throw new Error('stats'); return d.result; }
  async search(model, league) {
    const d = await this.#realm('search', 'search', league, toQuery(model));
    return { id: d.id, ids: d.result || [], total: d.total ?? (d.result || []).length, url: `${BASE}/trade2/search/poe2/${encodeURIComponent(league)}/${d.id}` };
  }
  async listings(search, from = 0, n = 10) {
    const ids = search.ids.slice(from, from + Math.min(n, 10));
    if (!ids.length) return [];
    const d = await this.#json('fetch', `${BASE}/api/trade2/fetch/${ids.join(',')}?query=${search.id}&realm=poe2`);
    return d.result.filter(Boolean).map(parseListing);
  }
  async bulk(tag, have, league, minimum) {
    const body = { engine: 'new', query: { status: { option: 'online' }, have, want: [tag], ...(minimum ? { minimum } : {}) }, sort: { have: 'asc' } };
    const d = await this.#realm('exchange', 'exchange', league, body);
    const rows = Object.values(d.result || {}).flatMap(r => r.listing.offers.map(o => ({
      seller: r.listing.account.name, char: r.listing.account.lastCharacterName, afk: r.listing.account.online?.status === 'afk', at: Date.parse(r.listing.indexed),
      currency: o.exchange.currency, pay: o.exchange.amount, get: o.item.amount, stock: o.item.stock, unit: o.exchange.amount / o.item.amount })));
    return { id: d.id, total: d.total, rows, url: `${BASE}/trade2/exchange/poe2/${encodeURIComponent(league)}/${d.id}` };
  }
}

const unmark = s => String(s).replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1');
function parseListing(r) {
  const it = r.item, l = r.listing, mods = [];
  for (const k of ['enchantMods', 'runeMods', 'implicitMods', 'fracturedMods', 'explicitMods', 'mutatedMods', 'desecratedMods', 'craftedMods']) for (const [i, m] of (it[k] || []).entries()) {
    const old = typeof m === 'string' ? it.extended?.hashes?.[k.replace('Mods', '')]?.[i]?.[0] : null; // formato antigo: ids à parte, na mesma ordem
    const text = unmark(typeof m === 'string' ? m : m.description);
    const nums = (text.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    mods.push({ type: k.replace('Mods', ''), text, id: typeof m === 'object' && m.hash ? m.hash.replace(/^stat\./, '') : old, value: nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null, tier: m.mods?.[0]?.tier || null });
  }
  return { id: r.id, name: it.name || '', type: it.typeLine, rarity: it.rarity, ilvl: it.ilvl, corrupted: !!it.corrupted, quality: null, icon: it.icon, mods,
    ext: it.extended ? { dps: it.extended.dps, pdps: it.extended.pdps, edps: it.extended.edps, ar: it.extended.ar, ev: it.extended.ev, es: it.extended.es } : {},
    price: l.price ? { amount: l.price.amount, currency: l.price.currency } : null, instant: !!l.fee, fee: l.fee || 0, seller: l.account?.name || '?', char: l.account?.lastCharacterName || '',
    online: !!l.account?.online, afk: l.account?.online?.status === 'afk', at: Date.parse(l.indexed), whisper: l.whisper || null, gone: !!r.gone };
}
module.exports = { Trade, parseListing, unmark, BASE };
