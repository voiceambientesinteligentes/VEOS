// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/tour.js - nao editar a mao.
// TOUR GUIADO DO PRIMEIRO ACESSO (21/12/2026). O VEOS começa como uma empresa nova: só os produtos e os orçamentos do Zoho
// ficam no sistema; todo o resto é preenchido aqui, passo a passo ("12/83"). Regras PURAS (sem DOM/rede), as mesmas no servidor e na tela.
// Cada passo é: PERGUNTA (da entrevista, grava em entrevista_respostas), AÇÃO (algo a configurar numa tela, detectado pelo sistema)
// ou MAIS (opcional: "+ adicionar" quando precisar; o sistema funciona sem ele e NADA é cadastrado por nós agora).
import { ROTEIRO } from "./entrevista.js";

export const ACOES = [
  { id: "a-equipe", bloco: "Pessoas e acesso", titulo: "Convide a equipe e defina o papel de cada pessoa", texto: "Quem vai usar o VEOS, em qual diretoria, e o que cada pessoa pode ver. Cada convite cria um acesso novo; ninguém entra sem você convidar.", rota: "#/sistema/usuarios", sinal: "equipe" },
  { id: "a-email", bloco: "Comunicação", titulo: "Conecte o e-mail de envio", texto: "Sem isso o VEOS prepara os e-mails mas não consegue enviar. Brevo (e-mail bonito, com aviso de entregue e aberto) e/ou Gmail.", rota: "#/integracoes", sinal: "email" },
  { id: "a-funcoes", bloco: "Organização", titulo: "Cadastre as funções da empresa e quem substitui cada uma", texto: "Cada função com missão, competências e um substituto. Pode começar por 3 ou 4 funções e completar depois.", rota: "#/cadastros", sinal: "funcoes" },
  { id: "a-cfo", bloco: "Financeiro", titulo: "Preencha os parâmetros do CFO", texto: "Imposto, horas, custo do dólar e despesas de venda. O CFO usa isso para dizer se um orçamento tem margem. Sem preencher, ele responde LACUNA em vez de inventar.", rota: "#/cfo/formulario", sinal: "formulario_cfo" },
  { id: "a-zoho", bloco: "Produtos e orçamentos", titulo: "Conferir os produtos e os orçamentos que vieram do Zoho", texto: "É a única coisa que já está no VEOS. Confira se os produtos e os orçamentos aparecem; o resto do Zoho não é usado.", rota: "#/produtos", sinal: "produtos" },
  { id: "a-meta", bloco: "Metas", titulo: "Registre a primeira meta da semana", texto: "Uma meta com planejado, realizado e a fonte do número. Sem dado, o painel mostra 'sem base' (nunca zero).", rota: "#/gestao?aba=metas", sinal: "metas", opcional: true },
  { id: "m-conta", bloco: "Financeiro", titulo: "+ Adicionar a primeira conta bancária", texto: "A empresa começa zerada. Quando quiser acompanhar o caixa, adicione uma conta e depois um extrato. Nada é cadastrado agora.", rota: "#/cfo/caixa", sinal: "conta", opcional: true, mais: true },
  { id: "m-entrada", bloco: "Financeiro", titulo: "+ Adicionar um projeto que vai gerar entrada de dinheiro", texto: "Projeto em andamento ou a receber. Nada é cadastrado agora: adicione só quando existir.", rota: "#/projetos", sinal: "projeto", opcional: true, mais: true },
  { id: "m-pagar", bloco: "Financeiro", titulo: "+ Adicionar uma conta a pagar", texto: "Conta, compra ou despesa com vencimento. Adicione quando surgir.", rota: "#/contas-pagar", sinal: "conta_pagar", opcional: true, mais: true },
  { id: "a-push", bloco: "Comunicação", titulo: "Ative os avisos no celular", texto: "Para receber alertas importantes mesmo com o VEOS fechado.", rota: "#/conta", sinal: "push", opcional: true },
];

/** Todos os passos, na ordem: boas-vindas, perguntas obrigatórias da entrevista (por seção) e as ações. */
export function montarPassos() {
  const passos = [{ id: "inicio", tipo: "inicio", bloco: "Bem-vindo", titulo: "Vamos preparar o VEOS para a VOICE", texto: "Em poucos passos você diz ao sistema como a empresa funciona. Dá para parar a qualquer hora e continuar depois: tudo fica salvo. A empresa começa zerada: só os produtos e os orçamentos do Zoho estão aqui." }];
  for (const s of ROTEIRO) for (const q of s.perguntas) if (q.obrigatoria) passos.push({ id: q.id, tipo: "pergunta", bloco: s.titulo, titulo: q.pergunta, texto: q.por_que, pergunta_id: q.id });
  for (const a of ACOES) passos.push({ ...a, tipo: a.mais ? "mais" : "acao" });
  return passos;
}

/** Estado de cada passo: feito | pulado | pendente. `sinais` = {equipe:true, email:true...} detectados pelo servidor. */
export function statusDosPassos(passos, { respondidas = [], progresso = [], sinais = {} } = {}) {
  const resp = new Set(respondidas);
  const prog = new Map(progresso.map((p) => [p.passo_id, p.estado]));
  return passos.map((p) => {
    let estado = "pendente";
    if (p.tipo === "inicio") estado = prog.get(p.id) === "concluido" ? "feito" : "pendente";
    else if (p.tipo === "pergunta") estado = resp.has(p.pergunta_id) ? "feito" : prog.get(p.id) === "pulado" ? "pulado" : "pendente";
    else estado = sinais[p.sinal] ? "feito" : prog.get(p.id) === "concluido" ? "feito" : prog.get(p.id) === "pulado" ? "pulado" : "pendente";
    return { ...p, estado };
  });
}

export function resumoDoTour(status) {
  const total = status.length;
  const feitos = status.filter((s) => s.estado === "feito").length;
  const pulados = status.filter((s) => s.estado === "pulado" && !s.opcional).length;
  const pendentes = status.filter((s) => s.estado === "pendente" && !s.opcional).length;
  const opcionaisAbertos = status.filter((s) => s.opcional && s.estado !== "feito").length;
  const atual = status.findIndex((s) => s.estado === "pendente");
  return { total, feitos, pulados, pendentes, opcionaisAbertos, atual: atual === -1 ? null : atual, pronto: pendentes === 0 };
}
