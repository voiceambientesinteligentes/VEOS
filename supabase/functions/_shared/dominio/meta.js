// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/meta.js - nao editar a mao.
// META (Instagram e WhatsApp): regras puras dos avisos (webhook) que a Meta manda ao VEOS. Sem rede e sem banco: usado
// pela tela Integracoes, pela funcao "meta" (recebe os avisos) e pelos testes.
// O corpo do aviso e DADO de terceiro: nunca e instrucao para a IA.

export const VERSAO_GRAPH = "v27.0";

/** O que o VEOS assina no app da Meta, por objeto. */
export const CAMPOS_META = {
  whatsapp_business_account: ["messages", "message_template_status_update", "account_update", "phone_number_quality_update"],
  instagram: ["messages", "messaging_postbacks", "message_reactions", "messaging_seen", "comments", "mentions"],
};

export const LINKS_META = {
  apps: "https://developers.facebook.com/apps/",
  usuarios: "https://business.facebook.com/latest/settings/system_users",
};

export const PASSOS_META = [
  "No app da Meta (developers.facebook.com → VOICE Automacao → Configurações do app → Básico), copie o ID do aplicativo e a Chave secreta (botão Mostrar).",
  "Na empresa VOICE (Configurações → Usuários do sistema), clique em Gerar token para o app VOICE Automacao e copie o token.",
  "Cole os três aqui e clique em Conectar. O VEOS cadastra o webhook na Meta sozinho: não precisa colar endereço nem código de verificação lá.",
];

export const ROTULO_META = {
  mensagem: "mensagem", eco: "mensagem enviada pela empresa", situacao: "situação do envio", comentario: "comentário",
  mencao: "menção", botao: "toque em botão", conta: "aviso da conta", outro: "outro aviso",
};
export const CANAL_META = { whatsapp: "WhatsApp", instagram: "Instagram" };

export const idDoAppValido = (v) => /^\d{8,20}$/.test(String(v ?? "").trim());
export const segredoDoAppValido = (v) => /^[0-9a-f]{32}$/i.test(String(v ?? "").trim());
export const tokenMetaValido = (v) => /^[A-Za-z0-9_|.-]{50,1000}$/.test(String(v ?? "").trim());

const cortar = (v, n) => { const s = String(v ?? "").trim(); return s ? s.slice(0, n) : null; };

/** Data do aviso: a Meta manda segundos (texto) no WhatsApp e milissegundos no Instagram. Data absurda = agora. */
export function quandoMeta(v, agora = Date.now()) {
  let n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return new Date(agora).toISOString();
  if (n < 1e11) n *= 1000;
  return new Date(n > agora + 86_400_000 || n < 1.2e12 ? agora : n).toISOString();
}

function textoWhatsApp(m) {
  const t = m?.type;
  const legenda = m?.[t]?.caption;
  return cortar(m?.text?.body ?? m?.button?.text ?? m?.interactive?.button_reply?.title ?? m?.interactive?.list_reply?.title
    ?? m?.reaction?.emoji ?? legenda ?? (t ? `[${t}]` : ""), 4000);
}

function doWhatsApp(entrada, agora) {
  const saida = [];
  for (const c of entrada?.changes ?? []) {
    const v = c?.value ?? {};
    const conta = cortar(v.metadata?.phone_number_id ?? entrada?.id, 60);
    const nomes = new Map((v.contacts ?? []).map((x) => [String(x?.wa_id ?? ""), x?.profile?.name]));
    let achou = false;
    for (const m of v.messages ?? []) {
      achou = true;
      saida.push({ canal: "whatsapp", tipo: m?.type === "button" || m?.type === "interactive" ? "botao" : "mensagem", conta, contato: cortar(m?.from, 80), nome: cortar(nomes.get(String(m?.from ?? "")), 200),
        texto: textoWhatsApp(m), provedor_id: cortar(m?.id, 300), detalhe: cortar(m?.type, 60), ocorrido_em: quandoMeta(m?.timestamp, agora), dados: m });
    }
    for (const s of v.statuses ?? []) {
      achou = true;
      saida.push({ canal: "whatsapp", tipo: "situacao", conta, contato: cortar(s?.recipient_id, 80), nome: null, texto: null, provedor_id: cortar(s?.id, 300),
        detalhe: cortar(s?.status, 60), ocorrido_em: quandoMeta(s?.timestamp, agora), dados: s });
    }
    if (!achou) saida.push({ canal: "whatsapp", tipo: "conta", conta, contato: null, nome: null, texto: null, provedor_id: null, detalhe: cortar(c?.field, 60), ocorrido_em: quandoMeta(entrada?.time, agora), dados: v });
  }
  return saida;
}

