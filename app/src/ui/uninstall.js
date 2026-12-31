'use strict';
/** Aba Uninstall: escolher o programa, usar o desinstalador dele e então apagar o que ficou. */
const UN = { l: null, q: '', by: 'name', busy: '', err: '', app: null, wait: false, forced: false, d: null, pick: new Set(), res: null, forever: false, t: 0 };
const UNWHY = { install: tr('Install folder'), data: tr('Program data and settings'), maker: tr('Folder of the program’s maker, with nothing else inside'), saves: tr('May have saves or files you made'), dump: tr('Crash report'), link: tr('Shortcut'), menu: tr('Start menu folder'), uninstall: tr('Entry in the installed apps list'), startup: tr('Starts with Windows'), apppath: tr('Registry path to the program'), class: tr('File type or link that opens with the program'), openwith: tr('“Open with” entry'), menuitem: tr('Right-click menu entry'), com: tr('Windows component registered by the program'), trace: tr('Record that the program was run'), firewall: tr('Firewall rule'), service: tr('Windows service'), task: tr('Scheduled task'), settings: tr('Registry settings') };
const UNGROUP = [['sure', tr('Left by this program'), tr('Found by the program’s own folder or exact name. It includes settings and profiles.')], ['maybe', tr('Check before deleting'), tr('May be shared with another program or have files you want to keep. Nothing here is selected for you.')]];
const unAsk = (op, a) => api.call('uninst', op, a);
async function unDo(kind, f) { if (UN.busy) return; UN.busy = kind; UN.err = ''; drawUn(); try { await f(); } catch (e) { UN.err = e.message; } UN.busy = ''; drawUn(); }
const unLoad = () => unDo('list', async () => { UN.l = await unAsk('list'); });
function unTake(d) { UN.d = d; UN.pick = new Set(d.items.filter(i => i.group === 'sure').map(i => i.id)); }
const unScan = () => unDo('scan', async () => { UN.wait = false; clearTimeout(UN.t); UN.res = null; unTake(await unAsk('scan')); });
const unRun = () => unDo('run', async () => { const r = await unAsk('run', { ids: UN.d.items.filter(i => UN.pick.has(i.id)).map(i => i.id), forever: UN.forever }); if (r) { unTake(r); UN.res = r; } });
/** Enquanto o desinstalador do programa está aberto, confere se ele já saiu da lista do Windows. */
function unWatch() { clearTimeout(UN.t); UN.t = setTimeout(async () => { if (!UN.wait) return; const a = UN.app; let on = true; try { on = await unAsk('present'); } catch { /* tenta de novo */ } if (!UN.wait || UN.app !== a) return; if (on) unWatch(); else UN.t = setTimeout(() => { if (UN.wait && UN.app === a) unScan(); }, 4000); }, 2500); }
const unStart = a => unDo('start', async () => { const r = await unAsk('start', a.id); if (r === null) return; Object.assign(UN, { app: a, d: null, res: null, wait: true, forced: !r }); if (r) unWatch(); });
const unForce = () => unDo('scan', async () => { if (!(await unAsk('force'))) return; UN.wait = false; clearTimeout(UN.t); UN.res = null; unTake(await unAsk('scan')); });
function unBack() { clearTimeout(UN.t); Object.assign(UN, { app: null, wait: false, d: null, res: null, err: '' }); drawUn(); unLoad(); }
const unDate = d => (d ? new Date(+d.slice(0, 4), d.slice(4, 6) - 1, +d.slice(6)).toLocaleDateString(LOC, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
function unList() {
  const q = UN.q.trim().toLowerCase(), l = (UN.l || []).filter(a => !q || (a.name + ' ' + a.publisher).toLowerCase().includes(q)).sort((a, b) => (UN.by === 'size' ? b.size - a.size : UN.by === 'date' ? b.date.localeCompare(a.date) : 0) || a.name.localeCompare(b.name));
  return l.length ? h('table', { class: 'lzt' }, h('tbody', null, l.map(a => h('tr', null, h('td', null, h('div', null, a.name), h('div', { class: 'dim sm' }, [a.publisher, a.version, unDate(a.date)].filter(Boolean).join(', ')), a.shared && h('div', { class: 'sm', style: 'color:var(--amber)' }, tr('Other programs may need this.'))), h('td', { class: 'num lzs' }, a.size ? lzSize(a.size) : ''), h('td', { class: 'lzo' }, h('button', { class: 'sm', disabled: !!UN.busy, 'aria-label': tr('Uninstall {0}', a.name), onclick: () => unStart(a) }, tr('Uninstall'))))))) : h('p', { class: 'dim' }, UN.l ? tr('No program found.') : UN.busy ? tr('Reading the installed programs…') : '');
}
const unRow = i => h('tr', null, h('td', { class: 'lzc' }, lzBox(i, UN, unBar)), h('td', null, h('div', null, i.name), h('div', { class: 'dim sm' }, UNWHY[i.why === 'menu' && i.kind === 'key' ? 'menuitem' : i.why]), h('div', { class: 'faint sm lzp' }, i.path || i.key, i.target && ' → ' + i.target)), h('td', { class: 'num lzs' }, i.path && i.size ? lzSize(i.size) : ''), h('td', { class: 'lzo' }, i.path && h('button', { class: 'txt sm', onclick: () => unAsk('open', i.id).catch(() => {}) }, tr('Show in folder'))));
function unBar() {
  const b = $('#unbar'); if (!b) return; if (!UN.app) return fill(b, h('input', { type: 'search', placeholder: tr('Find a program'), 'aria-label': tr('Find a program'), value: UN.q, style: 'width:240px', oninput: e => { UN.q = e.target.value; fill($('#unl'), unList()); } }), select([['name', tr('Name')], ['size', tr('Size')], ['date', tr('Install date')]], UN.by, v => { UN.by = v; fill($('#unl'), unList()); }, { 'aria-label': tr('Sort by') }), h('button', { disabled: !!UN.busy, onclick: unLoad }, tr('Refresh')));
  const p = (UN.d?.items || []).filter(i => UN.pick.has(i.id));
  fill(b, h('button', { disabled: !!UN.busy, onclick: unBack }, tr('All programs')), UN.d && h('button', { disabled: !!UN.busy, onclick: unScan }, UN.busy === 'scan' ? tr('Scanning…') : tr('Scan again')), UN.d?.items.length > 0 && [h('button', { class: 'pri', disabled: !!UN.busy || !p.length, onclick: unRun }, UN.busy === 'run' ? tr('Deleting…') : tr('Delete selected ({0})', p.length)), p.some(i => i.size) && h('span', { class: 'dim num' }, lzSize(p.reduce((a, i) => a + i.size, 0))), lzAll(UN, '', unBar, tr('Select all')), lzForever(UN)]); lzMarks('uninst', UN);
}
function unWait() {
  return h('div', { class: 'lzres', role: 'status' }, UN.forced ? h('p', null, tr('Couldn’t open this program’s uninstaller. It may be missing or damaged.')) : [h('p', null, tr('Finish removing {0} in its own uninstaller. The search for leftovers starts by itself when it’s done.', UN.app.name)), h('p', { class: 'dim sm' }, tr('If the uninstaller fails or doesn’t open, you can remove the program without it.'))],
    h('div', { class: 'row wrap', style: 'gap:8px;margin-top:8px' }, h('button', { disabled: !!UN.busy, onclick: unForce }, tr('Remove without the uninstaller'))));
}
function drawUn() {
  if (!pages.uninst) return; const top = $('.pbody', pages.uninst)?.scrollTop || 0, d = UN.d;
  page('uninst', UN.app ? tr('Uninstall {0}', UN.app.name) : tr('Uninstall'), h('div', { class: 'row wrap', id: 'unbar' }), UN.err && h('p', { class: 'bad', role: 'alert' }, UN.err),
    !UN.app ? [h('p', { class: 'dim' }, tr('Runs the program’s own uninstaller, then finds the files, folders and registry entries it left behind. Microsoft Store apps aren’t listed.')), h('div', { id: 'unl' }, unList())]
      : [lzDone(UN, () => unAsk('backup')), UN.res?.denied && h('p', { class: 'bad' }, tr('Some items need administrator permission, which wasn’t given. Try again and accept the Windows prompt.')), UN.wait && unWait(), UN.busy === 'scan' && h('p', { class: 'dim', role: 'status' }, tr('Looking for what was left behind…')), d && !d.items.length && h('p', { class: 'good' }, tr('Nothing from this program was found.')),
        d && UNGROUP.map(([k, t, s]) => { const l = d.items.filter(i => i.group === k); return l.length > 0 && h('section', { class: 'lzg' }, h('h3', null, lzAll(UN, k, unBar), t, ' ', h('span', { class: 'dim num' }, l.length)), h('p', { class: 'dim sm' }, s), h('table', { class: 'lzt' }, h('tbody', null, l.map(unRow)))); })]);
  unBar(); const b = $('.pbody', pages.uninst); if (b) b.scrollTop = UN.res && !UN.busy ? 0 : top;
}
const loadUn = () => { if (!$('.pbody', pages.uninst)) { drawUn(); unLoad(); } };
