// Instalacoes residenciais: passos por modalidade, validacao da ficha, kit do morador, zip, busca, backup e a conversa (IA/MCP).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { backupRecomendado, controlesDoMorador, dashboardDoKit, diferencas, ETAPAS, fichaNova, itemVazio, kitDeLuzes, localizar, mensagemDeProtocolo, MODOS, motivoSemKit, normalizarFicha, PASSOS, passosDoModo, pendencias, TIPOS_ARQUIVO } from "../../apps/web/js/domain/instalacao.js";
import { criarZip, crc32 } from "../../apps/web/js/domain/zip.js";
import { atualizarInstalacao, prepararInstalacao, protocolosPendentes, responderProtocolo, solicitarProtocolo, verInstalacao } from "../../apps/web/js/domain/instalacao_fluxos.js";
import { criarMcp } from "../../apps/web/js/domain/mcp.js";

const [ZIGBEE, ALEXA, ASSIST] = MODOS;
const ID = "11111111-1111-4111-8111-111111111111";
const ids = (modo) => passosDoModo(modo).map((p) => p.id);

test("cada modalidade mostra só as etapas que valem para ela", () => {
  assert.ok(!ids(ALEXA).some((i) => /^(zb_|voz_|kit_host|kit_painel|kit_backup|demo_internet)/.test(i)));
  assert.ok(ids(ALEXA).includes("amz_conta") && ids(ALEXA).includes("amz_local"));
  assert.ok(!ids(ZIGBEE).some((i) => /^amz_|voz_satelite|voz_assist/.test(i)));
  assert.ok(ids(ASSIST).includes("voz_satelite") && ids(ASSIST).includes("zb_parear") && !ids(ASSIST).some((i) => i.startsWith("amz_")));
  for (const p of PASSOS) assert.ok(p.modos.length && p.protocolo && p.texto, p.id);
});

test("a bancada usa as mesmas listas do VEOS", () => {
  const e = JSON.parse(readFileSync("docs/entrega-painel-residencial/sistema/etapas.json", "utf8"));
  assert.deepEqual([e.modos, e.etapas, e.tipos], [MODOS, ETAPAS, TIPOS_ARQUIVO]);
  for (const m of MODOS) assert.deepEqual(e.passos[m].map((p) => p.id), ids(m), m);
});

test("dez luzes prontas, com etiqueta e sem repetir identidade", () => {
  const k = kitDeLuzes(10);
  assert.deepEqual([k.length, k[0].identificador, k[9].identificador, new Set(k.map((i) => i.uid)).size], [10, "L01", "L10", 10]);
  assert.deepEqual(normalizarFicha(fichaNova({ modo: ZIGBEE, itens: k })).erros, []);
});

test("ficha: recusa entidade repetida, entidade mal escrita, posição fora da planta e planta de outra casa", () => {
  const sha = "a".repeat(64), i = (x) => itemVazio({ nome: "Luz", ambiente: "Sala", ...x });
  const erros = (...itens) => normalizarFicha(fichaNova({ modo: ZIGBEE, itens }), { plantas: [sha] }).erros.join(" ");
  assert.match(erros(i({ entidade: "light.a" }), i({ entidade: "light.a" })), /já está em/);
  assert.match(erros(i({ entidade: "sala" })), /não serve/);
  assert.equal(erros(i({ entidade: "light.a", canal: "L1" }), i({ entidade: "light.a", canal: "L2" })), "", "duas teclas do mesmo interruptor");
  assert.match(erros(i({ entidade: "light.a", canal: "L1" }), i({ entidade: "light.a", canal: "l1" })), /já está em/);
  assert.equal(erros(i({ entidade: "lock.porta" }), i({ entidade: "script.cinema" })), "", "o backup precisa de qualquer entidade da central");
  assert.match(erros(i({ planta: sha, x: "120", y: "10" })), /0 a 100/);
  assert.match(erros(i({ planta: "b".repeat(64), x: "10", y: "10" })), /não está nesta instalação/);
  assert.equal(erros(i({ planta: sha, x: "33.333", y: "10" })), "");
  assert.match(normalizarFicha({ modo: "Outra" }).erros.join(" "), /modalidade/);
});

