// Sessao do VEOS (js/auth.js): queda de internet nao desloga; so a recusa do servidor encerra; uma renovacao por vez. Dados TESTE.
import { test } from "node:test";
import assert from "node:assert/strict";

const caixa = new Map();
globalThis.localStorage = { getItem: (k) => caixa.get(k) ?? null, setItem: (k, v) => caixa.set(k, String(v)), removeItem: (k) => caixa.delete(k) };
const VENCIDA = { access_token: "velho", refresh_token: "r1", expira_em: Date.now() - 1000, email: "teste@teste.invalid" };
let n = 0;
/** Modulo novo (sem memoria do teste anterior), com a sessao vencida e o perfil guardados. */
async function novo(fetchDeMentira) {
  caixa.clear();
  localStorage.setItem("veos.sessao", JSON.stringify(VENCIDA));
  localStorage.setItem("veos.perfil", JSON.stringify({ nome: "Pessoa TESTE" }));
  globalThis.fetch = fetchDeMentira;
  return import(`../../apps/web/js/auth.js?${++n}`);
}
const responde = (status, corpo) => ({ ok: status < 400, status, json: async () => corpo });

test("sem internet, a sessão continua guardada", async () => {
  const auth = await novo(async () => { throw new TypeError("Failed to fetch"); });
  await assert.rejects(auth.token());
  assert.equal(auth.temSessao(), true);
  assert.equal(auth.perfilGuardado().nome, "Pessoa TESTE");
});
test("servidor recusa a renovação: a sessão e o perfil saem deste aparelho", async () => {
  const auth = await novo(async () => responde(400, { error_description: "refresh token invalido" }));
  assert.equal(await auth.token(), null);
  assert.equal(auth.temSessao(), false);
  assert.equal(auth.perfilGuardado(), null);
});
test("servidor fora do ar ou ocupado (5xx e 429) não desloga", async () => {
  for (const status of [503, 429]) {
    const auth = await novo(async () => responde(status, {}));
    await assert.rejects(auth.token());
    assert.equal(auth.temSessao(), true);
  }
});
test("várias telas pedem ao mesmo tempo: uma renovação só, e todas recebem o token novo", async () => {
  let pedidos = 0;
  const auth = await novo(async () => { pedidos++; await new Promise((r) => setTimeout(r, 10)); return responde(200, { access_token: "novo", refresh_token: "r2", expires_in: 3600 }); });
  assert.deepEqual(await Promise.all([auth.token(), auth.token(), auth.token()]), ["novo", "novo", "novo"]);
  assert.equal(pedidos, 1);
  assert.equal(await auth.token(), "novo");
  assert.equal(pedidos, 1);
});
