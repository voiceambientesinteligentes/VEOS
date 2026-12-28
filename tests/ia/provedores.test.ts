// Motor de IA: provedores com fetch simulado (sem rede, sem chave real).
import { test } from "node:test";
import assert from "node:assert/strict";
import { apenasGratuitos, descansar, marcaDoResultado, ordenarModelos, type Pedido, type Provedor, responderComFallback, rodarGemini, rodarOpenAI } from "../../supabase/functions/_shared/ia/provedores.ts";

const gemini: Provedor = { id: "gemini", rotulo: "Gemini (chave gratuita)", modelos: ["gemini-a", "gemini-b"], chave: "k-gemini", gratuito: true };
const openai: Provedor = { id: "openai", rotulo: "OpenAI", modelos: ["gpt-x"], chave: "k-openai", gratuito: false };
const resp = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

function pedido(chamadas: unknown[] = []): Pedido {
  return {
    sistema: "Você é o CFO.", pergunta: "Qual o preço?",
    ferramentas: [{ nome: "preco_pela_politica", descricao: "preço", parametros: { type: "object", properties: { custo: { type: "number" } }, required: ["custo"] } }],
    executar: async (c) => { chamadas.push(c); return { meta_35: 224.19 }; },
  };
}

test("Gemini: pede ferramenta, recebe o resultado e responde; devolve o turno do modelo com a assinatura", async () => {
  const corpos: any[] = [];
  const f = (async (_url: string, init: RequestInit) => {
    const b = JSON.parse(String(init.body));
    corpos.push(b);
    if (corpos.length === 1) return resp(200, { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "preco_pela_politica", args: { custo: 100 } }, thoughtSignature: "SIG" }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } });
    return resp(200, { candidates: [{ content: { role: "model", parts: [{ text: "pensando", thought: true }, { text: "RESUMO\nPreço meta R$ 224,19." }] } }], usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 8 } });
  }) as typeof fetch;
  const chamadas: unknown[] = [];
  const r = await rodarGemini(gemini, "gemini-a", pedido(chamadas), f);
  assert.equal(r.texto, "RESUMO\nPreço meta R$ 224,19.");
  assert.deepEqual(chamadas, [{ nome: "preco_pela_politica", args: { custo: 100 } }]);
  assert.equal(r.passos.length, 1);
  assert.ok(r.passos[0].ok);
  assert.deepEqual(r.uso, { entrada: 40, saida: 13 });
  assert.equal(corpos[0].tools[0].functionDeclarations[0].name, "preco_pela_politica");
  assert.equal(corpos[0].systemInstruction.parts[0].text, "Você é o CFO.");
  assert.equal(corpos[1].contents[1].parts[0].thoughtSignature, "SIG", "turno do modelo devolvido como veio");
  assert.deepEqual(corpos[1].contents[2].parts[0].functionResponse, { name: "preco_pela_politica", response: { resultado: { meta_35: 224.19 } } });
});

test("Gemini: erro da ferramenta vira resultado {erro} e o passo fica registrado como falha", async () => {
  let n = 0;
  const f = (async () => {
    n++;
    return n === 1 ? resp(200, { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "preco_pela_politica", args: {} } }] } }] })
      : resp(200, { candidates: [{ content: { role: "model", parts: [{ text: "LACUNA: custo." }] } }] });
  }) as typeof fetch;
  const p = pedido();
  p.executar = async () => { throw new Error("custo precisa ser maior que zero"); };
  const r = await rodarGemini(gemini, "gemini-a", p, f);
  assert.equal(r.passos[0].ok, false);
  assert.match(r.passos[0].erro ?? "", /custo/);
});

test("Gemini: passou do prazo -> proibe ferramentas (mode NONE) e exige a resposta final", async () => {
  const corpos: any[] = [];
  const f = (async (_u: string, init: RequestInit) => { corpos.push(JSON.parse(String(init.body))); return resp(200, { candidates: [{ content: { role: "model", parts: [{ text: "Resposta com o que havia." }] } }] }); }) as typeof fetch;
  const p = { ...pedido(), prazo: Date.now() - 1 };
  const r = await rodarGemini(gemini, "gemini-a", p, f);
  assert.equal(r.texto, "Resposta com o que havia.");
  assert.equal(corpos[0].toolConfig.functionCallingConfig.mode, "NONE");
  assert.match(corpos[0].systemInstruction.parts[0].text, /AGORA RESPONDA/);
});

