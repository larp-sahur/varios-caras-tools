"""Imagens dos itens que ainda não têm endereço de ícone nos dados: copia de https://github.com/repoe-fork/poe2 (MIT; arte da GGG).
uso: python3 tools/build-art.py <pasta do clone>   (de dentro de app/)"""
import json, os, re, subprocess, sys, glob
from PIL import Image
R = sys.argv[1]; items = json.load(open('src/data/items.json')); D = lambda n: json.load(open(f'{R}/data/{n}.json'))
FORGED = re.compile(r'^(Runeforged|Runemastered) '); base, uq = {}, {}
for v in D('base_items').values():
    vi = v.get('visual_identity') or {}; dds = vi.get('dds_file')
    if dds and (v['name'] not in base or v['release_state'] == 'released'): base[v['name']] = dds
for v in D('uniques').values():
    if not v.get('is_alternate_art'): uq[v['name']] = v['visual_identity']['dds_file']
skill = {v['base_item']['display_name']: v.get('icon_dds_file') for v in D('skill_gems').values() if v.get('base_item')}  # sem a gema, serve o ícone da habilidade
files = set(subprocess.run(['git', '-C', R, 'ls-tree', '-r', '--name-only', 'HEAD'], capture_output=True, text=True).stdout.split('\n'))
have = {(i['s'], i['n']) for i in items if i.get('i')}; art, miss, far = {}, [], {}  # far: não está no clone, mas o caminho é conhecido; o app pega em cdn.poe2db.tw quando precisa mostrar
def remote(dds): p = re.sub(r'\.dds$', '.webp', dds); return '@' + (p.replace('/4k/', '/') if 'BuffIcons' in p else p.lower() if p.startswith('Art/2DArt') else p)
for i in items:
    if i.get('i'): continue
    plain = FORGED.sub('', i['n'])
    if (i['s'], plain) in have: continue  # usa o ícone da versão comum
    k = i['s'] + '|' + plain
    if k in art or k in miss: continue
    dds = (uq.get(i['n']) or base.get(i.get('b'))) if i['s'] == 'U' else base.get(plain); f = next((q for q in ('data/' + re.sub(r'\.dds$', '.webp', x) for x in (dds, i['s'] == 'G' and skill.get(plain)) if x) if q in files), None)
    if f: art[k] = f
    elif dds or (i['s'] == 'G' and skill.get(plain)): far[k] = remote(dds or skill[plain])
    else: miss.append(k)
# únicos que os dados trazem com a imagem da base
far.update({"U|Grand Spectrum|Ruby": "@Art/2DItems/Jewels/Uniques/GrandSpectrum_Ruby.webp", "U|Grand Spectrum|Emerald": "@Art/2DItems/Jewels/Uniques/GrandSpectrum_Emerald.webp", "I|Soul Core of Vizoma": "@Art/2DItems/Currency/SoulCores/GreaterSoulCoreVision.webp", "U|Gatecrasher": "@Art/2DItems/Weapons/TwoHandWeapons/Crossbows/Uniques/ImpactCrossbow.webp", "U|Goldshaper": "@Art/2DItems/Weapons/OneHandWeapons/OneHandMaces/Uniques/Goldshaper.webp", "U|Zalatl's Ire": "@Art/2DItems/Offhand/Talismans/Uniques/VaalWolfTalisman.webp"})
for n in ('CallOfTheBrotherhood', 'WhisperOfTheBrotherhood'): far['U|' + re.sub(r'(?<!^)([A-Z])', r' \1', n).replace('Of The', 'of the')] = f'@Art/2DItems/Rings/Uniques/{n}.webp'
# bases que só existem na versão runiforjada
far.update({"I|Elegant Focus": "@Art/2DItems/Offhand/Foci/Basetypes/Focus11.webp", "I|Magus Focus": "@Art/2DItems/Offhand/Foci/Basetypes/Focus13.webp", "I|Verisium Cuffs": "@Art/2DItems/Armours/Gloves/Basetypes/GlovesIntStr04.webp"})
# habilidades que não são gemas do inventário (de itens, da ascendência): ícone da habilidade
names = {i['n'] for i in items if i['s'] == 'G'}
for n, dds in skill.items():
    if n in names or not n or not (dds or '').endswith('.dds') or dds.endswith('/.dds'): continue
    f = 'data/' + re.sub(r'\.dds$', '.webp', dds)
    if f in files: art['S|' + n] = f
    else: far['S|' + n] = remote(dds)
subprocess.run(['git', '-C', R, 'sparse-checkout', 'add', '--stdin'], input='\n'.join('/' + f for f in set(art.values())), text=True, check=True)
O = 'src/data/art'; os.makedirs(O, exist_ok=True); [os.remove(x) for x in glob.glob(O + '/*')]; ids = {}
for f in sorted(set(art.values())):
    n = re.sub(r'\W+', '-', os.path.basename(f)[:-5]).lower(); m = n; c = 2
    while m in ids.values(): m = f'{n}-{c}'; c += 1
    ids[f] = m; im = Image.open(f'{R}/{f}').convert('RGBA'); im.thumbnail((192, 192)); im.save(f'{O}/{m}.webp', quality=86, method=6)
# imagens gerais: item desconhecido, único qualquer e chave
for n, f in (('mystery', 'Currency/Classic/Mystery'), ('mystery-unique', 'Effects/WrappingPaper/Mystery3x2'), ('key-gold', 'QuestItems/KeyGold'), *((f'boon-{i}', f'Currency/Expedition2/EndgameQuestRune{i}') for i in (1, 2, 3, 4))): open(f'{O}/{n}.webp', 'wb').write(subprocess.run(['git', '-C', R, 'show', f'HEAD:data/Art/2DItems/{f}.webp'], capture_output=True, check=True).stdout)
json.dump({**{k: ids[f] for k, f in art.items()}, **far}, open('src/data/art.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(far), 'de fora;', len(art), 'itens', len(ids), 'imagens', sum(os.path.getsize(x) for x in glob.glob(O + '/*')) // 1024, 'KB; sem imagem:', miss)
