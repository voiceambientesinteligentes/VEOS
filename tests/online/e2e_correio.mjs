// Teste online da CAIXA tecnologia@ (25/12/2026): a porta de entrada recusa o que nao tem assinatura, e a caixa so e lida por
// direcao e tecnologia. A mensagem de teste e gravada direto no banco, marcada como teste, e apagada no fim. Nenhum e-mail sai.
// Uso: node scripts/online.mjs tests/online/e2e_correio.mjs
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const URL_BASE = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !ANON || !SERVICE) throw new Error("defina SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY");
const EMAIL = `teste-correio${process.env.CI ? "-ci" : ""}@veos-teste.invalid`;
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
let n = 0;
const ok = (t) => console.log(`ok ${++n} - ${t}`);
const senha = randomBytes(24).toString("base64url"), marca = `teste-${randomBytes(12).toString("hex")}`;
const { users } = await (await fetch(`${URL_BASE}/auth/v1/admin/users?per_page=1000`, { headers: admin })).json();
let user = users.find((u) => u.email === EMAIL);
if (!user) user = await (await fetch(`${URL_BASE}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email: EMAIL, password: senha, email_confirm: true }) })).json();
else assert.equal((await fetch(`${URL_BASE}/auth/v1/admin/users/${user.id}`, { method: "PUT", headers: admin, body: JSON.stringify({ password: senha, ban_duration: "none" }) })).status, 200);
const membro = async (ativo, papel) => assert.ok((await fetch(`${URL_BASE}/rest/v1/membros`, { method: "POST", headers: { ...admin, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: user.id, nome: "Usuario TESTE correio", papel, ativo }) })).ok);
await membro(true, "tecnologia");
const { access_token: token } = await (await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: EMAIL, password: senha }) })).json();
assert.ok(token, "login TESTE");
const api = async (method, rota, body) => {
  const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, { method, headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: body && JSON.stringify(body) });
  return { s: r.status, d: await r.json().catch(() => null) };
};
const linha = `${URL_BASE}/rest/v1/correio_tecnologia`;

try {
  // porta de entrada (publica): sem assinatura nada entra
  const entrar = (corpo, method = "POST") => fetch(`${URL_BASE}/functions/v1/correio`, { method, headers: { "Content-Type": "message/rfc822" }, body: corpo });
  const falso = "From: contato@voiceambientesinteligentes.com\r\nTo: tecnologia@voiceambientesinteligentes.com\r\nSubject: TESTE sem assinatura\r\n\r\nnao pode entrar\r\n";
  const r = await entrar(falso); assert.equal(r.status, 422, await r.text()); ok("e-mail sem assinatura e recusado (a Cloudflare manda para a reserva)");
  const forjado = `DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=voiceambientesinteligentes.com; s=naoexiste; h=from:to:subject; bh=AAAA; b=AAAA\r\n${falso}`;
  assert.equal((await entrar(forjado)).status, 422); assert.equal((await entrar(undefined, "GET")).status, 405); ok("assinatura inventada e recusada");
  assert.equal((await (await fetch(`${linha}?assunto=eq.TESTE%20sem%20assinatura&select=id`, { headers: admin })).json()).length, 0); ok("nada foi gravado");
  assert.notEqual((await fetch(`${linha}?select=id&limit=1`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } })).status, 200); ok("a tabela nao abre para o navegador");

  const [m] = await (await fetch(linha, { method: "POST", headers: { ...admin, Prefer: "return=representation" }, body: JSON.stringify({ chave: marca, de: EMAIL, para: "tecnologia@veos-teste.invalid", assunto: "TESTE pedido", texto: "Quero o painel maior", teste: true }) })).json();
  const l = await api("GET", "correio"); assert.equal(l.s, 200, JSON.stringify(l.d));
  assert.ok(l.d.mensagens.some((x) => x.id === m.id && x.trecho === "Quero o painel maior")); const deTeste = (await (await fetch(`${linha}?teste=is.true&select=id`, { headers: admin })).json()).map((x) => x.id); assert.ok(l.d.mensagens.every((x) => deTeste.includes(x.id))); ok("o robo ve so mensagem de teste");
  const [real] = await (await fetch(`${linha}?teste=is.false&select=id&limit=1`, { headers: admin })).json();
  if (real) { assert.equal((await api("GET", `correio/${real.id}`)).s, 404); ok("robo nao abre mensagem real"); }
  assert.equal((await api("GET", `correio/${m.id}`)).d.texto, "Quero o painel maior"); ok("le a mensagem inteira");
  assert.equal((await api("POST", `correio/${m.id}/feito`, {})).s, 400); assert.equal((await api("POST", `correio/${m.id}/feito`, { resposta: "Painel ajustado" })).d.estado, "feita");
  assert.equal((await api("POST", `correio/${m.id}/feito`, { resposta: "de novo" })).d.repetido, true); assert.ok(!(await api("GET", "correio")).d.mensagens.some((x) => x.id === m.id)); ok("feito sai da lista e nao muda duas vezes");
  await api("POST", `correio/${m.id}/feito`, { resposta: "Painel ajustado e maior", corrigir: true }); const [c] = await (await fetch(`${linha}?id=eq.${m.id}&select=estado,resposta`, { headers: admin })).json(); assert.deepEqual([c.estado, c.resposta], ["feita", "Painel ajustado e maior"]); ok("o texto de uma feita pode ser corrigido");
  await membro(true, "vendas"); await new Promise((f) => setTimeout(f, 300));
  assert.equal((await api("GET", "correio")).s, 403); ok("outros setores nao abrem a caixa");
} finally {
  await fetch(`${linha}?chave=eq.${marca}`, { method: "DELETE", headers: admin });
  await membro(false, "tecnologia");
}
console.log(`${n} verificacoes OK`);
