// Backup da casa: completo so com os dois lados lidos e pares fechados, roteiro de troca de conta, documento sem segredo e a conversa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ajustarPar, backupVazio, concluirMigracao, documentoDoBackup, idadeDoBackup, juntarParte, normalizarBackup, normalizarMigracao, PARTES, roteiroDeMigracao, situacaoDoBackup } from "../../apps/web/js/domain/casa_backup.js";
import { diferencas, fichaNova, itemVazio, manterOQueNaoVeio, MODOS, normalizarFicha } from "../../apps/web/js/domain/instalacao.js";
import { guardarBackup, migrarConta, verBackup } from "../../apps/web/js/domain/backup_fluxos.js";
import { criarMcp } from "../../apps/web/js/domain/mcp.js";

const [ZIGBEE, ALEXA] = MODOS, ID = "11111111-1111-4111-8111-111111111111", TODAS = Object.fromEntries(PARTES.map((p) => [p.id, "2026-12-25"]));
const aparelho = (x) => itemVazio({ nome: x.alexa_nome, ambiente: "Sala", ...x });
const completa = () => fichaNova({ modo: ALEXA, itens: [aparelho({ alexa_nome: "Lustre", entidade: "light.lustre", entidade_nome: "Lustre Sala", par: "confirmado" }), aparelho({ alexa_nome: "Cortina", origem: "Smart Life", origem_nome: "Curtain 1", par: "fora" })],
  backup: normalizarBackup({ conta: "casa@exemplo.invalid", senha_onde: "cofre", total_alexa: "2", feito_em: "2026-12-25", lidas: TODAS, partes: { rotinas: [{ nome: "Bom dia", frases: ["bom dia", "acordar"], acoes: "Abrir cortina" }], echos: [{ nome: "Echo Sala" }], skills: [{ nome: "Home Assistant", conta: "login@exemplo.invalid" }], grupos: [{ nome: "Sala" }], central: [{ nome: "Cinema", tipo: "cena" }] } }) });

test("completo só quando tudo foi lido, contado e cada aparelho tem par", () => {
  assert.equal(situacaoDoBackup(fichaNova({ modo: ALEXA })).estado, "sem");
  const f = completa();
  assert.deepEqual([situacaoDoBackup(f).estado, situacaoDoBackup(f).faltas], ["completo", []]);
  const muda = (fn) => { const g = structuredClone(f); fn(g); return situacaoDoBackup(g); };
  assert.match(muda((g) => { delete g.backup.lidas.cenas; }).faltas.join(), /até o fim: cenas/);
  assert.match(muda((g) => { g.backup.total_alexa = "5"; }).faltas.join(), /3 aparelhos que estão na Alexa/);
  assert.match(muda((g) => { g.itens[0].par = "provavel"; }).faltas.join(), /par de 1 aparelho /);
  assert.match(muda((g) => { g.backup.senha_onde = ""; }).faltas.join(), /senha está guardada/);
  assert.match(muda((g) => { g.backup.central = "Home Assistant"; }).faltas.join(), /arquivo de backup da central/);
  const g = structuredClone(f); g.backup.central = "Home Assistant";
  assert.equal(situacaoDoBackup(g, [{ tipo: "Backup", detalhe: {} }]).estado, "completo");
  assert.equal(situacaoDoBackup(g, [{ tipo: "Backup", detalhe: { arquivado: true } }]).estado, "incompleto");
});

test("casa só com central própria não cobra nada da Alexa", () => {
  const s = situacaoDoBackup(fichaNova({ modo: ZIGBEE, backup: normalizarBackup({ lidas: { central: "2026-12-25" } }) }), [{ tipo: "Backup", detalhe: {} }]);
  assert.deepEqual([s.estado, s.usa_alexa, s.partes.length], ["completo", false, 1]);
});

test("par: confirmado e fora exigem os dois lados", () => {
  assert.equal(ajustarPar({ par: "confirmado", alexa_nome: "Luz", entidade: "light.a" }), "confirmado");
  assert.equal(ajustarPar({ par: "confirmado", alexa_nome: "Luz", entidade: "" }), "provavel");
  assert.equal(ajustarPar({ par: "confirmado", alexa_nome: "", entidade: "light.a" }), "provavel");
  assert.equal(ajustarPar({ par: "fora", origem: "Smart Life", origem_nome: "" }), "sem_par");
  assert.equal(ajustarPar({ par: "fora", origem: "Smart Life", origem_nome: "Curtain" }), "fora");
});