test("OpenAI: tool_calls -> mensagem role tool com o resultado -> texto final", async () => {
  const corpos: any[] = [];
  const f = (async (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    assert.equal((init.headers as Record<string, string>).Authorization, "Bearer k-openai");
    corpos.push(JSON.parse(String(init.body)));
    if (corpos.length === 1) return resp(200, { choices: [{ message: { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "preco_pela_politica", arguments: "{\"custo\":100}" } }] } }], usage: { prompt_tokens: 7, completion_tokens: 3 } });
    return resp(200, { choices: [{ message: { role: "assistant", content: "Meta R$ 224,19." } }], usage: { prompt_tokens: 20, completion_tokens: 4 } });
  }) as typeof fetch;
  const chamadas: unknown[] = [];
  const r = await rodarOpenAI(openai, "gpt-x", pedido(chamadas), f);
  assert.equal(r.texto, "Meta R$ 224,19.");
  assert.deepEqual(chamadas, [{ nome: "preco_pela_politica", args: { custo: 100 } }]);
  assert.deepEqual(corpos[1].messages[3], { role: "tool", tool_call_id: "c1", content: "{\"meta_35\":224.19}" });
  assert.equal(corpos[0].tools[0].function.name, "preco_pela_politica");
});

test("fallback: cota esgotada (429) no 1º modelo -> 2º modelo responde; todas as tentativas ficam na trilha", async () => {
  const modelos: string[] = [];
  const f = (async (url: string) => {
    const m = /models\/([^:]+):/.exec(url)?.[1] ?? "";
    modelos.push(m);
    if (m === "gemini-a") return resp(429, { error: { code: 429, message: "Resource has been exhausted (e.g. check quota).", status: "RESOURCE_EXHAUSTED" } });
    return resp(200, { candidates: [{ content: { role: "model", parts: [{ text: "ok" }] } }] });
  }) as typeof fetch;
  const r = await responderComFallback([gemini, openai], pedido(), f);
  assert.ok(r.ok);
  assert.deepEqual(modelos, ["gemini-a", "gemini-b"]);
  assert.equal(r.ok && r.resultado.modelo, "gemini-b");
  assert.equal(r.tentativas.length, 2);
  assert.equal(r.tentativas[0].ok, false);
  assert.match(r.tentativas[0].erro ?? "", /429/);
});

test("fallback: chave inválida no Gemini pula os outros modelos dele e vai para a OpenAI", async () => {
  const urls: string[] = [];
  const f = (async (url: string) => {
    urls.push(url);
    if (url.includes("googleapis")) return resp(400, { error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } });
    return resp(200, { choices: [{ message: { role: "assistant", content: "pela OpenAI" } }] });
  }) as typeof fetch;
  const r = await responderComFallback([gemini, openai], pedido(), f);
  assert.ok(r.ok);
  assert.equal(r.ok && r.provedor.id, "openai");
  assert.equal(urls.filter((u) => u.includes("googleapis")).length, 1, "não tenta o 2º modelo com chave inválida");
});

test("fallback: sobrecarga (503) repete uma vez o mesmo modelo; nada responde -> ok=false com o motivo de cada tentativa", async () => {
  const modelos: string[] = [];
  const f = (async (url: string) => { modelos.push(/models\/([^:]+):/.exec(url)?.[1] ?? ""); return resp(503, { error: { message: "overloaded" } }); }) as typeof fetch;
  const r = await responderComFallback([gemini], pedido(), f, 0);
  assert.equal(r.ok, false);
  assert.deepEqual(modelos, ["gemini-a", "gemini-a", "gemini-b", "gemini-b"]);
  assert.ok(r.tentativas.every((t) => /503/.test(t.erro ?? "")));
});

