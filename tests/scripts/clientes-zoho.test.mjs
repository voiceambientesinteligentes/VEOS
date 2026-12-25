// Importacao dos clientes do backup do Zoho (scripts/lib/clientes-zoho.mjs). Nomes e numeros ficticios.
import assert from "node:assert/strict";
import { test } from "node:test";

import { cidadeLimpa, lerCsv, montarImportacao, telefoneBR, ufDoEstado } from "../../scripts/lib/clientes-zoho.mjs";

const base = (extra) => ({ "Contact ID": "1", "Contact Name": "Fulana de Teste", "Contact Type": "customer", "Customer Number": "CLI-9", "Created Time": "2024-02-10 10:00:00", Status: "Active", "First Name": "", "Last Name": "", ...extra });
const um = (contato, resto = {}) => montarImportacao({ contatos: [base({ "Contact Name": "Fulana Silva", ...contato })], ...resto }).clientes[0];

test("CSV do Zoho: aspas, virgula e quebra de linha dentro do campo", () => {
  assert.deepEqual(lerCsv('\uFEFFNome,Nota\r\n"Silva, Ana","linha 1\nlinha ""2"""\r\nBeto,\r\n'), [{ Nome: "Silva, Ana", Nota: 'linha 1\nlinha "2"' }, { Nome: "Beto", Nota: "" }]);
});

test("telefone, cidade e estado saem no formato do VEOS", () => {
  assert.equal(telefoneBR("+55-47999990000"), "47999990000");
  assert.equal(telefoneBR("47 9999-0000"), "4799990000");
  for (const ruim of ["32631147", "", "47", "4799999000047988880000", null]) assert.equal(telefoneBR(ruim), null);
  assert.deepEqual(["Santa Catarina ", "SANTA CATARINA", "Santa Catatina", "sc", "Paraná", "Lua"].map(ufDoEstado), ["SC", "SC", "SC", "SC", "PR", null]);
  assert.deepEqual(["BALNEÁRIO CAMBORIÚ", "Balenário Camboriú", "RIO DO SUL", "Itajaí", ""].map(cidadeLimpa), ["Balneário Camboriú", "Balneário Camboriú", "Rio do Sul", "Itajaí", null]);
});

test("completa o cadastro com pessoa de contato, conta do CRM e orcamento, sem inventar", () => {
  const c = um({ "Billing City": "ITAJAÍ", "Billing State": "Santa Catarina" }, {
    pessoas: [{ "Customer ID": "1", MobilePhone: "+55-47988887777", EmailID: "fulana@casa.com.br" }],
    contas: [{ "ID do registro": "a1", "Conta Nome": "FULANA SILVA", Telefone: "4733334444", "Rua de cobrança": "Rua A, 10", "CEP de cobrança": "88330000", "Cidade de cobrança": "Itajaí", "Estado de cobrança": "SC" }],
    negocios: [{ "Conta Nome.id": "a1", "Negócio Nome": "Torre X 501" }, { "Conta Nome.id": "a1", "Negócio Nome": "Fulana Silva" }],
    orcamentos: [{ cliente_id: "1", obra: "Torre X 501", pessoas: [], cobranca: null, entrega: null }],
  });
  assert.equal(c.dados.telefone, "47988887777");
  assert.equal(c.dados.email, "fulana@casa.com.br");
  assert.equal(c.dados.endereco_obra, "Rua A, 10, CEP 88330000");
  assert.equal(c.dados.uf, "SC");
  assert.match(c.dados.observacao, /Outros telefones: 4733334444\./);
  assert.match(c.dados.observacao, /Obra\(s\) no Zoho: Torre X 501\./);
  assert.deepEqual(c.faltando, ["CPF/CNPJ"]);
  const vazio = um({});
  assert.deepEqual(vazio.faltando, ["telefone", "e-mail", "endereço", "cidade", "CPF/CNPJ"]);
  assert.deepEqual(vazio.erros, []);
});

test("e-mail da VOICE, do dono (repetido) e conta da casa nunca viram o e-mail do cliente", () => {
  const { clientes } = montarImportacao({ contatos: [
    base({ "Contact ID": "1", "Contact Name": "Ana Silva", EmailID: "dono@exemplo-dono.com" }), base({ "Contact ID": "2", "Contact Name": "Beto Silva", EmailID: "dono@exemplo-dono.com" }),
    base({ "Contact ID": "3", "Contact Name": "Caio Silva", EmailID: "contato@voiceambientesinteligentes.com" }), base({ "Contact ID": "4", "Contact Name": "Duda Silva", EmailID: "voice.dudasilva@gmail.com" }),
  ] });
  assert.deepEqual(clientes.map((c) => c.dados.email), [null, null, null, null]);
  assert.match(clientes[3].dados.observacao, /Conta da casa .*voice\.dudasilva@gmail\.com/);
});

test("documento so entra com digito verificador certo; empresa x pessoa; numero de apartamento nao e empresa", () => {
  const cpf = um({ Notes: "CPF: 529.982.247-25" });
  assert.equal(cpf.dados.documento, "52998224725");
  assert.equal(cpf.dados.tipo, "pf");
  const ruim = um({ Notes: "CPF: 529.982.247-26" });
  assert.equal(ruim.dados.documento, null);
  assert.match(ruim.dados.observacao, /não confere/);
  assert.equal(um({ "Contact Name": "Condomínio Edifício Modelo" }).dados.tipo, "pj");
  assert.equal(um({ "Contact Name": "STUDIO MODELO 702" }).dados.tipo, "pf");
});

test("cadastro de teste fica de fora, nome repetido entra com aviso, inativo continua inativo, nome incompleto limpo", () => {
  const { clientes, pulados } = montarImportacao({ contatos: [
    base({ "Contact ID": "1", "Contact Name": "TESTE ZOHO" }), base({ "Contact ID": "2", "Contact Name": "Judite", "Customer Number": "CLI-2" }), base({ "Contact ID": "3", "Contact Name": "JUDITE", "Customer Number": "CLI-3", Status: "Inactive" }),
    base({ "Contact ID": "4", "Contact Name": "Bruno ?" }), base({ "Contact ID": "5", "Contact Name": "ANTONIO SILVA JR." }),
  ], contas: [{ "ID do registro": "a", "Conta Nome": "Judite", Telefone: "47999990000" }] });
  assert.deepEqual(pulados.map((p) => p.nome), ["TESTE ZOHO"]);
  assert.match(clientes[0].dados.observacao, /CLI-3/);
  assert.equal(clientes[0].dados.telefone, null, "a conta do CRM nao diz de qual das duas ela e");
  assert.deepEqual(clientes.map((c) => c.inativo), [false, true, false, false]);
  assert.deepEqual(clientes.slice(2).map((c) => c.dados.nome), ["Bruno", "ANTONIO SILVA JR."]);
});
