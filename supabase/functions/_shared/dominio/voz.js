// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/voz.js - nao editar a mao.
// VOZ DO VEOS (sem DOM): escolhe a voz mais humana do navegador e prepara o texto para soar natural.
// Grátis e sem servidor: usa as vozes do próprio navegador (Web Speech API).
//   - Microsoft Edge (Windows, Mac, Android): vozes neurais "Online (Natural)" — Thalita multilíngue, Francisca, Antônio.
//     São as mais humanas disponíveis de graça (conferido em 22/12/2026 no Edge deste computador).
//   - Chrome: "Google português do Brasil" (online) é a melhor; "Microsoft Daniel/Maria" são as antigas, robóticas.
//   - iPhone/Mac: Luciana/Felipe (melhores na versão "Aprimorada"/"Premium" baixada nos Ajustes do aparelho).
// Avaliadas e descartadas (22/12/2026): Gemini TTS (cota grátis de poucas chamadas por dia e modelos "preview" sendo
// desligados), Google Cloud TTS (exige cartão e cobra acima da cota), Kokoro/Piper no navegador (download de ~90 MB e
// sotaque menos natural em português) e o serviço "Ler em voz alta" do Edge chamado pelo servidor (não é oficial).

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

/** A voz a usar: a escolhida pela pessoa (se ainda existir) ou a mais humana do aparelho. */
export function melhorVoz(vozes = [], preferida = null) {
  const lista = ordenarVozes(vozes);
  return lista.find((v) => v.name === preferida) ?? lista[0] ?? null;
}

/** Nome curto para a lista: "Thalita multilíngue · natural". */
export function rotuloVoz(v) {
  if (!v?.name) return "Voz do sistema";
  const nome = v.name.replace(/^(Microsoft|Google)\s+/, "").replace(/\s*Online \(Natural\)/i, "").replace(/\s*-\s*Portugu[eê]s?e? \((Brazil|Brasil|Portugal)\)$/i, "").replace(/\s*\(Portugu.*\)$/i, "").trim();
  const extra = [ehNatural(v) ? "natural" : ANTIGAS.test(sem(v.name)) ? "robótica" : null, ehBrasil(v) ? null : "Portugal"].filter(Boolean);
  return `${nome || v.name}${extra.length ? ` · ${extra.join(" · ")}` : ""}`;
}

/** Dica quando o aparelho só tem vozes robóticas (null quando já há voz natural). */
export function dicaVoz(vozes = []) {
  const lista = ordenarVozes(vozes);
  if (lista.some(ehNatural)) return null;
  return "Para uma voz mais humana, de graça: abra o VEOS no Microsoft Edge (vozes Thalita, Francisca e Antônio). No iPhone, baixe a voz Luciana Aprimorada em Ajustes › Acessibilidade › Conteúdo Falado.";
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
  t = t.replace(/\s*(→|->|=>)\s*/g, " para ").replace(/\s*[·|•]\s*/g, ", ").replace(/\s+—\s+|\s+–\s+/g, ", ");
  for (const [re, por] of ABREVIACOES) t = t.replace(re, por);
  t = t.replace(/(\d)\s*%/g, "$1 por cento").replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").replace(/,\s*,/g, ",").trim();
  return t;
}

/** Divide em frases curtas (a voz online do Chrome para sozinha em falas longas; frases também soam mais naturais). */
export function dividirEmFrases(texto, max = 220) {
  const t = String(texto ?? "").trim();
  if (!t) return [];
  const frases = t.match(/[^.!?…]+(?:[.!?…]+["”']?|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [t];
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
