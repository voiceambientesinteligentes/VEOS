// Funil comercial proprio (CSO-05): atividades, lembrete, quadro por etapa e agenda. Casos SINTETICOS.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agendaPorDia, avisoDoLembrete, juntarDataHora, lembreteEm, lembretesVencidos, montarQuadro, normalizarAtividade, proximaPorRegistro, resumoFunil, situacaoAtividade,
} from "../../apps/web/js/domain/funil.js";

const AGORA = Date.parse("2026-12-22T15:00:00Z"); // 12:00 em Sao Paulo
const R1 = "11111111-1111-1111-1111-111111111111", R2 = "22222222-2222-2222-2222-222222222222";

test("data e hora de Sao Paulo viram UTC; lembrete = quando menos os minutos (sem lembrete = null)", () => {
  assert.equal(juntarDataHora("2026-12-23", "14:30"), "2026-12-23T17:30:00.000Z");
  assert.equal(juntarDataHora("2026-12-23", ""), "2026-12-23T12:00:00.000Z"); // sem hora: 09:00
  assert.equal(juntarDataHora("23/12/2026", "10:00"), null);
  assert.equal(lembreteEm("2026-12-23T17:30:00.000Z", 30), "2026-12-23T17:00:00.000Z");
  assert.equal(lembreteEm("2026-12-23T17:30:00.000Z", 0), "2026-12-23T17:30:00.000Z");
  assert.equal(lembreteEm("2026-12-23T17:30:00.000Z", null), null);
});

test("atividade: tipo, o que fazer e data sao obrigatorios; lembrete padrao 30 min; data muito antiga e recusada", () => {
  const ok = normalizarAtividade({ tipo: "ligacao", titulo: "Ligar para a Ana", data: "2026-12-23", hora: "10:00", registro_id: R1 }, { agora: AGORA });
  assert.deepEqual(ok.erros, []);
  assert.equal(ok.dados.lembrete_min, 30);
  assert.equal(ok.dados.quando, "2026-12-23T13:00:00.000Z");
  const ruim = normalizarAtividade({ tipo: "fax", titulo: "x" }, { agora: AGORA });
  assert.equal(ruim.erros.length, 3);
  assert.ok(normalizarAtividade({ tipo: "visita", titulo: "Visita", data: "2026-10-01" }, { agora: AGORA }).erros.some((e) => /30 dias/.test(e)));
  assert.equal(normalizarAtividade({ tipo: "visita", titulo: "Visita", data: "2026-12-23", lembrete_min: "sem" }, { agora: AGORA }).dados.lembrete_min, null);
  assert.ok(normalizarAtividade({ tipo: "visita", titulo: "Visita", data: "2026-12-23", registro_id: "abc" }, { agora: AGORA }).erros.length);
  // alteracao parcial: so o que veio; reagendar aceita data no passado recente
  const p = normalizarAtividade({ data: "2026-12-24", hora: "08:00" }, { parcial: true, agora: AGORA });
  assert.deepEqual(Object.keys(p.dados), ["quando"]);
});

test("situacao: atrasada, hoje, agendada, feita", () => {
  assert.equal(situacaoAtividade({ estado: "agendada", quando: "2026-12-22T14:00:00Z" }, AGORA), "atrasada");
  assert.equal(situacaoAtividade({ estado: "agendada", quando: "2026-12-22T20:00:00Z" }, AGORA), "hoje");
  assert.equal(situacaoAtividade({ estado: "agendada", quando: "2026-12-23T02:00:00Z" }, AGORA), "hoje"); // 23:00 de 22/12 em SP
  assert.equal(situacaoAtividade({ estado: "agendada", quando: "2026-12-23T04:00:00Z" }, AGORA), "proxima"); // 01:00 de 23/12 em SP
  assert.equal(situacaoAtividade({ estado: "agendada", quando: "2026-12-24T12:00:00Z" }, AGORA), "proxima");
  assert.equal(situacaoAtividade({ estado: "feita", quando: "2026-12-20T12:00:00Z" }, AGORA), "feita");
});

test("quadro: uma coluna por etapa, proxima atividade por cartao, total so com valor informado", () => {
  const regs = [
    { id: R1, tipo: "oportunidade", titulo: "Projeto Ana", estado: "visita", valor: "150000.00", dados: {} },
    { id: R2, tipo: "oportunidade", titulo: "Projeto Bia", estado: "visita", valor: null, dados: {} },
    { id: "l1", tipo: "lead", titulo: "Carlos", estado: "novo", dados: {} },
  ];
  const ativ = [
    { id: "a1", registro_id: R1, estado: "agendada", quando: "2026-12-24T12:00:00Z", titulo: "Visita" },
    { id: "a2", registro_id: R1, estado: "agendada", quando: "2026-12-23T12:00:00Z", titulo: "Ligar antes" },
    { id: "a3", registro_id: R2, estado: "feita", quando: "2026-12-20T12:00:00Z", titulo: "Feita" },
  ];
  assert.equal(proximaPorRegistro(ativ).get(R1).id, "a2");
  const q = montarQuadro(regs, ativ, "oportunidade", AGORA);
  assert.equal(q.length, 7);
  const visita = q.find((c) => c.estado === "visita");
  assert.equal(visita.cartoes.length, 2);
  assert.equal(visita.cartoes[0].registro.id, R1); // quem tem atividade mais cedo vem primeiro
  assert.equal(visita.total, 150000);
  assert.equal(visita.sem_valor, 1);
  assert.equal(q.find((c) => c.estado === "proposta").total, null); // vazio: sem dados, nunca zero
  const r = resumoFunil(regs, ativ, AGORA);
  assert.equal(r.negocios_abertos, 2);
  assert.equal(r.leads_abertos, 1);
  assert.equal(r.valor_em_aberto, 150000);
  assert.equal(r.sem_proxima, 2); // Bia (so atividade feita) e o lead Carlos
  assert.equal(resumoFunil([], [], AGORA).valor_em_aberto, null);
});

test("agenda por dia (atrasadas primeiro) e lembretes vencidos uma vez so", () => {
  const ativ = [
    { id: "x", estado: "agendada", quando: "2026-12-22T10:00:00Z", lembrete_em: "2026-12-22T09:30:00Z", lembrete_enviado_em: null, titulo: "a", tipo: "ligacao" },
    { id: "y", estado: "agendada", quando: "2026-12-23T12:00:00Z", lembrete_em: "2026-12-23T11:30:00Z", lembrete_enviado_em: null, titulo: "b", tipo: "visita" },
    { id: "z", estado: "agendada", quando: "2026-12-22T16:00:00Z", lembrete_em: "2026-12-22T14:00:00Z", lembrete_enviado_em: "2026-12-22T14:01:00Z", titulo: "c", tipo: "email" },
  ];
  const g = agendaPorDia(ativ, AGORA);
  assert.equal(g[0].dia, "atrasadas");
  assert.deepEqual(g.map((x) => x.dia), ["atrasadas", "2026-12-22", "2026-12-23"]);
  assert.deepEqual(lembretesVencidos(ativ, AGORA).map((a) => a.id), ["x"]);
  const av = avisoDoLembrete(ativ[1], "Projeto Ana");
  assert.equal(av.titulo, "Lembrete: b");
  assert.match(av.corpo, /Visita técnica 23\/12\/2026 às 09:00 · Projeto Ana/);
});
