// E2E da ENTREGA DA CASA: sem o backup nao finaliza (ficha, registro da implantacao, IA), com ele finaliza, e o guia do cliente
// abre pelo link privado sem login, sem dado que nao deve sair, e para de abrir quando trocado ou desligado. So dados TESTE.
// Uso: node scripts/online.mjs tests/online/e2e_entrega.mjs
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { PARTES } from "../../apps/web/js/domain/casa_backup.js";
import { itemVazio } from "../../apps/web/js/domain/instalacao.js";
import { prepararEntrega } from "../../apps/web/js/domain/entrega_fluxos.js";

const URL_BASE = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !ANON || !SERVICE) throw new Error("defina SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY");
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
let n = 0, novos = false;
const ok = (t) => { n++; console.log(`ok ${n} - ${t}`); };
// os mesmos robos de e2e_instalacoes.mjs
async function usuario(nome, papel) {
  const email = `teste-instalacoes-${nome}${process.env.CI ? "-ci" : ""}@veos-teste.invalid`, password = randomBytes(24).toString("base64url");
  const { users } = await (await fetch(`${URL_BASE}/auth/v1/admin/users?per_page=1000`, { headers: admin })).json();
  let u = users.find((x) => x.email === email);
  if (!u) { novos = true; u = await (await fetch(`${URL_BASE}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email, password, email_confirm: true }) })).json(); }
  else await fetch(`${URL_BASE}/auth/v1/admin/users/${u.id}`, { method: "PUT", headers: admin, body: JSON.stringify({ password }) });
  await fetch(`${URL_BASE}/rest/v1/membros`, { method: "POST", headers: { ...admin, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: u.id, nome: `Usuario TESTE ${papel}`, papel, ativo: true }) });
  const t = await (await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) })).json();
  assert.ok(t.access_token, `login ${papel}`);
  return async (metodo, rota, corpo) => {
    const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, { method: metodo, headers: { apikey: ANON, Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json", ...(metodo === "POST" ? { "Idempotency-Key": randomUUID() } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
    return { s: r.status, d: await r.json().catch(() => null) };
  };
}
const certo = (r, t) => { assert.equal(r.s, 200, `${t}: ${r.s} ${JSON.stringify(r.d)}`); return r.d; };
const abrir = async (codigo) => { const r = await fetch(`${URL_BASE}/functions/v1/api/guia-da-casa`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" }, body: JSON.stringify({ codigo }) }); return { s: r.status, d: await r.json().catch(() => null) }; };

const tec = await usuario("tec", "tecnologia"), vendas = await usuario("ven", "vendas"), sec = await usuario("sec", "secretaria");
if (novos && URL_BASE.endsWith(".supabase.co")) { console.log("robos novos: esperando 5 min ate a API reconhecer (so na primeira vez)"); await new Promise((r) => setTimeout(r, 305_000)); }
const marca = randomBytes(3).toString("hex"), nome = `Entrega Alfa TESTE ${marca}`;
const cli = certo(await vendas("POST", "comercial/clientes", { nome, tipo: "pf" }), "cliente").id;
const casa = certo(await tec("POST", "instalacoes", { cliente_id: cli, imovel_nome: "Apartamento TESTE", modo: "Alexa nativa" }), "casa").id, rota = `instalacoes/${casa}`;
const ler = async () => certo(await tec("GET", rota), "dossie");
const item = (nome, ambiente, entidade) => itemVazio({ nome, ambiente, entidade, entidade_nome: nome, alexa_nome: nome, par: "confirmado" });
const itens = [item("Luz da sala", "Sala", "light.sala"), item("Luz da suíte", "Suíte", "light.suite"), item("Fechadura", "Hall", "lock.porta")];

// ---- a trava
let d = await ler();
const semBackup = await tec("POST", rota, { base: d.instalacao.revisao, ficha: { ...d.ficha, itens, etapa: "Aceita" } });
assert.equal(semBackup.s, 422); assert.match(semBackup.d.erro, /Entrega não finalizada: .*backup da Alexa/); assert.equal((await ler()).ficha.etapa, "Planejada"); ok("sem o backup o servidor nao finaliza e diz o que falta");
assert.equal((await tec("POST", rota, { base: d.instalacao.revisao, ficha: { ...d.ficha, itens, passos: { kit_aceite: { em: "2026-12-29", por: "x" } } } })).s, 422); ok("marcar so o aceite tambem nao passa");
assert.equal((await tec("POST", `${rota}/guia`, {})).s, 422); ok("o link do cliente nao sai antes do backup");
const registro = { setor: "tecnologia", tipo: "implantacao_alexa", titulo: `Alexa ${marca}`, estado: "entregue", dados: { cliente: nome, conta_dona: "Cliente", ambientes: "Sala, Suíte e Hall" } };
const reg = await tec("POST", "registros", registro); assert.equal(reg.s, 422, JSON.stringify(reg.d)); ok("a implantacao da Alexa nao vira entregue sem o backup da casa");

// ---- com o backup
const backup = { conta: "casa-teste@exemplo.invalid", senha_onde: "cofre TESTE", feito_em: "2026-12-20", total_alexa: "3", lidas: Object.fromEntries(PARTES.map((p) => [p.id, "2026-12-20"])), partes: { rotinas: [{ nome: "Boa noite", gatilho: "Voz", frases: "boa noite", acoes: "Desligar todas as luzes" }] } };
certo(await tec("POST", rota, { base: d.instalacao.revisao, ficha: { ...d.ficha, itens, backup } }), "guardar o backup");
const fala = (args) => prepararEntrega({ instalacao: casa, ...args }, async (m, r, c) => certo(await tec(m, r, c), r));
assert.equal((await fala({})).situacao, "Liberada: o backup está completo.");
const fim = await fala({ finalizar: true, link: true });
assert.equal(fim.situacao, "Entrega finalizada."); d = await ler(); assert.equal(d.ficha.etapa, "Aceita"); assert.match(d.ficha.entrega.entregue_em, /^\d{4}-\d{2}-\d{2}$/); assert.ok(d.ficha.passos.kit_aceite); ok("com o backup a entrega finaliza e guarda a data da garantia");
assert.equal((await tec("POST", "registros", registro)).s, 200); ok("a implantacao da Alexa vira entregue");

// ---- o guia do cliente
const codigo = fim.link_do_cliente.split("#")[1], g = await abrir(codigo);
assert.equal(g.s, 200, JSON.stringify(g.d)); const texto = JSON.stringify(g.d);
assert.deepEqual(g.d.guia.comodos.map((c) => c.nome), ["Sala", "Suíte", "Hall"]); assert.ok(texto.includes("Alexa, ligue Luz da sala") && texto.includes("Alexa, boa noite") && g.d.guia.garantia_ate);
for (const x of ["Fechadura", "exemplo.invalid", "cofre", nome, "light.sala", casa]) assert.ok(!texto.includes(x), `vazou ${x}`); ok("o link abre sem login, com as frases e sem dado da equipe");
assert.ok(!JSON.stringify(await ler()).includes(codigo)); assert.equal((await ler()).guia.acessos, 1); ok("a pasta mostra quantas vezes abriu e nao mostra o codigo");
assert.equal(certo(await tec("POST", `${rota}/guia`, {}), "mesmo link").link, fim.link_do_cliente); ok("pedir de novo devolve o mesmo link");
const outro = certo(await tec("POST", `${rota}/guia/trocar`, {}), "trocar").link.split("#")[1];
assert.equal((await abrir(codigo)).s, 404); assert.equal((await abrir(outro)).s, 200); ok("trocar o link derruba o antigo");
assert.equal((await sec("POST", `${rota}/guia/desligar`, {})).s, 403); assert.equal((await vendas("POST", `${rota}/guia`, {})).s, 403); ok("quem nao edita a casa nao mexe no link");
certo(await tec("POST", `${rota}/guia/desligar`, {}), "desligar"); assert.equal((await abrir(outro)).s, 404); assert.equal((await abrir("x")).s, 404); assert.equal((await abrir("x".repeat(43))).s, 404); ok("desligado, errado ou inventado nao abre");
const banco = await fetch(`${URL_BASE}/rest/v1/instalacao_guias?select=codigo_cifrado&limit=1`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
assert.ok(banco.status === 401 || banco.status === 403 || banco.status === 404, String(banco.status)); ok("a tabela dos links nao abre com a chave publica");
console.log(`\n${n} verificacoes OK`);
