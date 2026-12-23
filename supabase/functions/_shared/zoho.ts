// Cliente Zoho (Books, CRM, Projects) somente leitura, no servidor. OAuth "server-based":
// client id/secret nos segredos do Supabase; refresh token na tabela `integracoes` (RLS sem
// policies). Nenhum token sai para o navegador. Timeouts curtos e erros sem vazar detalhes.
import { HttpError, servico, URL_BASE } from "./banco.ts";
import { idsTeste } from "./teste.ts";
import { parametros } from "./dominio/formulario_cfo.js";

export const ORG_BOOKS = "782439572"; // VOICE AMBIENTES INTELIGENTES (Zoho Books)
export const PORTAL_PROJECTS = "776190049";
export const RETORNO = `${URL_BASE}/functions/v1/zoho/retorno`;
export const ESCOPOS = [
  // Books: todos os modulos, so leitura (espelho completo na aba Zoho)
  ...["contacts", "settings", "estimates", "invoices", "customerpayments", "creditnotes", "projects", "expenses", "salesorders", "purchaseorders", "bills", "debitnotes", "vendorpayments", "banking", "accountants"].map((m) => `ZohoBooks.${m}.READ`),
  // CRM: todos os modulos e metadados, so leitura
  "ZohoCRM.modules.READ", "ZohoCRM.settings.READ", "ZohoCRM.users.READ", "ZohoCRM.org.READ",
  // Projects
  ...["portals", "projects", "tasks", "tasklists", "milestones", "bugs", "timesheets", "users"].map((m) => `ZohoProjects.${m}.READ`),
  // Escrita (criar/alterar, sem excluir) nos modulos editaveis pelo VEOS
  ...["contacts", "settings", "estimates"].flatMap((m) => [`ZohoBooks.${m}.CREATE`, `ZohoBooks.${m}.UPDATE`]),
  "ZohoCRM.modules.CREATE", "ZohoCRM.modules.UPDATE", "ZohoProjects.tasks.CREATE", "ZohoProjects.tasks.UPDATE",
].join(",");

const CLIENT_ID = () => Deno.env.get("ZOHO_CLIENT_ID") ?? "";
const CLIENT_SECRET = () => Deno.env.get("ZOHO_CLIENT_SECRET") ?? "";
// So servidores oficiais do Zoho: impede que um retorno forjado mande o segredo para outro host.
const ACCOUNTS_RE = /^https:\/\/accounts\.zoho\.(com|eu|in|com\.au|jp|com\.cn|sa|ca|uk)$/;
const API_RE = /^https:\/\/www\.zohoapis\.(com|eu|in|com\.au|jp|com\.cn|sa|ca|uk)$/;
const PADRAO_ACCOUNTS = "https://accounts.zoho.com";
// Zoho Projects usa um host proprio: projectsapi.zoho.<dc> (mesmo data center do api_domain).
const projectsBase = (api: string) => api.replace("https://www.zohoapis.", "https://projectsapi.zoho.");

export const configurado = () => Boolean(CLIENT_ID() && CLIENT_SECRET());

export function urlAutorizacao(estado: string) {
  const q = new URLSearchParams({
    scope: ESCOPOS, client_id: CLIENT_ID(), response_type: "code", access_type: "offline",
    prompt: "consent", redirect_uri: RETORNO, state: estado,
  });
  return `${PADRAO_ACCOUNTS}/oauth/v2/auth?${q}`;
}

