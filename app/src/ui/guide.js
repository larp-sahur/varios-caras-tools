'use strict';
// Aba Expedition Guide: os rumores, mapas e notas da planilha "Expedition Cheatsheet", de Jestra1220. Nomes de mapas corrigidos pelos dados do jogo; as dicas são um resumo.
const EG_BY = 'https://www.twitch.tv/Jestra1220', EG_SHEET = 'https://docs.google.com/spreadsheets/d/16YU8mSS7TdLPdmOunVjiPn_NrKVGfcnMkuMQDy8jgZA/';
/** Cada linha: rumor, mapa, o que ele tem, nota. */
const EG = [
  [tr('Maps'), [
    ['Fallen Stars', 'Moor of Fallen Skies', tr('Runestones'), 'S+'],
    ['Cold as ice', 'Frigid Bluffs', tr('Old Expedition'), 'A+'],
    ['Nothing to drink', 'Stagnant Basin', tr('Oil'), 'A'],
    ['Endless Cliffs', 'Craggy Peninsula', tr('Rarity, Rogue Exiles'), 'A'],
    ['Sulphite!', 'Scorched Cay', tr('Increased rarity'), 'A'],
    ['Unknown Ruins', 'Exhumed Ruins', tr('Precursor Leylines'), 'B'],
    ['Something Fishy', 'Bleached Shoals', tr('Gold'), 'B'],
    ["It's Warm", 'Lush Isle', tr('Experience, Beyond, Hoards'), 'B'],
    ['Bleak and Awful', 'Barren Atoll', tr('Strongboxes'), 'B'],
    ["It's Dry At Least", 'Sloughed Gully', tr('Monster effectiveness'), 'D'],
    ['Wild, Roaming Free', 'Grazed Prairie', tr('Azmeri Spirits'), 'D']]],
  [tr('Unique maps'), [
    ['Reflective Waters', 'Lake of Kalandra', tr('Ring bases'), 'A'],
    ['All that Glitters', 'Castaway', tr('Gold'), 'A'],
    ['Almost paradise', 'Untainted Paradise', tr('Experience'), 'C'],
    ['A good fellow', 'Moment of Zen', tr('The Nameless Seer'), 'C']]],
  [tr('Bosses'), [
    ['Origin of the Fall', 'Obscure Island', 'Olroth', 'A'],
    ['Stardrinker', 'Secluded Temple', 'Uhtred', 'A'],
    ['Last To Fall', 'Mournful Cliffside', 'Vorana', 'B'],
    ['End of the Circle', 'Sprawling Jungle', 'Medved', 'B']]],
  ['Sagas', [
    ["Aldur's Saga", '', tr('Buffs Expeditions'), 'S+', tr('It is a gamble')],
    ["Olroth's Saga", 'Obscure Island', tr('Boss'), 'A'],
    ["Uhtred's Saga", 'Secluded Temple', tr('Boss'), 'B+'],
    ["Medved's Saga", 'Sprawling Jungle', tr('Boss'), 'B+'],
    ["Vorana's Saga", 'Mournful Cliffside', tr('Boss'), 'B+']]],
];
const EG_TIPS = () => [
  [tr('Tablets'), tr('Look for rarity, rare monsters or monster effectiveness. The difference is small, so expensive tablets are not worth it: with 150% rarity on your gear, the loot is about the same.')],
  ['Jado', tr('The best choice, with Unexpected Missions, Eastern Knowledge, Partial Translations and Keen Appraisal. On Barren Atoll, Trove Seekers can replace Keen Appraisal.')],
  ['Cultivate the Sea', tr('Forest with more rare monsters for remnants. Water with many chests for currency is still being tested. Jewellery is an option if you only open unique chests, hoping for Mageblood or Headhunter.')],
  ['Waystones', tr('Always run tier 16. Enough tier 15 drop to roll your own. For remnants or Aldur\'s Saga, look for monster rarity and effectiveness. For cheap chest runs, item rarity is enough.')],
  [tr('Rumors'), tr('Turning Sagas on and off changes the rumors shown on the island, so you can see what else is there.')],
  [tr('Ruins'), tr('Always go down into them: they can have recipes for the anvil.')],
  [tr('Unproven'), tr('The author suspects that waystone drop chance improves remnants, and that turning greater currency into perfect loses some of it.')],
];
let egQ = '';
const egRows = () => { const q = egQ.trim().toLowerCase(), l = EG.map(([t, r]) => [t, r.filter(x => !q || x.join(' ').toLowerCase().includes(q))]).filter(x => x[1].length);
  return l.length ? l.flatMap(([t, r]) => [h('tr', { class: 'egh' }, h('td', { colspan: 4 }, t)), r.map(([a, m, d, n, x]) => h('tr', null, h('td', null, a), h('td', null, m), h('td', { class: 'dim' }, d), h('td', null, h('b', { class: 'egr eg' + n[0] }, n), x && h('span', { class: 'dim sm' }, ' ', x))))])
    : h('tr', null, h('td', { colspan: 4, class: 'dim' }, tr('Nothing matches this filter.'))); };
const loadGuide = () => { if ($('#egt')) return;
  page('guide', tr('Expedition Guide'), h('input', { id: 'egq', placeholder: tr('Rumor, map or reward'), 'aria-label': tr('Rumor, map or reward'), value: egQ, style: 'width:230px', oninput: e => { egQ = e.target.value; fill($('#egt'), egRows()); } }),
    h('div', { class: 'egs' }, h('table', { class: 'egt' }, h('thead', null, h('tr', null, [tr('Rumor'), tr('Map'), tr('What it has'), tr('Rating')].map(x => h('th', null, x)))), h('tbody', { id: 'egt' }, egRows())),
      h('aside', { class: 'side' }, h('h3', null, tr('Tips')), EG_TIPS().map(([t, x]) => [h('h4', null, t), h('p', null, x)]),
        h('p', { class: 'dim sm' }, tr('Ratings and tips are the opinion of {0}, from the Expedition Cheatsheet. They can change with patches.', 'Jestra1220')), h('div', { class: 'row wrap' }, link(tr('Original spreadsheet'), EG_SHEET), link('Twitch', EG_BY))))); };
