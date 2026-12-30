// Edge Function "mcp": MCP REMOTO DEFINITIVO do VEOS (Streamable HTTP, JSON-RPC por POST) para o ChatGPT ou o Claude.
// URL: https://<projeto>.supabase.co/functions/v1/mcp/<segredo>  (criada em Integracoes; o segredo aparece uma unica vez,
// so o hash fica no banco, expira e e revogavel). O link age COMO o dono que o criou: cada ferramenta chama as MESMAS
// rotas da API do site (mesmas permissoes e regras do banco). Escopo "consulta" = so leitura; "completo" = leitura +
// cadastros e rascunhos. Pagar, enviar, aceitar orcamento e gerar pedido nunca sao feitos por aqui. Toda ferramenta chamada
// fica em mcp_chamadas (uma linha, com o pedido do dono e o resultado): e de la que o VEOS descobre o que nao saiu e avisa
// (_shared/pedidos.ts). A resposta leva junto o RECADO ao dono: o que ficou pronto, o que nao saiu e o acesso que vence.
// Sem JWT do Supabase (o ChatGPT/Claude nao enviam): a autenticacao e o segredo da URL (--no-verify-jwt).
import { HttpError, type Membro, servico } from "../_shared/banco.ts";
import { idsTeste } from "../_shared/teste.ts";
import { rotearComMembro } from "../api/roteador.ts";
import { RegraError } from "../_shared/regras/vigia.ts";
import { criarMcp, manualDiretorCom, motivoDoErro } from "../_shared/dominio/mcp.js";
import { quemPediu, respostaVazia } from "../_shared/dominio/pedidos_dono.js";
import { quando, recadoPendente } from "../_shared/pedidos.ts";
import { CATALOGO } from "../_shared/setores/catalogo.ts";
import { MANUAIS } from "../_shared/ia/manuais.ts";

const MAX_CORPO = 100_000;
const LIMITE_POR_MINUTO = 120;
const DIA = 86_400_000, PAUSA = 15 * 60_000; // conversa nova = mais de 15 minutos sem chamar nada
const chamadas = new Map<string, number[]>();

const CABECALHOS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, mcp-session-id, mcp-protocol-version, accept",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const resp = (status: number, corpo?: unknown) =>
  new Response(corpo === undefined ? null : JSON.stringify(corpo), { status, headers: { ...CABECALHOS, "Content-Type": "application/json" } });

async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

type Link = { id: string; rotulo: string | null; escopo: "consulta" | "completo"; criado_por: string; usos: number; expira_em: string };
/** O link deste segredo, ou null (nao existe ou foi revogado). O que VENCEU ha ate 30 dias ainda volta, so para explicar. */
async function linkDoSegredo(segredo: string): Promise<Link | null> {
  if (!/^[A-Za-z0-9_-]{32,80}$/.test(segredo)) return null;
  const hash = await sha256(segredo);
  const [l] = await servico(`/rest/v1/mcp_links?token_hash=eq.${hash}&revogado_em=is.null&expira_em=gt.${encodeURIComponent(new Date(Date.now() - 30 * DIA).toISOString())}&select=id,rotulo,escopo,criado_por,usos,expira_em`);
  return l ?? null;
}

function limitar(id: string) {
  const agora = Date.now();
  const lista = (chamadas.get(id) ?? []).filter((t) => agora - t < 60_000);
  lista.push(agora);
  chamadas.set(id, lista);
  return lista.length <= LIMITE_POR_MINUTO;
}

// o dono do link, ativo, com o papel que tem hoje (se for rebaixado ou desativado, o link perde o poder junto)
async function donoDoLink(userId: string): Promise<Membro> {
  const [m] = await servico(`/rest/v1/membros?user_id=eq.${encodeURIComponent(userId)}&ativo=is.true&select=user_id,nome,papel,cargo`);
  if (!m) throw new HttpError(403, "o dono deste link não tem mais acesso ao VEOS");
  if (m.papel !== "direcao") throw new HttpError(403, "o MCP remoto só funciona para quem é da direção");
  // robo de teste continua no mundo dele tambem por aqui (nao ve nem mistura os dados reais)
  return { ...m, email: (await idsTeste()).includes(userId) ? "mcp-remoto@veos-teste.invalid" : "mcp-remoto" } as Membro;
}

const manualDiretor = (args: { setor: string; pedido?: string }) =>
  manualDiretorCom(args, (id: string) => CATALOGO.find((s: { id: string }) => s.id === id), (id: string) => MANUAIS[id] ?? null);

