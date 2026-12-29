'use strict';
// Lê o texto que o jogo copia com Ctrl+C (cliente em inglês ou português).
const G = require('./gamedata');

const NUM = /[+-]?\d+(?:[.,]\d+)*/g;
function toNum(s) {
  s = String(s).replace(/^\+/, '');
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s) && s.split('.').length > 2) s = s.replace(/\./g, '');
  return parseFloat(s.replace(',', '.'));
}
const RANGE = /\(([+-]?\d+(?:[.,]\d+)?)-([+-]?\d+(?:[.,]\d+)?)\)/;
const TAG = { enchant: 'enchant', rune: 'rune', implicit: 'implicit', crafted: 'crafted', fractured: 'fractured', desecrated: 'desecrated',
  encantamento: 'enchant', runa: 'rune', 'implícito': 'implicit', criado: 'crafted', fraturado: 'fractured', rompido: 'fractured', profanado: 'desecrated', aprimoramento: 'enchant' };

/** Casa uma linha (ou várias unidas) com a lista de atributos do jogo. */
function matchStat(text, lang = 'en') {
  const rolls = [];
  // número seguido opcionalmente do intervalo "(a-b)"
  let tokens = [];
  const re = new RegExp(NUM.source + '(?:' + RANGE.source + ')?', 'g');
  let out = '', last = 0, m;
  while ((m = re.exec(text))) {
    const raw = m[0].match(NUM)[0];
    out += text.slice(last, m.index) + '\u0001'; last = m.index + m[0].length;
    tokens.push({ raw, v: toNum(raw), lo: m[1] !== undefined ? toNum(m[1]) : null, hi: m[2] !== undefined ? toNum(m[2]) : null });
  }
  out += text.slice(last);
  // opções: "Allocates X(A-Z)" -> tira o intervalo de texto
  out = out.replace(/\([^()\u0001]*-[^()\u0001]*\)/g, x => (/[A-Za-zÀ-ú]{3}/.test(x) ? '' : x)).replace(/\(\.\.\.\)/g, '');
  const n = tokens.length, limit = Math.min(n, 6);
  const masks = [];
  for (let k = 0; k < 1 << limit; k++) masks.push(k);
  masks.sort((a, b) => bits(a) - bits(b));
  for (const mask of masks) {
    let i = 0;
    const key = G.norm(out.replace(/\u0001/g, () => { const t = i++; return mask >> t & 1 ? tokens[t].raw : '#'; }));
    const hit = G.matchers[lang].get(key) || (lang !== 'en' && G.matchers.en.get(key));
    if (hit) {
      tokens.forEach((t, j) => { if (!(mask >> j & 1)) rolls.push(t); });
      return { st: hit.st, m: hit.m, negate: !!hit.m.g, option: hit.st.opt ? hit.m.v : undefined, fixed: hit.m.v, rolls };
    }
  }
  return null;
}
function bits(x) { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; }

function detectLang(t) {
  if (/^(Classe do Item: |Raridade: )/m.test(t.slice(0, 80))) return 'pt';
  if (/^(Item Class: |Rarity: )/m.test(t.slice(0, 80))) return 'en';
  return null;
}

