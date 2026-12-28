// A rodada que manda os avisos (funcao "saude") nao pode ser pulada porque alguem gravou algo ha pouco, nem pela oscilacao do
// agendador: ate 28/12/2026 so 55% das rodadas aconteciam, e um aviso "em ate 10 minutos" levava 20 e as vezes 60.
import { test } from "node:test";
import assert from "node:assert/strict";
let atender: (r: Request) => Promise<Response> = async () => new Response(), automatica = 0;
// deno-lint-ignore no-explicit-any
(globalThis as any).Deno = { env: { get: (k: string) => (k === "SUPABASE_URL" ? "https://teste.invalid" : k === "SUPABASE_SERVICE_ROLE_KEY" ? "chave-teste" : "") }, serve: (f: typeof atender) => { atender = f; } };
// o banco responde: varredura de um setor agora mesmo; a automatica, ha `automatica` minutos; o resto, vazio
globalThis.fetch = (async (u: string | URL) => {
  const url = String(u), min = url.includes("origem=eq.automatica") ? automatica : 0;
  return new Response(JSON.stringify(url.includes("/varreduras?") ? [{ em: new Date(Date.now() - min * 60_000).toISOString() }] : []), { status: 200, headers: { "Content-Type": "application/json" } });
}) as typeof fetch;
await import("../../supabase/functions/saude/index.ts");

const varredura = async (min: number) => { automatica = min; return (await (await atender(new Request("https://teste.invalid/saude"))).json()).varredura; };

test("com a última rodada automática há quase 10 minutos, roda de novo; há 5, espera", async () => {
  assert.equal(typeof (await varredura(9.9)), "object");
  assert.equal(await varredura(5), "recente (pulada)");
});
