"""Gera src/data/craft-plus.json (ligas, emoções, catalisadores, melhorias de corrupção, Fluxes, waystones, tablets e relíquias).
Fontes: RePoE (MIT) e LiquidEmotions.lua do Path of Building 2 (MIT). A ligação liga -> classe vem do texto do próprio item no jogo.
uso, dentro de app/: python3 tools/build-craft-plus.py <pasta com mods.json e base_items.json do RePoE>"""
import sys, json, os, re
D = sys.argv[1]; rd = lambda f: json.load(open(os.path.join(D, f), encoding='utf8')); M = rd('mods.json'); B = rd('base_items.json'); C = json.load(open('src/data/craft.json', encoding='utf8'))
have = {m[0]: m for m in C['mods']}; clean = lambda s: re.sub(r'\[([^\]|]*\|)?([^\]]*)\]', r'\2', s or ''); mods = []; seen = set()
def add(k, kind, dom, w=None):
    if k in have or k in seen: return k
    m = M[k]; seen.add(k); mods.append([k, {'prefix': 'P', 'suffix': 'S'}.get(m['generation_type'], ''), m['name'], '\n'.join(l.strip() for l in clean(m['text']).split('\n')), m['required_level'], m['type'], w if w is not None else [[x['tag'], x['weight']] for x in m['spawn_weights']], [t for t in m['implicit_tags']], kind, dom]); return k
W1 = 'One Hand Sword|One Hand Axe|One Hand Mace|Spear|Flail|Dagger|Claw'.split('|'); W2 = 'Two Hand Sword|Two Hand Axe|Two Hand Mace|Warstaff|Crossbow|Bow|Talisman|TrapTool'.split('|'); MARTIAL = W1 + W2; WEAPON = MARTIAL + ['Wand', 'Staff', 'Sceptre']
SHIELD = ['Buckler', 'Targe', 'TowerShield', 'CrestShield']; ARMOUR = ['Body Armour', 'Boots', 'Gloves', 'Helmet', 'Focus'] + SHIELD
A = lambda k, *c: (['Alloy' + x for x in k.split()], [y for x in c for y in ([x] if isinstance(x, str) else x)])
ALLOY = {
    'Runic Alloy': [A('MaximumRunicWard1', 'Ring'), A('MaximumRunicWardPercent1', 'Amulet'), A('RunicWardRechargeRate1', 'Belt')],
    'Adaptive Alloy': [A('DamageAsExtraFireTwoHandWhileMissingRunicWard1', 'Staff'), A('DamageAsExtraFireWhileMissingRunicWard1', 'Wand'), A('PuppetMasterChance1', 'Sceptre'), A('AttackSpeedIfMissingWardRecently1', 'Gloves')],
    'Protective Alloy': [A('RecoverRunicWardOnCharmUse1', 'Belt'), A('MaximumRunicWardWeapon1', WEAPON), A('RunicWardOnBlock1', SHIELD)],
    'Expansive Alloy': [A('RemnantPickupRange1', 'Gloves'), A('PresenceAreaOfEffect1', 'Body Armour'), A('ManaCostEfficiency1', 'Helmet'), A('TemporaryMinionSkillLimit1', 'Boots')],
    'Swift Alloy': [A('CastSpeedGloves1', 'Gloves'), A('AttackSpeedRing1', 'Ring'), A('TotemPlacementSpeed1', SHIELD, 'Focus')],
    'Cyclonic Alloy': [A('ReducedSlowPotency1', 'Body Armour'), A('SkillEffectDuration1', 'Boots'), A('DamagingAilmentDuration1', 'Gloves'), A('ArchonDuration1', 'Helmet')],
    'Prismatic Alloy': [A('ElementalPenetration1', 'Gloves'), A('AilmentMagnitude1', MARTIAL), A('ExposureEffect1', 'Focus', 'Staff', 'Wand'), A('MinionDamagingAilmentMagnitude1', 'Sceptre')],
    'Mystic Alloy': [A('SpellAreaOfEffect1', 'Helmet'), A('AttackAreaOfEffect1', 'Gloves'), A('SpiritOnBoots1', 'Boots'), A('ChanceToChain1', 'Quiver'), A('MaximumElementalInfusions1', 'Wand', 'Staff')],
    'Sovereign Alloy': [A('EffectOfSocketedAugments1', WEAPON), A('LocalWardIncreasePercent1', ARMOUR), A('EffectOfResistanceMods1', 'Ring', 'Amulet', 'Belt')],
    'Celestial Alloy': [A('SpellLevelManaHybrid1', 'Staff', 'Wand'), A('AccuracyCritChanceHybrid1', MARTIAL)],
    'Transcendent Alloy': [A('CastSpeedDamageAsExtraColdHybrid1', 'Staff'), A('CastSpeedDamageAsExtraColdHybridOneHand1', 'Focus', 'Wand'), A('AttributeIncreasedLocalPhysicalDamageHybrid1', MARTIAL)],
    "The Runebinder's Alloy": [A('NaturesArchon1', 'Staff'), A('ElementalSkillLimit1', 'Wand'), A('PuppeteerStacks1', 'Sceptre'), A('BallistaLimit1', 'Crossbow'), A('MarkEffect', 'Bow')],
    "The Runefather's Alloy": [A('RetainGlory1', 'One Hand Mace', 'Two Hand Mace'), A('BellLimit1', 'Warstaff'), A('MeleeStrikeRange1', 'Spear'), A('LightningDamageIgnites1', 'Talisman')],
}
ALLOY['Essence of the Sanguar'] = [(['EssenceVampireCorruptedBloodWithEmpoweredSpells1'], ['Staff', 'Wand'])]
alloys = []
for n, l in ALLOY.items():
    by = {}
    for ks, cs in l:
        for c in cs: by.setdefault(c, []).extend(add(k, 'x', '*', []) for k in ks)
    alloys.append([n, by])
