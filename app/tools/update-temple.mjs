// Copia o Temple Solver (https://github.com/HonorCodes/a-temple-solver, MPL 2.0) para src/temple.
// Uso: node tools/update-temple.mjs <pasta com o clone>
// Só o index.html muda: entram a política de segurança o vct.css, que deixa a tela com a cara do app, e o vct.mjs, que recebe a captura do jogo.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const from = process.argv[2], to = path.join(import.meta.dirname, '../src/temple');
if (!from || !fs.existsSync(path.join(from, 'engine.mjs'))) { console.error('Informe a pasta com o clone do a-temple-solver.'); process.exit(1); }
const keep = ['vct.css', 'vct.mjs'].map(f => [f, fs.readFileSync(path.join(to, f))]); fs.rmSync(to, { recursive: true }); fs.mkdirSync(path.join(to, 'assets'), { recursive: true }); for (const [f, b] of keep) fs.writeFileSync(path.join(to, f), b);
for (const f of fs.readdirSync(from)) if (/\.(mjs|css|svg|webp)$/.test(f) && !f.endsWith('.test.mjs') || f === 'LICENSE') fs.copyFileSync(path.join(from, f), path.join(to, f));
for (const f of fs.readdirSync(path.join(from, 'assets'))) fs.copyFileSync(path.join(from, 'assets', f), path.join(to, 'assets', f));
let s = fs.readFileSync(path.join(from, 'index.html'), 'utf8'); const put = (a, b) => { if (s.split(a).length !== 2) throw new Error('index.html mudou: ' + a); s = s.replace(a, () => b); };
put('<meta charset="utf-8" />', `<meta charset="utf-8" />
    <!-- Modified for Vários Caras Tools by tools/update-temple.mjs: security policy, vct.css and vct.mjs. Original: https://github.com/HonorCodes/a-temple-solver -->
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:" />`);
put('<link rel="stylesheet" href="./style.css" />', '<link rel="stylesheet" href="./style.css" />\n    <link rel="stylesheet" href="./vct.css" />');
put('<script type="module" src="./app.mjs"></script>', '<script type="module" src="./app.mjs"></script>\n    <script type="module" src="./vct.mjs"></script>');
fs.writeFileSync(path.join(to, 'index.html'), s);
fs.writeFileSync(path.join(to, 'VERSION'), 'https://github.com/HonorCodes/a-temple-solver ' + execFileSync('git', ['-C', from, 'log', '-1', '--format=%H %cs'], { encoding: 'utf8' }));
