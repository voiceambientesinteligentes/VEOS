// As paginas de teste usam o visual do site inteiro, na mesma ordem e com a mesma moldura: senao o teste mede uma tela que ninguem ve.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const ler = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const estilos = (t) => [...t.matchAll(/css\/(\w+\.css)"/g)].map((m) => m[1]);

test("as páginas de teste carregam os mesmos estilos do site, na mesma ordem", () => {
  const site = estilos(ler("apps/web/index.html"));
  assert.ok(site.length > 10 && site.at(-1) === "orbital.css");
  assert.deepEqual(estilos(ler("tests/telas/_site.css")), site);
  for (const f of readdirSync(new URL("../telas/", import.meta.url)).filter((x) => x.endsWith(".html") && !x.startsWith("_"))) {
    assert.match(ler(`tests/telas/${f}`), /href="_site\.css"[^]*<main class="content" id="conteudo"><div id="view"/, f);
  }
});
