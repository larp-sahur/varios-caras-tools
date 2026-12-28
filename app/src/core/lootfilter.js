'use strict';
// Aba Filter: filtro de itens do jogo. A base é o filtro do NeverSink (MIT), com 7 níveis e vários estilos; por cima entram as escolhas do usuário,
// guardadas pela etiqueta de cada regra ($type e $tier). Assim elas continuam valendo ao trocar de nível, de estilo ou de versão.
// Regras do formato: https://www.pathofexile.com/item-filter/about
const zlib = require('zlib');
const LEVELS = ['0-SOFT', '1-REGULAR', '2-SEMI-STRICT', '3-STRICT', '4-VERY-STRICT', '5-UBER-STRICT', '6-UBER-PLUS-STRICT'];
/** Ações de aparência, na ordem em que são escritas. */
const LOOK = ['SetFontSize', 'SetTextColor', 'SetBorderColor', 'SetBackgroundColor', 'PlayAlertSound', 'PlayAlertSoundPositional', 'CustomAlertSound', 'CustomAlertSoundOptional', 'PlayEffect', 'MinimapIcon', 'DisableDropSound', 'EnableDropSound', 'DisableDropSoundIfAlertSound', 'EnableDropSoundIfAlertSound'];
const NUM = { StackSize: 'stack', ItemLevel: 'ilvl', AreaLevel: 'area', Quality: 'q', WaystoneTier: 'tier', GemLevel: 'gem', UnidentifiedItemTier: 'un', Sockets: 'sockets', Width: 'w', Height: 'h', BaseArmour: 'ar', BaseEvasion: 'ev', BaseEnergyShield: 'es', DropLevel: 'drop', BaseWard: 'ward', CorruptedMods: 'cmods' };
const BOOL = { Corrupted: 'corrupted', Mirrored: 'mirrored', Identified: 'identified', AnyEnchantment: 'ench', TwiceCorrupted: 'twice', IsVaalUnique: 'vaal', HasVaalUniqueMod: 'vaalMod', AlwaysShow: 'always', HasImplicitMod: 'imp', FracturedItem: 'fractured' };
const CONDS = [...Object.keys(NUM), ...Object.keys(BOOL), 'Class', 'BaseType', 'Rarity', 'HasExplicitMod', 'HasEnchantment', 'Continue'], RAR = ['Normal', 'Magic', 'Rare', 'Unique'];
const COLORS = ['Red', 'Green', 'Blue', 'Brown', 'White', 'Yellow', 'Cyan', 'Grey', 'Orange', 'Pink', 'Purple'], SHAPES = ['Circle', 'Diamond', 'Hexagon', 'Square', 'Star', 'Triangle', 'Cross', 'Moon', 'Raindrop', 'Kite', 'Pentagon', 'UpsideDownHouse'];
const word = l => l.split(/\s/, 1)[0], names = l => [...l.matchAll(/"([^"]*)"/g)].map(m => m[1]), clean = s => String(s).replace(/["\r\n]/g, '').trim();

