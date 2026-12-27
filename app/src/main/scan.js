'use strict';
const { tr } = require('../core/i18n');
// Captura de uma região da tela, OCR e reconhecimento de ícones. As imagens ficam só na memória.
const { desktopCapturer, nativeImage } = require('electron');
const fs = require('fs'), path = require('path');
const { matchItem, matchMod } = require('../core/rewards');
const { matchReward } = require('../core/runeshapes');
const G = require('../core/gamedata'), Panels = require('../core/panels');

async function capture(display, region) {
  const W = Math.round(display.size.width * display.scaleFactor), H = Math.round(display.size.height * display.scaleFactor);
  const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: W, height: H } });
  const s = src.find(x => x.display_id === String(display.id)) || src[0]; if (!s) throw new Error(tr('Couldn\'t capture the screen.'));
  const sz = s.thumbnail.getSize();
  const c = s.thumbnail.crop({ x: Math.round(region.x * sz.width), y: Math.round(region.y * sz.height), width: Math.max(8, Math.round(region.w * sz.width)), height: Math.max(8, Math.round(region.h * sz.height)) });
  return c;
}
function rgba(img) { const { width, height } = img.getSize(); const b = Buffer.from(img.toBitmap()); for (let i = 0; i < b.length; i += 4) { const t = b[i]; b[i] = b[i + 2]; b[i + 2] = t; } return { data: b, width, height }; }

