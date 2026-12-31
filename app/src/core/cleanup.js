'use strict';
// Regras da aba Cleanup, sem acesso a disco nem ao registro. Só vira "pode apagar" o que tem prova de que o programa saiu;
// nome desconhecido não é prova, então vai para "unknown", que nunca vem marcado e só sai se o usuário escolher.

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const tight = s => norm(s).replace(/ /g, '');
/** O nome inteiro e o que vem antes do subtítulo: "Dying Light 2: Reloaded Edition" também é "Dying Light 2". */
const aliases = name => [...new Set([norm(name), norm(String(name || '').split(/:| [-–—] /)[0])])].filter(x => x.length >= 4);
/** Algum programa instalado tem esse nome dentro do dele? Compara por palavras inteiras. */
const installed = (name, apps) => { const n = ` ${norm(name)} `; return n.trim() !== '' && apps.some(a => ` ${norm(a)} `.includes(n)); };
/** Jogos que a Steam conhece e que não estão mais no PC, nem por ela nem por outro instalador. */
function goneGames(games, have, apps) { const names = [...apps, ...games.filter(g => have.has(String(g.id))).map(g => g.name)]; return games.filter(g => g.name && !have.has(String(g.id)) && aliases(g.name).length && !aliases(g.name).some(a => installed(a, names))); }
/** Igualdade exata com um dos nomes: "Path of Exile" não é "Path of Exile 2". */
const matchGone = (folder, gone) => { const n = norm(folder); return gone.find(g => aliases(g.name).includes(n)) || null; };

/** O programa de uma linha de comando do registro, com ou sem aspas. */
function exeOf(cmd) { const s = String(cmd || '').trim(), q = /^"([^"]+)"/.exec(s); if (q) return q[1]; const m = /^(.+?\.(?:exe|com|bat|cmd))(?=\s|,|$)/i.exec(s); return m ? m[1] : ''; }
/** Só relatórios: .log e .dmp em qualquer lugar, .txt apenas dentro de uma pasta de logs. */
const onlyLogs = files => files.every(f => /\.(log|dmp|mdmp)$/i.test(f) || /(^|[\\/])logs?[\\/][^\\/]+\.txt$/i.test(f));

const SYSTEM = new Set(['microsoft', 'packages', 'temp', 'programs', 'publishers', 'virtualstore', 'comms', 'connecteddevicesplatform', 'crashdumps', 'd3dscache', 'nvidia', 'nvidiacorporation', 'intel', 'intelcorporation', 'amd', 'realtek', 'packagecache', 'placeholdertilelogofolder', 'squirreltemp', 'cache', 'cef', 'pip', 'npm', 'npmcache', 'toastnotificationmanagercompat', 'history', 'temporaryinternetfiles', 'applicationdata', 'diagnostics', 'elevateddiagnostics', 'peerdistrepub', 'isolatedstorage', 'google', 'mozilla', 'steam', 'dbg', 'variascarastools', 'varioscarastools', 'varioscarastoolsupdater', 'leonhtools']);
/** Pasta do Windows, de driver ou de um programa instalado (pelo nome, pelo fabricante ou por onde está instalado). */
function belongs(folder, apps) {
  const t = tight(folder); if (!t || SYSTEM.has(t) || folder.startsWith('.')) return true;
  return apps.some(a => { const all = [a.name, a.publisher].map(tight); return t.length >= 3 && all.some(x => x.includes(t) || (x.length >= 5 && t.includes(x))) || String(a.location || '').toLowerCase().split(/[\\/]/).includes(folder.toLowerCase()); });
}

/** Chaves de HKCU\Software que são do Windows ou de drivers, e não de um programa. */
const REGSYS = new Set(['appdatalow', 'classes', 'clients', 'registeredapplications', 'policies', 'wow6432node', 'odbc', 'khronos', 'realtek', 'valve', 'netscape', 'syncframework', 'typelib', 'chromium', 'dolby', 'wavesaudio', 'synaptics', 'logitech', 'improviders', 'localappwizardgeneratedapplications']);
const regBelongs = (key, apps) => REGSYS.has(tight(key)) || belongs(key, apps);
/** Nome de chave que pode ir para o reg.exe sem mudar de sentido. */
const plainKey = k => typeof k === 'string' && k.trim() === k && k !== '' && !/["%\\\u0000-\u001f]/.test(k);

/** Lê o texto de um arquivo VDF/ACF da Steam: todos os valores de uma chave. */
const vdf = (text, key) => [...String(text).matchAll(new RegExp(`"${key}"\\s+"((?:[^"\\\\]|\\\\.)*)"`, 'gi'))].map(m => m[1].replace(/\\(.)/g, '$1'));

module.exports = { norm, aliases, installed, goneGames, matchGone, exeOf, onlyLogs, belongs, regBelongs, plainKey, vdf };
