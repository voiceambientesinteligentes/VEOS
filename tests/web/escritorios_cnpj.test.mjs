// Escritorios pelo CNPJ (CSO-17): filtro das linhas da Receita, normalizacao, lead e o filtro em streaming do job.
// Linhas SINTETICAS no layout real dos dados abertos (CNPJs e nomes inventados). Nenhum dado real no repositorio.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  areaDe, capitalizar, competenciaMaisRecente, dataReceita, filtrarEstabelecimento, filtrosConsulta, formatarCnpj, lerLinhaCsv, lerRegiao,
  linhaParaBanco, montarLead, normalizarEmail, normalizarTelefone, passaPreFiltro, textoBusca,
} from "../../apps/web/js/domain/escritorios_cnpj.js";
import { filtrarLinhas, lerEmpresas } from "../../scripts/cnpj-escritorios.mjs";

/** Linha de Estabelecimentos no layout da Receita (30 campos entre aspas, ";"). */
function linha(o = {}) {
  const c = {
    basico: "12345678", ordem: "0001", dv: "90", matriz: "1", fantasia: "ESTUDIO TESTE ARQUITETURA", situacao: "02", data_sit: "20200101", motivo: "00",
    exterior: "", pais: "", inicio: "20150312", principal: "7111100", secundarios: "", tipo_log: "RUA", logradouro: "DAS FLORES", numero: "100",
    complemento: "SALA 2", bairro: "CENTRO", cep: "88330000", uf: "SC", municipio: "8161", ddd1: "47", tel1: "33334444", ddd2: "47", tel2: "999998888",
    ddd_fax: "", fax: "", email: "Contato@EstudioTeste.com.br", esp: "", data_esp: "", ...o,
  };
  return Object.values(c).map((v) => `"${v}"`).join(";");
}

test("CSV da Receita: aspas, ';' dentro de aspas, aspas escapadas e campos vazios", () => {
  assert.deepEqual(lerLinhaCsv('"a";"b;c";"";"d""e"'), ["a", "b;c", "", 'd"e']);
  assert.deepEqual(lerLinhaCsv("1;2;;3"), ["1", "2", "", "3"]);
  assert.deepEqual(lerLinhaCsv('"x";'), ["x", ""]);
  assert.equal(lerLinhaCsv(linha()).length, 30);
});

test("filtro: CNAE principal OU secundario, so ATIVA, so a UF (e municipios) da regiao", () => {
  const ok = filtrarEstabelecimento(lerLinhaCsv(linha()));
  assert.equal(ok.cnpj, "12345678000190");
  assert.equal(ok.area, "arquitetura");
  assert.deepEqual(ok.telefones, ["(47) 3333-4444", "(47) 99999-8888"]);
  assert.equal(ok.email, "contato@estudioteste.com.br");
  assert.equal(ok.cep, "88330-000");
  assert.equal(ok.data_inicio, "2015-03-12");
  assert.equal(ok.logradouro, "RUA DAS FLORES, 100, SALA 2");
  // design de interiores so no secundario
  const sec = filtrarEstabelecimento(lerLinhaCsv(linha({ principal: "4759899", secundarios: "4330404,7410202" })));
  assert.equal(sec.area, "interiores");
  assert.deepEqual(sec.cnaes_secundarios, ["4330404", "7410202"]);
  assert.equal(filtrarEstabelecimento(lerLinhaCsv(linha({ secundarios: "7410202" }))).area, "ambos");
  // fora: outro CNAE, baixada/inapta, outra UF, outro municipio
  assert.equal(filtrarEstabelecimento(lerLinhaCsv(linha({ principal: "4120400" }))), null);
  assert.equal(filtrarEstabelecimento(lerLinhaCsv(linha({ situacao: "08" }))), null);
  assert.equal(filtrarEstabelecimento(lerLinhaCsv(linha({ situacao: "04" }))), null);
  assert.equal(filtrarEstabelecimento(lerLinhaCsv(linha({ uf: "PR" }))), null);
  assert.ok(filtrarEstabelecimento(lerLinhaCsv(linha({ uf: "PR" })), { ufs: ["SC", "PR"] }));
  assert.equal(filtrarEstabelecimento(lerLinhaCsv(linha()), { ufs: ["SC"], municipiosCodigos: new Set(["8039"]) }), null);
  assert.ok(filtrarEstabelecimento(lerLinhaCsv(linha()), { ufs: ["SC"], municipiosCodigos: new Set(["8161"]) }));
  assert.equal(filtrarEstabelecimento(["curta"]), null);
});

