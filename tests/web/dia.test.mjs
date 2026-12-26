// O dia de hoje e o do Brasil: depois das 21 h, Londres (toISOString) ja esta no dia seguinte.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { hojeSP } from "../../apps/web/js/domain/dia.js";
import { nomeArquivo } from "../../apps/web/js/domain/exportar.js";
import { condicaoSugerida } from "../../apps/web/js/domain/condicao.js";

test("hojeSP: às 21h30 do dia 25 em Brasília ainda é dia 25", () => {
  const noite = Date.parse("2026-12-26T00:30:00Z");
  assert.equal(hojeSP(0, noite), "2026-12-25");
  assert.equal(hojeSP(7, noite), "2027-01-01");
  assert.equal(hojeSP(-25, noite), "2026-11-30");
  assert.equal(hojeSP(0, Date.parse("2026-12-26T03:00:00Z")), "2026-12-26"); // meia-noite daqui
  assert.match(hojeSP(), /^\d{4}-\d{2}-\d{2}$/);
});

test("arquivo exportado e validade da proposta usam o dia do Brasil", () => {
  const noite = new Date("2026-12-26T00:30:00Z");
  assert.equal(nomeArquivo("pedidos", noite), "veos-pedidos-2026-12-25.csv");
  assert.match(condicaoSugerida({ custoProdutos: 1000, total: 5000, validadeDias: 7, hoje: noite }).texto, /válida até 01\/01\/2027/);
});

test("nenhuma tela nem regra calcula o dia de hoje pelo relógio de Londres", () => {
  const raiz = "apps/web/js/";
  const errados = readdirSync(raiz, { recursive: true }).map((f) => String(f).replaceAll("\\", "/")).filter((f) => f.endsWith(".js") && f !== "domain/dia.js")
    .filter((f) => /new Date\((Date\.now\(\)[^()]*)?\)\s*\.toISOString\(\)\s*\.(slice\(0, ?(7|10)\)|split\("T"\))|hoje: new Date\(\)\.toISOString/.test(readFileSync(raiz + f, "utf8")));
  assert.deepEqual(errados, [], "use hojeSP() de js/domain/dia.js");
  // e as paginas de teste tambem: com o relogio do computador (no GitHub, o de Londres), elas falhavam das 21h a meia-noite
  const testes = readdirSync("tests/telas").filter((f) => f.endsWith(".js") && /new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)|getTimezoneOffset/.test(readFileSync(`tests/telas/${f}`, "utf8")));
  assert.deepEqual(testes, [], "use hojeSP() de js/domain/dia.js");
});
