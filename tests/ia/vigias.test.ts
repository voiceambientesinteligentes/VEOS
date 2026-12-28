// Alerta que nasce tem de chegar (28/12/2026): nenhuma vigia fecha o alerta da outra, e o que nao tem
// aparelho para receber espera, em vez de contar como avisado. (O que volta avisar de novo: tests/banco/notificacoes.sql.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
// deno-lint-ignore no-explicit-any
(globalThis as any).Deno ??= { env: { get: () => "" } };
const { VIGIAS_PROPRIAS } = await import("../../supabase/functions/_shared/setores/varredura.ts");
const { distribuirAlertas } = await import("../../supabase/functions/_shared/push.ts");
const { CATALOGO } = await import("../../supabase/functions/_shared/setores/catalogo.ts");

const pasta = fileURLToPath(new URL("../../supabase/functions/", import.meta.url));
const fontes = readdirSync(pasta, { recursive: true }).map(String).filter((f) => f.endsWith(".ts") && !/veos-crm/.test(f)).map((f) => readFileSync(pasta + f, "utf8"));

test("toda vigia propria está na lista que a varredura dos setores respeita", () => {
  const usados = [...new Set(fontes.flatMap((t) => [...t.matchAll(/sincronizarAlertas\("([^"]+)"/g)].map((m) => m[1])))];
  assert.ok(usados.length >= 5, usados.join(", "));
  for (const p of usados) assert.ok(VIGIAS_PROPRIAS.includes(p), `${p}: a varredura fecharia o alerta em 10 minutos`);
  // e nenhuma regra do catalogo usa um desses prefixos (ela nunca seria fechada)
  for (const s of CATALOGO as unknown as { sentinelas: { id: string }[] }[]) for (const x of s.sentinelas) assert.ok(!VIGIAS_PROPRIAS.some((p: string) => x.id.startsWith(p)), x.id);
});

test("sem aparelho ligado o alerta espera: só conta como avisado quando alguém pode receber", () => {
  const novos = [{ id: "a", setor_id: "direcao" }, { id: "b", setor_id: "financas" }, { id: "robo", setor_id: "vendas", registro_id: "r1" }];
  const membros = [{ user_id: "dono", papel: "direcao" }, { user_id: "sec", papel: "secretaria" }], deTeste = new Set(["r1"]);
  const aparelho = (user_id: string) => ({ id: 1, user_id, endpoint: "https://push.invalid/x", p256dh: "", auth: "", falhas: 0 });
  assert.deepEqual(distribuirAlertas(novos, deTeste, membros, []), { pessoas: [], avisados: ["robo"] });
  const dono = distribuirAlertas(novos, deTeste, membros, [aparelho("dono")]);
  assert.deepEqual([dono.avisados, dono.pessoas[0].alertas.map((x: { id: string }) => x.id)], [["a", "b", "robo"], ["a", "b"]]);
  // a secretaria nao ve o financeiro: o alerta de la continua esperando
  assert.deepEqual(distribuirAlertas(novos, deTeste, membros, [aparelho("sec")]).avisados, ["a", "robo"]);
});
