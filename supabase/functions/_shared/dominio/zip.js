// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/zip.js - nao editar a mao.
// ZIP sem compressao (o kit do painel tem poucos arquivos pequenos). Sem E/S e sem dependencia.
const TABELA = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(d) { let c = 0xffffffff; for (const b of d) c = TABELA[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** arquivos: [{ nome, dados: string | Uint8Array }] -> Uint8Array do .zip */
export function criarZip(arquivos, quando = new Date()) {
  const cod = new TextEncoder(), partes = [], central = [];
  const hora = (quando.getHours() << 11) | (quando.getMinutes() << 5) | (quando.getSeconds() >> 1), dia = ((quando.getFullYear() - 1980) << 9) | ((quando.getMonth() + 1) << 5) | quando.getDate();
  let pos = 0;
  const bloco = (tam, campos) => { const b = new Uint8Array(tam), v = new DataView(b.buffer); for (const [o, n, val] of campos) n === 4 ? v.setUint32(o, val, true) : v.setUint16(o, val, true); return b; };
  for (const a of arquivos) {
    const nome = cod.encode(a.nome), dados = typeof a.dados === "string" ? cod.encode(a.dados) : a.dados, crc = crc32(dados);
    // 0x0800 = nome em UTF-8
    const comum = (o) => [[o, 2, 20], [o + 2, 2, 0x0800], [o + 4, 2, 0], [o + 6, 2, hora], [o + 8, 2, dia], [o + 10, 4, crc], [o + 14, 4, dados.length], [o + 18, 4, dados.length], [o + 22, 2, nome.length]];
    partes.push(bloco(30, [[0, 4, 0x04034b50], ...comum(4)]), nome, dados);
    central.push(bloco(46, [[0, 4, 0x02014b50], [4, 2, 20], ...comum(6), [42, 4, pos]]), nome);
    pos += 30 + nome.length + dados.length;
  }
  const tamCentral = central.reduce((s, b) => s + b.length, 0);
  const fim = bloco(22, [[0, 4, 0x06054b50], [8, 2, arquivos.length], [10, 2, arquivos.length], [12, 4, tamCentral], [16, 4, pos]]);
  const saida = new Uint8Array(pos + tamCentral + 22);
  let o = 0;
  for (const b of [...partes, ...central, fim]) { saida.set(b, o); o += b.length; }
  return saida;
}
