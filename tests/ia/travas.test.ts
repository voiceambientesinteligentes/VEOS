// Antes de gravar, o VEOS confere se o dia, a hora e o valor foram ditos pela pessoa (28/12/2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { diasDitos, disseAHora, disseODia, travaDeInvencao, valoresDitos } from "../../supabase/functions/_shared/ia/travas.ts";

const trava = (nome: string, args: Record<string, any>, falas: string, lido = "") => travaDeInvencao(nome, args, { falas, lido, hoje: "2026-12-28" });
const passa = (nome: string, args: Record<string, any>, falas: string, lido = "") => assert.equal(trava(nome, args, falas, lido), null, falas);

test("valores como se fala no Brasil", () => {
  const casos: [string, number][] = [["o aluguel de 8.200", 8200], ["oito mil e duzentos", 8200], ["8 mil e duzentos", 8200], ["2 mil e 500", 2500], ["R$ 1.234,56", 1234.56], ["mil e duzentos", 1200], ["cento e vinte e cinco", 125], ["1 milhão e 200 mil", 1200000], ["8,200", 8200], ["10 reais e 50 centavos", 10.5], ["três mil", 3000]];
  for (const [t, v] of casos) assert.ok(valoresDitos(t).includes(v), `${t}: ${valoresDitos(t)}`);
  assert.deepEqual(valoresDitos("lança o aluguel para mim"), []);
  assert.deepEqual(valoresDitos("aluguel 8.200 e veículo 1.900"), [8200, 1900]);
});

test("reconhece dia e hora ditos, inclusive falados", () => {
  for (const t of ["amanhã", "sexta de manhã", "dia 12", "12/01 às 9", "último dia do mês", "dia trinta e um", "5 de janeiro", "semana que vem"]) assert.ok(disseODia(t), t);
  for (const t of ["cria um evento na agenda", "marca com o Pedro"]) assert.ok(!disseODia(t), t);
  for (const t of ["às 12:00", "15h30", "meio-dia", "às três da tarde", "9 horas"]) assert.ok(disseAHora(t), t);
  for (const t of ["amanhã", "reunião de 1 hora amanhã", "cria um evento"]) assert.ok(!disseAHora(t), t);
  assert.deepEqual(diasDitos("todo dia 31"), [31]); assert.deepEqual(diasDitos("no último dia do mês"), [31]); assert.deepEqual(diasDitos("na sexta"), []);
});

test("aluguel do Fernando: valor e dia certos passam; vírgula fora do lugar e dia trocado voltam com o certo", () => {
  const fala = "lança o aluguel de 8.200 todo último dia do mês";
  passa("criar_conta_recorrente", { descricao: "Aluguel", valor: "8200.00", dia_vencimento: "31" }, fala);
  passa("criar_conta_recorrente", { descricao: "Aluguel", valor: "8200", dia_vencimento: "31" }, "aluguel de oito mil e duzentos, vence dia trinta e um");
  assert.match(trava("criar_conta_recorrente", { descricao: "Aluguel", valor: "8.2", dia_vencimento: "31" }, fala)!, /valor certo: 8200\.00/);
  assert.match(trava("criar_conta_recorrente", { descricao: "Aluguel", valor: "8200.00", dia_vencimento: "28" }, fala)!, /último dia do mês \(31\).*você usou dia 28/);
  assert.match(trava("criar_conta_recorrente", { descricao: "Aluguel", valor: "8200.00", dia_vencimento: "5" }, "lança o aluguel de 8.200 todo mês")!, /não disse o dia do vencimento/);
});

test("conta de uma vez: o vencimento vem da pessoa ou do boleto lido agora", () => {
  passa("criar_conta_a_pagar", { descricao: "Boleto", valor: "350", vencimento: "2026-12-30" }, "lança o boleto que chegou no e-mail", '{"trecho":"Boleto R$ 350,00 vencimento 30/12/2026"}');
  passa("criar_conta_a_pagar", { descricao: "Boleto", valor: "350", vencimento: "2027-01-02" }, "lança uma conta de 350 para sexta");
  passa("criar_conta_a_pagar", { descricao: "x", valor: "350", vencimento: "2027-02-28" }, "conta de 350 para o último dia de fevereiro");
  assert.match(trava("criar_conta_a_pagar", { descricao: "x", valor: "350", vencimento: "2026-12-30" }, "lança uma conta de 350")!, /não disse o vencimento/);
  assert.match(trava("criar_conta_a_pagar", { descricao: "x", valor: "350", vencimento: "2027-02-27" }, "conta de 350 para o último dia do mês")!, /último dia do mês/);
  passa("atualizar_conta_recorrente", { id: "aluguel", valor: "11550" }, "o aluguel subiu 10%");
});

test("agenda: nunca com dia ou hora inventados; reunião não vira tarefa nem registro", () => {
  passa("criar_evento", { titulo: "Reunião", inicio: "2026-12-29T12:00" }, "marca reunião com fornecedor amanhã às 12:00");
  assert.match(trava("criar_evento", { titulo: "Evento", inicio: "2026-12-24T09:00" }, "cria um evento na agenda")!, /não disse o dia nem a hora/);
  assert.match(trava("criar_evento", { titulo: "Reunião", inicio: "2026-12-29T09:00" }, "marca uma reunião amanhã")!, /não disse a hora/);
  passa("remarcar_evento", { id: "x", inicio: "2026-12-29T16:00" }, "passa a reunião para as 16h");
  assert.match(trava("remarcar_evento", { id: "x", inicio: "2026-12-29T16:00" }, "remarca a reunião")!, /para quando/);
  assert.match(trava("criar_tarefa", { titulo: "Reunião com fornecedor amanhã às 12:00" }, "reunião com fornecedor amanhã às 12:00")!, /AGENDA/);
  passa("criar_tarefa", { titulo: "Ligar para o fornecedor" }, "cria uma tarefa para ligar para o fornecedor");
});

test("conta a pagar nunca vira registro solto", () => {
  assert.match(trava("criar_registro", { setor: "financas", tipo: "conta", dados: { natureza: "A pagar" } }, "lança o aluguel")!, /criar_conta_recorrente/);
  passa("criar_registro", { setor: "financas", tipo: "conta", dados: { natureza: "A receber" } }, "registra a conta a receber");
  passa("criar_registro", { setor: "vendas", tipo: "parceiro", dados: {} }, "cadastra o escritório Studio X");
});