test("o painel do morador recebe só nome, ambiente e entidade", () => {
  const f = fichaNova({ modo: ZIGBEE, orcamento: "ORC SECRETO", rede: "REDE SECRETA", notas: "NOTA SECRETA", itens: [itemVazio({ nome: "Lustre", ambiente: "Sala", entidade: "light.lustre", modelo: "MODELO X", orc_item: "item 3" }), itemVazio({ nome: "Sem central", ambiente: "Sala" })] });
  assert.deepEqual(controlesDoMorador(f), [{ nome: "Lustre", ambiente: "Sala", entidade: "light.lustre" }]);
  const texto = JSON.stringify(dashboardDoKit("Casa", f));
  for (const x of ["SECRET", "MODELO X", "item 3", "Sem central"]) assert.ok(!texto.includes(x), x);
});

test("o painel do morador nunca recebe portão, fechadura ou script, nem a mesma entidade duas vezes", () => {
  const i = (nome, entidade, canal = "") => itemVazio({ nome, ambiente: "Sala", entidade, canal });
  const f = fichaNova({ modo: ZIGBEE, itens: [i("Luz", "light.a", "L1"), i("Luz 2", "light.a", "L2"), i("Porta", "lock.porta"), i("Cinema", "script.cinema"), i("Alarme", "alarm_control_panel.casa")] });
  assert.deepEqual(controlesDoMorador(f).map((c) => c.nome), ["Luz"]);
});

test("Alexa nativa só entra no painel com integração local confirmada", () => {
  const f = fichaNova({ modo: ALEXA, itens: [itemVazio({ nome: "Echo", ambiente: "Sala", entidade: "light.a" })] });
  assert.equal(controlesDoMorador(f).length, 0);
  assert.match(motivoSemKit(f), /aplicativo Alexa/);
  f.itens[0].local = true;
  assert.equal(controlesDoMorador(f).length, 1);
  assert.equal(motivoSemKit(f), null);
});

test("pendências: planta, ambiente, falha e o backup da casa depois de instalada", () => {
  const falta = (modo, etapa) => pendencias(fichaNova({ modo, etapa, itens: [itemVazio({ nome: "L", ambiente: "Definir ambiente", situacao: "falha" })] })).lista.join("; ");
  assert.match(falta(ZIGBEE, "Instalada"), /ambiente.*planta.*falha.*backup/);
  assert.match(falta(ALEXA, "Instalada"), /backup da casa/);
  assert.ok(!/backup/.test(falta(ALEXA, "Em bancada")) && !/backup/.test(falta(ZIGBEE, "Em bancada")));
});

test("localizar sem acento e por etiqueta; backup testado vem antes do mais novo", () => {
  const f = fichaNova({ itens: [itemVazio({ nome: "Lustre", ambiente: "Sala de estar", identificador: "L03" }), itemVazio({ nome: "Arandela", ambiente: "Suíte" })] });
  assert.equal(localizar(f, "arandela suite")[0].numero, 2);
  assert.equal(localizar(f, "L03")[0].nome, "Lustre");
  assert.equal(localizar(f, "").length, 0);
  const b = (nome, enviado_em, detalhe = {}, na_nuvem = true) => ({ tipo: "Backup", nome, enviado_em, detalhe, na_nuvem });
  assert.equal(backupRecomendado([b("novo", "2026-12-20"), b("testado", "2026-12-01", { restauracao_testada: true }), b("velho", "2026-11-01")]).nome, "testado");
  assert.equal(backupRecomendado([b("arquivado", "2026-12-20", { arquivado: true }), b("bancada", "2026-12-21", {}, false), b("nuvem", "2026-12-01")]).nome, "nuvem");
  assert.equal(backupRecomendado([]), null);
});

test("diferenças em português para o conflito entre escritório e VEOS", () => {
  const a = fichaNova({ modo: ZIGBEE, itens: [itemVazio({ nome: "A", ambiente: "Sala" })] }), b = structuredClone(a);
  assert.deepEqual(diferencas(a, b), []);
  b.etapa = "Em bancada"; b.itens[0].entidade = "light.a"; b.itens.push(itemVazio({ nome: "B", ambiente: "Sala" }));
  assert.deepEqual(diferencas(a, b), ["etapa: Planejada → Em bancada", "+ B", "A alterado"]);
});

