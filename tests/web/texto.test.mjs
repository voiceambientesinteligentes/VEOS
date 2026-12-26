// Opcoes e situacoes guardadas sem acento e com "_" viram portugues na tela (domain/texto.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO } from "../../apps/web/js/data/catalogo.js";
import { legivel, noMeio, reais } from "../../apps/web/js/domain/texto.js";
import { comNumero } from "../../apps/portal/web/js/domain/format.js";

test("opção guardada vira frase, com acento e ligação; texto já escrito passa igual", () => {
  assert.equal(legivel("casa_alto_padrao"), "Casa de alto padrão");
  assert.equal(legivel("em_contato"), "Em contato");
  assert.equal(legivel("P1_critico"), "P1 · Crítico");
  assert.equal(legivel("Fornecedor de equipamentos"), "Fornecedor de equipamentos");
  assert.equal(legivel(null), "");
});
test("dinheiro em aviso sai como se lê, nunca \"-7962.90\"", () => {
  assert.equal(reais(-7962.9), "-R$ 7.962,90");
  assert.equal(reais(1234567.891), "R$ 1.234.567,89");
  assert.equal(reais(0), "R$ 0,00");
});
test("contagem concorda com o número, em vez de \"pedido(s)\"", () => {
  const casos = { "3 pedido(s) atrasado(s)": "3 pedidos atrasados", "1 pedido(s) atrasado(s)": "1 pedido atrasado", "0 cliente(s)": "0 clientes", "1.000 cliente(s)": "1.000 clientes", "2 sinal(is)": "2 sinais", "473 item(ns) para trazer": "473 itens para trazer",
    "2 versão(ões)": "2 versões", "3 mês(es)": "3 meses", "2 vez(es) em 1 orçamento(s): EST-1": "2 vezes em 1 orçamento: EST-1", "NPS 0 (1 promotor(es), 2 resposta(s))": "NPS 0 (1 promotor, 2 respostas)", "R$ 1.200,00 em 3 parcela(s)": "R$ 1.200,00 em 3 parcelas" };
  for (const [de, para] of Object.entries(casos)) assert.equal(comNumero(de), para);
  // o traco separa: "CLÁUSULA 1 - DO(S) OBJETO(S)" nao e contagem
  for (const igual of ["Pessoa(s) de contato", "Casa 2 (reforma)", "CLÁUSULA 1 - DO(S) OBJETO(S)", "f(s)", ""]) assert.equal(comNumero(igual), igual);
});
test("nome no meio da frase começa em minúscula; sigla e marca ficam como são", () => {
  assert.equal(noMeio("Telefone / WhatsApp"), "telefone / WhatsApp");
  assert.equal(noMeio("Endereço da obra"), "endereço da obra");
  assert.equal(noMeio("Área"), "área");
  for (const x of ["CPF ou CNPJ", "Alexa", "Wi-Fi da casa", "Home Assistant", "Smart Life"]) assert.equal(noMeio(x), x);
  assert.equal(noMeio(null), "");
});
test("nenhuma opção ou situação do catálogo aparece com “_” nem com final sem acento", () => {
  const todas = CATALOGO.flatMap((s) => s.registros.flatMap((r) => [...r.estados, ...r.campos.flatMap((c) => c.opcoes ?? [])]));
  assert.ok(todas.length > 200);
  const ruins = [...new Set(todas)].filter((x) => /^[a-zP]/.test(x)).map(legivel).filter((x) => /_|\w(cao|coes|sao|soes)\b/.test(x));
  assert.deepEqual(ruins, []);
});