async function pedirToken(accounts: string, params: Record<string, string>) {
  if (!ACCOUNTS_RE.test(accounts)) throw new HttpError(400, "servidor de contas do Zoho desconhecido");
  const r = await fetch(`${accounts}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID(), client_secret: CLIENT_SECRET(), ...params }),
    signal: AbortSignal.timeout(15_000),
  });
  const t = await r.json().catch(() => ({}));
  if (!r.ok || t.error || !t.access_token) {
    console.error("zoho token", r.status, t.error ?? "sem access_token");
    throw new HttpError(502, `Zoho recusou a autorização${t.error ? ` (${t.error})` : ""}`);
  }
  return t as { access_token: string; refresh_token?: string; expires_in: number; api_domain?: string; scope?: string };
}

/** Retorno do OAuth: troca o code pelo refresh token e grava a conexao. */
export async function conectar(code: string, accounts: string, usuario: string) {
  const t = await pedirToken(accounts || PADRAO_ACCOUNTS, { grant_type: "authorization_code", code, redirect_uri: RETORNO });
  if (!t.refresh_token) throw new HttpError(502, "Zoho não devolveu refresh token (autorize de novo com consentimento)");
  const api = t.api_domain ?? "https://www.zohoapis.com";
  if (!API_RE.test(api)) throw new HttpError(502, "domínio de API do Zoho desconhecido");
  await servico("/rest/v1/integracoes", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({
      id: "zoho", refresh_token: t.refresh_token, access_token: t.access_token,
      expira_em: new Date(Date.now() + (t.expires_in - 120) * 1000).toISOString(),
      api_domain: api, accounts_server: accounts || PADRAO_ACCOUNTS, escopos: t.scope ?? ESCOPOS,
      conectado_por: usuario, conectado_em: new Date().toISOString(), atualizado_em: new Date().toISOString(),
    }),
  });
}

type Conexao = { refresh_token: string; access_token: string | null; expira_em: string | null; api_domain: string; accounts_server: string };

async function conexao(): Promise<Conexao> {
  const [c] = await servico("/rest/v1/integracoes?id=eq.zoho&select=refresh_token,access_token,expira_em,api_domain,accounts_server");
  if (!c) throw new HttpError(409, "Zoho não conectado. A direção conecta em Integrações.");
  return c;
}

let ultimaRenovacao = 0;
async function renovar(c: Conexao) {
  ultimaRenovacao = Date.now();
  const t = await pedirToken(c.accounts_server, { grant_type: "refresh_token", refresh_token: c.refresh_token });
  const expira = new Date(Date.now() + (t.expires_in - 120) * 1000).toISOString();
  await servico("/rest/v1/integracoes?id=eq.zoho", {
    method: "PATCH",
    body: JSON.stringify({ access_token: t.access_token, expira_em: expira, atualizado_em: new Date().toISOString() }),
  });
  return t.access_token;
}

/** GET autenticado na API do Zoho (renova o token quando preciso, uma nova tentativa em 401). */
export async function zohoGetBruto(caminho: string, params: Record<string, string | number | undefined> = {}, extras: Record<string, string> = {}, produto: "api" | "projects" = "api") {
  const c = await conexao();
  let token = c.access_token && c.expira_em && Date.parse(c.expira_em) > Date.now() ? c.access_token : await renovar(c);
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]));
  const base = produto === "projects" ? projectsBase(c.api_domain) : c.api_domain;
  const url = `${base}${caminho}${q.size ? `?${q}` : ""}`;
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const r = await fetch(url, { headers: { Authorization: `Zoho-oauthtoken ${token}`, ...extras }, signal: AbortSignal.timeout(25_000) });
    // 401 so renova se o token pode ter expirado e nao houve renovacao ha pouco (o Zoho limita
    // renovacoes; 401 por falta de permissao nao se resolve renovando).
    if (r.status === 401 && tentativa === 0 && Date.now() - ultimaRenovacao > 120_000) { token = await renovar(c); continue; }
    if (r.status === 204 || r.status === 304) return { status: r.status, dados: {} as Record<string, any> };
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error("zoho api", caminho, r.status, JSON.stringify(d).slice(0, 300));
      throw new HttpError(502, `Zoho respondeu ${r.status}${d?.message ? `: ${d.message}` : d?.code ? `: ${d.code}` : ""}`);
    }
    return { status: r.status, dados: d as Record<string, any> };
  }
  throw new HttpError(502, "Zoho recusou o acesso");
}

/** POST/PUT/PATCH autenticado (escrita). Nao repete em erro: escrita nunca e reenviada as cegas. */
export async function zohoEnviar(metodo: "POST" | "PUT" | "PATCH", caminho: string, params: Record<string, string> = {}, corpo: unknown = {}, produto: "api" | "projects" = "api") {
  const c = await conexao();
  const token = c.access_token && c.expira_em && Date.parse(c.expira_em) > Date.now() + 30_000 ? c.access_token : await renovar(c);
  const q = new URLSearchParams(params);
  const base = produto === "projects" ? projectsBase(c.api_domain) : c.api_domain;
  const r = await fetch(`${base}${caminho}${q.size ? `?${q}` : ""}`, {
    method: metodo, headers: { Authorization: `Zoho-oauthtoken ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(corpo), signal: AbortSignal.timeout(30_000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || (typeof d.code === "number" && d.code !== 0)) {
    console.error("zoho escrita", caminho, r.status, JSON.stringify(d).slice(0, 400));
    const det = d?.data?.[0];
    throw new HttpError(r.status === 401 ? 403 : 400, `Zoho recusou a gravação: ${d.message ?? det?.message ?? r.status}${det?.details?.api_name ? ` (${det.details.api_name})` : ""}${r.status === 401 ? ". Reconecte o Zoho em Integrações para liberar a escrita." : ""}`);
  }
  return d as Record<string, any>;
}

/** GET de arquivo (foto do item etc.): devolve os bytes e o tipo, ou null quando o Zoho nao tem o arquivo (404/204). */
export async function zohoArquivo(caminho: string, params: Record<string, string> = {}) {
  const c = await conexao();
  let token = c.access_token && c.expira_em && Date.parse(c.expira_em) > Date.now() ? c.access_token : await renovar(c);
  const q = new URLSearchParams(params);
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const r = await fetch(`${c.api_domain}${caminho}${q.size ? `?${q}` : ""}`, { headers: { Authorization: `Zoho-oauthtoken ${token}` }, signal: AbortSignal.timeout(25_000) });
    if (r.status === 401 && tentativa === 0 && Date.now() - ultimaRenovacao > 120_000) { token = await renovar(c); continue; }
    if (r.status === 404 || r.status === 204 || r.status === 400) return null; // 400: o Zoho nao tem o arquivo deste item
    const tipo = (r.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!r.ok || !tipo.startsWith("image/")) {
      console.error("zoho arquivo", caminho, r.status, tipo);
      if (r.ok) return null; // o Zoho respondeu JSON (ex.: item sem imagem)
      throw new HttpError(502, `Zoho respondeu ${r.status}`);
    }
    return { bytes: new Uint8Array(await r.arrayBuffer()), tipo };
  }
  throw new HttpError(502, "Zoho recusou o acesso");
}

