'use strict';
const { tr } = require('./i18n');
const CLASS_PAGE = { 'Amulet': 'Amulets', 'Ring': 'Rings', 'Belt': 'Belts', 'Boots': 'Boots', 'Gloves': 'Gloves', 'Helmet': 'Helmets', 'Body Armour': 'Body_Armours', 'Quiver': 'Quivers', 'Focus': 'Foci', 'Shield': 'Shields', 'Buckler': 'Bucklers', 'Bow': 'Bows', 'Crossbow': 'Crossbows', 'Wand': 'Wands', 'Staff': 'Staves', 'Sceptre': 'Sceptres', 'Warstaff': 'Quarterstaves', 'Spear': 'Spears', 'One Hand Mace': 'One_Hand_Maces', 'Two Hand Mace': 'Two_Hand_Maces', 'Flail': 'Flails', 'Talisman': 'Talismans', 'Map': 'Waystones', 'TowerAugment': 'Tablet', 'Charm': 'Charms', 'Relic': 'Relics' };
const slug = s => encodeURIComponent(s.replace(/ /g, '_')).replace(/%2C/g, ',').replace(/'/g, '%27');
function links(it) {
  const name = it.uniq?.n || it.baseRef, out = [];
  if (name) { out.push({ label: 'PoE2DB', url: 'https://poe2db.tw/us/' + slug(name) }); out.push({ label: 'Wiki', url: 'https://www.poe2wiki.net/wiki/' + slug(name) }); }
  if (CLASS_PAGE[it.category]) out.push({ label: tr('Class mods'), url: 'https://poe2db.tw/us/' + CLASS_PAGE[it.category] + '#ModifiersCalc' });
  return out;
}
const wiki = it => { const n = it.uniq?.n || it.baseRef; return n ? 'https://www.poe2wiki.net/wiki/' + slug(n) : null; };
module.exports = { links, wiki };
