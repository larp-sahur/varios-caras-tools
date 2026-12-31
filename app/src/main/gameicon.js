'use strict';
// Ícone oficial do Path of Exile 2, tirado do jogo instalado no PC. Só lê; achado uma vez, fica guardado e nada mais é procurado.
const fs = require('fs'), path = require('path'), { execFile } = require('child_process'), { gameExe } = require('../core/log'), { vdf } = require('../core/cleanup'), { peIcon } = require('../core/peicon');
const SYS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32'), run = (f, a) => new Promise(ok => execFile(path.join(SYS, f), a, { windowsHide: true, timeout: 20e3, maxBuffer: 8e6, encoding: 'utf8' }, (_e, out) => ok(String(out || ''))));
const UN = 'Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', NAME = 'Path of Exile 2', TWO = /path ?of ?exile ?2|poe ?2/i;
/** Onde o Windows anota programas instalados, jogos abertos e a pasta do Steam. */
const ASK = [['HKLM\\' + UN, NAME], ['HKLM\\SOFTWARE\\WOW6432Node\\' + UN.slice(9), NAME], ['HKCU\\' + UN, NAME], ['HKCU\\Software\\GrindingGearGames', ''], ['HKCU\\System\\GameConfigStore\\Children', 'PathOfExile'], ['HKCU\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\MuiCache', 'PathOfExile'], ['HKCU\\Software\\Valve\\Steam', 'steam']];
/** Caminhos de pastas ou programas citados na resposta do reg.exe. */
const paths = t => [...String(t).matchAll(/[a-z]:[\\/][^"<>|*?\r\n\t]*/gi)].map(m => m[0].replace(/(\.exe).*$/i, '$1').replace(/ {4,}.*$/, '').trim().replace(/\//g, '\\'));
const folder = p => (/\.exe$/i.test(p) ? path.win32.dirname(p) : p.replace(/[\\]+$/, ''));
const read = f => { const fd = fs.openSync(f, 'r'); try { return peIcon((at, n) => { const b = Buffer.alloc(n); if (fs.readSync(fd, b, 0, n, at) !== n) throw new Error('fim'); return b; }); } finally { fs.closeSync(fd); } };

class GameIcon {
  constructor({ file, log, reg = (k, f) => run('reg.exe', ['query', k, '/s', ...(f ? ['/f', f] : [])]), list = d => fs.readdirSync(d), text = f => fs.readFileSync(f, 'utf8'), icon = read, win = process.platform === 'win32' }) { Object.assign(this, { file, log, reg, list, text, icon, win }); }
  #exe(dir) { return gameExe(dir + '\\logs\\Client.txt', this.list); }
  async find() {
    const own = gameExe(this.log(), this.list); if (own || !this.win) return own;
    const out = await Promise.all(ASK.map(([k, f]) => this.reg(k, f))), steam = [...new Set(paths(out.pop()).map(folder))], at = [];
    for (const s of steam) { let libs = [s]; try { libs = libs.concat(vdf(this.text(s + '\\steamapps\\libraryfolders.vdf'), 'path')); } catch { /* sem Steam ali */ } for (const l of libs) at.push(l.replace(/[\\]+$/, '') + '\\steamapps\\common\\' + NAME); }
    for (const p of paths(out.join('\n'))) if (TWO.test(p)) at.push(folder(p));
    for (const d of [...new Set(at.map(p => path.win32.normalize(p)))]) { const e = this.#exe(d); if (e) return e; } return null;
  }
  /** Programa do jogo que está aberto agora. O caminho vem do serviço de processos do Windows; a memória do jogo não é lida. */
  async running() { if (!this.win) return null; const o = await run('WindowsPowerShell\\v1.0\\powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$p = Get-Process PathOfExile* | Where-Object { $_.MainWindowTitle -eq '${NAME}' } | Select-Object -First 1; if ($p) { (Get-CimInstance Win32_Process -Filter "ProcessId=$($p.Id)").ExecutablePath }`]); const p = o.trim(); return /\\PathOfExile\w*\.exe$/i.test(p) ? p : null; }
  /** Com o jogo aberto e o ícone ainda não achado: procura uma vez só. */
  async late() { if (this.tried || fs.existsSync(this.file)) return null; this.tried = true; return this.keep(await this.running()); }
  #view(b) { return b ? 'data:image/x-icon;base64,' + b.toString('base64') : null; }
  keep(exe) { let b = null; try { b = exe && this.icon(exe); } catch { b = null; } if (b) try { fs.writeFileSync(this.file, b); } catch { /* procura de novo na próxima */ } return this.#view(b); }
  async get() { let b = null; try { b = fs.readFileSync(this.file); } catch { /* ainda não achado */ } return b?.length > 22 ? this.#view(b) : this.keep(await (this.busy ||= this.find().finally(() => { this.busy = null; }))); }
}
module.exports = { GameIcon, paths };
