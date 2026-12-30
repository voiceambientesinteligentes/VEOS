// ANUNCIOS NA META (30/12/2026): ver, criar, pausar, ligar e mudar o valor das campanhas da VOICE pela API de Marketing.
// Usa a mesma chave de Integracoes (usuario do sistema). Regras de dinheiro: tudo NASCE PAUSADO e com data para acabar;
// ligar e mudar o valor exigem a confirmacao do dono (conferida na rota).
// deno-lint-ignore-file no-explicit-any
import { HttpError } from "./banco.ts";
import { lerIntegracao } from "./integracoes.ts";
import { credencialMeta, graph, GRAPH } from "./meta.ts";

export const TETO_DIA = 500; // reais por dia
export const TETO_DIAS = 90;
export const OBJETIVOS = ["perfil", "site", "engajamento"] as const;
export const PERIODOS = ["maximum", "last_7d", "last_30d", "last_90d", "this_month", "this_year"] as const;
const PREFIXO = "VEOS · "; // campanhas criadas aqui: ligar a campanha liga tambem o conjunto e o anuncio

async function abrir() {
  const c = await credencialMeta();
  const permissoes: string[] = (await lerIntegracao("meta"))?.dados?.permissoes ?? [];
  if (!permissoes.includes("ads_management")) throw new HttpError(409, "a chave da Meta guardada não tem a permissão de anúncios: gere a chave nova e use Integrações → Trocar as chaves");
  const ler = (rota: string, params: Record<string, string> = {}) => graph(c.token, "GET", rota, params, c.prova);
  const gravar = (rota: string, params: Record<string, any>) =>
    graph(c.token, "POST", rota, Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === "object" ? JSON.stringify(v) : String(v)])), c.prova);
  const campos = "id,account_id,name,currency,account_status,amount_spent,spend_cap,balance";
  let contas: any[] = (await ler(`/${c.usuario}/assigned_ad_accounts`, { fields: campos }).catch(() => null))?.data ?? [];
  if (!contas.length) contas = (await ler("/me/adaccounts", { fields: campos }))?.data ?? [];
  if (!contas.length) throw new HttpError(409, "a chave não enxerga nenhuma conta de anúncios: atribua a conta ao usuário do sistema Integracao VEOS");
  return { ...c, conta: contas[0], act: `/act_${contas[0].account_id}`, ler, gravar };
}
type Meta = Awaited<ReturnType<typeof abrir>>;

const reais = (centavos: unknown) => (centavos === undefined || centavos === null || centavos === "" ? null : Number(centavos) / 100);

export async function listarAnuncios(periodo: string) {
  const m = await abrir();
  const p = (PERIODOS as readonly string[]).includes(periodo) ? periodo : "last_30d";
  const r = await m.ler(`${m.act}/campaigns`, {
    fields: `id,name,objective,status,effective_status,daily_budget,lifetime_budget,created_time,adsets{id,name,status,effective_status,daily_budget,end_time},insights.date_preset(${p}){spend,impressions,reach,clicks,actions}`,
    limit: "50",
  });
  return {
    conta: { id: m.conta.account_id, nome: m.conta.name, moeda: m.conta.currency, ativa: Number(m.conta.account_status) === 1, gasto_total: reais(m.conta.amount_spent), limite: reais(m.conta.spend_cap) },
    periodo: p,
    campanhas: (r?.data ?? []).map((k: any) => {
      const i = k.insights?.data?.[0];
      return {
        id: k.id, nome: k.name, objetivo: k.objective, situacao: k.status, situacao_real: k.effective_status,
        valor_dia: reais(k.daily_budget ?? k.adsets?.data?.[0]?.daily_budget), termina: k.adsets?.data?.[0]?.end_time ?? null,
        resultado: i ? { gasto: Number(i.spend ?? 0), impressoes: Number(i.impressions ?? 0), alcance: Number(i.reach ?? 0), cliques: Number(i.clicks ?? 0),
          acoes: Object.fromEntries((i.actions ?? []).map((a: any) => [a.action_type, Number(a.value)])) } : null,
      };
    }),
  };
}

async function perfil(m: Meta) {
  const ig = m.instagram?.[0]?.id;
  if (!ig) throw new HttpError(409, "o Instagram não está ligado: veja Integrações");
  return String(ig);
}

export async function publicacoes() {
  const m = await abrir();
  const r = await m.ler(`/${await perfil(m)}/media`, { fields: "id,caption,media_type,permalink,timestamp,like_count,comments_count", limit: "20" });
  return { publicacoes: (r?.data ?? []).map((x: any) => ({ id: x.id, legenda: String(x.caption ?? "").slice(0, 160), tipo: x.media_type, link: x.permalink, data: x.timestamp, curtidas: x.like_count ?? null, comentarios: x.comments_count ?? null })) };
}

