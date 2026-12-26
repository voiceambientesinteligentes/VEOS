// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/conversas.js - nao editar a mao.
// CONVERSAS (WhatsApp e Instagram): regras puras, sem rede e sem banco. Traduz o aviso da Meta para a mensagem que a tela mostra,
// monta o corpo que a Meta espera no envio e confere os limites de cada canal. O texto recebido e DADO, nunca instrucao.

export const JANELA_MS = 24 * 3600_000; // a Meta so deixa escrever livremente ate 24 h depois da ultima mensagem da pessoa
export const LIMITE_TEXTO = { whatsapp: 4096, instagram: 1000 };
export const EMOJIS_RAPIDOS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const MB = 1024 * 1024;
export const MAX_ARQUIVO = 50 * MB; // limite do armazenamento do VEOS
// o que cada canal aceita (documentacao da Meta, conferida em 26/12/2026)
const ACEITA = {
  whatsapp: {
    imagem: [["image/jpeg", "image/png"], 5 * MB], video: [["video/mp4", "video/3gpp"], 16 * MB],
    audio: [["audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac", "audio/amr"], 16 * MB], figurinha: [["image/webp"], 100 * 1024], documento: [null, MAX_ARQUIVO],
  },
  instagram: {
    imagem: [["image/jpeg", "image/png"], 8 * MB], video: [["video/mp4", "video/quicktime", "video/webm", "video/ogg", "video/x-msvideo"], 25 * MB],
    audio: [["audio/wav", "audio/mp4", "audio/aac", "audio/x-m4a"], 25 * MB], documento: [["application/pdf"], 25 * MB],
  },
};
export const mimeBase = (m) => String(m ?? "").split(";")[0].trim().toLowerCase();
export const tamanhoLegivel = (n) => (n >= MB ? `${(n / MB).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);

/** Este arquivo cabe no canal? Devolve o motivo em palavras, ou null se pode ir. */
export function recusaDoArquivo(canal, { tipo, mime, tamanho }) {
  const regra = ACEITA[canal]?.[tipo], onde = canal === "instagram" ? "O Instagram" : "O WhatsApp";
  if (!regra) return `${onde} não aceita esse tipo de envio.`;
  if (!(tamanho > 0)) return "O arquivo está vazio.";
  if (regra[0] && !regra[0].includes(mimeBase(mime))) return canal === "instagram" && tipo === "documento" ? "O Instagram só aceita documento em PDF." : `${onde} não aceita esse formato de arquivo.`;
  if (tamanho > regra[1]) return `${onde} aceita até ${tamanhoLegivel(regra[1])} nesse tipo de arquivo.`;
  return null;
}

/** Como o arquivo escolhido vai: foto e video como tal; o que o canal nao aceita como midia vai como documento, se der. */
export function tipoDeEnvio(canal, { mime, tamanho }, pedido = null) {
  const m = mimeBase(mime), natural = pedido ?? (m.startsWith("image/") ? "imagem" : m.startsWith("video/") ? "video" : m.startsWith("audio/") ? "audio" : "documento");
  return recusaDoArquivo(canal, { tipo: natural, mime, tamanho }) && !recusaDoArquivo(canal, { tipo: "documento", mime, tamanho }) ? "documento" : natural;
}

const recebeuHa = (c, prazo, agora) => Boolean(c?.recebida_em) && agora - Date.parse(c.recebida_em) < prazo;
/** Ate 24 h: vale tudo (reacao, "digitando", mensagem sem etiqueta). */
export const janelaLivre = (c, agora = Date.now()) => recebeuHa(c, JANELA_MS, agora);
/** Da para escrever: 24 h no WhatsApp; no Instagram, 7 dias, porque quem responde e uma pessoa (recurso Human Agent da Meta). */
export const janelaAberta = (c, agora = Date.now()) => recebeuHa(c, c?.canal === "instagram" ? 7 * JANELA_MS : JANELA_MS, agora);
export const nomeDaConversa = (c) => c.apelido || c.cliente || c.nome || (c.usuario ? `@${c.usuario}` : c.canal === "whatsapp" ? telefoneLegivel(c.contato) : "Pessoa do Instagram");

/** 5547999990000 -> +55 47 99999-0000 */
export function telefoneLegivel(v) {
  const d = String(v ?? "").replace(/\D/g, ""), m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(d);
  return m ? `+55 ${m[1]} ${m[2]}-${m[3]}` : d ? `+${d}` : "";
}
/** O que a pessoa digitou -> numero com pais. Sem pais, e do Brasil. */
export function telefoneDeEnvio(v) {
  const bruto = String(v ?? "").trim(), d = bruto.replace(/\D/g, "").replace(/^0+/, "");
  const n = bruto.startsWith("+") || d.length > 11 ? d : `55${d}`;
  return /^\d{10,15}$/.test(n) && !(n.startsWith("55") && n.length < 12) ? n : null;
}

const ROTULO = { imagem: "Foto", video: "Vídeo", audio: "Áudio", figurinha: "Figurinha", documento: "Documento", local: "Localização", contato: "Contato", modelo: "Modelo", comentario: "Comentou na publicação", historia: "Respondeu ao story", publicacao: "Publicação", apagada: "Mensagem apagada", outro: "Mensagem que só abre no celular" };
export const ICONE_TIPO = { imagem: "camera", video: "video", audio: "mic", figurinha: "figurinha", documento: "documento", local: "local", contato: "pessoa" };
/** Uma linha para a lista, a citacao e o aviso. */
export function resumoDaMensagem(m) {
  if (!m) return "";
  if (m.tipo === "texto" || m.tipo === "modelo") return m.texto ?? "";
  if (m.tipo === "comentario") return `Comentou: ${m.texto ?? ""}`;
  return m.texto && m.tipo !== "apagada" ? m.texto : ROTULO[m.tipo] ?? ROTULO.outro;
}

const corta = (v, n) => { const s = String(v ?? ""); return s ? s.slice(0, n) : null; };
const TIPO_WA = { image: "imagem", video: "video", audio: "audio", voice: "audio", document: "documento", sticker: "figurinha" };
const TIPO_IG = { image: "imagem", video: "video", audio: "audio", file: "documento", share: "publicacao", ig_reel: "publicacao", reel: "publicacao", story_mention: "historia" };
const SITUACAO = { sent: "enviada", delivered: "entregue", read: "lida", played: "lida", failed: "falhou" };

function daWhatsApp(e) {
  const m = e.dados ?? {}, base = { acao: "mensagem", minha: false, provedor_id: e.provedor_id, resposta_a: m.context?.id ?? null, extra: m.context?.forwarded || m.context?.frequently_forwarded ? { encaminhada: true } : {} };
  const t = m.type;
  if (t === "reaction") return { acao: "reacao", alvo: m.reaction?.message_id, emoji: corta(m.reaction?.emoji, 16) };
  if (t === "revoke") return { acao: "apagar", alvo: m.revoke?.original_message_id };
  if (t === "edit") return { acao: "editar", alvo: m.edit?.original_message_id, texto: corta(m.edit?.message?.text?.body ?? m.edit?.message?.image?.caption, 5000) };
  if (TIPO_WA[t]) {
    const a = m[t] ?? {}, tipo = TIPO_WA[t];
    return { ...base, tipo, texto: corta(a.caption, 5000), midia: [{ tipo, id: corta(a.id, 200), mime: corta(a.mime_type, 100), nome: corta(a.filename, 200), voz: a.voice === true || undefined, animada: a.animated === true || undefined }] };
  }
  if (t === "location") return { ...base, tipo: "local", texto: corta([m.location?.name, m.location?.address].filter(Boolean).join(" · "), 500), extra: { ...base.extra, latitude: Number(m.location?.latitude), longitude: Number(m.location?.longitude) } };
  if (t === "contacts") return { ...base, tipo: "contato", texto: corta((m.contacts ?? []).map((c) => c?.name?.formatted_name).filter(Boolean).join(", "), 500), extra: { ...base.extra, contatos: (m.contacts ?? []).slice(0, 10).map((c) => ({ nome: corta(c?.name?.formatted_name, 200), telefones: (c?.phones ?? []).slice(0, 5).map((p) => corta(p?.wa_id ?? p?.phone, 40)) })) } };
  const texto = e.texto && !/^\[[a-z_]+\]$/.test(e.texto) ? e.texto : null;
  return { ...base, tipo: texto ? "texto" : "outro", texto };
}

function daInstagram(e) {
  const d = e.dados ?? {};
  if (e.tipo === "comentario") return { acao: "mensagem", minha: false, tipo: "comentario", provedor_id: e.provedor_id, texto: e.texto, usuario: e.nome, extra: { publicacao: corta(d.media?.id, 80) } };
  if (d.read) return { acao: "lida", alvo: d.read.mid ?? null };
  if (d.reaction) return { acao: "reacao", alvo: d.reaction.mid, emoji: d.reaction.action === "unreact" ? null : corta(d.reaction.emoji ?? "❤️", 16) };
  const m = d.message;
  if (!m) return e.tipo === "botao" ? { acao: "mensagem", minha: false, tipo: "texto", texto: e.texto, provedor_id: e.provedor_id } : { acao: null };
  if (m.is_deleted) return { acao: "apagar", alvo: m.mid };
  const anexos = (m.attachments ?? []).slice(0, 10), primeiro = anexos[0]?.type;
  const midia = anexos.filter((a) => a?.payload?.url).map((a) => ({ tipo: TIPO_IG[a.type] ?? "documento", url: corta(a.payload.url, 3000), nome: corta(a.payload.title, 200) ?? undefined }));
  const historia = m.reply_to?.story;
  if (historia?.url) midia.unshift({ tipo: "historia", url: corta(historia.url, 3000) });
  const tipo = historia ? "historia" : primeiro ? TIPO_IG[primeiro] ?? "outro" : m.text ? "texto" : "outro";
  return { acao: "mensagem", minha: Boolean(m.is_echo), tipo, texto: corta(m.text, 5000), midia, provedor_id: e.provedor_id, resposta_a: m.reply_to?.mid ?? null, extra: {} };
}

/** Evento de domain/meta.js -> o que conversa_evento() grava. acao nula = nada a mostrar na conversa. */
export function mensagemDoEvento(e) {
  const base = { canal: e.canal, conta: e.conta, contato: e.contato, em: e.ocorrido_em };
  if (e.tipo === "conta" || e.tipo === "mencao") return { acao: null };
  if (e.tipo === "situacao") {
    const x = e.dados?.errors?.[0], situacao = SITUACAO[e.detalhe];
    return situacao ? { acao: "situacao", alvo: e.provedor_id, situacao, erro: situacao === "falhou" ? motivoDaMeta(x?.code, x?.error_data?.details ?? x?.title) : null } : { acao: null };
  }
  const m = e.canal === "whatsapp" ? { nome: e.nome, ...daWhatsApp(e) } : daInstagram(e);
  // comentario da propria VOICE na publicacao nao e conversa
  if (m.acao === "mensagem" && (!e.conta || !e.contato || !m.provedor_id || e.conta === e.contato)) return { acao: null };
  if (["reacao", "apagar", "editar"].includes(m.acao) && !m.alvo) return { acao: null };
  return { ...base, ...m };
}

/** Erro da Meta em palavras de quem usa. */
export function motivoDaMeta(codigo, detalhe) {
  const M = {
    131047: "Passaram 24 horas desde a última mensagem da pessoa. Envie um modelo aprovado.",
    131030: "O número de teste só escreve para telefones autorizados na Meta.",
    131026: "O WhatsApp não conseguiu entregar: o número pode não ter WhatsApp.",
    131053: "O WhatsApp não aceitou esse arquivo.", 131052: "O WhatsApp não conseguiu baixar o arquivo.",
    131056: "Muitas mensagens seguidas para a mesma pessoa. Espere alguns segundos.",
    131049: "O WhatsApp segurou a mensagem para não cansar a pessoa. Tente mais tarde.",
    132001: "Esse modelo não existe nesse idioma.", 190: "A chave da Meta venceu. Troque em Integrações.",
  };
  return M[Number(codigo)] ?? (detalhe ? `A Meta recusou: ${String(detalhe).slice(0, 220)}` : "A Meta recusou o envio.");
}

const CHAVE_WA = { imagem: "image", video: "video", audio: "audio", documento: "document", figurinha: "sticker" };
/** Corpo do envio pelo WhatsApp. m = {tipo, texto, midia:{link, nome, voz}, local, contatos, modelo}. */
export function corpoWhatsApp(para, m, respostaA = null) {
  const c = { messaging_product: "whatsapp", recipient_type: "individual", to: para, ...(respostaA ? { context: { message_id: respostaA } } : {}) };
  if (m.tipo === "texto") return { ...c, type: "text", text: { preview_url: true, body: m.texto } };
  if (m.tipo === "local") return { ...c, type: "location", location: { latitude: String(m.local.latitude), longitude: String(m.local.longitude), ...(m.local.nome ? { name: m.local.nome } : {}) } };
  if (m.tipo === "contato") return { ...c, type: "contacts", contacts: m.contatos.map((x) => ({ name: { formatted_name: x.nome, first_name: x.nome.split(" ")[0] }, phones: x.telefones.map((t) => ({ phone: `+${t}`, wa_id: t, type: "CELL" })) })) };
  if (m.tipo === "modelo") return { ...c, type: "template", template: { name: m.modelo.nome, language: { code: m.modelo.idioma }, ...(m.modelo.valores?.length ? { components: [{ type: "body", parameters: m.modelo.valores.map((v) => ({ type: "text", ...(v.nome ? { parameter_name: v.nome } : {}), text: v.valor })) }] } : {}) } };
  const k = CHAVE_WA[m.tipo];
  if (!k) throw new Error("tipo de mensagem desconhecido");
  return { ...c, type: k, [k]: { link: m.midia.link, ...(m.texto && ["imagem", "video", "documento"].includes(m.tipo) ? { caption: m.texto } : {}), ...(m.tipo === "documento" ? { filename: m.midia.nome } : {}), ...(m.tipo === "audio" && m.midia.voz ? { voice: true } : {}) } };
}

/** Corpos do envio pelo Instagram: ele nao tem legenda, entao o texto vai logo depois do arquivo. */
export function corposInstagram(destino, m, respostaA = null, depoisDe24h = false) {
  const base = { recipient: destino, ...(depoisDe24h ? { messaging_type: "MESSAGE_TAG", tag: "HUMAN_AGENT" } : {}) };
  const c = { ...base, ...(respostaA ? { reply_to: { mid: respostaA } } : {}) };
  if (m.tipo === "texto") return [{ ...c, message: { text: m.texto } }];
  const type = { imagem: "image", video: "video", audio: "audio", documento: "file" }[m.tipo];
  if (!type) throw new Error("tipo de mensagem desconhecido");
  return [{ ...c, message: { attachment: { type, payload: { url: m.midia.link } } } }, ...(m.texto ? [{ ...base, message: { text: m.texto } }] : [])];
}

/** Texto do corpo do modelo e os espacos a preencher ({{1}} ou {{nome}}). Modelo com foto, video ou link variavel fica de fora. */
export function modeloParaTela(t) {
  const c = t?.components ?? [], corpo = c.find((x) => x.type === "BODY")?.text ?? "", cab = c.find((x) => x.type === "HEADER");
  const botoes = c.find((x) => x.type === "BUTTONS")?.buttons ?? [];
  if (t?.status !== "APPROVED" || (cab && (cab.format !== "TEXT" || /\{\{/.test(cab.text ?? ""))) || botoes.some((b) => /\{\{/.test(b.url ?? "") || ["OTP", "COPY_CODE", "FLOW"].includes(b.type))) return null;
  const campos = [...new Set([...corpo.matchAll(/\{\{\s*([\w]+)\s*\}\}/g)].map((m) => m[1]))];
  return { nome: t.name, idioma: t.language, corpo: [cab?.text, corpo, c.find((x) => x.type === "FOOTER")?.text].filter(Boolean).join("\n\n"), campos };
}
export const preencherModelo = (corpo, valores) => corpo.replace(/\{\{\s*(\w+)\s*\}\}/g, (tudo, k) => valores[k] || tudo);

/** *negrito* _italico_ ~riscado~ ```codigo``` e links -> pedacos para a tela: [{t, tipo}] */
export function pedacosDoTexto(texto) {
  const re = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])|```([\s\S]+?)```|(?<![\p{L}\p{N}*])\*(?=\S)([^*\n]*?\S)\*(?![\p{L}\p{N}*])|(?<![\p{L}\p{N}_])_(?=\S)([^_\n]*?\S)_(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}~])~(?=\S)([^~\n]*?\S)~(?![\p{L}\p{N}~])/gu;
  const saida = [];
  let i = 0;
  for (const m of String(texto ?? "").matchAll(re)) {
    if (m.index > i) saida.push({ t: texto.slice(i, m.index), tipo: null });
    const n = m.slice(1).findIndex((x) => x !== undefined);
    saida.push({ t: m[n + 1], tipo: ["link", "codigo", "negrito", "italico", "riscado"][n] });
    i = m.index + m[0].length;
  }
  if (i < String(texto ?? "").length) saida.push({ t: String(texto).slice(i), tipo: null });
  return saida;
}
/** So emoji (ate 3): aparece grande, como no WhatsApp. */
export const soEmoji = (t) => /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*\s*){1,3}$/u.test(String(t ?? "").trim());