test("pre-filtro barato descarta sem separar campos", () => {
  assert.equal(passaPreFiltro(linha()), true);
  assert.equal(passaPreFiltro(linha({ principal: "4120400" })), false);
  assert.equal(passaPreFiltro(linha({ uf: "RS" })), false);
  assert.equal(passaPreFiltro(linha({ uf: "RS" }), ["RS"]), true);
});

test("telefone, e-mail, data, CNPJ e nomes", () => {
  assert.equal(normalizarTelefone("47", "33334444"), "(47) 3333-4444");
  assert.equal(normalizarTelefone(" 047", "999998888"), "(47) 99999-8888");
  assert.equal(normalizarTelefone("", "4733334444"), "(47) 3333-4444");
  assert.equal(normalizarTelefone("47", "1234"), null);
  assert.equal(normalizarTelefone("47", "00000000"), null);
  assert.equal(normalizarTelefone("", ""), null);
  assert.equal(normalizarEmail(" Fulano@Escritorio.COM.BR "), "fulano@escritorio.com.br");
  assert.equal(normalizarEmail("sem-arroba.com"), null);
  assert.equal(normalizarEmail(""), null);
  assert.equal(dataReceita("20150312"), "2015-03-12");
  assert.equal(dataReceita("20150231"), null);
  assert.equal(dataReceita("0"), null);
  assert.equal(formatarCnpj("12345678000190"), "12.345.678/0001-90");
  assert.equal(capitalizar("ESTUDIO SILVA E SOUZA ARQUITETURA LTDA"), "Estudio Silva e Souza Arquitetura Ltda");
  assert.equal(capitalizar("JOAO DA SILVA ME"), "Joao da Silva ME");
  assert.equal(textoBusca("Balneário  Camboriú", "Ateliê-X"), "balneario camboriu atelie x");
  assert.equal(areaDe("1111111", []), null);
});

test("regiao configuravel (padrao SC inteiro) e competencia mais recente", () => {
  assert.deepEqual(lerRegiao({}), { ufs: ["SC"], municipios: [] });
  assert.deepEqual(lerRegiao({ ufs: "sc, pr", municipios: "Itajaí; Balneário Camboriú" }), { ufs: ["SC", "PR"], municipios: ["itajai", "balneario camboriu"] });
  assert.equal(competenciaMaisRecente(["/public.php/webdav/", "/public.php/webdav/2026-11/", "/public.php/webdav/2026-12/", "/public.php/webdav/cnpj.tar.gz"]), "2026-12");
  assert.equal(competenciaMaisRecente(["x"]), null);
});

test("linha do banco junta razao social, porte e municipio; busca sem acento", () => {
  const e = filtrarEstabelecimento(lerLinhaCsv(linha()));
  const l = linhaParaBanco(e, { razao_social: "ESTUDIO TESTE LTDA", porte: "01" }, "ITAJAI", "2026-12", "2026-12-15T07:00:00.000Z");
  assert.equal(l.razao_social, "ESTUDIO TESTE LTDA");
  assert.equal(l.porte, "micro");
  assert.equal(l.municipio, "ITAJAI");
  assert.equal(l.competencia, "2026-12");
  assert.ok(l.busca.includes("estudio teste ltda") && l.busca.includes("itajai") && l.busca.includes("12345678000190"));
  assert.equal(linhaParaBanco(e, {}, null, "2026-12").porte, null);
  assert.equal("lead_registro_id" in l, false); // o job nunca mexe no "virar lead"
});

