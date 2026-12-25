// Opcoes e situacoes guardadas sem acento e com "_" viram portugues na tela (domain/texto.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO } from "../../apps/web/js/data/catalogo.js";
import { legivel, reais } from "../../apps/web/js/domain/texto.js";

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
test("nenhuma opção ou situação do catálogo aparece com “_” nem com final sem acento", () => {
  const todas = CATALOGO.flatMap((s) => s.registros.flatMap((r) => [...r.estados, ...r.campos.flatMap((c) => c.opcoes ?? [])]));
  assert.ok(todas.length > 200);
  const ruins = [...new Set(todas)].filter((x) => /^[a-zP]/.test(x)).map(legivel).filter((x) => /_|\w(cao|coes|sao|soes)\b/.test(x));
  assert.deepEqual(ruins, []);
});
