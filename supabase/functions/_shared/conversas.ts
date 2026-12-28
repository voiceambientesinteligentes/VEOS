// CONVERSAS (WhatsApp e Instagram) no servidor: grava o que chega, guarda os arquivos no balde privado "conversas", busca o perfil
// do Instagram, avisa por push e envia pela Meta. O texto e os arquivos recebidos sao DADO de terceiro, nunca instrucao.
// deno-lint-ignore-file no-explicit-any
import { HttpError, SERVICE, servico, URL_BASE } from "./banco.ts";
import { credencialMeta, graph, gravarEventosMeta, type Credencial } from "./meta.ts";
import { corpoWhatsApp, corposInstagram, janelaLivre, MAX_ARQUIVO, mensagemDoEvento, mimeBase, motivoDaMeta, nomeDaConversa, resumoDaMensagem } from "./dominio/conversas.js";
import { avisoDaLeitura } from "./dominio/meta.js";
import { avisarPapeis } from "./push.ts";

export const PAPEIS_CONVERSAS = ["direcao"];
const BALDE = "conversas";
const chaves = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` };
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/3gpp": "3gp", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/aac": "aac", "audio/amr": "amr", "audio/wav": "wav", "application/pdf": "pdf" };
// de onde a Meta entrega arquivos: nada fora disso e baixado
const HOST_META = /(^|\.)(fbcdn\.net|cdninstagram\.com|fbsbx\.com|facebook\.com|whatsapp\.net)$/;

/** Links temporarios de varios arquivos de uma vez: caminho -> endereco. */
export async function linksDosArquivos(caminhos: string[]): Promise<Map<string, string>> {
  const unicos = [...new Set(caminhos.filter(Boolean))];
  if (!unicos.length) return new Map();
  const r = await fetch(`${URL_BASE}/storage/v1/object/sign/${BALDE}`, { method: "POST", headers: { ...chaves, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 6 * 3600, paths: unicos }) });
  if (!r.ok) { console.error("conversas links", r.status); return new Map(); }
  return new Map(((await r.json()) as any[]).filter((x) => x.signedURL).map((x) => [x.path, `${URL_BASE}/storage/v1${x.signedURL}`]));
}
/** Endereco para o navegador enviar um arquivo direto ao armazenamento. */
export async function enderecoParaEnviar(caminho: string) {
  const r = await fetch(`${URL_BASE}/storage/v1/object/upload/sign/${BALDE}/${caminho}`, { method: "POST", headers: { ...chaves, "Content-Type": "application/json" }, body: "{}" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(502, "falha no armazenamento de arquivos");
  return `${URL_BASE}/storage/v1${d.url}`;
}

async function guardar(url: string, caminhoSemExt: string, cabecalhos: Record<string, string> = {}) {
  const u = new URL(url);
  if (u.protocol !== "https:" || !HOST_META.test(u.hostname)) throw new Error("endereço de arquivo inesperado");
  const r = await fetch(u, { headers: cabecalhos, signal: AbortSignal.timeout(60_000) });
  if (!r.ok || !r.body) throw new Error(`arquivo indisponível (${r.status})`);
  const tamanho = Number(r.headers.get("content-length") ?? 0), mime = mimeBase(r.headers.get("content-type")) || "application/octet-stream";
  if (tamanho > MAX_ARQUIVO) { await r.body.cancel(); throw new Error("arquivo acima de 50 MB: abra pelo celular"); }
  const caminho = `${caminhoSemExt}${EXT[mime] ? `.${EXT[mime]}` : ""}`;
  const g = await fetch(`${URL_BASE}/storage/v1/object/${BALDE}/${caminho}`, { method: "POST", headers: { ...chaves, "Content-Type": mime, "x-upsert": "true" }, body: r.body });
  if (!g.ok) { await g.body?.cancel(); throw new Error(`o armazenamento recusou (${g.status})`); }
  return { caminho, mime, tamanho: tamanho || undefined };
}

/** Baixa da Meta os arquivos de uma mensagem recebida (os enderecos dela vencem em minutos ou dias). */
export async function buscarArquivos(mensagemId: string) {
  const [m] = await servico(`/rest/v1/conversa_mensagens?id=eq.${mensagemId}&select=id,conversa_id,midia,tipo`);
  if (!m?.midia?.some((x: any) => !x.caminho && (x.id || x.url))) return m?.midia ?? [];
  const c = await credencialMeta();
  const midia = await Promise.all(m.midia.map(async (x: any, i: number) => {
    if (x.caminho || !(x.id || x.url)) return x;
    try {
      const url = x.id ? (await graph(c.token, "GET", `/${encodeURIComponent(x.id)}`, {}, c.prova))?.url : x.url;
      const g = await guardar(url, `${m.conversa_id}/${m.id}-${i}`, x.id ? { Authorization: `Bearer ${c.token}` } : {});
      const tipo = x.id ? x.tipo : g.mime.startsWith("image/") ? "imagem" : g.mime.startsWith("video/") ? "video" : g.mime.startsWith("audio/") ? "audio" : "documento";
      return { ...x, ...g, mime: x.mime ?? g.mime, tipo, url: undefined, erro: undefined };
    } catch (e) {
      console.error("conversas arquivo", (e as Error).message);
      return { ...x, erro: (e as Error).message.slice(0, 160) };
    }
  }));
  await servico(`/rest/v1/conversa_mensagens?id=eq.${m.id}&tipo=neq.apagada`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ midia }) });
  return midia;
}

async function buscarPerfil(conversaId: string) {
  const [k] = await servico(`/rest/v1/conversas?id=eq.${conversaId}&select=id,canal,contato`);
  if (k?.canal !== "instagram") return;
  const c = await credencialMeta();
  const p = await peloInstagram(c, (_base, token, prova) => graph(token, "GET", `/${k.contato}`, { fields: "name,username,profile_pic" }, prova));
  const dados: any = { nome: p?.name ? String(p.name).slice(0, 200) : undefined, usuario: p?.username ? String(p.username).slice(0, 100) : undefined };
  if (p?.profile_pic) dados.foto = (await guardar(p.profile_pic, `${k.id}/perfil`).catch(() => null))?.caminho;
  await servico(`/rest/v1/conversas?id=eq.${k.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(dados) });
}