test("fallback: o próximo modelo recebe os dados que as ferramentas já levantaram", async () => {
  const perguntas: string[] = [];
  let n = 0;
  const f = (async (url: string, init: RequestInit) => {
    n++;
    const b = JSON.parse(String(init.body));
    perguntas.push(b.contents[0].parts[0].text);
    if (url.includes("gemini-a") && n === 1) return resp(200, { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "preco_pela_politica", args: { custo: 100 } } }] } }] });
    if (url.includes("gemini-a")) return resp(429, { error: { message: "quota" } });
    return resp(200, { candidates: [{ content: { role: "model", parts: [{ text: "ok com os dados" }] } }] });
  }) as typeof fetch;
  const coletados: string[] = [];
  const p = pedido();
  p.executar = async (c) => { coletados.push(`${c.nome} → meta 224,20`); return { meta_35: 224.2 }; };
  p.dadosLevantados = () => coletados.join(" | ");
  const r = await responderComFallback([gemini], p, f, 0);
  assert.ok(r.ok);
  assert.ok(!perguntas[0].includes("DADOS JÁ LEVANTADOS"));
  assert.match(perguntas.at(-1)!, /DADOS JÁ LEVANTADOS[\s\S]*preco_pela_politica → meta 224,20/);
});

test("prazo final: sem tempo, não começa nova tentativa", async () => {
  const f = (async () => resp(200, { candidates: [{ content: { role: "model", parts: [{ text: "x" }] } }] })) as typeof fetch;
  const r = await responderComFallback([gemini], { ...pedido(), limite: Date.now() + 1000 }, f, 0);
  assert.equal(r.ok, false);
  assert.equal(r.tentativas.length, 0);
});

test("provedor compatível (Mistral): usa o endereço próprio, a chave dele e lê o formato de erro", async () => {
  const mistral: Provedor = { id: "mistral", tipo: "compat", base: "https://api.mistral.ai/v1", rotulo: "Mistral (gratuito)", modelos: ["ministral-14b-2512", "ministral-8b-2512"], chave: "k-mistral", gratuito: true };
  const urls: string[] = [];
  const f = (async (url: string, init: RequestInit) => {
    urls.push(url);
    assert.equal((init.headers as Record<string, string>).Authorization, "Bearer k-mistral");
    const b = JSON.parse(String(init.body));
    if (b.model === "ministral-14b-2512") return resp(429, { message: "Requests rate limit exceeded", type: "rate_limited" });
    return resp(200, { choices: [{ message: { role: "assistant", content: "ok pela Mistral" } }] });
  }) as typeof fetch;
  const r = await responderComFallback([mistral], pedido(), f, 0);
  assert.ok(r.ok);
  assert.deepEqual(urls, ["https://api.mistral.ai/v1/chat/completions", "https://api.mistral.ai/v1/chat/completions"]);
  assert.match(r.tentativas[0].erro ?? "", /Mistral \(gratuito\) 429: Requests rate limit exceeded/);
  assert.equal(r.ok && r.resultado.modelo, "ministral-8b-2512");
});

test("pedido grande demais para o plano (413/TPM) pula os outros modelos do mesmo provedor", async () => {
  const groq: Provedor = { id: "groq", tipo: "compat", base: "https://api.groq.com/openai/v1", rotulo: "Groq (gratuito)", modelos: ["a", "b"], chave: "k", gratuito: true };
  const modelos: string[] = [];
  const f = (async (url: string, init: RequestInit) => {
    const b = JSON.parse(String(init.body));
    if (url.includes("groq")) { modelos.push(b.model); return resp(413, { error: { message: "Request too large for model `a` on tokens per minute (TPM): Limit 8000" } }); }
    return resp(200, { choices: [{ message: { role: "assistant", content: "pelo próximo" } }] });
  }) as typeof fetch;
  const r = await responderComFallback([groq, openai], pedido(), f, 0);
  assert.ok(r.ok);
  assert.deepEqual(modelos, ["a"], "não tenta o modelo b do mesmo provedor");
  assert.equal(r.ok && r.provedor.id, "openai");
});

