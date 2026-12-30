// META (Instagram e WhatsApp): conecta o app da VOICE, cadastra o webhook e guarda os avisos. A chave secreta do app, o
// token e o segredo de verificacao ficam CIFRADOS em integracoes_segredos ('meta'); nada disso volta ao navegador.
// deno-lint-ignore-file no-explicit-any
import { HttpError, servico, URL_BASE } from "./banco.ts";
import { segredoAleatorio } from "./cifra.ts";
import { apagarIntegracao, gravarIntegracao, lerIntegracao } from "./integracoes.ts";
import { receberNasConversas } from "./conversas.ts";
import { CAMPOS_META, eventosDaMeta, hmacHex, identidadeDoEvento, VERSAO_GRAPH } from "./dominio/meta.js";

export const GRAPH = `https://graph.facebook.com/${VERSAO_GRAPH}`;
export const URL_WEBHOOK_META = `${URL_BASE}/functions/v1/meta`;

/** Chama a API da Meta. O token vai no cabecalho (nunca na URL) e nunca entra no log. */
export async function graph(token: string, metodo: string, rota: string, params: Record<string, any> = {}, prova?: string, emJson = false): Promise<any> {
  const p = new URLSearchParams(emJson ? {} : params);
  if (prova) p.set("appsecret_proof", prova);
  const get = metodo === "GET";
  let r: Response;
  try {
    r = await fetch(`${GRAPH}${rota}${(get || emJson) && p.size ? `?${p}` : ""}`, {
      method: metodo, headers: { Authorization: `Bearer ${token}`, ...(emJson ? { "Content-Type": "application/json" } : {}) }, body: get ? undefined : emJson ? JSON.stringify(params) : p, signal: AbortSignal.timeout(25_000),
    });
  } catch (e) {
    throw new HttpError(504, `a Meta não respondeu (${(e as Error).name}); tente de novo em instantes`);
  }
  const d = await r.json().catch(() => null);
  if (!r.ok || d?.error) {
    console.error("meta", metodo, rota.split("?")[0], r.status, d?.error?.code, d?.error?.error_subcode);
    const detalhe = String(d?.error?.error_user_msg ?? d?.error?.error_data?.details ?? d?.error?.message ?? `erro ${r.status}`).slice(0, 220);
    throw Object.assign(new HttpError(r.status >= 500 ? 504 : 400, `a Meta recusou: ${detalhe}`), { codigo: d?.error?.code, detalhe });
  }
  return d;
}

export type Credencial = { token: string; prova: string; usuario: string; whatsapp: any[]; instagram: any[]; assinar: (token: string) => Promise<string> };
/** O que as conversas precisam para falar com a Meta. */
export async function credencialMeta(): Promise<Credencial> {
  const d = (await lerIntegracao("meta"))?.dados;
  if (!d?.token || !d?.segredo) throw new HttpError(409, "o WhatsApp e o Instagram não estão ligados: veja Integrações");
  return { token: d.token, prova: await hmacHex(d.segredo, d.token), usuario: d.usuario_meta ?? "me", whatsapp: d.whatsapp ?? [], instagram: d.instagram ?? [], assinar: (t) => hmacHex(d.segredo, t) };
}

