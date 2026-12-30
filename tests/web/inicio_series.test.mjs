// Series dos graficos do painel: acumulado e ritmo, comparacao com o mesmo trecho do periodo anterior, caixa e contas.
import assert from "node:assert/strict";
import { test } from "node:test";
import { acumulado, comparar, dozeMeses, porChave, serieCaixa, serieContas } from "../../apps/web/js/domain/inicio.js";

const HOJE = "2026-12-29", v = (dia, total, situacao = "fechada") => ({ dia, total, situacao });
const orc = [v("2026-12-10", 30000), v("2026-12-29", 20000), v("2026-11-05", 40000), v("2026-11-30", 9000), v("2026-12-11", 10000, "perdida")];

test("acumulado para em hoje e o ritmo termina na meta", () => {
  const a = acumulado(orc, "mes", HOJE, HOJE, 92000);
  assert.deepEqual([a.vendido[8], a.vendido[9], a.vendido[28], a.vendido[29]], [0, 30000, 50000, null]);
  assert.equal(a.ritmo.at(-1), 92000);
  assert.equal(acumulado(orc, "ano", HOJE, HOJE, 1000).meta, 12000);
  assert.equal(acumulado(orc, "mes", HOJE, HOJE, null).ritmo, null);
});

test("comparacao usa o mesmo trecho do mes anterior; sem base nao inventa", () => {
  assert.deepEqual(comparar(orc, "mes", HOJE, HOJE), { antes: 40000, pct: 25, nome: "novembro", parcial: true });
  assert.equal(comparar(orc, "ano", HOJE, HOJE), null);
});

test("doze meses, vendas por mes, caixa e contas", () => {
  assert.deepEqual([dozeMeses(HOJE)[0], dozeMeses(HOJE).at(-1)], ["2026-01", "2026-12"]);
  assert.deepEqual(porChave(orc, ["2026-11", "2026-12"]), { vendido: [49000, 50000], fechadas: [2, 2], perdidas: [0, 1] });
  assert.equal(serieCaixa([], "mes", HOJE), null);
  assert.equal(serieCaixa([{ id: "1", data: "2026-12-02", valor: "-300" }], "ano", HOJE).saiu[11], 300);
  const c = serieContas([{ vencimento: "2026-12-30", valor: "200" }, { vencimento: "2026-12-01", valor: "90" }], [{ pago_em: "2026-12-05", valor: "10", valor_pago: "12" }], "mes", HOJE, HOJE);
  assert.deepEqual([c.aVencer[29], c.vencidas[0], c.pagas[4]], [200, 90, 12]);
});
