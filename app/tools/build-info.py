"""Gera src/data/info.json (palavras-chave, únicos, gemas, runas) do Path of Building 2 (MIT). e completa bases, moedas e gemas com o RePoE (MIT). uso, dentro de app/: python3 tools/build-info.py <PathOfBuilding-PoE2/src/Data> <repoe-fork/poe2>"""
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
        # base que mudou de uma versão para outra: "{version:1}Velour Shoes" e, na linha seguinte, a de agora
        while (g := re.match(r'\{version:([\d,]+)\}(.*)', base)) and body:
            if str(len(ver)) in g[1].split(','): base = g[2].strip(); break
            base = body.pop(0)
        last = lambda q: next((k + 1 for k, v in enumerate(q) if v.lower().startswith('current')), len(q)); old = any(re.match(r'(?i)(pre|current)', v) for v in vs); mods = []
        for l in body:
            bad = False
            for tag, q, use in (('variant', vs, old), ('version', ver, True)):
                g = re.search(r'\{' + tag + r':([\d,]+)\}', l)
                if g and q and use and str(last(q)) not in g[1].split(','): bad = True
            mods.append(None if bad else re.sub(r'\{[^}]*\}', '', l).strip())
        # opções sorteadas (variantes que não são versões antigas) ficam numa lista à parte
        pool = [m for l, m in zip(body, mods) if m and vs and not old and re.search(r'\{variant:', l)]; imp = [m for l, m in zip(body[:n], mods[:n]) if m and m not in pool]; mods = [None] * n + [m for m in mods[n:] if m not in pool]; mods[:n] = imp + [None] * (n - len(imp))
        uq[name] = [base, req.split(',')[0].strip(), [m for m in mods[:n] if m], [m for m in mods[n:] if m and not m.startswith(('Corrupted', 'Mirrored'))], fl.get(name, ''), league, pool]
desc = {}
for f in glob.glob(os.path.join(D, 'Skills/*.lua')):
    for m in re.finditer(r'skills\["([^"]+)"\] = \{(.*?)(?=\nskills\[|\Z)', open(f, encoding='utf8').read(), re.S):
        d = re.search(r'\n\tdescription = "((?:[^"\\]|\\.)*)"', m[2])
        if d: desc[m[1]] = clean(d[1].replace('\\"', '"').replace('\\n', '\n').replace("\\'", "'"))
gem = {}
for k, g in L.execute(rd('Gems.lua')).items():
    if g['name'] and g['grantedEffectId'] in desc: gem.setdefault(g['name'], [g['gemType'] or '', g['tagString'] or '', desc[g['grantedEffectId']], g['Tier'] or 0])
# --- RePoE: o que falta no Path of Building
R = sys.argv[2]; rj = lambda f: json.load(open(os.path.join(R, 'data', f), encoding='utf8')); BI = rj('base_items.json'); SG = rj('skill_gems.json'); SK = rj('skills.json')
ptxt = lambda s: clean(re.sub(r'\[(?:[^\]|]+\|)?([^\]]+)\]', r'\1', s or '')); sk = {n: g[2] for n, g in gem.items() if g[2]}
for v in SG.values():
    n = (v['base_item'] or {}).get('display_name') or ''
    d = next((ptxt((SK[x].get('active_skill') or {}).get('description')) for x in v['grants_skills'] or [] if x in SK and (SK[x].get('active_skill') or {}).get('description')), '')
    if n and d and 'UNUSED' not in n and n not in gem: gem[n] = ['', '', d, 0]
for v in SK.values():
    a = v.get('active_skill') or {}; n = a.get('display_name'); d = ptxt(a.get('description'))
    if n and d and 'UNUSED' not in n: sk.setdefault(n, d)
app = json.load(open('src/data/craft.json', encoding='utf8')); CB = {b[0]: b[4] for b in app['bases']}; byimp = {}
for v in BI.values():
    if v['implicits'] and CB.get(v['name']): byimp.setdefault(tuple(v['implicits']), CB[v['name']])
