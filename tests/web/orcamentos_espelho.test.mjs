// Orcamentos do Zoho em versao leve (28/12/2026): telas financeiras e IA leem so os campos das contas, pela funcao
// zoho_orcamentos_resumo do banco, e quem abre varias telas seguidas reaproveita a leitura por 1 minuto.
// O banco e simulado por um fetch falso (nada vai a rede).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";

globalThis.Deno ??= { env: { get: () => "" } };
let leituras = 0, falhar = false;
globalThis.fetch = async (url) => {
  if (!String(url).includes("/rpc/zoho_orcamentos_resumo")) throw new Error(`leitura inesperada: ${url}`);
  leituras++;
  return falhar ? new Response(JSON.stringify({ message: "falha simulada" }), { status: 500 }) : new Response(JSON.stringify([{ estimate_number: "EST-1", line_items: [] }]), { status: 200 });
};
const { orcamentosDoEspelho } = await import("../../supabase/functions/_shared/zoho.ts");

test("uma leitura so para pedidos juntos e durante 1 minuto; falha nao fica guardada", async (t) => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-28T21:00:00Z") });
  t.after(() => mock.timers.reset());
  const calar = mock.method(console, "error", () => {});
  falhar = true;
  await assert.rejects(() => orcamentosDoEspelho());
  falhar = false; leituras = 0;
  const [a, b] = await Promise.all([orcamentosDoEspelho(), orcamentosDoEspelho()]);
  assert.equal(a, b);
  assert.equal(a[0].estimate_number, "EST-1");
  mock.timers.tick(59_000); await orcamentosDoEspelho();
  assert.equal(leituras, 1, "dentro de 1 minuto usa a leitura que ja tem");
  mock.timers.tick(2_000); await orcamentosDoEspelho();
  assert.equal(leituras, 2, "depois de 1 minuto le de novo");
  calar.mock.restore();
});

test("nenhuma tela nem a IA volta a ler o documento inteiro de todos os orcamentos", () => {
  for (const f of ["supabase/functions/api/cfo.ts", "supabase/functions/_shared/ia/ferramentas.ts"]) {
    const fonte = readFileSync(f, "utf8");
    assert.match(fonte, /orcamentosDoEspelho\(\)/, f);
    assert.doesNotMatch(fonte, /modulo=eq\.estimates&excluido=is\.false&select=dados&limit=/, f);
  }
});

test("a funcao do banco traz todo campo que as contas usam e so o servidor a chama", () => {
  const sql = readFileSync("supabase/migrations/20261228210000_zoho_orcamentos_resumo.sql", "utf8");
  const usados = new Set();
  const ia = readFileSync("supabase/functions/_shared/ia/ferramentas.ts", "utf8");
  const cfo = readFileSync("supabase/functions/api/cfo.ts", "utf8");
  const trechos = [ia.slice(ia.indexOf("const codigoCliente"), ia.indexOf("async function umOrcamento")), cfo.slice(cfo.indexOf("const orcamentos = estimativas.map"), cfo.indexOf("const aceitosVeos"))];
  for (const t of trechos) for (const m of t.matchAll(/\b[el]\.([a-z_]+)\b/g)) usados.add(m[1]);
  assert.ok(usados.size >= 18, `campos lidos do codigo: ${[...usados]}`);
  for (const c of usados) assert.ok(sql.includes(`'${c}'`), `falta o campo ${c} na funcao do banco`);
  assert.match(sql, /revoke all on function public\.zoho_orcamentos_resumo\(\) from public, anon, authenticated/);
});