/** Confere as chaves, cadastra o webhook e liga as contas de WhatsApp e do Instagram que o token enxerga. */
export async function conectarMeta(e: { app_id: string; segredo: string; token: string; whatsapp_id?: string; instagram_id?: string }, usuario: string | null) {
  const tokenApp = `${e.app_id}|${e.segredo}`;
  const prova = await hmacHex(e.segredo, e.token);
  const info = (await graph(tokenApp, "POST", "/debug_token", { input_token: e.token, method: "get" }))?.data;
  if (!info?.is_valid) throw new HttpError(400, "o token não vale mais: gere outro na Meta");
  if (String(info.app_id) !== e.app_id) throw new HttpError(400, "esse token é de outro app: gere o token escolhendo o app VOICE Automacao");
  const permissoes: string[] = info.scopes ?? [];

  // a Meta confere o endereco na hora do cadastro: o segredo de verificacao precisa estar gravado antes
  const atual = await lerIntegracao("meta", { semCache: true });
  const verificacao = atual?.dados?.verificacao ?? segredoAleatorio(32);
  const dados = { app_id: e.app_id, segredo: e.segredo, token: e.token, verificacao };
  await gravarIntegracao("meta", dados, { situacao: "aguardando", usuario });

  const avisos: string[] = [];
  const tentar = async <T>(oque: string, f: () => Promise<T>): Promise<T | null> => {
    try { return await f(); } catch (x) { avisos.push(`${oque}: ${(x as Error).message}`); return null; }
  };
  for (const [objeto, campos] of Object.entries(CAMPOS_META)) {
    await tentar(objeto === "instagram" ? "webhook do Instagram" : "webhook do WhatsApp", () =>
      graph(tokenApp, "POST", `/${e.app_id}/subscriptions`, { object: objeto, callback_url: URL_WEBHOOK_META, verify_token: verificacao, fields: (campos as string[]).join(",") }));
  }

  // contas que o token enxerga, na ordem: informadas na tela, escolhidas no proprio token, atribuidas ao usuario do
  // sistema e as da empresa. Token que vale para todas as contas vem SEM target_ids (documentacao do debug_token).
  const doToken = (prefixo: string) => (info.granular_scopes ?? []).filter((g: any) => String(g.scope).startsWith(prefixo)).flatMap((g: any) => g.target_ids ?? []).map(String);
  const contasWa = new Set<string>(e.whatsapp_id ? [e.whatsapp_id] : doToken("whatsapp_business"));
  const contasIg = new Set<string>(e.instagram_id ? [e.instagram_id] : doToken("instagram_"));
  const falhas: string[] = []; // so aparecem se a conta nao for achada por nenhum caminho
  const listar = async (rota: string, fields: string): Promise<any[]> => {
    try { return (await graph(e.token, "GET", rota, { fields }, prova))?.data ?? []; } catch (x) { falhas.push(`${rota.split("/").pop()}: ${(x as Error).message}`); return []; }
  };
  const eu = /^\d+$/.test(String(info.user_id ?? "")) ? String(info.user_id) : "me";
  if (!contasWa.size) for (const x of await listar(`/${eu}/assigned_whatsapp_business_accounts`, "id")) contasWa.add(String(x.id));
  for (const rota of [`/${eu}/assigned_pages`, "/me/accounts"]) {
    if (!contasIg.size) for (const x of await listar(rota, "instagram_business_account")) if (x?.instagram_business_account?.id) contasIg.add(String(x.instagram_business_account.id));
  }
  if ((!contasWa.size || !contasIg.size) && permissoes.includes("business_management")) {
    for (const emp of (await listar("/me/businesses", "id")).slice(0, 5)) {
      if (!contasWa.size) for (const x of await listar(`/${emp.id}/owned_whatsapp_business_accounts`, "id")) contasWa.add(String(x.id));
      if (!contasIg.size) for (const x of await listar(`/${emp.id}/instagram_accounts`, "id")) contasIg.add(String(x.id));
    }
  }

  const whatsapp: any[] = [];
  for (const id of [...contasWa].slice(0, 10)) {
    const w = await tentar("conta do WhatsApp", async () => {
      await graph(e.token, "POST", `/${id}/subscribed_apps`, {}, prova);
      const n = await graph(e.token, "GET", `/${id}/phone_numbers`, { fields: "id,display_phone_number,verified_name" }, prova);
      return { id, numeros: (n?.data ?? []).map((x: any) => ({ id: String(x.id), numero: String(x.display_phone_number ?? ""), nome: String(x.verified_name ?? "") })) };
    });
    if (w) whatsapp.push(w);
  }
  if (!contasWa.size) avisos.push("WhatsApp: nenhuma conta encontrada");

  // Instagram com login unificado: liga o perfil direto, sem passar pela Pagina
  const instagram: any[] = [];
  for (const id of [...contasIg].slice(0, 10)) {
    const x = await tentar("perfil do Instagram", async () => {
      const assinar = (campos: string[]) => graph(e.token, "POST", `/${id}/subscribed_apps`, { subscribed_fields: campos.join(",") }, prova);
      await assinar(CAMPOS_META.instagram).catch(() => assinar(CAMPOS_META.instagram.filter((c) => !["message_reactions", "messaging_seen"].includes(c))));
      // leitura simples dos comentarios: prova a permissao na hora de ligar (a Meta exige uma chamada antes da analise do app)
      await tentar("comentários do Instagram", async () => {
        const [post] = (await graph(e.token, "GET", `/${id}/media`, { fields: "id", limit: "1" }, prova))?.data ?? [];
        if (post) await graph(e.token, "GET", `/${post.id}/comments`, { fields: "id", limit: "1" }, prova);
      });
      return { id, usuario: String((await graph(e.token, "GET", `/${id}`, { fields: "username" }, prova))?.username ?? "") };
    });
    if (x) instagram.push(x);
  }
  if (!contasIg.size) avisos.push("Instagram: nenhum perfil encontrado");

  if (!contasWa.size || !contasIg.size) avisos.push(...falhas);

  const ligado = whatsapp.length > 0 || instagram.length > 0;
  const detalhe = avisos.join(" · ").slice(0, 300) || null; // limite da coluna
  const vence = info.expires_at ? new Date(info.expires_at * 1000).toISOString() : null;
  await gravarIntegracao("meta", { ...dados, usuario_meta: eu, whatsapp, instagram, permissoes, vence }, { conta: `app ${e.app_id}`, situacao: ligado ? "conectado" : "erro", detalhe, usuario });
  return { conectado: ligado, whatsapp, instagram, permissoes, vence, avisos };
}