test("zip: nomes com acento, conteúdo e CRC conferem", () => {
  const z = Buffer.from(criarZip([{ nome: "instalação.txt", dados: "olá" }, { nome: "b.bin", dados: new Uint8Array([1, 2, 3]) }]));
  const lidos = {};
  for (let o = 0; z.readUInt32LE(o) === 0x04034b50;) {
    const metodo = z.readUInt16LE(o + 8), crc = z.readUInt32LE(o + 14), tam = z.readUInt32LE(o + 18), n = z.readUInt16LE(o + 26), nome = z.subarray(o + 30, o + 30 + n).toString("utf8"), bruto = z.subarray(o + 30 + n, o + 30 + n + tam);
    const dados = metodo ? inflateRawSync(bruto) : bruto;
    assert.equal(crc32(dados), crc); lidos[nome] = dados; o += 30 + n + tam;
  }
  assert.equal(lidos["instalação.txt"].toString("utf8"), "olá");
  assert.deepEqual([...lidos["b.bin"]], [1, 2, 3]);
  assert.equal(z.readUInt16LE(z.length - 22 + 10), 2);
});

test("pedido de protocolo: vai com a marca que o Claude lê, o número do pedido e sem nome de casa ou e-mail", () => {
  const m = mensagemDeProtocolo({ id: "ped-1", referencia: "INS-00001", imovel: "Casa da Ana", modo: ZIGBEE, modelo: "TV X", funcao: "volume", detalhe: "" });
  assert.equal(m.assunto, "VEOS-FUNCAO-NOVA PROTOCOLO INS-00001: TV X · volume");
  assert.ok(m.corpo.startsWith("VEOS-FUNCAO-NOVA PROTOCOLO INS-00001 (pedido ped-1)"));
  assert.match(m.corpo, /ainda sem teste/);
  assert.match(m.corpo, /Nunca inventar/);
  assert.ok(!m.corpo.includes("Ana"));
  assert.ok(!/@/.test(m.corpo));
});

// ---- pela conversa
const ficha = () => fichaNova({ modo: ZIGBEE, itens: [itemVazio({ nome: "Lustre", ambiente: "Sala", identificador: "L01", entidade: "light.lustre" })] });
const falsa = (instalacoes, extra = {}) => {
  const chamadas = [];
  const chamar = async (m, rota, corpo) => {
    chamadas.push([m, rota, corpo]);
    if (extra[`${m} ${rota.split("?")[0]}`]) return extra[`${m} ${rota.split("?")[0]}`](corpo);
    if (rota.startsWith("instalacoes?")) return { instalacoes };
    if (m === "GET") return { instalacao: { id: ID, codigo: "INS-00001", revisao: 3, cliente: { nome: "Ana" }, imovel: { nome: "Praia" } }, ficha: ficha(), arquivos: [], solicitacoes: [], bancada: [], pendencias: { lista: [], feitos: 0, total: 15 } };
    return { revisao: 4 };
  };
  return { chamar, chamadas };
};
const uma = [{ id: ID, codigo: "INS-00001", cliente: { nome: "Ana" }, imovel: { nome: "Praia" } }];

test("conversa: nome ambíguo devolve opções e nunca grava", async () => {
  const f = falsa([...uma, { id: ID.replace("1", "2"), codigo: "INS-00002", cliente: { nome: "Ana" }, imovel: { nome: "Campo" } }]);
  assert.equal((await atualizarInstalacao({ instalacao: "ana", etapa: "Instalada" }, f.chamar)).precisa_escolher, true);
  assert.ok(!f.chamadas.some(([m]) => m === "POST"));
  assert.equal((await verInstalacao({ instalacao: "praia" }, f.chamar)).codigo, "INS-00001", "nome exato do imóvel desempata");
  assert.equal((await verInstalacao({ instalacao: "zz" }, falsa([]).chamar)).nao_encontrada, true);
});

test("conversa: atualiza só o que foi dito, com a revisão de base", async () => {
  const f = falsa(uma), r = await atualizarInstalacao({ instalacao: "praia", etapa: "Em bancada", equipamentos: [{ qual: "l01", teste: "funcionou" }, { qual: "não existe", modelo: "x" }] }, f.chamar);
  const corpo = f.chamadas.at(-1)[2];
  assert.deepEqual([corpo.base, corpo.ficha.etapa, corpo.ficha.itens.length, corpo.ficha.itens[0].situacao, corpo.ficha.itens[0].entidade], [3, "Em bancada", 1, "ok", "light.lustre"]);
  assert.deepEqual(r.nao_encontrados, ["não existe"]);
  const g = falsa(uma);
  assert.equal((await atualizarInstalacao({ instalacao: "praia" }, g.chamar)).nada_mudou, true);
  assert.ok(!g.chamadas.some(([m]) => m === "POST"));
  await assert.rejects(atualizarInstalacao({ instalacao: "praia", etapa: "Pronto" }, g.chamar), /etapa/);
});