bi = {}
for v in sorted(BI.values(), key=lambda v: v['release_state'] != 'released'):
    n, p = v['name'], v['properties']
    if not n or n in bi or 'UNUSED' in n: continue
    o = {}; d = ptxt(p['description']); u = ptxt(p['directions'])
    if d: o['d'] = d
    if u: o['u'] = u
    if n not in CB:
        st = {}
        for k, t in (('armour', 'Armour'), ('evasion', 'Evasion'), ('energy_shield', 'EnergyShield'), ('ward', 'Ward')):
            if p[k]: st[t] = p[k]['max']
        if p['physical_damage_max']: st['PhysicalMin'] = p['physical_damage_min']; st['PhysicalMax'] = p['physical_damage_max']
        if p['attack_time'] and v['item_class'] not in ('Shield', 'Focus', 'Buckler'): st['AttackRateBase'] = round(1000 / p['attack_time'], 2)
        if p['critical_strike_chance']: st['CritChanceBase'] = p['critical_strike_chance'] / 100
        if p['block']: st['BlockChance'] = p['block']
        if st: o['st'] = st
        r = v.get('requirements') or {}; q = {a: r[b] for a, b in (('level', 'level'), ('str', 'strength'), ('dex', 'dexterity'), ('int', 'intelligence')) if r.get(b) and (b != 'level' or r[b] > 1)}
        if q and st: o['req'] = q
        if v['implicits'] and tuple(v['implicits']) in byimp: o['imp'] = byimp[tuple(v['implicits'])]
    if o: bi[n] = o
aff = {k: [v['tag'], *arr(v)] for k, v in sorted(L.execute(rd('Affinities.lua')).items())}
# --- únicos montados por programa (mods sorteados de uma lista grande)
tree = json.load(open('src/data/tree/tree.json', encoding='utf8')); keys = sorted({n['n'] for n in tree['nodes'].values() if n['t'] == 'key' and not n.get('a')}); G2 = L.globals()
G2.keyl = L.table_from(keys); G2.exc = L.execute(rd('ModItemExclusive.lua')); G2.jew = L.execute(rd('ModJewel.lua')); G2.vei = L.execute(rd('ModVeiled.lua'))
gn = sorted({g['name'] for g in L.execute(rd('Gems.lua')).values() if g['name'] and not (g['tags'] and g['tags']['support'])}); G2.gn = L.table_from(gn)
L.execute('''data={uniques={},keystones=keyl,itemMods={Exclusive=exc,Jewel=jew},gems={}} for _,n in ipairs(gn) do table.insert(data.gems,{name=n,tags={},grantedEffect={}}) end
latestTreeVersion="x" function isValueInArray(t,v) for i,x in ipairs(t) do if x==v then return i end end end function LoadModule(p) if p=="Data/ModVeiled" then return vei end return {nodes={}} end''')
L.execute(open(os.path.join(D, 'Uniques/Special/Generated.lua'), encoding='utf8').read())
for raw in arr(L.eval('data.uniques.generated')):
    ls = raw.strip().split('\n'); name, base = ls[0], ls[1]; vers = [l[9:] for l in ls if l.startswith('Version: ')]; fixed, pool, lg = [], [], ''
    for l in ls[2:]:
        if l.startswith('League: '): lg = l[8:]
        if re.match(r'(Source|Limited to|Version|Variant|Radius|Implicits|League|Has |Selected|Corrupted|Sockets)', l) and not l.startswith('{'): continue
        g = re.search(r'\{version:([\d,]+)\}', l)
        if g and vers and str(len(vers)) not in g[1].split(','): continue
        t = re.sub(r'\{[^}]*\}', '', l).strip(); (pool if '{variant:' in l else fixed).append(t) if t else None
    if name == 'Megalomaniac': fixed = ['Allocates random Notable Passive Skills']
    if name == 'From Nothing': fixed, pool = ['Passives in radius of a random Keystone can be Allocated without being connected to your tree'], keys
    if name == 'Prism of Belief': fixed, pool = ['+(1-3) to Level of all Skills of one random Skill Gem'], []
    if name not in uq or not uq[name][3]: uq[name] = [base, '', [], fixed, fl.get(name, ''), lg, list(dict.fromkeys(pool))]
uq["Pale Sovereign's Demand"][3] = ['Grants a random Lesser Affinity', 'Grants a random Moderate Affinity', 'Grants (0-1) random Greater Affinity']; uq["Pale Sovereign's Demand"][6] = []
rn = {}
for n, s in L.execute(rd('ModRunes.lua')).items(): rn[n] = [[slot, arr(m), m['levelReq'] or 0] for slot, m in sorted(s.items())]
json.dump({'kw': kw, 'alias': alias, 'uq': uq, 'gem': gem, 'rn': rn, 'aff': aff, 'bi': bi, 'sk': sk}, open('src/data/info.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print({k: len(v) for k, v in dict(kw=kw, alias=alias, uq=uq, gem=gem, rn=rn).items()}); print(uq['Mageblood'] if 'Mageblood' in uq else 0); print(kw.get('Deflect')); print(rn[next(iter(rn))])
