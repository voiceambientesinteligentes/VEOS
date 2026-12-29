// Entrega da casa: a trava do backup (tela, servidor e IA usam a mesma funcao), o guia do cliente e a planta. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizarBackup, PARTES } from "../../apps/web/js/domain/casa_backup.js";
import { diferencas, fichaNova, itemVazio, manterOQueNaoVeio, MODOS, normalizarFicha } from "../../apps/web/js/domain/instalacao.js";
import { ajeitar, estaFinalizando, finalizarEntrega, garantiaAte, guiaDaCasa, guiaDoMorador, guiaPublico, linkDoGuia, normalizarEntrega, plantaDaCasa, travaDaEntrega } from "../../apps/web/js/domain/entrega_casa.js";
import { prepararEntrega } from "../../apps/web/js/domain/entrega_fluxos.js";
import { atualizarInstalacao } from "../../apps/web/js/domain/instalacao_fluxos.js";
import { playbook } from "../../apps/web/js/domain/playbooks.js";

const item = (nome, ambiente, entidade, extra = {}) => itemVazio({ nome, ambiente, entidade, entidade_nome: nome, alexa_nome: nome, par: "confirmado", ...extra });
const ITENS = [item("Luz da sala", "Sala", "light.sala", { alexa_comando: "Alexa, acenda a sala" }), item("Cortina da sala", "Sala", "cover.sala"), item("Luz da suíte", "Suíte", "light.suite"), item("Fechadura", "Hall", "lock.porta"), item("Portão da garagem", "Garagem", "switch.portao")];
const backup = (extra = {}) => normalizarBackup({ conta: "casa@exemplo.invalid", senha_onde: "cofre TESTE", feito_em: "2026-12-20", total_alexa: String(ITENS.length), lidas: Object.fromEntries(PARTES.map((p) => [p.id, "2026-12-20"])), partes: {
  rotinas: [{ nome: "Boa noite", gatilho: "Voz", frases: "boa noite", acoes: "Desligar todas as luzes" }, { nome: "Cheguei", gatilho: "Voz", frases: "cheguei", acoes: "Abrir a porta\nLigar Luz da sala" }, { nome: "Antiga", gatilho: "Voz", frases: "festa", acoes: "Ligar Luz da sala", situacao: "desativada" }, { nome: "Fim de tarde", gatilho: "Todos os dias às 18:00", acoes: "Ligar Luz da sala" }],
  cenas: [{ nome: "Cinema", faz: "Desligar Luz da sala" }], ...extra } });
const casa = (mais = {}) => normalizarFicha({ ...fichaNova({ modo: MODOS[1], itens: ITENS }), etapa: "Instalada", backup: backup(), ...mais }).ficha;
const semBackup = () => normalizarFicha({ ...fichaNova({ modo: MODOS[1], itens: ITENS }), etapa: "Instalada" }).ficha;
const todas = (g) => [...g.comodos, g.casa].flatMap((c) => [...c.itens.flatMap((i) => i.frases), ...c.frases]).map((f) => f.texto);

test("sem o backup completo a entrega nao finaliza; com ele, sim", () => {
  const t = travaDaEntrega(semBackup(), []);
  assert.ok(t.faltas.length && /backup da Alexa/.test(t.titulo) && /Entrega não finalizada/.test(t.texto));
  assert.equal(travaDaEntrega(casa(), []), null);
  // casa com central: falta o arquivo dela
  assert.match(travaDaEntrega(casa({ modo: MODOS[0] }), []).texto, /arquivo de backup da central/);
  assert.equal(travaDaEntrega(casa({ modo: MODOS[0] }), [{ tipo: "Backup", detalhe: {} }]), null);
});

test("so a passagem para a entrega trava: casa que ja estava aceita continua editavel", () => {
  const f = casa(), aceita = { ...f, etapa: "Aceita" };
  assert.equal(estaFinalizando(f, aceita), true);
  assert.equal(estaFinalizando(f, { ...f, passos: { kit_aceite: { em: "2026-12-29" } } }), true);
  assert.equal(estaFinalizando(aceita, { ...aceita, notas: "x" }), false);
  const r = finalizarEntrega(f, { hoje: "2026-12-29", por: "Técnico TESTE" });
  assert.deepEqual([r.etapa, r.entrega.entregue_em, r.passos.kit_aceite.por], ["Aceita", "2026-12-29", "Técnico TESTE"]);
  assert.equal(finalizarEntrega(r, { hoje: "2027-01-05" }).entrega.entregue_em, "2026-12-29", "a garantia nao recomeca");
  assert.equal(normalizarFicha(r).ficha.entrega.entregue_em, "2026-12-29", "sobrevive a gravacao");
});

