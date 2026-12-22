// Catalogo unico (COO-04): plano da mesclagem dos itens do Zoho com o catalogo do VEOS, sem duplicar. Casos SINTETICOS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizarNome, planoMesclagem, produtoDoItemZoho } from "../../apps/web/js/domain/catalogo_unico.js";

const item = (id, name, extra = {}) => ({ zoho_id: id, nome: name, excluido: false, dados: { item_id: id, name, ...extra } });

test("nome comparavel ignora acento, caixa e pontuacao", () => {
  assert.equal(normalizarNome("  Sensor de Presença - Teto "), "sensor de presenca teto");
});

test("item do Zoho vira produto sem custo nem preço (ficam na observação); serviço e inativo respeitados", () => {
  const p = produtoDoItemZoho(item("9001", "Instalação de ponto de rede", { product_type: "service", status: "inactive", rate: 150, purchase_rate: 0, unit: "pt", sku: "SRV-01" }));
  assert.equal(p.tipo, "servico");
  assert.equal(p.situacao, "inativo");
  assert.equal(p.unidade, "pt");
  assert.equal(p.modelo, "SRV-01");
  assert.equal(p.custo_ultimo, undefined);
  assert.equal(p.preco_venda, undefined);
  assert.match(p.observacao, /venda R\$ 150,00/);
});

test("plano: ligado, ligar confirmado, a revisar, parecido por nome/SKU, novo e repetido dentro do Zoho", () => {
  const produtos = [
    { id: "p1", codigo: "PRD-0001", nome: "Sensor de presença", modelo: null, zoho_item_id: "1", situacao: "ativo" },
    { id: "p2", codigo: "PRD-0002", nome: "Fechadura digital", modelo: "FD-2000X", zoho_item_id: null, situacao: "ativo" },
    { id: "p3", codigo: "PRD-0003", nome: "Projetor 4K", modelo: null, zoho_item_id: null, situacao: "ativo" },
    { id: "p4", codigo: "PRD-0004", nome: "Controle", modelo: null, zoho_item_id: null, situacao: "excluido" },
  ];
  const vinculos = [
    { produto_id: "p2", zoho_item_id: "2", situacao: "confirmado" },
    { produto_id: "p2", zoho_item_id: "3", situacao: "confirmado" }, // 2o confirmado do mesmo produto: fica so como vinculo
    { produto_id: "p3", zoho_item_id: "4", situacao: "a_revisar" },
  ];
  const itens = [
    item("1", "Sensor presenca teto"), item("2", "Fechadura"), item("3", "Fechadura v2"), item("4", "Projetor"),
    item("5", "PROJETOR 4k"), item("6", "Outra fechadura", { sku: "fd-2000x" }), item("7", "Cabo HDMI 5m"), item("8", "Cabo HDMI 5 m"), item("9", "cabo hdmi 5m"),
    { ...item("10", "Excluído no Zoho"), excluido: true }, item("11", "Controle"),
  ];
  const p = planoMesclagem({ itens, produtos, vinculos });
  assert.deepEqual(p.ligar, [{ produto_id: "p2", codigo: "PRD-0002", zoho_item_id: "2" }]);
  assert.deepEqual(p.a_revisar.map((x) => x.zoho_item_id), ["4"]);
  assert.deepEqual(p.parecidos.map((x) => [x.zoho_item_id, x.codigo]), [["5", "PRD-0003"], ["6", "PRD-0002"]]);
  assert.deepEqual(p.novos.map((x) => x.zoho_item_id), ["7", "8", "11"]); // "Controle" so existe como produto excluido: vira novo
  assert.deepEqual(p.novos[0].repetidos, ["9"]); // "cabo hdmi 5m" repetido do 7
  assert.equal(p.resumo.itens_zoho, 10);
  assert.equal(p.resumo.ja_ligados, 3); // 1 (no produto), 2 (vai ligar) e 3 (confirmado)
  assert.equal(p.resumo.repetidos_no_zoho, 1);
  assert.equal(p.resumo.pronto, false);
  const depois = planoMesclagem({ itens: [item("1", "x")], produtos, vinculos: [] });
  assert.equal(depois.resumo.pronto, true);
});