export async function zohoGet(caminho: string, params: Record<string, string | number | undefined> = {}, produto: "api" | "projects" = "api") {
  return (await zohoGetBruto(caminho, params, {}, produto)).dados;
}

// ---------------------------------------------------------------- leituras de negocio
const reais = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v.toFixed(2) : null);
const dia = (d: Date) => d.toISOString().slice(0, 10);

/** Ultimo dia em que o Zoho Books e a fonte das vendas fechadas; a partir do dia seguinte, os orcamentos aceitos no VEOS. */
export const ULTIMO_DIA_ZOHO = "2026-12-23";
const PRIMEIRO_DIA_VEOS = "2026-12-24";

export type VendaFechada = { total: number; data: string; cliente: string; codigo: string | null; origem: "zoho" | "veos"; id: string };
/** Lista de vendas; `incompleto` diz que alguma fonte do VEOS falhou (a soma esta MENOR do que a real: nao use como se fosse completa). */
export type VendasFechadas = VendaFechada[] & { incompleto?: string[] };

/** Data AAAA-MM-DD no fuso de Sao Paulo de um instante ISO. */
const diaSP = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10);

/**
 * VENDAS FECHADAS de um periodo (mesmo criterio do RBT12, do painel e dos indicadores): orcamentos aceitos e faturados no
 * Zoho Books ate 23/12/2026 (espelho) + vendas do VEOS a partir de 24/12/2026, robos de teste fora:
 *   - orcamentos aceitos no VEOS (dia da decisao, versao vigente);
 *   - pedidos criados no VEOS sem orcamento do VEOS ("Fechar negociacao" e pedido de orcamento do Zoho datado depois do corte),
 *     pelo dia da criacao, fora os cancelados (varredura F7);
 *   - o orcamento do Zoho retomado no VEOS ("Zoho <numero>" na referencia) e aceito aqui conta so uma vez: pelo VEOS.
 * Fonte do VEOS que falhar nao vira "zero vendas" em silencio: a lista volta com `incompleto` (quem calcula imposto recusa).
 */
