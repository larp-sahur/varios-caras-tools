"""Gera src/data/regex.json, a lista de modificadores da aba Regex, a partir do RePoE (https://github.com/repoe-fork/poe2, MIT).
uso: python3 tools/build-regex.py <pasta com o clone de repoe-fork/poe2>
mods: [inglês, português, 'P' ou 'S' ou 'PS', menor, maior, classes] com # no lugar dos números que variam. extra: outros textos que aparecem nos mesmos itens, só para a busca não os confundir."""
import json, os, re, subprocess, sys
R = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/data/regex.json')
def g(p): return json.loads(subprocess.run(['git', '-C', R, 'show', 'HEAD:data/' + p], capture_output=True, check=True).stdout)
EN, PT, BE, BP = g('mods.json'), g('Portuguese/mods.json'), g('base_items.json'), g('Portuguese/base_items.json')
def clean(s): return re.sub(r'\[([^\]|]*)(?:\|([^\]]*))?\]', lambda m: m[2] or m[1], s or '').replace('\u3164', '').strip()
RNG = r'\(-?[\d.]+-+?-?[\d.]+\)'; NUM = RNG + r'|\d+(?:\.\d+)?'
def lines(k): return [[clean(x) for x in (d.get(k, {}).get('text') or '').split('\n')] for d in (EN, PT)]
def vals(t): return [[abs(float(x)) for x in re.findall(r'\d+(?:\.\d+)?', m)] for m in re.findall(NUM, t)]
on = lambda v, tag: next((w['weight'] for w in v['spawn_weights'] if w['tag'] in tag), 0) > 0
# o que cada prefixo e sufixo de mapa soma nas propriedades: aparece no alto do item, não como modificador
PROP = re.compile(r'^\+?[\d.()-]+% (more|increased) (Waystones|Rarity of Items|Pack Size|Magic Monsters|Rare Monsters|number of|Magic Pack|Quantity of)|^Monsters have [\d.()-]+% more (Effectiveness|Rarity)|more (Monster Rarity|chance of Monster Modifiers)|^[\d.()-]+% (more|increased) (Monster )?(Rarity|Pack|Magic|Rare)')
def cat(pick, prop=False):
    seen, extra, dropped = {}, {}, set()
    for k, v in EN.items():
        cl = pick(k, v)
        if cl is None: continue
        en, pt = lines(k)
        if len(en) != len(pt): print('linhas diferentes', k); pt = (pt + [''] * 9)[:len(en)]
        for a, b in zip(en, pt):
            if not a or not b: continue
            if prop and len(en) > 1 and PROP.search(a): dropped.add(re.sub(NUM, '#', a)); continue
            key = re.sub(NUM, '#', a); s = seen.setdefault(key, {'en': [], 'pt': [], 'g': set(), 'c': set()}); s['en'].append(a); s['pt'].append(b); s['g'].add(v['generation_type'][0].upper()); s['c'] |= set(cl)
        for a, b in [(v['name'], PT[k]['name'])]:
            if a: extra[a] = re.sub(r'<[^>]*>\{+([^}]*)\}+', r'\1 ', b or '')
    out = []
    for key, s in seen.items():
        def tpl(l):
            # número que nunca muda continua escrito, para a frase ficar igual à do jogo
            n = [re.findall(NUM, x) for x in l]; c = len(n[0])
            if any(len(x) != c for x in n): return re.sub(NUM, '#', l[0]), None
            same = [len({x[i] for x in n}) == 1 and '(' not in n[0][i] for i in range(c)]; it = iter(range(c))
            def rep(m): i = next(it); return m[0] if same[i] else '#'
            return re.sub(NUM, rep, l[0]), same
        a, same = tpl(s['en']); b, _ = tpl(s['pt']); lo = hi = 0
        if same is not None and same.count(False) == 1 and b.count('#') == 1:
            i = same.index(False); w = [vals(x)[i] for x in s['en']]; f = [y for x in w for y in x]
            if all(y == int(y) for y in f): lo, hi = int(min(f)), int(max(f))
        out.append([a, b, ''.join(sorted(s['g'])), lo, hi, sorted(s['c'])])
    if prop: print('propriedades:', *sorted(dropped), sep='\n  ')
    return out, extra
