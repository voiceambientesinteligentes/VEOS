// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/voz.js - nao editar a mao.
// VOZ DO VEOS (sem DOM): as vozes para escolher, o que se fala de uma resposta e o texto pronto para soar natural.
// A voz natural vem do servidor (Gemini TTS, nivel gratuito: supabase/functions/api/voz.ts). Quando a cota do dia acaba ou falta
// internet, fala a voz mais humana do proprio aparelho (Web Speech API): no Edge, as "Online (Natural)"; no Chrome, "Google
// portugues do Brasil"; no iPhone e no Mac, Luciana e Felipe.
import { blocosDaResposta } from "./conversa.js";

/** As vozes que o Fernando ouviu em 26/12/2026, com o mesmo numero da pagina de escolha. O id e o nome da voz no Google. */
export const VOZES = [
  { id: "Sulafat", numero: 1, jeito: "Acolhedora", grupo: "Femininas" },
  { id: "Aoede", numero: 2, jeito: "Leve", grupo: "Femininas" },
  { id: "Kore", numero: 3, jeito: "Firme", grupo: "Femininas" },
  { id: "Charon", numero: 4, jeito: "Séria", grupo: "Masculinas" },
  { id: "Achird", numero: 5, jeito: "Amigável", grupo: "Masculinas" },
  { id: "Algieba", numero: 6, jeito: "Macia", grupo: "Masculinas" },
];
export const DO_APARELHO = "aparelho";
/** A voz pedida, se existir; senao a primeira da lista. */
export const vozValida = (id) => (id === DO_APARELHO || VOZES.some((v) => v.id === id) ? id : VOZES[0].id);

// ---------------------------------------------------------------- a voz do aparelho (reserva)
const sem = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const ANTIGAS = /microsoft (daniel|maria|heloisa)\b|espeak|\bcompact\b/;

export const ehPortugues = (v) => /^pt\b|^pt[-_]/i.test(v?.lang ?? "") || /portugu/i.test(v?.name ?? "");
export const ehBrasil = (v) => /^pt[-_]?BR/i.test(v?.lang ?? "") || /brasil|brazil/i.test(v?.name ?? "");
/** Voz neural (Edge "Online (Natural)", Apple "Aprimorada/Premium"). A do Google no Chrome é boa, mas fica um degrau abaixo. */
export const ehNatural = (v) => /natural|neural|premium|aprimorad|enhanced/i.test(v?.name ?? "");

/** Nota da voz (maior = mais humana). Natural pesa mais que tudo; pt-BR antes de pt-PT; vozes antigas do Windows por último. */
export function notaVoz(v) {
  const n = sem(v?.name);
  let p = 0;
  if (ehBrasil(v)) p += 100;
  if (ehNatural(v)) p += 60;
  if (/multilingu/.test(n)) p += 8; // Thalita multilíngue: modelo mais novo, entonação mais solta
  if (/francisca|antonio/.test(n)) p += 5;
  if (/google/.test(n)) p += 40;
  if (/luciana|felipe/.test(n)) p += 15;
  if (ANTIGAS.test(n)) p -= 40;
  return p;
}

/** Vozes em português, da mais humana para a menos. */
export function ordenarVozes(vozes = []) {
  return vozes.filter(ehPortugues).map((v, i) => ({ v, i, n: notaVoz(v) }))
    .sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.v);
}

/** A voz mais humana do aparelho (null = nenhuma em portugues). */
export const melhorVoz = (vozes = []) => ordenarVozes(vozes)[0] ?? null;

// ---------------------------------------------------------------- o que se fala
const LIMITE_FALA = 1200; // uns 80 segundos
/**
 * O que se fala de uma resposta: tudo o que se le nela, menos titulo de secao ("RESUMO") e nota tecnica. Item de lista ganha ponto no
 * fim, para a voz respirar. Comprida demais: vai ate o fim de uma frase e diz onde esta o resto. A ressalva do VEOS tambem e falada
 * ("nada foi executado", "nao consultou nenhum dado", valores a conferir): quem so ouve nao pode ficar com a afirmacao sem ela.
 */
export function falaDaResposta(texto) {
  const blocos = blocosDaResposta(texto);
  const partes = blocos.flatMap((b) => {
    if (b.tipo === "lista") return b.itens;
    if (b.tipo === "titulo") return b.texto === b.texto.toUpperCase() ? [] : [`${b.texto}:`];
    if (b.tipo === "aviso") return [b.texto.replace(/^[^:]*:\s*/, "Atenção: ").replace(/\.\s.*$/s, ".")]; // a primeira frase basta
    return b.tipo === "paragrafo" ? [b.texto] : [];
  });
  const conferir = blocos.some((b) => b.tipo === "conferencia") ? " Há valores a conferir na tela." : "";
  const t = partes.map((x) => (/[.!?…:]$/.test(x) ? x : `${x.replace(/[;,]$/, "")}.`)).join(" ").replace(/\s+/g, " ").trim();
  if (t.length <= LIMITE_FALA) return t + conferir;
  const corte = t.slice(0, LIMITE_FALA);
  return `${corte.slice(0, Math.max(corte.lastIndexOf(". "), LIMITE_FALA / 2) + 1)} O restante está na tela.${conferir}`;
}

