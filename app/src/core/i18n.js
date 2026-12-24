'use strict';
// English is the source language; other languages come from src/data/<lang>.json.
const PT = require('../data/pt.json');
let lang = 'en';
const tr = (s, ...a) => String((lang === 'pt' && PT[s]) || s).replace(/\{(\d)\}/g, (_, i) => a[i] ?? '');
module.exports = { tr, setLang: l => { lang = l === 'pt' ? 'pt' : 'en'; }, getLang: () => lang };
