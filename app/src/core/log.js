'use strict';
// Interpreta linhas do Client.txt: sussurros de troca.
const LINE = /^(\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d) \d+ [0-9a-f]+ \[\w+ Client \d+\] (.*)$/;
const TRADE = [
  // inglês
  [/^Hi, I(?:'d| would) like to buy your (.+?) (?:listed for|for my) (.+?) in ([^(]+?)(?: \(stash tab "(.*)"; position: left (\d+), top (\d+)\)(.*))?$/, 1],
  // português
  [/^(?:Olá|Oi),? (?:eu )?gostaria de comprar (?:o seu|a sua|seu|sua) (?:item )?(.+?) (?:listad[oa] por|por) (.+?) (?:na|em|no) ([^(]+?)(?: \(aba(?: do baú)?: "(.*)"; posição: esquerda (\d+), topo (\d+)\)(.*))?$/, 1],
];
function parseLine(line) {
  const m = LINE.exec(line.replace(/\r$/, '')); if (!m) return null;
  const at = m[1], t = m[2]; let x;
  if ((x = /^@(From|De|To|Para) (?:<[^>]+> )?([^:]+): (.*)$/.exec(t))) {
    const out = x[1] === 'To' || x[1] === 'Para';
    for (const [re] of TRADE) { const w = re.exec(x[3]); if (w) return { type: 'trade', out, who: x[2], item: w[1], price: w[2], league: w[3], tab: w[4] || null, left: w[5] ? +w[5] : null, top: w[6] ? +w[6] : null, extra: (w[7] || '').trim(), at, raw: x[3] }; }
    // outro idioma: reconhece pela posição na aba
    if (/"[^"]*".*\d+.*\d+\)/.test(x[3])) return { type: 'trade', out, who: x[2], item: x[3], price: '', league: '', tab: null, left: null, top: null, extra: '', at, raw: x[3] };
    return { type: 'whisper', out, who: x[2], text: x[3], at };
  }
  return null;
}
/** Executável do jogo, a partir do Client.txt (…/Path of Exile 2/logs/Client.txt). `list` lê os nomes de uma pasta. */
function gameExe(log, list) {
  const m = /^(.*)[\\/]logs[\\/][^\\/]+$/i.exec(log || ''); if (!m) return null;
  try { const l = list(m[1]).filter(n => /^PathOfExile\w*\.exe$/i.test(n)).sort((a, b) => a.length - b.length); return l[0] ? m[1] + (log.includes('\\') ? '\\' : '/') + l[0] : null; } catch { return null; }
}
module.exports = { gameExe, parseLine };