way, wx = cat(lambda k, v: [] if v['domain'] == 'area' and v['generation_type'] in ('prefix', 'suffix') and any(w['weight'] and (w['tag'].startswith('map_key') or w['tag'] == 'default') for w in v['spawn_weights']) else None, True)
TT = [(x['name'], BP[k]['name'], x['tags']) for k, x in BE.items() if x['item_class'] == 'TowerAugmentation' and x['release_state'] == 'released']
seenT = {}; [seenT.setdefault(n, (n, p, t)) for n, p, t in TT if n.endswith(' Tablet') and n.count(' ') == 1]; TT = list(seenT.values())
tab, tx = cat(lambda k, v: [i for i, t in enumerate(TT) if on(v, t[2])] or None if v['domain'] == 'tablet' and v['generation_type'] in ('prefix', 'suffix') else None)
RT = sorted({t for v in BE.values() if v['item_class'] == 'Relic' for t in v['tags'] if t.endswith('sanctum_relic')})
rel, rx = cat(lambda k, v: [] if v['domain'] == 'sanctum_relic' and v['generation_type'] in ('prefix', 'suffix') and any(w['weight'] for w in v['spawn_weights']) else None)
GEAR = ['Ring', 'Amulet', 'Belt', 'Gloves', 'Boots', 'Helmet', 'Body Armour', 'Shield', 'Buckler', 'Focus', 'Quiver', 'Bow', 'Crossbow', 'Spear', 'Flail', 'Talisman', 'One Hand Mace', 'Two Hand Mace', 'Warstaff', 'Staff', 'Wand', 'Sceptre', 'One Hand Axe', 'Two Hand Axe', 'One Hand Sword', 'Two Hand Sword', 'Claw', 'Dagger', 'TrapTool', 'Jewel', 'UtilityFlask', 'LifeFlask', 'ManaFlask']
SH = {'TowerShield', 'CrestShield', 'Targe'}; cls = lambda x: 'Shield' if x['item_class'] in SH else x['item_class']
BT = {}
for x in BE.values():
    if x['release_state'] == 'released' and cls(x) in GEAR: BT.setdefault(GEAR.index(cls(x)), set()).add((x['domain'], tuple(x['tags'])))
def gear(k, v):
    if v['generation_type'] not in ('prefix', 'suffix') or v['domain'] not in ('item', 'flask', 'misc', 'desecrated') or not v['text']: return None
    c = [i for i, l in BT.items() if any((d == v['domain'] or v['domain'] == 'desecrated') and on(v, t) for d, t in l)]
    return c or None
gr, gx = cat(gear)
# implícitos: outras frases que os mesmos itens mostram
IM = {}
for x in BE.values():
    if x['release_state'] == 'released' and cls(x) in GEAR:
        for i in x.get('implicits') or []:
            if i in EN:
                for a, b in zip(*lines(i)):
                    if a and b: IM[re.sub(NUM, '#', a)] = re.sub(NUM, '#', b)
kn = {m[0] for m in gr}; gx.update({a: b for a, b in IM.items() if a not in kn})
used = sorted({c for m in gr for c in m[5]}); cn, cp = g('item_classes.json'), g('Portuguese/item_classes.json')
for m in gr: m[5] = [used.index(c) for c in m[5]]
nm = lambda d, c: 'Shields' if c == 'Shield' and d is cn else 'Escudos' if c == 'Shield' else (d.get(c) or {}).get('name') or c
J = {'way': {'mods': way, 'extra': wx}, 'tablet': {'mods': tab, 'extra': tx, 'types': [t[:2] for t in TT]}, 'relic': {'mods': rel, 'extra': rx}, 'gear': {'mods': gr, 'extra': gx, 'classes': [[nm(cn, GEAR[c]), nm(cp, GEAR[c])] for c in used]}}
for v in J.values(): v['mods'].sort(key=lambda m: (m[2], m[0].lstrip('+-#%0123456789 ').lower())); v['extra'] = [[a, b] for a, b in sorted(v['extra'].items())]
gr.sort(key=lambda m: -len(m[5]))
with open(OUT, 'w', encoding='utf8') as f: f.write('{\n' + ',\n'.join(json.dumps(k) + ': {\n' + ',\n'.join(' ' + json.dumps(a) + ': [\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in b) + '\n]' for a, b in v.items()) + '\n}' for k, v in J.items()) + '\n}\n')
print({k: (len(v['mods']), len(v['extra'])) for k, v in J.items()}, os.path.getsize(OUT))