function chamarApi(dono: Membro, link: Link, ferramenta: string, rotas: string[]) {
  const origem = `mcp:${quemPediu(link.rotulo)}`.normalize("NFD").replace(/[^\x20-\x7e]/g, "").slice(0, 60);
  return async (metodo: string, rota: string, corpo?: unknown) => {
    rotas.push(rota);
    const url = `https://interno.invalid/functions/v1/api/${rota}`;
    const bruto = corpo === undefined ? undefined : JSON.stringify(corpo);
    const chave = (await sha256(`${link.id}|${metodo}|${rota}|${bruto ?? ""}|${Math.floor(Date.now() / 300_000)}`)).slice(0, 40); // mesma chamada em 5 min nao duplica
    const req = new Request(url, { method: metodo, headers: { "Content-Type": "application/json", "X-VEOS-Origem": origem, ...(metodo === "POST" ? { "Idempotency-Key": chave } : {}) }, body: bruto });
    try {
      // o roteador recebe so o caminho (os filtros ?a=b chegam pela URL da requisicao)
      return await rotearComMembro(req, rota.split("?")[0].replace(/\/$/, ""), dono);
    } catch (e) {
      if (e instanceof HttpError || e instanceof RegraError) throw new Error(e.message);
      console.error("mcp", ferramenta, e);
      throw new Error("falha interna do VEOS; tente de novo");
    }
  };
}

type Mensagem = { id?: unknown; method?: string; params?: { name?: string; arguments?: Record<string, unknown> } };
type Resposta = { result?: { isError?: boolean; content?: { type: string; text?: string }[] }; error?: { message?: string } } | null;
type Responder = (m: Mensagem, chamar: unknown) => Promise<Resposta>;
const frase = (v: unknown) => (typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim().slice(0, 500) : null);
const gravarChamada = (dados: Record<string, unknown>, id?: number) => servico(`/rest/v1/mcp_chamadas${id ? `?id=eq.${id}` : "?select=id"}`, { method: id ? "PATCH" : "POST", headers: { Prefer: id ? "return=minimal" : "return=representation" }, body: JSON.stringify(dados) });

/** Este assistente esta calado ha mais de 15 minutos? (na duvida, nao: o lembrete nao pode repetir a cada chamada) */
async function conversaNova(linkId: string) {
  const l = await servico(`/rest/v1/mcp_chamadas?link_id=eq.${linkId}&select=em&order=id.desc&limit=1`).catch(() => null);
  return Array.isArray(l) && (!l.length || Date.now() - Date.parse(l[0].em) > PAUSA);
}

/** Executa UMA ferramenta e deixa o registro dela: o que o dono pediu, se deu certo, por que nao deu e se voltou vazia. */
async function executarFerramenta(m: Mensagem, link: Link, dono: Membro, responder: Responder, vence: string | null): Promise<Resposta> {
  const nome = String(m.params?.name ?? "?").slice(0, 80), args = m.params?.arguments ?? {}, rotas: string[] = [];
  const base = { link_id: link.id, ferramenta: nome, pedido: frase(args.pedido_do_dono) ?? (nome === "veos_pedir_funcao_nova" ? frase(args.pedido) : null) };
  // a linha nasce como "nao terminou": se a funcao cair no meio, a falha fica registrada do mesmo jeito
  const linha = gravarChamada({ ...base, ok: false, detalhe: "não terminou" }).then((l) => l?.[0]?.id as number | undefined).catch((e) => { console.error("mcp registro", e); return undefined; });
  const recado = recadoPendente(dono.user_id, vence, quemPediu(link.rotulo)).catch((e) => { console.error("mcp recado", e); return ""; });
  const r = await responder(m, chamarApi(dono, link, nome, rotas)), texto = r?.result?.content?.[0]?.text ?? "";
  const erro = r?.error?.message ?? (r?.result?.isError ? texto : null);
  let vazio = false;
  if (!erro) try { vazio = respostaVazia(nome, JSON.parse(texto)); } catch { /* texto cortado */ }
  const fim = { ok: !erro, detalhe: erro ? motivoDoErro(erro).slice(0, 300) : null, rota: rotas.join(" + ").slice(0, 120) || null, vazio };
  const id = await linha, guardar = () => (id ? gravarChamada(fim, id) : gravarChamada({ ...base, ...fim }));
  await guardar().catch(guardar).catch((e) => console.error("mcp registro", e));
  const extra = await recado;
  if (extra && r?.result) r.result.content = [...(r.result.content ?? []), { type: "text", text: extra }];
  return r;
}

