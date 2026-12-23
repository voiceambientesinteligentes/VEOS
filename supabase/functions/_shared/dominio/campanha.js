// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/campanha.js - nao editar a mao.
// MATERIAL DE CAMPANHA SEM CUSTOS (CMO-04; sem DOM: navegador e Edge Function). Peca que sai para arquiteto ou cliente
// nunca mostra custo interno, preco de compra, margem, markup, lucro, custo de importacao ou desconto de fornecedor.
// Preco de VENDA nao e vazamento (mas citar preco em campanha e decisao do Fernando: ver o manual do CMO).
//   vazamentosDeCusto(texto) -> [{ trecho, motivo }]   (vazio = pode seguir para a revisao do Fernando)
//   avisoVazamento(lista)    -> frase curta para a tela e para o erro do servidor ("" quando nao ha nada)
//   mencoesDeRT / avisoRT    -> RT, comissao e reserva tecnica (BIB-0105 pendente: so a direcao envia)
//   conferirMensagemExterna  -> a trava completa de uma mensagem para fora (qualquer tipo, nao so prospeccao)
// Usado em: preparar e enviar mensagens (api/notificacoes.ts recusa), Caixa de saida e telas de modelos (aviso).

// Termos procurados no texto sem acento e em minusculas. Especificos de proposito: "custo-beneficio",
// "sem custo para o escritorio" e "evita custo de retrabalho" continuam livres.
const REGRAS = [
  [/\bmarge(m|ns)\b/g, "margem"],
  [/\bmark[\s-]?ups?\b/g, "markup"],
  [/\blucr\w*/g, "lucro"], // lucro, lucros, lucramos, lucrar, lucratividade
  [/\b(valor|valores|preco|precos) de nota\b/g, "valor de nota"],
  [/\bprecos? (de|do|da) (compra|custo|fabrica|fornecedor|distribuidor|importacao)\b/g, "preço de compra"],
  [/\bcustos? (unitario|medio|real|interno|fob|cif|landed|de (compra|aquisicao|importacao|fabrica)|(do|dos|da|das) (produtos?|equipamentos?|itens?|item|materia(l|is)|fornecedor(es)?|fabricante|importacao))\b/g, "custo interno"],
  [/\b(nossos?|meus?) custos?\b/g, "custo interno"],
  [/\blanded cost\b/g, "custo interno"],
  [/\bdescontos? (do|de|dos|da) (fornecedor|fornecedores|fabricante|distribuidor)\b/g, "desconto de fornecedor"],
  [/\b(pago|pagamos|pagou|paga) (ao|aos|a|para o|para a) (fornecedor|fornecedores|fabricante|distribuidor)\b/g, "valor pago ao fornecedor"],
  [/\bcompr(amos|ado|ada|ados|adas) por (r\$ ?)?\d/g, "preço de compra"],
  [/\b(fob|cif)\b/g, "custo de importação (FOB/CIF)"],
  // "20% acima do custo", "markup sobre o custo", "cobramos em cima do custo"
  [/\b(acima|sobre|em cima) d[oe] (nosso )?custos?\b/g, "margem sobre o custo"],
];

// RT, comissao e reserva tecnica ao arquiteto: a regra depende do advogado (BIB-0105). Nao e vazamento de custo, mas
// so a direcao manda mensagem externa que toque no assunto.
const REGRAS_RT = [
  [/\brts?\b/g, "RT"],
  // "R.T.", "R. T." (sem pegar "Dr. Tiago": o r tem que comecar a palavra e o t nao pode seguir com letra)
  [/\br\.\s?t\.?(?![a-z0-9])/g, "RT"],
  [/\breservas? tecnicas?\b/g, "reserva técnica"],
  // "comissionamento" (entrega tecnica do sistema) nao conta
  [/\bcomiss(ao|oes)\b/g, "comissão"],
  [/\bbonifica\w*/g, "bonificação"],
  [/\brepass\w* (ao|aos|a|as|para o|para os|para a|para as|do|dos) (escrit|arquit|designer|especific|profission)\w*/g, "repasse ao escritório"],
];

// O tipo NAO decide se a mensagem e interna (um "interna" para arq@... vai para fora): so o destino decide. Sem destino,
// so o e-mail avulso/interno ainda em rascunho passa (ex.: o resumo do dia); WhatsApp sem numero escolhe o contato no app.
const TIPOS_SEM_DESTINO = new Set(["avulsa", "interna"]);
export const DOMINIOS_VOICE = ["voiceambientesinteligentes.com"];

