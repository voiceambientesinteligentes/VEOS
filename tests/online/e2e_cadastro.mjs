// E2E do CADASTRO COMPLETO e do BACKUP DA CASA: checklist que se marca sozinho, dados da obra, arquivos do cliente (planta, contrato,
// orcamento de terceiros com ou sem papel), planta que vai sozinha para a pasta da casa, quem ve o que, isolamento entre clientes, e
// o backup da Alexa cruzado com a central ate a troca de conta. Tudo pelas mesmas rotas da tela e pelas ferramentas da conversa (MCP).
// So dados TESTE. Uso: node scripts/online.mjs tests/online/e2e_cadastro.mjs
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { criarMcp } from "../../apps/web/js/domain/mcp.js";

const URL_BASE = process.env.SUPABASE_URL, ANON = process.env.SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_BASE || !ANON || !SERVICE) throw new Error("defina SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY");
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
const sha = (b) => createHash("sha256").update(b).digest("hex");
let n = 0;
const ok = (t) => { n++; console.log(`ok ${n} - ${t}`); };

let novos = false; // robo recem-criado: a API guarda por 5 min a lista de robos (_shared/teste.ts)
async function usuario(nome, papel) {
  const email = `teste-cadastro-${nome}${process.env.CI ? "-ci" : ""}@veos-teste.invalid`, password = randomBytes(24).toString("base64url");
  const { users } = await (await fetch(`${URL_BASE}/auth/v1/admin/users?per_page=1000`, { headers: admin })).json();
  let u = users.find((x) => x.email === email);
  if (!u) { novos = true; u = await (await fetch(`${URL_BASE}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email, password, email_confirm: true }) })).json(); }
  else await fetch(`${URL_BASE}/auth/v1/admin/users/${u.id}`, { method: "PUT", headers: admin, body: JSON.stringify({ password }) });
  await fetch(`${URL_BASE}/rest/v1/membros`, { method: "POST", headers: { ...admin, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: u.id, nome: `Usuario TESTE ${papel}`, papel, ativo: true }) });
  const t = await (await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) })).json();
  assert.ok(t.access_token, `login ${papel}`);
  return async (metodo, rota, corpo, chave = randomUUID()) => {
    const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, { method: metodo, headers: { apikey: ANON, Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json", ...(metodo === "POST" ? { "Idempotency-Key": chave } : {}) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    return { s: r.status, d: await r.json().catch(() => null) };
  };
}
const certo = (r, t) => { assert.equal(r.s, 200, `${t}: ${r.s} ${JSON.stringify(r.d)}`); return r.d; };
const [dir, vendas, tec, mkt] = await Promise.all([usuario("dir", "direcao"), usuario("ven", "vendas"), usuario("tec", "tecnologia"), usuario("mkt", "marketing")]);
if (novos && URL_BASE.endsWith(".supabase.co")) { console.log("robos novos: esperando 5 min ate a API reconhecer (so na primeira vez)"); await new Promise((r) => setTimeout(r, 305_000)); }
const marca = randomBytes(3).toString("hex");
const cliente = async (nome) => certo(await vendas("POST", "comercial/clientes", { nome: `${nome} TESTE ${marca}`, telefone: "47999990000", tipo: "pf" }), "cliente").id;
const [cA, cB] = [await cliente("Residencia Jardim"), await cliente("Residencia Lago")];
const ficha = async (api, id) => certo(await api("GET", `comercial/clientes/${id}`), "ficha");
const item = (c, id) => c.checklist.etapas.flatMap((e) => e.itens).find((i) => i.id === id);

// ---- checklist e dados
let c = await ficha(vendas, cA);
assert.equal(item(c, "nome").estado, "ok"); assert.equal(item(c, "planta").estado, "falta"); assert.ok(c.checklist.falta_agora.length); assert.equal(c.pode.arquivos, true);
ok("cliente novo ja abre com o checklist: o que tem marcado e o que falta perguntar");
const base = `comercial/clientes/${cA}`;
certo(await vendas("POST", `${base}/cadastro`, { cadastro: { area_m2: "480", moradores: "Casal, 2 filhos e um cachorro", pessoas: [{ papel: "arquiteto", nome: "Estudio TESTE", telefone: "47988880000" }] }, dispensar: { construtora: true } }), "cadastro");
certo(await vendas("POST", `${base}/cadastro`, { cadastro: { sistemas: "Luz, cortina e som" } }), "segundo dado");
c = await ficha(vendas, cA);
assert.equal(c.cadastro.area_m2, "480"); assert.equal(c.cadastro.sistemas, "Luz, cortina e som"); assert.equal(c.cadastro.pessoas[0].nome, "Estudio TESTE");
for (const i of ["area_m2", "moradores", "sistemas", "arquiteto"]) assert.equal(item(c, i).estado, "ok", i);
assert.ok(!c.checklist.falta_agora.some((i) => i.id === "construtora")); ok("cada dado guardado marca o seu item, sem apagar os outros; o que nao se aplica sai da lista");
assert.equal((await vendas("POST", `${base}/cadastro`, { cadastro: { entrega_prevista: "amanha" } })).s, 400);
assert.equal((await vendas("POST", `${base}/cadastro`, {})).s, 400); ok("dado invalido e recusado com aviso, sem gravar nada");
const k = randomUUID(), [r1, r2] = [await vendas("POST", `${base}/cadastro`, { cadastro: { pavimentos: "2" } }, k), await vendas("POST", `${base}/cadastro`, { cadastro: { pavimentos: "2" } }, k)];
assert.deepEqual([r1.s, r2.s], [200, 200]); ok("repetir o mesmo envio nao da erro nem duplica");

// ---- arquivos do cliente
const enviar = async (api, id, tipo, nome, conteudo, { trocar, mime = "image/png", detalhe } = {}) => {
  const rota = `comercial/clientes/${id}/arquivos`, meta = { tipo, nome, tamanho: conteudo.length, sha256: sha(conteudo), mime, detalhe };
  const p = await api("POST", rota, meta);
  if (p.s !== 200 || !p.d.url) return p;
  assert.equal((await fetch(p.d.url, { method: "PUT", headers: { "Content-Type": mime }, body: trocar ?? conteudo })).status, 200, "subir");
  return await api("POST", `${rota}/confirmar`, meta);
};
const planta = randomBytes(3000), contrato = randomBytes(1500);
const pl = certo(await enviar(vendas, cA, "Planta", "terreo.png", planta), "planta"); assert.equal(pl.arquivo.tem_arquivo, true); assert.equal(pl.arquivo.caminho, undefined); assert.equal(pl.na_casa, false);
assert.equal((await enviar(vendas, cA, "Planta", "terreo.png", planta)).d.arquivo.id, pl.arquivo.id); ok("planta anexada no cliente; mandar de novo reaproveita");
assert.equal((await enviar(vendas, cA, "Contrato", "contrato.pdf", contrato, { trocar: randomBytes(1500), mime: "application/pdf" })).s, 409);
const ct = certo(await enviar(vendas, cA, "Contrato", "contrato.pdf", contrato, { mime: "application/pdf" }), "contrato").arquivo;
const link = certo(await vendas("POST", `${base}/arquivos/${ct.id}/link`, {}), "link"); assert.equal(sha(Buffer.from(await (await fetch(link.url)).arrayBuffer())), sha(contrato)); ok("contrato trocado no caminho e recusado; o certo entra e volta identico");
assert.equal((await vendas("POST", `${base}/arquivos`, { tipo: "Planta", link: "http://inseguro.invalid/x" })).s, 400);
assert.equal(certo(await vendas("POST", `${base}/arquivos`, { tipo: "Projeto elétrico", link: "https://exemplo.invalid/projeto", nome: "Eletrico" }), "so link").arquivo.link, "https://exemplo.invalid/projeto"); ok("arquivo que esta na internet entra so com o link");
const terc = { tipo: "Orçamento de terceiros", detalhe: { empresa: `Concorrente TESTE ${marca}`, valor: "120000", escopo: "Luz e som" } };
const t1 = certo(await vendas("POST", `${base}/arquivos`, terc), "terceiros").arquivo, t2 = certo(await vendas("POST", `${base}/arquivos`, { ...terc, detalhe: { ...terc.detalhe, valor: "118000" } }), "terceiros de novo");
assert.equal(t2.arquivo.id, t1.id); assert.equal(t2.repetido, true); assert.equal((await vendas("POST", `${base}/arquivos`, { tipo: "Orçamento de terceiros" })).s, 400);
c = await ficha(vendas, cA); assert.equal(item(c, "terceiros").estado, "ok"); assert.equal(item(c, "contrato").estado, "ok"); assert.equal(c.arquivos.filter((a) => a.tipo === "Orçamento de terceiros").length, 1); ok("orcamento de outra empresa entra mesmo sem papel, e a mesma empresa atualiza em vez de duplicar");
certo(await vendas("POST", `${base}/arquivos/${ct.id}`, { arquivado: true }), "arquivar"); assert.equal(item(await ficha(vendas, cA), "contrato").estado, "falta");
certo(await vendas("POST", `${base}/arquivos/${ct.id}`, { arquivado: false }), "voltar"); assert.equal(item(await ficha(vendas, cA), "contrato").estado, "ok"); ok("arquivar tira do checklist e da para voltar atras; nada e apagado");

// ---- quem ve o que
assert.equal((await vendas("POST", `comercial/clientes/${cB}/arquivos/${ct.id}/link`, {})).s, 404); ok("arquivo de um cliente nao abre pelo outro");
const m = await mkt("GET", base);
if (m.s === 200) { assert.equal(m.d.arquivos, null); assert.deepEqual(m.d.comparacao, []); assert.ok(!JSON.stringify(m.d).includes(terc.detalhe.empresa)); }
assert.equal((await mkt("POST", `${base}/arquivos/${ct.id}/link`, {})).s, 403); assert.equal((await mkt("POST", `${base}/arquivos`, terc)).s, 403); ok("marketing nao ve contrato nem o orcamento da outra empresa");
for (const cab of [{ apikey: ANON }, { apikey: ANON, Authorization: `Bearer ${ANON}` }]) { const r = await fetch(`${URL_BASE}/rest/v1/cliente_arquivos?select=id`, { headers: cab }); assert.ok(r.status >= 400 || (await r.json()).length === 0); }
ok("sem login nao se le a tabela de arquivos");
const [real] = await (await fetch(`${URL_BASE}/rest/v1/clientes?codigo=not.like.CLI-T*&select=id&limit=1`, { headers: admin })).json();
if (real) { assert.equal((await dir("GET", `comercial/clientes/${real.id}/cadastro`)).s, 404); assert.equal((await dir("POST", `comercial/clientes/${real.id}/cadastro`, { cadastro: { pavimentos: "1" } })).s, 404); ok("robo nao enxerga nem altera o cadastro de cliente real"); }

// ---- a planta vai com o cliente para a pasta da casa
const casa = `Casa do jardim ${marca}`, inst = certo(await tec("POST", "instalacoes", { cliente_id: cA, imovel_nome: casa, modo: "Alexa nativa", luzes: 0 }), "casa");
let d = certo(await tec("GET", `instalacoes/${inst.id}`), "dossie");
assert.ok(d.arquivos.some((a) => a.tipo === "Planta" && a.sha256 === sha(planta))); ok("ao abrir a pasta da casa, a planta do cadastro ja esta la");
assert.ok(d.obra); assert.ok(d.arquivos_cliente.every((a) => !["Contrato", "Orçamento de terceiros", "Documento"].includes(a.tipo))); assert.ok(!JSON.stringify(d).includes(terc.detalhe.empresa)); ok("quem instala ve a obra e os projetos, mas nao contrato nem orcamento de terceiros");
const p2 = randomBytes(2000); assert.equal(certo(await enviar(vendas, cA, "Planta", "superior.png", p2), "segunda planta").na_casa, true);
d = certo(await tec("GET", `instalacoes/${inst.id}`), "dossie 2"); assert.equal(d.arquivos.filter((a) => a.tipo === "Planta").length, 2); ok("planta nova do cliente entra sozinha na casa quando ele so tem uma");
c = await ficha(vendas, cA); assert.equal(item(c, "instalacao").estado, "ok"); assert.equal(item(c, "backup").estado, "falta"); assert.equal(c.instalacoes[0].backup.estado, "sem"); ok("o checklist avisa que a casa ainda nao tem backup");

// ---- pela conversa: backup cruzado, cadastro e troca de conta (IA do VEOS, Muse e Claude usam estas ferramentas)
const mcp = criarMcp({ manualDiretor: async () => ({}) });
const falarCom = (api) => async (nome, args) => {
  const r = await mcp.responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: nome, arguments: args } },
    async (metodo, rota, corpo) => { const x = await api(metodo, rota, corpo); if (x.s !== 200) throw new Error(x.d?.erro ?? `HTTP ${x.s}`); return x.d; });
  assert.ok(!r.result?.isError && r.result, `${nome}: ${JSON.stringify(r)}`);
  return JSON.parse(r.result.content[0].text);
};
const falar = falarCom(tec), dono = falarCom(dir), PARTES = ["rotinas", "grupos", "cenas", "altofalantes", "echos", "skills", "central"];
const g1 = await falar("veos_guardar_backup_alexa", { instalacao: casa, conta_alexa: "casa-teste@exemplo.invalid", senha_guardada_em: "cofre da VOICE", central: "Smart Life", total_de_aparelhos_na_alexa: "3",
  rotinas: [{ nome: "Bom dia", gatilho: "Todo dia as 7h", acoes: ["Ligar cozinha", "Abrir cortina"] }], echos: [{ nome: "Echo sala", ambiente: "Sala" }], skills: [{ nome: "Smart Life", conta: "login TESTE" }], central: [{ nome: "Cinema", tipo: "cena", onde: "Smart Life", faz: "Apaga a sala" }],
  aparelhos: [{ na_alexa: "Luz da sala", comodo: "Sala", origem: "Smart Life", nome_na_origem: "Interruptor 1", canal: "L1", par: "fora" }, { na_alexa: "Arandela", comodo: "Sala", origem: "Smart Life", nome_na_origem: "Interruptor 1", canal: "L2", par: "fora" }] });
assert.equal(g1.situacao, "incompleto"); assert.ok(g1.falta.some((x) => /1 aparelho que está na Alexa/.test(x)), JSON.stringify(g1.falta)); ok("pela conversa: guarda os dois lados e diz exatamente o que falta");
const g2 = await falar("veos_guardar_backup_alexa", { instalacao: casa, aparelhos: [{ na_alexa: "Cortina", comodo: "Sala", origem: "Smart Life", nome_na_origem: "Cortina sala", par: "fora" }], conferidas: PARTES });
assert.equal(g2.situacao, "completo", JSON.stringify(g2)); const v = await falar("veos_backup_alexa", { instalacao: casa, parte: "aparelhos" }); assert.equal(v.total, 3); ok("pela conversa: continua de onde parou, sem repetir, ate ficar completo");
assert.equal(item(await ficha(vendas, cA), "backup").estado, "ok"); ok("o checklist do cliente marca o backup sozinho");
d = certo(await tec("GET", `instalacoes/${inst.id}`), "dossie 3"); const velha = structuredClone(d.ficha); delete velha.backup; delete velha.migracao;
certo(await tec("POST", `instalacoes/${inst.id}`, { base: d.instalacao.revisao, ficha: velha }), "tela antiga"); d = certo(await tec("GET", `instalacoes/${inst.id}`), "dossie 4"); assert.equal(d.ficha.backup.partes.rotinas.length, 1); ok("quem salvar com uma tela antiga aberta nao apaga o backup");
const mg = await falar("veos_preparar_migracao_alexa", { instalacao: casa, conta_nova: "casa-nova@exemplo.invalid" }); assert.equal(mg.conta_atual, "casa-teste@exemplo.invalid"); assert.ok(mg.total > 8); assert.ok(mg.fases.some((f) => f.fase === "rotinas"));
assert.equal((await falar("veos_preparar_migracao_alexa", { instalacao: casa, concluir: true })).nao_concluida, true); ok("troca de conta: monta o roteiro na ordem e nao conclui com passo aberto");
const abertos = async () => (await Promise.all(mg.fases.map((f) => falar("veos_preparar_migracao_alexa", { instalacao: casa, fase: f.fase })))).flatMap((x) => x.fases.flatMap((f) => f.proximos.map((p) => p.id)));
const fim = await falar("veos_preparar_migracao_alexa", { instalacao: casa, feitos: await abertos(), concluir: true }); assert.equal(fim.concluida, true); assert.equal(fim.conta_alexa, "casa-nova@exemplo.invalid");
assert.equal((await falar("veos_backup_alexa", { instalacao: casa })).contas_anteriores[0].conta, "casa-teste@exemplo.invalid"); ok("troca de conta concluida: a nova passa a valer e a antiga fica no historico");
const nomeB = `Residencia Lago TESTE ${marca}`, gc = await dono("veos_guardar_cadastro_cliente", { cliente: nomeB, dados: { cidade: "Itajai", tipo_imovel: "casa", moradores: "Casal", entrega_prevista: "sem data" }, pessoas: [{ papel: "eletricista", nome: "Eletricista TESTE" }], orcamentos_de_terceiros: [{ empresa: "Outra TESTE", valor: "90000" }], links: [{ tipo: "Planta", link: "https://exemplo.invalid/planta" }], nao_se_aplica: ["construtora"] });
assert.ok(gc.problemas?.length === 1 && /entrega/i.test(gc.problemas[0]), JSON.stringify(gc)); c = await ficha(dir, cB);
assert.equal(c.cadastro.moradores, "Casal"); assert.equal(c.cliente?.tipo_imovel ?? c.tipo_imovel, "casa_alto_padrao"); for (const i of ["cidade", "planta", "terceiros", "eletricista"]) assert.equal(item(c, i).estado, "ok", i); ok("pela conversa: uma frase preenche dados, pessoas, terceiros e planta; o que veio errado so vira aviso");
const ck = await dono("veos_checklist_cliente", { cliente: nomeB }); assert.ok(ck.perguntar_agora.length <= 3 && ck.perguntar_agora.length > 0); assert.ok(ck.arquivos.some((a) => a.tipo === "Planta")); ok("pela conversa: diz o que falta com no maximo 3 perguntas");
assert.equal((await dono("veos_checklist_cliente", { cliente: `TESTE ${marca}` })).precisa_escolher, true); ok("pela conversa: dois clientes parecidos, pergunta qual");

// ---- cliente com dois imoveis: a planta espera alguem dizer de qual casa ela e
const i2 = certo(await tec("POST", "instalacoes", { cliente_id: cA, imovel_nome: `Casa da serra ${marca}`, modo: "Alexa nativa", luzes: 0 }), "segunda casa"), iB = certo(await tec("POST", "instalacoes", { cliente_id: cB, imovel_nome: "Casa", modo: "Alexa nativa", luzes: 0 }), "casa do outro");
const p3 = certo(await enviar(vendas, cA, "Planta", "serra.png", randomBytes(1800)), "planta da serra"); assert.equal(p3.na_casa, false);
const plantas = async (id) => certo(await tec("GET", `instalacoes/${id}`), "dossie").arquivos.filter((a) => a.nome === "serra.png").length;
assert.equal(await plantas(i2.id), 0); const usar = (id, aid) => tec("POST", `instalacoes/${id}/arquivos-cliente/${aid}/usar`, {});
assert.equal((await usar(iB.id, p3.arquivo.id)).s, 404); assert.equal((await usar(i2.id, ct.id)).s, 404); assert.equal((await tec("POST", `instalacoes/${i2.id}/arquivos-cliente/${ct.id}/link`, {})).s, 404);
certo(await usar(i2.id, p3.arquivo.id), "usar"); certo(await usar(i2.id, p3.arquivo.id), "usar de novo"); assert.equal(await plantas(i2.id), 1); assert.equal(await plantas(inst.id), 0); ok("com dois imoveis a planta so entra na casa escolhida, uma vez; contrato e cliente alheio nao passam por ali");
console.log(`\n${n} verificacoes OK`);
