// Fala do VEOS (Gemini TTS) com a rede simulada: o som sai aos poucos e quem esta no limite passa a vez ao modelo seguinte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gerarFala, MODELOS } from "../../supabase/functions/_shared/ia/fala.ts";

const PEDIDO = { texto: "Oi, Fernando TESTE.", voz: "Sulafat", chave: "chave-TESTE" };
const b64 = (...n: number[]) => Buffer.from(n).toString("base64");
const evento = (...n: number[]) => `event: step.delta\ndata: ${JSON.stringify({ event_type: "step.delta", delta: { type: "audio", data: b64(...n) } })}\n\n`;
const sse = (...pedacos: string[]) => new Response(new ReadableStream({ start(c) { for (const p of pedacos) c.enqueue(new TextEncoder().encode(p)); c.close(); } }));
const cheio = (motivo = "Quota exceeded: requests per day") => new Response(JSON.stringify({ error: { message: motivo } }), { status: 429 });
const ouvir = async (som: ReadableStream<Uint8Array>) => [...new Uint8Array(await new Response(som).arrayBuffer())];
/** Copia dos modelos com nome proprio: o descanso de quem bateu no limite fica guardado entre um teste e outro. */
const modelos = (caso: string) => MODELOS.map((m) => ({ ...m, id: `${m.id} (${caso})` }));
/** Rede simulada: uma resposta por chamada, na ordem; anota o que foi pedido. */
function rede(...respostas: (Response | Error)[]) {
  const pedidos: { url: string; init: any; corpo: any }[] = [];
  const f = (async (url: string, init: any) => {
    pedidos.push({ url, init, corpo: JSON.parse(init.body) });
    const r = respostas.shift()!;
    if (r instanceof Error) throw r;
    return r;
  }) as unknown as typeof fetch;
  return { f, pedidos };
}

test("fala: o som sai aos poucos, mesmo com o evento partido no meio, e o Google não guarda o pedido", async () => {
  const e = evento(1, 2, 3, 4), { f, pedidos } = rede(sse(e.slice(0, 40), e.slice(40) + evento(5, 6), "data: [DONE]\n\n"));
  const r = await gerarFala(PEDIDO, f, modelos("aos poucos"));
  assert.deepEqual(await ouvir(r.som), [1, 2, 3, 4, 5, 6]);
  assert.match(r.modelo, /^gemini-3\.8-flash-tts/);
  const { url, init, corpo } = pedidos[0];
  assert.match(url, /\/interactions$/);
  assert.ok(!url.includes("chave-TESTE"), "a chave nunca vai no endereço");
  assert.equal(init.headers["x-goog-api-key"], "chave-TESTE");
  assert.equal(corpo.store, false);
  assert.equal(corpo.stream, true);
  assert.deepEqual(corpo.generation_config.speech_config, [{ voice: "Sulafat", language: "pt-BR" }]);
});

test("fala: modelo no limite passa a vez e descansa; o próximo pedido nem tenta nele", async () => {
  const meus = modelos("descanso"), { f, pedidos } = rede(cheio(), sse(evento(7, 8)), sse(evento(9, 9)));
  const a = await gerarFala(PEDIDO, f, meus), b = await gerarFala(PEDIDO, f, meus);
  assert.deepEqual([await ouvir(a.som), await ouvir(b.som)], [[7, 8], [9, 9]]);
  assert.ok([a, b].every((r) => r.modelo.startsWith("gemini-3.8-flash-lite-tts")));
  assert.equal(pedidos.length, 3);
});

test("fala: o modelo reserva manda tudo de uma vez, com ou sem cabeçalho de arquivo", async () => {
  const wav = [...Buffer.from("RIFF"), ...new Array(40).fill(0), 11, 12];
  const inteira = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/L16;rate=24000", data: b64(...wav) } }] } }] }));
  const { f, pedidos } = rede(cheio(), cheio(), inteira());
  const r = await gerarFala(PEDIDO, f, modelos("reserva"));
  assert.deepEqual(await ouvir(r.som), [11, 12]);
  assert.match(pedidos[2].url, /gemini-3\.1-flash-tts-preview:generateContent$/);
  assert.equal(pedidos[2].corpo.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Sulafat");
  assert.match(pedidos[2].corpo.contents[0].parts[0].text, /^Leia em voz alta.*\nOi, Fernando TESTE\.$/s);
});

test("fala: texto comprido não espera pelo reserva, que é lento: a tela fala logo com a voz do aparelho", async () => {
  const { f, pedidos } = rede(cheio(), cheio());
  await assert.rejects(gerarFala({ ...PEDIDO, texto: "a".repeat(301) }, f, modelos("comprido")), { semCota: true });
  assert.equal(pedidos.length, 2);
});

test("fala: todos no limite é diferente de defeito (a tela diz a coisa certa)", async () => {
  await assert.rejects(gerarFala(PEDIDO, rede(cheio(), cheio(), cheio()).f, modelos("todos no limite")), { semCota: true });
  await assert.rejects(gerarFala(PEDIDO, rede(cheio(), new Error("rede caiu"), cheio()).f, modelos("defeito")), { semCota: false });
  await assert.rejects(gerarFala(PEDIDO, rede(cheio(), cheio(), new Response("{}", { status: 404 })).f, modelos("desligado")), { semCota: false });
});

test("fala: modelo que responde sem som passa a vez; falha no meio entrega o que já saiu e avisa a tela, que não guarda a metade", async () => {
  const quebra = `data: ${JSON.stringify({ error: { message: "interrompido TESTE" } })}\n\n`, { f } = rede(sse("data: [DONE]\n\n"), sse(evento(1, 2) + quebra + evento(3, 4)));
  const { modelo, som } = await gerarFala(PEDIDO, f, modelos("sem som"));
  assert.match(modelo, /lite/);
  const leitor = som.getReader();
  assert.deepEqual([...(await leitor.read()).value!], [1, 2]);
  await assert.rejects(leitor.read(), /interrompido TESTE/);
});
