'use strict';
/** Aba Cleanup, no alto: restos de programas desinstalados. Nada é lido nem apagado sem um clique. */
const LZ = { d: null, busy: '', err: '', pick: new Set(), res: null };
const lzSize = b => (!b ? '-' : b < 1048576 ? NF[0].format(Math.max(1, b / 1024)) + ' KB' : b < 1073741824 ? NF[1].format(b / 1048576) + ' MB' : NF[2].format(b / 1073741824) + ' GB');
const LZWHY = { steamgame: tr('Steam folder of a game that isn’t installed'), steamsave: tr('Steam saves of a game that isn’t installed'), gamedata: tr('Data of a game that isn’t installed'), empty: tr('Empty folder'), dump: tr('Crash report'), oldversion: tr('Old version, replaced by a newer one'), shortcut: tr('Shortcut to a program that no longer exists'), protocol: tr('Registry link to a program that no longer exists'), startup: tr('Startup entry for a program that no longer exists'), unknown: tr('No installed program found with this name') };
const LZGROUP = [['safe', tr('Safe to delete'), tr('The program is gone, it was replaced by a newer version, or there is nothing inside.')], ['saves', tr('May have saves or settings'), tr('The game isn’t installed, but you may want these if you play it again. Nothing here is selected for you.')], ['unknown', tr('Unknown'), tr('The app can’t tell what these belong to, and many are used by installed programs. It never deletes them.')]];
const lzPicked = () => (LZ.d?.items || []).filter(i => LZ.pick.has(i.id));
/** Só vem marcado o que tem prova de que o programa saiu; pasta vazia sem dono conhecido (ask) espera o clique. */
function lzTake(d) { LZ.d = d; LZ.pick = new Set(d.items.filter(i => i.group === 'safe' && !i.ask).map(i => i.id)); }
async function lzDo(kind, f) { if (LZ.busy) return; LZ.busy = kind; LZ.err = ''; drawClean(); try { await f(); } catch (e) { LZ.err = e.message; } LZ.busy = ''; drawClean(); }
const lzScan = () => lzDo('scan', async () => { LZ.res = null; lzTake(await api.call('clean', 'scan')); });
const lzRun = () => lzDo('run', async () => { const r = await api.call('clean', 'run', lzPicked().map(i => i.id)); if (r) { lzTake(r); LZ.res = r; } });
function lzBar() { const b = $('#lzbar'); if (!b) return; const p = lzPicked(); fill(b, h('button', { class: LZ.d ? '' : 'pri', disabled: !!LZ.busy, onclick: lzScan }, LZ.busy === 'scan' ? tr('Scanning…') : LZ.d ? tr('Scan again') : tr('Scan')), LZ.d && h('button', { class: 'pri', disabled: !!LZ.busy || !p.length, onclick: lzRun }, LZ.busy === 'run' ? tr('Deleting…') : tr('Delete selected ({0})', p.length)), LZ.d && p.some(i => i.size) && h('span', { class: 'dim num' }, lzSize(p.reduce((a, i) => a + i.size, 0)))); }
const lzRow = i => h('tr', null, h('td', { class: 'lzc' }, i.group !== 'unknown' && h('input', { type: 'checkbox', checked: LZ.pick.has(i.id), disabled: !!LZ.busy, 'aria-label': i.name, onchange: e => { if (e.target.checked) LZ.pick.add(i.id); else LZ.pick.delete(i.id); lzBar(); } })), h('td', null, h('div', null, i.name), h('div', { class: 'dim sm' }, LZWHY[i.why]), h('div', { class: 'faint sm lzp' }, i.path || i.key.replace('|', ' › '), i.target && ' → ' + i.target)), h('td', { class: 'num lzs' }, i.path && i.size ? lzSize(i.size) : ''), h('td', { class: 'lzo' }, i.path && h('button', { class: 'txt sm', onclick: () => api.call('clean', 'open', i.id).catch(() => {}) }, tr('Show in folder'))));
function lzDone() {
  const r = LZ.res; if (!r) return null; const n = s => r.done.filter(d => d.state === s), ok = n('ok'), bad = n('failed'), ch = n('changed'), files = ok.filter(d => !d.reg);
  return h('div', { class: 'lzres', role: 'status' }, ok.length > 0 && h('p', { class: 'good' }, tr('{0} items deleted.', ok.length), files.length > 0 && ' ' + tr('Files are in the Recycle Bin. The space ({0}) is freed when you empty it.', lzSize(files.reduce((a, d) => a + d.size, 0)))), r.backup && h('p', null, tr('A backup of the registry entries was saved.'), ' ', h('button', { class: 'txt', onclick: () => api.call('clean', 'backup').catch(() => {}) }, tr('Open backup folder'))), bad.length > 0 && h('p', { class: 'bad' }, tr('Couldn’t delete: {0}. A program may be using it.', bad.map(d => d.name).join(', '))), ch.length > 0 && h('p', { class: 'dim' }, tr('Kept because something changed since the scan: {0}.', ch.map(d => d.name).join(', '))));
}
function drawClean() {
  const top = $('.pbody', pages.limpeza)?.scrollTop || 0, d = LZ.d;
  page('limpeza', tr('Cleanup'), h('div', { class: 'row wrap', id: 'lzbar' }), LZ.err && h('p', { class: 'bad', role: 'alert' }, LZ.err), lzDone(),
    !d && h('p', { class: 'dim' }, tr('Finds files, shortcuts and registry entries left behind by uninstalled games and programs. Scanning only reads. Files you delete go to the Recycle Bin.')),
    d && !d.steam && h('p', { class: 'dim' }, tr('A Steam library couldn’t be read (a drive may be disconnected), so Steam games were skipped.')),
    d && !d.items.length && h('p', null, tr('Nothing left behind was found.')),
    d && LZGROUP.map(([k, t, s]) => { const l = d.items.filter(i => i.group === k); return l.length > 0 && h('section', { class: 'lzg' }, h('h3', null, t, ' ', h('span', { class: 'dim num' }, l.length)), h('p', { class: 'dim sm' }, s), h('table', { class: 'lzt' }, h('tbody', null, l.map(lzRow)))); }));
  lzBar(); const b = $('.pbody', pages.limpeza); if (b) b.scrollTop = LZ.res && !LZ.busy ? 0 : top;
}
const loadClean = () => { if (!$('.pbody', pages.limpeza)) drawClean(); };