export type Pedido = { publicacao_id: string; nome: string; objetivo: string; valor_dia: number; dias: number; idade_min: number; idade_max: number; cidades: string[]; interesses: string[]; site?: string };

async function publico(m: Meta, e: Pedido) {
  const achar = async (params: Record<string, string>, nome: string) => {
    const [x] = (await m.ler("/search", { ...params, q: nome, limit: "1" }))?.data ?? [];
    if (!x) throw new HttpError(400, `a Meta não achou "${nome}" para o público`);
    return x;
  };
  const cidades = [], interesses = [];
  for (const n of e.cidades) { const x = await achar({ type: "adgeolocation", location_types: '["city"]', country_code: "BR" }, n); cidades.push({ key: x.key, nome: `${x.name} (${x.region})`, radius: 25, distance_unit: "kilometer" }); }
  for (const n of e.interesses) { const x = await achar({ type: "adinterest" }, n); interesses.push({ id: x.id, name: x.name }); }
  return {
    escolhido: { cidades: cidades.length ? cidades.map((c) => c.nome) : ["Brasil"], interesses: interesses.map((i) => i.name), idade: `${e.idade_min} a ${e.idade_max}` },
    targeting: {
      geo_locations: cidades.length ? { cities: cidades.map(({ nome: _nome, ...c }) => c) } : { countries: ["BR"] },
      age_min: e.idade_min, age_max: e.idade_max,
      ...(interesses.length ? { flexible_spec: [{ interests: interesses }] } : {}),
      targeting_automation: { advantage_audience: 0 },
    },
  };
}

/** Cria campanha, conjunto, criativo e anuncio de uma publicacao do Instagram, tudo PAUSADO. Falhou no meio: apaga a campanha. */
export async function criarAnuncio(e: Pedido) {
  const m = await abrir();
  const ig = await perfil(m);
  const pagina = (await m.ler(`/${m.usuario}/assigned_pages`, { fields: "id" }).catch(() => null))?.data?.[0]?.id
    ?? (await m.ler("/me/accounts", { fields: "id" }))?.data?.[0]?.id;
  if (!pagina) throw new HttpError(409, "a chave não enxerga a página da VOICE: atribua a página ao usuário do sistema");
  const alvo = await publico(m, e);
  const porObjetivo: Record<string, any> = {
    perfil: { campanha: "OUTCOME_TRAFFIC", conjunto: { destination_type: "INSTAGRAM_PROFILE", optimization_goal: "VISIT_INSTAGRAM_PROFILE" } },
    site: { campanha: "OUTCOME_TRAFFIC", conjunto: { destination_type: "WEBSITE", optimization_goal: "LINK_CLICKS" } },
    engajamento: { campanha: "OUTCOME_ENGAGEMENT", conjunto: { destination_type: "ON_POST", optimization_goal: "POST_ENGAGEMENT" } },
  };
  const o = porObjetivo[e.objetivo];
  const nome = `${PREFIXO}${e.nome}`.slice(0, 200);
  const campanha = (await m.gravar(`${m.act}/campaigns`, { name: nome, objective: o.campanha, status: "PAUSED", special_ad_categories: [], is_adset_budget_sharing_enabled: false })).id;
  let etapa = "conjunto";
  try {
    const conjunto = (await m.gravar(`${m.act}/adsets`, {
      name: nome, campaign_id: campanha, status: "PAUSED", daily_budget: Math.round(e.valor_dia * 100), billing_event: "IMPRESSIONS", bid_strategy: "LOWEST_COST_WITHOUT_CAP",
      end_time: Math.floor(Date.now() / 1000) + e.dias * 86_400, targeting: alvo.targeting, ...o.conjunto,
    })).id;
    etapa = "criativo (a publicação)";
    const criativo = (await m.gravar(`${m.act}/adcreatives`, {
      name: nome, object_id: pagina, instagram_user_id: ig, source_instagram_media_id: e.publicacao_id,
      ...(e.objetivo === "site" ? { call_to_action: { type: "LEARN_MORE", value: { link: e.site } } } : {}),
      // Visita ao perfil so aceita o botao "Ver perfil"
      ...(e.objetivo === "perfil" ? { call_to_action: { type: "VIEW_INSTAGRAM_PROFILE", value: { link: `https://www.instagram.com/${(await m.ler(`/${ig}`, { fields: "username" })).username}/` } } } : {}),
    })).id;
    etapa = "anúncio";
    const anuncio = (await m.gravar(`${m.act}/ads`, { name: nome, adset_id: conjunto, creative: { creative_id: criativo }, status: "PAUSED" })).id;
    return { campanha_id: campanha, conjunto_id: conjunto, anuncio_id: anuncio, nome, situacao: "PAUSADO", valor_dia: e.valor_dia, dias: e.dias, gasto_maximo: e.valor_dia * e.dias, publico: alvo.escolhido,
      aviso: "Criado PAUSADO: nada é gasto até o dono mandar ligar." };
  } catch (x) {
    const apagou = await graph(m.token, "DELETE", `/${campanha}`, {}, m.prova).then(() => true).catch(() => false);
    throw new HttpError(400, `falhou no ${etapa}: ${(x as Error).message}. ${apagou ? "A campanha incompleta foi apagada." : "Ficou uma campanha pausada e incompleta na conta."}`);
  }
}