/** Mesma posicao de cada letra, sem acento e minuscula (o trecho devolvido sai do texto original). */
function semAcento(texto) {
  let s = "";
  for (const ch of texto) {
    const n = ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    s += n.length === ch.length ? n : ch.toLowerCase().slice(0, ch.length).padEnd(ch.length, " ");
  }
  return s;
}

function procurar(texto, regras) {
  const original = String(texto ?? "");
  if (!original.trim()) return [];
  const base = semAcento(original);
  const achados = [];
  for (const [re, motivo] of regras) {
    re.lastIndex = 0;
    for (const m of base.matchAll(re)) achados.push({ inicio: m.index, trecho: original.slice(m.index, m.index + m[0].length), motivo });
  }
  return achados.sort((a, b) => a.inicio - b.inicio).map(({ trecho, motivo }) => ({ trecho, motivo }));
}

/** Trechos do texto que expoem custo, margem ou preco de compra. */
export function vazamentosDeCusto(texto) {
  return procurar(texto, REGRAS);
}

/** Trechos que falam de RT, comissao ou reserva tecnica (assunto que depende do advogado: BIB-0105). */
export function mencoesDeRT(texto) {
  return procurar(texto, REGRAS_RT);
}

/** Aviso de RT/comissao para a tela e para o erro do servidor ("" quando nao ha nada). */
export function avisoRT(lista = []) {
  if (!lista.length) return "";
  const trechos = [...new Set(lista.map((x) => `"${x.trecho}"`))].slice(0, 5).join(", ");
  return `O texto fala de RT, comissão ou reserva técnica (${trechos}). Essa regra ainda depende do advogado (BIB-0105): só a direção envia mensagem externa sobre o assunto.`;
}

/** Destino interno da VOICE (dominio proprio ou o e-mail de quem esta mandando)? */
export function destinoInterno(destino, { dominios = DOMINIOS_VOICE, emails = [] } = {}) {
  const d = String(destino ?? "").trim().toLowerCase();
  if (!d.includes("@")) return false;
  if (emails.map((e) => String(e ?? "").trim().toLowerCase()).filter(Boolean).includes(d)) return true;
  return dominios.some((x) => d.endsWith(`@${x}`));
}

/**
 * Trava de material externo (preparo e envio de TODA mensagem para fora, nao so prospeccao):
 *   { tipo, canal, destinatario, textos: [assunto, corpo, destaques...] }, { emails: [e-mail de quem manda], enviando }
 *   -> { externa, custo: [...], rt: [...] }   custo bloqueia; rt bloqueia para quem nao e a direcao
 * Interna (passa sem conferencia): destino no dominio da VOICE ou o e-mail de quem manda/dos membros, e o e-mail avulso
 * ou interno ainda sem destino (ex.: o resumo do dia; o envio pelo VEOS exige destino e confere de novo). O tipo
 * "interna" com destino de fora e conferido como externo; WhatsApp e sempre conferido (o wa.me sem numero deixa
 * escolher qualquer contato). enviando=true (marcar como enviada): sem destino tambem e conferido (saiu para alguem).
 */
export function conferirMensagemExterna({ tipo = "avulsa", canal = "email", destinatario = null, textos = [] } = {}, opcoes = {}) {
  const semDestino = !String(destinatario ?? "").trim();
  const livreSemDestino = semDestino && !opcoes.enviando && String(canal) === "email" && TIPOS_SEM_DESTINO.has(String(tipo));
  const externa = String(canal) === "whatsapp" || (!destinoInterno(destinatario, opcoes) && !livreSemDestino);
  if (!externa) return { externa, custo: [], rt: [] };
  const texto = (Array.isArray(textos) ? textos : [textos]).map((t) => String(t ?? "")).join("\n");
  return { externa, custo: vazamentosDeCusto(texto), rt: mencoesDeRT(texto) };
}

/** Frase para a tela e para o erro: o que apareceu e como reescrever. */
export function avisoVazamento(lista = []) {
  if (!lista.length) return "";
  const trechos = [...new Set(lista.map((x) => `"${x.trecho}"`))].slice(0, 5).join(", ");
  return `O texto fala de custo interno (${trechos}). Material para arquiteto ou cliente não mostra custo, margem nem preço de compra: reescreva falando de benefício, prazo e processo.`;
}
