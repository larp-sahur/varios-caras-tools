"""Gera src/data/craft.json a partir do Path of Building 2 (MIT). uso: python3 tools/build-craft.py <PathOfBuilding-PoE2/src/Data>"""
import sys, json, glob, os, lupa
L = lupa.LuaRuntime(unpack_returned_tuples=True); D = sys.argv[1]; rd = lambda f: open(os.path.join(D, f), encoding='utf8').read()
arr = lambda t: [t[i] for i in range(1, len(t) + 1)] if t is not None else []
SETS = [('ModItem', 'e', 'i'), ('ModJewel', 'e', 'j'), ('ModFlask', 'e', 'f'), ('ModCharm', 'e', 'c'), ('ModVeiled', 'd', '*'), ('ModCorrupted', 'c', '*'), ('ModBloodmarked', 'b', '*')]
mods, idx = [], {}
def add(k, m, kind, dom):
    if k in idx: return idx[k]
    keys, vals = arr(m['weightKey']), arr(m['weightVal'])
    idx[k] = len(mods); mods.append([k, {'Prefix': 'P', 'Suffix': 'S'}.get(m['type'], ''), m['affix'] or '', '\n'.join(arr(m)), m['level'], m['group'], [[a, b] for a, b in zip(keys, vals)], [t for t in arr(m['modTags']) if t != 'unveiled_mod'], kind, dom]); return idx[k]
allm = {}
for f, kind, dom in SETS:
    for k, m in sorted(L.execute(rd(f + '.lua')).items()): allm[k] = m; add(k, m, kind, dom)
exc = L.execute(rd('ModItemExclusive.lua')); ess = []
for k, e in L.execute(rd('Essence.lua')).items():
    ms = {}
    for c, i in e['mods'].items():
        for x in ([i] if isinstance(i, str) else arr(i)):
            m = allm.get(x) or exc[x]
            if m: ms.setdefault(c, []).append(add(x, m, 'x', '*'))
    ess.append([e['name'], e['tierLevel'], ms])
g = L.globals(); bases = []
for f in sorted(glob.glob(os.path.join(D, 'Bases/*.lua'))):
    t = L.table(); L.eval("function(s, t) local f = assert((loadstring or load)(s)); f()(t) end")(open(f, encoding="utf8").read(), t)
    for _, b in sorted(t.items()):
        n = b['name']
        if b['hidden'] or n.startswith(('Runeforged', 'Runemastered', 'Refined')) or 'DNT' in n or b['type'] in ('Transcendent Limb', "Prospero's Coin", 'Fishing Rod'): continue
        num = lambda x: {k: v for k, v in x.items() if isinstance(v, (int, float))} if x else {}
        bases.append([n, b['type'], b['subType'] or '', sorted(k for k, v in b['tags'].items() if v), b['implicit'] or '', num(b['req']), num(b['armour']) or num(b['weapon'])])
seen = set(); bases = [b for b in bases if not (b[0] in seen or seen.add(b[0]))]
json.dump({'mods': mods, 'essences': sorted(ess), 'bases': bases}, open('src/data/craft.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); print(len(mods), len(ess), len(bases), {c for e in ess for c in e[2]})