/** Texto claro em fundo escuro -> preto no branco, ampliado. */
function prepare(img) {
  const s0 = img.getSize(), k = s0.width < 900 ? 2.5 : 1.6;
  const big = img.resize({ width: Math.round(s0.width * k), quality: 'best' }); const { width, height } = big.getSize(); const b = Buffer.from(big.toBitmap());
  const hist = new Uint32Array(256); for (let i = 0; i < b.length; i += 4) hist[Math.max(b[i], b[i + 1], b[i + 2])]++;
  const n = width * height; let lo = 0, hi = 255, a = 0; for (; lo < 255 && (a += hist[lo]) < n * 0.5; lo++); a = 0; for (; hi > lo + 20 && (a += hist[hi]) < n * 0.01; hi--);
  for (let i = 0; i < b.length; i += 4) { const v = Math.max(b[i], b[i + 1], b[i + 2]), o = 255 - Math.max(0, Math.min(255, (v - lo) * 255 / (hi - lo))); b[i] = b[i + 1] = b[i + 2] = o; b[i + 3] = 255; }
  return { png: nativeImage.createFromBitmap(b, { width, height }).toPNG(), k: width / s0.width };
}
/** Leitor de texto. O tesseract.js rejeita com texto solto e ainda lança a falha fora da promessa: aqui vira um Error normal. */
async function reader(langs, params) {
  const { createWorker } = require('tesseract.js'); const fix = e => (e instanceof Error ? e : new Error(tr('The text reader failed: {0}', String(e || '?').split('\n')[0].slice(0, 160))));
  try { const w = await createWorker(langs, 1, { langPath: path.join(__dirname, '..', 'data', 'tess'), gzip: true, cacheMethod: 'none', errorHandler: () => {} }); await w.setParameters(params); return { recognize: (...a) => w.recognize(...a).catch(e => { throw fix(e); }), terminate: () => w.terminate() }; } catch (e) { throw fix(e); }
}
let worker = null; const words = () => (worker ??= reader(['eng', 'por'], { tessedit_pageseg_mode: '6' }).catch(e => { worker = null; throw e; }));
async function ocr(img) {
  const w = await words(), { png, k } = prepare(img); const { data } = await w.recognize(png, {}, { blocks: true, text: true });
  const lines = []; for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) lines.push({ text: l.text.trim(), conf: l.confidence, x: l.bbox.x0 / k, y: l.bbox.y0 / k, w: (l.bbox.x1 - l.bbox.x0) / k, h: (l.bbox.y1 - l.bbox.y0) / k });
  return lines.filter(l => l.text.length > 3);
}
let digitW = null;
/** Onde está o painel da Expedition ou do Well of Souls numa imagem da tela inteira, de 0 a 1. */
function panel(kind, img) { const { data, width: W, height: H } = rgba(img), r = kind === 'expedition' ? Panels.rewards(data, W, H) : kind === 'well' ? Panels.well(data, W, H) : null; return r && { x: r.x / W, y: r.y / H, w: r.w / W, h: r.h / H, ...(r.bars ? { bars: r.bars.map(b => ({ x: b.x / r.w, y: b.y / r.h, w: b.w / r.w, h: b.h / r.h })) } : {}) }; }
/** Leitor de números curtos (quantidade da pilha). */
async function digits() { digitW ??= reader('eng', { tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789' }).catch(e => { digitW = null; throw e; }); const w = await digitW; return async png => (await w.recognize(png)).data.text.replace(/\D/g, ''); }
/** Uma linha da lista da Expedition: primeiro entre as recompensas que existem; se for nova, entre todos os itens. */
const reward = t => { const m = matchReward(t); if (m) return { item: { n: m.n, p: m.p, x: m.x, icon: m.icon, c: m.c }, qty: m.qty, score: m.score, sure: m.sure }; const o = matchItem(t); return o && { ...o, sure: true }; };
async function readRewards(img, bars) { const { width, height } = img.getSize(); if (bars?.length) return readStrips(img, bars); return (await ocr(img)).map(l => ({ l, m: reward(l.text) })).filter(x => x.m).map(({ l, m }) => ({ item: m.item, qty: m.qty, sure: m.sure, score: m.score, text: l.text, box: { x: l.x / width, y: l.y / height, w: l.w / width, h: l.h / height } })); }
/** Só os nomes, um embaixo do outro, em preto no branco: escuro sobre papel, sem os símbolos das runas. */
async function readStrips(img, bars) {
  const { width, height } = img.getSize(), TH = 56, GAP = 34, cut = bars.map(b => { const c = img.crop({ x: Math.round(b.x * width), y: Math.round((b.y + b.h * 0.08) * height), width: Math.max(8, Math.round(b.w * width)), height: Math.max(8, Math.round(b.h * 0.84 * height)) }); const s = c.getSize(), k = TH / s.height, r = c.resize({ width: Math.max(8, Math.round(s.width * k)), height: TH, quality: 'best' }); return { b, px: Buffer.from(r.toBitmap()), w: r.getSize().width, h: r.getSize().height }; });
  const W = Math.max(...cut.map(c => c.w)) + 60, H = cut.length * (TH + GAP) + GAP, out = Buffer.alloc(W * H * 4, 255);
  cut.forEach((c, n) => { const hist = new Uint32Array(256), lum = i => Math.max(c.px[i], c.px[i + 1], c.px[i + 2]); for (let i = 0; i < c.px.length; i += 4) hist[lum(i)]++; const T = c.w * c.h; let lo = 0, hi = 255, a = 0; for (; lo < 254 && (a += hist[lo]) < T * 0.02; lo++); a = 0; for (; hi > lo + 20 && (a += hist[hi]) < T * 0.45; hi--); for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const v = Math.max(0, Math.min(255, (lum((y * c.w + x) * 4) - lo) * 255 / Math.max(1, (hi - lo) * 0.92))), o = ((GAP + n * (TH + GAP) + y) * W + 30 + x) * 4; out[o] = out[o + 1] = out[o + 2] = v; } });
  const w = await words(), { data } = await w.recognize(nativeImage.createFromBitmap(out, { width: W, height: H }).toPNG(), {}, { blocks: true, text: true }), text = cut.map(() => []); for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) { const n = Math.floor(((l.bbox.y0 + l.bbox.y1) / 2 - GAP / 2) / (TH + GAP)); text[n]?.push(l.text.trim()); }
  return cut.map((c, n) => ({ c, t: text[n].join(' '), m: reward(text[n].join(' ')) })).map(({ c, t, m }) => ({ item: m?.item || null, qty: m?.qty || 1, sure: m?.sure !== false, score: m?.score || 0, text: t, box: { x: c.b.x, y: c.b.y, w: c.b.w, h: c.b.h } }));
}
async function readMods(img) {
  const { width, height } = img.getSize(), lines = await ocr(img), out = []; let last = null;
  for (let i = 0; i < lines.length; i++) { // uma opção pode ocupar duas linhas
    const two = lines[i + 1] && Math.abs(lines[i + 1].y - lines[i].y) < lines[i].h * 2.4 ? matchMod(lines[i].text + ' ' + lines[i + 1].text) : null, one = matchMod(lines[i].text); const m = one && (!two || one.score >= two.score) ? one : two; if (!m) continue;
    const yb = lines[m === two ? i + 1 : i].y, near = last && lines[i].y - last.y < lines[i].h * 2.4 ? last.o : null, b = { x: lines[i].x / width, y: lines[i].y / height, w: lines[i].w / width, h: (yb + lines[m === two ? i + 1 : i].h - lines[i].y) / height }, tx = m === two ? lines[i].text + ' ' + lines[i + 1].text : lines[i].text; if (m === two) i++;
    // linhas coladas são os efeitos de uma opção só; as opções ficam bem separadas
    if (near) { const a = near.box, x = Math.min(a.x, b.x); near.mods.push(m); near.text += '\n' + tx; near.box = { x, y: a.y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: b.y + b.h - a.y }; last.y = yb; } else { const o = { mods: [m], text: tx, box: b }; out.push(o); last = { o, y: yb }; }
  }
  return out;
}

// --- ícones dos itens
const iconItems = () => { const m = new Map(); for (const it of G.items) if (it.i && (it.s !== 'G' || it.t || it.x) && !/^(Skill|Quest)/.test(it.c || '')) { if (!m.has(it.i)) m.set(it.i, []); m.get(it.i).push(it); } return m; };
const iconFile = (dir, key) => path.join(dir, key.split('/').slice(-2).join('_').replace(/[^\w.-]/g, '_'));
function iconState(dir) { const all = [...iconItems().keys()]; let have = 0; try { const s = new Set(fs.readdirSync(dir)); have = all.filter(k => s.has(path.basename(iconFile(dir, k)))).length; } catch { /* ainda não baixados */ } return { have, total: all.length }; }
async function downloadIcons(dir, fetch, progress) {
  fs.mkdirSync(dir, { recursive: true }); const todo = [...iconItems().keys()].filter(k => !fs.existsSync(iconFile(dir, k))); let fail = 0, row = 0;
  for (let i = 0; i < todo.length; i += 4) { await Promise.all(todo.slice(i, i + 4).map(async k => { try { const r = await fetch('https://web.poecdn.com/gen/image/' + k); if (!r.ok) throw 0; fs.writeFileSync(iconFile(dir, k), Buffer.from(await r.arrayBuffer())); row = 0; } catch { fail++; row++; } })); progress?.(iconState(dir)); if (row > 16) break; /* sem rede */ }
  return iconState(dir);
}
// Itens sem imagem no servidor oficial: a arte que vem com o app ou a do poe2db, convertida para PNG uma vez só, para o leitor de telas também conhecê-los.
const artItems = () => { const m = new Map(); for (const it of G.items) { const a = !/^(Skill|Quest)/.test(it.c || '') && G.artOf(it); if (a) { const k = 'art/' + a; if (!m.has(k)) m.set(k, []); m.get(k).push(it); } } return m; };
const allIcons = () => new Map([...iconItems(), ...artItems()]), artFile = (dir, key) => path.join(dir, 'art_' + key.slice(4).replace(/^@/, '').replace(/\.webp$/, '').replace(/[^\w-]/g, '_') + '.png'), fileOf = (dir, key) => (key.startsWith('art/') ? artFile(dir, key) : iconFile(dir, key));
const noArt = new Set(); let making = null;
/** `decode`: bytes de um webp -> PNG. Devolve quantas artes já estão prontas. */
function makeArt(dir, decode, fetch) {
  return (making ??= (async () => {
    fs.mkdirSync(dir, { recursive: true }); const todo = [...artItems().keys()].filter(k => !noArt.has(k) && !fs.existsSync(artFile(dir, k))).sort((a, b) => (a[4] === '@') - (b[4] === '@')); let row = 0;
    for (let i = 0; i < todo.length && row <= 12; i += 4) await Promise.all(todo.slice(i, i + 4).map(async k => { const a = k.slice(4); try { let b; if (a[0] === '@') { const r = await fetch('https://cdn.poe2db.tw/image/' + a.slice(1)); if (r.status === 404) { noArt.add(k); row = 0; return; } if (!r.ok) throw 0; b = Buffer.from(await r.arrayBuffer()); } else b = fs.readFileSync(path.join(__dirname, '..', 'data', 'art', a + '.webp')); fs.writeFileSync(artFile(dir, k), await decode(b)); if (a[0] === '@') row = 0; } catch { noArt.add(k); if (a[0] === '@') row++; } }));
    return artCount(dir);
  })().finally(() => { making = null; }));
}
function artCount(dir) { try { return fs.readdirSync(dir).filter(f => f.startsWith('art_')).length; } catch { return 0; } }
/** Texto em volta do cursor (dica da node no Atlas). `far` = distância ao cursor, de 0 a 1. */
async function readAround(img) { const { width, height } = img.getSize(); return (await ocr(img)).map(l => ({ ...l, far: Math.min(1, Math.hypot((l.x + l.w / 2) / width - 0.5, (l.y + l.h / 2) / height - 0.5) * 2) })); }
module.exports = { panel, digits, rgba, iconItems, allIcons, fileOf, makeArt, artCount, iconFile, capture, readAround, readRewards, readMods, iconState, downloadIcons, ocr };
