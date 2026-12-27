"""Gera src/data/runeshapes.json: que runas de um Vestígio (Remnant) dão qual recompensa, e o que cada runa faz com os monstros.
As combinações (só os fatos: runas, recompensa, quantidade e nível da área) vêm da página Runeshape_Combinations do PoE2DB, em inglês e em português; os textos das runas, do RePoE (MIT).
uso, dentro de app/: python3 tools/build-runeshapes.py <pagina-us.html> <pagina-pt.html> <repoe>/data/keywords.json <repoe>/data/Portuguese/keywords.json"""
import sys, re, json, html
KEY = {'Enrage': 'Rage'}
def page(f):
    s = open(f, encoding='utf8').read(); i = s.index('class="tab-pane fade show active"'); j = s.find('class="tab-pane', i + 60); out = []
    for c in s[i:j].split('<div class="col">')[1:]:
        m = re.search(r'justify-content-between"><div>(.*?)<span class="default small">Lv(\d+)(?:-(\d+)|\+)?</span>', c, re.S)
        n = re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', '', m[1]))).strip(); q = re.search(r' x(\d+)$', n); n = re.sub(r' x\d+$', '', n)
        if re.match(r'Greater Exalted|Orbe Exaltado Maior', n): n = re.sub(r' \(Level \d+\)$', '', n) # erro da página: esta moeda não tem nível
        r = re.findall(r'alt="Remnant(Rare)?Rune(\w+)"', c); out.append([n, int(q[1]) if q else 1, int(m[2]), int(m[3] or 0), [KEY.get(b, b) for _, b in r], {KEY.get(b, b): b for a, b in r if not a}, {KEY.get(b, b): b for a, b in r if a}])
    return out
def lines(s):
    s = re.sub(r'<<\w+>>', '', s)
    for _ in range(4): s = re.sub(r'<[^<>]+>\{([^{}]*)\}', r'\1', s)
    return [x.strip() for x in re.sub(r'\[([^\]]+)\]', r'\1', re.sub(r'\[[^\]|]+\|([^\]]+)\]', r'\1', s)).replace('\r', '').split('\n') if x.strip()]
en, pt = page(sys.argv[1]), page(sys.argv[2]); kw, kp = (json.load(open(f, encoding='utf8')) for f in sys.argv[3:5]); assert len(en) == len(pt) and len(en) > 300
combos, runes = [], {}
for a, b in zip(en, pt):
    assert a[1:5] == b[1:5] and 2 <= len(a[4]) <= 10, (a, b)
    combos.append([a[0], b[0].replace('(Level', '(Nível'), *a[1:5]])
    for d, rare in ((a[5], ''), (a[6], 'Rare')):
        for k, f in d.items(): runes[k] = [None, None, 'Remnant' + rare + 'Rune' + f]
for k, r in runes.items():
    e, p = lines(kw[k + 'Rune']['definition']), lines(kp[k + 'Rune']['definition']); r[0:2] = [kw[k + 'Rune']['term'], kp[k + 'Rune']['term'].replace('Rua da Lua', 'Runa da Lua')]; cut = lambda l: [x for x in l[2:] if not re.search(r'(gains|ganham):$', x)]; r += [cut(e), cut(p)]; assert r[3] and len(r[3]) == len(r[4]), k
with open('src/data/runeshapes.json', 'w', encoding='utf8') as o:
    o.write('{"runes":' + json.dumps(dict(sorted(runes.items())), ensure_ascii=False, separators=(',', ':')) + ',\n"combos":[\n' + ',\n'.join(json.dumps(c, ensure_ascii=False, separators=(',', ':')) for c in combos) + '\n]}\n')
print(len(combos), 'combinações,', len(runes), 'runas')