const depois = (p: Promise<unknown>) => {
  const seguro = p.catch((e) => console.error("conversas", (e as Error).message));
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(seguro);
};

/** Eventos ja lidos da Meta -> conversas. A Meta reenvia o que falhar; repetir nao duplica. */
export async function receberNasConversas(eventos: any[]) {
  for (const e of eventos) {
    const p: any = mensagemDoEvento(e);
    if (!p?.acao) continue;
    let r: any;
    try { r = await servico("/rest/v1/rpc/conversa_evento", { method: "POST", body: JSON.stringify({ p }) }); } catch (x) {
      // recusado pelas regras do banco: reenviar daria no mesmo e seguraria as proximas mensagens
      if (x instanceof HttpError && x.status === 400) { console.error("conversa_evento", p.acao, p.tipo, x.message); continue; }
      throw x;
    }
    if (!r?.mensagem) continue;
    depois((async () => {
      if (r.nova_conversa) await buscarPerfil(r.conversa).catch((x) => console.error("conversas perfil", (x as Error).message));
      // o que foi achado muito depois nao toca o celular
      if (r.avisar && Date.now() - Date.parse(p.em) < 3_600_000) {
        const [k] = await servico(`/rest/v1/conversas?id=eq.${r.conversa}&select=canal,contato,nome,apelido,usuario`);
        await avisarPapeis(PAPEIS_CONVERSAS, { titulo: `${nomeDaConversa(k)} · ${k.canal === "whatsapp" ? "WhatsApp" : "Instagram"}`, corpo: resumoDaMensagem(p).slice(0, 160), href: `#/conversas?c=${r.conversa}`, tag: `conversa-${r.conversa}` });
      }
    })());
    if (p.midia?.length) depois(buscarArquivos(r.mensagem));
  }
}

let pagina: { id: string; token: string; ate: number } | null = null;
/** O Instagram atende pelo proprio perfil (login unificado) ou pela Pagina ligada a ele: tenta o perfil e, se a Meta recusar, a Pagina. */
async function peloInstagram<T>(c: Credencial, f: (base: string, token: string, prova?: string) => Promise<T>): Promise<T> {
  const ig = c.instagram[0]?.id;
  if (!ig) throw new HttpError(409, "o Instagram não está ligado: veja Integrações");
  try { return await f(ig, c.token, c.prova); } catch (e) {
    if (!(e instanceof HttpError) || e.status !== 400) throw e; // sem resposta: pode ter ido, nao repete
    if (!pagina || pagina.ate < Date.now()) {
      for (const rota of ["/me/accounts", `/${c.usuario}/assigned_pages`]) {
        const r = await graph(c.token, "GET", rota, { fields: "id,access_token,instagram_business_account" }, c.prova).catch(() => null);
        const p = r?.data?.find((x: any) => x.access_token && String(x.instagram_business_account?.id) === ig);
        if (p) { pagina = { id: String(p.id), token: p.access_token, ate: Date.now() + 600_000 }; break; }
      }
    }
    if (!pagina || pagina.ate < Date.now()) throw e;
    return await f(pagina.id, pagina.token, await c.assinar(pagina.token));
  }
}

let lidoEm = 0;
/** Busca no proprio Instagram os directs e comentarios dos ultimos 7 dias que ainda nao estao aqui: a Meta so avisa de comentario
 *  depois de aprovar o app, e um aviso pode se perder. Quem nao tem funcao no app so aparece nos directs depois da aprovacao. */