emo = []
for line in open('src/engine/pob/Data/LiquidEmotions.lua', encoding='utf8'):
    m = re.search(r'name = "([^"]+)", radiusJewel = (\w+), tierLevel = (\d+), mods = \{(.+)', line)
    if m: emo.append([m[1], m[2] == 'true', int(m[3]), {b: [add(k, 'x', 'j', []) for k in re.findall(r'= "([^"]+)"', x)] for b, x in re.findall(r'\["(Ruby|Sapphire|Emerald|Diamond)"\] = \{(.*?)\}', m[4])}])
up = {}
for m in C['mods']:
    k = m[0].replace('Corruption', 'CorruptionUpgrade', 1)
    if m[8] == 'c' and k in M: up[m[0]] = add(k, 'u', '*', [])
flux = [[f, f.replace('Fire', 'Cold'), f.replace('Fire', 'Lightning'), x] for f, x in [(f'FireResist{i}', 'ChaosResist' + str([1, 2, 3, 4, 4, 5, 5, 6][i - 1])) for i in range(1, 9)] + [('JewelMaximumFireResistance', 'CraftedJewelMaximumChaosResistance'), ('CraftedJewelRadiusFireResistance', 'CraftedJewelRadiusChaosResistance')]]
g = lambda p: sorted((k for k in M if re.fullmatch(p + r'\d_*', k)), key=lambda k: re.search(r'\d', k)[0])
flux += [list(x) for x in zip(*(g(f'Maximum{e}Resist') for e in ('Fire', 'Cold', 'Lightning', 'Chaos')))]
flux.append(['AbyssModArmourJewelleryAmanamuSuffixFireChaosResistance', 'AbyssModArmourJewelleryKurgalSuffixColdChaosResistance', 'AbyssModArmourJewelleryUlamanSuffixLightningChaosResistance', 'ChaosResist6'])
for f in flux:
    for k in f: assert k in have or k in seen, k
bases = []
for b in B.values():
    c = {'Map': 'Waystone', 'TowerAugmentation': 'Tablet', 'Relic': 'Relic'}.get(b['item_class'])
    if not c or b['release_state'] == 'unreleased' or any('special' in t for t in b['tags']) or any(x[0] == b['name'] for x in bases): continue
    imp = '\n'.join(clean(M[i]['text']) for i in b.get('implicits') or []); bases.append([b['name'], c, '', sorted(set(b['tags'])), imp.replace(' \n', '\n'), {'level': b['drop_level']} if c != 'Waystone' else {}, {}])
for k, m in M.items():
    on = any(w['weight'] for w in m['spawn_weights'])
    if on and m['generation_type'] in ('prefix', 'suffix'):
        if m['domain'] in ('area', 'tablet', 'sanctum_relic'): add(k, 'e', {'area': 'w', 'tablet': 't', 'sanctum_relic': 'r'}[m['domain']])
        elif m['domain'] == 'desecrated' and any('map' in w['tag'] for w in m['spawn_weights']): add(k, 'd', 'w')
# família: o jogo não deixa dois modificadores do mesmo grupo no item
fam = {k: M[k]['groups'] for k in [*have, *seen] if k in M and M[k]['groups'] and M[k]['groups'] != [M[k]['type']] and M[k]['generation_type'] in ('prefix', 'suffix')}
json.dump({'mods': mods, 'alloys': alloys, 'emotions': emo, 'up': up, 'flux': flux, 'bases': bases, 'fam': fam}, open('src/data/craft-plus.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(mods), len(alloys), len(emo), len(up), len(flux), len(bases), os.path.getsize('src/data/craft-plus.json'))
