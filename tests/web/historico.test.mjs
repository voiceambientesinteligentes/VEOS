import { test } from "node:test";
import assert from "node:assert/strict";
import { camposAlterados, linhaHistorico, passoDaFicha } from "../../apps/web/js/domain/historico.js";

test("histórico: lista os campos tocados, com dados legíveis", () => {
  assert.deepEqual(camposAlterados({ titulo: "x", estado: "novo", prazo: "2026-11-10", dados: { nome_contato: "A", tipo_imovel: "casa" } }), ["título", "prazo", "nome do contato", "tipo de imóvel"]);
  assert.deepEqual(camposAlterados(null), []);
});
test("histórico: texto de criação, mudança de estado e alteração simples", () => {
  const em = "2026-11-05T15:30:00Z";
  assert.match(linhaHistorico({ acao: "criado", para_estado: "novo", mudancas: {}, usuario: "Fernando", em }), /12:30 · Fernando · criado como "Novo"/);
  assert.match(linhaHistorico({ acao: "alterado", de_estado: "novo", para_estado: "em_contato", mudancas: { estado: "em_contato", dados: { proximo_contato: "x" } }, usuario: "Ana", em }), /estado: Novo → Em contato · campos: próximo contato/);
  assert.match(linhaHistorico({ acao: "alterado", de_estado: "novo", para_estado: "novo", mudancas: { titulo: "t" }, usuario: null, em }), /sistema · alterado · campos: título/);
});
test("histórico mostra O QUE mudou: campo = novo valor (data, dinheiro, opção e texto longo legíveis)", () => {
  const em = "2026-12-22T15:30:00Z";
  const l = linhaHistorico({ acao: "alterado", de_estado: "visita", para_estado: "proposta", mudancas: { estado: "proposta", valor: "150000.00", dados: { data_proximo_passo: "2027-01-10", fase_obra: "pronto_reforma", proximo_passo: "Enviar a proposta revisada com o novo escopo de automação" } }, usuario: "Ana", em }, { data_proximo_passo: "Data do próximo passo" });
  assert.match(l, /estado: Visita → Proposta · campos: valor = R\$ 150\.000,00; Data do próximo passo = 10\/01\/2027; fase da obra = Pronto ou em reforma; próximo passo = Enviar a proposta revisada com o novo e…/);
});
test("cadastro interno: de → para por campo; criado e arquivado sem diferenças", async () => {
  const { diferencas, linhaHistoricoCadastro } = await import("../../apps/web/js/domain/historico.js");
  assert.deepEqual(diferencas({ nome: "A", validade: "2026-12-01" }, { nome: "A", validade: "2027-12-01", local: "Sala" }), ["validade: 01/12/2026 → 01/12/2027", "local: (vazio) → Sala"]);
  const em = "2026-12-22T15:30:00Z";
  assert.match(linhaHistoricoCadastro({ acao: "atualizado", dados_antes: { nome: "A" }, dados_depois: { nome: "B" }, usuario: "Fernando", em }, { nome: "Nome" }), /Fernando · alterou · Nome: A → B/);
  assert.match(linhaHistoricoCadastro({ acao: "arquivado", usuario: "Fernando", nota: "não usa mais", em }), /arquivou · não usa mais/);
});

