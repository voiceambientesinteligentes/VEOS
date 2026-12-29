// Entrega da casa: a trava do backup, finalizar, o guia do cliente e a planta que se arruma. API simulada, casa inventada (TESTE).
import { api } from "../js/data/api.js";
import { normalizarBackup, PARTES } from "../js/domain/casa_backup.js";
import { fichaNova, itemVazio, MODOS, normalizarFicha } from "../js/domain/instalacao.js";
import { travaDaEntrega } from "../js/domain/entrega_casa.js";
import { telaGuiaDaCasa } from "../js/ui/views/entrega_casa.js";
import { telaInstalacao } from "../js/ui/views/instalacoes.js";
import { painelAceite } from "../js/ui/views/obra.js";
import { ate, rodar } from "./_kit.js";

const caso = location.hash.slice(1).split("?")[0] || "liberada", ID = "11111111-1111-4111-8111-111111111111", CLI = "99999999-9999-4999-8999-999999999999", SHA = "b".repeat(64);
const item = (nome, ambiente, entidade, alexa_nome = nome) => itemVazio({ nome, ambiente, entidade, entidade_nome: nome, alexa_nome, par: "confirmado", situacao: "ok", testado_em: "2026-12-20" });
const itens = [item("Luz da sala", "Sala", "light.sala"), item("Pendente", "Sala", "light.pendente", "Pendente da mesa"), item("Cortina da sala", "Sala", "cover.sala"), item("TV", "Sala", "media_player.tv", "TV da sala"),
  item("Luz da cozinha", "Cozinha", "light.cozinha"), item("Luz da suíte", "Suíte", "light.suite"), item("Abajur", "Suíte", "light.abajur", "Abajur da suíte"), item("Ar da suíte", "Suíte", "climate.suite"),
  item("Luz do quarto", "Quarto", "light.quarto"), item("Luz da varanda", "Varanda", "light.varanda"), item("Luz do hall", "Hall", "light.hall"), item("Fechadura", "Hall", "lock.porta")];
itens[0].alexa_comando = "Alexa, ligue a luz da sala\nAlexa, desligue a luz da sala";
const completo = normalizarBackup({ conta: "casa@exemplo.invalid", senha_onde: "cofre TESTE", feito_em: "2026-12-20", total_alexa: "12", lidas: Object.fromEntries(PARTES.map((p) => [p.id, "2026-12-20"])), partes: {
  rotinas: [{ nome: "Boa noite", gatilho: "Voz", frases: "boa noite", acoes: "Desligar todas as luzes\nFechar Cortina da sala", situacao: "ativa" }, { nome: "Cheguei", gatilho: "Voz", frases: "cheguei", acoes: "Ligar Luz do hall\nLigar Luz da sala", situacao: "ativa" }, { nome: "Fim de tarde", gatilho: "Todos os dias às 18:00", acoes: "Ligar Luz da varanda", situacao: "ativa" }],
  cenas: [{ nome: "Cinema", faz: "Desligar Luz da sala\nLigar Pendente da mesa" }], grupos: [{ nome: "Suíte", dispositivos: "Luz da suíte, Abajur da suíte" }], echos: [{ nome: "Echo da sala", ambiente: "Sala" }] } });
const travada = caso === "sem-backup" || caso === "passos";
let ficha = normalizarFicha({ ...fichaNova({ modo: MODOS[1], itens }), etapa: caso === "feita" ? "Aceita" : "Instalada", ...(travada ? {} : { backup: completo }),
  ...(caso === "feita" ? { entrega: { entregue_em: "2026-12-22", conferidos: { sala: { em: "2026-12-22", por: "Técnico TESTE" } } } } : caso === "guia-foto" ? { entrega: { fundo: SHA } } : {}) }, { plantas: [SHA] }).ficha;
