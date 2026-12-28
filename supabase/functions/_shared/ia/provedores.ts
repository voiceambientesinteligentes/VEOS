// Provedores de IA do motor de raciocinio dos diretores. Cada provedor roda o laco
// "pensar -> pedir ferramenta -> receber o resultado -> responder" no formato da propria API:
//   Gemini (Google AI Studio, generateContent com functionDeclarations)
//   compativeis com a API da OpenAI (Chat Completions com tools): OpenAI, Mistral, OpenRouter, Groq,
//   NVIDIA NIM e outros -- muda so o endereco (base) e a chave
// Sem banco e sem Deno: testavel no Node com fetch simulado (tests/ia/provedores.test.ts).
// Falhas viram ProvedorErro com a orientacao de trocar de modelo (cota, modelo inexistente,
// sobrecarga) ou de provedor (chave invalida/sem permissao).

export type Esquema = { type: string; description?: string; properties?: Record<string, Esquema>; required?: string[]; enum?: string[]; items?: Esquema };
export type DefFerramenta = { nome: string; descricao: string; parametros: Esquema };
export type Chamada = { nome: string; args: Record<string, unknown> };
export type Marca = { id?: string; codigo?: string };
export type Passo = { ferramenta: string; argumentos: Record<string, unknown>; ms: number; ok: boolean; erro?: string; resultado?: Marca };
export type Executor = (c: Chamada) => Promise<unknown>;
export type Pedido = {
  sistema: string;
  pergunta: string;
  ferramentas: DefFerramenta[] | (() => DefFerramenta[]); // funcao = pode crescer durante a conversa (lida a cada rodada)
  executar: Executor;
  pensar?: Pensar; // quanto o modelo raciocina antes de responder (Gemini 3.x); sem valor = padrao do modelo
  maxPassos?: number; // rodadas com ferramentas antes de exigir a resposta final
  prazo?: number; // epoch ms: depois disso, responde com o que ja tem (sem novas ferramentas)
  limite?: number; // epoch ms: prazo final de tudo (a funcao do servidor tem tempo limitado)
  // tem alguem esperando: cada chamada dura no maximo `chamada` ms, sem insistir em modelo lotado enquanto houver outro; se a
  // primeira resposta nao vier em `reserva` ms, o modelo leve entra junto e vale quem responder antes
  pressa?: { chamada: number; reserva: number };
  dadosLevantados?: () => string; // resultados das ferramentas ja chamadas (passados ao proximo modelo)
};
export type Pensar = "minimal" | "low" | "medium" | "high";
export type Uso = { entrada: number; saida: number };
export type Resultado = { texto: string; modelo: string; passos: Passo[]; uso: Uso };
export type Provedor = { id: string; tipo?: "gemini" | "compat"; base?: string; rotulo: string; modelos: string[]; chave: string; gratuito: boolean };
export type Tentativa = { provedor: string; modelo: string; ok: boolean; erro?: string; passos: Passo[]; uso: Uso; ms: number };

/** Trava de custo do OpenRouter: so modelos terminados em ":free" (os outros cobram por uso). */
export const apenasGratuitos = (modelos: string[]) => modelos.filter((m) => m.endsWith(":free"));

// O Google encaminha estes nomes para outro modelo da lista: chamar os dois so gasta a mesma cota duas vezes.
const APELIDOS: Record<string, string> = { "gemini-3.7-flash": "gemini-3.8-flash", "gemini-3.5-flash": "gemini-3.6-flash" };
const LEVE = /(?:^|[-_/])(?:lite|mini|nano|8b)\b/i; // com o traco antes: "gemini" termina em "mini" e nao e leve
const versaoGemini = (m: string) => Number(/^gemini-(\d+(?:\.\d+)?)/.exec(m)?.[1] ?? 0);
/**
 * Ordem dos modelos conforme o uso. "pessoa" (alguem esperando a resposta): os mais fortes primeiro e o leve de reserva
 * (no gratuito os fortes tem poucas chamadas por dia: acabou a cota, o proximo assume na hora). "evento" (trabalho de
 * fundo): o leve primeiro e, se ele acabar, o menos novo dos fortes, para nao gastar a cota das conversas.
 */
