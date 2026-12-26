// Opcoes e situacoes guardadas sem acento e com "_" viram portugues na tela (domain/texto.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO } from "../../apps/web/js/data/catalogo.js";
import { legivel, noMeio, reais, semCodigos } from "../../apps/web/js/domain/texto.js";
import { comNumero, formatDateTime } from "../../apps/portal/web/js/domain/format.js";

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
test("seção da Política por extenso, na tela e na voz", () => {
  const casos = { "Política V1 sec.3, 8 e 9": "Política V1, seções 3, 8 e 9", "Política V1.1 sec.4-9: posição": "Política V1.1, seções 4 a 9: posição", "a sec.9 não define": "a seção 9 não define", "meta (sec.12)": "meta (seção 12)", "30 sec. depois": "30 sec. depois" };
  for (const [de, para] of Object.entries(casos)) assert.equal(comNumero(de), para);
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
test("código citado no meio da frase vira o nome dele; endereço, e-mail, arquivo e nome próprio ficam como estão", () => {
  assert.equal(semCodigos("Conferi: cliente_novo e tipo_imovel. Pronto.", { cliente_novo: "Cadastro de cliente novo" }), "Conferi: cadastro de cliente novo e tipo de imóvel. Pronto.");
  assert.equal(semCodigos("parado (regra COM_LEAD_SEM_RESPOSTA)", { COM_LEAD_SEM_RESPOSTA: "Lead novo sem resposta" }), "parado (regra lead novo sem resposta)");
  for (const igual of ["ALISON_LUISE", "joao_silva@gmail.com", "https://x.com/a_b_c?d_e=1", "foto_da_sala.jpg", "AAAA-MM-DD_tipo_cliente_versão", ""]) assert.equal(semCodigos(igual), igual);
  assert.equal(semCodigos(null), "");
});
test("dia e hora: o ano só aparece quando não é o atual", () => {
  const ano = new Date().getFullYear();
  assert.match(formatDateTime(`${ano}-06-15T15:30:00Z`), /^\d\d\/06 \d\d:\d\d$/);
  assert.match(formatDateTime(`${ano - 1}-06-15T15:30:00Z`), new RegExp(`^\\d\\d/06/${ano - 1} \\d\\d:\\d\\d$`));
  assert.equal(formatDateTime(null), "—");
});
