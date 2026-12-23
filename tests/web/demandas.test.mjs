// Regras puras da gestão interna (demandas, atas, metas). Casos SINTÉTICOS. Preparado em 21/12/2026 — AGUARDANDO TESTE.
import { test } from "node:test";
import assert from "node:assert/strict";
import { classificarDemanda, mencoesDe, montarResumoDiario, situacaoDaMeta, tendencia, validarTransicao, visivelPara } from "../../apps/web/js/domain/demandas.js";

const U = "11111111-1111-1111-1111-111111111111";

test("fluxo: só as transições previstas; atribuir exige responsável; bloquear exige justificativa; encerrar exige evidência por tipo; reabrir exige motivo", () => {
  assert.equal(validarTransicao({ de: "triagem", para: "encerrada", tipo: "tarefa" }).ok, false);
  assert.equal(validarTransicao({ de: "triagem", para: "atribuida", tipo: "tarefa" }).ok, false);
  assert.equal(validarTransicao({ de: "triagem", para: "atribuida", tipo: "tarefa", responsavel: U }).ok, true);
  assert.equal(validarTransicao({ de: "andamento", para: "bloqueada", tipo: "tarefa", bloqueio_motivo: "x" }).ok, false);
  assert.equal(validarTransicao({ de: "andamento", para: "bloqueada", tipo: "tarefa", bloqueio_motivo: "aguarda a política do jurídico" }).ok, true);
  assert.equal(validarTransicao({ de: "revisao", para: "encerrada", tipo: "incidente_sistema", evidencia: "corrigido" }).ok, false);
  assert.equal(validarTransicao({ de: "revisao", para: "encerrada", tipo: "incidente_sistema", evidencia: "causa: cota do provedor; correção: espera progressiva; verificação posterior: 3 ciclos sem falha" }).ok, true);
  assert.equal(validarTransicao({ de: "encerrada", para: "reaberta", tipo: "tarefa", nota: "" }).ok, false);
  assert.equal(validarTransicao({ de: "encerrada", para: "reaberta", tipo: "tarefa", nota: "o problema voltou" }).ok, true);
  // em revisão também cancela (com motivo): demanda aberta por engano não fica presa
  assert.equal(validarTransicao({ de: "revisao", para: "cancelada", tipo: "tarefa", nota: "" }).ok, false);
  assert.equal(validarTransicao({ de: "revisao", para: "cancelada", tipo: "tarefa", nota: "aberta no setor errado" }).ok, true);
});

test("o solicitante reabre ou cancela a própria demanda (gestao.ts)", async () => {
  const { readFileSync } = await import("node:fs");
  const g = readFileSync("supabase/functions/api/gestao.ts", "utf8");
  assert.match(g, /\["reaberta", "cancelada"\]\.includes\(para\) && d\.solicitante === eu\.user_id/);
  const { TRANSICOES: web } = await import("../../apps/web/js/domain/demandas.js");
  const { TRANSICOES: srv } = await import("../../supabase/functions/_shared/dominio/demandas.js");
  assert.deepEqual(srv, web);
});

test("privacidade por setor: direção vê tudo; os demais só o próprio setor, o que solicitaram ou receberam", () => {
  const d = { setor_id: "financas", responsavel: null, solicitante: U };
  assert.equal(visivelPara(d, { papel: "direcao", user_id: "x" }), true);
  assert.equal(visivelPara(d, { papel: "financas", user_id: "x" }), true);
  assert.equal(visivelPara(d, { papel: "marketing", user_id: "x" }), false);
  assert.equal(visivelPara(d, { papel: "marketing", user_id: U }), true);
});

test("exceções: sem responsável, bloqueada, vencida e triagem parada; encerrada não aparece", () => {
  const hoje = "2026-12-21";
  assert.deepEqual(classificarDemanda({ estado: "triagem", responsavel: null, prazo: "2026-12-10", criado_em: "2026-12-15T10:00:00Z" }, hoje).sort(), ["sem_responsavel", "triagem_parada", "vencida"]);
  assert.deepEqual(classificarDemanda({ estado: "bloqueada", responsavel: U, prazo: null, criado_em: "2026-12-20T10:00:00Z" }, hoje), ["bloqueada"]);
  assert.deepEqual(classificarDemanda({ estado: "encerrada", responsavel: null, prazo: "2020-01-01", criado_em: "2020-01-01T00:00:00Z" }, hoje), []);
});

