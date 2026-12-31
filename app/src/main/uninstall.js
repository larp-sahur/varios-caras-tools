'use strict';
// Aba Uninstall: abre o desinstalador do próprio programa e depois procura tudo o que ele deixou. Procurar só lê; só sai o que o usuário marcar.
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { execFile } = require('child_process');
const U = require('../core/uninstall'), { plainKey, exeOf } = require('../core/cleanup'), { Cleanup, measure } = require('./cleanup');
const PS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const run = (args, env = {}, timeout = 120e3) => new Promise((ok, no) => execFile(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args], { windowsHide: true, timeout, maxBuffer: 60e6, encoding: 'utf8', env: { ...process.env, ...env } }, (e, out) => (e ? no(e) : ok(out))));
const encoded = s => Buffer.from(s, 'utf16le').toString('base64'), quote = s => "'" + String(s).replace(/'/g, "''") + "'", sha = b => crypto.createHash('sha256').update(b).digest('hex');
/** Programas instalados e, com `roots`, tudo o que aponta para dentro dessas pastas. */
const readApps = async (roots = []) => JSON.parse(await run(['-File', path.join(__dirname, 'uninstall.ps1')], { VC_ROOTS: roots.join('|') }));
/** Abre o desinstalador como o Windows abriria, com o pedido de administrador se ele precisar. */
const launch = c => run(['-Command', 'if ($env:VC_ARGS) { Start-Process -FilePath $env:VC_EXE -ArgumentList $env:VC_ARGS -ErrorAction Stop } else { Start-Process -FilePath $env:VC_EXE -ErrorAction Stop }'], { VC_EXE: c.exe, VC_ARGS: c.args });
/**
 * Apaga como administrador, com um só pedido do Windows. A lista e o script vão por arquivo, mas a linha de comando leva o hash dos dois:
 * se algo os trocar no caminho, nada roda. Devolve { id: erro }, ou null se o usuário recusar.
 */
async function elevate(items) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vct-')); try {
    const out = path.join(dir, 'out.json'), jobFile = path.join(dir, 'job.json'), job = Buffer.from(JSON.stringify({ items, out }), 'utf8'), script = path.join(__dirname, 'elevated.ps1'); await fs.promises.writeFile(jobFile, job);
    const inner = `trap{[IO.File]::WriteAllText(${quote(out + '.err')},"$_ $($_.InvocationInfo.PositionMessage)");exit 1};$h=[Security.Cryptography.SHA256]::Create();function VctRead($p,$s){$b=[IO.File]::ReadAllBytes($p);if(([BitConverter]::ToString($h.ComputeHash($b)) -replace '-','') -ne $s){exit 9};[Text.Encoding]::UTF8.GetString($b)};$job=(VctRead ${quote(jobFile)} '${sha(job)}')|ConvertFrom-Json;. ([ScriptBlock]::Create((VctRead ${quote(script)} '${sha(await fs.promises.readFile(script))}')))`;
    try { await run(['-Command', `Start-Process -FilePath ${quote(PS)} -Verb RunAs -WindowStyle Hidden -Wait -ErrorAction Stop -ArgumentList '-NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded(inner)}'`], {}, 15 * 60e3); } catch { return null; }
    let txt; try { txt = await fs.promises.readFile(out, 'utf8'); } catch { throw new Error('elevated: ' + await fs.promises.readFile(out + '.err', 'utf8').catch(() => 'no output')); }
    const r = JSON.parse(txt); return Object.fromEntries([].concat(r).map(x => [x.id, x.error]));
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

const low = U.low;
const list = async d => { try { return d ? await fs.promises.readdir(d, { withFileTypes: true }) : []; } catch { return []; } };
const there = async p => { try { await fs.promises.lstat(p); return true; } catch (e) { return !['ENOENT', 'ENOTDIR'].includes(e.code); } };
const isDir = async p => { try { return (await fs.promises.lstat(p)).isDirectory(); } catch { return false; } };
/** Nomes de classe do Windows que muitos programas dividem: um deles pode apontar para o programa, mas a chave não é dele. */
const SHARED = /^(https?|ftp|mailto|file|folder|directory|drive|unknown|\*|\.[^\\]*|(html?|xhtml|txt|exe|bat|cmd|com|jpeg|png|gif|pdf|reg|vbs|js|url|lnk)file|htmlfile|internetshortcut|applications|systemfileassociations)$/i;

class Uninstaller extends Cleanup {
  /** Além das pastas de Cleanup: files, files86, common, common86, programdata, windows, home, pub (área de trabalho pública). */
  constructor(o) { super({ read: readApps, launch, elevate, hide: [], ...o }); this.app = null; }

  async apps() {
    const r = await this.read(); if (!r?.ok) throw new Error('registry'); const seen = new Set(), out = [];
    for (const a of [].concat(r.apps || [])) { if (a.hidden || !a.command || this.hide.includes(U.tight(U.plainName(a.name)))) continue; const k = [a.name, a.version, a.command].join('|').toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push({ id: a.key, name: a.name, publisher: a.publisher, version: a.version, size: a.size * 1024, date: /^\d{8}$/.test(a.date) ? a.date : '', shared: U.shared(a) }); }
    this.all = [].concat(r.apps || []); return out.sort((a, b) => a.name.localeCompare(b.name));
  }
  get bases() { const d = this.dirs; return [d.files, d.files86, d.local, d.local && path.join(d.local, 'Programs'), d.roaming, d.programdata].filter(Boolean); }
  /** Nunca saem inteiras, nem o que as contém. A primeira (Windows) também protege tudo o que está dentro. */
  get keep() { const d = this.dirs; return [d.windows, d.files, d.files86, d.common, d.common86, d.programdata, d.home, d.local, d.local && path.join(d.local, 'Programs'), d.roaming, d.low, d.documents, d.documents && path.join(d.documents, 'My Games'), d.saved, d.desktop, d.pub, d.menu]; }

  /** Guarda por onde reconhecer o programa, antes que o desinstalador apague as pistas. */
  async learn(id) {
    const a = this.all?.find(x => x.key === id); if (!a) throw new Error('gone'); const others = this.all.filter(x => x.key !== id && !(x.name === a.name && x.location === a.location)), known = U.identity(a, this.bases);
    let loc = path.isAbsolute(a.location || '') ? path.normalize(a.location) : ''; if (!loc) for (const f of [known.exes[0], exeOf(a.command)]) if (f && path.isAbsolute(f) && U.rootOf(path.dirname(f), known, others, this.keep, this.bases) === 'sure') { loc = path.dirname(path.normalize(f)); break; }
    let sure = loc ? U.rootOf(loc, known, others, this.keep, this.bases) : ''; if (sure === 'sure' && fs.existsSync(path.join(loc, 'steamapps'))) sure = 'maybe';
    const exes = sure === 'sure' ? (await list(loc)).filter(e => e.isFile() && /\.exe$/i.test(e.name) && !/unins|setup|install|update|crash|vc_?redist/i.test(e.name)).map(e => e.name) : known.exes.map(U.leaf);
    const steam = /steam:\/\/uninstall\/(\d+)/i.exec(a.command)?.[1] || '', lib = steam && /^(.*[\\/]steamapps)[\\/]common[\\/][^\\/]+[\\/]?$/i.exec(loc)?.[1] || '', st = steam ? path.dirname(exeOf(a.command) || '') : '';
    return this.app = { key: id, name: a.name, command: a.command, loc, sure, names: known.names, makers: known.makers, exes: [...new Set(exes)], roots: sure === 'sure' ? [loc.replace(/[\\/]+$/, '') + path.sep] : known.exes, steam, lib, st };
  }
  /** Abre o desinstalador. `false`: não deu para abrir, e só resta procurar o que dá para apagar sem ele. */
  async start(id) { const a = await this.learn(id); this.last = null; const c = U.command(a.command); if (!c) return false; try { await this.launch(c); return true; } catch (e) { this.diag('desinstalar', a.name, e.message); return false; } }
  /** O programa ainda está na lista do Windows? */
  async present() { if (!this.app) return false; try { await this.reg('query', this.app.key); return true; } catch { return false; } }

  async find() {
    const a = this.app, D = this.dirs; if (!a) throw new Error('gone'); const f = await this.read(a.roots.length ? a.roots : ['\u0001']); if (!f?.ok) throw new Error('registry');
    const others = [].concat(f.apps || []).filter(x => x.key !== a.key), items = [], ids = new Set(), me = new Set(a.names), makers = new Set(a.makers);
    const add = x => { const id = [x.kind, x.path || x.key, x.value || ''].join('|'), k = id.toLowerCase(); if (ids.has(k)) return; ids.add(k); items.push({ id, size: 0, ...x }); };
    const folder = async (p, group, why) => { if (this.keep.some(k => k && U.within(k, p)) || !(await there(p))) return; const m = await isDir(p) ? await measure(p) : { size: (await fs.promises.lstat(p)).size }; add({ kind: 'path', group, why, name: path.basename(p), path: p, size: m.size }); };
    const mine = (name, full) => (!me.has(U.tight(name)) ? '' : U.claimed(name, full, others) ? 'maybe' : 'sure');

    if (a.loc && a.sure) await folder(a.loc, U.rootOf(a.loc, a, others, this.keep, this.bases) === 'sure' ? a.sure : 'maybe', 'install');
    if (a.loc && a.sure === 'sure' && D.local) for (const b of [D.files, D.files86, D.programdata].filter(b => b && U.within(a.loc, b))) await folder(path.join(D.local, 'VirtualStore', path.relative(path.parse(b).root, b), path.relative(b, a.loc)), 'sure', 'data');

    // pastas com o nome do programa, soltas ou dentro da pasta do fabricante
    const data = [D.local, D.local && path.join(D.local, 'Programs'), D.roaming, D.low, D.programdata, D.files, D.files86, D.common, D.common86].filter(Boolean), own = [D.documents, D.documents && path.join(D.documents, 'My Games'), D.saved].filter(Boolean);
    for (const [l, saves] of [[data, false], [own, true]]) for (const d of l) for (const e of await list(d)) {
      if (!e.isDirectory() || e.isSymbolicLink()) continue; const p = path.join(d, e.name), g = mine(e.name, p); if (g) { await folder(p, saves ? 'maybe' : g, saves ? 'saves' : 'data'); continue; }
      if (!makers.has(U.tight(e.name))) continue; const inside = await list(p); let n = 0; for (const s of inside) { const q = path.join(p, s.name), y = s.isDirectory() && !s.isSymbolicLink() && mine(s.name, q); if (!y) continue; if (y === 'sure') n++; await folder(q, saves ? 'maybe' : y, saves ? 'saves' : 'data'); }
      // a pasta do fabricante só sai se tudo dentro dela era deste programa, ou se já está vazia
      if (n === inside.length && !saves && !U.claimed(e.name, p, others) && !/^microsoft$/i.test(e.name)) await folder(p, 'sure', 'maker');
    }
    if (D.home) for (const e of await list(D.home)) if (e.isDirectory() && e.name.startsWith('.') && me.has(U.tight(e.name))) await folder(path.join(D.home, e.name), 'maybe', 'data');
    if (D.local) for (const e of await list(path.join(D.local, 'CrashDumps'))) if (e.isFile() && a.exes.some(x => e.name.toLowerCase().startsWith(x.toLowerCase() + '.'))) await folder(path.join(D.local, 'CrashDumps', e.name), 'sure', 'dump');
    if (a.steam) { for (const n of ['workshop/content', 'shadercache', 'compatdata', 'downloading']) if (a.lib) await folder(path.join(a.lib, n, a.steam), 'sure', 'data'); for (const u of await list(path.join(a.st, 'userdata'))) if (u.isDirectory()) await folder(path.join(a.st, 'userdata', u.name, a.steam), 'maybe', 'saves'); }

    // atalhos: menu Iniciar e área de trabalho, do usuário e de todos, e os fixados na barra de tarefas
    const hit = t => a.roots.some(r => String(t).toLowerCase().startsWith(r.toLowerCase())), links = async (d, deep) => { for (const e of await list(d)) { const p = path.join(d, e.name); if (e.isDirectory() && !e.isSymbolicLink()) { if (!deep) continue; if (mine(e.name, p) === 'sure') await folder(p, 'sure', 'menu'); else await links(p, deep - 1); } else if (/\.lnk$/i.test(e.name)) { let t = ''; try { t = this.shortcut(p); } catch { continue; } if (hit(t)) add({ kind: 'path', group: 'sure', why: 'link', name: e.name.replace(/\.lnk$/i, ''), path: p, target: t }); } } };
    for (const [d, n] of [[D.menu, 4], [D.programdata && path.join(D.programdata, 'Microsoft', 'Windows', 'Start Menu'), 4], [D.desktop, 0], [D.pub, 0], [D.roaming && path.join(D.roaming, 'Microsoft', 'Internet Explorer', 'Quick Launch'), 3], [D.roaming && path.join(D.roaming, 'Microsoft', 'Windows', 'SendTo'), 0]]) if (d) await links(d, n);

    // registro, serviços e tarefas
    if ([].concat(f.apps || []).some(x => x.key === a.key) && /^HK(CU|LM)\\/.test(a.key)) add({ kind: 'key', group: 'sure', why: 'uninstall', name: a.name, key: a.key });
    for (const r of [].concat(f.refs || [])) {
      if (r.kind === 'task') { if (/^\\[^"]*$/.test(r.key)) add({ kind: 'task', group: 'sure', why: 'task', name: r.name, key: r.key, target: r.target }); continue; }
      if (!/^HK(CU|LM)\\/i.test(r.key) || !r.key.split('\\').every(plainKey)) continue; const t = U.tight(r.name);
      if (r.kind === 'value') { if (!/["\u0000-\u001f]|\\$/.test(r.name)) add({ kind: 'value', group: 'sure', why: r.why, name: r.name, key: r.key, value: r.name, target: r.target }); continue; }
      if (r.kind === 'service') { add({ kind: 'service', group: 'sure', why: 'service', name: r.name, key: r.key, value: r.name, target: r.target }); continue; }
      if (r.why === 'class' && SHARED.test(r.name)) continue; add({ kind: 'key', group: r.why !== 'class' || [...me].some(n => n.length >= 4 && t.includes(n)) || a.exes.some(x => t.includes(U.tight(x.replace(/\.exe$/i, '')))) ? 'sure' : 'maybe', why: r.why, name: r.name, key: r.key, target: r.target });
    }
    for (const k of [].concat(f.software || [])) {
      if (!plainKey(k.name)) continue; const base = k.root + '\\' + k.name, g = /^microsoft$/i.test(k.name) ? '' : mine(k.name); if (g) { add({ kind: 'key', group: g, why: 'settings', name: k.name, key: base }); continue; }
      if (!makers.has(U.tight(k.name))) continue; const ms = /^microsoft$/i.test(k.name), sub = [].concat(k.sub || []); let n = 0; for (const s of sub) { const y = plainKey(s) && mine(s); if (!y) continue; if (y === 'sure') n++; add({ kind: 'key', group: ms ? 'maybe' : y, why: 'settings', name: s, key: base + '\\' + s }); }
      if (!ms && n > 0 && n === sub.length && !U.claimed(k.name, '', others)) add({ kind: 'key', group: 'sure', why: 'settings', name: k.name, key: base });
    }
    // o que já vai junto com a pasta ou a chave de cima, no mesmo grupo, não aparece duas vezes
    const top = x => (x.kind === 'path' ? x.path : x.kind === 'key' ? x.key : ''), left = items.filter(x => !top(x) || !items.some(y => y !== x && y.kind === x.kind && y.group === x.group && low(top(y)) !== low(top(x)) && U.within(top(x), top(y))));
    const by = { sure: 0, maybe: 1 }; return { app: a.name, items: left.sort((x, y) => by[x.group] - by[y.group] || (x.kind === 'path' ? 0 : 1) - (y.kind === 'path' ? 0 : 1) || y.size - x.size || x.name.localeCompare(y.name)) };
  }

  /** Apaga os escolhidos. Procura de novo antes: só sai o que ainda é deste programa, no mesmo grupo. O que é do PC todo vai num pedido só de administrador. */
  clean(ids, forever = false) {
    return this.lock(async () => {
      const was = new Map((this.last?.items || []).map(i => [i.id, i])), now = new Map((await this.find()).items.map(i => [i.id, i])), done = [], admin = [], dir = path.join(this.backups, this.now().toISOString().replace(/[:T]/g, '-').slice(0, 19)); let n = 0;
      const ok = b => done.push({ id: b.id, name: b.name, state: 'ok', size: b.size, reg: b.kind !== 'path', forever: b.kind === 'path' && forever }), up = b => admin.push({ id: b.id, kind: b.kind, path: b.path, key: b.key, value: b.value, forever, file: path.join(dir, `${++n}-${b.name.replace(/[^\w.-]/g, '_').slice(0, 60)}.${b.kind === 'task' ? 'xml' : 'reg'}`) });
      for (const id of new Set(ids)) {
        const a = was.get(id), b = now.get(id); if (!a) continue; if (!b || a.group !== b.group) { done.push({ id, name: a.name, state: 'changed' }); continue; }
        if (b.kind === 'service' || b.kind === 'task' || /^HKLM\\/i.test(b.key || '')) { up(b); continue; }
        try { if (b.kind === 'path') { if (await there(b.path)) { await (forever ? this.erase(b.path) : this.trash(b.path)); if (await there(b.path)) throw new Error('still there'); } } else await this.unreg(b, dir); ok(b); } catch (e) { this.diag('desinstalar', id, e.message); if (b.kind === 'path') up(b); else done.push({ id, name: b.name, state: 'failed' }); }
      }
      let denied = false; if (admin.length) {
        await fs.promises.mkdir(dir, { recursive: true }); let r = null; try { r = await this.elevate(admin); } catch (e) { this.diag('desinstalar', 'admin', e.message); r = {}; } denied = !r;
        for (const x of admin) { const b = now.get(x.id), bad = r ? r[x.id] ?? 'no answer' : 'denied'; if (!bad) ok(b); else { this.diag('desinstalar', x.id, bad); done.push({ id: x.id, name: b.name, state: 'failed' }); } }
      }
      this.last = await this.find(); return { ...this.last, done, denied, backup: done.some(d => d.reg) ? dir : null };
    });
  }
}
module.exports = { Uninstaller, readApps, elevate };
