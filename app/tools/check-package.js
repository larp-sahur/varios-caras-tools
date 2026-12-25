'use strict';
// Abre o app já empacotado e confere o que os testes com node_modules completo não veem: o leitor de texto e o atualizador.
// uso: node tools/check-package.js <pasta resources/app> <imagem com texto>
const path = require('path'), fs = require('fs'); const A = path.resolve(process.argv[2]), img = path.resolve(process.argv[3]);
(async () => {
  const { createWorker } = require(path.join(A, 'node_modules', 'tesseract.js'));
  for (const langs of ['eng', ['eng', 'por']]) { const w = await createWorker(langs, 1, { langPath: path.join(A, 'src', 'data', 'tess'), gzip: true, cacheMethod: 'none' }); const t = (await w.recognize(fs.readFileSync(img))).data.text.trim(); await w.terminate(); console.log('leitura:', t.slice(0, 80).replace(/\n/g, ' | ')); if (!/exalted/i.test(t)) throw new Error('texto esperado não encontrado'); }
  for (const m of ['electron-updater/package.json']) if (!fs.existsSync(path.join(A, 'node_modules', m))) throw new Error('falta ' + m); 
  const os = require('os'), D = fs.mkdtempSync(path.join(os.tmpdir(), 'João tést ')); fs.cpSync(path.join(A, 'src'), path.join(D, 'src'), { recursive: true }); fs.cpSync(path.join(A, 'package.json'), path.join(D, 'package.json'));
  const { Building } = require(path.join(D, 'src', 'main', 'building.js')); let kept = []; const b = new Building({ inflate: async x => require('zlib').inflateSync(x).toString(), read: () => [], write: l => { kept = l; }, diag: console.error, icon: () => null, tr: s => s }), t0 = Date.now();
  let s = await b.run('create', { cls: 'Monk', asc: 'Invoker', level: 80, name: 'teste' }); const g = (await b.run('gems')).find(x => x.n === 'Tempest Flurry'); s = await b.run('addGroup', { id: g.id }); s = await b.run('addItem', { raw: 'Rarity: RARE\nStorm Song\nGothic Quarterstaff\nItem Level: 82\nQuality: 20\nImplicits: 0\nAdds 50 to 90 Physical Damage\n25% increased Attack Speed' });
  const dps = s.stats.find(x => /Hit DPS/.test(x.l))?.v; console.log('motor:', b.lua, dps, Date.now() - t0 + ' ms'); if (!(parseFloat(String(dps).replace(/\^7/, '')) > 20) || !kept[0]?.xml) throw new Error('o motor de cálculo não respondeu como esperado'); b.stop(); console.log('pacote ok');
})().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