/** Lê um filtro: seções e blocos, inclusive os desligados com # na frente. */
function parse(text) {
  const rules = []; let sec = null, cur = null; const secs = [];
  for (const raw of String(text).replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const w = raw.match(/^# !! Waypoint\s+\S+?\s*:\s*"([^"]+)"\s*:\s*"([^"]+)"/); if (w) { sec = secs.push([w[1], w[2]]) - 1; cur = null; continue; }
    const b = raw.match(/^(#?)(Show|Hide|Minimal)\b\s*(?:#\s*(.*))?$/);
    if (b) { const type = b[3]?.match(/\$type->(\S+)/)?.[1], tier = b[3]?.match(/\$tier->(\S+)/)?.[1]; cur = { k: type && tier ? type + '|' + tier : '', sec, act: b[1] ? 'off' : b[2] === 'Hide' ? 'hide' : 'show', kind: b[2] === 'Hide' ? 'hide' : 'show', cond: [], look: {} }; rules.push(cur); continue; }
    if (!raw.trim()) { if (cur?.cond.length || (cur && Object.keys(cur.look).length)) cur = null; continue; }
    if (!cur) continue; if (raw[0] === '#' && cur.act !== 'off') continue;
    const l = raw.replace(/^#/, '').replace(/\s#[^"]*$/, '').trim(); if (!l || l[0] === '#') continue; const n = word(l);
    if (LOOK.includes(n)) cur.look[n] = l.slice(n.length).trim(); else cur.cond.push(l);
  }
  const ver = text.match(/^# VERSION:\s*(\S+)/m)?.[1] || '';
  return { ver, type: text.match(/^# TYPE:\s*(\S+)/m)?.[1] || '', style: (text.match(/^# STYLE:\s*(\S+)/m)?.[1] || '').toUpperCase(), secs, rules };
}
const ACT = ['show', 'hide', 'off'];
/** Junta os níveis e estilos num só arquivo. `files`: [{ level, style, text }]; o estilo '' é o padrão. */
function pack(files) {
  const base = files.find(f => !f.style && f.level === 0); if (!base) throw new Error('base'); const b = parse(base.text), looks = [], at = new Map(), key = b.rules.map(r => r.k); if (new Set(key).size !== key.length || key.includes('')) throw new Error('etiquetas');
  const id = o => { const s = JSON.stringify(o); if (!at.has(s)) at.set(s, looks.push(o) - 1); return at.get(s); }, styles = {};
  for (const f of files) {
    const p = f === base ? b : parse(f.text); if (p.rules.length !== key.length || p.rules.some((r, i) => r.k !== key[i])) throw new Error('regras diferentes: ' + f.style + ' ' + f.level);
    if (p.rules.some((r, i) => r.cond.join('\n') !== b.rules[i].cond.join('\n'))) throw new Error('condições diferentes: ' + f.style + ' ' + f.level);
    (styles[f.style] ??= [])[f.level] = { a: p.rules.map(r => ACT.indexOf(r.act)).join(''), l: p.rules.map(r => id(r.look)) };
  }
  for (const [s, l] of Object.entries(styles)) if (l.filter(Boolean).length !== LEVELS.length) throw new Error('faltam níveis: ' + s);
  return { v: 1, ver: b.ver, secs: b.secs, rules: b.rules.map(r => ({ k: r.k, s: r.sec, c: r.cond })), looks, styles };
}
/** Lê o pacote .tar.gz do repositório e devolve os filtros de todos os níveis e estilos. */
function untar(gz) {
  const b = zlib.gunzipSync(gz, { maxOutputLength: 80e6 }), out = []; let long = '';
  for (let p = 0; p + 512 <= b.length;) {
    const s = (a, n) => b.toString('utf8', p + a, p + a + n).replace(/\0.*$/s, ''), size = parseInt(s(124, 12), 8) || 0, t = String.fromCharCode(b[p + 156]); if (!b[p]) break; const body = b.subarray(p + 512, p + 512 + size);
    if (t === 'x') long = body.toString('utf8').match(/^\d+ path=(.*)$/m)?.[1] || ''; else if (t === 'L') long = body.toString('utf8').replace(/\0.*$/s, ''); else if (t !== 'g') { if (t === '0' || t === '\0') out.push([long || [s(345, 155), s(0, 100)].filter(Boolean).join('/'), body]); long = ''; }
    p += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
function fromTar(gz) {
  const files = []; for (const [n, body] of untar(gz)) { const m = n.match(/^[^/]+\/(?:\(STYLE\) ([A-Z0-9-]+)\/)?NeverSink's filter 2 - (\d-[A-Z-]+)(?: \([a-z0-9-]+\) ?)?\.filter$/); if (m && LEVELS.includes(m[2])) files.push({ style: m[1] || '', level: LEVELS.indexOf(m[2]), text: body.toString('utf8') }); }
  return pack(files);
}

const blank = (name = 'Vários Caras') => ({ name, level: 2, style: '', edits: {}, own: [], raw: '', opt: {} });
/** Só mexe na lista de bases de uma linha BaseType. */
const withBases = (l, e) => { const del = new Set(e.del || []), n = names(l).filter(x => !del.has(x)); for (const a of e.add || []) if (!n.includes(a)) n.push(a); return n.length ? l.slice(0, l.indexOf('"')) + n.map(x => `"${x}"`).join(' ') : null; };
const scale = (s, v) => s.replace(/^("[^"]*"|\d+)(?:\s+(\d+))?/, (_, a, n) => `${a} ${Math.max(0, Math.min(300, Math.round((n ?? 100) * v / 100)))}`);
/** Aparência final: opções gerais por cima do estilo e da escolha da regra. Item escondido não faz som nem mostra feixe ou ícone. */
function finish(look, act, o) {
  const x = {}; for (const n of LOOK) if (look[n] !== undefined && look[n] !== null) x[n] = String(look[n]);
  if (x.SetFontSize && o.size && act !== 'hide') x.SetFontSize = String(Math.max(1, Math.min(45, +x.SetFontSize + o.size)));
  const snd = LOOK.filter(n => /Alert/.test(n) && !/Drop/.test(n)); if (act === 'hide' || o.mute) for (const n of snd) delete x[n]; else if (o.vol !== undefined && o.vol !== 100) for (const n of snd) if (x[n] && !/^"?None/.test(x[n])) x[n] = scale(x[n], o.vol);
  if (act !== 'hide') { if (o.min && +(x.SetFontSize || 32) < o.min) x.SetFontSize = String(o.min); if (o.alpha < 100 && x.SetBackgroundColor) { const c = x.SetBackgroundColor.split(/\s+/); c[3] = String(Math.min(+(c[3] ?? 255), Math.round(255 * o.alpha / 100))); x.SetBackgroundColor = c.join(' '); } }
  if (o.notext) delete x.SetTextColor; if (o.noborder) delete x.SetBorderColor; if (o.nobg) delete x.SetBackgroundColor;
  if (act === 'hide' || o.nobeam) delete x.PlayEffect; if (act === 'hide' || o.noicon) delete x.MinimapIcon; return x;
}
/** Regras do NeverSink para esconder tipos de equipamento, desligadas de fábrica: a parte "My build" liga as que a pessoa pediu. */
const BUILD = /^endgame->conditionalhiders->(?:crafting|rare)\|(?:(hideweaponsbytype)|(ar|ev|es|arev|ares|eves)hider)$/;
function hider(r, o) {
  const m = r.k.match(BUILD), b = o.build; if (!m || !b) return null; let c = b.camp ? r.c.filter(l => l !== 'AreaLevel >= 65') : r.c;
  if (m[2]) return b.a?.includes(m[2]) ? c : null; const w = names(r.c.find(l => /^Class\b/.test(l)) || '').filter(n => b.w?.includes(n)); if (!w.length) return null; return c.map(l => (/^Class\b/.test(l) ? `Class == ${w.map(n => `"${n}"`).join(' ')}` : l));
}
/** As regras como vão para o arquivo, na ordem. O simulador usa esta mesma lista. */
function rules(P, prof) {
  const st = (P.styles[prof.style] || P.styles[''])[prof.level] || P.styles[''][0], o = prof.opt || {}, out = [];
  if (prof.raw?.trim()) for (const [i, r] of parse(prof.raw).rules.entries()) if (r.act !== 'off') out.push({ k: 'raw|' + i, own: true, act: r.act, cond: r.cond, look: r.look });
  for (const r of prof.own || []) out.push({ k: 'own|' + r.id, own: true, name: r.name, act: r.act, cond: r.cond, look: finish(r.look || {}, r.act, o) });
  if (prof.rawOnly) return out; // filtro de outro autor, trazido como texto: vale só ele
  P.rules.forEach((r, i) => {
    const e = prof.edits?.[r.k] || {}, was = ACT[+st.a[i]], style = P.looks[st.l[i]], look = { ...style, ...e.look }, cond = []; let act = e.act || was, empty = false; const hid = !e.act && !e.cond && hider(r, o); if (hid) act = 'hide';
    for (const l of e.cond || hid || r.c) { let x = e.num?.[l] || l; if (/^BaseType\b/.test(l) && (e.add?.length || e.del?.length)) { x = withBases(l, e); if (!x) { empty = true; continue; } } cond.push(x); }
    if (empty) act = 'off'; out.push({ k: r.k, s: r.s, act, was, empty, edited: Object.keys(e).length > 0, base: style, cond, look: finish(look, act, o) });
  });
  return out;
}
const block = r => `${r.act === 'hide' ? 'Hide' : 'Show'} # ${r.own ? '$type->custom $tier->' + clean(r.k.split('|')[1]) : `$type->${r.k.split('|')[0]} $tier->${r.k.split('|')[1]}`}\n${r.cond.filter(l => l !== 'Continue').map(l => `\t${l}\n`).join('')}${LOOK.filter(n => r.look[n] !== undefined).map(n => `\t${n} ${r.look[n]}`.trimEnd() + '\n').join('')}${r.cond.includes('Continue') ? '\tContinue\n' : ''}`;
const MARK = '# Vários Caras Tools';
function build(P, prof) {
  const l = rules(P, prof); let s = -1, out = `${MARK}: ${clean(prof.name)}\n# VERSION: ${P.ver}\n# TYPE: ${LEVELS[prof.level]}\n# STYLE: ${prof.style || 'DEFAULT'}\n#\n# Based on NeverSink's filter for Path of Exile 2, customized by the user in Vários Caras Tools.\n# https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2 - https://www.filterblade.xyz\n# MIT License, Copyright (c) 2026 NeverSink\n${LICENSE.split('\n').map(x => ('# ' + x).trimEnd()).join('\n')}\n\n`;
  for (const r of l) { if (r.act === 'off') continue; if (!r.own && r.s !== s) { s = r.s; if (P.secs[s]) out += `#${'='.repeat(60)}\n# ${P.secs[s][0]}\n#${'='.repeat(60)}\n\n`; } out += block(r) + '\n'; }
  return out.replace(/\n/g, '\r\n');
}
const LICENSE = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

// ---------- simulador
const cmp = (a, op, b) => op === '>=' ? a >= b : op === '<=' ? a <= b : op === '>' ? a > b : op === '<' ? a < b : op === '!' || op === '!=' ? a !== b : a === b;
/** Uma condição contra um item. null: condição que o simulador não conhece. */
function test(l, it) {
  const n = word(l), rest = l.slice(n.length).trim(), m = rest.match(/^(==|!=|>=|<=|=|!|<|>)?\s*(.*)$/s), op = m[1] || '', v = m[2], q = names(v), list = q.length ? q : v.split(/\s+/).filter(Boolean);
  if (n === 'Continue') return true;
  if (n === 'Class' || n === 'BaseType') { const x = (n === 'Class' ? it.cls : it.n) || '', hit = list.some(y => (op === '==' ? x === y : x.toLowerCase().includes(y.toLowerCase()))); return op === '!' || op === '!=' ? !hit : hit; }
  if (n === 'Rarity') { const a = RAR.indexOf(it.rarity || 'Normal'); return op && op !== '=' && op !== '==' ? list.every(y => cmp(a, op, RAR.indexOf(y))) : list.includes(RAR[a]); }
  if (NUM[n]) return list.some(y => cmp(+(it[NUM[n]] ?? 0), op, parseInt(y, 10)));
  if (BOOL[n]) return !!it[BOOL[n]] === /^true$/i.test(v.replace(/"/g, ''));
  if (n === 'HasExplicitMod' || n === 'HasEnchantment') { const have = (n === 'HasExplicitMod' ? it.mods : it.enchants) || [], c = rest.match(/^(==|!=|>=|<=|=|!|<|>)?\s*(\d+)?/), hits = q.filter(y => have.some(z => z.includes(y))).length; return c[2] ? cmp(hits, c[1] || '=', +c[2]) : hits > 0; }
  return null;
}
/** Aparência que o jogo daria ao item: as regras com Continue se somam até a primeira que decide. */
function judge(list, it) {
  const look = {}, via = []; let act = 'show', k = null;
  for (const r of list) { if (r.act === 'off' || !r.cond.every(l => test(l, it))) continue; Object.assign(look, r.look); via.push(r.k); act = r.act; k = r.k; if (!r.cond.includes('Continue')) break; }
  return { act, look: act === 'hide' ? finish(look, 'hide', {}) : look, k, via };
}

// ---------- escolhas do usuário
/** Confere um trecho de filtro escrito à mão. Devolve os erros, com a linha. */
function lint(text) {
  const err = []; let inside = false;
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    const l = raw.replace(/^((?:[^"#]|"[^"]*")*)#.*$/, '$1').trim(); if (!l) return; const n = word(l), v = l.slice(n.length).trim(), bad = why => err.push({ line: i + 1, why, text: l.slice(0, 60) });
    if (['Show', 'Hide'].includes(n)) { inside = true; if (v) bad('extra'); return; } if (!inside) return bad('outside'); if (!LOOK.includes(n) && !CONDS.includes(n)) return bad('unknown'); if ((v.match(/"/g) || []).length % 2) return bad('quotes');
    if (n !== 'Continue' && !v && !/DropSound/.test(n)) return bad('value'); if (!okLook(n, v) || (NUM[n] && !/^(==|!=|>=|<=|=|!|<|>)?\s*\d+/.test(v)) || (BOOL[n] && !/^(True|False)$/i.test(v)) || (n === 'Rarity' && !names(v).concat(v.replace(/"[^"]*"/g, '').replace(/^(==|!=|>=|<=|=|!|<|>)/, '').split(/\s+/)).filter(Boolean).every(x => RAR.includes(x)))) bad('value');
  }); return err;
}
const rgb = v => { const n = v.split(/\s+/).map(Number); return (n.length === 3 || n.length === 4) && n.every(x => Number.isInteger(x) && x >= 0 && x <= 255); };
/** O valor cabe no que o jogo aceita? Um valor inválido faria o jogo recusar o filtro inteiro. */
function okLook(n, v) {
  v = String(v ?? '').trim(); if (/Color$/.test(n)) return rgb(v); if (n === 'SetFontSize') return /^\d+$/.test(v) && +v >= 1 && +v <= 45;
  if (/^PlayAlertSound/.test(n)) return v === 'None' || (/^(\d+)(\s+\d+)?$/.test(v) && +v.split(/\s+/)[0] >= 1 && +v.split(/\s+/)[0] <= 16 && +(v.split(/\s+/)[1] ?? 50) <= 300);
  if (/^CustomAlertSound/.test(n)) return /^"[^"\r\n]+"(\s+\d+)?$/.test(v); if (n === 'PlayEffect') { const [c, t, x] = v.split(/\s+/); return v === 'None' || (COLORS.includes(c) && (!t || t === 'Temp') && !x); }
  if (n === 'MinimapIcon') { const [s, c, f, x] = v.split(/\s+/); return v === '-1' || (/^[012]$/.test(s) && COLORS.includes(c) && SHAPES.includes(f) && !x); } if (/DropSound/.test(n)) return /^(True|False)?$/.test(v); return true;
}
const okCond = l => { const e = lint('Show\n' + l); return !/[\r\n]/.test(l) && !e.length && !LOOK.includes(word(l)); };
/** Tira o que não mudou nada, para a regra voltar a contar como original. */
function trim(P, prof, k) {
  const e = prof.edits[k], r = P.rules.find(x => x.k === k); if (!e || !r) { delete prof.edits[k]; return; }
  const i = P.rules.indexOf(r), st = (P.styles[prof.style] || P.styles[''])[prof.level], had = names(r.c.find(l => /^BaseType\b/.test(l)) || '');
  if (e.act === ACT[+st.a[i]]) delete e.act; if (e.look) { for (const [n, v] of Object.entries(e.look)) if ((P.looks[st.l[i]][n] ?? null) === v) delete e.look[n]; if (!Object.keys(e.look).length) delete e.look; } if (e.num) { for (const [a, b] of Object.entries(e.num)) if (a === b) delete e.num[a]; if (!Object.keys(e.num).length) delete e.num; }
  if (e.add) { e.add = e.add.filter(x => !had.includes(x)); if (!e.add.length) delete e.add; } if (e.del) { e.del = e.del.filter(x => had.includes(x)); if (!e.del.length) delete e.del; } if (!Object.keys(e).length) delete prof.edits[k];
}
function edit(P, prof, k, p) {
  if (!P.rules.some(r => r.k === k)) return false; const e = (prof.edits[k] ??= {});
  if (p.act) { if (!ACT.includes(p.act)) return false; e.act = p.act; }
  if (p.look) for (const [n, v] of Object.entries(p.look)) { if (!LOOK.includes(n) || (v !== null && !okLook(n, v))) continue; (e.look ??= {})[n] = v; }
  if (p.num) for (const [a, b] of Object.entries(p.num)) if (P.rules.find(r => r.k === k).c.includes(a) && okCond(b) && word(a) === word(b)) (e.num ??= {})[a] = b;
  trim(P, prof, k); return true;
}
/** Lista de bases de uma regra, já com as mudanças. */
const basesOf = (P, prof, k) => { const l = P.rules.find(r => r.k === k)?.c.find(x => /^BaseType\b/.test(x)); if (!l) return null; const w = withBases(l, prof.edits[k] || {}); return w ? names(w) : []; };
/** Tira uma base de uma regra e põe em outra. `from` ou `to` podem ficar vazios. A regra que esconde o resto da lista também a recebe, para ela não escapar num nível alto. */
function move(P, prof, base, from, to) {
  base = clean(base); if (!base) return false; const put = (k, on) => { const e = (prof.edits[k] ??= {}); e.add = (e.add || []).filter(x => x !== base); e.del = (e.del || []).filter(x => x !== base); if (on) e.add.push(base); else e.del.push(base); trim(P, prof, k); };
  if (to && !basesOf(P, prof, to)) return false; if (from) put(from, false);
  if (to) { put(to, true); const type = to.split('|')[0], ex = type + '|exhide'; if (to !== ex && basesOf(P, prof, ex) && !basesOf(P, prof, ex).includes(base)) put(ex, true); } return true;
}
/** Lê um filtro pronto (baixado do FilterBlade ou salvo aqui): o que tem etiqueta conhecida vira mudança; o resto vai para o topo, como texto. */
function fromFile(P, text, name) {
  const f = parse(text); if (!f.rules.length) return null; const by = new Map(f.rules.filter(r => r.k).map(r => [r.k, r])), known = P.rules.filter(r => by.has(r.k)).length, prof = blank(name); if (known < P.rules.length / 3) { prof.raw = ''; return { prof, known, total: f.rules.length }; }
  const styles = Object.keys(P.styles), s = f.style === 'DEFAULT' ? '' : f.style; prof.style = styles.includes(s) ? s : ''; const i = LEVELS.indexOf(f.type), diff = n => P.rules.reduce((a, r, j) => a + ((by.get(r.k)?.act || 'off') !== ACT[+P.styles[prof.style][n].a[j]]), 0); prof.level = i >= 0 ? i : LEVELS.map((_, n) => [diff(n), n]).sort((a, b) => a[0] - b[0])[0][1];
  const st = P.styles[prof.style][prof.level];
  P.rules.forEach((r, j) => {
    const x = by.get(r.k), e = (prof.edits[r.k] = {}); e.act = x ? x.act : 'off'; if (!x || x.act === 'off') return trim(P, prof, r.k); const was = P.looks[st.l[j]]; e.look = {}; for (const n of LOOK) if ((x.look[n] ?? null) !== (was[n] ?? null) && !(x.act === 'hide' && /Alert|Effect|Minimap/.test(n))) e.look[n] = x.look[n] ?? null;
    const same = (a, b) => a.length === b.length && a.every((l, q) => word(l) === word(b[q])); if (same(r.c, x.cond)) r.c.forEach((l, q) => { const y = x.cond[q]; if (l === y) return; if (/^BaseType\b/.test(l) && l.slice(0, l.indexOf('"')) === y.slice(0, y.indexOf('"'))) { const a = names(l), b = names(y); e.add = b.filter(z => !a.includes(z)); e.del = a.filter(z => !b.includes(z)); } else (e.num ??= {})[l] = y; }); else e.cond = x.cond;
    trim(P, prof, r.k);
  });
  const extra = f.rules.filter(r => !P.rules.some(y => y.k === r.k) && r.act !== 'off'); prof.raw = extra.map(r => block({ ...r, own: false, k: r.k || 'custom|x' }).replace(/^(Show|Hide) #.*/, '$1')).join('\n'); return { prof, known, total: f.rules.length };
}
module.exports = { LEVELS, LOOK, COLORS, SHAPES, NUM, BOOL, CONDS, ACT, MARK, parse, pack, untar, fromTar, blank, rules, build, judge, test, lint, okLook, okCond, edit, move, basesOf, fromFile, names, clean };
