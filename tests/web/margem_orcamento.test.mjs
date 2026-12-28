// Margem de um orçamento: uma conta só (a da Negociação ao Vivo) para o Diagnóstico, a base de preços e a conversa. Dados fictícios.
import assert from "node:assert/strict";
import { test } from "node:test";

import { analisarOrcamento } from "../../apps/web/js/domain/analise_orcamento.js";
import { qualidadeDaBase } from "../../apps/web/js/domain/base_orcamentos.js";
import { aliquotasDo, diagnosticoParams, impostosSimulados, POS_SIMPLES } from "../../apps/web/js/domain/cfo_cenarios.js";
import { custoDe, custoMaoDeObra, emHoras, margemOrcamento } from "../../apps/web/js/domain/margem_orcamento.js";
import { faturamentoPrevisto } from "../../apps/web/js/domain/precificacao.js";

const LINHAS = [
  { nome: "Interruptor TESTE", tipo: "goods", qtd: 100, preco: 700, total: 70000, custo: 300, unidade: "un" },
  { nome: "Programação TESTE", tipo: "service", qtd: 100, preco: 300, total: 30000, custo: 40, unidade: "h" },
];
const SEM_CUSTO = LINHAS.map((l) => (l.tipo === "service" ? { ...l, custo: 1 } : l)); // R$ 1,00 no Zoho = sem custo
const IMP = { tProduto: 11.33, tServico: 2.65, custoHora: null };

test("margem com nota: venda − produtos − mão de obra − 20% de estrutura − RT − impostos", () => {
  const m = margemOrcamento({ total: 100000, linhas: LINHAS }, { ...IMP, v: 10 });
  assert.deepEqual(m.custos, { produtos: 30000, mao_de_obra: 4000, estrutura: 6800, rt_comissao_cartao: 10000, impostos: 10308.82 });
  assert.equal(m.lucro_antes_impostos, 49200);
  assert.equal(m.antes_impostos_pct, 49.2);
  assert.equal(m.lucro, 38891.18);
  assert.equal(m.com_nota_pct, 38.9);
  assert.equal(m.politica.pct, 48.9); // a da Política (faixa e alçada) não tira a estrutura: é outro número
  assert.ok(m.completa && !m.falta.length);
  assert.equal(margemOrcamento({ total: 100000, linhas: LINHAS }, { ...IMP, v: 0 }).com_nota_pct, 48.9);
  assert.equal(margemOrcamento({ total: 100000, linhas: LINHAS }, { ...IMP, tProduto: null, v: 0 }), null);
});

test("mão de obra sem custo cadastrado nunca vira zero calado", () => {
  assert.equal(custoDe({ custo: 1 }), null);
  for (const u of ["h", "Hr", "hrs", "hora", "Horas"]) assert.ok(emHoras({ unidade: u }), u);
  assert.ok(!emHoras({ unidade: "un" }) && !emHoras({}));
  assert.equal(custoMaoDeObra(SEM_CUSTO, 40).custo, 4000); // sem custo no item: horas x custo da hora do Formulário do CFO
  const m = margemOrcamento({ total: 100000, linhas: SEM_CUSTO }, { ...IMP, v: 10 });
  assert.equal(m.completa, false);
  assert.deepEqual(m.falta, ["1 serviço (R$ 30.000,00)"]);
  assert.equal(m.sem_custo_pct, 30);
  const a = analisarOrcamento({ numero: "EST-T1", data: "2026-12-17", status: "draft", total: 100000, linhas: SEM_CUSTO }, { ...IMP, v: 10 });
  assert.equal(a.mo.custo, null);
  assert.ok(a.pontos.some((x) => x.includes("serviço sem custo cadastrado (R$ 30.000,00)")), a.pontos.join(" | "));
});

test("imposto pela data do faturamento: Simples até 31/12/2026, depois o da tela de Negociação", () => {
  assert.deepEqual(POS_SIMPLES, { produto: 11.33, servico: 2.65 });
  assert.equal(faturamentoPrevisto(Date.parse("2026-12-24T15:00:00Z")), "2026-12-31");
  assert.equal(faturamentoPrevisto(Date.parse("2026-12-25T15:00:00Z")), "2027-01-01");
  const p = { v: 10, hora: { custoHora: null }, tProduto: null, tServico: null }, sim = impostosSimulados({ valor: "310655.00" });
  const antes = diagnosticoParams(p, sim, "2026-12-31"), depois = diagnosticoParams(p, sim, "2027-01-01");
  assert.deepEqual([antes.regime, antes.params.tProduto, antes.params.tServico, antes.params.simples], ["simples", 5.39, 8.19, null]);
  assert.deepEqual([depois.regime, depois.params.tProduto, depois.params.tServico, depois.simulado], ["depois_do_simples", 11.33, 2.65, true]);
  // o que já foi fechado em 2026 continua com o Simples; o que está em aberto paga o imposto de 2027
  assert.equal(aliquotasDo({ status: "accepted", data: "2026-08-25" }, depois.params).tProduto, 5.39);
  assert.equal(aliquotasDo({ status: "draft", data: "2026-12-17" }, depois.params).tProduto, 11.33);
  assert.equal(aliquotasDo({ status: "accepted", data: "2027-01-02" }, depois.params).tProduto, 11.33);
  // a alíquota de 2027 informada pelo contador vale no lugar da estimativa
  const doContador = diagnosticoParams({ ...p, tProduto2027: 12, tServico2027: 5 }, sim, "2027-01-01");
  assert.deepEqual([doContador.params.tProduto, doContador.params.tServico, doContador.simulado], [12, 5, false]);
});

test("base de preços: a média só conta projeto com todo o custo cadastrado", () => {
  const o = (numero, linhas, cliente) => ({ numero, data: "2026-12-17", status: "draft", cliente, total: 100000, imposto: 0, linhas });
  const r = qualidadeDaBase([o("EST-T1", LINHAS, "Cliente TESTE A"), o("EST-T2", SEM_CUSTO, "Cliente TESTE B")], { ...IMP, v: 10 }, []);
  assert.equal(r.resumo.projetos, 2);
  assert.equal(r.resumo.projetos_com_todo_o_custo, 1);
  assert.equal(r.resumo.margem_com_nota_media, 38.9);
  assert.deepEqual(r.linhas.map((l) => [l.numero, l.margem_com_nota, l.margem_completa]).sort(), [["EST-T1", 38.9, true], ["EST-T2", 42.7, false]]);
});
