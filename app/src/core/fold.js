'use strict';
/** Texto sem acentos, símbolos e maiúsculas, para comparar o que o leitor de textos viu. */
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`´]/g, "'").replace(/[^a-z0-9' ()]/g, ' ').replace(/\s+/g, ' ').trim();
module.exports = { fold };
