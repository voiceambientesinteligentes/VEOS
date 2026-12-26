// Funil comercial (CSO-05): quadro, leads, agenda, ficha e "+ Adicionar negocio", com a API simulada (dados TESTE).
import { api } from "../js/data/api.js";
import { telaFunil } from "../js/ui/views/funil.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "quadro";
const dia = (n, hora = "12:00") => new Date(Date.parse(`${new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)}T${hora}:00-03:00`) + n * 86_400_000).toISOString();
const U = "99999999-9999-9999-9999-999999999999";
const R = [
  { id: "11111111-1111-1111-1111-111111111111", tipo: "oportunidade", titulo: "Projeto Família TESTE", estado: "visita", valor: "185000.00", dados: { cliente_nome: "Família TESTE", valor_estimado: "185000.00", proximo_passo: "Visita técnica", data_proximo_passo: dia(1).slice(0, 10), tipo_imovel: "casa_alto_padrao", fase_obra: "acabamento" }, atualizado_em: dia(-1) },
  { id: "22222222-2222-2222-2222-222222222222", tipo: "oportunidade", titulo: "Projeto Apartamento TESTE com um nome bem comprido para quebrar a linha", estado: "proposta", valor: null, dados: { cliente_nome: "Apto TESTE" }, atualizado_em: dia(-2) },
  { id: "33333333-3333-3333-3333-333333333333", tipo: "lead", titulo: "Lead TESTE Carla", estado: "novo", dados: { nome_contato: "Carla", telefone: "(47) 99999-0000", origem: "indicacao_arquiteto", tipo_imovel: "casa_alto_padrao" }, atualizado_em: dia(0) },
];
const A = [
  { id: "a1", registro_id: R[0].id, tipo: "visita", titulo: "Visita técnica na obra", quando: dia(1, "10:00"), estado: "agendada", responsavel: U, lembrete_min: 30 },
  { id: "a2", registro_id: R[1].id, tipo: "ligacao", titulo: "Ligar sobre a proposta", quando: dia(-1, "15:00"), estado: "agendada", responsavel: U, lembrete_min: null },
  { id: "a3", registro_id: R[0].id, tipo: "whatsapp", titulo: "Mandar fotos", quando: dia(-3), estado: "feita", resultado: "enviado", responsavel: U },
];
const vazio = caso === "vazio", reabrir = caso === "reabrir";
if (reabrir) R.push({ id: "55555555-5555-5555-5555-555555555555", tipo: "oportunidade", titulo: "Negócio perdido TESTE", estado: "perdida", valor: "90000.00", dados: { cliente_nome: "Cliente TESTE" }, atualizado_em: dia(-4) });
const criados = [];
Object.assign(api, {
  funil: async () => ({ agora: new Date().toISOString(), registros: vazio ? [] : R, atividades: vazio ? [] : A, pessoas: [{ user_id: U, nome: "Pessoa TESTE", papel: "vendas" }] }),
  funilAtividades: async () => ({ atividades: A.filter((a) => a.registro_id === R[0].id), pessoas: [{ user_id: U, nome: "Pessoa TESTE" }] }),
  registroHistorico: async () => ({ historico: [{ acao: "criado", para_estado: "qualificacao", usuario: "Pessoa TESTE", em: dia(-5), mudancas: {} }, { acao: "alterado", de_estado: "qualificacao", para_estado: "visita", usuario: "Pessoa TESTE", em: dia(-1), mudancas: { estado: "visita" } }] }),
  clientes: async () => ({ clientes: [{ id: "c1", codigo: "CLI-00001", nome: "Cliente TESTE Silva" }] }),
  criarRegistro: async (d) => { criados.push(d); return { id: "44444444-4444-4444-4444-444444444444" }; },
  funilCriarAtividade: async (d) => { criados.push(d); return { id: "a9" }; },
  alterarRegistro: async (id, d) => { criados.push({ id, ...d }); return {}; },
});

