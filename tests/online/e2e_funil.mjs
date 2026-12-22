// Teste online do FUNIL COMERCIAL (CSO-05) contra a API real: negocio (registro do Comercial), atividade com lembrete, clique repetido,
// reagendar, lembrete pela varredura (robo: marca o lembrete mas nao cria tarefa nem aviso real), concluir, recusas e a ficha do cliente.
// Tudo gravado como robo de teste (fora da visao real). No fim o negocio vai para "perdida", as atividades sao concluidas/canceladas
// e o robo fica INATIVO. Uso: node scripts/online.mjs tests/online/e2e_funil.mjs
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const URL_BASE = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !ANON || !SERVICE) throw new Error("defina SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY");
const EMAIL = `teste-funil${process.env.CI ? "-ci" : ""}@veos-teste.invalid`;
const ORIGEM = "https://voiceambientesinteligentes.github.io";
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
const oks = [];
const ok = (t) => { oks.push(t); console.log(`ok  ${t}`); };
let token = null;

async function api(method, rota, body, chave = crypto.randomUUID()) {
  const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, { method, headers: { apikey: ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Origin: ORIGEM, ...(method === "POST" ? { "Idempotency-Key": chave } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const texto = await r.text();
  let dados = null; try { dados = texto ? JSON.parse(texto) : null; } catch { dados = texto; }
  return { status: r.status, dados };
}
const exige = (r, msg) => { assert.equal(r.status, 200, `${msg}: ${r.status} ${JSON.stringify(r.dados).slice(0, 300)}`); return r.dados; };
const banco = async (rota) => (await fetch(`${URL_BASE}/rest/v1/${rota}`, { headers: admin })).json();

const senha = randomBytes(24).toString("base64url");
const lista = await (await fetch(`${URL_BASE}/auth/v1/admin/users?per_page=1000`, { headers: admin })).json();
let user = lista.users.find((u) => u.email === EMAIL);
if (!user) user = await (await fetch(`${URL_BASE}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email: EMAIL, password: senha, email_confirm: true }) })).json();
else assert.equal((await fetch(`${URL_BASE}/auth/v1/admin/users/${user.id}`, { method: "PUT", headers: admin, body: JSON.stringify({ password: senha, ban_duration: "none" }) })).status, 200);
const membro = (ativo) => fetch(`${URL_BASE}/rest/v1/membros`, { method: "POST", headers: { ...admin, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: user.id, nome: "Usuario TESTE funil", papel: "vendas", ativo }) });
assert.ok((await membro(true)).ok);
token = (await (await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: EMAIL, password: senha }) })).json()).access_token;
assert.ok(token, "login TESTE");
const sufixo = Date.now().toString(36);
const daqui = (min) => new Date(Date.now() + min * 60_000).toISOString();
let negocioId = null;
const atividades = [];

try {
  const neg = exige(await api("POST", "registros", { setor: "vendas", tipo: "oportunidade", titulo: `Projeto TESTE funil ${sufixo}`, valor: "120000.00",
    dados: { cliente_nome: `Cliente TESTE ${sufixo}`, tipo_imovel: "casa_alto_padrao", fase_obra: "acabamento", valor_estimado: "120000.00", proximo_passo: "Visita TESTE", data_proximo_passo: daqui(2880).slice(0, 10) } }), "criar negocio");
  negocioId = neg.id; ok("negócio criado no Comercial (registro oportunidade)");

  const inv = await api("POST", "funil/atividades", { tipo: "fax", titulo: "x" });
  assert.equal(inv.status, 400); ok(`atividade inválida recusada (${String(inv.dados?.erro).slice(0, 60)}…)`);
  const alheio = await api("POST", "funil/atividades", { tipo: "ligacao", titulo: "Ligar TESTE", quando: daqui(60), registro_id: "00000000-0000-0000-0000-000000000000" });
  assert.equal(alheio.status, 400); ok("negócio inexistente/de outro mundo recusado");

  const chave = crypto.randomUUID();
  const a1 = exige(await api("POST", "funil/atividades", { tipo: "ligacao", titulo: `Ligar TESTE ${sufixo}`, quando: daqui(5), lembrete_min: 0, registro_id: negocioId }, chave), "criar atividade");
  atividades.push(a1.id);
  assert.equal(a1.estado, "agendada"); assert.equal(a1.responsavel, user.id); assert.ok(a1.lembrete_em); ok("atividade criada com lembrete e responsável = quem criou");
  const rep = exige(await api("POST", "funil/atividades", { tipo: "ligacao", titulo: `Ligar TESTE ${sufixo}`, quando: daqui(5), lembrete_min: 0, registro_id: negocioId }, chave), "repetir");
  assert.equal(rep.repetido, true); assert.equal(rep.id, a1.id); ok("clique repetido (mesma chave) não duplica");

  const quadro = exige(await api("GET", "funil"), "quadro");
  assert.ok(quadro.registros.some((r) => r.id === negocioId)); assert.ok(quadro.atividades.some((a) => a.id === a1.id)); assert.ok(quadro.pessoas.some((p) => p.user_id === user.id));
  ok("quadro traz o negócio, a atividade e o robô como pessoa");

  // lembrete: a funcao saude roda os lembretes em toda chamada
  const s = await (await fetch(`${URL_BASE}/functions/v1/saude`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } })).json();
  assert.equal(s.banco, "ok");
  const [depois] = await banco(`atividades_comerciais?id=eq.${a1.id}&select=lembrete_enviado_em`);
  assert.ok(depois.lembrete_enviado_em, `lembrete não marcado (${JSON.stringify(s.lembretes)})`); ok(`lembrete disparado pela varredura (${JSON.stringify(s.lembretes)})`);
  const tarefas = await banco(`tarefas?chave=like.atividade:${a1.id}:*&select=id`);
  assert.equal(tarefas.length, 0); ok("robô de teste: lembrete sem tarefa nem aviso real");
  const hist = exige(await api("GET", `funil/atividades/${a1.id}`), "historico");
  assert.ok(hist.historico.some((x) => x.acao === "lembrete") && hist.historico.some((x) => x.acao === "criada")); ok("histórico guarda criação e lembrete");

  // reagendar zera o lembrete
  exige(await api("POST", `funil/atividades/${a1.id}`, { data: daqui(2880).slice(0, 10), hora: "10:00" }), "reagendar");
  const [re] = await banco(`atividades_comerciais?id=eq.${a1.id}&select=lembrete_enviado_em,quando`);
  assert.equal(re.lembrete_enviado_em, null); ok("reagendar vale o lembrete de novo");

  exige(await api("POST", `funil/atividades/${a1.id}`, { acao: "feita", resultado: "Cliente TESTE atendeu" }), "concluir");
  const fechada = await api("POST", `funil/atividades/${a1.id}`, { titulo: "mudar depois de feita" });
  assert.equal(fechada.status, 400); ok("atividade feita não muda mais");

  const a2 = exige(await api("POST", "funil/atividades", { tipo: "visita", titulo: `Visita TESTE ${sufixo}`, data: daqui(4320).slice(0, 10), hora: "14:00", registro_id: negocioId }), "segunda");
  atividades.push(a2.id);
  const doNegocio = exige(await api("GET", `funil/atividades?registro=${negocioId}`), "do negocio");
  assert.equal(doNegocio.atividades.length, 2); ok("atividades do negócio (feita + agendada)");
  exige(await api("POST", `funil/atividades/${a2.id}`, { acao: "cancelar" }), "cancelar");

  const mover = exige(await api("POST", `registros/${negocioId}`, { setor: "vendas", estado: "perdida", dados: { motivo_perda: "outro" } }), "mover");
  assert.ok(mover.id); ok("negócio movido de etapa pelo registro (perdida com motivo)");
  const [gravado] = await banco(`atividades_comerciais?id=eq.${a1.id}&select=criado_por`);
  assert.equal(gravado.criado_por, user.id); ok("dados gravados como do robô (fora da visão real)");
} finally {
  for (const id of atividades) await api("POST", `funil/atividades/${id}`, { acao: "cancelar" }).catch(() => null);
  assert.ok((await membro(false)).ok);
  console.log(`\n${oks.length} verificações OK · robô TESTE inativo`);
}
