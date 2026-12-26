// Numero digitado: um jeito so de ler em todas as telas. "12.500" e doze mil e quinhentos em qualquer campo (antes, conforme a
// tela, virava 12,50 ou 125) e o orcamento mostra exatamente o que grava: 3 casas na quantidade e 2 no dinheiro, como o banco.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { numeroDigitado } from "../../apps/web/js/domain/compras.js";
import { validarCadastro } from "../../apps/web/js/domain/cadastros.js";
import { normalizarContrato } from "../../apps/web/js/domain/contratos.js";
import { numeroBR } from "../../apps/web/js/domain/formulario_cfo.js";
import { analise, custoLinha, milesimos, paraSalvar, totais, totalLinha } from "../../apps/web/js/domain/orcamento.js";

test("numero digitado: milhar, virgula, ponto e meio", () => {
  for (const [digitado, lido] of [["12.500", "12500"], ["12.500,00", "12500.00"], ["1.234.567", "1234567"], ["12,5", "12.5"], ["12.5", "12.5"], ["1234.56", "1234.56"], ["0.500", "0.500"], ["0,118", "0.118"], ["-1.500", "-1500"], ["R$ 8.000", "8000"]])
    assert.equal(numeroDigitado(digitado), lido, digitado);
  assert.equal(numeroBR("0.500"), 0.5);
  assert.equal(normalizarContrato({ valor_mensal: "1.500" }, { parcial: true }).dados.valor_mensal, 1500);
  assert.equal(normalizarContrato({ valor_mensal: 1500.5 }, { parcial: true }).dados.valor_mensal, 1500.5);
  assert.match(validarCadastro("capacidade_papel", { horas_semana: "1.200" }).erros.map((e) => e.mensagem).join(), /entre 0 e 168/, "1.200 horas e mil e duzentas, e nao 1,2");
});

test("nenhuma tela le numero do seu proprio jeito", () => {
  const RAIZ = new URL("../../apps/web/js/", import.meta.url), FORA = new Set(["domain/compras.js", "domain/extrato.js", "domain/playbooks.js"]); // a propria funcao, o extrato do banco e o texto com "R$"
  const vistos = readdirSync(RAIZ, { recursive: true }).map((f) => String(f).replaceAll("\\", "/")).filter((f) => f.endsWith(".js") && !f.startsWith("data/") && !FORA.has(f));
  assert.ok(vistos.length > 80);
  for (const f of vistos) for (const [i, l] of readFileSync(new URL(f, RAIZ), "utf8").split("\n").entries()) {
    assert.ok(!/replace\(\/\\\.(\(\?=\\d\{3\}|\/g, ""\)\.replace\(",")/.test(l), `${f}:${i + 1} le numero a mao: use numeroDigitado (domain/compras.js)`);
    if (/type: "number"/.test(l)) assert.match(l, /max: /, `${f}:${i + 1} type="number" le "500.000" como 500: so para numero pequeno, com limite (dia, parcelas)`);
  }
});

const L = (o) => ({ secao: "Sala", tipo: "produto", nome: "Item", quantidade: "1", preco_unit: "100", custo_unit: "40", ...o });

test("orcamento: a conta da tela e a dos itens que vao gravados", () => {
  assert.equal(milesimos(0.64 + 1), 1.64);
  assert.equal(totalLinha(L({ quantidade: "1.005", preco_unit: "1000.00" })), 1005);
  assert.equal(totalLinha(L({ quantidade: "1.5", preco_unit: "10.01" })), 15.02, "15,015 sobe, como no banco");
  assert.equal(custoLinha(L({ custo_unit: "" })), null);
  const linhas = [L({ quantidade: "100", preco_unit: "6.905" }), L({ quantidade: "1.6400000000000001", preco_unit: "33.33" }), L({ quantidade: "0.1185", preco_unit: "980" })];
  const p = paraSalvar({ cliente: { id: "c", nome: "Cliente TESTE" }, linhas, desconto: { modo: "pct", valor: 3 }, analise: null });
  assert.deepEqual(p.itens.map((i) => i.quantidade), ["100", "1.64", "0.119"]);
  for (const i of p.itens) { assert.match(i.quantidade, /^\d{1,9}(\.\d{1,3})?$/); assert.match(i.preco_unit, /^\d{1,12}\.\d{2}$/); }
  assert.equal(p.valor_total, totais(p.itens, { modo: "rs", valor: Number(p.desconto) }).total.toFixed(2), "o servidor chega ao mesmo total");
});

test("orcamento: numero negativo avisa, sem travar a conta", () => {
  for (const o of [{ preco_unit: "-5" }, { quantidade: "-1" }, { custo_unit: "-3" }]) {
    const a = analise([L(), L(o)], { modo: "pct", valor: 0 }, { imp: { produto: 6, servico: 6 } });
    assert.equal(a.resolvido, false);
    assert.match(a.motivo, /negativos/);
    assert.equal(typeof a.total, "number");
  }
});