export async function buscarNoInstagram(forcar = false) {
  if (!forcar && Date.now() - lidoEm < 60_000) return null;
  lidoEm = Date.now();
  const c = await credencialMeta(), ig = c.instagram[0], falhas: string[] = [];
  if (!ig?.id) return null;
  const ler = (oque: string, p: Promise<any>) => p.then((r) => r?.data ?? [], (e) => { falhas.push(`${oque}: ${(e as Error).message}`); return []; });
  const [conversas, publicacoes] = await Promise.all([
    ler("directs", peloInstagram(c, (base, token, prova) => graph(token, "GET", `/${base}/conversations`, { platform: "instagram", limit: "15", fields: "id,updated_time,messages.limit(10){id,created_time,from,to,message,attachments,reply_to}" }, prova))),
    ler("comentários", graph(c.token, "GET", `/${ig.id}/media`, { limit: "15", fields: "id,comments.limit(30){id,text,timestamp,from}" }, c.prova)),
  ]);
  const perfil = { id: String(ig.id), usuario: ig.usuario }, desde = Date.now() - 7 * 86_400_000;
  const ids = [...conversas.flatMap((x: any) => x.messages?.data ?? []), ...publicacoes.flatMap((x: any) => x.comments?.data ?? [])].map((x: any) => String(x.id)).filter((x) => /^[\w.=+/:-]+$/.test(x));
  const ja = new Set<string>();
  for (let i = 0; i < ids.length; i += 40) {
    for (const m of await servico(`/rest/v1/conversa_mensagens?provedor_id=in.(${ids.slice(i, i + 40).map((x) => encodeURIComponent(`"${x}"`)).join(",")})&select=provedor_id`)) ja.add(m.provedor_id);
  }
  const novas = await gravarEventosMeta(avisoDaLeitura(perfil, conversas, publicacoes, desde, ja));
  if (falhas.length) console.error("instagram leitura", falhas.join(" | "));
  return { conversas: conversas.length, publicacoes: publicacoes.length, comentarios: publicacoes.reduce((n: number, x: any) => n + (x.comments?.data?.length ?? 0), 0), novas, falhas };
}
/** Na tela aberta: procura sem fazer ninguem esperar. */
export const buscarNoInstagramDepois = () => depois(buscarNoInstagram());

const recusa = (e: any) => new HttpError(e?.status === 504 ? 504 : 400, e?.codigo !== undefined ? motivoDaMeta(e.codigo, e.detalhe) : String(e?.message ?? "a Meta recusou"));

/** Envia uma mensagem ja gravada. Devolve o numero dela na Meta (e o do contato, quando o WhatsApp corrige o nono digito). */
export async function enviarPelaMeta(k: any, m: any, respostaA: string | null, comentario: string | null = null): Promise<{ provedor: string; contato?: string }> {
  const c = await credencialMeta();
  try {
    if (k.canal === "whatsapp") {
      const r = await graph(c.token, "POST", `/${k.conta}/messages`, corpoWhatsApp(k.contato, m, respostaA), c.prova, true);
      return { provedor: String(r?.messages?.[0]?.id ?? ""), contato: r?.contacts?.[0]?.wa_id };
    }
    const corpos = corposInstagram(comentario ? { comment_id: comentario } : { id: k.contato }, m, respostaA, !comentario && !janelaLivre(k));
    let primeiro = "";
    for (const corpo of corpos) {
      const r = await peloInstagram(c, (base, token, prova) => graph(token, "POST", `/${base}/messages`, corpo, prova, true)).catch((e) => { if (!primeiro) throw e; console.error("conversas legenda", e.message); return null; });
      primeiro ||= String(r?.message_id ?? "");
    }
    return { provedor: primeiro };
  } catch (e) { throw recusa(e); }
}

/** Reacao, "lida" e "digitando". */
export async function sinalizar(k: any, sinal: "lida" | "digitando" | "reacao", alvo: string | null, emoji: string | null = null) {
  const c = await credencialMeta();
  try {
    if (k.canal === "whatsapp") {
      if (!alvo) return;
      const corpo = sinal === "reacao" ? { messaging_product: "whatsapp", recipient_type: "individual", to: k.contato, type: "reaction", reaction: { message_id: alvo, emoji: emoji ?? "" } }
        : { messaging_product: "whatsapp", status: "read", message_id: alvo, ...(sinal === "digitando" ? { typing_indicator: { type: "text" } } : {}) };
      await graph(c.token, "POST", `/${k.conta}/messages`, corpo, c.prova, true);
      return;
    }
    const corpo = sinal === "reacao" ? { recipient: { id: k.contato }, sender_action: emoji ? "react" : "unreact", payload: { message_id: alvo, ...(emoji ? { reaction: "love" } : {}) } }
      : { recipient: { id: k.contato }, sender_action: sinal === "lida" ? "mark_seen" : "typing_on" };
    await peloInstagram(c, (base, token, prova) => graph(token, "POST", `/${base}/messages`, corpo, prova, true));
  } catch (e) { throw recusa(e); }
}

export async function modelosDoWhatsApp() {
  const c = await credencialMeta(), conta = c.whatsapp[0]?.id;
  if (!conta) return [];
  return (await graph(c.token, "GET", `/${conta}/message_templates`, { fields: "name,status,language,category,components", limit: "200" }, c.prova))?.data ?? [];
}