export async function vendasFechadas(de: string, ate = "9999-12-31"): Promise<VendasFechadas> {
  const ateZoho = ate < ULTIMO_DIA_ZOHO ? ate : ULTIMO_DIA_ZOHO;
  const deVeos = de > PRIMEIRO_DIA_VEOS ? de : PRIMEIRO_DIA_VEOS;
  const incompleto: string[] = [];
  const falhou = (fonte: string) => (e: unknown) => { console.error("vendas fechadas", fonte, e); incompleto.push(fonte); return []; };
  const testes = await idsTeste();
  const semRobo = testes.length ? `&criado_por=not.in.(${testes.join(",")})` : "";
  const inicioVeos = encodeURIComponent(`${PRIMEIRO_DIA_VEOS}T03:00:00Z`); // 24/12 00:00 em Sao Paulo
  const [zoho, aceitos, pedidos, ligados] = await Promise.all([
    de <= ateZoho
      ? servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false&dados->>status=in.(accepted,invoiced)&dados->>date=gte.${de}&dados->>date=lte.${ateZoho}&select=zoho_id,numero:dados->>estimate_number,total:dados->>total,data:dados->>date,cliente:dados->>customer_id,codigo:dados->>contact_number&limit=10000`)
      : [],
    // todos os aceitos desde o corte (tambem para saber quais orcamentos do Zoho foram retomados e aceitos aqui)
    servico(`/rest/v1/comercial_orcamentos?estado=eq.aceito&decidido_em=gte.${inicioVeos}${semRobo}&select=id,numero,valor_total,decidido_em,cliente_zoho_id,cliente_nome,referencia,pedido_id&limit=10000`).catch(falhou("orçamentos aceitos do VEOS")),
    deVeos <= ate
      ? servico(`/rest/v1/pedidos?criado_em=gte.${inicioVeos}&estado=neq.cancelado${semRobo}&select=id,numero,valor_total,criado_em,cliente_zoho_id,cliente_nome,orcamento_zoho_id&limit=10000`).catch(falhou("pedidos do VEOS"))
      : [],
    servico("/rest/v1/comercial_orcamentos?pedido_id=not.is.null&select=pedido_id&limit=20000").catch(falhou("pedidos ligados a orçamento do VEOS")),
  ]);
  // retomado do Zoho e aceito no VEOS: conta pelo VEOS (nao duas vezes)
  const retomados = new Set(aceitos.map((o: { referencia: string | null }) => /^Zoho\s+(.+)$/.exec(String(o.referencia ?? ""))?.[1]?.trim()).filter(Boolean));
  const vendas: VendasFechadas = zoho.filter((z: Record<string, string>) => !retomados.has(String(z.numero ?? "")))
    .map((z: Record<string, string>) => ({ id: z.zoho_id, total: Number(z.total) || 0, data: z.data, cliente: String(z.cliente ?? ""), codigo: z.codigo || null, origem: "zoho" as const }));
  for (const o of aceitos) {
    const data = diaSP(o.decidido_em);
    if (data < deVeos || data > ate) continue;
    vendas.push({ id: o.id, total: Number(o.valor_total) || 0, data, cliente: String(o.cliente_zoho_id || o.cliente_nome || ""), codigo: null, origem: "veos" });
  }
  // pedidos sem orcamento do VEOS; o de orcamento do Zoho so quando o orcamento e de depois do corte (antes, ja conta pelo Zoho)
  const doOrcamento = new Set(ligados.map((x: { pedido_id: string }) => x.pedido_id));
  const candidatos = pedidos.filter((p: { id: string }) => !doOrcamento.has(p.id));
  const zids = [...new Set(candidatos.map((p: { orcamento_zoho_id: string | null }) => p.orcamento_zoho_id).filter(Boolean))] as string[];
  const datasZoho = zids.length
    ? new Map((await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&zoho_id=in.(${zids.map((x) => `"${x.replace(/"/g, "")}"`).join(",")})&select=zoho_id,data:dados->>date`)
      .catch(falhou("datas dos orçamentos do Zoho dos pedidos"))).map((z: { zoho_id: string; data: string | null }) => [z.zoho_id, z.data]))
    : new Map();
  for (const p of candidatos) {
    if (p.orcamento_zoho_id) {
      const dz = datasZoho.get(p.orcamento_zoho_id);
      if (dz === undefined || (dz && dz <= ULTIMO_DIA_ZOHO)) continue; // sem a data ou do Zoho antes do corte: ja contado pelo Zoho
    }
    const data = diaSP(p.criado_em);
    if (data < deVeos || data > ate) continue;
    vendas.push({ id: p.id, total: Number(p.valor_total) || 0, data, cliente: String(p.cliente_zoho_id || p.cliente_nome || ""), codigo: null, origem: "veos" });
  }
  if (incompleto.length) vendas.incompleto = incompleto;
  return vendas;
}

