// Regras puras dos cadastros internos. Casos SINTETICOS (nenhum dado real). Preparado em 21/12/2026 - AGUARDANDO TESTE.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agruparPorDiretoria, aVencer, CATALOGO_CADASTROS, conflitosDeAgenda, extrairValidade, podeAcessarTipo, situacaoValidade, TIPOS_POR_ID, tiposVisiveis, validarCadastro, visivelPara,
} from "../../apps/web/js/domain/cadastros.js";

const HOJE = "2026-12-21";

test("catalogo: ids unicos, setores validos, campos coerentes e titulo montado a partir dos campos", () => {
  const setores = new Set(["direcao", "pessoas", "marketing", "tecnologia", "posvenda", "operacoes", "secretaria"]);
  assert.equal(new Set(CATALOGO_CADASTROS.map((t) => t.id)).size, CATALOGO_CADASTROS.length);
  assert.equal(CATALOGO_CADASTROS.length, 20);
  for (const t of CATALOGO_CADASTROS) {
    assert.ok(setores.has(t.setor_id), t.id);
    assert.equal(typeof t.titulo_de, "function");
    assert.ok(t.campos.some((c) => c.obrigatorio), t.id);
    for (const c of t.campos) {
      assert.ok(["texto", "textarea", "data", "numero", "opcoes", "sim_nao"].includes(c.tipo), `${t.id}.${c.id}`);
      if (c.tipo === "opcoes") assert.ok(c.opcoes.length >= 2);
    }
    if (t.validade) assert.ok(t.campos.some((c) => c.id === t.validade.campo && c.tipo === "data"), t.id);
  }
});

test("sensiveis: so os tipos de dados de pessoas do CHRO", () => {
  const sens = CATALOGO_CADASTROS.filter((t) => t.sensivel).map((t) => t.id).sort();
  assert.deepEqual(sens, ["ausencia", "avaliacao_desempenho", "bem_em_custodia", "certificado", "colaborador", "treinamento"]);
});

test("validacao: obrigatorios, datas reais, numeros dentro do limite, opcoes conhecidas e campos extras descartados", () => {
  assert.equal(validarCadastro("certificado", {}).ok, false);
  assert.equal(validarCadastro("certificado", { pessoa: "Pessoa Teste", certificado: "NR-10", validade: "2026-02-30" }).ok, false);
  const ok = validarCadastro("certificado", { pessoa: "Pessoa Teste", certificado: "NR-10", validade: "2027-03-01", intruso: "x" });
  assert.equal(ok.ok, true);
  assert.equal(ok.dados.intruso, undefined);
  assert.equal(ok.titulo, "Pessoa Teste · NR-10");
  assert.equal(ok.validade, "2027-03-01");
  const base = { pessoa: "Pessoa Teste", funcao: "Funcao Teste", vinculo: "clt", horas_semana: 40 };
  assert.equal(validarCadastro("colaborador", base).ok, true);
  assert.equal(validarCadastro("colaborador", { ...base, horas_semana: 200 }).ok, false);
  assert.equal(validarCadastro("colaborador", { ...base, horas_semana: "abc" }).ok, false);
  assert.equal(validarCadastro("colaborador", { ...base, vinculo: "inventado" }).ok, false);
  assert.equal(validarCadastro("colaborador", { ...base, horas_semana: "37,5" }).dados.horas_semana, 37.5);
  assert.equal(validarCadastro("tipo_que_nao_existe", {}).ok, false);
});

test("regras entre campos: fim depois do inicio e devolucao depois da entrega", () => {
  const aus = { pessoa: "Pessoa Teste", tipo: "ferias", inicio: "2027-01-10", fim: "2027-01-05" };
  assert.equal(validarCadastro("ausencia", aus).ok, false);
  assert.equal(validarCadastro("ausencia", { ...aus, fim: "2027-01-20" }).ok, true);
  const bem = { item: "Item Teste", pessoa: "Pessoa Teste", entregue_em: "2026-12-01", devolvido_em: "2026-11-30" };
  assert.equal(validarCadastro("bem_em_custodia", bem).ok, false);
  assert.equal(validarCadastro("bem_em_custodia", { ...bem, devolvido_em: "2026-12-10" }).ok, true);
});

test("imagem autorizada: sem autorizacao (ou vencida) nao pode ser publicavel", () => {
  const img = { descricao: "Foto Teste", onde_esta: "pasta teste", autor: "Autor Teste" };
  assert.equal(validarCadastro("imagem_autorizada", { ...img, publicavel: "sim" }, HOJE).ok, false);
  assert.equal(validarCadastro("imagem_autorizada", { ...img, publicavel: "nao" }, HOJE).ok, true);
  assert.equal(validarCadastro("imagem_autorizada", { ...img, autorizado_por: "Pessoa Teste", validade: "2026-12-01", publicavel: "sim" }, HOJE).ok, false);
  assert.equal(validarCadastro("imagem_autorizada", { ...img, autorizado_por: "Pessoa Teste", validade: "2027-12-01", publicavel: "sim" }, HOJE).ok, true);
  assert.equal(validarCadastro("imagem_autorizada", { ...img, autorizado_por: "Pessoa Teste", publicavel: "sim" }, HOJE).ok, true);
});