test("conversa: preparar pergunta a modalidade e o cliente quando há dúvida", async () => {
  const clientes = (n) => ({ "GET instalacoes/clientes": () => ({ clientes: [{ id: ID, nome: "Ana", codigo: "CLI-1" }, { id: "x", nome: "Ana Paula", codigo: "CLI-2" }].slice(0, n) }), "POST instalacoes": () => ({ id: ID, codigo: "INS-1", repetido: false }) });
  const f = falsa([], clientes(2));
  assert.deepEqual((await prepararInstalacao({ cliente: "ana", imovel: "Casa" }, f.chamar)).opcoes, MODOS);
  await prepararInstalacao({ cliente: "ana", imovel: "Casa", modalidade: ZIGBEE, luzes: 10 }, f.chamar);
  assert.deepEqual([f.chamadas.at(-1)[2].cliente_id, f.chamadas.at(-1)[2].luzes], [ID, 10], "nome exato desempata");
  assert.equal((await prepararInstalacao({ cliente: "an", imovel: "Casa", modalidade: ZIGBEE }, falsa([], clientes(2)).chamar)).precisa_escolher, true);
  assert.equal((await prepararInstalacao({ cliente: "zz", imovel: "Casa", modalidade: ZIGBEE }, falsa([], clientes(0)).chamar)).nao_encontrado, true);
});

test("conversa: pedir protocolo manda ao Claude, reaproveita o que já existe e avisa se o e-mail não saiu", async () => {
  const pedir = async (resposta) => solicitarProtocolo({ instalacao: "praia", equipamento: "TV", funcao: "volume" }, falsa(uma, { [`POST instalacoes/${ID}/solicitacoes`]: () => ({ id: "s", ...resposta }) }).chamar);
  assert.match((await pedir({ envio: "enviado" })).situacao, /enviado ao Claude/);
  assert.match((await pedir({ envio: "enviado", repetido: true })).situacao, /Já estava pedido/);
  assert.equal((await pedir({ reaproveitado: true, retorno: "1. Ligue" })).passo_a_passo, "1. Ligue");
  const f = await pedir({ envio: "rascunho", aviso: "o e-mail do VEOS não está conectado (Integrações)" });
  assert.match(f.situacao, /não saiu/);
  assert.match(f.aviso, /não está conectado/);
});

test("Claude: lista o que falta sem nome de casa e só responde com fonte, ou devolve pergunta", async () => {
  const P = "0b5e8f1a-1111-4222-8333-444455556666", rota = `POST instalacoes/${ID}/solicitacoes/${P}/resolver`;
  const f = falsa([], { "GET instalacoes/solicitacoes": () => ({ solicitacoes: [{ id: P, modelo: "TV", funcao: "volume", detalhe: null, criado_em: "2026-12-24", envio: "enviado", instalacao: { id: ID, codigo: "INS-1", modo: ZIGBEE, imovel: { nome: "Casa da Ana" } } }] }), [rota]: () => ({ ok: true }) });
  const l = await protocolosPendentes(f.chamar);
  assert.equal(l.total, 1);
  assert.ok(!JSON.stringify(l).includes("Ana"));
  await assert.rejects(responderProtocolo({ pedido: P, passo_a_passo: "1. x", teste: "y" }, f.chamar), /fonte/);
  await assert.rejects(responderProtocolo({ pedido: "outro", pergunta: "Qual o modelo?" }, f.chamar), /não encontrado/);
  await responderProtocolo({ pedido: P, passo_a_passo: "1. x", teste: "y", fonte: "https://exemplo.invalid" }, f.chamar);
  assert.equal(f.chamadas.at(-1)[2].retorno, "1. x\n\nTeste: y\nFonte: https://exemplo.invalid");
  await responderProtocolo({ pedido: P, pergunta: "Qual o modelo?" }, f.chamar);
  assert.equal(f.chamadas.at(-1)[2].retorno, "Pergunta ao técnico: Qual o modelo?");
});

