// E2E das INSTALACOES: imoveis e dossie, revisoes e conflito, arquivos privados (reaproveitamento, conteudo trocado,
// isolamento entre clientes), permissoes, protocolo ausente pela Caixa de saida (robo so simula o envio) e a bancada
// (codigo de uso unico, transferencia interrompida e repetida). So dados TESTE.
// Uso: node scripts/online.mjs tests/online/e2e_instalacoes.mjs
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
  const email = `teste-instalacoes-${nome}${process.env.CI ? "-ci" : ""}@veos-teste.invalid`, password = randomBytes(24).toString("base64url");
  const { users } = await (await fetch(`${URL_BASE}/auth/v1/admin/users?per_page=1000`, { headers: admin })).json();
  let u = users.find((x) => x.email === email);
  if (!u) novos = true;
  if (!u) u = await (await fetch(`${URL_BASE}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email, password, email_confirm: true }) })).json();
  else await fetch(`${URL_BASE}/auth/v1/admin/users/${u.id}`, { method: "PUT", headers: admin, body: JSON.stringify({ password }) });
  await fetch(`${URL_BASE}/rest/v1/membros`, { method: "POST", headers: { ...admin, Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: u.id, nome: `Usuario TESTE ${papel}`, papel, ativo: true }) });
  const t = await (await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) })).json();
  assert.ok(t.access_token, `login ${papel}`);
  return async (metodo, rota, corpo, chave = randomUUID()) => {
    const r = await fetch(`${URL_BASE}/functions/v1/api/${rota}`, { method: metodo, headers: { apikey: ANON, Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json", ...(metodo === "POST" ? { "Idempotency-Key": chave } : {}) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    return { s: r.status, d: await r.json().catch(() => null) };
  };
}
const bancada = (token) => async (metodo, rota, corpo, chave = randomUUID()) => {
  const r = await fetch(`${URL_BASE}/functions/v1/api/bancada/${rota}`, { method: metodo, headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json", ...(token ? { "X-Bancada": token } : {}), ...(metodo === "POST" ? { "Idempotency-Key": chave } : {}) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  return { s: r.status, d: await r.json().catch(() => null) };
};
const certo = (r, t) => { assert.equal(r.s, 200, `${t}: ${r.s} ${JSON.stringify(r.d)}`); return r.d; };

const [tec, vendas, dir, sec] = await Promise.all([usuario("tec", "tecnologia"), usuario("ven", "vendas"), usuario("dir", "direcao"), usuario("sec", "secretaria")]);
if (novos && URL_BASE.endsWith(".supabase.co")) { console.log("robos novos: esperando 5 min ate a API reconhecer (so na primeira vez)"); await new Promise((r) => setTimeout(r, 305_000)); }
const marca = randomBytes(3).toString("hex");
const cliente = async (nome) => certo(await vendas("POST", "comercial/clientes", { nome: `${nome} TESTE ${marca}`, telefone: "47999990000", tipo: "pf" }), "cliente").id;
const [cA, cB] = [await cliente("Residencia Alfa"), await cliente("Residencia Beta")];

// ---- criar, reabrir, segundo imovel
const nova = { cliente_id: cA, imovel_nome: "Casa principal", modo: "Zigbee local", luzes: 10 };
const [i1, i1b] = await Promise.all([tec("POST", "instalacoes", nova), tec("POST", "instalacoes", nova)]).then((x) => x.map((r) => certo(r, "criar")));
assert.equal(i1.id, i1b.id); assert.match(i1.codigo, /^INS-T\d{5}$/); ok("preparar duas vezes ao mesmo tempo abre a mesma instalacao");
const i2 = certo(await tec("POST", "instalacoes", { ...nova, imovel_nome: "Casa da praia", modo: "Alexa nativa", luzes: 0 }), "segundo imovel");
const iB = certo(await tec("POST", "instalacoes", { ...nova, cliente_id: cB }), "outro cliente");
assert.equal(new Set([i1.id, i2.id, iB.id]).size, 3);
let lista = certo(await tec("GET", `instalacoes?cliente=${cA}`), "lista").instalacoes;
assert.deepEqual(lista.map((k) => k.imovel.nome).sort(), ["Casa da praia", "Casa principal"]); ok("dois imoveis do mesmo cliente, cada um com a sua instalacao");
let d1 = certo(await tec("GET", `instalacoes/${i1.id}`), "dossie");
assert.equal(d1.ficha.itens.length, 10); assert.equal(d1.ficha.itens[9].identificador, "L10"); ok("dez luzes L01 a L10");
assert.equal((await tec("POST", "instalacoes", { ...nova, cliente_id: cB, imovel_id: d1.instalacao.imovel_id })).s, 400); ok("imovel de um cliente nao serve para outro");

// ---- arquivos
const enviar = async (api, base, tipo, nome, conteudo, { trocar, parar } = {}) => {
  const meta = { tipo, nome, tamanho: conteudo.length, sha256: sha(conteudo), mime: "image/png" };
  const r = certo(await api("POST", base, meta), "pedir envio");
  if (!r.url) return r;
  const p = await fetch(r.url, { method: "PUT", headers: { "Content-Type": meta.mime }, body: trocar ?? conteudo });
  if (parar) return p.status;
  return await api("POST", `${base}/confirmar`, meta);
};
const planta = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(2000)]);
const arqBase = `instalacoes/${i1.id}/arquivos`;
const pl = certo(await enviar(tec, arqBase, "Planta", "terreo.png", planta), "planta").arquivo;
assert.equal(pl.na_nuvem, true); assert.equal(pl.caminho, undefined);
assert.equal((await enviar(tec, arqBase, "Planta", "copia.png", planta)).repetido, true); ok("mesma planta de novo reaproveita o arquivo");
assert.equal((await enviar(tec, `instalacoes/${i2.id}/arquivos`, "Planta", "terreo.png", planta)).reaproveitado, true); ok("mesmo conteudo em outro imovel do cliente nao sobe de novo");
const backup = randomBytes(5000);
assert.equal((await enviar(tec, arqBase, "Backup", "casa.tar", backup, { trocar: randomBytes(5000) })).s, 409);
const bk = certo(await enviar(tec, arqBase, "Backup", "casa.tar", backup), "backup").arquivo; ok("conteudo trocado no caminho e recusado; reenvio certo entra");
const enviado = await enviar(tec, arqBase, "Evidência", "foto.png", Buffer.from("foto" + marca), { parar: true });
assert.equal(enviado, 200); assert.equal((await enviar(tec, arqBase, "Evidência", "foto.png", Buffer.from("foto" + marca))).retomado, true); ok("envio interrompido antes de confirmar e retomado sem duplicar nem enviar de novo");
assert.equal(await enviar(tec, arqBase, "Evidência", "foto2.png", Buffer.from("foto2" + marca), { trocar: Buffer.from("outra coisa"), parar: true }), 200);
assert.equal(certo(await enviar(tec, arqBase, "Evidência", "foto2.png", Buffer.from("foto2" + marca)), "retomar errado").arquivo.na_nuvem, true); ok("envio interrompido com conteudo errado e apagado e refeito");
assert.equal((await tec("POST", `${arqBase}/confirmar`, { tipo: "Backup", nome: "casa.tar", tamanho: 1, sha256: sha(backup) })).s, 400); // tamanho errado nao pode apagar o backup guardado
const link = certo(await tec("POST", `${arqBase}/${bk.id}/link`, {}), "link");
assert.equal(sha(Buffer.from(await (await fetch(link.url)).arrayBuffer())), sha(backup)); ok("backup baixado e identico ao original, mesmo depois de uma confirmacao com tamanho errado");
assert.equal((await tec("POST", `instalacoes/${iB.id}/arquivos/${bk.id}/link`, {})).s, 404);
assert.equal((await enviar(tec, `instalacoes/${iB.id}/arquivos`, "Backup", "casa.tar", backup)).s, 200);
const chaves = (await (await fetch(`${URL_BASE}/rest/v1/instalacao_arquivos?sha256=eq.${sha(backup)}&select=caminho`, { headers: admin })).json()).map((x) => x.caminho);
assert.deepEqual(new Set(chaves.map((c) => c.split("/")[0])), new Set([cA, cB])); ok("cliente B nao abre arquivo do A, e o mesmo conteudo fica guardado em separado por cliente");
for (const cab of [{ apikey: ANON }, { apikey: ANON, Authorization: `Bearer ${ANON}` }]) {
  assert.ok((await fetch(`${URL_BASE}/storage/v1/object/instalacoes/${chaves[0]}`, { headers: cab })).status >= 400);
  const r = await fetch(`${URL_BASE}/rest/v1/instalacoes?select=id`, { headers: cab }); assert.ok(r.status >= 400 || (await r.json()).length === 0);
}
assert.ok((await fetch(`${URL_BASE}/storage/v1/object/public/instalacoes/${chaves[0]}`)).status >= 400); ok("sem login nao se le nem arquivo nem tabela");
assert.equal((await tec("POST", arqBase, { tipo: "Backup", nome: "grande.tar", tamanho: 60 * 1024 * 1024, sha256: sha("x" + marca) })).s, 413);
const gr = certo(await tec("POST", arqBase, { tipo: "Backup", nome: "grande.tar", tamanho: 60 * 1024 * 1024, sha256: sha("x" + marca), so_bancada: true }), "so bancada");
assert.equal(gr.arquivo.na_nuvem, false); assert.equal((await tec("POST", `${arqBase}/${gr.arquivo.id}/link`, {})).s, 409); ok("acima de 50 MB: registra que existe na bancada e avisa");

// ---- ficha, revisoes e conflito
const f = structuredClone(d1.ficha);
Object.assign(f.itens[0], { nome: "Lustre", ambiente: "Salao", entidade: "light.lustre", planta: pl.sha256, x: "41.236", y: "60", situacao: "ok", testado_em: "2026-12-24" });
f.etapa = "Em bancada";
const chave = randomUUID();
const s1 = certo(await tec("POST", `instalacoes/${i1.id}`, { base: 1, ficha: f }, chave), "salvar");
assert.equal(s1.revisao, 2); assert.equal(s1.ficha.itens[0].x, "41.24");
assert.equal(certo(await tec("POST", `instalacoes/${i1.id}`, { base: 1, ficha: f }, chave), "repetir").revisao, 2); ok("salvar cria a revisao 2 e repetir a chave nao cria outra");
assert.equal((await tec("POST", `instalacoes/${i1.id}`, { base: 1, ficha: { ...f, notas: "outra pessoa" } })).s, 409); ok("base antiga e recusada (409), nada e sobrescrito");
const ruim = structuredClone(f); ruim.itens[1].entidade = "light.lustre";
assert.equal((await tec("POST", `instalacoes/${i1.id}`, { base: 2, ficha: ruim })).s, 400);
const alheia = structuredClone(f); alheia.itens[1].planta = sha("planta de outro"); alheia.itens[1].x = "1"; alheia.itens[1].y = "1";
assert.equal((await tec("POST", `instalacoes/${i1.id}`, { base: 2, ficha: alheia })).s, 400); ok("entidade repetida e planta de fora sao recusadas");
assert.equal(certo(await tec("GET", `instalacoes/${i1.id}/revisoes/1`), "rev").ficha.itens[0].nome, "Luz L01"); ok("revisao antiga continua consultavel");
const d2 = certo(await tec("GET", `instalacoes/${i2.id}`), "segundo"); assert.equal(d2.ficha.itens.length, 0); assert.equal(d2.arquivos.length, 1); ok("segundo imovel nao recebeu nada do primeiro");

// ---- permissoes
assert.equal((await vendas("GET", `instalacoes/${i1.id}`)).s, 403);
assert.equal((await vendas("GET", `instalacoes?cliente=${cA}`)).s, 200);
assert.equal((await sec("GET", `instalacoes/${i1.id}`)).s, 200);
assert.equal((await sec("POST", `${arqBase}/${bk.id}/link`, {})).s, 403);
assert.equal((await sec("POST", `instalacoes/${i1.id}`, { base: 2, ficha: f })).s, 403);
assert.ok(!/preco|custo|valor_total|margem/i.test(JSON.stringify(certo(await tec("GET", `instalacoes/${i1.id}`), "dossie")))); ok("vendas ve so o resumo, secretaria le sem backup, dossie sem preco nem custo");
const [real] = await (await fetch(`${URL_BASE}/rest/v1/instalacoes?codigo=not.like.INS-T*&select=id&limit=1`, { headers: admin })).json();
if (real) { assert.equal((await dir("GET", `instalacoes/${real.id}`)).s, 404); ok("robo nao enxerga instalacao real"); }

// ---- protocolo ausente: o e-mail vai sozinho ao Claude (robo so simula), sem repetir e sem pedir o que o VEOS ja sabe
const pedido = { modelo: `TV 65 TESTE ${marca}`, funcao: "Volume", detalhe: "Liga e desliga, volume nao responde" };
const p1 = certo(await tec("POST", `instalacoes/${i1.id}/solicitacoes`, pedido), "solicitar");
assert.equal(p1.envio, "enviado", JSON.stringify(p1)); assert.equal(p1.simulado, true); assert.equal(p1.destinatario, "claude@veos-teste.invalid"); assert.equal(p1.aviso, null); ok("protocolo ausente: pedido enviado ao Claude na hora (simulado, nada saiu)");
const p2 = certo(await tec("POST", `instalacoes/${i1.id}/solicitacoes`, { ...pedido, modelo: pedido.modelo.toUpperCase() }), "de novo");
assert.equal(p2.id, p1.id); assert.equal(p2.repetido, true);
const juntos = await Promise.all([1, 2].map(() => tec("POST", `instalacoes/${i1.id}/solicitacoes`, { ...pedido, funcao: "Trocar de canal" })));
assert.equal(new Set(juntos.map((x) => certo(x, "juntos").id)).size, 1); ok("mesmo equipamento e funcao reaproveita o pedido aberto, mesmo com dois cliques juntos");
const pend = certo(await tec("GET", "instalacoes/solicitacoes"), "pendentes").solicitacoes;
assert.ok(pend.some((s) => s.id === p1.id && s.instalacao.id === i1.id)); assert.equal((await vendas("GET", "instalacoes/solicitacoes")).s, 403); ok("lista do que falta, de todas as casas");
const resp = `instalacoes/${i1.id}/solicitacoes/${p1.id}`;
assert.equal((await tec("POST", `${resp}/resolver`, { retorno: "x".repeat(2001) })).s, 400);
certo(await tec("POST", `${resp}/resolver`, { retorno: "Usar integracao local da TV" }), "resolver");
assert.equal((await tec("POST", `${resp}/enviar`, {})).s, 409); ok("resposta longa demais e recusada sem cortar; pedido respondido nao e reenviado");
const p3 = certo(await tec("POST", `instalacoes/${i2.id}/solicitacoes`, pedido), "outra casa");
assert.equal(p3.reaproveitado, true); assert.equal(p3.retorno, "Usar integracao local da TV"); assert.equal(p3.envio, "sem_mensagem"); ok("outra casa com o mesmo equipamento recebe a resposta na hora, sem novo e-mail");
certo(await tec("POST", `instalacoes/${i1.id}/solicitacoes/${juntos[0].d.id}/resolver`, { retorno: "Pergunta ao técnico: qual o modelo exato?" }), "pergunta");
assert.ok(!certo(await tec("POST", `instalacoes/${i2.id}/solicitacoes`, { ...pedido, funcao: "Trocar de canal" }), "pergunta nao vale").reaproveitado); ok("pergunta sem resposta nao vira passo a passo de outra casa");

// ---- bancada
const cod = certo(await tec("POST", `instalacoes/${i1.id}/bancada`, {}), "codigo");
assert.ok(cod.url.startsWith("http://127.0.0.1:8764/conectar?codigo="));
const par = certo(await bancada()("POST", "parear", { codigo: cod.codigo, estacao: "BANCADA-TESTE" }), "parear");
assert.equal((await bancada()("POST", "parear", { codigo: cod.codigo, estacao: "OUTRA" })).s, 409); ok("codigo da bancada vale uma vez so");
const b = bancada(par.token);
const dos = certo(await b("GET", "dossie"), "dossie da bancada");
assert.equal(dos.instalacao_id, i1.id); assert.equal(dos.revisao, 2); assert.equal(dos.arquivos.length, 5);
const evid = Buffer.from("evidencia da bancada " + marca);
certo(await enviar(b, "arquivos", "Evidência", "bancada.txt", evid), "arquivo da bancada");
const fb = { ...dos.ficha, etapa: "Pronta para visita" }, k1 = randomUUID();
assert.equal(certo(await b("POST", "dossie", { base: 2, ficha: fb }, k1), "enviar").revisao, 3);
const rep = certo(await b("POST", "dossie", { base: 2, ficha: fb }, k1), "repetir"); assert.equal(rep.revisao, 3); assert.equal(rep.repetido, true); ok("bancada envia a revisao 3 e repetir a transferencia nao duplica");
const conf = certo(await b("POST", "dossie", { base: 2, ficha: { ...fb, notas: "x" } }), "conflito"); assert.equal(conf.conflito, true); assert.equal(conf.atual, 3); assert.equal(conf.ficha_atual.etapa, "Pronta para visita"); ok("conflito devolve as duas revisoes");
d1 = certo(await tec("GET", `instalacoes/${i1.id}`), "final");
assert.equal(d1.bancada[0].revisao_sincronizada, 3); assert.equal(d1.bancada[0].estacao, "BANCADA-TESTE"); assert.equal(d1.revisoes[0].origem, "bancada"); ok("VEOS mostra a revisao sincronizada e a estacao");
certo(await tec("POST", `instalacoes/${i1.id}/bancada/revogar`, {}), "revogar");
assert.equal((await b("GET", "dossie")).s, 401); assert.equal((await bancada("x".repeat(43))("GET", "dossie")).s, 401);
assert.equal((await fetch(`${URL_BASE}/functions/v1/api/bancada/dossie`, { headers: { Authorization: `Bearer ${ANON}`, "X-Bancada": par.token } })).status, 401); ok("acesso encerrado para de funcionar na hora");
// ---- pela conversa: as mesmas ferramentas que a IA do VEOS, a Muse e o Claude usam (MCP), do inicio ao fim
const mcp = criarMcp({ manualDiretor: async () => ({}) });
const falar = async (nome, args) => {
  const r = await mcp.responder({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: nome, arguments: args } },
    async (metodo, rota, corpo) => { const x = await tec(metodo, rota, corpo); if (x.s !== 200) throw new Error(x.d?.erro ?? `HTTP ${x.s}`); return x.d; });
  assert.ok(!r.result?.isError && r.result, `${nome}: ${JSON.stringify(r)}`);
  return JSON.parse(r.result.content[0].text);
};
const casaV = `Casa de campo ${marca}`, pv = await falar("veos_preparar_instalacao", { cliente: `Residencia Alfa TESTE ${marca}`, imovel: casaV, modalidade: "Zigbee local", luzes: "10" });
assert.ok(pv.id && !pv.repetido, JSON.stringify(pv));
assert.equal((await falar("veos_preparar_instalacao", { cliente: cA, imovel: casaV, modalidade: "Zigbee local" })).id, pv.id); ok("pela conversa: prepara a casa pelo nome do cliente e repetir abre a mesma");
const av = await falar("veos_atualizar_instalacao", { instalacao: casaV, etapa: "Pronta para visita", equipamentos: [{ qual: "L01", nome: "Lustre", ambiente: "Sala", teste: "funcionou" }] });
assert.equal(av.revisao, 2); const vv = await falar("veos_instalacao", { instalacao: casaV, equipamento: "lustre" });
assert.equal(vv.equipamentos.length, 1); assert.equal(vv.equipamentos[0].ambiente, "Sala"); assert.equal(vv.etapa, "Pronta para visita"); ok("pela conversa: atualiza o equipamento e o localiza depois");
assert.equal((await falar("veos_instalacao", { instalacao: `Alfa TESTE ${marca}` })).precisa_escolher, true); ok("pela conversa: cliente com varios imoveis pergunta qual, sem chutar");
const xp = `Interfone TESTE ${marca}`, sv = await falar("veos_solicitar_protocolo", { instalacao: casaV, equipamento: xp, funcao: "Abrir portao" });
assert.match(sv.situacao, /enviado ao Claude/); const falta = (await falar("veos_protocolos_pendentes", {})).pendentes.find((x) => x.equipamento === xp);
assert.equal(falta.pedido, sv.id); assert.ok(!JSON.stringify(falta).includes(casaV)); ok("pela conversa: protocolo ausente vai ao Claude e entra na lista do que falta, sem nome da casa");
await falar("veos_responder_protocolo", { pedido: sv.id, passo_a_passo: "1. Ligar o rele TESTE", teste: "Portao abre uma vez", fonte: "https://exemplo.invalid/manual" });
const rv = (await falar("veos_instalacao", { instalacao: casaV })).protocolos_respondidos[0];
assert.match(rv.resposta, /rele TESTE[\s\S]*Fonte:/); assert.ok(!(await falar("veos_protocolos_pendentes", {})).pendentes.some((x) => x.pedido === sv.id)); ok("pela conversa: a resposta do Claude aparece na pasta da casa");
console.log(`\n${n} verificacoes OK`);