/** Tenta ligar as contas de novo com as chaves ja guardadas (ninguem cola nada outra vez). */
export async function reconectarMeta(contas: { whatsapp_id?: string; instagram_id?: string }, usuario: string | null) {
  const d = (await lerIntegracao("meta", { semCache: true }))?.dados;
  if (!d?.app_id || !d?.segredo || !d?.token) throw new HttpError(409, "as chaves da Meta ainda não foram guardadas: cole as três e clique em Conectar");
  return await conectarMeta({ app_id: d.app_id, segredo: d.segredo, token: d.token, whatsapp_id: contas.whatsapp_id ?? d.whatsapp?.[0]?.id, instagram_id: contas.instagram_id ?? d.instagram?.[0]?.id }, usuario);
}

/** Desliga o webhook na Meta e esquece as chaves. As mensagens ja recebidas ficam. */
export async function desconectarMeta() {
  const d = (await lerIntegracao("meta", { semCache: true }))?.dados;
  let desligou = true;
  if (d?.app_id && d?.segredo) {
    for (const objeto of Object.keys(CAMPOS_META)) {
      try { await graph(`${d.app_id}|${d.segredo}`, "DELETE", `/${d.app_id}/subscriptions`, { object: objeto }); } catch { desligou = false; }
    }
  }
  await apagarIntegracao("meta");
  return { desligou };
}

export async function situacaoMeta() {
  const [i, eventos] = await Promise.all([
    lerIntegracao("meta", { semCache: true }),
    servico("/rest/v1/meta_eventos?select=id,canal,tipo,contato,nome,texto,detalhe,ocorrido_em&order=ocorrido_em.desc&limit=20"),
  ]);
  return { conectado: i?.situacao === "conectado", situacao: i?.situacao ?? "desligado", detalhe: i?.detalhe ?? null, conectado_em: i?.conectado_em ?? null, app_id: i?.dados?.app_id ?? null,
    whatsapp: i?.dados?.whatsapp ?? [], instagram: i?.dados?.instagram ?? [], vence: i?.dados?.vence ?? null, webhook: URL_WEBHOOK_META, eventos };
}

export async function gravarEventosMeta(corpo: unknown) {
  const eventos = eventosDaMeta(corpo);
  if (!eventos.length) return 0;
  await receberNasConversas(eventos);
  const linhas = await Promise.all(eventos.map(async (e: any) => ({
    ...e,
    dados: JSON.stringify(e.dados ?? null).length > 50_000 ? null : e.dados,
    chave: [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identidadeDoEvento(e))))].map((x) => x.toString(16).padStart(2, "0")).join(""),
  })));
  // o mesmo aviso duas vezes no mesmo lote derrubaria o insert
  const unicas = [...new Map(linhas.map((l) => [l.chave, l])).values()];
  await servico("/rest/v1/meta_eventos?on_conflict=chave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(unicas) });
  return unicas.length;
}