function parseItem(textIn) {
  const text = String(textIn || '').replace(/\r/g, '').replace(/[\u200b\ufeff]/g, '').trim();
  const lang = detectLang(text);
  if (!lang) return null;
  const S = G.strings[lang];
  const secs = text.split(/\n-{4,}\n?/).map(s => s.split('\n').map(l => l.trim()).filter(Boolean)).filter(s => s.length);
  const it = { lang, raw: text, mods: [], unknown: [], props: {}, flags: {}, itemClass: '', name: '', base: '', sockets: 0 };

  const head = secs.shift().filter(l => l !== S.CANNOT_USE_ITEM && !l.startsWith(S.CANNOT_USE_ITEM.slice(0, 24)));
  let i = 0;
  if (head[i]?.startsWith(S.ITEM_CLASS)) it.itemClass = head[i++].slice(S.ITEM_CLASS.length);
  if (head[i]?.startsWith(S.RARITY)) {
    const r = head[i++].slice(S.RARITY.length).trim();
    it.rarity = { [S.RARITY_NORMAL]: 'normal', [S.RARITY_MAGIC]: 'magic', [S.RARITY_RARE]: 'rare', [S.RARITY_UNIQUE]: 'unique', [S.RARITY_CURRENCY]: 'currency', [S.RARITY_GEM]: 'gem' }[r] || 'normal';
  }
  const names = head.slice(i).map(n => n.replace(/<<[^>]*>>/g, ''));
  const all = secs.flat();
  it.flags.unidentified = all.some(l => l === (lang === 'pt' ? 'Não Identificado' : 'Unidentified') || /^(Unidentified|Não [Ii]dentificado)\b/.test(l));

  // --- identidade
  const strip = n => {
    for (const k of ['ITEM_SUPERIOR', 'ITEM_EXCEPTIONAL']) { const m = S[k] instanceof RegExp && n.match(S[k]); if (m) return m[1]; }
    return n;
  };
  let info, uniq;
  if (it.rarity === 'unique') {
    if (names.length > 1) {
      it.name = names[0]; it.base = strip(names[1]);
      const c = (G.byName[lang].get(names[0]) || G.byName.en.get(names[0]) || []).filter(x => x.s === 'U');
      info = G.find(it.base, 'I', lang);
      uniq = c.find(x => info && x.b === info.n) || c[0];
    } else { it.base = strip(names[0]); info = G.find(it.base, 'I', lang); }
  } else if (it.rarity === 'rare' && names.length > 1) {
    it.name = names[0]; it.base = strip(names[1]); info = G.find(it.base, 'I', lang);
  } else {
    it.base = strip(names[names.length - 1] || '');
    info = G.find(it.base, it.rarity === 'gem' ? 'GI' : 'IG', lang) || longestBase(it.base, lang);
    if (info && it.rarity === 'magic') it.name = it.base;
  }
  if (!info && / Precursor Tablet$/.test(it.base)) info = G.find(it.base.replace(' Precursor', ''), 'I'); // nome antigo
  if (!info && names.length) info = longestBase(names[names.length - 1], lang);
  if (!info && uniq) info = G.find(uniq.b, 'I') || uniq;
  it.info = info || null; it.uniq = uniq || null;
  it.baseRef = info ? info.n : it.base;
  it.category = info?.c || uniq?.c || '';
  const tierName = (names[names.length - 1] || '').match(/\((?:Tier|Nível|Level) (\d+)\)/);
  if (tierName) it.props.nameLevel = +tierName[1];

  // --- seções
  let lastBrace = null, buffer = [];
  const flush = () => { if (lastBrace) { pushMod(it, lastBrace, buffer, lang); } lastBrace = null; buffer = []; };
  const pr = (k, l) => (l.startsWith(S[k]) ? l.slice(S[k].length) : null);
  let sawLevel = false;
  for (const sec of secs) {
    const first = sec[0];
    let v;
    // rodapés
    if (sec.length === 1) {
      if (first === S.CORRUPTED) { it.flags.corrupted = true; continue; }
      if (first === S.DOUBLE_CORRUPTED) { it.flags.corrupted = it.flags.twiceCorrupted = true; continue; }
      if (first === S.MIRRORED) { it.flags.mirrored = true; continue; }
      if (first === S.SANCTIFIED) { it.flags.sanctified = true; continue; }
      if (first === S.FRACTURED_ITEM) { it.flags.fractured = true; continue; }
      if ((v = pr('PRICE_NOTE', first)) !== null) { it.note = v; continue; }
      if (/^\{/.test(first) === false && it.flags.unidentified && /^(Unidentified|Não [Ii]dentificado)/.test(first)) continue;
    }
    let isProp = false;
    for (const l of sec) {
      const set = (k, prop, f) => { const x = pr(k, l); if (x !== null) { it.props[prop] = f(x); isProp = true; } };
      const n1 = x => toNum((x.match(NUM) || ['0'])[0]);
      // números inteiros: em português o ponto separa os milhares ("1.234")
      const int = r => toNum(lang === 'pt' && /^[+-]?\d{1,3}\.\d{3}$/.test(r) ? r.replace('.', '') : r), i1 = x => int((x.match(NUM) || ['0'])[0]);
      const avg = x => { const m = x.match(/(\d[\d.,]*)-(\d[\d.,]*)/); return m ? (int(m[1]) + int(m[2])) / 2 : 0; };
      const sumAvg = x => x.split(/,\s(?=\d)/).reduce((a, p) => a + avg(p), 0);
      set('ITEM_LEVEL', 'ilvl', n1); if (pr('ITEM_LEVEL', l) !== null) sawLevel = true;
      set('QUALITY', 'quality', n1); set('STACK_SIZE', 'stack', i1);
      set('PHYSICAL_DAMAGE', 'phys', avg); set('ELEMENTAL_DAMAGE', 'eleSum', sumAvg);
      set('FIRE_DAMAGE', 'fire', avg); set('COLD_DAMAGE', 'cold', avg); set('LIGHTNING_DAMAGE', 'light', avg); set('CHAOS_DAMAGE', 'chaos', avg);
      set('CRIT_CHANCE', 'crit', n1); set('ATTACK_SPEED', 'aps', n1); set('RELOAD_SPEED', 'reload', n1);
      set('ARMOUR', 'ar', i1); set('EVASION', 'ev', i1); set('ENERGY_SHIELD', 'es', i1); set('RUNIC_WARD', 'ward', i1); set('BLOCK_CHANCE', 'block', n1); set('BASE_SPIRIT', 'spirit', n1);
      set('GEM_LEVEL', 'gemLevel', n1); set('AREA_LEVEL', 'areaLevel', n1);
      set('WAYSTONE_REVIVES', 'revives', n1); set('WAYSTONE_PACK_SIZE', 'packSize', n1); set('WAYSTONE_MAGIC_MONSTERS', 'magicMonsters', n1);
      set('WAYSTONE_RARE_MONSTERS', 'rareMonsters', n1); set('WAYSTONE_DROP_CHANCE', 'dropChance', n1); set('WAYSTONE_RARITY', 'itemRarity', n1); set('WAYSTONE_EFFECTIVENESS', 'monsterEff', n1); set('WAYSTONE_MONSTER_RARITY', 'monsterRarity', n1);
      const so = pr('SOCKETS', l); if (so !== null) { it.sockets = (so.match(/[SG]/g) || []).length; isProp = true; }
      if (l.startsWith(S.REQUIRES) || l === S.REQUIREMENTS) isProp = true;
      const gr = pr('GRANTS_SKILL', l);
      if (gr !== null) { it.grants = gr; isProp = true; pushMod(it, { type: 'implicit', plain: true, quiet: true }, [l], lang); }
    }
    if (isProp) continue;
    if (!sawLevel && it.rarity !== 'gem' && !sec.some(l => l.startsWith('{') || /\((enchant|rune|implicit)\)$/.test(l))) continue;
    if (['currency', 'gem'].includes(it.rarity)) continue;
    // modificadores
    if (sec.some(l => l.startsWith('{'))) {
      for (const l of sec) {
        const b = l.match(/^\{\s*(.*?)\s*\}$/);
        if (b) { flush(); lastBrace = parseBrace(b[1], S, lang); if (lastBrace.affix) (it.sides ??= []).push(lastBrace.affix); } else buffer.push(l);
      }
      flush();
    } else pushMod(it, { type: sec.some(l => tagOf(l)) ? null : 'explicit', plain: true, quiet: true }, sec, lang);
  }
  derive(it);
  return it;
}

function tagOf(l) { const m = l.match(/\s\(([^()]+)\)$/); return m && TAG[m[1].toLowerCase()]; }

function parseBrace(s, S, lang) {
  const o = { type: 'explicit', affix: null, tags: [] };
  const [left, ...tags] = s.split(' — '); o.tags = tags.join(', ').split(', ').filter(Boolean);
  const nm = left.match(/"([^"]*)"/); if (nm) o.name = nm[1];
  const t = left.match(/\((?:Tier|Nível|Rank|Classe|Grau): ?(\d+)\)/); if (t) o.tier = +t[1];
  const has = k => S[k] && left.toLowerCase().includes(S[k].replace(/:$/, '').toLowerCase());
  if (has('IMPLICIT_MODIFIER')) o.type = 'implicit';
  else if (has('CORRUPTED_MODIFIER') || has('ENCHANT_MODIFIER')) o.type = 'enchant';
  if (has('PREFIX_MODIFIER') || /Prefix|Prefixo/.test(left)) o.affix = 'P';
  else if (has('SUFFIX_MODIFIER') || /Suffix|Sufixo/.test(left)) o.affix = 'S';
  if (/Fractured|Rompido|Fraturado/.test(left)) o.type = 'fractured';
  else if (/Desecrated|Profanado/.test(left)) o.type = 'desecrated';
  else if (/Crafted|Criou|Criado/.test(left)) o.type = 'crafted';
  if (has('UNIQUE_MODIFIER')) o.unique = true;
  return o;
}