/** A campanha tem de ser da conta da VOICE; devolve o que precisa para mexer nela. */
async function campanhaDaConta(m: Meta, id: string) {
  const k = await m.ler(`/${id}`, { fields: "account_id,name,status,daily_budget,adsets{id,status,daily_budget,end_time,ads{id}}" });
  if (String(k.account_id) !== String(m.conta.account_id)) throw new HttpError(404, "essa campanha não é da conta de anúncios da VOICE");
  return k;
}

export async function mudarSituacao(id: string, ligar: boolean) {
  const m = await abrir();
  const k = await campanhaDaConta(m, id);
  if (ligar && String(k.name).startsWith(PREFIXO)) {
    for (const s of k.adsets?.data ?? []) {
      if (s.end_time && Date.parse(s.end_time) < Date.now()) throw new HttpError(409, "o prazo desse anúncio já acabou: crie outro");
      // campanha de verba total que ainda nao gastou nada: o prazo passa a contar de quando e ligada, nao de quando foi criada
      if (s.end_time && !(await m.ler(`/${id}/insights`, { fields: "spend", date_preset: "maximum" }))?.data?.length) {
        const c = await m.ler(`/${s.id}`, { fields: "created_time,end_time,lifetime_budget,daily_budget" });
        const duracao = Date.parse(c.end_time) - Date.parse(c.created_time);
        if (!Number(c.daily_budget) && duracao > 0) await m.gravar(`/${s.id}`, { end_time: Math.floor((Date.now() + duracao) / 1000) });
      }
      for (const a of s.ads?.data ?? []) await m.gravar(`/${a.id}`, { status: "ACTIVE" });
      await m.gravar(`/${s.id}`, { status: "ACTIVE" });
    }
  }
  await m.gravar(`/${id}`, { status: ligar ? "ACTIVE" : "PAUSED" });
  return { campanha_id: id, nome: k.name, situacao: ligar ? "LIGADA" : "PAUSADA" };
}

export async function mudarValor(id: string, valorDia: number) {
  const m = await abrir();
  const k = await campanhaDaConta(m, id);
  const centavos = Math.round(valorDia * 100);
  const conjuntos = (k.adsets?.data ?? []).filter((s: any) => s.daily_budget);
  if (k.daily_budget) await m.gravar(`/${id}`, { daily_budget: centavos });
  else if (conjuntos.length === 1) await m.gravar(`/${conjuntos[0].id}`, { daily_budget: centavos });
  else throw new HttpError(409, "essa campanha não tem um valor por dia único: mude no Gerenciador de Anúncios");
  return { campanha_id: id, nome: k.name, valor_dia: valorDia };
}

// CAMPANHA DE VIDEOS DO COMPUTADOR (30/12/2026): o programa scripts/meta/campanha-videos.mjs manda cada video em pedacos
// e monta uma campanha com verba total (a Meta escolhe o que mostrar) e um conjunto por destino. Tudo PAUSADO.

export async function interesses(q: string) {
  const m = await abrir();
  const r = await m.ler("/search", { type: "adinterest", q, locale: "pt_BR", limit: "8" });
  return { interesses: (r?.data ?? []).map((x: any) => ({ id: x.id, nome: x.name, publico: x.audience_size_upper_bound ?? null, tema: x.topic ?? null })) };
}

export async function iniciarVideo(tamanho: number) {
  const m = await abrir();
  return await m.gravar(`${m.act}/advideos`, { upload_phase: "start", file_size: tamanho });
}

