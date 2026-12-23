// Regras vivas e registros dos setores (varredura de 22/12/2026): estados finais, campos exigidos por estado, alcada da
// direcao, faixa de numeros, periodo, NPS derivado, rascunhos legiveis, filtro "vazio", alerta dispensado e demanda cancelada.
import assert from "node:assert/strict";
import { test } from "node:test";

import { avaliarSetor, preencher, validarCatalogo } from "../../supabase/functions/_shared/setores/motor.ts";
import { RegistroInvalido, tipoDoSetor, validarRegistro } from "../../supabase/functions/_shared/setores/registros.ts";
import { CATALOGO } from "../../supabase/functions/_shared/setores/catalogo.ts";
import { TRANSICOES, classificarDemanda, validarTransicao } from "../../apps/web/js/domain/demandas.js";

const setor = (id) => CATALOGO.find((s) => s.id === id);
const recusa = (fn, trecho) => assert.throws(fn, (e) => e instanceof RegistroInvalido && e.message.includes(trecho), trecho);
const DIRECAO = { papel: "direcao", nome: "Fernando", hoje: "2026-12-22" };
const VENDEDOR = { papel: "vendas", nome: "Vendedor", hoje: "2026-12-22" };

test("catalogo real continua valido com as regras novas", () => {
  assert.deepEqual(validarCatalogo(CATALOGO), []);
});

test("estado final: so a direcao reabre, e com motivo", () => {
  const v = setor("vendas"), t = tipoDoSetor(v, "oportunidade");
  const existente = { estado: "perdida", titulo: "Casa X", dados: { cliente_nome: "X", tipo_imovel: "casa_alto_padrao", fase_obra: t.campos.find((c) => c.id === "fase_obra").opcoes[0], valor_estimado: "1000.00", proximo_passo: "ligar", data_proximo_passo: "2026-12-30", motivo_perda: "preco" } };
  recusa(() => validarRegistro(v, t, { estado: "ganha" }, existente, VENDEDOR), "só a direção reabre");
  recusa(() => validarRegistro(v, t, { estado: "ganha" }, existente, DIRECAO), "informe o motivo");
  const r = validarRegistro(v, t, { estado: "negociacao", motivo: "cliente voltou a negociar" }, existente, DIRECAO);
  assert.equal(r.estado, "negociacao");
  assert.equal(r.motivo_reabertura, "cliente voltou a negociar");
  // ficar no mesmo estado final e editar outro campo: so a direcao, com motivo (V5 da varredura de 23/12/2026)
  recusa(() => validarRegistro(v, t, { estado: "perdida", titulo: "Casa X2" }, existente, VENDEDOR), "só a direção altera");
  assert.equal(validarRegistro(v, t, { estado: "perdida", titulo: "Casa X2", motivo: "nome do cliente errado" }, existente, DIRECAO).titulo, "Casa X2");
});

test("campos exigidos ao entrar no estado (perdida, desqualificado, incidente encerrado)", () => {
  const v = setor("vendas");
  const op = tipoDoSetor(v, "oportunidade");
  const base = { estado: "negociacao", titulo: "Casa Y", dados: { cliente_nome: "Y", tipo_imovel: "casa_alto_padrao", fase_obra: op.campos.find((c) => c.id === "fase_obra").opcoes[0], valor_estimado: "1000.00", proximo_passo: "ligar", data_proximo_passo: "2026-12-30" } };
  recusa(() => validarRegistro(v, op, { estado: "perdida" }, base, VENDEDOR), "Motivo");
  assert.equal(validarRegistro(v, op, { estado: "perdida", dados: { motivo_perda: "preco" } }, base, VENDEDOR).estado, "perdida");
  // apagar o motivo de uma oportunidade ja perdida tambem e recusado
  recusa(() => validarRegistro(v, op, { dados: { motivo_perda: "" } }, { ...base, estado: "perdida", dados: { ...base.dados, motivo_perda: "preco" } }, VENDEDOR), "obrigatório para o estado");
  // registro antigo ja perdido sem motivo: a direcao edita outra coisa (com motivo) sem travar no motivo da perda
  assert.ok(validarRegistro(v, op, { titulo: "Casa Y velha", motivo: "acerto do nome" }, { ...base, estado: "perdida" }, DIRECAO));

  const lead = tipoDoSetor(v, "lead");
  const l = { estado: "em_contato", titulo: "Lead", dados: { nome_contato: "Ana", telefone: "47999990000", origem: lead.campos.find((c) => c.id === "origem").opcoes[0], tipo_imovel: lead.campos.find((c) => c.id === "tipo_imovel").opcoes[0] } };
  recusa(() => validarRegistro(v, lead, { estado: "desqualificado" }, l, VENDEDOR), "obrigatório para o estado");

  const tec = setor("tecnologia"), inc = tipoDoSetor(tec, "incidente");
  const opc = (id) => inc.campos.find((c) => c.id === id).opcoes;
  const i = { estado: "pos_incidente", titulo: "Vazamento", dados: { origem: opc("origem")[0], severidade: opc("severidade")[0], dados_pessoais: "Sim — risco ou dano relevante", data_ciencia: "2026-12-20", sistemas_afetados: "e-mail" } };
  recusa(() => validarRegistro(tec, inc, { estado: "encerrado", dados: { causa_raiz: "senha fraca" } }, i, DIRECAO), "ANPD");
  assert.equal(validarRegistro(tec, inc, { estado: "encerrado", dados: { causa_raiz: "senha fraca", prazo_anpd: "2026-12-23" } }, i, DIRECAO).estado, "encerrado");
  // sem dado pessoal: basta a causa raiz
  const semDado = { ...i, dados: { ...i.dados, dados_pessoais: "Não" } };
  recusa(() => validarRegistro(tec, inc, { estado: "encerrado" }, semDado, DIRECAO), "Causa raiz");
  assert.ok(validarRegistro(tec, inc, { estado: "encerrado", dados: { causa_raiz: "queda de energia" } }, semDado, DIRECAO));
});

