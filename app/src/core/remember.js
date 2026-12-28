'use strict';
// Escolhas do usuário na avaliação: lembra o que ele liga e desliga por tipo de item e monta o modo "mais barato".
const F = require('./filters');
const group = it => (it.uniq ? 'U:' + it.uniq.n : it.category || it.itemClass || '');
const NUMS = ['ilvl', 'quality', 'sockets', 'gemLevel', 'gemSockets'];
/** Tudo que tem caixa de marcar, com uma chave estável. */
function boxes(m) { const o = []; for (const k of NUMS) if (m.misc?.[k]) o.push(['m:' + k, m.misc[k]]); for (const p of m.props || []) o.push(['p:' + p.key, p]); for (const s of m.stats || []) if (s.ref) o.push([`s:${s.type}:${s.ref}`, s]); return o; }
const base = (it, mode, S) => F.buildFilters(it, { mode: ['broad', 'exact', 'craft'].includes(mode) ? mode : 'quick', quickPct: S.quickPct, broadPct: S.broadPct, listing: S.listing });
/** Modelo da busca. mode 'cheap': o mais barato do mesmo item, sem olhar atributos. */
function build(it, mode, S) {
  const m = base(it, mode, S); if (m.bulk) return m;
  if (mode === 'cheap') { m.mode = 'cheap'; m.stats = m.stats.filter(s => !s.open); for (const [, b] of boxes(m)) b.on = false; if (!m.misc.mapTier) m.useBase = true; return m; }
  if (mode === 'exact' || mode === 'craft') return m; const t = S.remember !== false && S.memo?.[group(it)]; if (t) { for (const [k, b] of boxes(m)) if (t[k] !== undefined && !!b.on !== t[k]) { b.on = t[k]; m.mine = true; } if (t.base !== undefined && m.baseRef && !m.name) m.useBase = t.base; } return m;
}
/** Compara a busca feita com o padrão e devolve a memória atualizada, ou null se nada mudou. */
function learn(it, m, S) {
  if (S.remember === false || m.bulk || m.mode === 'cheap' || m.mode === 'exact' || m.mode === 'craft') return null; const g = group(it); if (!g) return null; const d = base(it, m.mode, S), def = new Map(boxes(d)), old = S.memo?.[g] || {}, t = { ...old };
  for (const [k, b] of boxes(m)) { const x = def.get(k); if (!x || b.skip) continue; if (!!b.on !== !!x.on) t[k] = !!b.on; else delete t[k]; } if (!m.name && m.baseRef) { if (!!m.useBase !== !!d.useBase) t.base = !!m.useBase; else delete t.base; }
  if (JSON.stringify(t) === JSON.stringify(old)) return null; const memo = { ...S.memo }; delete memo[g]; if (Object.keys(t).length) memo[g] = t; const ks = Object.keys(memo); for (const k of ks.slice(0, Math.max(0, ks.length - 200))) delete memo[k]; return memo;
}
/** Leva para outra busca o que o usuário ligou ou desligou nesta. */
function carry(it, from, to, S) { if (!from || ![from.mode, to.mode].every(m => m === 'quick' || m === 'broad')) return to; const was = new Map(boxes(base(it, from.mode, S))), now = new Map(boxes(to)); for (const [k, b] of boxes(from)) { const x = was.get(k), y = now.get(k); if (x && y && !b.skip && !!x.on !== !!b.on) y.on = !!b.on; } return to; }
/** Esquece as escolhas deste tipo de item e volta à seleção do app. */
function forget(it, S) { const memo = { ...S.memo }; delete memo[group(it)]; return memo; }
module.exports = { build, learn, carry, forget, boxes };
