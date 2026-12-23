import assert from "node:assert/strict";
import { test } from "node:test";

import { COLUNAS_INVENTARIO, diferencaDaBaixa, dividirParcelas, hojeSP, lerInventario, modeloInventarioCSV, modoDaResposta, numeroDigitado, previaInventario, totalCompra } from "../../apps/web/js/domain/compras.js";

test("total arredonda item a item como o banco", () => {
  assert.equal(totalCompra([{ quantidade: "3", custo_unit: "33.33" }, { quantidade: "1.5", custo_unit: "10.01" }]), 115.01); // 99,99 + 15,015 -> 15,02
  assert.equal(totalCompra([{ quantidade: "0.333", custo_unit: "0.15" }]), 0.05); // 0,04995 -> 0,05
  assert.equal(totalCompra([]), 0);
});

test("parcelas somam exatamente o total, sobra na ultima", () => {
  const p = dividirParcelas(1000, 3, "2026-10-10", 30);
  assert.deepEqual(p.map((x) => x.valor), ["333.33", "333.33", "333.34"]);
  assert.deepEqual(p.map((x) => x.vencimento), ["2026-10-10", "2026-11-09", "2026-12-09"]);
  assert.equal(p.reduce((s, x) => s + Math.round(Number(x.valor) * 100), 0), 100000);
  assert.deepEqual(dividirParcelas(0, 2, "2026-10-10"), []);
});

test("baixa de titulo: hoje no fuso de SP e modo exigido quando o valor difere", () => {
  // 23/12 01:30 UTC ainda e 22/12 em Sao Paulo: a data "de amanha" em UTC seria futura
  assert.equal(hojeSP(new Date("2026-12-23T01:30:00Z")), "2026-12-22");
  assert.equal(hojeSP(new Date("2026-12-23T15:00:00Z")), "2026-12-23");
  assert.equal(diferencaDaBaixa("2997.00", "2997"), "igual");
  assert.equal(diferencaDaBaixa("1.00", "2997.00"), "menor");
  assert.equal(diferencaDaBaixa("3010.50", "2997.00"), "maior");
  assert.equal(modoDaResposta("P", "menor"), "parcial");
  assert.equal(modoDaResposta("q", "menor"), "quitar");
  assert.equal(modoDaResposta("P", "maior"), null, "parcial so quando entrou menos que o titulo");
  assert.equal(modoDaResposta("Q", "maior"), "quitar");
  assert.equal(modoDaResposta("", "menor"), null);
  assert.equal(modoDaResposta("Q", "igual"), null);
});

test("numero digitado: 1.500 e milhar (nunca 1,5); virgula e decimal", () => {
  assert.equal(numeroDigitado("1.500"), "1500");
  assert.equal(numeroDigitado("1.500.000"), "1500000");
  assert.equal(numeroDigitado("1.234,56"), "1234.56");
  assert.equal(numeroDigitado("12,5"), "12.5");
  assert.equal(numeroDigitado("12.5"), "12.5");
  assert.equal(numeroDigitado("R$ 980,00"), "980.00");
  assert.equal(numeroDigitado("-3"), "-3");
  assert.equal(numeroDigitado(""), "");
});

test("inventario colado: codigo em minusculas vale, 1.500 vira 1500, erros por linha", () => {
  const { linhas, erros } = lerInventario("prd-0001;1.500;125,90\nPRD-0002;3;\n2345000000012345;1;980,00\nPRD-0003;abc;\n;2;");
  assert.deepEqual(linhas, [
    { codigo: "PRD-0001", quantidade: "1500", custo: "125.90" },
    { codigo: "PRD-0002", quantidade: "3", custo: null },
    { codigo: "2345000000012345", quantidade: "1", custo: "980.00" },
  ]);
  assert.equal(erros.length, 2);
  assert.match(erros[0], /PRD-0003.*quantidade/);
  assert.match(erros[1], /falta o código/);
});

test("modelo de inventario: CSV com o cabecalho que o lote entende; linha sem quantidade fica de fora", () => {
  const csv = modeloInventarioCSV([
    { codigo: "PRD-0001", nome: "Central; Pro", marca: "Marca \"X\"", modelo: "M1", custo: 125.9 },
    { codigo: "PRD-0002", nome: "Sensor", marca: null, modelo: null, custo: null },
  ]);
  assert.ok(csv.startsWith("\uFEFF"), "BOM para o Excel abrir em UTF-8");
  const [cab, l1, l2] = csv.replace("\uFEFF", "").trim().split("\r\n");
  assert.equal(cab, COLUNAS_INVENTARIO.join(";"));
  assert.equal(l1, 'PRD-0001;"Central; Pro";"Marca ""X""";M1;;125,90');
  assert.equal(l2, "PRD-0002;Sensor;;;;");
  // a pessoa preenche so a quantidade do primeiro e cola a planilha inteira
  const preenchida = csv.replace(";M1;;125,90", ";M1;2;125,90");
  const { linhas, erros } = lerInventario(preenchida);
  assert.deepEqual(erros, []);
  assert.deepEqual(linhas, [{ codigo: "PRD-0001", quantidade: "2", custo: "125.90" }]);
  assert.match(previaInventario([{ codigo: "PRD-0001", quantidade: "1500", custo: "125.90" }]), /^PRD-0001 · 1\.500 un · custo R\$ 125,90$/);
});
