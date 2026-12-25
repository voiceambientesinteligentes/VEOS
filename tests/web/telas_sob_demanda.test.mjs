// As telas chegam sob demanda: main.js diz `de("arquivo", "funcao")` ou `de("arquivo", (m, root) => m.funcao(root))`.
// Nome trocado so apareceria ao abrir a tela: aqui cada par arquivo/funcao e conferido.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const main = readFileSync("apps/web/js/main.js", "utf8").replace(/^\s*(\/\/|\/\*\*).*$/gm, ""); // sem os comentarios
const pares = [...main.matchAll(/\bde\("([a-z_]+)",\s*(?:"(\w+)"|\(m\b[^)]*\)\s*=>\s*m\.(\w+)\()/g)].map(([, arquivo, a, b]) => [arquivo, a ?? b]);

test("cada tela do main.js existe e exporta a função que abre", () => {
  assert.ok(pares.length > 60, `achei so ${pares.length} telas`);
  assert.equal(pares.length, [...main.matchAll(/\bde\("/g)].length, "uma tela escrita de outro jeito ficou fora da conferência");
  const faltam = pares.filter(([arquivo, funcao]) => {
    const caminho = ["js/ui/views", "js/ui"].map((p) => `apps/web/${p}/${arquivo}.js`).find(existsSync);
    return !caminho || !new RegExp(`export (?:async )?(?:function|const) ${funcao}\\b`).test(readFileSync(caminho, "utf8"));
  });
  assert.deepEqual(faltam, []);
});
