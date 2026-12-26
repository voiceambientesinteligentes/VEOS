import { test } from "node:test";
import assert from "node:assert/strict";
import { ajusteDaVoz, dicaVoz, dividirEmFrases, melhorVoz, ordenarVozes, rotuloVoz, textoParaFala } from "../../apps/web/js/domain/voz.js";

// Listas reais conferidas em 22/12/2026 (Chrome 159 e Edge no Windows deste computador).
const CHROME = [
  { name: "Microsoft Daniel - Portuguese (Brazil)", lang: "pt-BR", localService: true },
  { name: "Microsoft Maria - Portuguese (Brazil)", lang: "pt-BR", localService: true },
  { name: "Google português do Brasil", lang: "pt-BR", localService: false },
  { name: "Google US English", lang: "en-US", localService: false },
];
const EDGE = [
  { name: "Microsoft Raquel Online (Natural) - Portuguese (Portugal)", lang: "pt-PT", localService: false },
  { name: "Microsoft Francisca Online (Natural) - Portuguese (Brazil)", lang: "pt-BR", localService: false },
  { name: "Microsoft Antônio Online (Natural) - Portuguese (Brazil)", lang: "pt-BR", localService: false },
  { name: "Microsoft Thalita multilíngue Online (Natural) - Portuguese (Brazil)", lang: "pt-BR", localService: false },
  { name: "Microsoft Maria - Portuguese (Brazil)", lang: "pt-BR", localService: true },
];

test("voz: no Chrome escolhe a do Google, nunca a Microsoft Daniel antiga", () => {
  assert.equal(melhorVoz(CHROME).name, "Google português do Brasil");
  assert.match(ordenarVozes(CHROME).map((v) => v.name).slice(1).join(" "), /Daniel.*Maria/);
  assert.equal(ordenarVozes(CHROME).length, 3, "só português");
  assert.match(dicaVoz(CHROME), /Microsoft Edge/);
});
test("voz: no Edge escolhe a natural do Brasil (Thalita), pt-PT e antigas por último", () => {
  const ord = ordenarVozes(EDGE).map((v) => v.name);
  assert.match(ord[0], /Thalita/);
  assert.ok(ord.indexOf(EDGE[0].name) > ord.indexOf(EDGE[2].name), "Portugal depois do Brasil");
  assert.match(ord.at(-1), /Maria/);
  assert.equal(dicaVoz(EDGE), null);
});
test("voz: a escolha da pessoa vale se a voz existir; se não, volta para a melhor", () => {
  assert.match(melhorVoz(EDGE, EDGE[2].name).name, /Antônio/);
  assert.match(melhorVoz(EDGE, "Voz que não existe").name, /Thalita/);
  assert.equal(melhorVoz([]), null);
});
test("voz: rótulos curtos e tom natural sem mexer no grave", () => {
  assert.equal(rotuloVoz(EDGE[3]), "Thalita multilíngue · natural");
  assert.equal(rotuloVoz(EDGE[0]), "Raquel · natural · Portugal");
  assert.equal(rotuloVoz(CHROME[0]), "Daniel · robótica");
  assert.equal(rotuloVoz(CHROME[2]), "português do Brasil");
  assert.deepEqual(ajusteDaVoz(EDGE[1]), { rate: 1, pitch: 1 });
});
test("voz: texto sem marcação, símbolos nem emojis, com abreviações por extenso", () => {
  assert.equal(textoParaFala("**Atenção** 🚀: estado novo → ganha · ver [o funil](https://x.y/#/funil), ex.: 30% p/ o cliente"),
    "Atenção: estado novo para ganha, ver o funil, por exemplo, 30 por cento para o cliente");
  assert.equal(textoParaFala("- item um\n- item dois"), "item um item dois");
  assert.equal(textoParaFala("Bem-vindo(a)! Pessoa(s) de contato (Ana)"), "Bem-vindo! Pessoa de contato (Ana)");
  assert.equal(textoParaFala(null), "");
});
test("voz: divide em frases curtas sem perder texto", () => {
  assert.deepEqual(dividirEmFrases("Oi! Tudo bem? Sim."), ["Oi!", "Tudo bem?", "Sim."]);
  const longa = `${"palavra ".repeat(80)}fim.`;
  const partes = dividirEmFrases(longa, 100);
  assert.ok(partes.every((p) => p.length <= 100));
  assert.equal(partes.join(" ").replace(/\s+/g, " "), longa.trim());
  assert.deepEqual(dividirEmFrases(""), []);
});
