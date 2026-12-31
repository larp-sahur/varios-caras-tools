'use strict';
// Aba Cleanup: procura restos de programas desinstalados. Procurar só lê. Apagar manda para a Lixeira e guarda uma cópia do que sair do registro.
const fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const C = require('../core/cleanup');
const sys = p => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', p);
const exec = (file, args) => new Promise((ok, no) => execFile(file, args, { windowsHide: true, timeout: 60e3, maxBuffer: 20e6, encoding: 'utf8' }, (e, out) => (e ? no(e) : ok(out))));
const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', CLASSES = 'HKCU\\Software\\Classes\\';
const DAY = 864e5, MAX = 3e5;

/** Dados do registro, por um script que só lê. */
const readFacts = async () => JSON.parse(await exec(sys('WindowsPowerShell\\v1.0\\powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'cleanup.ps1')]));
const reg = (...a) => exec(sys('reg.exe'), a);

const list = async d => { try { return await fs.promises.readdir(d, { withFileTypes: true }); } catch { return []; } };
const dirs = async d => (await list(d)).filter(e => e.isDirectory() && !e.isSymbolicLink());
/** Existe? Sem permissão para ver conta como existe: na dúvida, nada é apagado. */
const exists = async p => { try { await fs.promises.lstat(p); return true; } catch (e) { return !['ENOENT', 'ENOTDIR'].includes(e.code); } };
/** O arquivo sumiu de um disco que está ligado. Num disco desligado, não dá para afirmar. */
const missing = async p => /^[a-z]:\\/i.test(p) && !(await exists(p)) && fs.existsSync(p.slice(0, 3));

/** Soma uma pasta sem seguir atalhos de pasta. `whole` é falso quando algo não pôde ser lido. */
async function measure(root) {
  const r = { size: 0, files: [], whole: true, at: 0 }, todo = [root]; let n = 0;
  while (todo.length) {
    const d = todo.pop(); let l; try { l = await fs.promises.readdir(d, { withFileTypes: true }); } catch { r.whole = false; continue; }
    for (const e of l) {
      if (++n > MAX) { r.whole = false; return r; } const p = path.join(d, e.name);
      if (e.isDirectory() && !e.isSymbolicLink()) { todo.push(p); continue; }
      r.files.push(p); try { const s = await fs.promises.lstat(p); r.size += s.size; r.at = Math.max(r.at, s.mtimeMs); } catch { r.whole = false; }
    }
  }
  return r;
}

class Cleanup {
  /** dirs: { local, roaming, low, documents, saved, desktop, menu }. O resto pode ser trocado nos testes. */
  constructor(o) { Object.assign(this, { facts: readFacts, reg, diag() {}, now: () => new Date() }, o); this.last = null; this.busy = false; }

  /** Bibliotecas da Steam e os jogos instalados. `sure` é falso se alguma não pôde ser lida (um disco externo desligado, por exemplo). */
  async steam(root) {
    const out = { libs: [], have: new Set(), folders: new Set(), sure: false }; if (!root) return out; root = path.normalize(root);
    let text; try { text = await fs.promises.readFile(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8'); } catch { return out; }
    out.libs = [...new Set([root, ...C.vdf(text, 'path').map(p => path.normalize(p))].map(p => p.toLowerCase()))]; out.sure = true;
    for (const l of out.libs) {
      let f; try { f = await fs.promises.readdir(path.join(l, 'steamapps')); } catch { out.sure = false; continue; }
      for (const m of f.filter(x => /^appmanifest_\d+\.acf$/i.test(x))) { out.have.add(/\d+/.exec(m)[0]); try { const t = await fs.promises.readFile(path.join(l, 'steamapps', m), 'utf8'), d = C.vdf(t, 'installdir')[0]; if (d) out.folders.add(d.toLowerCase()); else out.sure = false; } catch { out.sure = false; } }
    }
    return out;
  }

  /** Versões antigas do Roblox. A atual é a do link roblox-player; sem ela no disco, nada é dado como antigo. Uma mais nova que a atual pode ser atualização em andamento. */
  async roblox(f) {
    if (!this.dirs.local) return []; const root = path.join(this.dirs.local, 'Roblox', 'Versions'), low = root.toLowerCase() + path.sep;
    const uses = c => { const p = path.normalize(c || '').toLowerCase(); return p.startsWith(low) ? p.slice(low.length).split(path.sep)[0] : ''; }, exe = C.exeOf((f.protocols || []).find(p => p.key.toLowerCase() === 'roblox-player')?.command), cur = uses(exe);
    if (!/^version-/.test(cur) || !fs.existsSync(exe)) return []; const at = (await fs.promises.stat(path.join(root, cur))).mtimeMs, out = [];
    const used = new Set([cur, ...[...(f.protocols || []), ...(f.run || [])].map(x => uses(C.exeOf(x.command))), ...(f.apps || []).map(a => uses(a.location))]);
    for (const e of await dirs(root)) { const p = path.join(root, e.name); if (!/^version-[0-9a-f]+$/i.test(e.name) || used.has(e.name.toLowerCase()) || !fs.existsSync(path.join(p, 'RobloxPlayerBeta.exe')) || fs.existsSync(path.join(p, 'RobloxStudioBeta.exe')) || (await fs.promises.stat(p)).mtimeMs >= at) continue; const m = await measure(p); if (m.whole) out.push({ name: 'Roblox ' + e.name, path: p, size: m.size }); }
    return out;
  }

  async find() {
    const f = await this.facts(); if (!f?.ok) throw new Error('registry'); const D = this.dirs, items = [], seen = new Set();
    const add = x => { const id = x.kind + '|' + (x.path || x.key); if (seen.has(id.toLowerCase())) return; seen.add(id.toLowerCase()); items.push({ id, size: 0, ...x }); };
    const apps = f.apps || [], games = f.games || [], st = await this.steam(f.steam), names = apps.map(a => a.name), gone = st.sure ? C.goneGames(games, st.have, names) : [];

    // jogos da Steam: pastas sem nenhum registro de instalação, e os saves dos que saíram
    if (st.sure) {
      for (const l of st.libs) for (const e of await dirs(path.join(l, 'steamapps', 'common'))) {
        if (st.folders.has(e.name.toLowerCase()) || /^steam(works shared| controller configs)$/i.test(e.name)) continue;
        const p = path.join(l, 'steamapps', 'common', e.name), m = await measure(p); if (!m.whole) continue;
        add({ kind: 'path', group: C.onlyLogs(m.files) ? 'safe' : 'saves', why: 'steamgame', name: e.name, path: p, size: m.size });
      }
      const ud = path.join(path.normalize(f.steam), 'userdata');
      for (const u of await dirs(ud)) for (const e of await dirs(path.join(ud, u.name))) { const g = gone.find(x => String(x.id) === e.name); if (g) { const p = path.join(ud, u.name, e.name), m = await measure(p); add({ kind: 'path', group: 'saves', why: 'steamsave', name: g.name, path: p, size: m.size }); } }
    }

    // pastas com o nome de um jogo que saiu, inclusive dentro da pasta do estúdio
    const folders = [...[D.local, D.roaming, D.low, D.documents, D.documents && path.join(D.documents, 'My Games'), D.saved].map(d => [d, 0]), [D.low, 1], [D.saved, 1]].filter(x => x[0]);
    for (const [d, deep] of folders) for (const a of await dirs(d)) for (const n of deep ? (await dirs(path.join(d, a.name))).map(b => path.join(a.name, b.name)) : [a.name]) {
      const g = C.matchGone(path.basename(n), gone); if (!g) continue; const p = path.join(d, n), m = await measure(p);
      add({ kind: 'path', group: m.whole && !m.files.length ? 'safe' : 'saves', why: m.whole && !m.files.length ? 'empty' : 'gamedata', name: g.name, path: p, size: m.size });
    }

    if (D.local) for (const e of await list(path.join(D.local, 'CrashDumps'))) if (e.isFile() && /\.dmp$/i.test(e.name)) { const p = path.join(D.local, 'CrashDumps', e.name); let s = 0; try { s = (await fs.promises.stat(p)).size; } catch { continue; } add({ kind: 'path', group: 'safe', why: 'dump', name: e.name, path: p, size: s }); }

    for (const x of await this.roblox(f)) add({ kind: 'path', group: 'safe', why: 'oldversion', ...x });

    /** Programas para que um atalho, um link ou a inicialização do Windows ainda aponta. */
    const live = [], uses = (name, exe) => { if (exe) live.push({ name, path: path.normalize(exe).toLowerCase() }); };
    // atalhos do usuário para programas que não existem mais
    const links = async (d, deep) => { for (const e of await list(d)) { const p = path.join(d, e.name); if (e.isDirectory() && !e.isSymbolicLink()) { if (deep) await links(p, deep - 1); } else if (/\.lnk$/i.test(e.name)) { let t = ''; try { t = this.shortcut(p); } catch { continue; } if (t && await missing(t)) add({ kind: 'path', group: 'safe', why: 'shortcut', name: e.name.replace(/\.lnk$/i, ''), path: p, target: t }); else uses(e.name.replace(/\.lnk$/i, ''), t); } } };
    if (D.menu) await links(D.menu, 4); if (D.desktop) await links(D.desktop, 0);

    // registro: só chaves do próprio usuário
    for (const k of f.protocols || []) {
      if (!/^[\w.+-]+$/.test(k.key)) continue; const exe = C.exeOf(k.command), id = /^discord-\d+$/.test(k.key) && /steam:\/\/run\/(\d+)/i.exec(k.command)?.[1];
      const off = exe && await missing(exe); if (!off) uses(k.key, exe);
      if (off) add({ kind: 'key', group: 'safe', why: 'protocol', name: k.key, key: CLASSES + k.key, target: exe });
      else if (id && st.sure && !st.have.has(id)) add({ kind: 'key', group: 'safe', why: 'protocol', name: games.find(g => String(g.id) === id)?.name || k.key, key: CLASSES + k.key });
    }
    for (const r of f.run || []) { const exe = C.exeOf(r.command); if (exe && !/["%]/.test(r.name) && await missing(exe)) add({ kind: 'value', group: 'safe', why: 'startup', name: r.name, key: RUN + '|' + r.name, value: r.name, target: exe }); else uses(r.name, exe); }
    // demais pastas de dados: vazias podem sair; com conteúdo e sem dono conhecido, entram em "unknown", que nunca vem marcado. `used` é o que ainda aponta para dentro da pasta
    for (const d of [D.local, D.roaming, D.low].filter(Boolean)) for (const e of await dirs(d)) {
      const p = path.join(d, e.name); if (C.belongs(e.name, apps) || items.some(i => i.path && (i.path === p || i.path.startsWith(p + path.sep)))) continue;
      const m = await measure(p); let at = 0; try { at = (await fs.promises.stat(p)).mtimeMs; } catch { continue; }
      if (m.whole && !m.files.length) { if (this.now() - at > DAY) add({ kind: 'path', group: 'safe', why: 'empty', name: e.name, path: p, ask: true }); } else add({ kind: 'path', group: 'unknown', why: 'unknown', name: e.name, path: p, size: m.size, at: m.at, used: live.find(x => x.path.startsWith(p.toLowerCase() + path.sep))?.name || '' });
    }
    const by = { safe: 0, saves: 1, unknown: 2 }; return { items: items.sort((a, b) => by[a.group] - by[b.group] || b.size - a.size || a.name.localeCompare(b.name)), steam: st.sure || !f.steam };
  }

  async lock(fn) { if (this.busy) throw new Error('busy'); this.busy = true; try { return await fn(); } finally { this.busy = false; } }
  scan() { return this.lock(async () => { this.last = await this.find(); return this.last; }); }
  /** O caminho de um item mostrado, para abrir a pasta dele. */
  pathOf(id) { return this.last?.items.find(i => i.id === id)?.path || null; }

  /** Guarda a chave num arquivo .reg e só então apaga. */
  async unreg(it, dir) {
    const whole = it.kind === 'value' ? RUN : it.key, file = path.join(dir, it.name.replace(/[^\w.-]/g, '_') + '-' + it.kind + '.reg');
    await fs.promises.mkdir(dir, { recursive: true }); await this.reg('export', whole, file, '/y'); if (!(await fs.promises.stat(file)).size) throw new Error('backup');
    await (it.kind === 'value' ? this.reg('delete', RUN, '/v', it.value, '/f') : this.reg('delete', it.key, '/f'));
  }
  /** Apaga os escolhidos. Procura de novo antes: só sai o que continua sendo resto, no mesmo grupo em que foi mostrado. Uma pasta desconhecida que mudou nesse tempo está em uso, então fica. */
  clean(ids) {
    return this.lock(async () => {
      const was = new Map((this.last?.items || []).map(i => [i.id, i])), now = new Map((await this.find()).items.map(i => [i.id, i])), done = []; const t = this.now().toISOString().replace(/[:T]/g, '-').slice(0, 19), dir = path.join(this.backups, t);
      for (const id of new Set(ids)) {
        const a = was.get(id), b = now.get(id); if (!a) continue; if (!b || a.group !== b.group || (b.group === 'unknown' && (b.at !== a.at || b.used !== a.used))) { done.push({ id, name: a.name, state: 'changed' }); continue; }
        try { if (b.kind === 'path') { await this.trash(b.path); if (await exists(b.path)) throw new Error('still there'); } else await this.unreg(b, dir); done.push({ id, name: b.name, state: 'ok', size: b.size, reg: b.kind !== 'path' }); } catch (e) { this.diag('limpeza', id, e.message); done.push({ id, name: b.name, state: 'failed' }); }
      }
      this.last = await this.find(); return { ...this.last, done, backup: done.some(d => d.reg) ? dir : null };
    });
  }
}
module.exports = { Cleanup, measure };