test("garantia de 12 meses", () => {
  assert.equal(garantiaAte("2026-12-29"), "2027-12-29");
  assert.equal(garantiaAte("2028-02-29"), "2029-02-28");
  assert.equal(garantiaAte(""), "");
});

test("guia: a frase do backup sai como esta escrita; as outras usam o nome exato", () => {
  const g = guiaDaCasa({ titulo: "Apartamento TESTE", ficha: casa() }), f = todas(g);
  assert.ok(f.includes("Alexa, acenda a sala") && !f.includes("Alexa, ligue Luz da sala"));
  assert.ok(f.includes("Alexa, abra Cortina da sala") && f.includes("Alexa, desligue Luz da suíte") && f.includes("Alexa, ligue Cinema"));
  assert.ok(!f.some((x) => /festa/.test(x)), "rotina desativada fica fora");
  assert.deepEqual(g.casa.sozinha.map((x) => x.nome), ["Fim de tarde"]);
  const noite = g.casa.frases.find((x) => x.texto === "Alexa, boa noite");
  assert.deepEqual([...noite.apaga].sort(), ["garagem", "hall", "sala", "suite"]);
});

test("guia: o que abre a casa e o que e da equipe nunca saem pelo link", () => {
  const g = guiaDaCasa({ titulo: "Apartamento TESTE", ficha: casa({ notas: "SEGREDO", rede: "rede TESTE" }) }), sai = JSON.stringify(guiaPublico(g));
  assert.deepEqual(g.fora.sort(), ["Cheguei", "Fechadura", "Portão da garagem"]);
  for (const x of ["Fechadura", "Portão", "cheguei", "casa@exemplo.invalid", "cofre TESTE", "SEGREDO", "rede TESTE", "light.sala", "a_confirmar"]) assert.ok(!sai.includes(x), x);
});

test("guia: sem voz nao inventa frase", () => {
  const g = guiaDaCasa({ titulo: "Casa TESTE", ficha: casa({ modo: MODOS[0], itens: [itemVazio({ nome: "Luz da sala", ambiente: "Sala", entidade: "light.sala" })], backup: undefined }) });
  assert.deepEqual([g.assistente, todas(g).length, g.comodos[0].itens[0].nome], ["", 0, "Luz da sala"]);
  assert.ok(!guiaDoMorador("Casa TESTE", casa({ modo: MODOS[0], itens: [itemVazio({ nome: "Luz", ambiente: "Sala", entidade: "light.a" })], backup: undefined })).includes("Alexa,"));
});

test("planta: sem posicao guardada e uma grade; a guardada vale e o comodo novo acha lugar", () => {
  const f = casa(), p = plantaDaCasa(f);
  assert.equal(p.length, 4);
  assert.ok(p.every((c) => c.x >= 0 && c.y >= 0 && c.x + c.w <= 100.1 && c.y + c.h <= 100.1));
  const g = normalizarFicha({ ...f, entrega: { comodos: [{ nome: "Sala", x: -20, y: 0, w: 500, h: 40 }, { nome: "Suíte", x: 10, y: 50, w: 1, h: 30, oculto: true }] } }).ficha, q = plantaDaCasa(g);
  assert.deepEqual([q[0].x, q[0].w, q[1].w, q[1].oculto], [0, 100, 8, true]);
  assert.ok(q[2].y >= 40, "nao nasce em cima da sala");
  assert.ok(!guiaDaCasa({ ficha: g }).comodos.some((c) => c.nome === "Suíte"), "o escondido nao aparece");
  assert.deepEqual(ajeitar({ x: 99, y: 99, w: 20, h: 20 }), { x: 80, y: 80, w: 20, h: 20 });
});

