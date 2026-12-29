import assert from "node:assert/strict";
import { test } from "node:test";

import { agruparItens, linhasDoOrcamentoVeos, rascunhosEnvio, sistemasDaProposta, telefoneWhatsApp, textosDaProposta, totaisDoOrcamentoVeos, totaisProposta } from "../../apps/web/js/domain/proposta.js";

test("agrupa pelas secoes do orcamento, na ordem dos itens", () => {
  const s = agruparItens([
    { item_order: 3, header_name: "Sala", name: "Teclado", quantity: 2, rate: 100, item_total: 200 },
    { item_order: 1, header_name: "Cozinha", name: "Central", quantity: 1, rate: 1000, item_total: 1000, description: " Central TESTE " },
    { item_order: 2, header_name: "Cozinha", name: "Sensor", quantity: 3, rate: 33.33, item_total: 99.99 },
    { item_order: 4, name: "Programação", quantity: 1, rate: 500, item_total: 500 },
  ]);
  assert.deepEqual(s.map((x) => [x.secao, x.itens.length, x.subtotal]), [["Cozinha", 2, 1099.99], ["Sala", 1, 200], ["Itens", 1, 500]]);
  assert.equal(s[0].itens[0].descricao, "Central TESTE");
  // numeracao igual a do Zoho Books: na ordem dos itens, continua entre secoes
  assert.deepEqual(s.flatMap((x) => x.itens.map((i) => i.numero)), [1, 2, 3, 4]);
});

test("totais e rascunhos de envio", () => {
  assert.deepEqual(totaisProposta({ sub_total: 2000, discount_total: 100, tax_total: 0, adjustment: 0, total: 1900 }), { subtotal: 2000, desconto: 100, impostos: 0, ajuste: 0, total: 1900 });
  const r = rascunhosEnvio({ numero: "EST-000123", cliente: "Cliente TESTE", total: 18500.5, validade: "2026-10-31", contato: "Fernando" });
  assert.equal(r.assunto, "Cliente TESTE, sua proposta está pronta (EST-000123)");
  assert.match(r.corpo, /R\$ 18\.500,50 e vale até 31\/10\/2026/);
  assert.equal(rascunhosEnvio({ numero: "EST-000123", cliente: "", total: 1 }).assunto, "Sua proposta está pronta (EST-000123)");
  assert.match(r.whatsapp, /^Olá, Cliente TESTE!/);
  assert.equal(telefoneWhatsApp("(47) 99999-0000"), "5547999990000");
  assert.equal(telefoneWhatsApp("+55 47 99999 0000"), "5547999990000");
  assert.equal(telefoneWhatsApp("1234"), "");
});

test("orcamento proprio do VEOS (CSO-04): mesmo agrupamento por secao, sem adivinhar o tipo", () => {
  const itens = [
    { secao: "Cozinha", nome: "Central", descricao: " Central TESTE ", quantidade: "1", unidade: "un", preco_unit: "1000", tipo: "produto", item_id: null },
    { secao: "Cozinha", nome: "Sensor", quantidade: "3", unidade: "un", preco_unit: "33.33", tipo: "produto" },
    { secao: "Sala", nome: "Teclado", quantidade: "2", preco_unit: "100", tipo: "produto" },
    { nome: "Programação", quantidade: "1", preco_unit: "500", tipo: "servico" },
  ];
  const linhas = linhasDoOrcamentoVeos(itens);
  assert.equal(linhas[3]._tipo, "servico");
  const s = agruparItens(linhas);
  assert.deepEqual(s.map((x) => [x.secao, x.itens.length]), [["Cozinha", 2], ["Sala", 1], ["Itens", 1]]);
  assert.equal(s[0].itens[0].descricao, "Central TESTE");
  assert.deepEqual(totaisDoOrcamentoVeos({ valor_total: 1899.99, desconto: 100 }), { subtotal: 1999.99, desconto: 100, impostos: 0, ajuste: 0, total: 1899.99 });
  assert.deepEqual(totaisDoOrcamentoVeos({ valor_total: 500 }), { subtotal: 500, desconto: 0, impostos: 0, ajuste: 0, total: 500 });
});

test("o que a proposta inclui: por sistema, so com o que esta escrito nos itens", () => {
  const s = sistemasDaProposta([
    { item_order: 1, header_name: "Sala", name: "Módulo relé 4 canais" }, { item_order: 2, header_name: "Suíte", name: "Interruptor TESTE" },
    { item_order: 3, header_name: "Entrada", name: "Vídeo porteiro TESTE" }, { item_order: 4, header_name: "Sala", name: "Motor de cortina com central" },
    { item_order: 5, header_name: "Serviços", name: "Instalação da TV" }, { item_order: 6, header_name: "Sala", name: "Peça sem sistema" },
  ]);
  assert.deepEqual(s.map((x) => [x.nome, x.ambientes]), [["Iluminação", ["Sala", "Suíte"]], ["Cortinas e persianas", ["Sala"]], ["Segurança", ["Entrada"]], ["Instalação e programação", ["Serviços"]]]);
});

test("textos prontos da proposta: nao repetem os termos nem excluem o que foi vendido", () => {
  const dimmer = [{ name: "Dimmer TESTE", _tipo: "produto" }];
  assert.match(textosDaProposta([{ name: "Relé TESTE", _tipo: "produto" }]).fora, /Dimerização/);
  assert.doesNotMatch(textosDaProposta(dimmer).fora, /Dimerização/);
  assert.equal(textosDaProposta(dimmer).garantia, "12 meses, a contar da entrega.");
  const t = textosDaProposta(dimmer, "Garantia de 2 anos. Não inclui gesso.");
  assert.deepEqual([t.garantia, t.fora], ["", ""]);
  assert.match(textosDaProposta([{ name: "Instalação", _tipo: "servico" }]).fora, /só da mão de obra/);
});