/** RBT12 e aliquotas informados pelo contador no Formulario do CFO (secao impostos), quando existem. */
async function informadoNoFormulario(): Promise<number | null> {
  const linhas = await servico("/rest/v1/rpc/formulario_vigente", { method: "POST", body: JSON.stringify({ p_formulario: "cfo" }) }).catch(() => null);
  const respostas: Record<string, unknown> = {};
  for (const l of linhas ?? []) respostas[l.secao] = { dados: l.dados };
  const v = Number((parametros(respostas) as { rbt12?: unknown }).rbt12);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/**
 * Base da faixa do Simples (RBT12): faturamento dos 12 meses anteriores ao mes. Se o contador informou o RBT12 da guia do
 * DAS no Formulario do CFO, ele vale (prioridade); senao, a soma das VENDAS FECHADAS (Zoho ate 23/12 + VEOS depois, ver
 * vendasFechadas). Devolve tambem o ano corrente e, quando informado, o calculado para comparar.
 */
export async function rbt12(hoje = new Date()) {
  const ini = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 12, 1));
  const fim = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), 0));
  const anoIni = `${hoje.getUTCFullYear()}-01-01`;
  const [lista, informado] = await Promise.all([vendasFechadas(dia(ini) < anoIni ? dia(ini) : anoIni), informadoNoFormulario()]);
  // soma incompleta deixaria o RBT12 (e a aliquota simulada) menor e a margem inflada: sem o valor do contador, recusa.
  // Quem chama cai no caminho seguro (parametrosPolitica: alcada exige a direcao; caixa: imposto como LACUNA).
  if (lista.incompleto?.length && informado === null) throw new Error(`RBT12 indisponível: falhou a leitura de ${lista.incompleto.join(", ")}`);
  const soma = (f: (d: string) => boolean) => lista.filter((x) => f(x.data)).reduce((a: bigint, x) => a + BigInt(Math.round(x.total * 100)), 0n);
  const fmt = (c: bigint) => `${c / 100n}.${String(c % 100n).padStart(2, "0")}`;
  const noPeriodo = lista.filter((x) => x.data >= dia(ini) && x.data <= dia(fim));
  const calculado = fmt(soma((d) => d >= dia(ini) && d <= dia(fim)));
  const doVeos = noPeriodo.filter((x) => x.origem === "veos").length;
  const fonteCalculo = `Vendas fechadas: orçamentos aceitos e faturados no Zoho Books até ${ULTIMO_DIA_ZOHO.split("-").reverse().join("/")}` +
    ` + vendas do VEOS depois disso (orçamentos aceitos e pedidos sem orçamento do VEOS: ${doVeos} no período), sem os robôs de teste`;
  return {
    valor: informado !== null ? informado.toFixed(2) : calculado, faturas: noPeriodo.length, quantidade: noPeriodo.length,
    inicio: dia(ini), fim: dia(fim), ano_valor: fmt(soma((d) => d >= anoIni)), ano: hoje.getUTCFullYear(),
    origem: informado !== null ? "informado" : "calculado", calculado, vendas_veos: doVeos,
    fonte: informado !== null ? "Informado no Formulário do CFO (RBT12 da guia do DAS, dado pelo contador)" : fonteCalculo, completo: !lista.incompleto?.length,
  };
}

const STATUS_ORC = new Set(["draft", "sent", "accepted", "declined", "expired", "invoiced"]);

export async function orcamentos(busca: string, status: string) {
  const d = await zohoGet("/books/v3/estimates", {
    organization_id: ORG_BOOKS, per_page: 50, sort_column: "date", sort_order: "D",
    search_text: busca.slice(0, 60), filter_by: STATUS_ORC.has(status) ? `Status.${status[0].toUpperCase()}${status.slice(1)}` : undefined,
  });
  return (d.estimates ?? []).map((e: Record<string, unknown>) => ({
    id: String(e.estimate_id), numero: e.estimate_number, cliente: e.customer_name, data: e.date,
    total: reais(e.total), status: e.status, referencia: e.reference_number || null,
  }));
}