test("OpenRouter: só modelos :free passam pela trava de custo", () => {
  assert.deepEqual(apenasGratuitos(["nvidia/modelo-a:free", "openai/gpt-x", "google/modelo-b:free", "anthropic/modelo-c"]), ["nvidia/modelo-a:free", "google/modelo-b:free"]);
  assert.deepEqual(apenasGratuitos(["openai/gpt-x"]), []);
});

test("OpenRouter: erro do provedor de origem com HTTP 200 vira sobrecarga e passa ao próximo modelo", async () => {
  const openrouter: Provedor = { id: "openrouter", tipo: "compat", base: "https://openrouter.ai/api/v1", rotulo: "OpenRouter (gratuito)", modelos: ["a:free", "b:free"], chave: "k", gratuito: true };
  const f = (async (_url: string, init: RequestInit) => {
    const b = JSON.parse(String(init.body));
    if (b.model === "a:free") return resp(200, { id: "gen-1", error: { message: "Upstream error from Nvidia: Service temporarily overloaded", code: 503 } });
    return resp(200, { choices: [{ message: { role: "assistant", content: "ok pelo b" } }] });
  }) as typeof fetch;
  const r = await responderComFallback([openrouter], pedido(), f, 0);
  assert.ok(r.ok);
  assert.equal(r.ok && r.resultado.modelo, "b:free");
  assert.match(r.tentativas[0].erro ?? "", /503: Upstream error from Nvidia: Service temporarily overloaded/);
});

test("provedor instável não segura a pergunta: depois de 3 falhas passa ao próximo da fila", async () => {
  const instavel: Provedor = { id: "gemini", rotulo: "Gemini (gratuito)", modelos: ["g1", "g2", "g3", "g4"], chave: "k", gratuito: true };
  const reserva: Provedor = { id: "mistral", tipo: "compat", base: "https://api.mistral.ai/v1", rotulo: "Mistral (gratuito)", modelos: ["m1"], chave: "k", gratuito: true };
  const chamados: string[] = [];
  const f = (async (url: string, init: RequestInit) => {
    if (url.includes("generativelanguage")) { chamados.push(url.split("/models/")[1].split(":")[0]); return resp(503, { error: { message: "high demand", status: "UNAVAILABLE" } }); }
    chamados.push(JSON.parse(String(init.body)).model);
    return resp(200, { choices: [{ message: { role: "assistant", content: "ok pela reserva" } }] });
  }) as typeof fetch;
  const r = await responderComFallback([instavel, reserva], { ...pedido(), limite: Date.now() + 120_000 }, f, 0);
  assert.ok(r.ok);
  assert.deepEqual(chamados, ["g1", "g1", "g2", "m1"]);
});

