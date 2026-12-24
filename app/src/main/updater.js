'use strict';
// Atualização automática pelas versões publicadas no GitHub (electron-updater). Só verifica e pergunta: baixa e instala apenas quando o usuário aceita.
class Updater {
  constructor({ au, app, enabled, diag, update }) {
    Object.assign(this, { au, app, enabled, diag, update }); this.st = { state: au ? 'idle' : 'off', version: null, pct: 0, error: null, later: false, at: null }; if (!au) return;
    au.autoDownload = false; au.autoInstallOnAppQuit = false; au.allowDowngrade = false; au.logger = null;
    au.on('checking-for-update', () => this.set({ state: 'checking', error: null })); au.on('update-not-available', () => this.set({ state: 'none', at: Date.now() }));
    au.on('update-available', i => this.set({ state: 'found', version: i.version, pct: 0, later: this.skip === i.version, at: Date.now() })); au.on('download-progress', p => { const v = Math.floor(p.percent); if (v !== this.st.pct) this.set({ pct: v }); });
    au.on('update-downloaded', i => { this.diag('atualização pronta', i.version); this.set({ state: 'ready', version: i.version, pct: 100 }); this.install(); }); au.on('error', e => { this.diag('atualização', e?.message || e); if (this.st.state !== 'ready') this.set({ state: 'error', error: /404/.test(e?.message || '') ? 'missing' : 'net' }); });
  }
  set(p) { Object.assign(this.st, p); this.update(this.view()); }
  view() { return { ...this.st, current: this.app.getVersion() }; }
  start() { if (!this.au) return; const go = () => { if (this.enabled()) this.check(); }; setTimeout(go, 8000).unref?.(); setInterval(go, 4 * 3600e3).unref?.(); }
  async check() { if (this.au && !['checking', 'loading', 'ready'].includes(this.st.state)) try { await this.au.checkForUpdates(); } catch { /* o evento "error" já registrou */ } return this.view(); }
  /** O usuário aceitou: baixa, instala e reabre. */
  async accept() { if (this.st.state === 'ready') this.install(); else if (this.st.state === 'found' || (this.st.state === 'error' && this.st.version)) { this.set({ state: 'loading', pct: 0, error: null }); try { await this.au.downloadUpdate(); } catch { /* o evento "error" já registrou */ } } return this.view(); }
  later() { this.skip = this.st.version; this.set({ later: true }); return this.view(); }
  install() { if (this.st.state !== 'ready') return false; setImmediate(() => this.au.quitAndInstall(true, true)); return true; }
}
module.exports = { Updater };
