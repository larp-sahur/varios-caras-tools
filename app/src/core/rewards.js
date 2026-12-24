'use strict';
// Linhas de OCR (Expedition, Well of Souls) -> itens ou modificadores conhecidos.
const G = require('./gamedata');
const { matchStat } = require('./parser');
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`´]/g, "'").replace(/[^a-z0-9' ()]/g, ' ').replace(/\s+/g, ' ').trim();
const grams = s => { const g = new Map(), t = ` ${s} `; for (let i = 0; i < t.length - 1; i++) { const k = t.slice(i, i + 2); g.set(k, (g.get(k) || 0) + 1); } return g; };
function dice(a, b, na, nb) { let c = 0; for (const [k, v] of a) c += Math.min(v, b.get(k) || 0); return 2 * c / (na + nb); }

let names;
function nameIndex() {
  if (names) return names; names = [];
  for (const it of G.items) if (it.t || it.x) for (const [l, n] of [['en', it.n], ['pt', it.p]]) if (n) { const f = fold(n); names.push({ it, l, f, g: grams(f), n: f.length + 1 }); }
  return names;
}
function parseQty(text) {
  let t = text.trim(), m;
  if ((m = /^\W*([0-9IloO|!]{1,3})\s*[xX×]\s*(.+)$/.exec(t))) { const q = +m[1].replace(/[Il|!]/g, '1').replace(/[oO]/g, '0'); if (q) return { q, name: m[2] }; }
  if ((m = /^(.+?)\s*[xX×]\s*(\d{1,3})\W*$/.exec(t)) || ((m = /^(.+?)\s*\((\d{1,3})\)\W*$/.exec(t)))) return { q: +m[2] || 1, name: m[1] };
  return { q: 1, name: t };
}
function matchItem(text, min = 0.78) {
  const { q, name } = parseQty(text); const f = fold(name); if (f.length < 5) return null;
  const g = grams(f), n = f.length + 1; let best = null, second = 0;
  for (const c of nameIndex()) {
    if (Math.abs(c.n - n) > Math.max(5, n * 0.4)) continue;
    // nível/tier entre parênteses precisa bater
    const a = f.match(/\d+/)?.[0], b = c.f.match(/\d+/)?.[0]; if (a && b && a !== b) continue;
    const s = c.f === f ? 1 : dice(g, c.g, n, c.n);
    if (!best || s > best.s) { if (best && best.it !== c.it) second = best.s; best = { it: c.it, s }; } else if (c.it !== best.it && s > second) second = s;
  }
  return best && best.s >= min && (best.s === 1 || best.s - second > 0.02) ? { item: best.it, qty: q, score: best.s } : null;
}

let statIdx;
const statKey = s => fold(s.replace(/#/g, ' ').replace(/[+%-]/g, ' ').replace(/\d+([.,]\d+)?/g, ' '));
function matchMod(text) {
  const clean = text.replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  for (const l of ['en', 'pt']) { const m = matchStat(clean, l); if (m) return { ref: m.st.r, st: m.st, value: m.rolls.length ? m.rolls.reduce((a, r) => a + r.v, 0) / m.rolls.length : null, negate: m.negate, option: m.option, score: 1 }; }
  if (!statIdx) { statIdx = []; for (const st of G.stats) if (st.t.explicit || st.t.desecrated) for (const m of [...st.m, ...(st.p || [])]) { const f = statKey(m.s); if (f.length > 5) statIdx.push({ st, f, g: grams(f), n: f.length + 1, neg: !!m.g, v: m.v, h: (m.s.match(/#/g) || []).length }); } }
  const f = statKey(clean); if (f.length < 8) return null; const g = grams(f), n = f.length + 1; let best = null;
  for (const c of statIdx) { if (Math.abs(c.n - n) > 8) continue; const s = dice(g, c.g, n, c.n); if (!best || s > best.s) best = { c, s }; }
  if (!best || best.s < 0.85) return null;
  const nums = (clean.match(/\d+(?:[.,]\d+)?/g) || []).map(x => +x.replace(',', '.')).slice(0, best.c.h);
  return { ref: best.c.st.r, st: best.c.st, value: nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null, negate: best.c.neg, option: best.c.st.opt ? best.c.v : undefined, score: best.s };
}
module.exports = { matchItem, matchMod, parseQty, fold };