test("menções com @ viram diretorias", () => {
  assert.deepEqual(mencoesDe("@cfo e @COO precisam ver; @xyz não existe").sort(), ["financas", "operacoes"]);
});

test("meta: sem dado nunca vira zero; atraso de atualização é diferente de resultado ruim; tendência só com 2 pontos de produção", () => {
  const hoje = "2026-12-21";
  assert.equal(situacaoDaMeta(null, hoje).resultado, "sem_base");
  const semDado = situacaoDaMeta({ data_referencia: "2026-12-20", valor_planejado: null, valor_realizado: null, confianca: "baixa" }, hoje);
  assert.equal(semDado.desvio_pct, null);
  assert.equal(semDado.resultado, "sem_base");
  const atrasadaMasBoa = situacaoDaMeta({ data_referencia: "2026-12-01", valor_planejado: 100, valor_realizado: 100, confianca: "alta" }, hoje);
  assert.equal(atrasadaMasBoa.atualizacao, "atrasada");
  assert.equal(atrasadaMasBoa.resultado, "no_alvo");
  const emDiaMasRuim = situacaoDaMeta({ data_referencia: "2026-12-20", valor_planejado: 100, valor_realizado: 50, confianca: "media" }, hoje);
  assert.equal(emDiaMasRuim.atualizacao, "em_dia");
  assert.equal(emDiaMasRuim.resultado, "abaixo");
  assert.equal(tendencia([{ data_referencia: "2026-12-01", valor_realizado: 10, ambiente: "simulacao" }, { data_referencia: "2026-12-08", valor_realizado: 20, ambiente: "simulacao" }]), "sem_base");
  assert.equal(tendencia([{ data_referencia: "2026-12-01", valor_realizado: 10 }, { data_referencia: "2026-12-08", valor_realizado: 20 }]), "subindo");
});

test("resumo diário só descreve; a frase das jornadas adiadas só quando pedida (vendas, caixa e obras já estão no VEOS)", () => {
  const base = { hoje: "2026-12-21", demandas: { abertas: 3 }, exc: { sem_responsavel: 1, bloqueada: 0, vencida: 2 }, metasAtrasadas: 1, pareceres: { total: 4, atencao: 1, critico: 0, sem_dados: 2 }, alertas: 5 };
  const t = montarResumoDiario(base);
  assert.match(t, /nada foi enviado/);
  assert.match(t, /Alertas ativos no Radar: 5\./);
  assert.doesNotMatch(t, /jornadas adiadas/);
  assert.match(montarResumoDiario({ ...base, dependeDeSecao5: true }), /dependem das jornadas adiadas/);
});

test("resumo diário: alertas contados sem os dos robôs de teste (RPC alertas_ativos_contagem)", async () => {
  const { readFileSync } = await import("node:fs");
  const g = readFileSync("supabase/functions/api/gestao.ts", "utf8");
  assert.ok(!g.includes("alertas?estado=eq.ativo&select=id&limit=2000"));
  assert.match(g, /rpc\/alertas_ativos_contagem/);
  assert.match(g, /dependeDeSecao5: false/);
  const sql = readFileSync("supabase/migrations/20261223050000_resumo_dia_sp_alertas.sql", "utf8");
  for (const fn of ["alertas_ativos_contagem(boolean)", "resumo_setor(text, timestamptz)", "painel_executivo(int, timestamptz)"]) assert.ok(sql.includes(`revoke execute on function public.${fn} from public, anon, authenticated`), fn);
  assert.equal((sql.match(/set search_path = ''/g) ?? []).length, 3);
  // V18: o dia e o de Brasilia (nada de p_agora::date); F13: alerta_eh_teste so nos alertas que o resumo usa
  assert.ok(!/p_agora::date/.test(sql));
  assert.match(sql, /\(a\.estado = 'ativo' or \(a\.estado = 'resolvido' and a\.resolvido_em > p_agora - interval '24 hours'\)\)\s+and not public\.alerta_eh_teste/);
});