const passo = (acao, detalhe, resto) => { const { acao: nome, partes } = passoDaFicha({ acao, detalhe, ...resto }); return [nome, ...partes].join(" · "); };
test("ficha do pedido: cada passo do banco vira frase, com dinheiro, data e o que sobrou", () => {
  assert.equal(passo("criado", { orcamento: "ORV-00007", total: "5000.00" }), "Criado · do orçamento ORV-00007 · total de R$ 5.000,00");
  assert.equal(passo("confirmado", { faltas: [{ nome: "Hub", falta: "2.5" }, { nome: "Sensor", falta: 1 }] }), "Confirmado · falta no estoque: Hub (2,5), Sensor (1)");
  assert.equal(passo("confirmado", { faltas: [] }), "Confirmado · nada falta no estoque");
  assert.equal(passo("parcela_recebida", { numero: 1, valor: "1000.00", data: "2026-12-12", valor_parcela: "1500.00", modo: "parcial", saldo: "500.00", parcela_saldo: 4 }),
    "Parcela recebida · parcela 1 · R$ 1.000,00 · em 12/12/2026 · a parcela era de R$ 1.500,00 · faltaram R$ 500,00, na parcela 4");
  assert.equal(passo("parcela_recebida", { numero: 3, valor: "1500.00", data: "2026-12-12" }), "Parcela recebida · parcela 3 · R$ 1.500,00 · em 12/12/2026");
  assert.equal(passo("nota_fiscal", { tipo: "NF-e", numero: "123", valor: "30000.00", total_nf: "45000.00" }), "Nota fiscal registrada · NF-e nº 123 · R$ 30.000,00 · notas do pedido somam R$ 45.000,00");
  assert.equal(passo("rt_definida", { rt_pct: "10.00", comissao_pct: "5.50", rt_quando: "parcelas" }), "RT e comissão definidas · RT de 10% · comissão de 5,5% · pagas a cada parcela recebida");
  assert.equal(passo("aceite", { data: "2026-12-20", garantia_ate: "2027-12-20", anterior: null }), "Aceite do cliente · 20/12/2026 · garantia até 20/12/2027");
  assert.equal(passo("entregue", null), "Entregue");
});
test("ficha de compra, cadastro, contrato e orçamento: campo pelo nome da tela; o cadastro inteiro não se repete no histórico", () => {
  assert.equal(passo("paga", { data: "2026-12-12", valor: 900, valor_conta: 1000, modo: "parcial", saldo: 100, conta_saldo: "x" }), "Conta paga · R$ 900,00 · em 12/12/2026 · a conta era de R$ 1.000,00 · faltaram R$ 100,00, em uma conta nova");
  assert.equal(passo("criado", { nome: "Cliente TESTE", documento: "123", telefone: "47999", tipo: "pf" }), "Criado");
  assert.equal(passo("alterado", { campos: ["fase_obra", "observacao", "tipo_imovel"] }), "Dados alterados · fase da obra, observação, tipo de imóvel");
  assert.equal(passo("suspenso", { campos: ["estado"], motivo: "cliente pediu" }), "Suspenso · motivo: cliente pediu");
  assert.equal(passo("recebida", { competencia: "2026-12-01", valor: "350.00", data: "2026-12-10" }), "Mensalidade recebida · mês 12/2026 · R$ 350,00 · em 10/12/2026");
  assert.equal(passo("nova_versao", { versao: 2, total: "42000.00", alcada: "DIRECAO" }), "Nova versão · versão 2 · total de R$ 42.000,00 · precisa da direção");
});
test("Biblioteca: setor, tipo e estado como a tela chama; passo desconhecido ainda sai em palavras, nunca em código", () => {
  const nomes = { setor: (s) => ({ financas: "Financeiro" })[s] ?? s, tipo: (t) => ({ decisao: "Decisão" })[t] ?? t, estado: (e) => ({ em_analise: "Em análise", aberta: "Aberta", vigente: "Vigente" })[e] ?? e };
  const ler = (x) => { const r = passoDaFicha(x, nomes); return [r.acao, ...r.partes].join(" · "); };
  assert.equal(ler({ acao: "criado", para_estado: "vigente", detalhe: { tipo: "decisao" } }), "Registro criado · decisão · vigente");
  assert.equal(ler({ acao: "estado", de_estado: "aberta", para_estado: "em_analise", detalhe: { motivo: "vamos ver" } }), "Situação mudou · Aberta → Em análise · motivo: vamos ver");
  assert.equal(ler({ acao: "parecer_pedido", detalhe: { setor: "financas", participacao: "aprovador" } }), "Parecer pedido · Financeiro · para aprovar");
  assert.equal(ler({ acao: "passo_que_ainda_nao_existe", detalhe: {} }), "Passo que ainda não existe");
});
