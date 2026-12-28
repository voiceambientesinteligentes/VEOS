// FALA DO VEOS: texto -> som (PCM de 16 bits, 24 kHz, um canal) pelo Gemini TTS, no nivel gratuito.
// Documentacao conferida em 26/12/2026: https://ai.google.dev/gemini-api/docs/speech-generation
//   - Cada modelo tem a propria cota gratuita (no AI Studio do projeto: 10 falas por dia e 3 por minuto). Acabou num, passa ao seguinte.
//   - Os dois primeiros mandam o som enquanto ainda geram o resto. O reserva manda so inteiro: medido no ar em 28/12/2026, 5 a 7 s
//     para uma frase e 13 s para 260 letras. Por isso ele so pega texto curto; no comprido a voz do aparelho comeca antes.
//     O Google o desliga em 30/01/2027: depois disso ele so responde erro e a fila acaba nos dois primeiros.
//   - Ficou de fora o gemini-2.5-flash-preview-tts: na mesma medida passou de 25 s nas 260 letras.
//   - store: false = o Google nao guarda a chamada. No nivel gratuito ele pode usar o texto: quem chama manda sem dado pessoal.
// Sem banco e sem Deno: testavel no Node com fetch simulado (tests/ia/fala.test.ts).

const BASE = "https://generativelanguage.googleapis.com/v1beta";
type Pedido = { texto: string; voz: string; chave: string };
type Modelo = { id: string; espera: number; ate?: number; url: string; corpo: (p: Pedido) => unknown; ler: (r: Response) => AsyncGenerator<Uint8Array> };
export type Fala = { modelo: string; som: ReadableStream<Uint8Array> };

/** Nenhum modelo falou. semCota = todos no limite (volta sozinho). */
export class FalaErro extends Error {
  semCota: boolean;
  constructor(msg: string, semCota: boolean) {
    super(msg);
    this.semCota = semCota;
  }
}

/** Base64 -> amostras; tira o cabecalho WAV, se vier (quem toca espera so o som). */
function amostras(b64: string): Uint8Array {
  const s = atob(b64), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return s.startsWith("RIFF") ? b.subarray(44) : b;
}

/** Resposta em eventos (SSE): cada "step.delta" de audio traz um pedaco do som. */
async function* aosPoucos(r: Response): AsyncGenerator<Uint8Array> {
  const leitor = r.body!.pipeThrough(new TextDecoderStream()).getReader();
  let resto = "";
  try {
    for (;;) {
      const { value, done } = await leitor.read();
      const linhas = (resto + (value ?? "")).split("\n");
      resto = done ? "" : linhas.pop()!;
      for (const l of linhas) {
        const dado = l.startsWith("data:") ? l.slice(5).trim() : "";
        if (!dado || dado === "[DONE]") continue;
        const ev = JSON.parse(dado);
        if (ev.error) throw new Error(String(ev.error.message ?? ev.error.code ?? "falha no meio da fala"));
        if (ev.delta?.type === "audio" && ev.delta.data) yield amostras(ev.delta.data);
      }
      if (done) return;
    }
  } finally {
    leitor.cancel().catch(() => {});
  }
}

async function* inteiro(r: Response): AsyncGenerator<Uint8Array> {
  const partes = (await r.json()).candidates?.[0]?.content?.parts ?? [];
  for (const p of partes) if (p.inlineData?.data) yield amostras(p.inlineData.data);
}

const novo = (id: string): Modelo => ({
  id, espera: 10_000, url: `${BASE}/interactions`, ler: aosPoucos,
  corpo: (p) => ({
    model: id, stream: true, store: false,
    input: [{ type: "user_input", content: [{ type: "text", text: p.texto }] }],
    response_format: { type: "audio" },
    generation_config: { speech_config: [{ voice: p.voz, language: "pt-BR" }] },
  }),
});
/** Este trata o texto como pedido, nao como roteiro: sem a ordem de ler, as vezes responde em vez de falar. A tela desiste em 20 s. */
const reserva = (id: string): Modelo => ({
  id, espera: 16_000, ate: 300, url: `${BASE}/models/${id}:generateContent`, ler: inteiro,
  corpo: (p) => ({
    contents: [{ role: "user", parts: [{ text: `Leia em voz alta, em português do Brasil, com naturalidade:\n${p.texto}` }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { languageCode: "pt-BR", voiceConfig: { prebuiltVoiceConfig: { voiceName: p.voz } } } },
  }),
});
/** Do mais humano ao reserva. */
export const MODELOS: Modelo[] = [novo("gemini-3.8-flash-tts"), novo("gemini-3.8-flash-lite-tts"), reserva("gemini-3.1-flash-tts-preview")];

const descanso = new Map<string, number>(); // modelo no limite: so tenta de novo depois desta hora
/** Quanto esperar por um modelo que recusou por cota: a do dia demora, a do minuto passa logo. */
const pausa = (motivo: string) => (/per ?day|daily/i.test(motivo) ? 3_600_000 : 45_000);

/** Gera a fala no primeiro modelo que responder. Devolve assim que o primeiro pedaco de som chega; o resto vem pelo `som`. */
export async function gerarFala(p: Pedido, f: typeof fetch = fetch, modelos = MODELOS): Promise<Fala> {
  const falhas: string[] = [];
  let semCota = true;
  for (const m of modelos) {
    if ((descanso.get(m.id) ?? 0) > Date.now()) { falhas.push(`${m.id}: no limite`); continue; }
    if (m.ate && p.texto.length > m.ate) { falhas.push(`${m.id}: texto comprido`); continue; }
    const corte = new AbortController(), relogio = setTimeout(() => corte.abort(), m.espera);
    try {
      const r = await f(m.url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": p.chave }, body: JSON.stringify(m.corpo(p)), signal: corte.signal });
      if (!r.ok) {
        const motivo = await r.text();
        if (r.status === 429) descanso.set(m.id, Date.now() + pausa(motivo)); else semCota = false;
        falhas.push(`${m.id}: ${r.status} ${motivo.replace(/\s+/g, " ").slice(0, 160)}`);
        continue;
      }
      const pedacos = m.ler(r), primeiro = await pedacos.next();
      if (primeiro.done) throw new Error("respondeu sem som");
      if (falhas.length) console.warn("fala: passou a vez", falhas.join(" | "));
      return { modelo: m.id, som: correr(primeiro.value, pedacos, corte) };
    } catch (e) {
      semCota = false;
      falhas.push(`${m.id}: ${(e as Error).message}`);
      corte.abort();
    } finally {
      clearTimeout(relogio);
    }
  }
  throw new FalaErro(falhas.join(" | "), semCota);
}

/** Entrega o som conforme ele chega. Quem ouvia foi embora: para de gerar. Falhou ou emperrou no meio: a tela fica sabendo (toca o que
 *  ja veio e, na proxima vez, pede de novo em vez de repetir a metade). */
function correr(primeiro: Uint8Array, pedacos: AsyncGenerator<Uint8Array>, corte: AbortController): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(c) { c.enqueue(primeiro); },
    async pull(c) {
      const relogio = setTimeout(() => corte.abort(), 15_000);
      try {
        const { value, done } = await pedacos.next();
        if (done) c.close(); else c.enqueue(value);
      } catch (e) {
        console.error("fala interrompida", (e as Error).message);
        c.error(e);
      } finally {
        clearTimeout(relogio);
      }
    },
    cancel() { corte.abort(); },
  });
}
