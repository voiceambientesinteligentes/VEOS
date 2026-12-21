// Regras puras do parecer dos agentes (sem banco, sem rede): classificação de dado ausente, validação do veredito no código
// e evidência verificável. Casos SINTÉTICOS. Preparado em 22/12/2026 — AGUARDANDO TESTE (só roda quando o Fernando pedir).
import { test } from "node:test";
import assert from "node:assert/strict";
import { classificarSituacao, lerLinha, montarEvidencia, normalizarVeredito, SEVERIDADE_DO_RADAR } from "../../supabase/functions/_shared/ia/parecer.ts";

test("erro de consulta, falta de acesso e resultado vazio são coisas diferentes (erro nunca vira zero)", () => {
  assert.equal(classificarSituacao({ erro: "sem acesso: analisar_orcamento é só para direcao e financas" }).situacao, "sem_acesso");
  assert.equal(classificarSituacao({ erro: "orçamento ORV-1 não existe" }).situacao, "falha_consulta");
  assert.equal(classificarSituacao(null, "timeout do banco").situacao, "falha_consulta");
  assert.equal(classificarSituacao({ compras_abertas: [], faltas_de_estoque: [] }).situacao, "vazio");
  assert.equal(classificarSituacao({ aviso: "nenhum contrato de suporte cadastrado" }).situacao, "vazio");
  assert.equal(classificarSituacao({ total: 3, itens: [1, 2, 3] }).situacao, "ok");
  assert.equal(classificarSituacao({ itens: [1], parcial: true }).situacao, "parcial");
});

test("CRITICO só com evidência de violação; falta de dado não é crítica", () => {
  const base = { situacoes: ["ok"] as const, numerosSemOrigem: 0, chamouFerramenta: true };
  const so_lacuna = normalizarVeredito({ ...base, veredito: "CRITICO", texto: "Item sem custo cadastrado (LACUNA). VEREDITO: CRITICO" });
  assert.equal(so_lacuna.veredito, "ATENCAO");
  const violacao = normalizarVeredito({ ...base, veredito: "CRITICO", texto: "Margem total de 22,4% abaixo do piso de 25%. VEREDITO: CRITICO" });
  assert.equal(violacao.veredito, "CRITICO");
});

test("sem consulta bem-sucedida ou com número sem origem, a conclusão é bloqueada", () => {
  assert.equal(normalizarVeredito({ veredito: "OK", texto: "tudo certo", situacoes: [], numerosSemOrigem: 0, chamouFerramenta: false }).veredito, "SEM_DADOS");
  assert.equal(normalizarVeredito({ veredito: "OK", texto: "x", situacoes: ["falha_consulta", "sem_acesso"], numerosSemOrigem: 0, chamouFerramenta: true }).veredito, "SEM_DADOS");
  const r = normalizarVeredito({ veredito: "ATENCAO", texto: "margem de R$ 99", situacoes: ["ok"], numerosSemOrigem: 2, chamouFerramenta: true });
  assert.equal(r.veredito, "SEM_DADOS");
  assert.equal(r.requerRevisao, true);
});

test("evidência traz evento, regra, fontes, lacunas, risco, ação e a separação cálculo x opinião x decisão humana", () => {
  const texto = "Conferi.\nRISCO: médio\nAÇÃO SUGERIDA: cadastrar o custo dos 2 itens\nRESPONSÁVEL: CFO\nPRAZO: 3 dias úteis\nVEREDITO: ATENCAO";
  const ev = montarEvidencia({
    evento: { id: "e1", tipo: "orcamento.criado", dados: { numero: "ORV-1" } }, setor: "financas", fontes: [{ titulo: "Orçamento ORV-1", natureza: "dado" }],
    chamadas: [{ nome: "orcamento_do_veos", situacao: "ok" }, { nome: "analisar_orcamento", situacao: "sem_acesso" }], vereditoModelo: "ATENCAO",
    final: { veredito: "ATENCAO", motivos: [], requerRevisao: false }, texto,
  });
  assert.equal(ev.risco, "médio");
  assert.match(String(ev.acao_sugerida), /cadastrar o custo/);
  assert.equal(ev.prazo_sugerido, "3 dias úteis");
  assert.deepEqual(ev.campos_utilizados, ["orcamento_do_veos", "analisar_orcamento"]);
  assert.deepEqual(ev.calculo_reproduzivel, ["orcamento_do_veos"]);
  assert.ok(ev.lacunas.some((l) => l.includes("analisar_orcamento")));
  assert.match(ev.separacao.decisao_humana, /não decide/);
  assert.equal(ev.severidade_radar, "MEDIO");
  assert.equal(SEVERIDADE_DO_RADAR.CRITICO, "ALTO"); // gravidade do parecer x severidade do Radar são escalas diferentes
  assert.equal(lerLinha("sem linhas", /^PRAZO\s*:/i), null);
});