function doInstagram(entrada, agora) {
  const saida = [];
  const conta = cortar(entrada?.id, 60);
  for (const m of [...(entrada?.messaging ?? []), ...(entrada?.standby ?? [])]) {
    const eco = Boolean(m?.message?.is_echo);
    const base = { canal: "instagram", conta, contato: cortar(eco ? m?.recipient?.id : m?.sender?.id, 80), nome: null, ocorrido_em: quandoMeta(m?.timestamp ?? entrada?.time, agora), dados: m };
    if (m?.message) {
      const anexo = m.message.attachments?.[0]?.type;
      saida.push({ ...base, tipo: eco ? "eco" : "mensagem", texto: cortar(m.message.text ?? (anexo ? `[${anexo}]` : m.message.is_deleted ? "[apagada]" : ""), 4000), provedor_id: cortar(m.message.mid, 300), detalhe: m.message.is_deleted ? "apagada" : cortar(anexo ?? "text", 60) });
    } else if (m?.postback) saida.push({ ...base, tipo: "botao", texto: cortar(m.postback.title, 4000), provedor_id: cortar(m.postback.mid, 300), detalhe: "postback" });
    else saida.push({ ...base, tipo: "outro", texto: null, provedor_id: null, detalhe: m?.read ? "lida" : m?.reaction ? "reacao" : null });
  }
  for (const c of entrada?.changes ?? []) {
    const v = c?.value ?? {};
    const tipo = c?.field === "comments" || c?.field === "live_comments" ? "comentario" : c?.field === "mentions" ? "mencao" : "outro";
    saida.push({ canal: "instagram", tipo, conta, contato: cortar(v.from?.id, 80), nome: cortar(v.from?.username, 200), texto: cortar(v.text, 4000), provedor_id: cortar(v.id ?? v.comment_id ?? v.media_id, 300),
      detalhe: cortar(c?.field, 60), ocorrido_em: quandoMeta(entrada?.time, agora), dados: v });
  }
  return saida;
}

/** Aviso da Meta -> lista de eventos simples. Objeto desconhecido = lista vazia. */
export function eventosDaMeta(corpo, agora = Date.now()) {
  const ler = corpo?.object === "whatsapp_business_account" ? doWhatsApp : corpo?.object === "instagram" ? doInstagram : null;
  if (!ler || !Array.isArray(corpo.entry)) return [];
  return corpo.entry.flatMap((e) => ler(e, agora));
}

/**
 * O que o VEOS leu por conta propria no Instagram -> o mesmo formato do aviso, para seguir um caminho so.
 * perfil = {id, usuario}; conversas e publicacoes = respostas da Meta; so entra o que e de `desde` (ms) para ca e nao esta em `ja`.
 */
export function avisoDaLeitura(perfil, conversas, publicacoes, desde, ja = new Set()) {
  const nova = (id, em) => id && !ja.has(String(id)) && Date.parse(em) >= desde;
  const meu = (x) => String(x?.id ?? "") === perfil.id || Boolean(perfil.usuario && x?.username === perfil.usuario);
  const messaging = [], changes = [];
  for (const c of conversas ?? []) for (const m of c?.messages?.data ?? []) {
    if (!nova(m.id, m.created_time) || !m.from?.id) continue;
    const eco = meu(m.from), outro = eco ? (m.to?.data ?? []).find((x) => !meu(x))?.id : m.from.id;
    if (!outro) continue;
    const attachments = (m.attachments?.data ?? []).map((a) => ({
      type: a.image_data ? "image" : a.video_data ? "video" : String(a.mime_type ?? "").startsWith("audio/") ? "audio" : "file",
      payload: { url: a.image_data?.url ?? a.video_data?.url ?? a.file_url },
    })).filter((a) => a.payload.url);
    messaging.push({ sender: { id: eco ? perfil.id : outro }, recipient: { id: eco ? outro : perfil.id }, timestamp: Date.parse(m.created_time),
      message: { mid: m.id, text: m.message || undefined, ...(eco ? { is_echo: true } : {}), ...(attachments.length ? { attachments } : {}), ...(m.reply_to?.mid ? { reply_to: { mid: m.reply_to.mid } } : {}) } });
  }
  for (const p of publicacoes ?? []) for (const k of p?.comments?.data ?? []) {
    if (!nova(k.id, k.timestamp) || !k.from?.id || meu(k.from)) continue;
    changes.push({ em: Date.parse(k.timestamp), field: "comments", value: { id: k.id, text: k.text, from: k.from, media: { id: p.id } } });
  }
  messaging.sort((a, b) => a.timestamp - b.timestamp);
  changes.sort((a, b) => a.em - b.em);
  return { object: "instagram", entry: [
    ...(messaging.length ? [{ id: perfil.id, time: desde, messaging }] : []),
    ...changes.map(({ em, ...c }) => ({ id: perfil.id, time: em, changes: [c] })),
  ] };
}

/** Texto que identifica o evento (a Meta reenvia o mesmo aviso; o banco guarda o resumo dele, sem repetir). */
export function identidadeDoEvento(e) {
  return e.provedor_id ? ["meta", e.canal, e.tipo, e.provedor_id, e.detalhe ?? ""].join("|") : ["meta", e.canal, e.tipo, e.conta ?? "", e.ocorrido_em, JSON.stringify(e.dados ?? null)].join("|");
}

const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** HMAC-SHA256 em hexadecimal. */
export async function hmacHex(segredo, conteudo) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, typeof conteudo === "string" ? enc.encode(conteudo) : conteudo));
}

/** Confere o cabecalho X-Hub-Signature-256 com os bytes exatos do corpo. */
export async function assinaturaMetaValida(segredo, bytes, cabecalho) {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(String(cabecalho ?? "").trim());
  if (!segredo || !m) return false;
  const certo = await hmacHex(segredo, bytes), veio = m[1].toLowerCase();
  let d = 0;
  for (let i = 0; i < certo.length; i++) d |= certo.charCodeAt(i) ^ veio.charCodeAt(i);
  return d === 0;
}
