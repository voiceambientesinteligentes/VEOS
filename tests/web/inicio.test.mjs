// Tela inicial: periodos, ponto de equilibrio em obras, comercial, extrato e contas.
import assert from "node:assert/strict";
import { test } from "node:test";
import { andar, comercial, contas, diasUteis, equilibrio, extrato, feriados, juntarOrcamentos, periodo, ticketMedio } from "../../apps/web/js/domain/inicio.js";
import { rotaInicial } from "../../apps/web/js/data/navegacao.js";

const HOJE = "2026-12-29";
const orc = juntarOrcamentos(
  [{ numero: "E1", cliente: "A", total: 30000, status: "accepted", data: "2026-12-10" }, { numero: "E2", cliente: "B", total: 10000, status: "declined", data: "2026-12-11" }, { numero: "E3", cliente: "C", total: 5000, status: "sent", data: "2025-01-05" }],
  [{ id: "x", numero: "O1", cliente_nome: "D", valor_total: "20000", estado: "aceito", criado_em: "2026-11-01T12:00:00Z", decidido_em: "2026-12-30T01:00:00Z" }, { id: "y", numero: "O2", cliente_nome: "E", valor_total: "8000", estado: "enviado", criado_em: "2026-12-20T12:00:00Z" }]);

test("periodos e passos (nunca passam de hoje)", () => {
  assert.deepEqual(periodo("mes", HOJE), { de: "2026-12-01", ate: "2026-12-31", rotulo: "dezembro de 2026" });
  assert.equal(periodo("ano", HOJE).de, "2026-01-01");
  assert.equal(andar("mes", "2026-03-31", -1, HOJE), "2026-02-01");
  assert.deepEqual(periodo("tri", HOJE), { de: "2026-10-01", ate: "2026-12-31", rotulo: "4º trimestre de 2026" });
  assert.deepEqual(periodo("sem", "2026-02-10"), { de: "2026-01-01", ate: "2026-06-30", rotulo: "1º semestre de 2026" });
  assert.equal(andar("tri", HOJE, -1, HOJE), "2026-09-01");
  assert.equal(andar("tri", HOJE, 1, HOJE), HOJE);
  assert.equal(diasUteis("2026-12-01", "2026-12-31"), 22); // sem o Natal
  assert.deepEqual([2026, 2027].map((a) => [...feriados(a)].at(-1)), ["2026-04-03", "2027-03-26"]); // Sexta-feira Santa
});

test("ponto de equilibrio em obras no mes, no trimestre, em 6 meses e no ano", () => {
  assert.equal(orc.find((o) => o.numero === "O1").dia, "2026-12-29"); // dia do Brasil
  const m = equilibrio({ metaMes: 92000, ticket: 25000, orcamentos: orc, visao: "mes", ref: HOJE, hoje: HOJE });
  assert.deepEqual([m.vendido, m.falta, m.obrasMeta, m.obrasFechadas, m.obrasFaltam, m.diaUtil, m.diasUteis], [50000, 42000, 4, 2, 2, 20, 22]);
  assert.equal(m.esperado, 83636.36);
  assert.equal(equilibrio({ metaMes: 92000, ticket: 25000, orcamentos: orc, visao: "tri", ref: HOJE, hoje: HOJE }).meta, 276000);
  assert.equal(equilibrio({ metaMes: 92000, ticket: 25000, orcamentos: orc, visao: "sem", ref: HOJE, hoje: HOJE }).meta, 552000);
  assert.equal(equilibrio({ metaMes: 92000, ticket: 25000, orcamentos: orc, visao: "ano", ref: HOJE, hoje: HOJE }).meta, 1104000);
  assert.equal(equilibrio({ metaMes: null, ticket: null, orcamentos: orc, visao: "mes", ref: HOJE, hoje: HOJE }).falta, null);
  assert.equal(ticketMedio(orc, HOJE).valor, 25000);
});

test("comercial: fechadas, nao fechadas, em negociacao e sem resposta", () => {
  const k = comercial(orc, periodo("mes", HOJE), HOJE);
  assert.deepEqual([k.fechadas.length, k.perdidas.length, k.emNegociacao.length, k.semResposta.length, k.conversao], [2, 1, 1, 1, 67]);
});

test("extrato sem transferencias e contas a pagar; sem dado fica null", () => {
  const p = periodo("mes", HOJE);
  assert.equal(extrato([], p), null);
  const e = extrato([{ id: "1", data: "2026-12-02", valor: "1000" }, { id: "2", data: "2026-12-03", valor: "-300" }, { id: "3", data: "2026-12-04", valor: "-50" }, { id: "4", data: "2026-12-04", valor: "50", transferencia_de: "3" }], p);
  assert.deepEqual([e.entrou, e.saiu, e.resultado], [1000, 300, 700]);
  const c = contas([{ vencimento: "2026-12-30", valor: "200" }, { vencimento: "2026-11-30", valor: "90" }], [{ pago_em: "2026-12-05", valor: "10", valor_pago: "12" }], p, HOJE);
  assert.deepEqual([c.aPagar, c.pago, c.vencido], [200, 12, 90]);
});

test("o painel abre para quem ve dinheiro; os outros seguem na IA VEOS", () => {
  assert.equal(rotaInicial("direcao"), "#/inicio");
  assert.equal(rotaInicial("vendas"), "#/ia");
});
