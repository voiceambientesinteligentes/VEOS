// Instalacoes: lista, preparar e a pasta do imovel, com a API simulada (dados TESTE).
import { api } from "../js/data/api.js";
import { normalizarBackup } from "../js/domain/casa_backup.js";
import { fichaNova, itemVazio, MODOS, normalizarFicha, pendencias } from "../js/domain/instalacao.js";
import { painelInstalacoes, telaInstalacao, telaInstalacoes } from "../js/ui/views/instalacoes.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1).split("?")[0] || "lista", ID = "11111111-1111-4111-8111-111111111111", CLI = "99999999-9999-4999-8999-999999999999", SHA = "a".repeat(64);
const deBackup = caso.startsWith("backup"), modo = caso === "alexa" || deBackup ? MODOS[1] : MODOS[0];
const ficha = normalizarFicha(fichaNova({ modo, itens: [
  itemVazio({ nome: "Lustre", ambiente: "Sala", identificador: "L01", modelo: "Lâmpada TESTE", entidade: "light.lustre", planta: SHA, x: "40", y: "55", situacao: "ok", testado_em: "2026-12-20" }),
  itemVazio({ nome: "Arandela", ambiente: "Suíte", identificador: "L02", ...(deBackup ? { alexa_nome: "Arandela da suíte", origem: "Home Assistant", par: "sem_par" } : {}) })],
  ...(deBackup && caso !== "backup-vazio" ? { backup: normalizarBackup({ conta: "casa@exemplo.invalid", feito_em: "2026-12-20", total_alexa: "3", lidas: { rotinas: "2026-12-20" }, partes: { rotinas: [{ nome: "Bom dia", gatilho: "Voz", frases: "bom dia\nacordar", acoes: "Abrir cortina\nLigar luz" }, { nome: "Boa noite" }], echos: [{ nome: "Echo da sala", ambiente: "Sala" }], skills: [{ nome: "Home Assistant" }] } }) } : {}) })).ficha;
const arq = (tipo, nome, extra = {}) => ({ id: crypto.randomUUID(), tipo, nome, sha256: SHA, tamanho: 2_500_000, revisao: 2, detalhe: {}, na_nuvem: true, enviado_em: "2026-12-20T12:00:00Z", quem: "Técnico TESTE", ...extra });
const arquivos = [arq("Planta", "planta-teste.png"), arq("Backup", "backup-teste.tar", { detalhe: { versao: "2026.12", restauracao_testada: true } })];
const solicitacoes = [{ id: "s1", modelo: "TV TESTE", funcao: "volume", estado: "aberta", envio: "rascunho", destinatario: null, quem: "Técnico TESTE" }, { id: "s2", modelo: "Projetor TESTE", funcao: "ligar", estado: "aberta", envio: "falha", destinatario: "claude@exemplo.invalid", erro_envio: "caixa cheia" }, { id: "s3", modelo: "Cortina TESTE", funcao: "abrir", estado: "aberta", envio: "enviado", enviada_em: "2026-12-20T12:00:00Z" }, { id: "s4", modelo: "Lâmpada TESTE", funcao: "cor", estado: "resolvida", retorno: "1. Abra o aplicativo\n2. Escolha a cor" }];
const K = { id: ID, codigo: "INS-T00001", cliente_id: CLI, cliente: { nome: "Família TESTE", codigo: "CLI-T1" }, imovel: { nome: "Casa da praia TESTE", endereco: "Rua TESTE, 10" }, revisao: 2, modo, etapa: "Em bancada" };
const resumo = { ...K, equipamentos: 2, pendencias: pendencias(ficha, { arquivos, solicitacoes }) };
const daFicha = { obra: { acesso: "Portaria 24 h", pessoas: [{ papel: "arquiteto", nome: "Arquiteta TESTE", telefone: "4799" }] }, arquivos_cliente: [{ id: "ac1", tipo: "Projeto elétrico", nome: "eletrico-teste.pdf", tem_arquivo: true, na_casa: false }, { id: "ac2", tipo: "Planta", nome: "ja-esta.png", tem_arquivo: true, na_casa: true }] };
const gravacoes = [], criadas = [], acoes = [];
Object.assign(api, {
  instalacoes: async () => ({ instalacoes: caso === "vazia" || caso === "preparar" ? [] : [resumo, { ...resumo, id: ID.replace(/^1/, "2"), codigo: "INS-T00002", imovel: { nome: "Apartamento TESTE" } }], imoveis_sem_instalacao: [{ id: "im1", nome: "Escritório TESTE" }], pode: { ver: true, editar: true } }),
  instalacaoClientes: async () => ({ clientes: [{ id: CLI, codigo: "CLI-T1", nome: "Família TESTE" }] }),
  instalacaoCriar: async (d) => { criadas.push(d); return { id: ID, codigo: "INS-T00001", repetido: false }; },
  instalacao: async () => ({ ...daFicha, eu: "Técnico TESTE", papel: "direcao", instalacao: K, ficha: structuredClone(ficha), arquivos, eventos: [{ tipo: "criada", texto: "Instalação preparada", quem: "Técnico TESTE", em: "2026-12-20T12:00:00Z" }], revisoes: [{ revisao: 2, resumo: "2 equipamentos", quem: "Técnico TESTE", em: "2026-12-20T12:00:00Z" }], solicitacoes, bancada: [{ id: "b", ativo: true, estacao: "PC TESTE", sincronizado_em: "2026-12-20T12:00:00Z", revisao_sincronizada: 1 }], vizinhas: [{ id: "x", codigo: "INS-T00002", imovel: { nome: "Apartamento TESTE" } }], opcoes: { orcamentos: [], pedidos: [], projetos: [] }, orcamento_itens: [], projeto: null, pedido: null, destinatario_configurado: false, pode: { editar: true, configurar: true } }),
  instalacaoSalvar: async (_id, d) => { gravacoes.push(d); return { revisao: d.base + 1, ficha: d.ficha }; },
  instalacaoAcao: async (_id, a) => (acoes.push(a), a.endsWith("/link") ? { url: "../icons/icone.svg" } : {}),
});
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