export function ordenarModelos(modelos: string[], uso: "pessoa" | "evento"): string[] {
  const unicos = [...new Set(modelos)].filter((m) => !(APELIDOS[m] && modelos.includes(APELIDOS[m])));
  const fortes = unicos.filter((m) => !LEVE.test(m)).sort((a, b) => versaoGemini(b) - versaoGemini(a));
  const leves = unicos.filter((m) => LEVE.test(m));
  return uso === "pessoa" ? [...fortes, ...leves] : [...leves, ...fortes.reverse()];
}

/**
 * Modelo que falhou agora ha pouco (lotado, mudo, sem cota) vai para o fim da fila: a proxima mensagem nao espera por ele de
 * novo. recentes = trilha das ultimas execucoes (ia_execucoes), da mais nova para a mais antiga. Se a mais nova dele deu
 * certo, ele volta para o lugar.
 */
export const DESCANSO = 10 * 60_000;
export function descansar(modelos: string[], recentes: { modelo: string | null; ok: boolean; em: string }[], agora = Date.now()): string[] {
  const cansado = (m: string) => { const u = recentes.find((x) => x.modelo === m); return Boolean(u) && !u!.ok && agora - Date.parse(u!.em) < DESCANSO; };
  return [...modelos.filter((m) => !cansado(m)), ...modelos.filter(cansado)];
}

/** Id e codigo do que a ferramenta criou ou mudou (para a conversa seguinte saber onde foi parar e poder desfazer). */
export function marcaDoResultado(r: unknown): Marca | undefined {
  const de = (o: any): Marca | undefined => {
    if (!o || typeof o !== "object" || Array.isArray(o)) return undefined;
    const id = typeof o.id === "string" || typeof o.id === "number" ? String(o.id).slice(0, 80) : undefined;
    const codigo = typeof o.codigo === "string" ? o.codigo.slice(0, 40) : typeof o.numero === "string" ? o.numero.slice(0, 40) : undefined;
    return id || codigo ? { ...(id ? { id } : {}), ...(codigo ? { codigo } : {}) } : undefined;
  };
  return de(r) ?? (r && typeof r === "object" && !Array.isArray(r) ? Object.values(r).map(de).find(Boolean) : undefined);
}

export class ProvedorErro extends Error {
  status: number;
  trocar: "modelo" | "provedor";
  passos: Passo[];
  uso: Uso;
  modelo?: string; // quem estava respondendo (a reserva pode ter assumido)
  constructor(status: number, msg: string, trocar: "modelo" | "provedor", passos: Passo[] = [], uso: Uso = { entrada: 0, saida: 0 }) {
    super(msg);
    this.status = status;
    this.trocar = trocar;
    this.passos = passos;
    this.uso = uso;
  }
}

const FECHAR = "\n\nAGORA RESPONDA: não chame mais ferramentas; escreva a resposta final com o que já foi levantado e aponte como LACUNA o que faltou.";
const TIMEOUT_CHAMADA = 45_000;
const ESPERA_SOBRECARGA = 2_000;
const TETO_PROVEDOR = 40_000;
const MAX_FALHAS_PROVEDOR = 3;

function erroHttp(nome: string, status: number, corpo: string, passos: Passo[], uso: Uso): ProvedorErro {
  let msg = corpo.slice(0, 300);
  try {
    const d = JSON.parse(corpo);
    msg = d.error?.message ?? d.error?.status ?? d.message ?? (typeof d.detail === "string" ? d.detail : d.detail?.[0]?.msg) ?? msg;
  } catch { /* corpo nao e JSON */ }
  const chaveRuim = status === 401 || status === 403 || /api[_ ]?key/i.test(msg);
  // pedido grande demais para o limite do plano (tokens por minuto da conta): vale para todos os modelos do provedor
  const grandeDemais = status === 413 || /request too large|tokens per minute|\(ITPM\)|\(TPM\)/i.test(msg);
  return new ProvedorErro(status, `${nome} ${status}: ${String(msg).slice(0, 200)}`, chaveRuim || grandeDemais ? "provedor" : "modelo", passos, uso);
}

async function executar(p: Pedido, c: Chamada, passos: Passo[]) {
  const t0 = Date.now();
  try {
    const resultado = await p.executar(c);
    const marca = marcaDoResultado(resultado);
    passos.push({ ferramenta: c.nome, argumentos: c.args, ms: Date.now() - t0, ok: true, ...(marca ? { resultado: marca } : {}) });
    return resultado;
  } catch (e) {
    const erro = (e as Error).message?.slice(0, 300) ?? "falha";
    passos.push({ ferramenta: c.nome, argumentos: c.args, ms: Date.now() - t0, ok: false, erro });
    return { erro };
  }
}

