// Minimização de dados antes de chamar provedor de IA. Casos SINTÉTICOS. Preparado em 21/12/2026 — AGUARDANDO TESTE.
import { test } from "node:test";
import assert from "node:assert/strict";
import { enderecoDaVoice, minimizar, minimizarTexto } from "../../supabase/functions/_shared/ia/minimizar.ts";

test("mascara e-mail, telefone, CPF, CNPJ e segredos dentro de textos livres", () => {
  const t = minimizarTexto("ana@exemplo.com, (47) 99999-1234, 123.456.789-09, 12.345.678/0001-90, sk-abcdefghijklmnop1234");
  assert.ok(!/@|99999|123\.456|12\.345|sk-abcdef/.test(t), t);
});

test("telefone escrito de qualquer jeito sai mascarado; valor, data e código ficam", () => {
  for (const f of ["(47) 9 9999-1234", "47 9 9999-1234", "+55 47 9 9999-1234", "47 99999-1234", "47999991234", "(47) 3333-1234", "99999-1234", "9 9999-1234"]) assert.equal(minimizarTexto(`Ligue para ${f} hoje.`), "Ligue para [telefone] hoje.", f);
  for (const f of ["R$ 8.420,00", "26/12/2026", "ORV-2026-0012", "CEP 88301-000", "9 de 12 itens", "149.348,23"]) assert.equal(minimizarTexto(f), f);
});

test("omite campos pessoais e percorre listas aninhadas sem perder os campos de negócio", () => {
  const o = minimizar({ numero: "ORV-1", total: 500, email: "a@b.co", cliente: { codigo: "CLI-1", telefone: "47999991234" }, itens: [{ nome: "Cabo", obs: "falar com joao@x.com" }] }) as any;
  assert.equal(o.numero, "ORV-1");
  assert.equal(o.total, 500);
  assert.equal(o.email, "[omitido]");
  assert.equal(o.cliente.codigo, "CLI-1");
  assert.equal(o.cliente.telefone, "[omitido]");
  assert.equal(o.itens[0].nome, "Cabo");
  assert.ok(!o.itens[0].obs.includes("joao@x.com"));
});

test("números de negócio não são confundidos com telefone (valores e códigos curtos permanecem)", () => {
  const o = minimizar({ valor_total: 13200, codigo: "PED-00012", margem_pct: 30.2 }) as any;
  assert.equal(o.valor_total, 13200);
  assert.equal(o.codigo, "PED-00012");
});

test("o endereço que a VOICE criou para a casa não é dado pessoal: a IA pode dizer; o do cliente continua mascarado", () => {
  const conta = "costaazul1201@voiceambientesinteligentes.com";
  assert.equal(minimizarTexto(`Conta ${conta}, dono ana@gmail.com`), `Conta ${conta}, dono [e-mail]`);
  assert.equal(minimizarTexto("golpe@voiceambientesinteligentes.com.br"), "[e-mail]", "dominio parecido nao passa");
  const o = minimizar({ email: conta, dono: { email: "ana@gmail.com", telefone: "47999991234" } }) as any;
  assert.deepEqual([o.email, o.dono.email, o.dono.telefone], [conta, "[omitido]", "[omitido]"]);
  assert.equal(enderecoDaVoice(`${conta}, ana@gmail.com`), false);
});
