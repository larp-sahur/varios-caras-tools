'use strict';
// Ícone de um programa do Windows, no maior tamanho que ele traz. O Electron só entrega 32 px, que fica borrado na tela inicial.
/** `read(posição, tamanho)` devolve um pedaço do arquivo. Resultado: um .ico com uma imagem só, ou null. */
function peIcon(read) {
  try {
    const dos = read(0, 64); if (dos.readUInt16LE(0) !== 0x5a4d) return null; const at = dos.readUInt32LE(60), pe = read(at, 24); if (pe.readUInt32LE(0) !== 0x4550) return null;
    const n = pe.readUInt16LE(6), os = pe.readUInt16LE(20), opt = read(at + 24, os), dd = opt.readUInt16LE(0) === 0x20b ? 112 : 96, rva = opt.readUInt32LE(dd + 16); if (!rva) return null;
    const tab = read(at + 24 + os, n * 40), secs = []; for (let i = 0; i < n; i++) secs.push({ va: tab.readUInt32LE(i * 40 + 12), size: Math.max(tab.readUInt32LE(i * 40 + 8), tab.readUInt32LE(i * 40 + 16)), raw: tab.readUInt32LE(i * 40 + 20) });
    const off = v => { const s = secs.find(x => v >= x.va && v < x.va + x.size); if (!s) throw new Error('rva'); return v - s.va + s.raw; }, base = off(rva);
    const dir = o => { const h = read(base + o, 16), c = h.readUInt16LE(12) + h.readUInt16LE(14); if (c > 4096) throw new Error('dir'); const b = read(base + o + 16, c * 8); return Array.from({ length: c }, (_, i) => [b.readUInt32LE(i * 8), b.readUInt32LE(i * 8 + 4)]); };
    const leaf = o => { for (let i = 0; o & 0x80000000; i++) { if (i > 3) throw new Error('fundo'); o = dir(o & 0x7fffffff)[0][1]; } const d = read(base + o, 8), len = d.readUInt32LE(4); if (len > 4e6) throw new Error('tamanho'); return read(off(d.readUInt32LE(0)), len); };
    const kind = t => { const e = dir(0).find(x => x[0] === t); return e ? dir(e[1] & 0x7fffffff) : []; }, group = kind(14)[0]; if (!group) return null; // o primeiro grupo é o ícone que o Windows mostra
    const g = leaf(group[1]), l = Array.from({ length: g.readUInt16LE(4) }, (_, i) => g.subarray(6 + i * 14, 20 + i * 14)).sort((a, b) => (b[0] || 256) - (a[0] || 256) || b.readUInt16LE(6) - a.readUInt16LE(6))[0], pic = kind(3).find(x => x[0] === l.readUInt16LE(12)); if (!pic) return null;
    const img = leaf(pic[1]), head = Buffer.alloc(22); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); l.copy(head, 6, 0, 8); head.writeUInt32LE(img.length, 14); head.writeUInt32LE(22, 18); return Buffer.concat([head, img]);
  } catch { return null; }
}
module.exports = { peIcon };