// ---------------------------------------------------------------- 28/12/2026: modelo forte primeiro, cota e raciocinio
test("ordem dos modelos: pessoa recebe os mais fortes primeiro; trabalho de fundo começa pelo leve; nome repetido sai", () => {
  const lista = ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.7-flash", "gemini-3.8-flash", "gemini-3.5-flash"];
  assert.deepEqual(ordenarModelos(lista, "pessoa"), ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"]);
  assert.deepEqual(ordenarModelos(lista, "evento"), ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.8-flash"]);
  assert.deepEqual(ordenarModelos(["gemini-3.7-flash"], "pessoa"), ["gemini-3.7-flash"], "sem o substituto na lista, o nome fica");
});

test("cota esgotada é de um modelo, não do provedor: o Gemini segue até o leve antes de passar à reserva", async () => {
  const g: Provedor = { id: "gemini", rotulo: "Gemini", modelos: ["g1", "g2", "g3", "g4", "leve"], chave: "k", gratuito: true }, chamados: string[] = [];
  const f = (async (url: string) => {
    const m = url.split("/models/")[1]?.split(":")[0] ?? "reserva"; chamados.push(m);
    return m === "leve" ? resp(200, { candidates: [{ content: { role: "model", parts: [{ text: "ok" }] } }] }) : resp(429, { error: { message: "quota", status: "RESOURCE_EXHAUSTED" } });
  }) as typeof fetch;
  const r = await responderComFallback([g, openai], pedido(), f, 0);
  assert.ok(r.ok); assert.deepEqual(chamados, ["g1", "g2", "g3", "g4", "leve"]);
});

const dizer = (texto: string) => resp(200, { candidates: [{ content: { role: "model", parts: [{ text: texto }] } }] });
const comPressa = { chamada: 5_000, reserva: 60 };
const trio: Provedor = { id: "gemini", rotulo: "Gemini", modelos: ["forte", "outro", "leve-lite"], chave: "k", gratuito: true };
/** Cada modelo responde como descrito: [ms ate responder, resposta] (sem ms = na hora). Guarda a ordem das chamadas e as canceladas. */
function rede(por: Record<string, [number, () => Response]>) {
  const chamados: string[] = [], cancelados: string[] = [];
  const f = ((url: string, init: RequestInit) => {
    const m = url.split("/models/")[1].split(":")[0], [ms, r] = por[m]; chamados.push(m);
    return new Promise<Response>((ok, no) => { const t = setTimeout(() => ok(r()), ms); init.signal!.addEventListener("abort", () => { clearTimeout(t); cancelados.push(m); no(new Error("cancelada")); }); });
  }) as unknown as typeof fetch;
  return { f, chamados, cancelados };
}
const lotado = () => resp(503, { error: { message: "high demand" } });

test("com alguém esperando, modelo lotado não segura a resposta: o próximo assume na hora", async () => {
  const n = rede({ forte: [0, lotado], outro: [0, lotado], "leve-lite": [0, () => dizer("ok")] });
  const r = await responderComFallback([trio, openai], { ...pedido(), pressa: comPressa }, n.f, 0);
  assert.ok(r.ok); assert.deepEqual(n.chamados, ["forte", "outro", "leve-lite"]);
});

test("modelo forte demora: o leve entra junto, vale quem responder antes e a demora fica na trilha", async () => {
  const n = rede({ forte: [4_000, () => dizer("tarde")], outro: [0, () => dizer("outro")], "leve-lite": [5, () => dizer("leve")] });
  const t0 = Date.now(), r = await responderComFallback([trio, openai], { ...pedido(), pensar: "low", pressa: comPressa }, n.f, 0);
  assert.ok(r.ok && r.resultado.texto === "leve" && r.resultado.modelo === "leve-lite"); assert.ok(Date.now() - t0 < 2_000);
  assert.deepEqual(n.chamados, ["forte", "leve-lite"]); assert.deepEqual(n.cancelados, ["forte"]);
  assert.deepEqual(r.tentativas.map((t) => [t.modelo, t.ok]), [["forte", false], ["leve-lite", true]]); assert.match(r.tentativas[0].erro ?? "", /demorou/);
});

test("reserva não atrapalha: o forte que responde logo fica sozinho, o que responde antes dela vence e, se ela falhar, espera-se por ele", async () => {
  const logo = rede({ forte: [0, () => dizer("forte")], outro: [0, lotado], "leve-lite": [0, () => dizer("leve")] });
  let r = await responderComFallback([trio], { ...pedido(), pressa: comPressa }, logo.f, 0);
  assert.ok(r.ok && r.resultado.texto === "forte"); assert.deepEqual(logo.chamados, ["forte"]);
  const antes = rede({ forte: [120, () => dizer("forte")], outro: [0, lotado], "leve-lite": [900, () => dizer("leve")] });
  r = await responderComFallback([trio], { ...pedido(), pressa: comPressa }, antes.f, 0);
  assert.ok(r.ok && r.resultado.texto === "forte"); assert.deepEqual(antes.cancelados, ["leve-lite"]); assert.equal(r.tentativas.length, 1);
  const semCota = rede({ forte: [200, () => dizer("forte")], outro: [0, lotado], "leve-lite": [0, () => resp(429, { error: { message: "quota" } })] });
  r = await responderComFallback([trio], { ...pedido(), pressa: comPressa }, semCota.f, 0);
  assert.ok(r.ok && r.resultado.texto === "forte");
  const nenhum = rede({ forte: [200, lotado], outro: [0, () => dizer("outro")], "leve-lite": [0, () => resp(429, { error: { message: "quota" } })] });
  r = await responderComFallback([trio], { ...pedido(), pressa: comPressa }, nenhum.f, 0);
  assert.ok(r.ok && r.resultado.texto === "outro"); assert.match(r.tentativas[0].erro ?? "", /503/);
});

test("com a reserva no lugar, a ferramenta roda uma vez só e a conversa segue com quem assumiu", async () => {
  let vez = 0, gravou = 0;
  const n = rede({ forte: [4_000, () => dizer("tarde")], outro: [0, lotado], "leve-lite": [0, () => ++vez === 1 ? resp(200, { candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "criar", args: {} } }] } }] }) : dizer("feito")] });
  const r = await responderComFallback([trio], { ...pedido(), executar: async () => { gravou++; return { id: "x" }; }, pressa: comPressa }, n.f, 0);
  assert.ok(r.ok && r.resultado.texto === "feito"); assert.equal(gravou, 1); assert.deepEqual(n.chamados, ["forte", "leve-lite", "leve-lite"]);
});