test("a ficha guarda a entrega e a bancada antiga nao apaga", () => {
  const f = normalizarFicha({ ...casa(), entrega: { titulo: "Apê", fundo: "x", conferidos: { sala: { em: "2026-12-29", por: "T" }, "<b>": {} } } }).ficha;
  assert.deepEqual([f.entrega.fundo, Object.keys(f.entrega.conferidos)], ["", ["sala"]]);
  const { entrega: _e, ...antiga } = f;
  assert.equal(manterOQueNaoVeio(f, antiga).entrega.titulo, "Apê");
  assert.deepEqual(diferencas(antiga, f), ["guia e entrega alterados"]);
  assert.equal(normalizarEntrega({}), null);
});

// ---- pela conversa
const mundo = (ficha) => { const gravou = []; return { gravou, chamar: async (m, rota, corpo) => {
  if (m === "GET") return rota.startsWith("instalacoes?") ? { instalacoes: [{ id: "11111111-1111-4111-8111-111111111111", codigo: "INS-T1", imovel: { nome: "Apartamento TESTE" } }] } : { instalacao: { revisao: 2, cliente: { nome: "Família TESTE" }, imovel: { nome: "Apartamento TESTE" } }, ficha: structuredClone(ficha), arquivos: [], guia: null };
  gravou.push([rota, corpo]); return rota.endsWith("/guia") ? { link: linkDoGuia("codigo") } : { revisao: 3, ficha: corpo.ficha }; } }; };

test("IA: sem backup nao finaliza, nao cria link e diz o que falta", async () => {
  const m = mundo(semBackup()), r = await prepararEntrega({ instalacao: "Apartamento", finalizar: true, link: true }, m.chamar);
  assert.equal(r.ok, false); assert.ok(r.falta_no_backup.length && r.abrir_o_backup.endsWith("?aba=backup")); assert.equal(m.gravou.length, 0);
  const a = await atualizarInstalacao({ instalacao: "Apartamento", etapa: "Aceita", observacao: "cliente gostou" }, m.chamar);
  assert.match(a.entrega_nao_finalizada, /backup/); assert.equal(m.gravou[0][1].ficha.etapa, "Instalada"); assert.match(m.gravou[0][1].ficha.notas, /cliente gostou/);
  const so = await atualizarInstalacao({ instalacao: "Apartamento", etapa: "Aceita" }, m.chamar);
  assert.equal(so.ok, false); assert.equal(m.gravou.length, 1);
});

test("IA: com backup finaliza e devolve o link", async () => {
  const m = mundo(casa()), r = await prepararEntrega({ instalacao: "Apartamento", finalizar: true, link: true }, m.chamar);
  assert.deepEqual([r.ok, r.situacao, r.etapa], [true, "Entrega finalizada.", "Aceita"]);
  assert.match(r.link_do_cliente, /\/guia\/#codigo$/); assert.equal(m.gravou.length, 2);
});

test("playbook da entrega: acha pelo pedido e manda fazer o backup", () => {
  assert.equal(playbook("entrega_apartamento").id, "entrega_apartamento");
  assert.equal(playbook(null, "como entregar o apartamento e o guia do cliente").id, "entrega_apartamento");
  const p = playbook("entrega_apartamento");
  assert.ok(p.passos.some((x) => /Backup dos dois lados/.test(x)) && p.fica_com_o_cliente.length && p.conferir_em_cada_ambiente.length);
});

test("servidor: os quatro lugares que encerram a entrega passam pela trava, e a pagina do guia nao vaza o endereco", () => {
  const ler = (a) => readFileSync(new URL(`../../${a}`, import.meta.url), "utf8");
  assert.match(ler("supabase/functions/api/instalacoes.ts"), /aoFinalizar\(k\.ficha, lida\.ficha/);
  assert.match(ler("supabase/functions/api/fluxo.ts"), /travarAceiteDoPedido\(b\)/);
  assert.match(ler("supabase/functions/api/setores.ts"), /await travarRegistro\(/);
  const pagina = ler("apps/web/guia/index.html");
  assert.match(pagina, /noindex/); assert.match(pagina, /content="no-referrer"/); assert.ok(!/<style|style=|onclick=/.test(pagina));
});