test("MCP: consulta só lê instalações; completo prepara e atualiza", () => {
  const nomes = (escopo) => criarMcp({ manualDiretor: () => ({}), escopo }).FERRAMENTAS.map((f) => f.name);
  const c = nomes("consulta"), t = nomes("completo");
  assert.ok(c.includes("veos_instalacoes") && c.includes("veos_instalacao") && c.includes("veos_protocolos_pendentes"));
  for (const n of ["veos_preparar_instalacao", "veos_atualizar_instalacao", "veos_solicitar_protocolo", "veos_responder_protocolo"]) assert.ok(t.includes(n) && !c.includes(n), n);
});

test("rede cabeada entra em todas as modalidades e o guia do morador não vaza dado técnico", async () => {
  const { guiaDoMorador } = await import("../../apps/web/js/domain/entrega_casa.js");
  for (const m of MODOS) assert.ok(passosDoModo(m).some((p) => p.id === "rede_pontos") && passosDoModo(m).some((p) => p.id === "entrega_guia"));
  const f = fichaNova({ modo: ALEXA, orcamento: "ORC SECRETO", rede: "REDE SECRETA", notas: "NOTA SECRETA", itens: [itemVazio({ nome: "Luz da sala", ambiente: "Sala", entidade: "light.sala", alexa_nome: "Luz da sala" }), itemVazio({ nome: "Sem ambiente", ambiente: "Definir ambiente" })] });
  const g = guiaDoMorador("Casa Ana", f);
  assert.match(g, /## Sala/); assert.match(g, /Alexa, ligue Luz da sala/); assert.doesNotMatch(g, /SECRETO|SECRETA|Sem ambiente/);
  assert.doesNotMatch(guiaDoMorador("Casa", { ...f, modo: ZIGBEE, itens: f.itens.map((i) => ({ ...i, alexa_nome: "" })) }), /Alexa,/);
  assert.match(pendencias(fichaNova({ modo: ZIGBEE }), {}).lista.join(" "), /rede cabeada/);
});

test("par Alexa × central: confirmado exige os dois lados, vira pendência, é achado pelo nome da Alexa e atualizado pela conversa", async () => {
  const i = (x) => itemVazio({ nome: "Luz", ambiente: "Sala", ...x });
  const { ficha, erros } = normalizarFicha(fichaNova({ modo: ALEXA, itens: [
    i({ nome: "Lustre", alexa_nome: "Lustre da Sala Fictícia", entidade: "light.lustre", par: "confirmado", canal: "L2", origem: "Tuya" }), i({ nome: "Abajur", alexa_nome: "Abajur Esquerdo", par: "confirmado" }), i({ nome: "Fita", par: "sem_par" }), i({ nome: "Sem Alexa", par: "qualquer" })] }));
  assert.deepEqual(erros, []);
  assert.deepEqual(ficha.itens.map((x) => x.par), ["confirmado", "provavel", "sem_par", ""]);
  assert.ok(pendencias(ficha).lista.some((l) => l.startsWith("confirmar 2 equipamentos da Alexa na central")));
  assert.ok(!pendencias(normalizarFicha(fichaNova({ modo: ALEXA, itens: [i({})] })).ficha).lista.some((l) => /Alexa na central/.test(l)), "casa sem par anotado não ganha pendência");
  assert.deepEqual(localizar(ficha, "sala ficticia L2").map((x) => x.nome), ["Lustre"]);
  let gravado = null;
  const chamar = async (m, r, c) => (m === "GET" ? (r.includes("?busca=") ? { instalacoes: [{ id: ID, imovel: { nome: "Casa" }, cliente: {} }] } : { instalacao: { id: ID, revisao: 3 }, ficha: structuredClone(ficha) }) : ((gravado = c), { revisao: 4 }));
  const r = await atualizarInstalacao({ instalacao: "Casa", equipamentos: [{ qual: "Abajur", entidade: "light.abajur", par: "confirmado", comando: "ligue o abajur" }, { qual: "Fita", par: "confirmado" }] }, chamar);
  assert.deepEqual(gravado.ficha.itens.slice(1, 3).map((x) => [x.par, x.entidade, x.alexa_comando]), [["confirmado", "light.abajur", "ligue o abajur"], ["provavel", "", ""]]);
  assert.ok(r.feito.some((f) => /Fita: par provável \(para confirmar/.test(f)));
});
