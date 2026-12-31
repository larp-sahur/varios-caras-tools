'use strict';
// Aba Cleanup, com uma pasta de mentira no lugar do PC: nenhum teste toca em arquivos ou no registro de verdade.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const C = require('../src/core/cleanup'), { Cleanup } = require('../src/main/cleanup');

test('limpeza: jogo que saiu é reconhecido só pelo nome exato', () => {
  const games = [{ id: '1', name: 'Path of Exile 2' }, { id: '2', name: 'Dying Light 2: Reloaded Edition' }, { id: '3', name: 'Dead by Daylight' }, { id: '4', name: '' }, { id: '5', name: 'Halo: Reach' }, { id: '6', name: 'Halo: Infinite' }];
  const gone = C.goneGames(games, new Set(['3', '6']), ['Steam']); assert.deepEqual(gone.map(g => g.id), ['1', '2']);
  assert.equal(C.matchGone('dying light 2', gone).id, '2'); assert.equal(C.matchGone('Path of Exile', gone), null); assert.equal(C.matchGone('Dead by Daylight', gone), null);
  assert.deepEqual(C.goneGames(games.slice(0, 1), new Set(), ['Path of Exile 2 version 1.2']), [], 'instalado fora da Steam');
});
test('limpeza: programa da linha de comando, logs e donos', () => {
  assert.equal(C.exeOf('"C:\\Program Files\\A b\\x.exe" /url:"%1"'), 'C:\\Program Files\\A b\\x.exe'); assert.equal(C.exeOf('C:\\Program Files\\A b\\x.exe --q'), 'C:\\Program Files\\A b\\x.exe'); assert.equal(C.exeOf(''), '');
  assert.ok(C.onlyLogs(['D:\\g\\logs\\Client.txt', 'D:\\g\\a.log'])); assert.ok(!C.onlyLogs(['D:\\g\\readme.txt'])); assert.ok(!C.onlyLogs(['D:\\g\\logs\\save.dat']));
  const apps = [{ name: 'Brave', publisher: 'Autores do Brave', location: 'C:\\Users\\x\\AppData\\Local\\BraveSoftware\\Brave-Browser\\Application' }, { name: 'Discord', publisher: 'Discord Inc.' }];
  assert.ok(C.belongs('BraveSoftware', apps)); assert.ok(C.belongs('discord', apps)); assert.ok(C.belongs('NVIDIA Corporation', apps)); assert.ok(!C.belongs('Overwolf', apps));
});

const win = { skip: process.platform !== 'win32' && 'só no Windows' };
/** Um PC de mentira: uma biblioteca da Steam, um jogo instalado e restos de outros. */
function fake(t, extra = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vclimpa-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (p, s = 'x') => { const f = path.join(root, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); return f; }, mk = p => { const d = path.join(root, p); fs.mkdirSync(d, { recursive: true }); fs.utimesSync(d, new Date(0), new Date(0)); return d; }, at = p => path.join(root, p);
  put('Steam/steamapps/libraryfolders.vdf', `"libraryfolders" { "0" { "path" "${at('Steam').replace(/\\/g, '\\\\')}" } ${extra.lib ? `"1" { "path" "${extra.lib.replace(/\\/g, '\\\\')}" }` : ''} }`);
  put('Steam/steamapps/appmanifest_10.acf', '"AppState" { "appid" "10" "name" "Here" "installdir" "Here Game" }'); put('Steam/steamapps/common/Here Game/a.exe'); put('Steam/steamapps/common/Gone Game/logs/Client.txt', 'log'); put('Steam/steamapps/common/Modded/mods/a.pak');
  put('Steam/userdata/99/20/remote/save.dat'); put('Steam/userdata/99/10/remote/save.dat');
  put('local/Gone Game/cache.bin', 'abcd'); put('local/Mystery/a.txt'); mk('local/Hollow'); mk('local/Discord'); put('local/CrashDumps/a.exe.1.dmp'); put('low/Studio/Here/s.dat'); mk('low/Studio2/Gone Game'); put('docs/My Games/Gone Game/save.sav'); put('menu/Old.lnk', at('nada/x.exe')); put('menu/Ok.lnk', at('Steam/steamapps/common/Here Game/a.exe')); put('desktop/Off.lnk', 'Q:\\x\\y.exe');
  const facts = { ok: true, steam: at('Steam').replace(/\\/g, '/'), apps: [{ name: 'Discord', publisher: 'Discord Inc.', location: '' }], games: [{ id: '10', name: 'Here' }, { id: '20', name: 'Gone Game' }], protocols: [{ key: 'dead', command: `"${at('nada/y.exe')}" "%1"` }, { key: 'alive', command: `"${at('Steam/steamapps/common/Here Game/a.exe')}" %1` }, { key: 'discord-123', command: `"${at('Steam/steamapps/common/Here Game/a.exe')}" steam://run/20` }, { key: 'discord-124', command: `"${at('Steam/steamapps/common/Here Game/a.exe')}" steam://run/10` }], run: [{ name: 'Velho', command: `"${at('nada/z.exe')}" -s` }] };
  const regs = [], c = new Cleanup({ dirs: { local: at('local'), roaming: at('roaming'), low: at('low'), documents: at('docs'), saved: at('saved'), desktop: at('desktop'), menu: at('menu') }, backups: at('copias'), facts: async () => facts, shortcut: f => fs.readFileSync(f, 'utf8'), trash: async p => { regs.push(['trash', p]); fs.rmSync(p, { recursive: true }); }, reg: async (...a) => { regs.push(a); if (a[0] === 'export') { if (extra.noBackup) throw new Error('x'); fs.writeFileSync(a[2], 'reg'); } if (a[0] === 'delete') { facts.protocols = facts.protocols.filter(p => !a[1].endsWith('\\' + p.key)); if (a[2] === '/v') facts.run = []; } } });
  return { c, at, put, facts, regs };
}
const got = (d, g) => d.items.filter(i => i.group === g).map(i => i.why + ':' + i.name).sort();

