'use strict';
// Abre o app já empacotado e confere o que os testes com node_modules completo não veem: o leitor de texto e o atualizador.
// uso: node tools/check-package.js <pasta resources/app> <imagem com texto>
const path = require('path'), fs = require('fs'); const A = path.resolve(process.argv[2]), img = path.resolve(process.argv[3]);
(async () => {
  const { createWorker } = require(path.join(A, 'node_modules', 'tesseract.js'));
  for (const langs of ['eng', ['eng', 'por']]) { const w = await createWorker(langs, 1, { langPath: path.join(A, 'src', 'data', 'tess'), gzip: true, cacheMethod: 'none' }); const t = (await w.recognize(fs.readFileSync(img))).data.text.trim(); await w.terminate(); console.log('leitura:', t.slice(0, 80).replace(/\n/g, ' | ')); if (!/exalted/i.test(t)) throw new Error('texto esperado não encontrado'); }
  for (const m of ['electron-updater/package.json']) if (!fs.existsSync(path.join(A, 'node_modules', m))) throw new Error('falta ' + m); console.log('pacote ok');
})().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
