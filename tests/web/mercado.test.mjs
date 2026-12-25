// Pesquisa ampla e base de mercado (DEM-00009 e DEM-00010). Nomes ficticios.
import assert from "node:assert/strict";
import { test } from "node:test";

import { acharMunicipios, casarComReceita, normalizarAchado, perfilInstagram, respostaDeMercado } from "../../apps/web/js/domain/mercado.js";
import { avisoDeAmostra, empresaDoResultado, enderecoCanonico, juntarResultados, MAX_CONSULTAS, procuraEmpresas, variarConsulta } from "../../apps/web/js/domain/pesquisa_ampla.js";

const CIDADES = ["BALNEARIO CAMBORIU", "CAMBORIU", "ITAJAI", "ITAPEMA", "PORTO BELO"];

test("varredura: a consulta original primeiro, variacoes sem repetir e com teto", () => {
  const v = variarConsulta("escritório de arquitetura em Itajaí", ["arquitetura alto padrão Itajaí", "ESCRITORIO de arquitetura em itajai"]);
  assert.equal(v[0], "escritório de arquitetura em Itajaí");
  assert.equal(v.length, 4);
  assert.equal(new Set(v.map((x) => x.toLowerCase())).size, 4);
  assert.equal(variarConsulta("norma NBR 5410", Array.from({ length: 20 }, (_, i) => `variação ${i}`)).length, MAX_CONSULTAS);
  assert.ok(procuraEmpresas("arquitetos em BC") && !procuraEmpresas("norma NBR 5410"));
});

test("juntar: intercala as buscas, tira a pagina repetida e conta empresas diferentes", () => {
  const r = juntarResultados([
    [{ url: "https://www.casa-ficticia.com.br/?utm_source=x" }, { url: "https://instagram.com/estudio.ficticio/" }],
    [{ url: "https://casa-ficticia.com.br" }, { url: "https://www.instagram.com/p/abc123/" }, {}],
  ]);
  assert.deepEqual(r.resultados.map((x) => enderecoCanonico(x.url)), ["casa-ficticia.com.br", "instagram.com/estudio.ficticio", "instagram.com/p/abc123"]);
  assert.equal(r.empresas_distintas, 2);
  assert.equal(empresaDoResultado("https://www.instagram.com/p/abc123/"), null);
  assert.equal(juntarResultados([[{ url: "https://a.com.br" }, { url: "https://b.com.br" }]], 1).paginas_distintas, 2);
  const aviso = avisoDeAmostra({ mostrados: 8, consultas: 1, empresas: 5 });
  assert.match(aviso, /AMOSTRA, não o total: 8 resultados de 1 busca /);
  assert.match(aviso, /veos_mercado/);
});

test("cidades no texto livre: apelido, acento e nome dentro de outro nome", () => {
  assert.deepEqual(acharMunicipios("Quantos escritórios em BC, Itajaí e Itapema?", CIDADES), ["BALNEARIO CAMBORIU", "ITAJAI", "ITAPEMA"]);
  assert.deepEqual(acharMunicipios("Balneário Camboriú", CIDADES), ["BALNEARIO CAMBORIU"]);
  assert.deepEqual(acharMunicipios("Camboriú", CIDADES), ["CAMBORIU"]);
  assert.deepEqual(acharMunicipios("Marte", CIDADES), []);
});

test("achado: exige nome, cidade e fonte; limpa Instagram, site e CNPJ; so casa com a Receita quando ha certeza", () => {
  const op = { municipios: CIDADES, fonte: "pesquisa TESTE" };
  const { linha } = normalizarAchado({ nome: " Estúdio  Quimera Arquitetura ", cidade: "bc", instagram: "https://www.instagram.com/Quimera.Arq/?hl=pt", site: "quimera-ficticio.com.br", cnpj: "123", email: "CONTATO@quimera-ficticio.com.br" }, op);
  assert.deepEqual([linha.nome, linha.municipio, linha.instagram, linha.site, linha.cnpj, linha.email, linha.base_confirmada], ["Estúdio Quimera Arquitetura", "BALNEARIO CAMBORIU", "quimera.arq", "https://quimera-ficticio.com.br", null, "contato@quimera-ficticio.com.br", true]);
  assert.match(normalizarAchado({ cidade: "BC" }, op).erro, /sem nome/);
  assert.match(normalizarAchado({ nome: "Sem Cidade" }, op).erro, /falta a cidade/);
  assert.match(normalizarAchado({ nome: "Sem Fonte", cidade: "BC" }, { municipios: CIDADES }).erro, /falta a fonte/);
  assert.equal(normalizarAchado({ nome: "Só atua", cidade: "BC", base_confirmada: false }, op).linha.base_confirmada, false);
  assert.equal(perfilInstagram("@Quimera.Arq"), "quimera.arq");
  const receita = [{ cnpj: "11111111000101", razao_social: "QUIMERA ARQUITETURA E INTERIORES LTDA" }, { cnpj: "22222222000102", razao_social: "ANA SILVA ARQUITETURA LTDA" }, { cnpj: "33333333000103", razao_social: "ANA SILVA PROJETOS ME" }];
  assert.equal(casarComReceita(linha, receita), "11111111000101");
  assert.equal(casarComReceita({ nome_busca: "ana silva arquitetura" }, receita), null, "dois candidatos: nao chuta");
  assert.equal(casarComReceita({ nome_busca: "studio de arquitetura" }, receita), null, "so palavra generica");
});

test("resposta: numero com fonte e data; achado a mais e sede nao confirmada ditos a parte", () => {
  const r = respostaDeMercado([{ municipio: "BALNEARIO CAMBORIU", receita: { principal: 400, secundaria: 64, competencia: "2026-12" }, achados: { total: 12, fora_da_receita: 3, sede_nao_confirmada: 1, ultima: "2026-12-25" } }]);
  assert.equal(r.minimo_conhecido_total, 400);
  assert.equal(r.cidades[0].cidade, "Balneário Camboriú");
  assert.match(r.cidades[0].resposta, /400 com CNPJ ativo .*Receita Federal, 12\/2026.*mais 64 .*secundária; 3 achados em pesquisa .*25\/12\/2026.*1 que atua na cidade/);
  assert.ok(r.como_ler.some((x) => /CAU/.test(x)));
  const loja = respostaDeMercado([{ municipio: "ITAJAI", receita: {}, achados: { total: 2, fora_da_receita: 2, ultima: "2026-12-25" } }], "loja");
  assert.equal(loja.minimo_conhecido_total, 2);
  assert.match(loja.como_ler[0], /mínimo conhecido, não o total/);
});
