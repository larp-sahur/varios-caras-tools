'use strict';
// Atualização automática pelas versões publicadas no GitHub (electron-updater). Só verifica e pergunta: baixa e instala apenas quando o usuário aceita.
const fs = require('fs'), path = require('path');
const { between, clean } = require('../core/changelog');
/** Pasta onde o electron-updater guarda o que baixa; o nome dela vem no instalador. */
function cacheDir(resources, local) { try { const n = /^updaterCacheDirName:\s*['"]?([\w.-]+-updater)['"]?\s*$/m.exec(fs.readFileSync(path.join(resources, 'app-update.yml'), 'utf8'))?.[1]; return n && local ? path.join(local, n) : ''; } catch { return ''; } }
/**
 * Depois de instalar, sobram duas cópias do instalador. A de `installer.exe` fica: com ela, a próxima atualização baixa só o que mudou.
 * A de `pending` não serve mais e sai. Devolve false se algo ainda estava em uso.
 */
async function tidy(dir) {
  const p = path.join(dir, 'pending'); let l; try { await fs.promises.access(path.join(dir, 'installer.exe')); l = await fs.promises.readdir(p); } catch { return true; } let ok = true;
  for (const n of l) if (/\.exe$/i.test(n) || n === 'update-info.json') try { await fs.promises.unlink(path.join(p, n)); } catch { ok = false; } return ok;
}
class Updater {
  constructor({ au, app, enabled, diag, update, notes, cache }) {
    Object.assign(this, { au, app, enabled, diag, update, notes, cache }); this.st = { state: au ? 'idle' : 'off', version: null, pct: 0, error: null, later: false, at: null, news: null }; if (!au) return;
    au.autoDownload = false; au.autoInstallOnAppQuit = false; au.allowDowngrade = false; au.logger = null;
    au.on('checking-for-update', () => this.set({ state: 'checking', error: null })); au.on('update-not-available', () => this.set({ state: 'none', at: Date.now() }));
    au.on('update-available', i => { this.set({ state: 'found', version: i.version, pct: 0, later: this.skip === i.version, at: Date.now() }); this.loadNews(i.version); }); au.on('download-progress', p => { const v = Math.floor(p.percent); if (v !== this.st.pct) this.set({ pct: v }); });
    au.on('update-downloaded', i => { this.diag('atualização pronta', i.version); this.set({ state: 'ready', version: i.version, pct: 100 }); this.install(); }); au.on('error', e => { this.diag('atualização', e?.message || e); if (this.st.state !== 'ready') this.set({ state: 'error', error: /404/.test(e?.message || '') ? 'missing' : 'net' }); });
  }
  set(p) { Object.assign(this.st, p); this.update(this.view()); }
  /** Novidades entre a versão instalada e a nova. Se não der para ler, a pergunta continua igual, só sem a lista. */
  async loadNews(v) { if (!this.notes || this.newsOf === v) return; this.newsOf = v; try { const l = between(clean(await this.notes(v)), this.app.getVersion(), v); if (this.newsOf === v) this.set({ news: l.length ? l : null }); } catch (e) { this.newsOf = null; this.diag('novidades', e?.message || e); } }
  view() { return { ...this.st, current: this.app.getVersion() }; }
  start() { if (!this.au) return; const go = () => { if (this.enabled()) this.check(); }; setTimeout(go, 8000).unref?.(); setInterval(go, 4 * 3600e3).unref?.(); this.sweep(); }
  /** Espera o instalador que acabou de reabrir o app fechar; nunca mexe durante um download. */
  sweep(left = 5, ms = 45e3) { if (!this.cache || !left) return; setTimeout(async () => { if (['loading', 'ready'].includes(this.st.state)) return; if (!(await tidy(this.cache))) this.sweep(left - 1, ms); }, ms).unref?.(); }
  async check() { if (this.au && !['checking', 'loading', 'ready'].includes(this.st.state)) try { await this.au.checkForUpdates(); } catch { /* o evento "error" já registrou */ } return this.view(); }
  /** O usuário aceitou: baixa, instala e reabre. */
  async accept() { if (this.st.state === 'ready') this.install(); else if (this.st.state === 'found' || (this.st.state === 'error' && this.st.version)) { this.set({ state: 'loading', pct: 0, error: null }); try { await this.au.downloadUpdate(); } catch { /* o evento "error" já registrou */ } } return this.view(); }
  later() { this.skip = this.st.version; this.set({ later: true }); return this.view(); }
  install() { if (this.st.state !== 'ready') return false; setImmediate(() => this.au.quitAndInstall(true, true)); return true; }
}
module.exports = { Updater, cacheDir, tidy };