/** Orcamento com itens e custo de compra (purchase_rate do cadastro do item). */
export async function orcamento(id: string) {
  if (!/^\d{5,25}$/.test(id)) throw new HttpError(400, "orçamento inválido");
  const { estimate: e } = await zohoGet(`/books/v3/estimates/${id}`, { organization_id: ORG_BOOKS });
  const ids = [...new Set((e.line_items ?? []).map((l: Record<string, unknown>) => l.item_id).filter(Boolean))].slice(0, 60) as string[];
  const custos = new Map<string, number | null>();
  for (let i = 0; i < ids.length; i += 6) {
    await Promise.all(ids.slice(i, i + 6).map(async (itemId) => {
      try {
        const { item } = await zohoGet(`/books/v3/items/${itemId}`, { organization_id: ORG_BOOKS });
        custos.set(itemId, typeof item?.purchase_rate === "number" && item.purchase_rate > 0 ? item.purchase_rate : null);
      } catch { custos.set(itemId, null); }
    }));
  }
  const itens = (e.line_items ?? []).map((l: Record<string, unknown>) => {
    const custo = l.item_id ? custos.get(String(l.item_id)) ?? null : null;
    return {
      item_id: l.item_id ? String(l.item_id) : null, nome: l.name || l.description || "Item", quantidade: String(l.quantity ?? "1"),
      tipo: l.product_type === "service" ? "servico" : "produto",
      venda_unit: reais(l.rate), venda_total: reais(l.item_total), custo_unit: reais(custo),
    };
  });
  return {
    id: String(e.estimate_id), numero: e.estimate_number, cliente: e.customer_name, cliente_id: e.customer_id ? String(e.customer_id) : null, data: e.date, status: e.status,
    subtotal: reais(e.sub_total), total: reais(e.total), itens,
    sem_custo: itens.filter((i: { custo_unit: string | null }) => i.custo_unit === null).length,
    fonte: "Zoho Books · orçamento e cadastro de itens (preço de compra)",
  };
}

/** Etapas reais do funil (campo Stage de Deals no Zoho CRM). Nunca inventadas. */
export async function etapasCrm() {
  const d = await zohoGet("/crm/v7/settings/fields", { module: "Deals" });
  const stage = (d.fields ?? []).find((f: Record<string, unknown>) => f.api_name === "Stage");
  if (!stage) throw new HttpError(502, "campo Stage não encontrado no Zoho CRM");
  return (stage.pick_list_values ?? []).map((p: Record<string, unknown>) => ({ valor: p.actual_value, nome: p.display_value, probabilidade: p.probability ?? null, tipo: p.forecast_type ?? null }));
}

/** Projetos do Zoho Projects (portal da VOICE). */
export async function projetosZoho() {
  const d = await zohoGet(`/api/v3/portal/${PORTAL_PROJECTS}/projects`, { per_page: 100 }, "projects");
  const lista = Array.isArray(d) ? d : d.projects ?? [];
  return lista.map((p: Record<string, unknown>) => ({ id: String(p.id), nome: p.name, status: (p.status as Record<string, unknown>)?.name ?? p.status ?? null }));
}

/**
 * Diagnostico da integracao: chama cada produto e devolve so ok/erro e contagens da 1a pagina
 * (nenhum valor, nome ou dado de cliente). Usado pela funcao "saude".
 */
export async function diagnostico() {
  const passo = async (nome: string, fn: () => Promise<number>) => {
    try { return [nome, { ok: true, itens: await fn() }] as const; } catch (e) { return [nome, { ok: false, erro: e instanceof Error ? e.message.slice(0, 160) : "falha" }] as const; }
  };
  const conta = (d: Record<string, unknown>, k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[]).length : 0);
  const r = await Promise.all([
    passo("books_faturas", async () => conta(await zohoGet("/books/v3/invoices", { organization_id: ORG_BOOKS, per_page: 200 }), "invoices")),
    passo("books_orcamentos", async () => conta(await zohoGet("/books/v3/estimates", { organization_id: ORG_BOOKS, per_page: 200 }), "estimates")),
    passo("books_itens", async () => conta(await zohoGet("/books/v3/items", { organization_id: ORG_BOOKS, per_page: 200 }), "items")),
    passo("crm_etapas", async () => (await etapasCrm()).length),
    passo("crm_negocios", async () => conta(await zohoGet("/crm/v7/Deals", { fields: "id", per_page: 200 }), "data")),
    passo("projects_projetos", async () => (await projetosZoho()).length),
  ]);
  return Object.fromEntries(r);
}
