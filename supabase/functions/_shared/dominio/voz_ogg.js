// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/voz_ogg.js - nao editar a mao.
// MENSAGEM DE VOZ: o Chrome grava Opus dentro de WebM e o WhatsApp so aceita Opus dentro de OGG. O som nao e recodificado: os
// mesmos pacotes Opus trocam de embalagem. O Instagram nao aceita OGG nem WebM: para ele vai WAV.

const MESTRES = new Set([0x18538067, 0x1f43b675, 0x1654ae6b, 0xae, 0xa0]); // Segment, Cluster, Tracks, TrackEntry, BlockGroup

/** Pacotes Opus e o cabecalho OpusHead de um WebM so de audio (o que o MediaRecorder produz, inclusive com tamanho desconhecido). */
export function pacotesDoWebm(b) {
  let p = 0, cabeca = null;
  const pacotes = [];
  const largura = (v) => { let n = 1; for (let m = 0x80; m && !(v & m); m >>= 1) n++; return n; };
  while (p < b.length) {
    const li = largura(b[p]);
    if (li > 4) throw new Error("áudio gravado em formato inesperado");
    let id = 0;
    for (let i = 0; i < li; i++) id = id * 256 + b[p + i];
    p += li;
    const lt = largura(b[p]);
    if (p >= b.length || lt > 8) break;
    let tam = b[p] & (0xff >> lt);
    for (let i = 1; i < lt; i++) tam = tam * 256 + b[p + i];
    p += lt;
    if (MESTRES.has(id)) continue; // entra no conteudo, sem precisar saber onde acaba
    if (p + tam > b.length) break; // gravacao cortada no fim: vale o que chegou inteiro
    if (id === 0x63a2) cabeca = b.slice(p, p + tam);
    if (id === 0xa3 || id === 0xa1) {
      const ini = p + largura(b[p]) + 2;
      if (b[ini] & 0x06) throw new Error("áudio gravado em formato inesperado");
      if (p + tam > ini + 1) pacotes.push(b.slice(ini + 1, p + tam));
    }
    p += tam;
  }
  return { cabeca, pacotes };
}

/** Amostras (a 48 kHz) de um pacote Opus, pelo primeiro byte (RFC 6716). */
export function amostrasOpus(p) {
  const c = p[0] >> 3, ms = c < 12 ? [10, 20, 40, 60][c & 3] : c < 16 ? [10, 20][c & 1] : [2.5, 5, 10, 20][c & 3], n = [1, 2, 2, p[1] & 63][p[0] & 3];
  return ms * 48 * n;
}

const CRC = Array.from({ length: 256 }, (_, i) => { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; return r >>> 0; });
const crc = (b) => { let c = 0; for (const x of b) c = ((c << 8) ^ CRC[((c >>> 24) ^ x) & 255]) >>> 0; return c; };

function pagina(pacotes, granulo, seq, marca, serie) {
  const tabela = pacotes.flatMap((p) => [...Array(Math.floor(p.length / 255)).fill(255), p.length % 255]);
  const b = new Uint8Array(27 + tabela.length + pacotes.reduce((s, p) => s + p.length, 0)), v = new DataView(b.buffer);
  b.set([0x4f, 0x67, 0x67, 0x53, 0, marca]);
  v.setBigUint64(6, BigInt(granulo), true); v.setUint32(14, serie, true); v.setUint32(18, seq, true);
  b[26] = tabela.length; b.set(tabela, 27);
  let i = 27 + tabela.length;
  for (const p of pacotes) { b.set(p, i); i += p.length; }
  v.setUint32(22, crc(b), true);
  return b;
}

/** WebM (Opus) -> OGG (Opus). */
export function webmParaOgg(bytes, serie = 0x564f4943) {
  const { cabeca, pacotes } = pacotesDoWebm(bytes);
  if (!pacotes.length || !cabeca || new TextDecoder().decode(cabeca.slice(0, 8)) !== "OpusHead") throw new Error("a gravação saiu vazia; grave de novo");
  const texto = new TextEncoder(), tags = new Uint8Array(20);
  tags.set(texto.encode("OpusTags")); tags[8] = 4; tags.set(texto.encode("VEOS"), 12);
  const paginas = [pagina([cabeca], 0, 0, 2, serie), pagina([tags], 0, 1, 0, serie)];
  let lote = [], segmentos = 0, granulo = 0;
  pacotes.forEach((p, i) => {
    const s = Math.floor(p.length / 255) + 1;
    if (lote.length >= 50 || segmentos + s > 255) { paginas.push(pagina(lote, granulo, paginas.length, 0, serie)); lote = []; segmentos = 0; }
    lote.push(p); segmentos += s; granulo += amostrasOpus(p);
    if (i === pacotes.length - 1) paginas.push(pagina(lote, granulo, paginas.length, 4, serie));
  });
  const saida = new Uint8Array(paginas.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of paginas) { saida.set(p, i); i += p.length; }
  return saida;
}

/** Amostras de -1 a 1 -> WAV mono de 16 bits. */
export function wav(amostras, taxa) {
  const b = new Uint8Array(44 + amostras.length * 2), v = new DataView(b.buffer), t = (i, s) => b.set(new TextEncoder().encode(s), i);
  t(0, "RIFF"); v.setUint32(4, b.length - 8, true); t(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true); v.setUint32(28, taxa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, "data"); v.setUint32(40, amostras.length * 2, true);
  amostras.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return b;
}