rodar(async (v) => {
  const t = () => v.textContent;
  const exigir = (...xs) => { for (const x of xs) if (!t().includes(x)) throw new Error(`falta: ${x}`); };
  const clicar = (texto) => { const b = [...v.querySelectorAll("button")].find((x) => x.textContent === texto); if (!b) throw new Error(`sem botão ${texto}`); b.click(); };
  const esperar = (ms = 40) => new Promise((r) => setTimeout(r, ms));
  await telaFunil(v, { user_id: U, papel: reabrir ? "direcao" : "vendas" });
  if (caso === "vazio") {
    exigir("Nenhum negócio ainda", "+ Adicionar negócio", "valor: sem dados"); // o titulo "Funil comercial" fica no topo da pagina
  } else if (caso === "quadro") {
    exigir("Qualificação", "Visita", "Proposta", "Projeto Família TESTE", "R$ 185.000,00", "Visita técnica na obra", "Atrasada", "Ligar sobre a proposta", "Mover para…");
  } else if (caso === "leads") {
    clicar("Leads");
    exigir("Lead TESTE Carla", "Indicação de arquiteto", "Sem próxima atividade");
  } else if (caso === "agenda") {
    clicar("Agenda");
    exigir("Agenda de atividades", "Atrasadas", "Amanhã", "Visita técnica na obra", "Reagendar", "Feitas e canceladas");
  } else if (caso === "ficha") {
    [...v.querySelectorAll(".funil-titulo")].find((b) => b.textContent === "Projeto Família TESTE").click();
    await esperar(60);
    exigir("Negócio · Visita", "Atividades", "Mandar fotos", "Resultado: enviado", "Histórico", "estado: Qualificação → Visita", "+ Atividade");
  } else if (reabrir) {
    // negocio perdido arrastado para outra etapa: o motivo se escreve no proprio cartao, e clicar no campo nao abre a ficha por cima
    const cartao = [...v.querySelectorAll(".funil-cartao")].find((c) => c.textContent.includes("Negócio perdido TESTE")), dataTransfer = new DataTransfer();
    const mouse = (alvo, tipo) => alvo.dispatchEvent(new DragEvent(tipo, { bubbles: true, cancelable: true, dataTransfer }));
    mouse(cartao, "dragstart"); mouse(v.querySelector('.funil-coluna[aria-label="Proposta"]'), "drop"); mouse(cartao, "dragend");
    const motivo = cartao.querySelector(".frase");
    if (!motivo) throw new Error("devia pedir o motivo no próprio cartão");
    motivo.click(); await esperar(60);
    if (v.querySelector(".funil-gaveta:not([hidden])")) throw new Error("clicar no campo do motivo abriu a ficha por cima");
    motivo.value = "Cliente voltou a negociar"; clicar("Reabrir"); await esperar(60);
    if (criados[0]?.estado !== "proposta" || criados[0].motivo !== "Cliente voltou a negociar") throw new Error(`reabertura errada ${JSON.stringify(criados)}`);
  } else if (caso === "novo-negocio") {
    clicar("+ Adicionar negócio");
    await esperar();
    v.querySelector("#ng-cliente").value = "Cliente TESTE Silva";
    v.querySelector("#ng-imovel").value = "casa_alto_padrao";
    v.querySelector("#ng-fase").value = "acabamento";
    v.querySelector("#ng-valor").value = "150.000,00";
    v.querySelector("#ng-passo").value = "Visita na obra";
    v.querySelector("#ng-valor").closest("form").dispatchEvent(new Event("submit", { cancelable: true }));
    await esperar(80);
    const reg = criados[0], at = criados[1];
    if (!reg || reg.tipo !== "oportunidade" || reg.valor !== "150000.00" || reg.dados.cliente_ref !== "CLI-00001") throw new Error(`registro errado ${JSON.stringify(criados)}`);
    if (!at || at.tipo !== "follow_up" || at.registro_id !== "44444444-4444-4444-4444-444444444444") throw new Error(`atividade não agendada ${JSON.stringify(criados)}`);
  }
});