const K = { id: ID, codigo: "INS-T00001", cliente_id: CLI, cliente: { nome: "Família TESTE", codigo: "CLI-T1" }, imovel: { nome: "Apartamento TESTE" }, revisao: 2, modo: MODOS[1], etapa: ficha.etapa };
const gravacoes = [], acoes = [];
let guia = caso === "feita" ? { ativo: true, criado_em: "2026-12-22T12:00:00Z", acessos: 3, ultimo_acesso: "2026-12-23T12:00:00Z" } : null;
Object.assign(api, {
  instalacao: async () => ({ eu: "Técnico TESTE", papel: "direcao", instalacao: K, ficha: structuredClone(ficha), arquivos: [{ id: "a1", tipo: "Planta", nome: "planta-teste.png", sha256: SHA, tamanho: 1000, mime: "image/png", revisao: 1, detalhe: {}, na_nuvem: true, enviado_em: "2026-12-20T12:00:00Z", quem: "Técnico TESTE" }],
    eventos: [], revisoes: [], solicitacoes: [], bancada: [], vizinhas: [], opcoes: { orcamentos: [], pedidos: [], projetos: [] }, orcamento_itens: [], projeto: null, pedido: null, guia, obra: {}, arquivos_cliente: [], pode: { editar: true } }),
  instalacaoSalvar: async (_id, d) => { gravacoes.push(d); ficha = structuredClone(d.ficha); return { revisao: d.base + 1, ficha: d.ficha }; },
  instalacaoAcao: async (_id, a) => { acoes.push(a); if (a.endsWith("/link")) return { url: "../planta/sala-dia.webp" }; guia = { ativo: a !== "guia/desligar", acessos: 0, criado_em: "2026-12-29T12:00:00Z", ultimo_acesso: null }; return { link: "https://exemplo.invalid/guia/#codigo-teste", guia }; },
});

