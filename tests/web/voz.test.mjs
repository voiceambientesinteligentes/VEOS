import { test } from "node:test";
import assert from "node:assert/strict";
import { ajusteDaVoz, dividirEmFrases, DO_APARELHO, falaDaResposta, lerSom, melhorVoz, ordenarVozes, textoParaFala, VOZES, vozValida } from "../../apps/web/js/domain/voz.js";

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
});
test("voz: no Edge escolhe a natural do Brasil (Thalita), pt-PT e antigas por último", () => {
  const ord = ordenarVozes(EDGE).map((v) => v.name);
  assert.match(ord[0], /Thalita/);
  assert.ok(ord.indexOf(EDGE[0].name) > ord.indexOf(EDGE[2].name), "Portugal depois do Brasil");
  assert.match(ord.at(-1), /Maria/);
});
test("voz: aparelho sem voz em português não fala com sotaque de outra língua; a natural fica no tom dela", () => {
  assert.equal(melhorVoz([]), null);
  assert.equal(melhorVoz([CHROME[3]]), null);
  assert.deepEqual(ajusteDaVoz(EDGE[1]), { rate: 1, pitch: 1 });
});
test("voz: seis para escolher, com o número da página que o Fernando ouviu; sem escolha, a primeira", () => {
  assert.deepEqual(VOZES.map((v) => v.numero), [1, 2, 3, 4, 5, 6]);
  assert.equal(new Set(VOZES.map((v) => v.id)).size, 6);
  assert.equal(vozValida("Charon"), "Charon");
  assert.equal(vozValida(DO_APARELHO), DO_APARELHO);
  for (const x of [null, undefined, "", "Voz que não existe"]) assert.equal(vozValida(x), VOZES[0].id);
});
test("voz: fala tudo o que se lê na resposta, sem título de seção nem nota técnica", () => {
  const r = "RESUMO\nComece pelos escritórios.\n\nPróximos passos\n• Café técnico\n• Caderno técnico;\n";
  const f = falaDaResposta(r);
  assert.ok(!f.includes("RESUMO"), f);
  assert.match(f, /Comece pelos escritórios\. .*Café técnico\. Caderno técnico\.$/);
});
test("voz: a ressalva que está na tela também é falada, antes da afirmação; a longa explicação dela fica na tela", () => {
  const nada = falaDaResposta('ATENÇÃO (conferência do VEOS): nada foi executado no VEOS nesta resposta. Nenhum registro foi criado; peça "Cadastre…".\n\nCadastrei o lead TESTE.');
  assert.equal(nada, "Atenção: nada foi executado no VEOS nesta resposta. Cadastrei o lead TESTE.");
  const valor = "\n\nConferência automática do VEOS: este valor não veio de uma ferramenta de cálculo e precisa ser conferido: 45.000,00.";
  assert.equal(falaDaResposta(`O faturamento foi R$ 45.000,00.${valor}`), "O faturamento foi R$ 45.000,00. Há valores a conferir na tela.");
  assert.match(falaDaResposta("Esta é uma frase de tamanho comum. ".repeat(80) + valor), /O restante está na tela\. Há valores a conferir na tela\.$/);
});
test("voz: resposta comprida para no fim de uma frase e diz onde está o resto", () => {
  const f = falaDaResposta("Esta é uma frase de tamanho comum. ".repeat(80));
  assert.match(f, /comum\. O restante está na tela\.$/);
  assert.ok(f.length <= 1240, String(f.length));
});
test("voz: o som chega em pedaços e uma amostra partida no meio não vira chiado", () => {
  const ler = lerSom(), amostras = [0, 16384, -16384, 32767, -32768], bytes = new Uint8Array(new Int16Array(amostras).buffer);
  const ondas = [bytes.slice(0, 3), bytes.slice(3, 4), bytes.slice(4)].flatMap((b) => [...ler(b)]);
  assert.deepEqual(ondas.map((x) => Math.round(x * 32768)), amostras);
});
test("voz: texto sem marcação, símbolos nem emojis, com abreviações por extenso", () => {
  assert.equal(textoParaFala("**Atenção** 🚀: estado novo → ganha · ver [o funil](https://x.y/#/funil), ex.: 30% p/ o cliente"),
    "Atenção: estado novo para ganha, ver o funil, por exemplo, 30 por cento para o cliente");
  assert.equal(textoParaFala("- item um\n- item dois"), "item um item dois");
  assert.equal(textoParaFala("Bem-vindo(a)! Pessoa(s) de contato (Ana)"), "Bem-vindo! Pessoa de contato (Ana)");
  assert.equal(textoParaFala("Margem < 30% ou prazo > 10 dias"), "Margem menor que 30 por cento ou prazo maior que 10 dias");
  assert.equal(textoParaFala(null), "");
});
test("voz: divide em frases curtas sem perder texto", () => {
  assert.deepEqual(dividirEmFrases("Oi! Tudo bem? Sim."), ["Oi!", "Tudo bem?", "Sim."]);
  assert.deepEqual(dividirEmFrases("Vencem R$ 8.420,00 amanhã. Site: voice.com.br"), ["Vencem R$ 8.420,00 amanhã.", "Site: voice.com.br"], "ponto dentro de valor ou endereço não parte a frase");
  const longa = `${"palavra ".repeat(80)}fim.`;
  const partes = dividirEmFrases(longa, 100);
  assert.ok(partes.every((p) => p.length <= 100));
  assert.equal(partes.join(" ").replace(/\s+/g, " "), longa.trim());
  assert.deepEqual(dividirEmFrases(""), []);
});
