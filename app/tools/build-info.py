"""Gera src/data/info.json (palavras-chave, únicos, gemas, runas) do Path of Building 2 (MIT). uso: python3 tools/build-info.py <PathOfBuilding-PoE2/src/Data>"""
import sys, json, glob, os, re, lupa
L = lupa.LuaRuntime(unpack_returned_tuples=True); D = sys.argv[1]; rd = lambda f: open(os.path.join(D, f), encoding='utf8').read(); arr = lambda t: [t[i] for i in range(1, len(t) + 1)]
clean = lambda s: re.sub(r' ?\(?<<\w+>>\)?', '', re.sub(r'\n{3,}', '\n\n', re.sub(r'<[^>]+>\{([^}]*)\}', r'\1', s.replace('\r\n', '\n').replace('\r', '\n').replace('\n\n\n', '\n\n')))).strip()
kw = {}
for k, v in L.execute(rd('KeywordPopups.lua')).items():
    if v['description'] and v['name']: kw[k] = [v['name'], re.sub(r'<+[\w:-]+>+|[{}]', '', clean(v['description']))]
alias = {}
for n, d in list(kw.values()):
    for i, t in re.findall(r'\[([^\]|]+)\|([^\]]+)\]', d):
        if i in kw and len(t) > 3: alias.setdefault(t, i)
fl = {}
for x in arr(L.execute(rd('FlavourText.lua'))):
    if x['text']: fl.setdefault(x['name'], ' '.join(arr(x['text'])))
uq = {}
for f in sorted(glob.glob(os.path.join(D, 'Uniques/*.lua'))):
    for raw in arr(L.execute(open(f, encoding='utf8').read())):
        ls = [l for l in raw.strip().split('\n') if l.strip()]; name, base = ls[0], ls[1]; vs, ver, req, n, league, body, seen = [], [], '', 0, '', [], False
        for l in ls[2:]:
            m = re.match(r'(Variant|Version|Requires Level|LevelReq|League|Implicits|Source|Sockets|Limited to|Radius|Quality|Item Level|Unreleased|(?:Selected|Has|Allow)[\w ]*)(?::\s*| )(.*)$', l)
            if m and not seen:
                k, v = m[1], m[2]
                if k == 'Variant': vs.append(v)
                elif k == 'Version': ver.append(v)
                elif k in ('Requires Level', 'LevelReq'): req = v.strip()
                elif k == 'League': league = v
                elif k == 'Implicits': n = int(v); seen = True
                elif k.startswith(('Selected', 'Has', 'Allow')) and ':' not in l: body.append(l)
                continue
            body.append(l)
        last = lambda q: next((k + 1 for k, v in enumerate(q) if v.lower().startswith('current')), len(q)); old = any(re.match(r'(?i)(pre|current)', v) for v in vs); mods = []
        for l in body:
            bad = False
            for tag, q, use in (('variant', vs, old), ('version', ver, True)):
                g = re.search(r'\{' + tag + r':([\d,]+)\}', l)
                if g and q and use and str(last(q)) not in g[1].split(','): bad = True
            mods.append(None if bad else re.sub(r'\{[^}]*\}', '', l).strip())
        uq[name] = [base, req.split(',')[0].strip(), [m for m in mods[:n] if m], [m for m in mods[n:] if m and not m.startswith(('Corrupted', 'Mirrored'))], fl.get(name, ''), league]
desc = {}
for f in glob.glob(os.path.join(D, 'Skills/*.lua')):
    for m in re.finditer(r'skills\["([^"]+)"\] = \{(.*?)(?=\nskills\[|\Z)', open(f, encoding='utf8').read(), re.S):
        d = re.search(r'\n\tdescription = "((?:[^"\\]|\\.)*)"', m[2])
        if d: desc[m[1]] = clean(d[1].replace('\\"', '"').replace('\\n', '\n').replace("\\'", "'"))
gem = {}
for k, g in L.execute(rd('Gems.lua')).items():
    if g['name'] and g['grantedEffectId'] in desc: gem.setdefault(g['name'], [g['gemType'] or '', g['tagString'] or '', desc[g['grantedEffectId']], g['Tier'] or 0])
rn = {}
for n, s in L.execute(rd('ModRunes.lua')).items(): rn[n] = [[slot, arr(m), m['levelReq'] or 0] for slot, m in sorted(s.items())]
json.dump({'kw': kw, 'alias': alias, 'uq': uq, 'gem': gem, 'rn': rn}, open('src/data/info.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print({k: len(v) for k, v in dict(kw=kw, alias=alias, uq=uq, gem=gem, rn=rn).items()}); print(uq['Mageblood'] if 'Mageblood' in uq else 0); print(kw.get('Deflect')); print(rn[next(iter(rn))])