test("normaliza: corta, aceita data brasileira, junta listas e descarta linha sem nome e chave estranha", () => {
  const b = normalizarBackup({ feito_em: "25/12/2026", central_backup_em: "ontem", total_alexa: "cerca de 250", senha: "SEGREDO", partes: { rotinas: [{ nome: "A", frases: ["x", "y"], uid: "abcdef123456" }, { frases: "sem nome" }], estranha: [{ nome: "z" }] }, lidas: { rotinas: "2026-12-25", outra: "2026-12-25" } });
  assert.deepEqual([b.feito_em, b.central_backup_em, b.total_alexa, b.partes.rotinas.length, b.partes.rotinas[0].frases, b.partes.rotinas[0].uid], ["2026-12-25", "", "250", 1, "x\ny", "abcdef123456"]);
  assert.ok(!JSON.stringify(b).includes("SEGREDO") && !b.partes.estranha && !b.lidas.outra);
  assert.equal(normalizarFicha(fichaNova({ modo: ALEXA, backup: backupVazio() })).ficha.backup, undefined, "backup vazio não ocupa a ficha");
  assert.equal(normalizarMigracao({ feitos: { "nome:abc123": { em: "2026-12-25", por: "x" }, "<script>": {} } }).feitos["<script>"], undefined);
});

test("juntar: mesmo nome atualiza, nome novo entra e nada some", () => {
  const a = juntarParte([], [{ nome: "Bom dia", frases: "bom dia" }, "Boa noite"], "rotinas").linhas, r = juntarParte(a, [{ nome: "bom DIA", acoes: "Abrir", frases: "" }, { nome: "Cinema" }], "rotinas");
  assert.deepEqual(r.linhas.map((l) => [l.nome, l.frases, l.acoes]), [["Bom dia", "bom dia", "Abrir"], ["Boa noite", "", ""], ["Cinema", "", ""]]);
  assert.equal(juntarParte(r.linhas, [{ nome: "Cinema" }], "rotinas").mudou, 0);
  assert.throws(() => juntarParte([], [], "xyz"), /desconhecida/);
});

test("versão antiga da tela ou da bancada não apaga o backup, a ferramenta usada nem o par", () => {
  const f = { ...completa(), plataforma: "Home Assistant", automacao: "Luzes" }, velha = { modo: f.modo, etapa: "Instalada", passos: {}, orcamento: "", rede: "nova", notas: "", responsavel: "", itens: f.itens.map(({ uid, nome, ambiente }) => ({ uid, nome, ambiente })) };
  const n = normalizarFicha(manterOQueNaoVeio(f, velha)).ficha;
  assert.deepEqual([n.plataforma, n.automacao, n.rede, n.etapa, n.backup.conta, n.itens[0].entidade, n.itens[1].origem_nome], ["Home Assistant", "Luzes", "nova", "Instalada", "casa@exemplo.invalid", "light.lustre", "Curtain 1"]);
  assert.equal(normalizarFicha(manterOQueNaoVeio({ ...f, migracao: { conta_nova: "x", feitos: {} } }, { ...velha, migracao: null })).ficha.migracao, undefined, "null apaga de propósito");
  assert.deepEqual(diferencas(f, { ...structuredClone(f), backup: { ...f.backup, conta: "outra" } }), ["backup da casa alterado"]);
});

test("roteiro: ordem certa, ids estáveis, marca o que foi feito e conclui guardando a conta antiga", () => {
  const f = completa(), r = roteiroDeMigracao(f);
  assert.deepEqual(r.fases.map((x) => x.id), ["conta", "echos", "skills", "descoberta", "nomes", "grupos", "rotinas", "conferir"]);
  assert.match(r.fases.find((x) => x.id === "nomes").passos[0].texto, /Renomear "Lustre Sala" para "Lustre"/);
  assert.match(r.fases.find((x) => x.id === "rotinas").passos[0].detalhe, /bom dia/);
  f.migracao = { conta_nova: "nova@exemplo.invalid", feitos: { [r.fases[1].passos[0].id]: { em: "2026-12-25" } } };
  assert.equal(roteiroDeMigracao(f).feitos, 1);
  assert.deepEqual(roteiroDeMigracao(normalizarFicha(f).ficha).fases[1].passos[0], { ...r.fases[1].passos[0], feito: true }, "o id sobrevive à gravação");
  const g = concluirMigracao(f, "2026-12-26");
  assert.deepEqual([g.backup.conta, g.backup.contas_anteriores, g.migracao], ["nova@exemplo.invalid", [{ conta: "casa@exemplo.invalid", ate: "2026-12-26" }], null]);
  assert.throws(() => concluirMigracao(completa(), "2026-12-26"), /conta nova/);
});

test("documento: traz a tabela cruzada, avisa o que falta e escapa o texto", () => {
  const f = completa(); f.itens[0].alexa_nome = "<b>Lustre</b>"; f.itens[0].par = "provavel";
  const d = documentoDoBackup({ titulo: "Casa", cliente: "Ana", ficha: f, hoje: "2026-12-25" });
  assert.ok(d.includes("&lt;b&gt;Lustre") && !d.includes("<b>Lustre"));
  assert.ok(d.includes("Backup incompleto") && d.includes("light.lustre") && d.includes("Só no aplicativo de origem") && d.includes("Bom dia"));
  assert.equal(idadeDoBackup(f, "2027-01-04"), 10);
});

