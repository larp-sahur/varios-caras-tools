// Gera src/data/tree a partir do export oficial da GGG: https://github.com/grindinggear/poe2-skilltree-export
// uso: node tools/build-tree.mjs <pasta do export>
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const src = process.argv[2], out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'tree'); fs.mkdirSync(out, { recursive: true });
const d = JSON.parse(fs.readFileSync(path.join(src, 'data.json'), 'utf8')), r = n => Math.round(n * 10) / 10, ver = process.argv[3] || '';
const plain = s => s.replace(/<\w+>\{([^}]*)\}/g, '$1').replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1');
const nodes = {}, edges = [], asc = {};
for (const [k, n] of Object.entries(d.nodes)) { if (n.x === undefined || n.isMastery) continue;
  const t = n.classStartIndex ? 'start' : n.isAscendancyStart ? 'astart' : n.isKeystone ? 'key' : n.isJewelSocket ? 'jewel' : n.isNotable ? 'not' : 'n';
  nodes[k] = { x: r(n.x), y: r(n.y), t, n: plain(n.name), i: n.icon, s: n.stats.map(plain), ...(n.ascendancyId ? { a: n.ascendancyId } : {}), ...(n.isGenericAttribute ? { g: 1 } : {}), ...(n.unlockConstraint ? { u: n.unlockConstraint.ascendancy || 1 } : {}), ...(n.grantedSkill ? { k: n.grantedSkill.typeLine || n.grantedSkill.baseType } : {}), ...(n.variantEffects ? { v: Object.fromEntries(n.variantEffects.map(e => [e.effect, (e.stats || []).map(plain)])) } : {}), ...(n.grantedPassivePoints ? { p: n.grantedPassivePoints } : {}) }; }
// ligação: arco com centro próprio, arco em volta do grupo (mesma órbita) ou reta
for (const [k, n] of Object.entries(d.nodes)) for (const to of n.out || []) { const o = d.nodes[to], a = nodes[k], b = nodes[to]; if (!a || !b || n.hideConnection || o.hideConnection || (a.a || '') !== (b.a || '')) continue; const c = (n.connections || []).find(x => x.to === to), g = d.groups[n.group];
  edges.push(c?.orbitX !== undefined ? [k, to, r(c.orbitX), r(c.orbitY)] : !c && n.group === o.group && n.orbit === o.orbit && n.orbit ? [k, to, r(g.x), r(g.y)] : [k, to]); }
// cada ascendência fica longe da árvore no export; o centro do desenho dela vai para o centro
const classes = d.classes.map(c => ({ n: c.name, o: Array.isArray(c.overridePairs) ? {} : c.overridePairs || {}, a: c.ascendancies.filter(a => a.name).map(a => ({ id: a.id, n: a.name, f: c.ascendancies.indexOf(a) + 1, b: Object.values(d.nodes).some(n => n.ascendancyId === a.id) ? a.id : a.id.replace(/b$/, ''), o: Array.isArray(a.overridePairs) ? {} : a.overridePairs || {} })) }));
for (const c of d.classes) for (const a of c.ascendancies) { const s = Object.values(d.nodes).find(n => n.isAscendancyStart && n.ascendancyId === a.id); if (s) asc[a.id] = [r(s.x + a.offsetX), r(s.y + a.offsetY)]; }
const over = {}; for (const [k, o] of Object.entries(d.skillOverrides)) over[k] = { n: plain(o.name), i: o.icon, s: (o.stats || []).map(plain) };
const atlas = n => { const j = JSON.parse(fs.readFileSync(path.join(src, 'assets', n + '.json'), 'utf8')); fs.copyFileSync(path.join(src, 'assets', n + '.webp'), path.join(out, n + '.webp')); return Object.fromEntries(Object.entries(j.frames).map(([k, f]) => [k, [f.frame.x, f.frame.y, f.frame.w, f.frame.h]])); };
const art = {}; for (const f of fs.readdirSync(path.join(src, 'assets'))) { const m = f.match(/^background-(\w+)\.json$/); if (m) art[m[1]] = Object.fromEntries(Object.entries(atlas('background-' + m[1])).map(([k, v]) => [k.split(':Class')[1], v])); }
fs.writeFileSync(path.join(out, 'tree.json'), JSON.stringify({ ver, nodes, edges, classes, asc, over, skills: atlas('skills'), frame: atlas('frame'), jewel: atlas('jewel'), art }));
console.log(Object.keys(nodes).length, 'nodes', edges.length, 'ligações', (fs.statSync(path.join(out, 'tree.json')).size / 1e6).toFixed(2), 'MB');
