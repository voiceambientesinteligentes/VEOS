// O QUE DA PARA PEDIR NA TELA ABERTA (25/12/2026): o modo voz e a conversa mostram tres pedidos prontos que combinam com o lugar
// onde a pessoa esta. Tocar pede na hora; por isso so entram perguntas e "abrir tela", nunca cadastrar, marcar ou enviar
// (tests/web/sugestoes.test.mjs confere). Sem DOM.
import { menuDoPerfil, secaoDaRota } from "./navegacao.js";

const POR_AREA = {
  ia: ["O que eu tenho para hoje?", "O que está atrasado?", "Abrir os alertas"],
  hoje: ["O que é mais urgente hoje?", "O que está atrasado?", "Resuma o meu dia"],
  orbita: ["Qual setor precisa de mim agora?", "O que está atrasado?", "Resuma a semana"],
  vender: ["Quais orçamentos estão parados?", "Para quem eu preciso ligar hoje?", "Como está o funil?"],
  operacao: ["O que falta para as próximas obras?", "O que precisa ser comprado?", "Quais obras estão em andamento?"],
  financeiro: ["O que vence nesta semana?", "Quem está com parcela atrasada?", "Como fica o caixa nas próximas semanas?"],
  empresa: ["Como está a empresa hoje?", "Quais tarefas estão atrasadas?", "O que mudou nesta semana?"],
  biblioteca: ["O que já decidimos sobre garantia?", "Quais decisões foram tomadas neste mês?", "O que precisa ser revisado?"],
  ajustes: ["O VEOS está funcionando bem?", "O que está desconectado?", "O que eu posso pedir para você?"],
};
// a pergunta mais util de algumas telas vem na frente das da area
const POR_TELA = {
  "#/agenda": "O que tenho na agenda esta semana?",
  "#/email": "Alguém respondeu meus e-mails?",
  "#/emails-clientes": "Chegou algum código da Amazon hoje?",
  "#/mensagens": "Quais mensagens faltam enviar?",
  "#/clientes": "Quais clientes estão com o cadastro incompleto?",
  "#/prospeccao": "Quais escritórios eu preciso retomar?",
  "#/instalacoes": "Qual casa está sem backup?",
  "#/estoque": "O que está acabando no estoque?",
  "#/contratos": "Quais contratos vencem em breve?",
  "#/visao": "Quanto eu vendi neste ano?",
  "#/setor/direcao": "O que espera uma decisão minha?",
  "#/setor/financas": "O que vence nesta semana?",
  "#/setor/marketing": "O que tem para publicar nesta semana?",
  "#/setor/operacoes": "Quais obras estão em andamento?",
  "#/setor/tecnologia": "Tem algum incidente aberto?",
  "#/setor/posvenda": "Quais chamados estão abertos?",
  "#/setor/pessoas": "Quais treinamentos vencem em breve?",
  "#/setor/secretaria": "O que tenho na agenda esta semana?",
};
const MENU = menuDoPerfil("direcao"); // so para achar a area da rota; quem nao tem acesso nem chega na tela
const FICHA = /^#\/(clientes|orcamentos|pedidos|projetos|instalacoes)\/[0-9a-f]{8}-[0-9a-f-]{27}$/i;

/** Tres pedidos para a rota aberta. `nome` = o titulo da pagina: numa ficha, o primeiro pedido e sobre quem esta nela. */
export function sugestoesDaTela(rota, nome = "") {
  const r = String(rota ?? "").split("?")[0], n = String(nome ?? "").trim();
  const primeiro = FICHA.test(r) ? (n ? `Tudo sobre ${n}` : null) : POR_TELA[r];
  const area = POR_AREA[secaoDaRota(r, MENU)?.id] ?? POR_AREA.ia;
  return [...new Set([primeiro, ...area].filter(Boolean))].slice(0, 3);
}
export const TODAS = [...Object.values(POR_AREA).flat(), ...Object.values(POR_TELA)];