// ---- conversa
const falsa = (f, arquivos = []) => {
  let atual = f, revisao = 2;
  const gravadas = [];
  const chamar = async (m, rota, corpo) => {
    if (m === "GET" && rota.startsWith("instalacoes?")) return { instalacoes: [{ id: ID, codigo: "INS-00001", cliente: { nome: "Ana" }, imovel: { nome: "Praia" } }] };
    if (m === "GET") return { eu: "Ana", instalacao: { id: ID, codigo: "INS-00001", revisao, cliente: { nome: "Ana" }, imovel: { nome: "Praia" } }, ficha: structuredClone(atual), arquivos };
    assert.equal(corpo.base, revisao);
    const { ficha, erros } = normalizarFicha(corpo.ficha);
    if (erros.length) throw new Error(erros.join(" "));
    atual = ficha; gravadas.push(ficha); return { revisao: ++revisao };
  };
  return { chamar, gravadas, atual: () => atual };
};

test("conversa: guarda aos poucos, cruza por nome e tecla e diz o que falta", async () => {
  const x = falsa(fichaNova({ modo: ALEXA, itens: [itemVazio({ nome: "Lustre", ambiente: "Sala", alexa_nome: "Lustre" })] }));
  const r = await guardarBackup({ instalacao: "praia", conta_alexa: "casa@exemplo.invalid", total_de_aparelhos_na_alexa: "3", rotinas: [{ nome: "Bom dia", frases: "bom dia" }], conferidas: ["rotinas"],
    aparelhos: [{ na_alexa: "Lustre", entidade: "light.lustre", par: "confirmado" }, { na_alexa: "Arandela", canal: "L1", entidade: "light.dupla", par: "confirmado" }, { na_alexa: "Arandela", canal: "L2", entidade: "light.dupla", par: "provavel" }, { na_alexa: "Portão", entidade: "light.lustre", par: "confirmado" }] }, x.chamar);
  const f = x.atual();
  assert.deepEqual(f.itens.map((i) => [i.alexa_nome, i.canal, i.entidade, i.par]), [["Lustre", "", "light.lustre", "confirmado"], ["Arandela", "L1", "light.dupla", "confirmado"], ["Arandela", "L2", "light.dupla", "provavel"], ["Portão", "", "", "provavel"]]);
  assert.ok(r.avisos.some((a) => /Portão.*já está em Lustre/.test(a)));
  assert.equal(r.situacao, "incompleto");
  assert.ok(f.backup.usa_alexa && f.backup.feito_em && f.backup.lidas.rotinas);
  const igual = await guardarBackup({ instalacao: "praia", rotinas: [{ nome: "Bom dia" }] }, x.chamar);
  assert.equal(igual.nada_mudou, true);
  assert.equal(x.gravadas.length, 1, "nada mudou, nada gravado");
  assert.equal((await verBackup({ instalacao: "praia", parte: "sem_par" }, x.chamar)).total, 2);
  assert.equal((await verBackup({ instalacao: "praia", parte: "rotinas" }, x.chamar)).linhas[0].frases, "bom dia");
  assert.equal((await verBackup({ instalacao: "praia" }, x.chamar)).conta_alexa, "casa@exemplo.invalid");
});

test("conversa: trocar de conta marca passos, não conclui pela metade e guarda a conta antiga", async () => {
  assert.equal((await migrarConta({ instalacao: "praia" }, falsa(fichaNova({ modo: ALEXA })).chamar)).sem_backup, true);
  const x = falsa(completa()), r = await migrarConta({ instalacao: "praia", conta_nova: "nova@exemplo.invalid" }, x.chamar);
  assert.equal(r.fases[0].fase, "conta");
  assert.equal((await migrarConta({ instalacao: "praia", concluir: true }, x.chamar)).nao_concluida, true);
  const todos = roteiroDeMigracao(x.atual()).fases.flatMap((f) => f.passos.map((p) => p.id));
  await migrarConta({ instalacao: "praia", feitos: [...todos, "inventado"] }, x.chamar);
  assert.equal(Object.keys(x.atual().migracao.feitos).length, todos.length);
  assert.equal((await migrarConta({ instalacao: "praia", concluir: true }, x.chamar)).concluida, true);
  assert.deepEqual([x.atual().backup.conta, x.atual().migracao], ["nova@exemplo.invalid", undefined]);
});

test("MCP: as ferramentas do backup existem e as de escrita somem no modo leitura", () => {
  const nomes = (escopo) => criarMcp({ manualDiretor: () => ({}), escopo }).FERRAMENTAS.map((t) => t.name), tudo = nomes("completo"), le = nomes("consulta");
  for (const n of ["veos_backup_alexa", "veos_checklist_cliente"]) assert.ok(tudo.includes(n) && le.includes(n), n);
  for (const n of ["veos_guardar_backup_alexa", "veos_preparar_migracao_alexa", "veos_guardar_cadastro_cliente"]) assert.ok(tudo.includes(n) && !le.includes(n), n);
});

test("roteiro sem cenas nem grupos nao pula numero", () => {
  const f = roteiroDeMigracao({ itens: [], backup: normalizarBackup({ conta: "a@exemplo.invalid", partes: { rotinas: [{ nome: "Bom dia" }] } }) }).fases;
  assert.deepEqual(f.map((x) => Number(x.nome.split(".")[0])), f.map((_x, i) => i + 1));
});
