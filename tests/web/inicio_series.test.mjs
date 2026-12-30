// Series dos graficos do painel: acumulado e ritmo, comparacao com o mesmo trecho do periodo anterior, caixa e contas.
import assert from "node:assert/strict";
import { test } from "node:test";
import { acumulado, chavesDoPeriodo, comparar, dozeMeses, faixa, porChave, serieCaixa, serieContas, trimestres } from "../../apps/web/js/domain/inicio.js";

const HOJE = "2026-12-29", v = (dia, total, situacao = "fechada") => ({ dia, total, situacao });
const orc = [v("2026-12-10", 30000), v("2026-12-29", 20000), v("2026-11-05", 40000), v("2026-11-30", 9000), v("2026-12-11", 10000, "perdida")];

test("acumulado para em hoje e o ritmo termina na meta", () => {
  const a = acumulado(orc, "tri", HOJE, HOJE, 30000);
  assert.deepEqual([a.chaves[0], a.chaves.at(-1), a.vendido[0], a.vendido.at(-1)], ["2026-10-07", "2026-12-31", 0, 99000]);
  assert.equal(a.ritmo.at(-1), 90000);
  assert.equal(acumulado(orc, "tri", "2026-12-10", "2026-12-10", null).vendido.at(-1), null);
  assert.equal(acumulado(orc, "ano", HOJE, HOJE, 1000).meta, 12000);
  assert.equal(acumulado(orc, "tri", HOJE, HOJE, null).ritmo, null);
});

test("comparacao usa o mesmo trecho do periodo anterior; sem base nao inventa", () => {
  assert.deepEqual(comparar(orc, "mes", HOJE, HOJE), { antes: 40000, pct: 25, nome: "o novembro", parcial: true, ate: "2026-11-29" });
  assert.equal(comparar(orc, "ano", HOJE, HOJE), null);
});

test("no ano, uma barra por trimestre; no trimestre e em 6 meses, uma por mes", () => {
  assert.deepEqual(chavesDoPeriodo("ano", HOJE), ["2026-T1", "2026-T2", "2026-T3", "2026-T4"]);
  assert.deepEqual(chavesDoPeriodo("tri", HOJE), ["2026-10", "2026-11", "2026-12"]);
  assert.equal(chavesDoPeriodo("sem", HOJE)[0], "2026-07");
  assert.equal(faixa("2026-T4").ate, "2026-12-31");
  assert.deepEqual(trimestres("2026-02-10", 3), ["2025-T3", "2025-T4", "2026-T1"]);
});

test("doze meses, vendas por mes, caixa e contas", () => {
  assert.deepEqual([dozeMeses(HOJE)[0], dozeMeses(HOJE).at(-1)], ["2026-01", "2026-12"]);
  assert.deepEqual(porChave(orc, ["2026-11", "2026-12"]), { vendido: [49000, 50000], fechadas: [2, 2], perdidas: [0, 1] });
  assert.equal(serieCaixa([], "mes", HOJE), null);
  assert.equal(serieCaixa([{ id: "1", data: "2026-12-02", valor: "-300" }], "ano", HOJE).saiu[3], 300);
  const c = serieContas([{ vencimento: "2026-12-30", valor: "200" }, { vencimento: "2026-12-01", valor: "90" }], [{ pago_em: "2026-12-05", valor: "10", valor_pago: "12" }], "tri", HOJE, HOJE);
  assert.deepEqual([c.aVencer[2], c.vencidas[2], c.pagas[2]], [200, 90, 12]);
});
