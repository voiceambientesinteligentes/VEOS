// A medida de folga do banco antes das baterias online: relogio e leituras simulados, nada vai a rede.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import { comFolga, ESPERA_MS, LEITURAS, LIMITE_MS, VOLTAS } from "../../scripts/banco-com-folga.mjs";

function cena(t, tempoDa) {
  mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  t.after(() => mock.timers.reset());
  const visto = { leituras: 0, esperas: [] };
  const ler = async () => { const ms = tempoDa(visto.leituras++); if (ms === null) throw new Error("sem resposta"); mock.timers.tick(ms); };
  return { visto, rodar: () => comFolga(ler, { esperar: async (ms) => { visto.esperas.push(ms); }, dizer: () => {} }) };
}

test("banco folgado: uma volta so, e uma leitura lenta sozinha nao reprova", async (t) => {
  const { visto, rodar } = cena(t, (n) => (n === 0 ? LIMITE_MS * 3 : 60));
  assert.equal(await rodar(), true);
  assert.equal(visto.leituras, LEITURAS);
  assert.ok(!visto.esperas.includes(ESPERA_MS));
});

test("banco sufocado que melhora: espera e libera na volta seguinte", async (t) => {
  const { visto, rodar } = cena(t, (n) => (n < LEITURAS ? LIMITE_MS + 400 : 80));
  assert.equal(await rodar(), true);
  assert.equal(visto.leituras, LEITURAS * 2);
  assert.equal(visto.esperas.filter((x) => x === ESPERA_MS).length, 1);
});

test("banco sem resposta: duas leituras por volta, sem insistir, e nao libera", async (t) => {
  const { visto, rodar } = cena(t, () => null);
  assert.equal(await rodar(), false);
  assert.equal(visto.leituras, VOLTAS * 2);
});

test("nenhuma bateria online comeca sem a medida de folga", () => {
  const yml = readFileSync(".github/workflows/testes.yml", "utf8").replaceAll("\r\n", "\n");
  const passos = yml.slice(yml.indexOf("  online:")).split(/\n      - /);
  const folga = passos.findIndex((p) => p.includes("id: folga"));
  const comTeste = passos.map((p, i) => [p, i]).filter(([p]) => /tests\/online\//.test(p));
  assert.ok(folga > 0 && comTeste.length >= 2);
  for (const [p, i] of comTeste) assert.ok(i > folga && p.includes("if: steps.folga.outputs.ok == 'true'"), p.slice(0, 60));
});
