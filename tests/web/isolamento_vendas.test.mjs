// Varredura 23/12/2026 (frente financeiro-estoque):
//   FL4 - exportacao do Sistema sem dados de robo (e o NULL do sistema continua saindo);
//   FL5 - vendas fechadas e RBT12 depois do corte de 24/12 (pedido de "Fechar negociacao" entra, falha nao vira zero em silencio,
//         orcamento do Zoho retomado no VEOS nao conta duas vezes).
// O banco e simulado por um fetch falso (nada vai a rede).
import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";

globalThis.Deno ??= { env: { get: () => "" } };
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.endsWith("/zoho_sync.ts")) return { url: "data:text/javascript,export const MODULOS_DO_ESPELHO=[\"items\",\"estimates\"];", shortCircuit: true };
    return next(spec, ctx);
  },
});

const ROBO = "00000000-0000-0000-0000-0000000000r1".replace("r", "f");
let falhar = new Set(); // trechos de URL que respondem 500
const respostas = [];   // [trecho, dados]
globalThis.fetch = async (url) => {
  const u = decodeURIComponent(String(url));
  for (const f of falhar) if (u.includes(f)) return new Response(JSON.stringify({ message: "falha simulada" }), { status: 500 });
  if (u.includes("/rpc/usuarios_teste")) return new Response(JSON.stringify([ROBO]), { status: 200 });
  for (const [trecho, dados] of respostas) if (u.includes(trecho)) return new Response(JSON.stringify(dados), { status: 200 });
  return new Response("[]", { status: 200 });
};

const { vendasFechadas, rbt12 } = await import("../../supabase/functions/_shared/zoho.ts");
const sistema = await import("../../supabase/functions/api/sistema.ts");

function cenario() {
  respostas.length = 0;
  respostas.push(
    // datas dos orcamentos do Zoho ligados a pedidos (consulta por zoho_id)
    ["zoho_registros?produto=eq.books&modulo=eq.estimates&zoho_id=in.", [{ zoho_id: "Z-ANTIGO", data: "2026-11-10" }, { zoho_id: "Z-NOVO", data: "2026-12-28" }]],
    ["zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false", [
      { zoho_id: "E1", numero: "EST-1", total: "1000", data: "2026-11-10", cliente: "c1" },
      { zoho_id: "E2", numero: "EST-2", total: "500", data: "2026-12-01", cliente: "c2" }, // retomado e aceito no VEOS
      { zoho_id: "Z-ANTIGO", numero: "EST-3", total: "1000", data: "2026-11-10", cliente: "c3" },
    ]],
    ["comercial_orcamentos?estado=eq.aceito", [{ id: "O1", numero: "ORC-1", valor_total: "700", decidido_em: "2026-12-26T15:00:00Z", cliente_nome: "C2", referencia: "Zoho EST-2", pedido_id: "P1" }]],
    ["pedidos?criado_em=gte.", [
      { id: "P1", numero: "PED-1", valor_total: "700", criado_em: "2026-12-26T15:00:00Z", orcamento_zoho_id: null }, // do orcamento O1
      { id: "P2", numero: "PED-2", valor_total: "300", criado_em: "2026-12-27T13:00:00Z", orcamento_zoho_id: null }, // Fechar negociacao
      { id: "P3", numero: "PED-3", valor_total: "1000", criado_em: "2026-12-27T13:00:00Z", orcamento_zoho_id: "Z-ANTIGO" }, // ja contado pelo Zoho
      { id: "P4", numero: "PED-4", valor_total: "250", criado_em: "2026-12-29T13:00:00Z", orcamento_zoho_id: "Z-NOVO" }, // orcamento do Zoho depois do corte
    ]],
    ["comercial_orcamentos?pedido_id=not.is.null", [{ pedido_id: "P1" }]],
  );
}

test("FL5: vendas depois do corte contam o pedido sem orcamento do VEOS, uma vez cada", async () => {
  cenario(); falhar = new Set();
  const v = await vendasFechadas("2026-01-01", "2026-12-31");
  const ids = v.map((x) => x.id).sort();
  assert.deepEqual(ids, ["E1", "O1", "P2", "P4", "Z-ANTIGO"].sort());
  assert.equal(v.reduce((s, x) => s + x.total, 0), 1000 + 700 + 300 + 250 + 1000);
  assert.equal(v.incompleto, undefined);
  assert.ok(!ids.includes("E2"), "orcamento do Zoho retomado e aceito no VEOS conta so pelo VEOS");
  assert.ok(!ids.includes("P1"), "pedido do orcamento do VEOS nao conta de novo");
  assert.ok(!ids.includes("P3"), "pedido de orcamento do Zoho anterior ao corte ja contou pelo Zoho");
});

test("FL5: falha numa fonte do VEOS nao vira zero em silencio; RBT12 sem o contador recusa", async () => {
  cenario(); falhar = new Set(["pedidos?criado_em=gte."]);
  const v = await vendasFechadas("2026-01-01", "2026-12-31");
  assert.deepEqual(v.incompleto, ["pedidos do VEOS"]);
  await assert.rejects(() => rbt12(new Date("2027-01-15T12:00:00Z")), /RBT12 indisponível/);
  falhar = new Set();
});

test("FL4: exportacao separa os robos em itens, movimentos, catalogo e extrato; o NULL do sistema e real", async () => {
  const C = sistema.CONJUNTOS;
  for (const id of ["pedidos", "pedido_itens", "parcelas", "notas_fiscais", "estoque_movimentos", "compras", "compra_itens", "contas_pagar", "movimentos_bancarios", "produtos"]) {
    assert.ok(C[id].autor, `${id} sem coluna de autor`);
  }
  assert.equal(C.pedido_itens.autor, "pedido.criado_por");
  assert.match(C.pedido_itens.caminho, /pedidos!inner/);
  assert.equal(C.compra_itens.autor, "compra.criado_por");
  assert.match(C.compra_itens.caminho, /compras!inner/);
  assert.ok(C.estoque_movimentos.autorNulo && C.produtos.autorNulo, "movimento do sistema e produto importado (NULL) sao reais");
  assert.match(C.estoque.caminhoTeste, /^estoque_saldos_teste\?/);
  const real = { email: "pessoa@voice.com.br" }, robo = { email: "robo@veos-teste.invalid" };
  assert.equal(await sistema.filtroDoMundo(real, "usuario", true), `&or=(usuario.is.null,usuario.not.in.(${ROBO}))`);
  assert.equal(await sistema.filtroDoMundo(robo, "usuario", true), `&usuario=in.(${ROBO})`);
  assert.equal(await sistema.filtroDoMundo(real, "pedido.criado_por"), `&pedido.criado_por=not.in.(${ROBO})`);
});
