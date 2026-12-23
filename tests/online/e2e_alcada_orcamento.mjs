// Teste online da ALCADA DO ORCAMENTO (23/12/2026) contra a API real, com um robo TESTE que troca de papel
// (vendas <-> direcao) pela tabela de membros:
//   - custo digitado num item fora do catalogo nao trava (decisao do Fernando em 23/12/2026): vira aviso;
//   - desconto de 10% exige a direcao;
//   - vendas nao marca enviado, nao prepara nem envia a proposta (origem proposta:<id>) antes da aprovacao (403);
//   - o orcamento entra na fila ?aguardando=direcao; so a direcao devolve (com motivo) ou aprova;
//   - devolvido sai da fila; aprovado, vendas prepara a proposta.
// Tudo e do robo (fica fora da visao real). No fim o robo fica INATIVO. Senha aleatoria, nunca impressa.
// Uso: node scripts/online.mjs tests/online/e2e_alcada_orcamento.mjs
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const URL_BASE = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !ANON || !SERVICE) throw new Error("defina SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY");
const EMAIL = `teste-alcada${process.env.CI ? "-ci" : ""}@veos-teste.invalid`;
const ORIGEM = "https://voiceambientesinteligentes.github.io";
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
const oks = [];
const ok = (t) => { oks.push(t); console.log(`ok  ${t}`); };
let token = null;