const ferramentasDe = (p: Pedido) => (typeof p.ferramentas === "function" ? p.ferramentas() : p.ferramentas);
const restante = (p: Pedido) => Math.max(3_000, Math.min(p.pressa?.chamada ?? TIMEOUT_CHAMADA, (p.limite ?? Date.now() + TIMEOUT_CHAMADA) - Date.now()));
const deveFechar = (p: Pedido, rodada: number) => rodada >= (p.maxPassos ?? 8) || (p.prazo !== undefined && Date.now() > p.prazo);

// ---------------------------------------------------------------- Gemini
// deno-lint-ignore no-explicit-any
type Parte = Record<string, any>;

/**
 * A primeira chamada com reserva: comeca o principal; se ele nao responder em `depois` ms, a reserva sai junto. Vale a primeira
 * resposta boa e a outra e cancelada (nenhuma ferramenta rodou ainda, entao nada se repete). Se a reserva falhar, espera o principal.
 */
async function comReserva(principal: (s: AbortSignal) => Promise<Response>, reserva: (s: AbortSignal) => Promise<Response>, depois: number): Promise<{ r: Response; daReserva: boolean }> {
  const a = new AbortController(), b = new AbortController();
  const um = principal(a.signal).then((r) => ({ r, daReserva: false }));
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const demorou = await Promise.race([um.then(() => false, () => false), new Promise<boolean>((ok) => { relogio = setTimeout(() => ok(true), depois); })]);
  clearTimeout(relogio);
  if (!demorou) return await um;
  const boa = (x: { r: Response; daReserva: boolean }) => { if (!x.r.ok) throw x; return x; };
  const dois = reserva(b.signal).then((r) => ({ r, daReserva: true }));
  try {
    const venceu = await Promise.any([um.then(boa), dois.then(boa)]);
    (venceu.daReserva ? a : b).abort();
    return venceu;
  } catch {
    return await um; // nenhuma das duas deu certo: o erro que conta e o do principal
  }
}

