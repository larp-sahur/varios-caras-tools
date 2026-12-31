'use strict';
// Regras da aba Uninstall, sem acesso a disco nem ao registro: como reconhecer o que é de um programa e de mais ninguém.
const { norm, exeOf } = require('./cleanup');
const tight = s => norm(s).replace(/ /g, '');
const segs = p => String(p || '').split(/[\\/]+/).filter(Boolean);
const leaf = p => segs(p).at(-1) || '';
const low = p => segs(p).join('/').toLowerCase();
/** `p` é a pasta `d` ou está dentro dela? */
const within = (p, d) => { const a = low(p), b = low(d); return b !== '' && (a === b || a.startsWith(b + '/')); };

/** Nomes que muitos programas usam, ou que são do Windows: sozinhos não provam nada. */
const COMMON = new Set(('app apps application applications bin client common commonfiles core current data default desktop driver drivers files game games help install installer launcher lib local main manager menu player plugins program programs programfiles programdata release resources runtime server service services setup shared software start startup support system system32 temp tool tools uninstall update updater user users utility version web win32 win64 windows x64 x86 ' +
  'microsoft packages package packagecache publishers virtualstore comms connecteddevicesplatform crashdumps history cache classes clients policies registeredapplications wow6432node odbc windowsapps windowsnt windowsdefender windowspowershell modifiablewindowsapps internetexplorer steamapps steamlibrary jogos programas documents downloads').split(' '));
const usable = t => t.length >= 3 && !COMMON.has(t) && !/^\d+$/.test(t);

/** O nome sem versão nem arquitetura: "7-Zip 24.08 (x64)" é "7-Zip". O número de "Halo 2" fica. */
const plainName = n => String(n || '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\b(version|vers[aã]o|release)\s+[\d.]+\w*/gi, ' ').replace(/(^|\s)v?\d+(\.\d+)+\w*/gi, ' ').replace(/\b(x64|x86|64-bit|32-bit|amd64|arm64)\b/gi, ' ').replace(/[\s,\-–—]+$/, '').replace(/\s+/g, ' ').trim();
const plainMaker = n => String(n || '').replace(/[,.]/g, ' ').replace(/\b(inc|llc|ltd|limited|corp|corporation|gmbh|co|company|s a|sa|ltda|ag|bv|ab|srl|team|the)\b/gi, ' ').replace(/\s+/g, ' ').trim();

/** Um programa que outros usam por baixo, ou um driver: a tela avisa antes. */
const shared = a => /redistributable|runtime|webview2|\.net\b|directx|\bsdk\b|driver|physx|chipset|xna framework/i.test(a.name) || /^(nvidia|advanced micro devices|amd|intel|realtek)\b/i.test(a.publisher || '');

/** Por onde reconhecer o programa. `names` provam; `makers` são pastas do fabricante, que só servem para olhar dentro. */
function identity(app, bases = []) {
  const base = plainName(app.name), maker = plainMaker(app.publisher), names = new Set([tight(base)]), makers = new Set([tight(maker)]);
  const first = maker.split(' ')[0]; if (tight(first).length >= 4) makers.add(tight(first));
  for (const m of [maker, first]) if (m && norm(base).startsWith(norm(m) + ' ')) names.add(tight(norm(base).slice(norm(m).length)));
  const home = bases.filter(b => b && within(app.location, b) && low(app.location) !== low(b)).sort((a, b) => low(b).length - low(a).length)[0];
  if (home) { const mid = segs(app.location).slice(segs(home).length); mid.forEach((s, i) => { const t = tight(s), last = i === mid.length - 1; if ([...names].some(n => n.length >= 4 && t.includes(n))) names.add(t); else if (last && !makers.has(t) && t.length >= 3 && [...names].some(n => n.includes(t))) names.add(t); else if (!last) makers.add(t); }); }
  const exe = exeOf(String(app.icon || '').replace(/,\s*-?\d+$/, '')) || '', exes = /\.exe$/i.test(exe) && !/unins|setup|install|update|msiexec/i.test(leaf(exe)) && !/[\\/](windows|package cache)[\\/]/i.test(exe) ? [exe] : [];
  return { names: [...names].filter(usable), makers: [...makers].filter(t => t.length >= 2 && t !== '' && (!COMMON.has(t) || t === 'microsoft')), exes };
}
/** Outro programa instalado usa esse nome, ou mora dentro dessa pasta? */
const claimed = (folder, full, others) => { const t = tight(folder); return others.some(a => (full && a.location && within(a.location, full)) || (t.length >= 3 && [plainName(a.name), a.publisher].map(tight).some(x => x.includes(t))) || segs(a.location).some(s => tight(s) === t)); };

/**
 * A pasta de instalação pode sair inteira? '' = nem pensar, 'maybe' = só se o usuário marcar, 'sure' = é só dele.
 * keep: pastas que nunca podem sair nem estar dentro do que sai (Windows, perfil do usuário, Arquivos de Programas...).
 */
function rootOf(loc, id, others, keep, bases = []) {
  if (segs(loc).length < 2 || keep.some(k => k && within(k, loc))) return ''; if (keep.slice(0, 1).some(k => k && within(loc, k))) return '';
  if (others.some(a => a.location && within(a.location, loc))) return ''; const s = segs(loc), t = tight(s.at(-1)), up = tight(s.at(-2) || '');
  const its = x => id.names.includes(x) || id.names.some(n => n.length >= 4 && x.includes(n)); // uma pasta só do programa, declarada por ele, direto num lugar de programas ("Microsoft VS Code")
  if (!COMMON.has(t) && !id.makers.includes(t) && bases.some(b => within(loc, b))) return 'sure'; return its(t) || (COMMON.has(t) && its(up)) ? 'sure' : 'maybe';
}

/** O desinstalador do registro em { exe, args }. O do Windows Installer às vezes vem com /I, que abre "modificar" em vez de remover. */
function command(s) {
  s = String(s || '').trim(); const exe = exeOf(s); if (!exe) return null; let args = s.slice(s.startsWith('"') ? exe.length + 2 : exe.length).trim();
  if (/^msiexec(\.exe)?$/i.test(leaf(exe))) args = args.replace(/\/I\s*(?=\{)/i, '/X'); return { exe, args };
}
module.exports = { tight, segs, leaf, low, within, usable, plainName, plainMaker, shared, identity, claimed, rootOf, command };
