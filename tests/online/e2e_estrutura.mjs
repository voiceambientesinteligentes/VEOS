// Teste online da ESTRUTURA de 22/12/2026 contra a API real, SO LEITURA (nada e gravado no catalogo nem no espelho):
// catalogo unico (previa), independencia do Zoho (verificacoes), Visao geral sem o CRM do Zoho, exportacao dos produtos e orcamentos
// do Zoho, funil e historico de cadastro inexistente. O robo (direcao) fica INATIVO no fim. Uso: node scripts/online.mjs tests/online/e2e_estrutura.mjs
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const URL_BASE = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !ANON || !SERVICE) throw new Error("defina SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY");
const EMAIL = `teste-estrutura${process.env.CI ? "-ci" : ""}@veos-teste.invalid`;
const ORIGEM = "https://voiceambientesinteligentes.github.io";
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
const oks = [];
const ok = (t) => { oks.push(t); console.log(`ok  ${t}`); };
let token = null;
async function api(method, rota) {
  const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, { method, headers: { apikey: ANON, Authorization: `Bearer ${token}`, Origin: ORIGEM } });
  const t = await r.text();
  let d = null; try { d = t ? JSON.parse(t) : null; } catch { d = t; }
  return { status: r.status, dados: d };
}
const exige = (r, msg) => { assert.equal(r.status, 200, `${msg}: ${r.status} ${JSON.stringify(r.dados).slice(0, 300)}`); return r.dados; };

const senha = randomBytes(24).toString("base64url");
const lista = await (await fetch(`${URL_BASE}/auth/v1/admin/users?per_page=1000`, { headers: admin })).json();
let user = lista.users.find((u) => u.email === EMAIL);
if (!user) user = await (await fetch(`${URL_BASE}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email: EMAIL, password: senha, email_confirm: true }) })).json();
else assert.equal((await fetch(`${URL_BASE}/auth/v1/admin/users/${user.id}`, { method: "PUT", headers: admin, body: JSON.stringify({ password: senha, ban_duration: "none" }) })).status, 200);
const membro = (ativo, papel = "direcao") => fetch(`${URL_BASE}/rest/v1/membros`, { method: "POST", headers: { ...admin, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: user.id, nome: "Usuario TESTE estrutura", papel, ativo }) });
assert.ok((await membro(true)).ok);
token = (await (await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: EMAIL, password: senha }) })).json()).access_token;
assert.ok(token, "login TESTE");

try {
  const m = exige(await api("GET", "produtos/mesclagem"), "previa do catalogo");
  assert.ok(m.resumo.itens_zoho > 0 && m.pode_mesclar === true); ok(`catálogo único: prévia (${m.resumo.itens_zoho} itens do Zoho, ${m.resumo.ja_ligados} já ligados, ${m.resumo.novos} novos, ${m.resumo.parecidos} parecidos)`);
  const ind = exige(await api("GET", "sistema/independencia"), "independencia");
  assert.ok(ind.catalogo && Array.isArray(ind.sync) && typeof ind.produtos_sem_item === "number"); ok(`independência: verificações com dados reais (${ind.sync.length} módulo(s) na sincronização, ${ind.cadastro_pendente} pendente(s))`);
  const p = exige(await api("GET", "painel"), "painel");
  assert.deepEqual(p.funil_crm, []); assert.equal(p.meses.length, 12); ok("Visão geral: sem o funil do CRM do Zoho; vendas de Zoho + VEOS");
  const conj = exige(await api("GET", "sistema/exportar"), "conjuntos").conjuntos.map((c) => c.id);
  for (const c of ["produtos", "zoho_produtos", "zoho_orcamentos", "zoho_orcamento_itens"]) assert.ok(conj.includes(c), c);
  const itens = exige(await api("GET", "sistema/exportar/zoho_orcamento_itens"), "itens dos orcamentos");
  assert.ok(itens.linhas.length > 0 && "numero" in itens.linhas[0] && "preco_unit" in itens.linhas[0]); ok(`exportação: itens dos orçamentos do Zoho (${itens.linhas.length} linhas)`);
  const ind2 = exige(await api("GET", "sistema/independencia"), "independencia 2");
  assert.equal(ind2.exportacoes.zoho_orcamento_itens, ind.exportacoes.zoho_orcamento_itens); ok("exportação feita por robô não conta como cópia da VOICE (a data da última cópia real não muda)");
  const est = exige(await api("GET", "fluxo/estoque?busca=PRD-0"), "estoque pelo catalogo do VEOS");
  const soVeos = est.itens.find((i) => i.zoho_id === i.codigo);
  if (soVeos) { const fi = exige(await api("GET", `fluxo/estoque/${encodeURIComponent(soVeos.codigo)}`), "item so do VEOS"); assert.equal(fi.item.codigo, soVeos.codigo); ok(`estoque aceita produto só do VEOS (${soVeos.codigo})`); }
  else ok(`estoque lista o catálogo do VEOS (${est.itens.length} itens na 1ª página)`);
  const esc = exige(await api("GET", "prospeccao/escritorios"), "escritorios pelo CNPJ");
  assert.ok(Array.isArray(esc.escritorios ?? esc.itens ?? esc.lista)); ok(`prospecção: escritórios pelo CNPJ respondem (${esc.total ?? "?"} no total)`);
  const f = exige(await api("GET", "funil"), "funil");
  assert.ok(Array.isArray(f.registros) && Array.isArray(f.atividades)); ok("funil responde para a direção");
  assert.equal((await api("GET", "cadastros/00000000-0000-0000-0000-000000000000/historico")).status, 404); ok("histórico de cadastro inexistente -> 404");
  assert.ok((await membro(true, "vendas")).ok);
  assert.equal((await api("GET", "sistema/independencia")).status, 403); ok("independência só para a direção");
  const mv = exige(await api("GET", "produtos/mesclagem"), "previa vendas");
  assert.equal(mv.pode_mesclar, false); ok("vendas vê a prévia, mas não mescla");
} finally {
  assert.ok((await membro(false)).ok);
  console.log(`\n${oks.length} verificações OK · robô TESTE inativo`);
}
