import assert from "node:assert/strict";
import { test } from "node:test";

import { escala, lerPeriodo, margemEstimada, resumoPainel, resumoPeriodo, rotuloMes, umAnoAntes } from "../../apps/web/js/domain/painel.js";

test("escala redonda do eixo com 3 marcas", () => {
  assert.deepEqual(escala(0), { topo: 1, marcas: [] });
  assert.deepEqual(escala(290000), { topo: 300000, marcas: [100000, 200000, 300000] });
  assert.deepEqual(escala(70), { topo: 75, marcas: [25, 50, 75] });
  assert.equal(rotuloMes("2026-10"), "out/26");
});

test("resumo: lacuna fica null, conversao so com orcamentos decididos", () => {
  const meses = Array.from({ length: 12 }, (_, i) => ({ mes: `2026-${String(i + 1).padStart(2, "0")}`, vendas_total: null, nf_total: null, faturas_zoho_total: null }));
  meses[10].vendas_total = 1000; meses[11].vendas_total = "500.50"; meses[0].vendas_total = 200;
  const r = resumoPainel({ meses, orcamentos: [{ status: "accepted", qtd: 3 }, { status: "declined", qtd: 1 }, { status: "draft", qtd: 9 }] });
  assert.equal(r.vendas12, 1700.5);
  assert.equal(r.vendas3, 1500.5);
  assert.equal(r.faturado12, null);
  assert.equal(r.conversao, 75);
  assert.equal(resumoPainel({ meses, orcamentos: [{ status: "draft", qtd: 2 }] }).conversao, null);
});

test("periodo pedido: ano, ano passado, intervalo; erro claro quando nao da", () => {
  const h = "2026-12-25";
  assert.equal(lerPeriodo({}, h), null);
  assert.deepEqual(lerPeriodo({ ano: "2025" }, h), { de: "2025-01-01", ate: "2025-12-31", rotulo: "2025", ano: 2025 });
  assert.equal(lerPeriodo({ ano: "passado" }, h).ano, 2025);
  assert.deepEqual(lerPeriodo({ ano: "atual" }, h), { de: "2026-01-01", ate: h, rotulo: "2026 até 25/12", ano: 2026 });
  assert.deepEqual(lerPeriodo({ de: "2025-03-01", ate: "2025-06-30" }, h), { de: "2025-03-01", ate: "2025-06-30", rotulo: "01/03/2025 a 30/06/2025", ano: null });
  assert.equal(lerPeriodo({ de: "2026-01-01" }, h).ate, h);
  for (const ruim of [{ ano: "2027" }, { ano: "abc" }, { ano: "1999" }, { ate: h }, { de: "2025-02-30" }, { de: "2025-06-01", ate: "2025-01-01" }, { de: "2016-01-01", ate: h }]) assert.throws(() => lerPeriodo(ruim, h), Error, JSON.stringify(ruim));
  assert.deepEqual(umAnoAntes({ de: "2024-02-29", ate: "2024-12-31" }), { de: "2023-02-28", ate: "2023-12-31" });
});

test("resultado do periodo: faturado conta como venda, margem so da parte com custo, lacuna dita em palavras", () => {
  const mes = (m, q, v, comCusto, custo) => ({ mes: m, vendas_qtd: q, vendas_total: v, venda_com_custo: comCusto, custo_estimado: custo, nf_total: null, faturas_zoho_total: null, caixa_recebido: null });
  const p = { de: "2025-01-01", ate: "2025-12-31", tem_parcelas: false, meses: [mes("2025-01", 1, "1000.00", 800, 480), mes("2025-02", 0, null, null, null), mes("2025-03", 2, 3000, 3000, 1800)], orcamentos: [{ status: "accepted", qtd: 1 }, { status: "invoiced", qtd: 2 }, { status: "declined", qtd: 1 }] };
  const r = resumoPeriodo(p, { de: "2024-01-01", ate: "2024-12-31", meses: [mes("2024-01", 1, 2000, null, null)] });
  assert.equal(r.vendas_qtd, 3);
  assert.equal(r.vendas_total, 4000);
  assert.equal(r.ticket_medio, 1333.33);
  assert.equal(r.conversao_pct, 75);
  assert.deepEqual([r.margem_bruta_estimada.pct, r.margem_bruta_estimada.lucro_bruto, r.margem_bruta_estimada.cobertura_pct], [40, 1520, 95]);
  assert.equal(r.comparacao.variacao_pct, 100);
  assert.deepEqual(r.melhor_mes, { mes: "2025-03", vendas_total: 3000 });
  assert.equal(r.faturado, null);
  assert.equal(r.lacunas.length, 2);
  assert.match(r.frase, /^3 vendas, R\$\s4\.000,00/);
  const vazio = resumoPeriodo({ meses: [mes("2020-01", 0, null, null, null)], orcamentos: [], tem_parcelas: false });
  assert.equal(vazio.ticket_medio, null);
  assert.equal(vazio.margem_bruta_estimada, null);
  assert.match(vazio.frase, /Nenhuma venda/);
  assert.equal(margemEstimada([mes("2025-01", 1, 100, 0, 0)]), null);
});