export async function parteVideo(sessao: string, inicio: string, dados: string) {
  const m = await abrir();
  const f = new FormData();
  f.set("upload_phase", "transfer");
  f.set("upload_session_id", sessao);
  f.set("start_offset", inicio);
  f.set("appsecret_proof", m.prova);
  f.set("video_file_chunk", new Blob([Uint8Array.from(atob(dados), (c) => c.charCodeAt(0))]), "parte.mp4");
  const r = await fetch(`${GRAPH}${m.act}/advideos`, { method: "POST", headers: { Authorization: `Bearer ${m.token}` }, body: f, signal: AbortSignal.timeout(90_000) });
  const d = await r.json().catch(() => null);
  if (!r.ok || d?.error) throw new HttpError(400, `a Meta recusou o pedaço do vídeo: ${String(d?.error?.error_user_msg ?? d?.error?.message ?? r.status).slice(0, 220)}`);
  return d;
}

export async function fimVideo(sessao: string, titulo: string) {
  const m = await abrir();
  return await m.gravar(`${m.act}/advideos`, { upload_phase: "finish", upload_session_id: sessao, title: titulo });
}

async function paginaDe(m: Meta) {
  const id = (await m.ler(`/${m.usuario}/assigned_pages`, { fields: "id" }).catch(() => null))?.data?.[0]?.id
    ?? (await m.ler("/me/accounts", { fields: "id" }))?.data?.[0]?.id;
  if (!id) throw new HttpError(409, "a chave não enxerga a página da VOICE");
  return String(id);
}

export type Teste = { nome: string; verba_total: number; dias: number; idade_min: number; idade_max: number; cidades: string[]; interesses: string[]; destinos: { nome: string; tipo: "whatsapp" | "site" }[] };

export async function campanhaTeste(e: Teste) {
  const m = await abrir();
  const pagina = await paginaDe(m);
  const alvo = await publico(m, e as unknown as Pedido);
  const nome = `${PREFIXO}${e.nome}`.slice(0, 200);
  const campanha = (await m.gravar(`${m.act}/campaigns`, { name: nome, objective: "OUTCOME_TRAFFIC", status: "PAUSED", special_ad_categories: [],
    lifetime_budget: Math.round(e.verba_total * 100), bid_strategy: "LOWEST_COST_WITHOUT_CAP" })).id;
  try {
    const conjuntos = [];
    for (const d of e.destinos) {
      const id = (await m.gravar(`${m.act}/adsets`, { name: `${nome} · ${d.nome}`.slice(0, 200), campaign_id: campanha, status: "PAUSED", billing_event: "IMPRESSIONS",
        optimization_goal: "LINK_CLICKS", destination_type: d.tipo === "whatsapp" ? "WHATSAPP" : "WEBSITE", ...(d.tipo === "whatsapp" ? { promoted_object: { page_id: pagina } } : {}),
        end_time: Math.floor(Date.now() / 1000) + e.dias * 86_400, targeting: alvo.targeting })).id;
      conjuntos.push({ id, nome: d.nome, tipo: d.tipo });
    }
    return { campanha_id: campanha, nome, conjuntos, publico: alvo.escolhido, verba_total: e.verba_total };
  } catch (x) {
    await graph(m.token, "DELETE", `/${campanha}`, {}, m.prova).catch(() => {});
    throw x;
  }
}

export type AnuncioVideo = { conjunto_id: string; video_id: string; nome: string; tipo: "whatsapp" | "site"; link: string; texto: string; titulo: string };

export async function anuncioVideo(e: AnuncioVideo) {
  const m = await abrir();
  const video = await m.ler(`/${e.video_id}`, { fields: "status,picture" });
  if (video?.status?.video_status !== "ready") return { pronto: false, situacao: video?.status?.video_status ?? "?" };
  const nome = `${PREFIXO}${e.nome}`.slice(0, 200);
  const botao = e.tipo === "whatsapp"
    ? { type: "WHATSAPP_MESSAGE", value: { app_destination: "WHATSAPP" } }
    : { type: "BOOK_TRAVEL", value: { link: `${e.link}?utm_source=meta&utm_content=${encodeURIComponent(e.nome)}` } }; // "Reservar agora"
  const criativo = (await m.gravar(`${m.act}/adcreatives`, { name: nome, object_story_spec: { page_id: await paginaDe(m), instagram_user_id: await perfil(m),
    video_data: { video_id: e.video_id, image_url: video.picture, message: e.texto, title: e.titulo, call_to_action: botao } } })).id;
  const anuncio = (await m.gravar(`${m.act}/ads`, { name: nome, adset_id: e.conjunto_id, creative: { creative_id: criativo }, status: "PAUSED" })).id;
  return { pronto: true, anuncio_id: anuncio };
}
