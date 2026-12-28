// A tela de descanso (js/ui/descanso.js) é a abertura viva: o nome VEOS tem de ser desenhado com as mesmas letras do index.html.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ler = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

test("as letras do descanso são as da abertura, na mesma ordem", () => {
  const abertura = ler("apps/web/index.html"), descanso = ler("apps/web/js/ui/descanso.js");
  const letras = ["v", "e", "f", "r", "s"].map((l) => new RegExp(`<path id="ab-${l}" d="([^"]+)"`).exec(abertura)?.[1]);
  assert.ok(letras.every(Boolean), "mudou o nome das letras na abertura");
  assert.deepEqual([...descanso.matchAll(/\["ab-\d(?: ab-azul)?", "([^"]+)"\]/g)].map((m) => m[1]), letras);
});

test("a tela de descanso não chama a IA: só as leituras da tela inicial", () => {
  const descanso = ler("apps/web/js/ui/descanso.js").replace(/^\s*(\/\/|\/\*\*).*$/gm, "").replace(/\s\/\/ .*$/gm, ""); // sem os comentários
  assert.ok(!/\bapi\b|perguntar|enviar\(/.test(descanso));
});
