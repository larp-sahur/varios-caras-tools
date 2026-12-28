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
  [tr('Unproven'), tr('The author suspects that turning greater currency into perfect loses some of it.')],
];
let egQ = '';
const egRows = () => { const q = egQ.trim().toLowerCase(), l = EG.map(([t, r]) => [t, r.filter(x => !q || x.join(' ').toLowerCase().includes(q))]).filter(x => x[1].length);
  return l.length ? l.flatMap(([t, r]) => [h('tr', { class: 'egh' }, h('td', { colspan: 4 }, t)), r.map(([a, m, d, n, x]) => h('tr', null, h('td', null, a), h('td', null, m), h('td', { class: 'dim' }, d), h('td', null, h('b', { class: 'egr eg' + n[0] }, n), x && h('span', { class: 'dim sm' }, ' ', x))))])
    : h('tr', null, h('td', { colspan: 4, class: 'dim' }, tr('Nothing matches this filter.'))); };
const EGS = { tab: 'sheet', d: null, busy: false, note: '', bad: false, q: '', slots: 0, runes: new Set(), more: false };
const egTabs = () => h('div', { class: 'tabs vtabs' }, [['sheet', tr('Rumors and maps')], ['how', tr('How it works')], ['runes', tr('Remnants')]].map(([k, l]) => h('button', { class: EGS.tab === k ? 'on' : '', 'aria-pressed': String(EGS.tab === k), onclick: () => { EGS.tab = k; drawGuide(); } }, l)));
/** Preços em cache ao abrir a aba; o botão baixa a hora mais nova do câmbio. */
async function egLoad(sync) {
  if (EGS.busy) { EGS.redo = true; return; } EGS.busy = true; EGS.redo = false; if (sync) { EGS.note = ''; EGS.bad = false; drawGuide(); }
  try { const r = sync && await api.call('syncMarket'); EGS.d = await api.call('remnants'); if (r) { const next = r.newest + 7200, wait = r.newest && next > Date.now() / 1000; EGS.bad = !r.fresh && !wait && !!r.error; EGS.note = r.fresh ? tr('Updated.') : wait ? tr('Already up to date. New prices come out after {0}.', new Date(next * 1000).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' })) : r.error ? tr('Couldn’t download the newest prices: {0}', r.error) : tr('The newest hour is not out yet. Try again in a few minutes.'); } } catch (e) { EGS.note = e.message; EGS.bad = true; }
  EGS.busy = false; if (cur === 'guide') drawGuide();
  if (EGS.redo) egLoad(); // chegou preço novo, ou outra liga, durante a leitura
}
api.on('market', () => whenSeen('guide', () => { if (cur === 'guide' && EGS.tab !== 'sheet') egLoad(); }));
const egRune = (k, s = 26) => { const r = EGS.d.runes[k], n = r[PTL ? 1 : 0], i = h('img', { src: `https://cdn.poe2db.tw/image/Art/2DArt/UIImages/InGame/Expedition/Remnant/${r[2]}.webp`, alt: n, width: s, height: s, loading: 'lazy' }); i.addEventListener('error', () => i.replaceWith(h('span', { class: 'rnt' }, n.replace(/ Rune$|^Runa (d[aeo] )?/, ''))), { once: true }); return h('span', { class: 'rn', title: `${n}: ${r[PTL ? 4 : 3].join('. ')}` }, i); };
const egLevel = c => (c.to ? tr('{0} to {1}', c.from, c.to) : c.from + '+');
function egCombos() {
  const q = EGS.q.trim().toLowerCase(), l = EGS.d.rows.filter(c => (!q || [c.n, c.p].some(n => n.toLowerCase().includes(q))) && (!EGS.slots || c.runes.length === EGS.slots) && [...EGS.runes].every(k => c.runes.includes(k))).sort((a, b) => (b.ex ?? -1) - (a.ex ?? -1) || b.runes.length - a.runes.length || a.i - b.i), show = EGS.more ? l : l.slice(0, 80);
  if (!l.length) return h('tr', null, h('td', { colspan: 5, class: 'dim' }, tr('Nothing matches this filter.')));
  return [show.map(c => h('tr', null, h('td', null, h('span', { class: 'row' }, itemImg({ icon: c.icon, n: c.n, c: c.c }, 32), h('span', null, c.qty > 1 && h('b', { class: 'num' }, c.qty + '× '), nm(c)))), h('td', null, h('div', { class: 'rns' }, c.runes.map(k => egRune(k)))), h('td', { class: 'r dim num' }, egLevel(c)), h('td', { class: 'r num' }, c.ex === null ? h('span', { class: 'faint' }, '-') : h('span', { class: 'nw' }, nf(c.ex), ' ', curImg(...CUR.ex)), c.late >= 1 && h('div', { class: 'faint sm' }, tr('last traded {0} h earlier', Math.round(c.late))), c.wide && h('div', { class: 'faint sm' }, tr('varies a lot'))), h('td', { class: 'r num' }, c.div === null ? h('span', { class: 'faint' }, '-') : h('span', { class: 'nw' }, nf(c.div), ' ', curImg(...CUR.div))))),
    show.length < l.length && h('tr', null, h('td', { colspan: 5 }, h('button', { onclick: () => { EGS.more = true; egFill(); } }, tr('Show all ({0})', l.length))))];
}
const egFill = () => { const t = $('#egc'); if (t) fill(t, egCombos()); };
const egPick = () => h('div', { class: 'rns rnp', role: 'group', 'aria-label': tr('Runes on your Remnant') }, Object.keys(EGS.d.runes).map(k => h('button', { class: 'rnb' + (EGS.runes.has(k) ? ' on' : ''), 'aria-pressed': String(EGS.runes.has(k)), 'aria-label': EGS.d.runes[k][PTL ? 1 : 0], onclick: e => { const on = !EGS.runes.has(k); EGS.runes[on ? 'add' : 'delete'](k); e.currentTarget.classList.toggle('on', on); e.currentTarget.setAttribute('aria-pressed', String(on)); egFill(); } }, egRune(k, 24))));
const egRemnants = () => !EGS.d ? h('p', { class: EGS.bad ? 'err' : 'dim' }, EGS.note || tr('Loading…')) : [h('p', { class: 'dim', style: 'margin-top:0' }, tr('What each rune combination gives and what it is worth. Click the runes your Remnant already has to see only the combinations that use them.')), egPick(),
  h('div', { class: 'row wrap', style: 'margin:10px 0' }, h('input', { placeholder: tr('Reward'), 'aria-label': tr('Reward'), value: EGS.q, style: 'width:220px', oninput: e => { EGS.q = e.target.value; egFill(); } }), h('select', { 'aria-label': tr('Number of runes'), onchange: e => { EGS.slots = +e.target.value; egFill(); } }, [0, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => h('option', { value: n, selected: EGS.slots === n }, n ? tr('{0} runes', n) : tr('Any number of runes')))), h('button', { onclick: () => { EGS.q = ''; EGS.slots = 0; EGS.runes.clear(); EGS.more = false; drawGuide(); } }, tr('Clear')), h('span', { class: EGS.bad ? 'err grow' : 'dim sm grow', role: 'status' }, EGS.note || (EGS.d.newest ? tr('Average of the last 3 hours with trades on the currency exchange, weighted by quantity. Newest: {0}.', new Date(EGS.d.newest * 1000).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' })) : tr('No prices yet. Press the button to download them.')))),
  h('table', { class: 'egt' }, h('thead', null, h('tr', null, h('th', null, tr('Reward')), h('th', null, tr('Runes')), h('th', { class: 'r' }, tr('Area level')), h('th', { class: 'r' }, 'Exalted'), h('th', { class: 'r' }, 'Divine'))), h('tbody', { id: 'egc' }, egCombos())), h('p', { class: 'dim sm' }, tr('Skill gems, uniques and quest items are not on the currency exchange, so they have no value here. Combinations from {0}; they can change with patches.', 'PoE2DB'))];
const egHow = () => h('div', { class: 'egs' }, h('div', { class: 'egw' }, [
  [tr('1. Plant the explosives'), tr('An Expedition is a dig site. Plant a chain of explosives over the monster, chest and Remnant markers, then detonate it from the detonator.')],
  [tr('2. The order matters'), tr('A Remnant adds its modifiers to what the same explosive digs up and to everything after it in the chain. Reach the Remnants you want early, and skip the ones your build can’t handle.')],
  [tr('3. Remnants and runes'), tr('Each Verisium Remnant has 2 to 10 slots and one rune already in place. You choose a combination that uses that rune, and each combination has a fixed reward.')],
  [tr('4. The waves'), tr('Choosing a combination summons monsters that defend the Remnant. The first wave has the effects of the first 2 runes; each rune after that adds a wave and one more effect, from left to right. Longer combinations usually pay more and are harder.')],
  [tr('5. Choose the reward'), tr('With the list open in game, press {0} to see the value of each reward, or look for the combination in the Remnants tab. Area level limits what can appear: the best rewards need level 70 or more.', S.keys.expedition || tr('the hotkey'))],
  [tr('6. Bonus rewards and rerolls'), tr('Some Remnants also have a guaranteed bonus reward for everyone in the party. Liquid Verisium starts a Remnant with a random rune.')],
  [tr('7. Logbooks and Sagas'), tr('Logbooks reveal an ocean area on the Atlas with Grand Expeditions: larger, with more explosives and special Remnants. The Rumors and maps tab says where each rumor leads. A Saga active in your inventory adds special modifiers to the next Logbook.')],
  [tr('8. What to do with the loot'), tr('Verisium is used at the Verisium Anvil to transform equipment. Alloys swap a modifier on a rare item for a guaranteed one. Thaumaturgic Flux levels up Kalguuran skill gems, and most other Fluxes change the element of a resistance.')]].map(([t, x]) => [h('h4', null, t), h('p', null, x)]), h('p', { class: 'dim sm' }, tr('Based on the game’s own descriptions.'))),
  h('aside', { class: 'side' }, h('h3', null, tr('What each rune does')), EGS.d ? Object.keys(EGS.d.runes).map(k => h('div', { class: 'rnd' }, egRune(k, 28), h('div', null, h('b', null, EGS.d.runes[k][PTL ? 1 : 0]), h('div', { class: 'dim sm' }, EGS.d.runes[k][PTL ? 4 : 3].join('. '))))) : h('p', { class: 'dim' }, tr('Loading…'))));
const egSheet = () => h('div', { class: 'egs' }, h('table', { class: 'egt' }, h('thead', null, h('tr', null, [tr('Rumor'), tr('Map'), tr('What it has'), tr('Rating')].map(x => h('th', null, x)))), h('tbody', { id: 'egt' }, egRows())),
  h('aside', { class: 'side' }, h('h3', null, tr('Tips')), EG_TIPS().map(([t, x]) => [h('h4', null, t), h('p', null, x)]),
    h('p', { class: 'dim sm' }, tr('Ratings and tips are the opinion of {0}, from the Expedition Cheatsheet. They can change with patches.', 'Jestra1220')), h('div', { class: 'row wrap' }, link(tr('Original spreadsheet'), EG_SHEET), link('Twitch', EG_BY))));
function drawGuide() {
  const t = EGS.tab, top = $('.pbody', pages.guide)?.scrollTop, same = drawGuide.t === t; drawGuide.t = t;
  page('guide', tr('Expedition Guide'), [egTabs(), t === 'sheet' && h('input', { id: 'egq', placeholder: tr('Rumor, map or reward'), 'aria-label': tr('Rumor, map or reward'), value: egQ, style: 'width:230px', oninput: e => { egQ = e.target.value; fill($('#egt'), egRows()); } }), t === 'runes' && h('button', { class: 'pri', disabled: EGS.busy, onclick: () => egLoad(true) }, EGS.busy ? tr('Updating…') : tr('Update prices'))], t === 'sheet' ? egSheet() : t === 'how' ? egHow() : egRemnants());
  if (same && top) $('.pbody', pages.guide).scrollTop = top; if (t !== 'sheet' && !EGS.d && !EGS.busy && !EGS.bad) egLoad();
}
const loadGuide = () => { if (!$('.pbody', pages.guide)) drawGuide(); else if (EGS.tab === 'runes') egLoad(); };