// so a FORMA do cabecalho Authorization (esquema, tamanho do que vem depois, se so tem caractere valido): nunca o valor
function formaDoCabecalho(req: Request) {
  const a = req.headers.get("authorization");
  if (!a) return { auth_esquema: "(ausente)", auth_tamanho: 0, auth_charset_ok: false };
  const [esquema, ...resto] = a.split(" ");
  const valor = resto.join(" ");
  return { auth_esquema: esquema.slice(0, 20), auth_tamanho: valor.length, auth_charset_ok: /^[A-Za-z0-9_-]+$/.test(valor) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CABECALHOS });
  const partes = new URL(req.url).pathname.split("/").filter(Boolean); // functions/v1/mcp/<segredo>
  const i = partes.indexOf("mcp");
  // o codigo vai no caminho (/mcp/<codigo>) ou, para clientes com cofre (Muse), no cabecalho Authorization: Bearer <codigo>
  const doCabecalho = (req.headers.get("authorization") ?? "").match(/^Bearer\s+([A-Za-z0-9_-]{32,80})\s*$/i)?.[1] ?? "";
  // outros dois formatos (Muse): ?key=<codigo> e cabecalho x-api-key; mesma validacao
  const aceito = (v: string | null) => (v && /^[A-Za-z0-9_-]{32,80}$/.test(v.trim()) ? v.trim() : "");
  const segredo = (i >= 0 ? (partes[i + 1] ?? "") : "") || doCabecalho || aceito(req.headers.get("x-api-key")) || aceito(new URL(req.url).searchParams.get("key"));
  const falha = (motivo: string, link_id: string | null = null) => servico("/rest/v1/mcp_falhas", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ link_id, metodo: req.method, tamanho_segredo: segredo.length, charset_ok: /^[A-Za-z0-9_-]+$/.test(segredo), partes: partes.length, user_agent: (req.headers.get("user-agent") ?? "").slice(0, 120), motivo, ...formaDoCabecalho(req), cabecalhos: [...req.headers.keys()].filter((k) => !/^(x-forwarded|x-real|cf-|sb-|x-sb|x-deno|x-request|traceparent|forwarded|via|host|connection)/i.test(k)).join(",").slice(0, 300) }) }).catch(() => {});
  if (req.method !== "POST") { await falha("metodo"); return resp(405, { erro: "use POST (MCP Streamable HTTP)" }); }
  let link: Link | null;
  try {
    link = await linkDoSegredo(segredo);
  } catch (e) {
    console.error("mcp link", e);
    return resp(503, { erro: "indisponível" });
  }
  if (!link) { await falha("link"); return resp(401, { erro: "link inválido, expirado ou revogado" }); }
  if (!limitar(link.id)) return resp(429, { jsonrpc: "2.0", id: null, error: { code: -32000, message: "muitas chamadas: aguarde um minuto" } });
  const bruto = await req.text();
  if (bruto.length > MAX_CORPO) return resp(413, { jsonrpc: "2.0", id: null, error: { code: -32600, message: "mensagem grande demais" } });
  let msg: unknown;
  try { msg = JSON.parse(bruto); } catch { return resp(400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }); }
  const { responder } = criarMcp({ manualDiretor, nome: "veos", escopo: link.escopo, catalogo: CATALOGO as unknown as unknown[] }) as unknown as { responder: Responder };
  const lote = (Array.isArray(msg) ? msg : [msg]) as Mensagem[], respostas: unknown[] = [], falta = Date.parse(link.expira_em) - Date.now();

  // VENCEU: nada e lido nem gravado, mas a IA continua conectada e recebe a explicacao para passar ao dono (antes era um erro mudo)
  if (falta <= 0) {
    await falha("vencido", link.id);
    const texto = `O acesso deste assistente ao VEOS venceu em ${quando(link.expira_em)}: nada foi lido nem gravado. Diga isso ao dono agora: no VEOS, em Integrações, tocar em "Tirar a validade" no link "${link.rotulo || "sem nome"}". O mesmo link volta a funcionar na hora.`;
    for (const m of lote) {
      const r = m?.method === "tools/call" && m.id !== undefined && m.id !== null ? { jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: texto }], isError: true } } : await responder(m, null);
      if (r) respostas.push(r);
    }
    return respostas.length ? resp(200, Array.isArray(msg) ? respostas : respostas[0]) : new Response(null, { status: 202, headers: CABECALHOS });
  }

  servico(`/rest/v1/mcp_links?id=eq.${link.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ultimo_uso: new Date().toISOString(), usos: (link.usos ?? 0) + 1 }) }).catch(() => {});
  let dono: Membro;
  try {
    dono = await donoDoLink(link.criado_por);
  } catch (e) {
    const m = e instanceof HttpError ? e.message : "indisponível";
    return resp(e instanceof HttpError ? 403 : 503, { jsonrpc: "2.0", id: null, error: { code: -32000, message: m } });
  }
  for (const m of lote) {
    if (m?.method !== "tools/call") { const r = await responder(m, null); if (r) respostas.push(r); continue; }
    // acesso perto de vencer: um lembrete no comeco de cada conversa
    const r = await executarFerramenta(m, link, dono, responder, falta < 10 * DIA && await conversaNova(link.id) ? link.expira_em : null);
    if (r) respostas.push(r);
  }
  if (!respostas.length) return new Response(null, { status: 202, headers: CABECALHOS });
  return resp(200, Array.isArray(msg) ? respostas : respostas[0]);
});
