// E2E online: isolamento robo x real nas escritas por id (varredura F4/FL2, 23/12/2026).
// Robos TESTE (financas, operacoes, direcao) tentam pagar/cancelar/estornar conta, receber/estornar parcela, receber/cancelar/encerrar
// compra, editar produto e preco, atualizar cadastro e anexar a pedido usando ids de dados REAIS. Esperado: 404/403 e nenhuma
// mudanca no banco. Os corpos sao invalidos de proposito: se a trava falhar, a validacao recusa (400) e o dado real nao muda.
// Uso: node scripts/online.mjs tests/online/e2e_isolamento.mjs
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";

const URL_BASE = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !ANON || !SERVICE) throw new Error("defina SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY");
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
const ok = [];

async function usuario(email, papel) {
  const senha = randomBytes(24).toString("base64url");
  const lista = await (await fetch(`${URL_BASE}/auth/v1/admin/users?per_page=1000`, { headers: admin })).json();
  let u = lista.users.find((x) => x.email === email);
  if (!u) u = await (await fetch(`${URL_BASE}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email, password: senha, email_confirm: true }) })).json();
  else await fetch(`${URL_BASE}/auth/v1/admin/users/${u.id}`, { method: "PUT", headers: admin, body: JSON.stringify({ password: senha }) });
  await fetch(`${URL_BASE}/rest/v1/membros`, { method: "POST", headers: { ...admin, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: u.id, nome: `Usuario TESTE ${papel}`, papel, ativo: true }) });
  const t = await (await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: senha }) })).json();
  assert.ok(t.access_token, `login ${papel}`);
  return t.access_token;
}
async function api(token, metodo, rota, body) {
  const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, {
    method: metodo,
    headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(metodo === "POST" ? { "Idempotency-Key": randomUUID() } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, dados: await r.json().catch(() => null) };
}
const banco = async (caminho) => (await fetch(`${URL_BASE}/rest/v1/${caminho}`, { headers: admin })).json();

const sufixo = process.env.CI ? "-ci" : "";
const fin = await usuario(`teste-isolamento-fin${sufixo}@veos-teste.invalid`, "financas");
const ops = await usuario(`teste-isolamento-ops${sufixo}@veos-teste.invalid`, "operacoes");
const dir = await usuario(`teste-isolamento-dir${sufixo}@veos-teste.invalid`, "direcao");

const robos = (await (await fetch(`${URL_BASE}/rest/v1/rpc/usuarios_teste`, { method: "POST", headers: admin, body: "{}" })).json()).map((x) => (typeof x === "string" ? x : x.usuarios_teste));
const fora = `not.in.(${robos.join(",")})`;
const um = async (caminho) => (await banco(caminho))[0] ?? null;
const real = {
  conta: await um(`contas_pagar?criado_por=${fora}&select=*&order=criado_em.desc&limit=1`),
  parcela: await um(`parcelas?select=*,pedido:pedidos!inner(criado_por)&pedido.criado_por=${fora}&limit=1`),
  compra: await um(`compras?criado_por=${fora}&select=*&order=criado_em.desc&limit=1`),
  pedido: await um(`pedidos?criado_por=${fora}&select=*&order=criado_em.desc&limit=1`),
  produto: await um(`produtos?or=(criado_por.is.null,criado_por.${fora})&situacao=neq.excluido&select=*&limit=1`),
  cadastro: await um(`cadastros?criado_por=${fora}&estado=eq.ativo&select=*&limit=1`),
};
const tabela = { conta: "contas_pagar", parcela: "parcelas", compra: "compras", pedido: "pedidos", produto: "produtos", cadastro: "cadastros" };
const antes = {};
for (const [k, v] of Object.entries(real)) if (v) antes[k] = (await banco(`${tabela[k]}?id=eq.${v.id}&select=*`))[0];

async function recusa(nome, token, metodo, rota, body, esperados = [404]) {
  const r = await api(token, metodo, rota, body);
  assert.ok(esperados.includes(r.status), `${nome}: esperado ${esperados.join("/")} e veio ${r.status} ${JSON.stringify(r.dados).slice(0, 200)}`);
  ok.push(`${nome} -> ${r.status}`);
}

if (real.conta) {
  await recusa("robo de financas paga conta real", fin, "POST", `fluxo/contas-pagar/${real.conta.id}/pagar`, { data: "2999-01-01", valor: "abc" });
  await recusa("robo de financas cancela conta real", fin, "POST", `fluxo/contas-pagar/${real.conta.id}/cancelar`, {});
  await recusa("robo de financas estorna conta real", fin, "POST", `fluxo/contas-pagar/${real.conta.id}/estorno`, {});
} else ok.push("sem conta a pagar real: pulado");
if (real.parcela) {
  await recusa("robo de financas recebe parcela real", fin, "POST", `fluxo/parcelas/${real.parcela.id}/receber`, { data: "2999-01-01", valor: "abc" });
  await recusa("robo de financas estorna parcela real", fin, "POST", `fluxo/parcelas/${real.parcela.id}/estorno`, {});
} else ok.push("sem parcela real: pulado");
if (real.compra) {
  await recusa("robo de operacoes recebe compra real", ops, "POST", `fluxo/compras/${real.compra.id}/receber`, { itens: [] });
  await recusa("robo de operacoes cancela compra real", ops, "POST", `fluxo/compras/${real.compra.id}/cancelar`, {});
  await recusa("robo de operacoes encerra compra real", ops, "POST", `fluxo/compras/${real.compra.id}/encerrar`, {});
  await recusa("robo de operacoes le compra real", ops, "GET", `fluxo/compras/${real.compra.id}`);
} else ok.push("sem compra real: pulado");
if (real.pedido) await recusa("robo de operacoes anexa a pedido real", ops, "POST", `fluxo/pedidos/${real.pedido.id}/anexos`, { nome: "x.txt", tamanho: 0 });
else ok.push("sem pedido real: pulado");
if (real.produto) {
  await recusa("robo de operacoes edita produto real", ops, "POST", `produtos/${real.produto.id}`, {}, [403]);
  await recusa("robo de operacoes muda custo de produto real", ops, "POST", `produtos/${real.produto.id}/preco`, { campo: "custo_ultimo", valor: "abc", motivo: "TESTE" }, [403]);
} else ok.push("sem produto real: pulado");
if (real.cadastro) {
  await recusa("robo da direcao altera cadastro real", dir, "POST", `cadastros/${real.cadastro.id}`, { dados: {} });
  await recusa("robo da direcao le historico de cadastro real", dir, "GET", `cadastros/${real.cadastro.id}/historico`);
} else ok.push("sem cadastro real: pulado");

for (const [k, v] of Object.entries(antes)) {
  const depois = (await banco(`${tabela[k]}?id=eq.${v.id}&select=*`))[0];
  assert.deepEqual(depois, v, `${k} real mudou depois das tentativas do robo`);
  ok.push(`${k} real sem nenhuma mudanca`);
}
for (const x of ok) console.log(`ok  ${x}`);
console.log(`\n${ok.length} verificacoes de isolamento OK`);
