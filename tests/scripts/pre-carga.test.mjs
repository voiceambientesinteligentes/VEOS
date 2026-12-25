// A lista de arquivos pedidos de uma vez na abertura do site (scripts/lib/pre-carga.mjs).
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { comPreCarga, modulosDaPrimeiraTela } from "../../scripts/lib/pre-carga.mjs";

test("segue os imports fixos, em qualquer profundidade e sem repetir; import() fica de fora", () => {
  const arqs = {
    "js/main.js": 'import { a } from "./ui/a.js";\nimport {\n  b,\n  c,\n} from "./b.js"; // comentario\nconst x = () => import("./ui/views/tela.js");',
    "js/ui/a.js": 'import "../b.js";\nexport { z } from "./z.js";', "js/b.js": "export const b = 1, c = 2;", "js/ui/z.js": 'import { a } from "./a.js"; export const z = a;',
  };
  assert.deepEqual(modulosDaPrimeiraTela((a) => arqs[a]).sort(), ["js/b.js", "js/main.js", "js/ui/a.js", "js/ui/z.js"]);
});

test("no site de verdade: tudo existe, a tela inicial entra e as telas sob demanda nao", () => {
  const achar = (a) => ["apps/web/", "apps/portal/web/"].map((p) => p + a).find(existsSync);
  const lista = modulosDaPrimeiraTela((a) => { const f = achar(a); assert.ok(f, `falta o arquivo ${a}`); return readFileSync(f, "utf8"); });
  for (const a of ["js/main.js", "js/ui/dom.js", "js/ui/views/ia.js", "js/domain/calma.js"]) assert.ok(lista.includes(a), a);
  assert.ok(!lista.includes("js/ui/views/funil.js"));
  const html = comPreCarga(readFileSync("apps/web/index.html", "utf8"), lista);
  assert.equal(html.match(/rel="modulepreload"/g).length, lista.length);
  assert.ok(html.indexOf("modulepreload") < html.indexOf("</head>"));
});