async function api(method, rota, body) {
  const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, { method, headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Origin: ORIGEM, ...(method === "POST" ? { "Idempotency-Key": crypto.randomUUID() } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const texto = await r.text();
  let dados = null; try { dados = texto ? JSON.parse(texto) : null; } catch { dados = texto; }
  return { status: r.status, dados };
}
const exige = (r, msg) => { assert.equal(r.status, 200, `${msg}: ${r.status} ${JSON.stringify(r.dados).slice(0, 300)}`); return r.dados; };

const senha = randomBytes(24).toString("base64url");
const lista = await (await fetch(`${URL_BASE}/auth/v1/admin/users?per_page=1000`, { headers: admin })).json();
let user = lista.users.find((u) => u.email === EMAIL);
if (!user) user = await (await fetch(`${URL_BASE}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email: EMAIL, password: senha, email_confirm: true }) })).json();
else assert.equal((await fetch(`${URL_BASE}/auth/v1/admin/users/${user.id}`, { method: "PUT", headers: admin, body: JSON.stringify({ password: senha, ban_duration: "none" }) })).status, 200);
const membro = (papel, ativo = true) => fetch(`${URL_BASE}/rest/v1/membros`, { method: "POST", headers: { ...admin, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: user.id, nome: "Usuario TESTE alcada", papel, ativo }) });
assert.ok((await membro("vendas")).ok);
token = (await (await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: EMAIL, password: senha }) })).json()).access_token;
assert.ok(token, "login TESTE");
const sufixo = Date.now().toString(36);
const mensagens = [];

try {
  const c = exige(await api("POST", "comercial/clientes", { tipo: "pf", nome: `Cliente TESTE alcada ${sufixo}`, telefone: "(47) 99999-0001", cidade: "Itajaí", uf: "SC", origem: "instagram" }), "cliente");
  // item livre (fora do catalogo) com custo digitado: nao trava, vira aviso
  const itens = [{ secao: "Sala", tipo: "produto", nome: "Item livre TESTE", quantidade: "1", unidade: "un", preco_unit: "5000.00", custo_unit: "2000.00" }];
  const o0 = exige(await api("POST", "comercial/orcamentos", { cliente_id: c.id, cliente_nome: `Cliente TESTE alcada ${sufixo}`, valor_total: "5000.00", itens }), "orcamento sem desconto (vendas)");
  assert.equal(o0.alcada.precisa_direcao, false, "custo fora do catalogo nao exige a direcao");
  assert.ok((o0.alcada.avisos ?? []).some((x) => /fora do catálogo/.test(x)), `aviso do custo: ${JSON.stringify(o0.alcada)}`);
  ok(`orcamento ${o0.numero}: custo fora do catalogo nao trava e vem com aviso`);
  // 10% de desconto: exige a direcao
  const o1 = exige(await api("POST", "comercial/orcamentos", { cliente_id: c.id, cliente_nome: `Cliente TESTE alcada ${sufixo}`, valor_total: "4500.00", desconto: "500.00", itens }), "orcamento (vendas)");
  assert.equal(o1.alcada.precisa_direcao, true, "desconto de 10% exige a direcao"); ok(`orcamento ${o1.numero}: desconto de 10% exige a direcao`);

  assert.equal((await api("POST", `comercial/orcamentos/${o1.id}/situacao`, { estado: "enviado" })).status, 403); ok("vendas nao marca enviado antes da aprovacao");
  const prep = await api("POST", "mensagens", { canal: "whatsapp", tipo: "proposta", corpo: "Proposta TESTE", origem: `proposta:${o1.id}` });
  assert.equal(prep.status, 403, `preparar a proposta: ${prep.status}`); ok("vendas nao prepara a proposta (origem proposta:<id>) antes da aprovacao");
  const fila = exige(await api("GET", "comercial/orcamentos?aguardando=direcao"), "fila da direcao");
  assert.ok(fila.orcamentos.some((x) => x.id === o1.id && x.precisa_direcao === "true")); ok("orcamento na fila aguardando a direcao, com a alcada");
  assert.equal((await api("POST", `comercial/orcamentos/${o1.id}/devolver`, { motivo: "TESTE" })).status, 403); ok("vendas nao devolve");

  // direcao devolve com motivo: sai da fila
  assert.ok((await membro("direcao")).ok);
  assert.equal((await api("POST", `comercial/orcamentos/${o1.id}/devolver`, {})).status, 400); ok("devolver sem motivo e recusado");
  exige(await api("POST", `comercial/orcamentos/${o1.id}/devolver`, { motivo: "TESTE: informe o custo no catálogo" }), "devolver");
  const f1 = exige(await api("GET", `comercial/orcamentos/${o1.id}`), "ficha devolvida");
  assert.equal(f1.orcamento.estado, "rascunho"); assert.ok(f1.orcamento.devolvido_em); assert.ok(f1.historico.some((h) => h.acao === "devolvido_direcao")); ok("devolvido: volta a rascunho com o historico");
  const fila2 = exige(await api("GET", "comercial/orcamentos?aguardando=direcao"), "fila 2");
  assert.ok(!fila2.orcamentos.some((x) => x.id === o1.id)); ok("devolvido sai da fila da direcao");

  // vendas faz nova versao; a direcao aprova; vendas prepara a proposta
  assert.ok((await membro("vendas")).ok);
  const o2 = exige(await api("POST", "comercial/orcamentos", { cliente_id: c.id, cliente_nome: `Cliente TESTE alcada ${sufixo}`, valor_total: "4500.00", desconto: "500.00", substitui: o1.id, itens }), "nova versao");
  assert.equal(o2.alcada.precisa_direcao, true);
  assert.ok((await membro("direcao")).ok);
  exige(await api("POST", `comercial/orcamentos/${o2.id}/aprovar`, { observacao: "TESTE" }), "aprovar");
  assert.ok((await membro("vendas")).ok);
  const m = exige(await api("POST", "mensagens", { canal: "whatsapp", tipo: "proposta", corpo: "Proposta TESTE", origem: `proposta:${o2.id}` }), "preparar depois da aprovacao");
  mensagens.push(m.id); ok("aprovado pela direcao: vendas prepara a proposta");
} finally {
  for (const id of mensagens) await api("POST", `mensagens/${id}/descartada`, { motivo: "mensagem TESTE do e2e_alcada_orcamento" }).catch(() => null);
  assert.ok((await membro("vendas", false)).ok);
  console.log(`\n${oks.length} verificações OK · robo TESTE inativo`);
}
