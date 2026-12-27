'use strict';
// Leitor de texto (tesseract.js) fora do processo principal. O tesseract rejeita com texto solto e ainda lança a falha fora da promessa: aqui ela não derruba o processo.
const path = require('path'); const read = {}; process.on('uncaughtException', () => {});
const KIND = { words: [['eng', 'por'], { tessedit_pageseg_mode: '6' }], digits: ['eng', { tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789' }] };
async function open([langs, params]) { const w = await require('tesseract.js').createWorker(langs, 1, { langPath: path.join(__dirname, '..', 'data', 'tess'), gzip: true, cacheMethod: 'none', errorHandler: () => {} }); await w.setParameters(params); return w; }
require('./low')(async (kind, png) => {
  const w = await (read[kind] ??= open(KIND[kind]).catch(e => { read[kind] = null; throw e; })); if (!png) return true;
  const { data } = await w.recognize(Buffer.from(png), {}, kind === 'words' ? { blocks: true, text: true } : { text: true }); if (kind === 'digits') return data.text;
  return { blocks: (data.blocks || []).map(b => ({ paragraphs: b.paragraphs.map(p => ({ lines: p.lines.map(l => ({ text: l.text, confidence: l.confidence, bbox: { ...l.bbox } })) })) })) };
});