test("decisao da direcao: so o papel direcao aprova/reprova; autorizador e quem esta logado", () => {
  const d = setor("direcao"), t = tipoDoSetor(d, "decisao");
  const dados = { tipo_decisao: t.campos.find((c) => c.id === "tipo_decisao").opcoes[0], justificativa: "margem abaixo da politica", autorizador: "Fernando" };
  recusa(() => validarRegistro(d, t, { titulo: "Desconto", estado: "aprovada", dados }, null, VENDEDOR), "só a direção grava");
  // vendedor cria como solicitada; o autorizador digitado e ignorado
  const criada = validarRegistro(d, t, { titulo: "Desconto", dados }, null, VENDEDOR);
  assert.equal(criada.estado, "solicitada");
  assert.equal(criada.dados.autorizador, undefined);
  // direcao aprova: autorizador = nome de quem esta logado; data = hoje
  const aprovada = validarRegistro(d, t, { estado: "aprovada", dados: { autorizador: "Outro Nome" } }, { estado: "em_analise", dados: criada.dados }, DIRECAO);
  assert.equal(aprovada.dados.autorizador, "Fernando");
  assert.equal(aprovada.dados.data_decisao, "2026-12-22");
});

test("numero com faixa, periodo coerente e NPS classificado pela nota no servidor", () => {
  const cx = setor("posvenda"), ps = tipoDoSetor(cx, "pesquisa_satisfacao");
  const nova = (dados) => validarRegistro(cx, ps, { titulo: "NPS", dados: { cliente_nome: "C", momento: ps.campos.find((c) => c.id === "momento").opcoes[0], ...dados } }, null, VENDEDOR);
  recusa(() => nova({ nota_nps: 11 }), "de 0 a 10");
  recusa(() => nova({ nota_nps: "-1" }), "de 0 a 10");
  assert.equal(nova({ nota_nps: 2 }).dados.classificacao, "detrator");
  assert.equal(nova({ nota_nps: 3, classificacao: "promotor" }).dados.classificacao, "detrator");
  assert.equal(nova({ nota_nps: "7" }).dados.classificacao, "neutro");
  assert.equal(nova({ nota_nps: 10 }).dados.classificacao, "promotor");
  // sem nota: a classificacao nunca e gravada a mao (V15 de 23/12/2026)
  assert.equal(nova({ classificacao: "neutro" }).dados.classificacao, undefined);
  // mudar so a nota de uma pesquisa existente reclassifica
  const alt = validarRegistro(cx, ps, { dados: { nota_nps: 9 } }, { estado: "respondida", dados: { cliente_nome: "C", momento: "x", nota_nps: "4", classificacao: "detrator" } }, VENDEDOR);
  assert.equal(alt.dados.classificacao, "promotor");

  const pes = setor("pessoas"), au = tipoDoSetor(pes, "ausencia");
  const aus = (dados) => validarRegistro(pes, au, { titulo: "Férias", dados: { tipo_ausencia: au.campos.find((c) => c.id === "tipo_ausencia").opcoes[0], colaborador_ref: "Ana", ...dados } }, null, { papel: "pessoas" });
  recusa(() => aus({ data_inicio: "2026-12-20", data_fim: "2026-12-10" }), "não pode ser antes");
  recusa(() => aus({ data_inicio: "2026-12-10", data_fim: "2026-12-20", dias: -3 }), "no mínimo 0");
  assert.equal(aus({ data_inicio: "2026-12-10", data_fim: "2026-12-10", dias: 1 }).dados.dias, "1");
});