test("filtros da consulta: normalizados e com limites", () => {
  assert.deepEqual(filtrosConsulta(new URLSearchParams("busca=Ateliê%20X&municipio=ITAJAI&contato=email&area=interiores&lead=sem&pagina=3")),
    { busca: "atelie x", municipio: "ITAJAI", contato: "email", area: "interiores", lead: "sem", pagina: 3 });
  assert.deepEqual(filtrosConsulta({ contato: "fax", area: "x", lead: "talvez", pagina: "-5" }), { busca: "", municipio: "", contato: "", area: "", lead: "", pagina: 1 });
  assert.equal(filtrosConsulta({ pagina: "99999" }).pagina, 1000);
});

test("virar lead: registro 'lead' do Comercial com os campos obrigatorios; sem telefone explica", () => {
  const e = linhaParaBanco(filtrarEstabelecimento(lerLinhaCsv(linha())), { razao_social: "ESTUDIO TESTE LTDA", porte: "01" }, "ITAJAI", "2026-12");
  const { erros, registro } = montarLead(e);
  assert.deepEqual(erros, []);
  assert.equal(registro.setor, "vendas");
  assert.equal(registro.tipo, "lead");
  assert.equal(registro.estado, "novo");
  assert.equal(registro.titulo, "Estudio Teste Arquitetura · Itajai");
  assert.equal(registro.dados.nome_contato, "Estudio Teste Arquitetura");
  assert.equal(registro.dados.telefone, "(47) 3333-4444");
  assert.equal(registro.dados.email, "contato@estudioteste.com.br");
  assert.equal(registro.dados.origem, "prospeccao_ativa");
  assert.equal(registro.dados.tipo_imovel, "outro");
  assert.equal(registro.dados.cidade, "Itajai / Centro");
  assert.match(registro.dados.interesse, /CNPJ 12\.345\.678\/0001-90/);
  assert.match(registro.dados.interesse, /Outros telefones: \(47\) 99999-8888/);
  const sem = montarLead({ ...e, telefones: [] });
  assert.equal(sem.registro, undefined);
  assert.match(sem.erros[0], /exige telefone/);
  assert.match(montarLead(null).erros[0], /não encontrado/);
});

test("job: filtra um fluxo de linhas (streaming, com limite) e junta a razao social so dos achados", async () => {
  async function* fluxo(ls) { for (const l of ls) yield l; }
  const ls = [
    linha(),
    linha({ basico: "22222222", principal: "4120400" }), // outro CNAE
    linha({ basico: "33333333", uf: "PR" }), // outra UF
    linha({ basico: "44444444", situacao: "08" }), // baixada
    linha({ basico: "55555555", principal: "4759899", secundarios: "7410202", fantasia: "" }),
    linha({ basico: "66666666" }), // depois do limite
  ];
  const { lidas, achados } = await filtrarLinhas(fluxo(ls), { ufs: ["SC"], limite: 5 });
  assert.equal(lidas, 5);
  assert.deepEqual([...achados.keys()], ["12345678000190", "55555555000190"]);
  // repetir a mesma linha nao duplica (Map por CNPJ = idempotente, como o upsert)
  await filtrarLinhas(fluxo([linha()]), { ufs: ["SC"] }, achados);
  assert.equal(achados.size, 2);
  const empresas = await lerEmpresas(fluxo(['"12345678";"ESTUDIO TESTE; LTDA";"2062";"49";"1000,00";"01";""', '"99999999";"OUTRA";"2062";"49";"0,00";"05";""']), new Set(["12345678", "55555555"]));
  assert.deepEqual([...empresas.entries()], [["12345678", { razao_social: "ESTUDIO TESTE; LTDA", porte: "01" }]]);
});