rodar(async (v) => {
  const exigir = (...xs) => { for (const x of xs) if (!v.textContent.includes(x)) throw new Error(`falta: ${x}`); };
  const semTexto = (...xs) => { for (const x of xs) if (v.textContent.includes(x)) throw new Error(`não devia mostrar: ${x}`); };
  const botao = (t) => [...v.querySelectorAll("button")].find((b) => b.textContent === t);
  if (caso === "lista") { await telaInstalacoes(v); exigir("Casa da praia TESTE", "Apartamento TESTE", "INS-T00001", "Preparar instalação"); return; }
  if (caso === "vazia") { await telaInstalacoes(v); exigir("Nenhuma instalação ainda"); return; }
  if (caso === "cliente") { v.append(painelInstalacoes({ cliente: { id: CLI, nome: "Família TESTE" } })); await espera(20); exigir("Abrir instalação", "Preparar outro imóvel"); return; }
  if (caso === "preparar") {
    await telaInstalacoes(v);
    botao("Preparar instalação").click();
    exigir("Zigbee local", "Alexa nativa", "Assist local com satélite de voz");
    v.querySelector("#in-cliente").value = "fam"; v.querySelector("#in-cliente").dispatchEvent(new Event("input"));
    await espera(380); botao("Família TESTE · CLI-T1").click(); await espera(30);
    v.querySelector("#in-imovel").value = ""; v.querySelector("#in-imovel").dispatchEvent(new Event("change"));
    v.querySelector("#in-nome").value = "Casa nova TESTE";
    v.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true })); await espera(30);
    if (criadas.length !== 1 || criadas[0].cliente_id !== CLI || criadas[0].imovel_nome !== "Casa nova TESTE") throw new Error(`payload errado ${JSON.stringify(criadas)}`);
    return;
  }
  await telaInstalacao(v, ID);
  const aba = async (t) => { [...v.querySelectorAll("[role=tab]")].find((b) => b.textContent.startsWith(t)).click(); await espera(60); };
  exigir("Casa da praia TESTE", "Família TESTE", "Antes da visita");
  if (caso === "passos") {
    exigir("Portaria 24 h", "Arquiteta TESTE");
    exigir("Bancada", "coordenador Zigbee"); semTexto("conta Amazon do titular", "satélite é compatível");
    v.querySelector(".in-marca input").click(); await espera(800);
    if (gravacoes.length !== 1 || gravacoes[0].base !== 2) throw new Error(`gravações: ${gravacoes.length}`);
    exigir("Salvo · revisão 3");
  } else if (caso === "alexa") {
    exigir("conta Amazon do titular"); semTexto("coordenador Zigbee", "backup final");
    await aba("Levar para a casa"); exigir("integração local confirmada");
  } else if (caso === "equipamento") {
    await aba("Equipamentos"); exigir("Sala", "Suíte", "light.lustre");
    v.querySelector("#in-acha").value = "suite"; v.querySelector("#in-acha").dispatchEvent(new Event("input"));
    if (v.querySelectorAll(".in-item").length !== 1) throw new Error("a busca devia achar um");
    v.querySelector(".in-item").click(); v.querySelector("#it-ent").value = "light.arandela";
    v.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true })); await espera(60);
    if (gravacoes[0]?.ficha.itens[1].entidade !== "light.arandela") throw new Error("não gravou a entidade");
  } else if (caso === "planta") {
    await aba("Planta"); await espera(200);
    if (v.querySelectorAll(".in-ponto").length !== 1) throw new Error("marcador ausente");
    v.querySelector(".in-ponto").click(); exigir("light.lustre", "Funcionou");
  } else if (caso === "casa") {
    await aba("Levar para a casa"); exigir("1 controle", "Baixar kit", "Revisão 1 sincronizada", "O VEOS já está na revisão 2");
  } else if (caso === "suporte") {
    await aba("Suporte"); exigir("E-mail não saiu", "caixa cheia", "Com o Claude", "Tentar de novo", "Escolha a cor", "Apartamento TESTE");
    await aba("Arquivos"); exigir("backup-teste.tar", "Use este", "Da ficha do cliente", "eletrico-teste.pdf"); semTexto("ja-esta.png");
    botao("Usar nesta casa").click(); await espera(60);
    if (!acoes.includes("arquivos-cliente/ac1/usar")) throw new Error("não trouxe o arquivo do cliente");
  } else if (caso === "backup") {
    await aba("Backup"); exigir("Backup incompleto", "Conferir até o fim", "Cadastrar 2 aparelhos", "0 de 1 com par", "2 · conferido em 20/12/2026", "Baixar documento");
    const item = (t) => [...v.querySelectorAll(".in-item")].find((b) => b.textContent.includes(t));
    item("Arandela da suíte").click(); v.querySelector("#bk-entidade").value = "light.arandela"; v.querySelector("#bk-par").value = "confirmado";
    v.querySelector(".in-editor").dispatchEvent(new Event("submit", { cancelable: true })); await espera(80);
    const g = gravacoes.at(-1)?.ficha;
    if (g?.itens[1].entidade !== "light.arandela" || g.itens[1].par !== "confirmado" || !g.backup.usa_alexa) throw new Error("não gravou o par");
    exigir("1 de 1 com par");
    [...v.querySelectorAll("details")].find((d) => d.textContent.startsWith("Echos")).querySelector("input[type=checkbox]").click(); await espera(800);
    if (!gravacoes.at(-1).ficha.backup.lidas.echos) throw new Error("não marcou como conferido");
    item("Bom dia").click(); if (!v.querySelector("#bk-frases").value.includes("acordar")) throw new Error("não abriu a rotina inteira");
  } else if (caso === "backup-vazio") {
    await aba("Backup"); exigir("Backup incompleto", "Anotar o e-mail da conta da Alexa"); semTexto("Bom dia");
  } else if (caso === "backup-troca") {
    await aba("Backup"); botao("Refazer em outra conta").click();
    exigir("Refazer em outra conta", "Conta de hoje: casa@exemplo.invalid", "O backup está incompleto", "2. Echos", 'Refazer a rotina "Bom dia"');
    v.querySelector("#mg-conta").value = "nova@exemplo.invalid"; v.querySelector("#mg-conta").dispatchEvent(new Event("change"));
    v.querySelector(".in-marca input").click(); await espera(800);
    const m = gravacoes.at(-1).ficha.migracao;
    if (m.conta_nova !== "nova@exemplo.invalid" || Object.keys(m.feitos).length !== 1) throw new Error(`troca não gravada ${JSON.stringify(m)}`);
  }
});