test("modelo que falhou agora há pouco vai para o fim da fila; quando dá certo ou passa o tempo, volta", () => {
  const agora = Date.parse("2026-12-28T15:00:00Z"), ha = (min: number) => new Date(agora - min * 60_000).toISOString(), fila = ["forte", "outro", "leve"];
  assert.deepEqual(descansar(fila, [{ modelo: "forte", ok: false, em: ha(2) }], agora), ["outro", "leve", "forte"]);
  assert.deepEqual(descansar(fila, [{ modelo: "outro", ok: false, em: ha(1) }, { modelo: "forte", ok: false, em: ha(3) }], agora), ["leve", "forte", "outro"]);
  assert.deepEqual(descansar(fila, [{ modelo: "forte", ok: true, em: ha(1) }, { modelo: "forte", ok: false, em: ha(2) }], agora), fila);
  assert.deepEqual(descansar(fila, [{ modelo: "forte", ok: false, em: ha(11) }], agora), fila);
  assert.deepEqual(descansar(fila, [], agora), fila);
});

test("nível de raciocínio: vai no pedido; modelo que não aceita repete a mesma rodada sem ele", async () => {
  const corpos: any[] = [];
  const f = (async (_u: string, init: RequestInit) => {
    const b = JSON.parse(String(init.body)); corpos.push(b);
    return b.generationConfig.thinkingConfig ? resp(400, { error: { message: "thinking_level is not supported by this model" } }) : resp(200, { candidates: [{ content: { role: "model", parts: [{ text: "certo" }] } }] });
  }) as typeof fetch;
  const r = await rodarGemini(gemini, "gemini-a", { ...pedido(), pensar: "medium" }, f);
  assert.equal(r.texto, "certo"); assert.equal(corpos.length, 2); assert.equal(corpos[0].generationConfig.thinkingConfig.thinkingLevel, "medium"); assert.equal(corpos[1].generationConfig.thinkingConfig, undefined);
});

test("as ferramentas podem crescer no meio da conversa e o passo guarda o id do que foi criado", async () => {
  const p = pedido(), lista = [...(p.ferramentas as any[])], vistas: number[] = [];
  const f = (async (_u: string, init: RequestInit) => {
    vistas.push(JSON.parse(String(init.body)).tools[0].functionDeclarations.length);
    return resp(200, { candidates: [{ content: { role: "model", parts: vistas.length === 1 ? [{ functionCall: { name: "outras_ferramentas", args: { assunto: "contas" } } }] : [{ text: "feito" }] } }] });
  }) as typeof fetch;
  const r = await rodarGemini(gemini, "gemini-a", { ...p, ferramentas: () => lista, executar: async () => { lista.push({ ...lista[0], nome: "criar_conta_recorrente" }); return { ok: true, id: "r1", codigo: "CP-1" }; } }, f);
  assert.deepEqual(vistas, [1, 2]); assert.deepEqual(r.passos[0].resultado, { id: "r1", codigo: "CP-1" });
  assert.deepEqual(marcaDoResultado({ ok: true, cliente: { id: "c1", codigo: "CLI-1" } }), { id: "c1", codigo: "CLI-1" });
  for (const x of [null, "texto", [{ id: "a" }], { total: 3 }]) assert.equal(marcaDoResultado(x), undefined);
});
