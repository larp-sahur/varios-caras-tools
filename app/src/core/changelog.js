'use strict';
// Novidades de cada versão. A lista fica em src/data/changelog.json (mais nova primeiro) e também vira o texto da release no GitHub.
const LIST = require('../data/changelog.json');
const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
/** Número mostrado ao usuário: veja verText em src/ui/lib.js. */
const shown = v => String(v).replace(/^\d+/, m => (m > 1 ? m - 1 : m)).replace(/^(\d+\.\d+)\.0$/, '$1');
/** Versões depois de `from` até `to`, inclusive. */
const between = (l, from, to) => l.filter(e => cmp(e.v, from) > 0 && cmp(e.v, to) <= 0);
const lines = a => (Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 40).map(x => x.slice(0, 400)) : []);
/** A lista da versão nova vem da internet: só aproveita o que tem o formato esperado. */
const clean = l => (Array.isArray(l) ? l.slice(0, 500).filter(e => e && /^\d+\.\d+\.\d+$/.test(e.v)).map(e => ({ v: e.v, date: /^\d{4}-\d\d-\d\d$/.test(e.date) ? e.date : '', en: lines(e.en), pt: lines(e.pt) })) : []);
const url = v => `https://raw.githubusercontent.com/larp-sahur/varios-caras-tools/v${v}/app/src/data/changelog.json`;
/** O que mostrar depois de atualizar. `seen`: última versão cujas novidades o usuário fechou; vazio em quem vem de antes desta função. */
const since = (seen, now) => (seen ? between(LIST, seen, now) : LIST.filter(e => e.v === now));
module.exports = { shown, LIST, cmp, between, clean, url, since };
