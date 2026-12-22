import { test } from "node:test";
import assert from "node:assert/strict";
import { indicadoresRecorrencia, normalizarContrato, previsaoMensal, rotuloMes } from "../../apps/web/js/domain/contratos.js";

test("contrato: exige cliente, descrição, valor, início; dia de 1 a 28", () => {
  assert.equal(normalizarContrato({}).erros.length, 4);
  const ok = normalizarContrato({ cliente_nome: "Família Lima", descricao: "Suporte mensal", valor_mensal: "1.200,50".replace(".", "").replace(",", "."), dia_vencimento: "5", inicio: "2026-11-01", fim: "" });
  assert.deepEqual(ok.erros, []);
  assert.equal(ok.dados.valor_mensal, 1200.5);
  assert.equal(ok.dados.dia_vencimento, 5);
  assert.equal(ok.dados.fim, null);
  assert.ok(normalizarContrato({ cliente_nome: "Ana", descricao: "xx", valor_mensal: 10, dia_vencimento: 31, inicio: "2026-11-01" }).erros.some((e) => /1 a 28/.test(e)));
  assert.ok(normalizarContrato({ cliente_nome: "Ana", descricao: "xx", valor_mensal: 10, inicio: "2026-11-10", fim: "2026-11-01" }).erros.some((e) => /fim/.test(e)));
});
test("contrato: alteração parcial só valida o que veio", () => {
  assert.deepEqual(normalizarContrato({ valor_mensal: 1500 }, { parcial: true }).erros, []);
  assert.deepEqual(Object.keys(normalizarContrato({ valor_mensal: 1500 }, { parcial: true }).dados), ["valor_mensal"]);
  assert.equal(normalizarContrato({ estado: "x" }, { parcial: true }).erros.length, 1);
  assert.equal(normalizarContrato({ valor_mensal: 0 }, { parcial: true }).erros.length, 1);
});
test("recorrência: MRR só de ativos, atrasadas e próxima cobrança", () => {
  const i = indicadoresRecorrencia(
    [{ estado: "ativo", valor_mensal: "1000" }, { estado: "ativo", valor_mensal: "500" }, { estado: "suspenso", valor_mensal: "900" }],
    [{ estado: "aberta", vencimento: "2026-10-10", valor: "1000" }, { estado: "aberta", vencimento: "2026-11-20", valor: "1000" }, { estado: "aberta", vencimento: "2026-12-10", valor: "1000" }, { estado: "recebida", vencimento: "2026-09-10", valor: "1000" }], "2026-11-05");
  assert.deepEqual([i.mrr, i.arr, i.contratos_ativos, i.abertas, i.atrasadas, i.valor_atrasado, i.proxima.vencimento], [1500, 18000, 2, 3, 1, 1000, "2026-11-20"]);
});

test("previsão mensal: cobranças geradas + projeção dos ativos; suspenso e fim respeitados; sem contrato = sem dados (null)", () => {
  assert.equal(previsaoMensal([], [], "2026-12-22"), null);
  const contratos = [
    { id: "a", estado: "ativo", valor_mensal: "1000.00", inicio: "2026-11-01", fim: null },
    { id: "b", estado: "ativo", valor_mensal: "500.00", inicio: "2027-02-01", fim: "2027-03-31" },
    { id: "c", estado: "suspenso", valor_mensal: "800.00", inicio: "2026-01-01", fim: null },
  ];
  const cob = [
    { contrato_id: "a", competencia: "2026-12-01", estado: "recebida", valor: "1000.00", valor_recebido: "1000.00" },
    { contrato_id: "a", competencia: "2027-01-01", estado: "aberta", valor: "1100.00" },
    { contrato_id: "c", competencia: "2027-01-01", estado: "cancelada", valor: "800.00" },
  ];
  const p = previsaoMensal(contratos, cob, "2026-12-22", 6);
  assert.deepEqual(p.meses.map((m) => m.mes), ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"]);
  assert.equal(p.meses[0].recebido, 1000);
  assert.equal(p.meses[0].previsto, 0);
  assert.equal(p.meses[1].previsto, 1100); // cobrança gerada (com reajuste) vale mais que o valor do contrato
  assert.equal(p.meses[2].previsto, 1500); // a projetado + b começa em fevereiro
  assert.equal(p.meses[4].previsto, 1000); // b terminou em março
  assert.equal(p.ativos, 2);
  assert.equal(rotuloMes("2027-01"), "jan/27");
});