test('limpeza: separa o que é resto, o que pode ter save e o que não reconhece', win, async t => {
  const { c } = fake(t), d = await c.scan(); assert.equal(d.steam, true);
  assert.deepEqual(got(d, 'safe'), ['dump:a.exe.1.dmp', 'empty:Gone Game', 'empty:Hollow', 'protocol:Gone Game', 'protocol:dead', 'shortcut:Old', 'startup:Velho', 'steamgame:Gone Game'].sort());
  assert.deepEqual(got(d, 'saves'), ['gamedata:Gone Game', 'gamedata:Gone Game', 'steamgame:Modded', 'steamsave:Gone Game'].sort());
  assert.deepEqual(got(d, 'unknown'), ['unknown:Mystery', 'unknown:Studio']); assert.deepEqual(d.items.filter(i => i.ask).map(i => i.name), ['Hollow'], 'vazia sem dono conhecido não vem marcada');
});
test('limpeza: com uma biblioteca da Steam desligada, nenhum jogo é dado como desinstalado', win, async t => {
  const { c } = fake(t, { lib: 'Q:\\Fora' }), d = await c.scan(); assert.equal(d.steam, false); assert.ok(!d.items.some(i => /steam|gamedata/.test(i.why) || i.name === 'Gone Game' && i.group === 'saves')); assert.ok(!d.items.some(i => i.key?.endsWith('discord-123')));
});
test('limpeza: apaga só os escolhidos, com cópia do registro antes', win, async t => {
  const { c, at, regs } = fake(t), d = await c.scan(), id = w => d.items.find(i => i.why === w).id, dead = d.items.find(i => i.name === 'dead').id;
  const r = await c.clean([id('dump'), dead, id('startup'), 'path|C:\\Windows']); assert.deepEqual(r.done.map(x => x.state), ['ok', 'ok', 'ok']);
  assert.ok(!fs.existsSync(at('local/CrashDumps/a.exe.1.dmp'))); assert.ok(fs.existsSync(at('local/Mystery/a.txt'))); assert.ok(fs.existsSync(at('local/Gone Game/cache.bin'))); assert.deepEqual(regs.map(x => x[0]), ['trash', 'export', 'delete', 'export', 'delete']); assert.ok(r.backup.startsWith(at('copias'))); assert.equal(fs.readdirSync(r.backup).length, 2); assert.ok(!r.items.some(i => i.id === dead));
});
test('limpeza: o que mudou depois da procura fica', win, async t => {
  const { c, put, at, facts, regs } = fake(t), d = await c.scan(), hollow = d.items.find(i => i.name === 'Hollow').id, dead = d.items.find(i => i.name === 'dead').id, save = d.items.find(i => i.why === 'steamsave').id;
  put('local/Hollow/novo.txt'); put('nada/y.exe'); put('Steam/steamapps/appmanifest_20.acf', '"AppState" { "appid" "20" "installdir" "Gone Game" }'); const r = await c.clean([hollow, dead, save]);
  assert.deepEqual(r.done.map(x => x.state), ['changed', 'changed', 'changed']); assert.deepEqual(regs, []); assert.ok(fs.existsSync(at('local/Hollow/novo.txt'))); assert.ok(facts.protocols.some(p => p.key === 'dead'));
});
test('limpeza: sem a cópia, a chave do registro não é apagada', win, async t => {
  const { c, regs } = fake(t, { noBackup: true }), d = await c.scan(), r = await c.clean([d.items.find(i => i.name === 'dead').id]); assert.equal(r.done[0].state, 'failed'); assert.ok(!regs.some(x => x[0] === 'delete'));
});
test('limpeza: versões antigas do Roblox saem; a atual, a mais nova e a do Studio ficam', win, async t => {
  const { c, at, put, facts } = fake(t), V = 'local/Roblox/Versions/version-', mk = (v, day, exe = 'RobloxPlayerBeta.exe') => { put(V + v + '/' + exe); fs.utimesSync(at(V + v), day * 86400, day * 86400); }, old = async () => (await c.scan()).items.filter(i => i.why === 'oldversion').map(i => i.name).sort();
  mk('aa1', 1); mk('aa2', 2); mk('cc3', 3); mk('dd4', 4); mk('ee5', 1, 'RobloxStudioBeta.exe'); mk('ff6', 1);
  assert.deepEqual(await old(), [], 'sem o link, não dá para saber qual é a atual');
  const link = v => ({ key: 'roblox-player', command: '"' + at(V + v + '/RobloxPlayerBeta.exe') + '" %1' }); facts.protocols.push(link('cc3')); facts.run.push({ name: 'Rbx', command: '"' + at(V + 'ff6/RobloxPlayerBeta.exe') + '"' });
  assert.deepEqual(await old(), ['Roblox version-aa1', 'Roblox version-aa2']); const d = await c.scan(), r = await c.clean([d.items.find(i => i.name.endsWith('aa1')).id]); assert.equal(r.done[0].state, 'ok'); assert.ok(!fs.existsSync(at(V + 'aa1'))); for (const v of ['aa2', 'cc3', 'dd4', 'ee5', 'ff6']) assert.ok(fs.existsSync(at(V + v)), v);
  facts.protocols.pop(); facts.protocols.push(link('bb9')); assert.deepEqual(await old(), [], 'a atual não está no disco');
});
test('limpeza: desconhecidos saem só se escolhidos, avisam quando estão em uso e ficam se mudaram', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vclimpa-')); t.after(() => fs.rmSync(root, { recursive: true, force: true })); const put = (p, s = 'x') => { const f = path.join(root, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); return f; }, has = p => fs.existsSync(path.join(root, p));
  put('Mystery/a.txt'); put('Keep/a.txt'); put('Busy/a.txt'); const exe = put('Tool/app/t.exe'), out = [];
  const c = new Cleanup({ dirs: { local: root }, backups: path.join(root, '.copias'), facts: async () => ({ ok: true, apps: [], run: [{ name: 'Tool', command: '"' + exe + '" -s' }] }), trash: async p => { out.push(path.basename(p)); fs.rmSync(p, { recursive: true }); } });
  const d = await c.scan(), id = n => d.items.find(i => i.name === n).id; assert.deepEqual(got(d, 'unknown'), ['unknown:Busy', 'unknown:Keep', 'unknown:Mystery', 'unknown:Tool']); assert.deepEqual(d.items.filter(i => i.used).map(i => [i.name, i.used]), [['Tool', 'Tool']]); assert.ok(d.items.every(i => i.at > 0));
  fs.utimesSync(put('Busy/a.txt', 'y'), new Date(), new Date(Date.now() + 5000)); const r = await c.clean([id('Mystery'), id('Busy'), 'path|' + path.join(root, 'fora')]);
  assert.deepEqual(r.done.map(x => [x.name, x.state]), [['Mystery', 'ok'], ['Busy', 'changed']]); assert.deepEqual(out, ['Mystery']); assert.ok(has('Keep/a.txt') && has('Busy/a.txt') && has('Tool/app/t.exe')); assert.ok(!r.items.some(i => i.name === 'Mystery'));
});