const ABREVIACOES = [
  [/\bex\.:?\s*/gi, "por exemplo, "], [/\bp\/\s*/gi, "para "], [/\bc\/\s*/gi, "com "], [/\bobs\.:?\s*/gi, "observação: "],
  [/\bn[º°]\s*/gi, "número "], [/\bqtd\.?\s*/gi, "quantidade "], [/\baprox\.\s*/gi, "aproximadamente "], [/\bvs\.?\s+/gi, "contra "],
];

/** Texto pronto para falar: sem marcação, símbolos e emojis; abreviações por extenso; pausas nos separadores. */
export function textoParaFala(texto) {
  let t = String(texto ?? "");
  t = t.replace(/```[\s\S]*?```/g, " ").replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/https?:\/\/\S+/g, "o link na tela")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "").replace(/^\s*[-*•]\s+/gm, "").replace(/[*_~]{1,3}([^*_~\n]+)[*_~]{1,3}/g, "$1");
  t = t.replace(/(\p{L})\((?:s|es|is|ns|ões|as?|os?)\)/giu, "$1"); // "bem-vindo(a)" se fala "bem-vindo"; "3 pedido(s)" ja chega "3 pedidos" (falar)
  t = t.replace(/\p{Extended_Pictographic}|️|‍/gu, "");
  t = t.replace(/\s*(→|->|=>)\s*/g, " para ").replace(/\s*<=?\s*(?=[-\d]|R\$)/g, " menor que ").replace(/\s*>=?\s*(?=[-\d]|R\$)/g, " maior que ").replace(/\s*[·|•]\s*/g, ", ").replace(/\s+—\s+|\s+–\s+/g, ", ");
  for (const [re, por] of ABREVIACOES) t = t.replace(re, por);
  t = t.replace(/(\d)\s*%/g, "$1 por cento").replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").replace(/,\s*,/g, ",").trim();
  return t;
}

/** Divide em frases curtas (a voz online do Chrome para sozinha em falas longas; frases também soam mais naturais). */
export function dividirEmFrases(texto, max = 220) {
  const t = String(texto ?? "").trim();
  if (!t) return [];
  const frases = t.match(/.+?(?:[.!?…]+["”']?(?=\s|$)|$)/gs).map((s) => s.trim()).filter(Boolean); // o ponto de "8.420,00" nao acaba a frase
  const saida = [];
  for (const f of frases) {
    if (f.length <= max) { saida.push(f); continue; }
    let resto = f;
    while (resto.length > max) {
      const corte = Math.max(resto.lastIndexOf(", ", max), resto.lastIndexOf("; ", max), resto.lastIndexOf(" ", max));
      const i = corte > max / 3 ? corte + 1 : max;
      saida.push(resto.slice(0, i).trim());
      resto = resto.slice(i).trim();
    }
    if (resto) saida.push(resto);
  }
  return saida;
}

/** Ritmo e tom: vozes naturais ficam no tom delas (mexer deixa robótico); as antigas um pouco mais lentas. */
export function ajusteDaVoz(v) {
  return ehNatural(v) ? { rate: 1, pitch: 1 } : { rate: 0.96, pitch: 1 };
}

export const AMOSTRA_VOZ = "Oi! Eu sou o VEOS, o assistente da VOICE. Hoje você tem três atividades no funil e um orçamento esperando resposta. Quer que eu te lembre às quatro da tarde?";

// ---------------------------------------------------------------- o som que chega do servidor
export const TAXA_DA_VOZ = 24_000; // amostras por segundo, um canal, 16 bits
/** Transforma os bytes que chegam em ondas de -1 a 1. Cada amostra tem 2 bytes e um pedaco da rede pode acabar no meio dela. */
export function lerSom() {
  let sobra = new Uint8Array(0);
  return (bytes) => {
    const b = new Uint8Array(sobra.length + bytes.length);
    b.set(sobra); b.set(bytes, sobra.length);
    const n = b.length >> 1, v = new DataView(b.buffer), onda = new Float32Array(n);
    for (let i = 0; i < n; i++) onda[i] = v.getInt16(i * 2, true) / 32768;
    sobra = b.slice(n * 2);
    return onda;
  };
}
