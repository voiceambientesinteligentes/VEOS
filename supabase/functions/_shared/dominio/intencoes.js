// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/intencoes.js - nao editar a mao.
// INTENCOES: "o que a pessoa quer fazer" -> a tela certa. Usado pela busca global (Ctrl K: sugere ao digitar, mesmo com erro de
// escrita) e pela IA VEOS ("preciso fazer orcamento" abre a tela de orcamento novo). Sem DOM.
// `palavras` = como a pessoa fala (sem acento); `exemplo` = a frase que aparece como sugestao.

export const INTENCOES = [
  { id: "orcamento_novo", frase: "Fazer um orçamento", exemplo: "preciso fazer um orçamento", href: "#/orcamentos/novo", palavras: "orcamento orcar proposta cotacao montar preco novo fazer cliente pedir" },
  { id: "orcamento_aprovar", frase: "Aprovar ou devolver um orçamento", exemplo: "aprovar orçamento", href: "#/orcamentos", palavras: "aprovar devolver aguardando direcao alcada autorizar orcamento desconto" },
  { id: "cliente_novo", frase: "Cadastrar um cliente", exemplo: "cadastrar um cliente", href: "#/clientes?novo=1", palavras: "cliente cadastrar novo cadastro contato obra" },
  { id: "lead_novo", frase: "Anotar um contato que chegou (lead)", exemplo: "chegou um contato novo", href: "#/contato", palavras: "lead contato chegou ligou telefone interessado novo anotar recado" },
  { id: "email_ver", frase: "Ver os e-mails recebidos", exemplo: "ver os e-mails que chegaram", href: "#/email", palavras: "email emails recebidos chegou caixa entrada gmail responder codigo amazon inbox" },
  { id: "email_enviar", frase: "Revisar e enviar mensagens preparadas", exemplo: "enviar e-mail", href: "#/mensagens", palavras: "email enviar mandar mensagem caixa saida rascunho whatsapp aprovar envio" },
  { id: "email_modelo", frase: "Usar um modelo de e-mail para arquitetos", exemplo: "modelo de e-mail", href: "#/modelos", palavras: "email modelo template apresentacao arquiteto prospeccao" },
  { id: "email_cliente", frase: "Criar o e-mail de um cliente", exemplo: "criar e-mail do cliente", href: "#/emails-clientes?novo=1", palavras: "email cliente criar novo endereco voice conta amazon alexa codigo casa predio apartamento" },
  { id: "alexa", frase: "Criar o e-mail e o roteiro da Alexa de um cliente", exemplo: "e-mail da alexa do cliente", href: "#/alexa", palavras: "alexa amazon email conta cliente roteiro rotinas dispositivos implantacao casa" },
  { id: "agenda", frase: "Marcar uma reunião ou visita", exemplo: "marcar reunião", href: "#/agenda?novo=1", palavras: "agenda reuniao marcar visita compromisso calendario horario agendar" },
  { id: "tarefas", frase: "Ver o que fazer hoje", exemplo: "o que tenho para hoje", href: "#/hoje", palavras: "hoje fazer tarefas pendencias prioridades alertas dia" },
  { id: "fornecedor_novo", frase: "Cadastrar um fornecedor", exemplo: "cadastrar fornecedor", href: "#/fornecedores?novo=1", palavras: "fornecedor cadastrar novo compra distribuidor" },
  { id: "compra_nova", frase: "Fazer uma compra", exemplo: "fazer uma compra", href: "#/compras/nova", palavras: "compra comprar pedido fornecedor requisicao" },
  { id: "produto_novo", frase: "Cadastrar um produto", exemplo: "cadastrar produto", href: "#/produtos?novo=1", palavras: "produto cadastrar novo catalogo item foto" },
  { id: "caixa", frase: "Ver o caixa e o financeiro", exemplo: "como está o caixa", href: "#/cfo/caixa", palavras: "caixa financeiro dinheiro saldo extrato contas pagar receber" },
  { id: "diretor", frase: "Perguntar a um diretor", exemplo: "perguntar ao diretor financeiro", href: "#/diretores", palavras: "perguntar diretor cfo cso cmo coo cio opiniao conselho duvida" },
  { id: "ia", frase: "Pedir qualquer coisa à IA VEOS", exemplo: "pedir para a IA", href: "#/ia", palavras: "ia veos assistente voz pedir comando conversar falar" },
  { id: "manual", frase: "Ver como comandar o VEOS", exemplo: "como comandar o veos", href: "#/manual-dono", palavras: "manual ajuda como comandar frases exemplos tutorial" },
];

const norm = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/([a-z0-9])-(?=[a-z0-9])/g, "$1");

/** Itens para a busca: cada intencao vira um item "Fazer" (titulo = a frase, extra = as palavras). */
export const itensDeIntencao = (permitido = () => true) => INTENCOES.filter((i) => permitido(i.href)).map((i) => ({ titulo: i.frase, extra: i.palavras, href: i.href, tipo: "Fazer" }));

/** Sugestoes para a caixa de busca vazia (com exemplos de como escrever). */
export const exemplosDeBusca = (permitido = () => true, n = 6) => INTENCOES.filter((i) => permitido(i.href)).slice(0, n).map((i) => ({ titulo: i.exemplo, extra: i.frase, href: i.href, tipo: "Exemplo" }));

/**
 * A fala e um desejo geral (sem dados concretos) que uma tela resolve? "preciso fazer um orçamento" -> orcamento novo.
 * Com nome, numero, e-mail ou frase longa (ex.: "Cadastre o lead Maria Souza, 47 99999-1234") NAO casa: isso vai para a IA executar.
 */
export function intencaoDaFala(bruto) {
  const texto = String(bruto ?? "").trim();
  const palavras = texto.split(/\s+/).filter(Boolean);
  if (!palavras.length || palavras.length > 6) return null;
  if (/\d|@/.test(texto)) return null;
  if (palavras.slice(1).some((p) => /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]/.test(p))) return null; // nome proprio no meio
  const t = norm(texto);
  const GATILHO = {
    orcamento_novo: /\b(fazer|montar|criar|novo|nova)\b.*\b(orcamento|proposta)\b|\b(preciso de|quero|queria) (um|uma)\b.*\b(orcamento|proposta)\b|\b(orcamento|proposta)\b.*\b(novo|nova)\b|\borcar\b/,
    cliente_novo: /\b(cadastrar|cadastro|novo|criar|incluir)\b.*\bcliente\b/,
    lead_novo: /\b(chegou|ligou|anotar)\b.*\b(contato|lead|cliente|alguem)\b|\bnovo (contato|lead)\b/,
    email_ver: /\b(ver|abrir|abra|mostrar|onde)\b.*\b(emails?|caixa de entrada)\b|\bemails? (que )?(chegaram|recebidos)\b/,
    agenda: /\b(marcar|agendar|marque|agende)\b.*\b(reuniao|visita|compromisso)\b/,
    fornecedor_novo: /\b(cadastrar|novo|criar)\b.*\bfornecedor\b/,
    produto_novo: /\b(cadastrar|novo|criar)\b.*\bproduto\b/,
    tarefas: /\b(o que (tenho|fazer|preciso)|minhas tarefas)\b.*\bhoje\b|\bpara hoje\b/,
  };
  for (const i of INTENCOES) if (GATILHO[i.id]?.test(t)) return i;
  return null;
}