test("validade: vencido, a vencer dentro do aviso, em dia e sem validade; o proprio dia ainda vale", () => {
  const cert = (validade) => ({ tipo: "certificado", dados: { validade } });
  assert.equal(situacaoValidade(cert("2026-12-20"), HOJE).situacao, "vencido");
  assert.equal(situacaoValidade(cert("2026-12-21"), HOJE).situacao, "a_vencer");
  assert.equal(situacaoValidade(cert("2027-01-20"), HOJE).situacao, "a_vencer"); // 30 dias
  assert.equal(situacaoValidade(cert("2027-01-21"), HOJE).situacao, "em_dia"); // 31 dias
  assert.equal(situacaoValidade(cert("2027-01-20"), HOJE).dias, 30);
  assert.equal(situacaoValidade({ tipo: "certificado", dados: {} }, HOJE).situacao, "sem_validade");
  assert.equal(situacaoValidade({ tipo: "funcao_cargo", dados: { nome: "x" } }, HOJE).situacao, "sem_validade");
  assert.equal(situacaoValidade({ tipo: "certificado", validade: "2026-12-01", dados: {} }, HOJE).situacao, "vencido"); // coluna tem prioridade
  assert.equal(extrairValidade("documento_controle", { proxima_revisao: "2027-05-05" }), "2027-05-05");
  assert.equal(extrairValidade("pauta_editorial", { tema: "x" }), null);
});

test("a vencer: so ativos vencidos ou no aviso, do mais urgente ao menos", () => {
  const lista = aVencer([
    { id: "1", tipo: "certificado", titulo: "A", estado: "ativo", validade: "2027-01-10" },
    { id: "2", tipo: "certificado", titulo: "B", estado: "ativo", validade: "2026-12-01" },
    { id: "3", tipo: "certificado", titulo: "C", estado: "arquivado", validade: "2026-12-01" },
    { id: "4", tipo: "treinamento", titulo: "D", estado: "ativo", validade: "2028-01-01" },
    { id: "5", tipo: "pauta_editorial", titulo: "E", estado: "ativo" },
  ], HOJE);
  assert.deepEqual(lista.map((x) => x.id), ["2", "1"]);
  assert.equal(lista[0].situacao, "vencido");
  assert.equal(lista[1].situacao, "a_vencer");
});

test("privacidade: direcao ve tudo; demais so o proprio setor; sensivel nao vaza para outra diretoria", () => {
  const direcao = { papel: "direcao", user_id: "x" };
  assert.equal(tiposVisiveis(direcao).length, CATALOGO_CADASTROS.length);
  assert.equal(podeAcessarTipo(TIPOS_POR_ID.colaborador, { papel: "pessoas" }), true);
  assert.equal(podeAcessarTipo(TIPOS_POR_ID.colaborador, { papel: "marketing" }), false);
  assert.equal(podeAcessarTipo(TIPOS_POR_ID.colaborador, { papel: "secretaria" }), false);
  assert.equal(podeAcessarTipo(TIPOS_POR_ID.pauta_editorial, { papel: "tecnologia" }), false);
  assert.deepEqual(tiposVisiveis({ papel: "tecnologia" }).map((t) => t.id).sort(), ["incidente_sistema", "integracao_inventario", "mudanca_sistema", "padrao_tecnico"]);
  assert.equal(visivelPara({ tipo: "certificado" }, { papel: "financas" }), false);
  assert.equal(visivelPara({ tipo: "certificado" }, direcao), true);
  assert.equal(tiposVisiveis({ papel: "vendas" }).length, 0);
});

test("agrupamento por diretoria na ordem da tela, sem grupos vazios", () => {
  const g = agruparPorDiretoria(tiposVisiveis({ papel: "direcao" }));
  assert.equal(g[0].setor_id, "direcao");
  assert.equal(g.length, 7);
  assert.equal(agruparPorDiretoria(tiposVisiveis({ papel: "pessoas" })).length, 1);
});

test("agenda: conflito so para o MESMO participante e com horarios que se sobrepoem", () => {
  const existentes = [{ id: "r1", titulo: "Reuniao A", dados: { data: "2027-02-01", hora: "10:00", duracao_min: 60, participantes: "Ana, Bruno" } }];
  const novo = (hora, participantes, extra = {}) => ({ dados: { data: "2027-02-01", hora, participantes, ...extra } });
  assert.equal(conflitosDeAgenda(novo("10:30", "bruno"), existentes).length, 1); // sobrepoe, mesma pessoa (sem diferenciar maiusculas)
  assert.deepEqual(conflitosDeAgenda(novo("10:30", "Bruno"), existentes)[0].em_comum, ["bruno"]);
  assert.equal(conflitosDeAgenda(novo("10:30", "Carla"), existentes).length, 0); // outra pessoa
  assert.equal(conflitosDeAgenda(novo("11:00", "Ana"), existentes).length, 0); // comeca quando a outra termina
  assert.equal(conflitosDeAgenda(novo("09:30", "Ana", { duracao_min: 30 }), existentes).length, 0);
  assert.equal(conflitosDeAgenda(novo("09:30", "Ana", { duracao_min: 45 }), existentes).length, 1);
  assert.equal(conflitosDeAgenda({ id: "r1", dados: { data: "2027-02-01", hora: "10:00", participantes: "Ana" } }, existentes).length, 0); // editar a propria reuniao
});

test("reuniao: hora precisa estar no formato 14:30 e participantes sao obrigatorios", () => {
  const r = { titulo: "Reuniao Teste", data: "2027-02-01", hora: "9h", participantes: "Ana" };
  assert.equal(validarCadastro("reuniao_agenda", r).ok, false);
  assert.equal(validarCadastro("reuniao_agenda", { ...r, hora: "09:00" }).ok, true);
  assert.equal(validarCadastro("reuniao_agenda", { ...r, hora: "09:00", participantes: "" }).ok, false);
});