rodar(async (v) => {
  const tem = (...xs) => { for (const x of xs) if (!v.textContent.includes(x)) throw new Error(`falta: ${x}`); };
  const nao = (...xs) => { for (const x of xs) if (v.textContent.includes(x)) throw new Error(`não devia mostrar: ${x}`); };
  const chega = async (certo, oque) => { await ate(certo); if (!certo()) throw new Error(`não chegou: ${oque}`); };
  const botao = (t) => [...v.querySelectorAll("button")].find((b) => b.textContent === t), aba = (t) => [...v.querySelectorAll("[role=tab]")].find((b) => b.textContent === t);
  const abrir = (t) => { const s = [...v.querySelectorAll("summary")].find((x) => x.textContent.startsWith(t)); if (!s.parentElement.open) s.click(); return s.parentElement; };
  if (caso === "aceite") {
    const semBackup = normalizarFicha(fichaNova({ modo: MODOS[1], itens })).ficha;
    v.append(painelAceite({ pedido: { estado: "entregue" }, casas: [{ id: ID, imovel: "Apartamento TESTE", trava: travaDaEntrega(semBackup, []) }] }, "p1", () => {}));
    tem("Apartamento TESTE: o backup da Alexa está incompleto", "Sem ele a entrega não é finalizada");
    if (v.querySelector(".btn-primary").getAttribute("href") !== `#/instalacoes/${ID}?aba=backup`) throw new Error("o botão tem de levar ao backup");
    return;
  }
  if (caso.startsWith("guia")) {
    await telaGuiaDaCasa(v, ID);
    tem("Apartamento TESTE", "“Alexa, ligue a luz da sala”", "Precisa de ajuda?", "Fim de tarde", "por segurança"); nao("Fechadura", "casa@exemplo.invalid", "cofre TESTE", "Família TESTE", "light.sala");
    const comodo = (n) => [...v.querySelectorAll(".gc-comodo")].find((b) => b.textContent === n), frase = (t) => [...v.querySelectorAll(".gc-frase")].find((b) => b.textContent === `“${t}”`);
    comodo("Suíte").click();
    if (!comodo("Suíte").classList.contains("acesa") || !v.querySelector(".gc-sala.aberta h2").textContent.includes("Suíte")) throw new Error("tocar no ambiente acende e mostra as frases dele");
    frase("Alexa, desligue Luz da suíte").click();
    if (comodo("Suíte").classList.contains("acesa")) throw new Error("a frase de desligar tem de apagar");
    v.querySelector(".gc-toda").click(); frase("Alexa, cheguei").click();
    if (!comodo("Hall").classList.contains("acesa") || !comodo("Sala").classList.contains("acesa")) throw new Error("a rotina acende o hall e a sala");
    frase("Alexa, boa noite").click();
    if (v.querySelector(".gc-comodo.acesa")) throw new Error("boa noite apaga a casa toda");
    comodo("Sala").click();
    if (caso === "guia-foto" && !v.querySelector(".gc-planta.com-fundo img")) throw new Error("a planta da casa tem de ser o fundo");
    return;
  }
  await telaInstalacao(v, ID);
  if (caso === "passos") {
    const etapa = v.querySelector("#in-etapa");
    etapa.value = "Aceita"; etapa.dispatchEvent(new Event("change"));
    if (v.querySelector("#in-etapa").value !== "Instalada" || gravacoes.length) throw new Error("sem backup a etapa não muda");
    tem("Falta o backup para finalizar", "Sem ele a entrega não é finalizada");
    aba("Passos").click();
    const m = [...v.querySelectorAll(".in-marca")].find((x) => x.textContent.startsWith("Registrar o aceite")).querySelector("input");
    m.click();
    if (gravacoes.length || aba("Entrega").getAttribute("aria-selected") !== "true") throw new Error("marcar o aceite sem backup leva para a entrega");
    return;
  }
  aba("Entrega").click();
  if (caso === "sem-backup") {
    tem("O backup da Alexa está incompleto", "Sem ele a entrega não é finalizada"); if (botao("Finalizar entrega") || botao("Criar o link")) throw new Error("não pode finalizar nem criar o link");
    abrir("Guia do cliente"); tem("O link sai depois do backup.");
    return;
  }
  if (caso === "liberada") {
    tem("Pronta para finalizar", "Ainda sem conferir: Sala, Cozinha");
    v.querySelector(".in-marca input").click(); tem("1 de 6");
    abrir("Guia do cliente"); tem("Fora do guia, por segurança: Fechadura.");
    botao("Criar o link").click(); await chega(() => v.querySelector("#en-link")?.value.includes("codigo-teste"), "o link do cliente");
    botao("Finalizar entrega").click(); await chega(() => v.textContent.includes("Entrega finalizada"), "a entrega finalizada");
    const f = gravacoes.at(-1).ficha;
    if (f.etapa !== "Aceita" || !f.passos.kit_aceite || !f.entrega.entregue_em) throw new Error("a gravação tem de encerrar a entrega");
    return;
  }
  if (caso === "feita") { tem("Entrega finalizada", "Garantia até 22/12/2027"); abrir("Guia do cliente"); tem("aberto 3 vezes", "Trocar o link", "Desligar o link"); return; }
  if (caso === "roteiro") { abrir("Passo a passo da entrega"); await chega(() => v.textContent.includes("O que fica com o cliente"), "o passo a passo"); tem("Backup dos dois lados"); return; }
  if (caso === "planta") {
    const p = abrir("Planta do guia"); await chega(() => p.querySelector(".gc-comodo"), "a planta");
    const sala = [...p.querySelectorAll(".gc-comodo")].find((b) => b.textContent === "Sala");
    sala.click(); sala.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); sala.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", shiftKey: true, bubbles: true }));
    if (sala.style.left !== "2%") throw new Error(`a seta move 2%: ${sala.style.left}`);
    tem("Não mostrar no guia"); await chega(() => gravacoes.length, "a gravação");
    if (gravacoes[0].ficha.entrega.comodos.find((c) => c.nome === "Sala").x !== 2) throw new Error("a posição tem de ser gravada");
  }
});