export async function rodarGemini(prov: Provedor, modelo: string, p: Pedido, f: typeof fetch = fetch, reserva?: string): Promise<Resultado> {
  let usado = modelo;
  try {
    return await conversarGemini(prov, modelo, p, f, reserva, (m) => { usado = m; });
  } catch (e) {
    if (e instanceof ProvedorErro) e.modelo = usado;
    throw e;
  }
}
async function conversarGemini(prov: Provedor, modelo: string, p: Pedido, f: typeof fetch, reserva: string | undefined, trocou: (m: string) => void): Promise<Resultado> {
  const contents: { role: string; parts: Parte[] }[] = [{ role: "user", parts: [{ text: p.pergunta }] }];
  const passos: Passo[] = [];
  const uso: Uso = { entrada: 0, saida: 0 };
  let pensar = p.pensar;
  for (let rodada = 0; ; rodada++) {
    const fechar = deveFechar(p, rodada);
    const defs = ferramentasDe(p);
    const tools = defs.length ? [{ functionDeclarations: defs.map((x) => ({ name: x.nome, description: x.descricao, parameters: x.parametros })) }] : undefined;
    const corpo = (nivel?: Pensar) => JSON.stringify({
      systemInstruction: { parts: [{ text: p.sistema + (fechar ? FECHAR : "") }] },
      contents,
      generationConfig: { temperature: 0.2, maxOutputTokens: 8192, ...(nivel ? { thinkingConfig: { thinkingLevel: nivel } } : {}) },
      ...(tools ? { tools, toolConfig: { functionCallingConfig: { mode: fechar ? "NONE" : "AUTO" } } } : {}),
    });
    const pedir = (m: string, nivel: Pensar | undefined, parar?: AbortSignal) => f(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": prov.chave }, body: corpo(nivel), signal: parar ? AbortSignal.any([parar, AbortSignal.timeout(restante(p))]) : AbortSignal.timeout(restante(p)) });
    let r: Response;
    try {
      if (rodada === 0 && !fechar && reserva && p.pressa) {
        const x = await comReserva((s) => pedir(modelo, pensar, s), (s) => pedir(reserva, undefined, s), p.pressa.reserva);
        r = x.r;
        if (x.daReserva) { modelo = reserva; pensar = undefined; trocou(reserva); }
      } else r = await pedir(modelo, pensar);
    } catch (e) {
      throw new ProvedorErro(504, `Gemini sem resposta: ${(e as Error).message}`, "modelo", passos, uso);
    }
    if (!r.ok) {
      const texto = await r.text();
      // modelo que nao aceita este nivel de raciocinio: a mesma rodada de novo, no padrao dele
      if (r.status === 400 && pensar && /thinking/i.test(texto)) { pensar = undefined; rodada--; continue; }
      throw erroHttp("Gemini", r.status, texto, passos, uso);
    }
    const d = await r.json();
    uso.entrada += Number(d.usageMetadata?.promptTokenCount ?? 0);
    uso.saida += Number(d.usageMetadata?.candidatesTokenCount ?? 0) + Number(d.usageMetadata?.thoughtsTokenCount ?? 0);
    const cand = d.candidates?.[0];
    const partes: Parte[] = cand?.content?.parts ?? [];
    if (!partes.length) throw new ProvedorErro(502, `Gemini sem conteúdo (${cand?.finishReason ?? d.promptFeedback?.blockReason ?? "vazio"})`, "modelo", passos, uso);
    const chamadas = partes.filter((x) => x.functionCall);
    if (!chamadas.length || fechar) {
      const texto = partes.filter((x) => typeof x.text === "string" && !x.thought).map((x) => x.text).join("").trim();
      if (!texto) throw new ProvedorErro(502, `Gemini respondeu sem texto (${cand?.finishReason ?? "?"})`, "modelo", passos, uso);
      return { texto, modelo, passos, uso };
    }
    contents.push(cand.content); // devolvido como veio: preserva as assinaturas de raciocinio (thoughtSignature)
    const respostas: Parte[] = [];
    for (const x of chamadas) {
      const c = { nome: String(x.functionCall.name), args: (x.functionCall.args ?? {}) as Record<string, unknown> };
      const resultado = await executar(p, c, passos);
      respostas.push({ functionResponse: { name: c.nome, ...(x.functionCall.id ? { id: x.functionCall.id } : {}), response: { resultado } } });
    }
    contents.push({ role: "user", parts: respostas });
  }
}

// ---------------------------------------------------------------- OpenAI
export async function rodarOpenAI(prov: Provedor, modelo: string, p: Pedido, f: typeof fetch = fetch): Promise<Resultado> {
  // deno-lint-ignore no-explicit-any
  const msgs: Record<string, any>[] = [{ role: "system", content: p.sistema }, { role: "user", content: p.pergunta }];
  const passos: Passo[] = [];
  const uso: Uso = { entrada: 0, saida: 0 };
  for (let rodada = 0; ; rodada++) {
    const fechar = deveFechar(p, rodada);
    if (fechar) msgs[0] = { role: "system", content: p.sistema + FECHAR };
    const tools = ferramentasDe(p).map((x) => ({ type: "function", function: { name: x.nome, description: x.descricao, parameters: x.parametros } }));
    const corpo = { model: modelo, messages: msgs, ...(tools.length ? { tools, tool_choice: fechar ? "none" : "auto" } : {}) };
    let r: Response;
    try {
      r = await f(`${prov.base ?? "https://api.openai.com/v1"}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${prov.chave}`, ...(prov.id === "openrouter" ? { "X-Title": "VEOS" } : {}) }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(restante(p)) });
    } catch (e) {
      throw new ProvedorErro(504, `${prov.rotulo} sem resposta: ${(e as Error).message}`, "modelo", passos, uso);
    }
    if (!r.ok) throw erroHttp(prov.rotulo, r.status, await r.text(), passos, uso);
    const d = await r.json();
    // OpenRouter pode devolver erro do provedor de origem com HTTP 200 (ex.: 503 sobrecarga)
    if (d.error && !d.choices?.length) throw erroHttp(prov.rotulo, Number(d.error.code) || 502, JSON.stringify(d), passos, uso);
    uso.entrada += Number(d.usage?.prompt_tokens ?? 0);
    uso.saida += Number(d.usage?.completion_tokens ?? 0);
    const m = d.choices?.[0]?.message;
    if (!m) throw new ProvedorErro(502, `${prov.rotulo} sem mensagem`, "modelo", passos, uso);
    const chamadas = m.tool_calls ?? [];
    if (!chamadas.length || fechar) {
      const texto = String(m.content ?? "").trim();
      if (!texto) throw new ProvedorErro(502, `${prov.rotulo} respondeu sem texto (${d.choices?.[0]?.finish_reason ?? "?"})`, "modelo", passos, uso);
      return { texto, modelo, passos, uso };
    }
    msgs.push(m);
    for (const x of chamadas) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(x.function?.arguments || "{}");
      } catch { /* argumentos invalidos: a ferramenta recebe vazio e responde com erro de validacao */ }
      const resultado = await executar(p, { nome: String(x.function?.name), args }, passos);
      msgs.push({ role: "tool", tool_call_id: x.id, content: JSON.stringify(resultado) });
    }
  }
}

