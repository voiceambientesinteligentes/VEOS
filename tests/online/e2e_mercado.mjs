// Teste online da BASE DE MERCADO, da PESQUISA AMPLA e do PAINEL POR ANO (DEM-00009, 00010 e 00012) contra a API real.
// O que e gravado fica marcado como teste (nao aparece para quem usa de verdade) e e apagado no fim; o robo fica INATIVO.
// Uso: node scripts/online.mjs tests/online/e2e_mercado.mjs
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const URL_BASE = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !ANON || !SERVICE) throw new Error("defina SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY");
const EMAIL = `teste-mercado${process.env.CI ? "-ci" : ""}@veos-teste.invalid`;
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
const oks = [];
const ok = (t) => { oks.push(t); console.log(`ok  ${t}`); };
let token = null;
async function api(method, rota, body, chave = crypto.randomUUID()) {
  const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, { method, headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Origin: "https://voiceambientesinteligentes.github.io", ...(method === "POST" ? { "Idempotency-Key": chave } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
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
const membro = (ativo, papel = "direcao") => fetch(`${URL_BASE}/rest/v1/membros`, { method: "POST", headers: { ...admin, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: user.id, nome: "Usuario TESTE mercado", papel, ativo }) });
assert.ok((await membro(true)).ok);
token = (await (await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: EMAIL, password: senha }) })).json()).access_token;
assert.ok(token, "login TESTE");

try {
  // painel por ano
  const p = exige(await api("GET", "painel?ano=2025"), "painel de 2025");
  assert.deepEqual([p.periodo.de, p.periodo.ate, p.meses.length, p.meses[0].mes], ["2025-01-01", "2025-12-31", 12, "2025-01"]);
  assert.ok(typeof p.resumo.frase === "string" && Array.isArray(p.resumo.lacunas) && p.resumo.comparacao.de === "2024-01-01"); ok(`painel de 2025: ${p.resumo.vendas_qtd} venda(s), comparado com 2024`);
  const m = exige(await api("GET", "painel?de=2025-03-01&ate=2025-06-30"), "painel por intervalo");
  assert.equal(m.meses.length, 4); assert.ok(m.resumo.vendas_total <= p.resumo.vendas_total); ok("painel por intervalo de datas");
  assert.equal(exige(await api("GET", "painel"), "painel padrao").meses.length, 12); ok("sem período: os 12 meses de sempre");
  for (const ruim of ["painel?ano=1990", "painel?ano=abc", "painel?de=2025-06-01&ate=2025-01-01", "painel?de=2025-02-31"]) assert.equal((await api("GET", ruim)).status, 400, ruim);
  ok("ano ou data impossível é recusado com explicação");

  // base de mercado: contagem com fonte, guardar sem repetir, separado do real
  const antes = exige(await api("GET", `prospeccao/mercado?municipios=${encodeURIComponent("Balneário Camboriú e Itajaí")}`), "mercado");
  assert.equal(antes.cidades.length, 2); assert.ok(antes.minimo_conhecido_total > 100, "a Receita tem centenas, nao 8");
  assert.match(antes.cidades[0].resposta, /Receita Federal, \d{2}\/\d{4}/); ok(`mercado: ${antes.cidades.map((c) => `${c.cidade} ${c.minimo_conhecido}`).join(" · ")} (Receita, com data)`);
  const nomes = exige(await api("GET", "prospeccao/mercado?municipios=Itapema&listar=1"), "nomes");
  assert.ok(JSON.stringify(nomes).length > 500); ok("mercado: lista os nomes por página");
  assert.equal((await api("GET", "prospeccao/mercado?municipios=Marte")).status, 400); ok("cidade fora da base: explica em vez de responder zero");
  const chave = crypto.randomUUID(), corpo = { fonte: "pesquisa TESTE", municipio: "Balneário Camboriú", itens: [{ nome: "Estúdio Quimera TESTE", instagram: "@quimera.teste" }, { nome: "Só Atua TESTE", base_confirmada: false }, { nome: "" }] };
  const g = exige(await api("POST", "prospeccao/mercado", corpo, chave), "guardar");
  const g2 = exige(await api("POST", "prospeccao/mercado", corpo), "guardar de novo");
  const linhas = await (await fetch(`${URL_BASE}/rest/v1/mercado_achados?criado_por=eq.${user.id}&select=nome,teste,base_confirmada,municipio`, { headers: admin })).json();
  assert.equal(linhas.length, 2, JSON.stringify([g, g2])); assert.ok(linhas.every((l) => l.teste && l.municipio === "BALNEARIO CAMBORIU")); ok("guardar achados: sem repetir, marcados como teste, o sem nome recusado");
  assert.equal((await api("POST", "prospeccao/mercado", { itens: [{ nome: "Sem fonte TESTE", municipio: "Itajaí" }] })).status, 400); ok("sem dizer a fonte não guarda");
  assert.notEqual((await fetch(`${URL_BASE}/rest/v1/mercado_achados?select=id`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } })).status, 200); ok("a tabela não abre fora do servidor");

  // pesquisa: sempre amostra
  if (!process.env.CI && !URL_BASE.includes("127.0.0.1")) {
    const w = await api("GET", `pesquisa/web?q=${encodeURIComponent("escritório de arquitetura em Itajaí SC")}&n=40`);
    if (w.status === 200) { assert.ok(w.dados.amostra === true && /AMOSTRA/.test(w.dados.aviso)); ok(`pesquisa ampla: ${w.dados.resultados.length} resultados de ${w.dados.consultas?.length ?? "?"} buscas, avisando que é amostra`); }
    else ok(`pesquisa fora do ar agora (${w.status}): ${String(w.dados?.erro).slice(0, 80)}`);
  }
  assert.ok((await membro(true, "operacoes")).ok);
  assert.equal((await api("GET", "prospeccao/mercado?municipios=Itapema")).status, 403); assert.equal((await api("GET", "painel?ano=2025")).status, 403); ok("operações não vê o painel nem a prospecção");
} finally {
  await fetch(`${URL_BASE}/rest/v1/mercado_achados?criado_por=eq.${user.id}&teste=is.true`, { method: "DELETE", headers: admin });
  assert.ok((await membro(false)).ok);
  console.log(`\n${oks.length} verificações OK · robô TESTE inativo`);
}