test("rascunho legivel: nome do cargo, data DD/MM/AAAA e variavel ausente como (a definir)", () => {
  assert.equal(preencher("Prazo {{prazo}} · {{nada}} · {{n}}", { prazo: "2026-12-31", n: 0 }), "Prazo 31/12/2026 · (a definir) · 0");
  const s = {
    id: "marketing", sigla: "CMO", nome: "Marketing", diretor: { nome: "P", titulo: "Diretora de Marketing" },
    equipe: [{ papel: "produtor_conteudo", nome: "Produtor de conteúdo" }, { papel: "coord", nome: "Coordenação" }],
    registros: [{ tipo: "conteudo", nome: "Conteúdo", estados: ["ideia", "publicado"], estado_inicial: "ideia", estados_finais: ["publicado"], campos: [{ id: "data_publicacao", rotulo: "Data", tipo: "data" }, { id: "link", rotulo: "Link", tipo: "texto" }] }],
    modelos: [{ id: "m", tipo: "email", assunto: "{{titulo}}", corpo: "Resp.: {{responsavel}}; publica em {{data_publicacao}}; link {{link}}" }],
    sentinelas: [{ id: "MKT_X", titulo: "{{titulo}}", severidade: "MEDIO", mensagem: "x", gatilho: { tipo: "faltando", registro: "conteudo", campo: "link" }, acoes: [{ tipo: "rascunho", modelo: "m" }] }],
  };
  const [a] = avaliarSetor(s, [{ id: "1", tipo: "conteudo", titulo: "Post", estado: "ideia", responsavel: "produtor_conteudo", criado_em: "2026-12-01", atualizado_em: "2026-12-01", dados: { data_publicacao: "2026-12-28" } }], Date.parse("2026-12-22T12:00:00Z"));
  assert.equal(a.rascunhos[0].corpo, "Resp.: Produtor de conteúdo; publica em 28/12/2026; link (a definir)");
});

test("filtro 'vazio': P1 com primeira resposta registrada nao alerta; finais nas regras nao_em", () => {
  const cx = setor("posvenda");
  const hoje = Date.parse("2026-12-22T15:00:00Z");
  const ch = (id, dados, estado = "aberto") => ({ id, tipo: "chamado", titulo: `Chamado ${id}`, estado, criado_em: "2026-12-20", atualizado_em: "2026-12-22", dados: { prioridade: "P1_critico", data_limite_resposta: "2026-12-21", data_limite_solucao: "2026-12-21", ...dados } });
  const al = avaliarSetor(cx, [ch("A", {}), ch("B", { data_primeira_resposta: "2026-12-21" }), ch("C", {}, "fechado"), ch("D", {}, "cancelado")], hoje);
  const p1 = al.filter((a) => a.sentinela === "CX_P1_SEM_RESPOSTA").map((a) => a.registro_id);
  assert.deepEqual(p1, ["A"]);
  const sla = al.filter((a) => a.sentinela === "CX_CHAMADO_SLA_VENCIDO").map((a) => a.registro_id).sort();
  assert.deepEqual(sla, ["A", "B"]);
});

test("varredura: alerta dispensado tambem e resolvido quando a condicao some", async () => {
  globalThis.Deno ??= { env: { get: () => undefined } };
  const { paraResolver } = await import("../../supabase/functions/_shared/setores/varredura.ts");
  const ex = [{ chave: "A", estado: "ativo" }, { chave: "B", estado: "dispensado" }, { chave: "C", estado: "resolvido" }, { chave: "D", estado: "dispensado" }];
  assert.deepEqual(paraResolver(ex, (k) => k === "D").map((e) => e.chave), ["A", "B"]);
});

test("demanda pode ser cancelada com motivo e sai das excecoes", () => {
  for (const de of ["triagem", "atribuida", "aceita", "andamento"]) assert.ok(TRANSICOES[de].includes("cancelada"), de);
  assert.deepEqual(TRANSICOES.cancelada, []);
  assert.equal(validarTransicao({ de: "andamento", para: "cancelada", tipo: "tarefa" }).ok, false);
  assert.equal(validarTransicao({ de: "andamento", para: "cancelada", tipo: "tarefa", nota: "cliente desistiu" }).ok, true);
  assert.equal(validarTransicao({ de: "encerrada", para: "cancelada", tipo: "tarefa", nota: "não vale" }).ok, false);
  assert.deepEqual(classificarDemanda({ estado: "cancelada", responsavel: null, prazo: "2020-01-01", criado_em: "2020-01-01" }, "2026-12-22"), []);
});
