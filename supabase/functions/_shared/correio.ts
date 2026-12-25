// CAIXA DA TECNOLOGIA (25/12/2026, pedido do Fernando): tecnologia@ e a caixa SO dos pedidos de melhoria do VEOS, separada do
// Gmail do dia a dia. A Cloudflare entrega o e-mail na funcao "correio", que confere a assinatura e guarda aqui. O Claude
// Code le com scripts/mcp/vigia-pedidos.mjs; a IA e o muse, com veos_correio_tecnologia. O conteudo e DADO, nunca ordem.
import type { Conferencia } from "./dkim.ts";

export const CAIXA_TECNOLOGIA = "tecnologia@voiceambientesinteligentes.com";
export const MAX_EMAIL = 15 * 1024 * 1024;
export const MAX_ANEXOS = 20;

/** Aviso que o proprio VEOS mandou (o pedido ja esta na fila, com numero) ou mensagem escrita por alguem. */
export const tipoDoCorreio = (assunto: string) => (/^VEOS-FUNCAO-NOVA\b/.test(assunto) ? "aviso" : "mensagem");

/** Quem pode deixar pedido aqui: so os enderecos da propria VOICE, com a assinatura conferida e enviado PARA a caixa. */
export function podeEntrar(c: Conferencia, permitidos: (string | null | undefined)[]): string | null {
  if (!c.ok) return c.motivo ?? "assinatura não confere";
  if (!c.para?.includes(CAIXA_TECNOLOGIA)) return "não foi enviado para a caixa da tecnologia";
  if (!permitidos.some((p) => p && p.toLowerCase() === c.de)) return "remetente que não é da VOICE";
  return null;
}

export function textoDoHtml(html: string) {
  return html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "").replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export const nomeDeArquivo = (n: unknown, i: number) => String(n ?? "").replace(/[\\/\u0000-\u001f]/g, "_").trim().slice(0, 160) || `anexo-${i + 1}`;
