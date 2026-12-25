'use strict';
// Engenharia reversa de builds: lê códigos do Path of Building colados pelo usuário, acha o que os itens têm em comum
// e transforma isso em buscas (demanda) e em alvos para o simulador de craft.
const G = require('./gamedata'), C = require('./craft'), { matchStat } = require('./parser'), { CATEGORY } = require('./filters'); const { tr, getLang } = require('./i18n');
const LIFE = '+# total maximum Life', RES = '#% total Elemental Resistance';
const GROUP = { 'armour.helmet': 'helmets', 'armour.chest': 'chests', 'armour.gloves': 'gloves', 'armour.boots': 'boots', 'accessory.ring': 'rings', 'accessory.amulet': 'amulets', 'accessory.belt': 'belts', 'weapon.bow': 'bows', 'armour.quiver': 'quivers', 'weapon.onesword': 'swords', 'weapon.twosword': 'swords' };
const SKILL = /^#%? to Level of all .*Skills$/, WEAK = /Accuracy|Thorns|Stun|Attributes?\b|Light Radius|to Strength|to Dexterity|to Intelligence|Requirement|Regeneration|Regen|Flask|Charm|per enemy|on Kill|Leech|Presence|Reflect|increased Armour$|Bleeding|Poison on you|Freeze on you|Ignite Duration on you/i;
const codes = t => [...new Set(String(t || '').match(/(?<![A-Za-z0-9+/_-])e[NJFA][A-Za-z0-9+/_-]{300,}={0,2}/g) || [])];
const bytes = c => { const s = atob(c.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')); return Uint8Array.from(s, x => x.charCodeAt(0)); };
const unx = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const attr = (t, k) => { const m = t.match(new RegExp(`\\s${k}="([^"]*)"`)); return m ? unx(m[1]) : ''; };
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0; return h.toString(36); };

/** Um item no formato do Path of Building. Só os modificadores do próprio item; runas, encantos e implícitos ficam de fora. */
function readItem(raw) {
  const l = unx(raw.replace(/<[^>]*>/g, '')).split('\n').map(x => x.trim()).filter(Boolean), r = (l[0] || '').match(/^Rarity: (\w+)/); if (!r) return null; const rarity = r[1].toLowerCase(), at = l.findIndex(x => /^Implicits: \d+/.test(x)); if (!['rare', 'unique'].includes(rarity) || at < 0) return null;
  const base = (l[2] || '').replace(/^Superior /, ''), info = G.find(base, 'I'), skip = +l[at].slice(11), feats = {}, mods = []; if (rarity === 'unique') { const u = (G.byName.en.get(l[1]) || []).find(i => i.s === 'U'); return u ? { rarity, name: u.n, base: u.b } : null; } if (!info?.c || !CATEGORY[info.c]) return null;
  for (const x of l.slice(at + 1 + skip)) {
    const tag = (x.match(/^(\{[^}]*\})+/) || [''])[0]; if (/\{(rune|enchant|implicit)\}/.test(tag)) continue; const f = +(tag.match(/\{range:([\d.]+)/) || [0, 0.5])[1]; const text = x.slice(tag.length).replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, b) => String(Math.round((+a + (b - a) * f) * 100) / 100)); mods.push(text.replace(/[+-]?\d+(?:\.\d+)?/g, '#').trim()); const m = matchStat(text); if (!m || m.negate || !m.rolls.length || m.option !== undefined) continue; const v = m.rolls.reduce((a, q) => a + q.v, 0) / m.rolls.length, k = m.st.r; const add = (key, n) => { feats[key] = (feats[key] || 0) + n; };
    if (k === '# to maximum Life') add(LIFE, v); else if (/^#% to (Fire|Cold|Lightning) Resistance$/.test(k)) add(RES, v); else if (k === '#% to all Elemental Resistances') add(RES, v * 3); else if (m.st.t.explicit && v > 0) add(k, v);
  }
  return { rarity, base: info.n, cls: info.c, feats, ...(['Boots', 'Helmet', 'Body Armour'].includes(info.c) ? { mods } : {}) };
}
/** Nome de quem é a build, se o usuário copiou a conta ("Zizaran#6796") ou o endereço da página do personagem. O código em si não traz nome. */
function whoIs(t) { t = String(t || '').trim(); const u = [...t.matchAll(/poe\.ninja\/poe2\/(?:builds\/[^\s?#]*?\/character|profile)\/([^/\s?#]+)/g)].at(-1), a = [...t.matchAll(/(?:^|\s)([^\s#<>]{2,40})#\d{3,5}(?=\s|$)/g)].at(-1); let n = u ? u[1] : a ? a[1] : ''; try { n = decodeURIComponent(n); } catch { /* fica como veio */ } return n.replace(/-\d{3,5}$/, '').slice(0, 40); }
/** Nome do personagem no endereço da página dele no poe.ninja (…/character/conta/personagem ou …/profile/conta/…/character/personagem). */
function charIn(t) { const m = [...String(t || '').matchAll(/poe\.ninja\/[^\s?#]*?\/character\/([^/\s?#]+)(?:\/([^/\s?#]+))?/g)].at(-1); if (!m) return ''; let n = m[2] || (/\/profile\//.test(m[0]) ? m[1] : ''); try { n = decodeURIComponent(n); } catch { /* fica como veio */ } return n.trim().slice(0, 40); }
/** Primeira gema do grupo principal, para reconhecer a build. */
function mainSkill(xml, b) { const act = attr((xml.match(/<Skills\b[^>]*>/) || [''])[0], 'activeSkillSet'), sets = [...xml.matchAll(/<SkillSet\b([^>]*)>([\s\S]*?)<\/SkillSet>/g)], body = (sets.find(s => attr(s[1], 'id') === act) || sets[0])?.[2] || xml, g = [...body.matchAll(/<Skill\b[^>]*>([\s\S]*?)<\/Skill>/g)][(+attr(b, 'mainSocketGroup') || 1) - 1]; return g ? attr((g[1].match(/<Gem\b[^>]*>/) || [''])[0], 'nameSpec').slice(0, 40) : ''; }
/** Uma build a partir do XML. */
function readBuild(xml) {
  const b = (xml.match(/<Build\b[^>]*>/) || [''])[0]; if (!/<PathOfBuilding/.test(xml) || !b) return null; const all = new Map(); for (const m of xml.matchAll(/<Item\b([^>]*)>([\s\S]*?)<\/Item>/g)) { const it = readItem(m[2]); if (it) all.set(attr(m[1], 'id'), it); }
  const act = attr((xml.match(/<Items\b[^>]*>/) || [''])[0], 'activeItemSet'), sets = [...xml.matchAll(/<ItemSet\b([^>]*)>([\s\S]*?)<\/ItemSet>/g)], set = sets.find(s => attr(s[1], 'id') === act) || sets[0]; let items = [...all.values()];
  if (set) { const ids = new Set([...set[2].matchAll(/<(?:Slot|SocketIdURL)\b[^>]*>/g)].map(s => attr(s[0], 'itemId')).filter(i => i && i !== '0')); const on = [...all].filter(([i, it]) => ids.has(i) || it.cls === 'Jewel').map(x => x[1]); if (on.length) items = on; }
  if (!items.length) return null; const asc = attr(b, 'ascendClassName'); return { id: hash(JSON.stringify(items)), skill: mainSkill(xml, b), cls: asc && asc !== 'None' ? asc : attr(b, 'className') || '?', level: +attr(b, 'level') || 0, items, at: Date.now() };
}
/** Lê todos os códigos de um texto. `inflate`: bytes comprimidos -> texto. */
async function readAll(text, inflate) { const out = []; let bad = 0, from = 0; for (const c of codes(text).slice(0, 60)) { const at = text.indexOf(c, from), who = whoIs(text.slice(from, at)); from = at + c.length; try { const b = readBuild(await inflate(bytes(c))); if (b) out.push(who ? { ...b, name: who } : b); else bad++; } catch { bad++; } } return { builds: out, bad }; }

const q25 = v => { v = [...v].sort((a, b) => a - b); return v[Math.floor((v.length - 1) * 0.25)]; };
const st = ref => G.statByRef.get(ref);
const words = ref => { if (ref === LIFE) return tr('life'); if (ref === RES) return tr('resistances'); return null; };
const phrase = (ref, min) => { const w = words(ref); if (w) return `${w} ${min}+`; const s = st(ref), l = getLang() === 'pt' && s.p?.[0]?.s; let first = true; return (l || ref).replace(/#(%?)/g, (_, p) => { if (first) { first = false; return min + p + '+'; } return '…' + p; }).replace(/\+\+/g, '+').replace(/^\+/, ''); };
const clsN = c => (getLang() === 'pt' ? tr(c) : c);
/** Alvos por tipo de item: o que as builds coladas têm em comum, com a menor exigência que ainda serve para a maioria. */
function targets(builds, model, BASES, max = 12) {
  const by = new Map(), uq = new Map(); for (const b of builds) for (const it of b.items) { if (it.rarity === 'unique') { const u = uq.get(it.name) || { name: it.name, base: it.base, b: new Set() }; u.b.add(b.id); uq.set(it.name, u); continue; } const sk = Object.keys(it.feats).filter(k => SKILL.test(k)).sort((x, y) => it.feats[y] - it.feats[x])[0] || '', k = it.cls + '|' + sk; const g = by.get(k) || { cls: it.cls, sk, its: [], b: new Set() }; g.its.push(it); g.b.add(b.id); by.set(k, g); }
  const out = [], bases = new Map(); const groups = [...by.values()].map(g => { const n = g.its.length, f = {}; for (const it of g.its) for (const k in it.feats) (f[k] ??= []).push(it.feats[k]); const boots = g.cls === 'Boots', w = k => (SKILL.test(k) ? 3 : k === LIFE || k === RES ? 1.25 : boots && /Movement Speed/.test(k) ? 2 : WEAK.test(k) ? 0.25 : 1), pick = Object.entries(f).filter(([k, v]) => v.length >= Math.max(1, n * 0.35) && w(k) >= 1).sort((a, b) => b[1].length * w(b[0]) - a[1].length * w(a[0])).slice(0, 3); return { ...g, pick: pick.map(([k, v]) => [k, SKILL.test(k) || /Movement Speed/.test(k) ? Math.floor(q25(v)) : Math.max(1, Math.floor(q25(v) * 0.85))]) }; }).filter(g => g.pick.length).sort((a, b) => b.b.size - a.b.size || b.its.length - a.its.length).slice(0, max);
  for (const g of groups) {
    const cat = CATEGORY[g.cls], group = GROUP[cat] || cat, label = `${clsN(g.cls)}: ${g.pick.map(([k, v]) => phrase(k, v)).join(', ')}`, stats = g.pick.map(([k, v]) => ({ on: true, ref: k, types: st(k).t, type: k === LIFE || k === RES ? 'pseudo' : 'explicit', min: String(v) }));
    const cnt = {}; for (const it of g.its) if (C.BASE.has(it.base)) cnt[it.base] = (cnt[it.base] || 0) + 1; let bs = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]); if (!bs.length) bs = (BASES[group] || []).slice(0, 2);
    out.push({ id: 'build:' + g.cls + ':' + g.pick.map(x => x.join('=')).join('|'), kind: 'done', build: true, group, name: label, label, sub: '', cls: g.cls, goal: g.pick, bases: bs, uses: g.b.size, model: model({ cat, rarity: 'nonunique', stats }) }); if (g.cls !== 'Jewel') for (const b of bs) if (!bases.has(b)) bases.set(b, { group, boots: g.cls === 'Boots' });
  }
  for (const u of [...uq.values()].sort((a, b) => b.b.size - a.b.size).slice(0, 8)) out.push({ id: 'uniq:' + u.name, kind: 'done', build: true, uniq: true, group: 'uniques', name: u.name, label: u.name, sub: '', uses: u.b.size, model: { ...model({ rarity: 'unique', base: u.base }), name: u.name } });
  return { list: out, bases };
}

// ---------- craft: chance de cada roteiro chegar ao alvo
const ex = (k, n) => Array(n).fill('exalt' + k); const WHITE = { alch: ['alch', ...ex(0, 2)], alchG: ['alch', ...ex(1, 2)], great: ['trans1', 'aug1', 'regal1', ...ex(1, 3)], perf: ['trans2', 'aug2', 'regal2', ...ex(2, 3)] }, SPEED = { low: ['aug0', 'regal0', ...ex(0, 3)], great: ['aug1', 'regal1', ...ex(1, 3)], perf: ['aug2', 'regal2', ...ex(2, 3)] };
const sum = (t, re) => { let s = 0; for (const m of t.matchAll(re)) s += m.slice(1).reduce((a, x) => a + +x, 0) / (m.length - 1); return s; };
function checker(goal) {
  const r = goal.map(([k, min]) => { if (k === RES) return t => sum(t, /\+(\d+)% to (?:Fire|Cold|Lightning) Resistance/g) + 3 * sum(t, /\+(\d+)% to all Elemental Resistances/g) >= min; const re = new RegExp('^\\+?' + (k === LIFE ? '# to maximum Life' : k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/#/g, '\\+?([\\d.]+)') + '$', 'gm'); return t => sum(t, re) >= min; }); return t => r.every(f => f(t));
}
/** Simula em partes pequenas para não travar o app. Devolve { base: [[roteiro, chance, gastos]] } como em odds.json. */
async function simulate(t, N = 2000, pause = () => new Promise(r => setTimeout(r, 0)), R = Math.random) {
  const ok = checker(t.goal), out = {}; for (const b of t.bases) { if (!C.BASE.has(b)) continue; let start = t.start || C.make(b, 82); const boots = t.cls === 'Boots'; if (boots && !t.start) { const m = C.M.find(x => x.key === 'P:MovementVelocity' && /35%/.test(x.text)); if (m) start = { ...start, rarity: 'magic', mods: [C.roll(m, () => 0.99)] }; }
    const rs = []; for (const [r, steps] of Object.entries(boots || t.start ? SPEED : WHITE)) { let hit = 0; const use = {}; for (let n = 0; n < N; n++) { if (n % 200 === 0) await pause(); let it = start; for (const s of steps) { const x = C.apply(it, s, {}, R); if (!x) continue; it = x; const nm = C.BY.get(s).name; use[nm] = (use[nm] || 0) + 1; if (it.rarity === 'rare' && ok(C.view(it).mods.map(m => m.text).join('\n'))) { hit++; break; } } } if (hit >= 5) rs.push([r, hit / N, Object.fromEntries(Object.entries(use).map(([k, v]) => [k, v / N]))]); } if (rs.length) out[b] = rs; } return out;
}
module.exports = { raw: { attr, unx, bytes, codes, hash }, whoIs, charIn, phrase, codes, readItem, readBuild, readAll, targets, simulate, checker, WHITE, SPEED };