/**
 * Tenta os provedores na ordem; em cada um, os modelos na ordem. Sobrecarga (503) -> uma nova tentativa
 * curta no mesmo modelo (com pressa, vai direto ao proximo modelo dele, se houver); cota esgotada, modelo inexistente ou demora -> proximo modelo; chave invalida
 * -> proximo provedor. Cota esgotada (429) e de UM modelo, nao e provedor instavel: nao conta como falha dele. Provedor instavel nao segura a pergunta: se houver outro na fila, depois de
 * TETO_PROVEDOR em falhas ou MAX_FALHAS_PROVEDOR falhas passa ao proximo. O proximo modelo recebe os dados
 * que as ferramentas ja levantaram (nao recomeca do zero). Devolve o primeiro resultado e TODAS as
 * tentativas (para a trilha de auditoria).
 */
export async function responderComFallback(provedores: Provedor[], p: Pedido, f: typeof fetch = fetch, espera = ESPERA_SOBRECARGA) {
  const tentativas: Tentativa[] = [];
  const tempo = () => (p.limite ?? Infinity) - Date.now();
  for (const [i, prov] of provedores.entries()) {
    const inicio = Date.now();
    const haOutro = i < provedores.length - 1;
    let falhas = 0;
    const gemini = (prov.tipo ?? (prov.id === "gemini" ? "gemini" : "compat")) === "gemini", leve = gemini && p.pressa ? prov.modelos.find((m) => LEVE.test(m)) : undefined;
    modelos: for (const [k, modelo] of prov.modelos.entries()) {
      const haModelo = k < prov.modelos.length - 1;
      for (let repeticao = 0; repeticao < 2; repeticao++) {
        if (tempo() < 8_000) return { ok: false as const, tentativas };
        const dados = tentativas.length && p.dadosLevantados ? p.dadosLevantados() : "";
        const base = haModelo || haOutro ? p : { ...p, pressa: undefined }; // o ultimo da fila tem o tempo todo
        const pedido = dados ? { ...base, pergunta: `${p.pergunta}

DADOS JÁ LEVANTADOS PELAS FERRAMENTAS (use-os; só chame de novo se faltar algo):
${dados}` } : base;
        const t0 = Date.now();
        try {
          const r = gemini ? await rodarGemini(prov, modelo, pedido, f, leve !== modelo ? leve : undefined) : await rodarOpenAI(prov, modelo, pedido, f);
          if (r.modelo !== modelo) tentativas.push({ provedor: prov.id, modelo, ok: false, erro: `demorou mais de ${Math.round(p.pressa!.reserva / 1000)} s: a reserva respondeu antes`, passos: [], uso: { entrada: 0, saida: 0 }, ms: p.pressa!.reserva });
          tentativas.push({ provedor: prov.id, modelo: r.modelo, ok: true, passos: r.passos, uso: r.uso, ms: Date.now() - t0 });
          return { ok: true as const, provedor: prov, resultado: r, tentativas };
        } catch (e) {
          const pe = e instanceof ProvedorErro ? e : new ProvedorErro(500, (e as Error).message ?? "falha", "modelo");
          tentativas.push({ provedor: prov.id, modelo: pe.modelo ?? modelo, ok: false, erro: pe.message, passos: pe.passos, uso: pe.uso, ms: Date.now() - t0 });
          if (pe.status !== 429) falhas++;
          if (pe.trocar === "provedor") break modelos;
          if (haOutro && ((!p.pressa && Date.now() - inicio >= TETO_PROVEDOR) || falhas >= MAX_FALHAS_PROVEDOR)) break modelos; // com pressa cada chamada ja e curta
          if (pe.status === 503 && repeticao === 0 && tempo() > 40_000 && !(p.pressa && haModelo)) { await new Promise((r) => setTimeout(r, espera)); continue; }
          break;
        }
      }
    }
  }
  return { ok: false as const, tentativas };
}
