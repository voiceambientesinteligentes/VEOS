// Catalogo unico (COO-04): plano da mesclagem dos itens do Zoho com o catalogo do VEOS, sem duplicar. Casos SINTETICOS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { anuncioDoItem, categoriaDoItem, marcaDoItem, normalizarNome, planoMesclagem, produtoDoItemZoho } from "../../apps/web/js/domain/catalogo_unico.js";

const item = (id, name, extra = {}) => ({ zoho_id: id, nome: name, excluido: false, dados: { item_id: id, name, ...extra } });

test("nome comparavel ignora acento, caixa e pontuacao", () => {
  assert.equal(normalizarNome("  Sensor de Presença - Teto "), "sensor de presenca teto");
});

test("item do Zoho vira produto completo: custo e preço reais do Zoho (R$ 1 vira lacuna); serviço e inativo respeitados", () => {
  const p = produtoDoItemZoho(item("9001", "Instalação de ponto de rede", { product_type: "goods", status: "inactive", rate: 150, purchase_rate: 1, unit: "pt", sku: "SRV-01", last_modified_time: "2026-03-10T10:00:00-0300" }));
  assert.equal(p.tipo, "servico", "nome que começa como serviço");
  assert.equal(p.categoria, "Serviços");
  assert.equal(p.situacao, "inativo");
  assert.equal(p.unidade, "pt");
  assert.equal(p.modelo, "SRV-01");
  assert.equal(p.custo, null, "R$ 1 é marcador provisório");
  assert.equal(p.venda, 150);
  assert.equal(p.data_zoho, "2026-03-10");
  assert.match(p.observacao, /Zoho Books \(item 9001\).*10\/03\/2026/);
});

test("ficha técnica só com o que o item do Zoho traz: marca, SKU, NCM, comunicação, canais, corrente, descrição \"chave: valor\" e anúncio", () => {
  const p = produtoDoItemZoho(item("9002", "MÓDULO ON/OFF ZIGBEE 10A TUYA (AVATTO) - 2 CANAIS", {
    sku: "MOD.2CH", unit: "un", purchase_rate: 61.11, rate: 120, vendor_name: "Loja X",
    description: "NCM: 85365090 -- Carga máxima: 3a -- Dimensão: 39x39x18mm",
    purchase_description: "https://pt.aliexpress.com/item/1005003051876791.html?spm=abc",
  }));
  const f = Object.fromEntries(p.fonte.ficha.map((a) => [a.atributo, a.valor]));
  assert.equal(p.marca, "AVATTO");
  assert.equal(f["SKU / modelo"], "MOD.2CH");
  assert.equal(f.NCM, "85365090");
  assert.equal(f["Comunicação"], "Zigbee");
  assert.equal(f.Canais, "2");
  assert.equal(f.Corrente, "10 A");
  assert.equal(f["Carga máxima"], "3a");
  assert.equal(f["Dimensão"], "39x39x18mm");
  assert.equal(f.Fornecedor, "Loja X");
  assert.equal(f["Anúncio de origem"], "https://pt.aliexpress.com/item/1005003051876791.html");
  assert.equal(p.fonte.aliexpress_id, "1005003051876791");
  assert.equal(p.categoria, "Automação");
  assert.doesNotMatch(p.descricao ?? "", /NCM|http/);
  assert.equal(p.custo, 61.11);
});

test("marca pelo nome, pelo prefixo do SKU ou pela descrição; categoria pelo nome", () => {
  assert.equal(marcaDoItem({ name: "CAIXA DE SOM DE EMBUTIR ARANDELA JBL 60W" }), "JBL");
  assert.equal(marcaDoItem({ name: "Gravador IP 16CH", sku: "INTELBRAS.NVD1516" }), "Intelbras");
  assert.equal(marcaDoItem({ name: "Módulo Curtina - 2 Canais", description: "-- Marca Avatto -- Carga máxima: 3a" }), "Avatto");
  assert.equal(marcaDoItem({ name: "Fio paralelo 2x1,5mm" }), null);
  assert.equal(categoriaDoItem("Switch 24 PoE"), "Rede e Wi-Fi");
  assert.equal(categoriaDoItem("Receiver Denon 7.2"), "Áudio");
  assert.equal(categoriaDoItem("Componentes para instalação de Rede/Wifi"), "Rede e Wi-Fi");
  assert.equal(categoriaDoItem("Mão de obra - estrutura"), "Serviços");
  assert.equal(anuncioDoItem({ description: "sem link" }).link, null);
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
    item("12", "Controle de acesso facial", { sku: "IB.XPE3200" }), item("13", "CONTROLE DE ACESSO FACIAL.", { sku: "IB.SS3532" }), item("14", "Controle de acesso facial", { sku: "ib-xpe3200" }),
  ];
  const p = planoMesclagem({ itens, produtos, vinculos });
  assert.deepEqual(p.ligar, [{ produto_id: "p2", codigo: "PRD-0002", zoho_item_id: "2" }]);
  assert.deepEqual(p.a_revisar.map((x) => x.zoho_item_id), ["4"]);
  assert.deepEqual(p.parecidos.map((x) => [x.zoho_item_id, x.codigo]), [["5", "PRD-0003"], ["6", "PRD-0002"]]);
  assert.deepEqual(p.novos.map((x) => x.zoho_item_id), ["7", "8", "11", "12", "13"]); // "Controle" so existe como produto excluido: vira novo; 13 tem outro SKU
  assert.deepEqual(p.novos.find((x) => x.zoho_item_id === "12").repetidos, ["14"]); // mesmo nome e mesmo SKU
  assert.deepEqual(p.novos[0].repetidos, ["9"]); // "cabo hdmi 5m" repetido do 7
  assert.equal(p.resumo.itens_zoho, 13);
  assert.equal(p.resumo.ja_ligados, 3); // 1 (no produto), 2 (vai ligar) e 3 (confirmado)
  assert.equal(p.resumo.repetidos_no_zoho, 2);
  assert.equal(p.resumo.pronto, false);
  const depois = planoMesclagem({ itens: [item("1", "x")], produtos, vinculos: [] });
  assert.equal(depois.resumo.pronto, true);
});