/** A linha em inglês, com os mesmos números: o motor de cálculo e os personagens importados só usam inglês. */
function english({ st, m, rolls }) {
  const e = st.m.find(x => !!x.g === !!m.g && x.v === m.v) || st.m.find(x => !!x.g === !!m.g) || st.m[0]; let i = 0;
  return e.s.replace(/([+-]?)#/g, (_, s) => { const r = rolls[i++]; return !r ? s + '#' : (r.v >= 0 && (s === '+' || /^\+/.test(r.raw)) ? '+' : '') + r.v; });
}
function pushMod(it, info, lines, lang) {
  const clean = lines.map(l => {
    const tag = tagOf(l);
    return { tag, t: (tag ? l.replace(/\s\([^()]+\)$/, '') : l).replace(/ — (Unscalable Value|Valor não escalável)$/i, '') };
  });
  for (let i = 0; i < clean.length;) {
    let hit = null, used = 1;
    for (let k = Math.min(5, clean.length - i); k >= 1; k--) {
      const m = matchStat(clean.slice(i, i + k).map(c => c.t).join('\n'), lang);
      if (m) { hit = m; used = k; break; }
    }
    const type = clean[i].tag || info.type || 'explicit';
    if (hit) {
      const vals = hit.rolls;
      const has = vals.length > 0;
      const avg = f => vals.reduce((a, r) => a + f(r), 0) / vals.length;
      const mod = { ref: hit.st.r, ...(lang !== 'en' ? { en: english(hit) } : {}), text: clean.slice(i, i + used).map(c => c.t.replace(new RegExp(RANGE.source, 'g'), '')).join('\n'), type, tier: info.tier, affix: info.affix, name: info.name, unique: info.unique,
        negate: hit.negate, option: hit.option, value: has ? avg(r => r.v) : (hit.fixed !== undefined && !hit.st.opt ? hit.fixed : null), ids: hit.st.t[type] || hit.st.t[type === 'crafted' || type === 'fractured' || type === 'desecrated' ? 'explicit' : type] || Object.values(hit.st.t)[0] || [] };
      if (has && vals.some(r => r.lo !== null)) {
        mod.lo = avg(r => (r.lo ?? r.v)); mod.hi = avg(r => (r.hi ?? r.v));
        if (mod.lo > mod.hi) [mod.lo, mod.hi] = [mod.hi, mod.lo];
      }
      it.mods.push(mod);
    } else if (!info.quiet) it.unknown.push(clean[i].t);
    i += used;
  }
}

function longestBase(name, lang) {
  let best = null, len = 0;
  for (const src of lang === 'en' ? ['en'] : [lang, 'en']) for (const [n, arr] of G.byName[src]) {
    if (n.length > len && name.includes(n)) { const x = arr.find(a => a.s === 'I'); if (x) { best = x; len = n.length; } }
    if (best && src === lang) continue;
  }
  return best;
}

function derive(it) {
  const p = it.props;
  // o site filtra a defesa como se a peça já tivesse 20% de qualidade (que multiplica à parte dos aumentos locais)
  if (!it.flags.corrupted && !it.flags.mirrored && it.rarity !== 'unique' && (p.quality || 0) < 20) for (const k of ['ar', 'ev', 'es']) if (p[k]) p[k + '20'] = Math.round(p[k] / (1 + (p.quality || 0) / 100) * 1.2);
  if (p.aps) {
    const ele = p.eleSum || (p.fire || 0) + (p.cold || 0) + (p.light || 0);
    p.pdps = (p.phys || 0) * p.aps; p.edps = ele * p.aps; p.cdps = (p.chaos || 0) * p.aps; p.dps = p.pdps + p.edps + p.cdps;
    // dano físico com 20% de qualidade
    if (!it.flags.corrupted && !it.flags.mirrored && p.phys && (p.quality || 0) < 20 && it.rarity !== 'unique') {
      const inc = it.mods.filter(m => m.ref === '#% increased Physical Damage').reduce((a, m) => a + (m.value || 0), 0);
      // no PoE 2 a qualidade multiplica à parte dos aumentos locais
      p.pdps20 = p.pdps / (1 + (p.quality || 0) / 100) * 1.2; p.incPhys = inc;
    }
  }
}

module.exports = { parseItem, matchStat, detectLang, toNum };
