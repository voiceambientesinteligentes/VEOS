// Nenhum pedido sem retorno (28/12/2026): o VEOS confere sozinho se o que o dono pediu a uma IA saiu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { assuntoDoAviso, codigoDoAssunto, fraseDoNaoSaiu, fraseDoPronto, julgarResposta, mesmoPedido, pedeGravar, pedidoLimpo, pedidosSemSolucao, perguntouDeVolta, quemPediu, recadoAoDono, reclamou, resolveu, respostaVazia, semCondicao, semRecusa, situacaoDoPedido, textoDoAviso, tituloDoPedido } from "../../apps/web/js/domain/pedidos_dono.js";

const tipo = (x) => julgarResposta(x)?.tipo ?? null;

test("o que só termina gravado é separado do que sai na própria resposta", () => {
  for (const p of ["Lança o aluguel de 8.200 todo último dia do mês", "marque uma reunião com o fornecedor amanhã às 12", "cadastre o cliente Costa Azul 1201", "crie um e-mail para o cliente Costa Azul 1201", "corrija o telefone da Ana", "mande um e-mail para a Ana"]) assert.equal(pedeGravar(p), true, p);
  for (const p of ["Qual a previsão de caixa?", "crie um post para o Instagram", "me mande o resumo do dia", "oi", "quais marcas de fechadura temos?"]) assert.equal(pedeGravar(p), false, p);
});

test("a IA disse que não consegue: a frase sai da resposta e vira pedido ao Claude Code", () => {
  assert.equal(semCondicao("Não tenho como lançar isso por aqui."), "Não tenho como lançar isso por aqui.");
  assert.equal(semCondicao("Neste modo eu só consulto."), "Neste modo eu só consulto.");
  assert.equal(semCondicao("Não consegui encontrar o cliente. Qual o nome dele?"), null, "não achar não é não conseguir");
  assert.equal(semCondicao("Lancei o aluguel de R$ 8.200,00."), null);
  assert.equal(semRecusa("Vi a sua agenda.\nNão consigo mudar a data."), "Vi a sua agenda.");
  assert.equal(semRecusa("Não consigo mudar a data."), "");
});

test("julgamento de cada resposta: saiu, perguntou, recusou, mentiu ou ele reclamou", () => {
  const lanca = "lança o aluguel de 8.200 todo dia 30";
  assert.equal(tipo({ pedido: lanca, resposta: "Lancei: aluguel de R$ 8.200,00 todo dia 30.", gravou: true }), null);
  assert.equal(tipo({ pedido: lanca, resposta: "Em qual dia vence?" }), null, "falta um dado que só ele sabe");
  assert.equal(tipo({ pedido: lanca, resposta: "Lancei o aluguel." }), "nao_fez", "disse que fez e nada foi gravado");
  assert.equal(tipo({ pedido: lanca, resposta: "Não tenho essa função.", consultou: true }), "sem_funcao");
  assert.equal(tipo({ pedido: lanca, resposta: "Não tenho essa função.", jaAvisou: true }), null, "a própria IA já passou ao Claude Code");
  assert.equal(tipo({ pedido: lanca, resposta: "O sistema recusou.", erros: ["criar conta a pagar: valor inválido"] }), "erro");
  assert.equal(tipo({ pedido: lanca, resposta: "Lancei o aluguel, o veículo não entrou.", gravou: true, erros: ["criar conta a pagar: valor inválido"] }), "pela_metade");
  assert.equal(tipo({ pedido: "quero um relatório por obra", resposta: "Anotei e já passei para o Claude Code." }), "sem_funcao", "prometeu passar e não passou");
  assert.equal(tipo({ pedido: "por que não foi lançado o aluguel?", resposta: "Você não informou a data.", anterior: lanca }), "reclamacao");
  assert.equal(tipo({ pedido: "por que não foi lançado o aluguel?", resposta: "Está lançado: vence dia 30.", consultou: true, anterior: lanca }), null, "conferiu e explicou");
  assert.equal(tipo({ pedido: "você errou o valor", resposta: "Corrigi para R$ 8.200,00.", gravou: true, anterior: lanca }), null);
  assert.equal(tipo({ pedido: "Qual a previsão de caixa?", resposta: "Entram R$ 1.900,00 até dia 30.", consultou: true }), null);
  assert.equal(tipo({ pedido: "pague o boleto do fornecedor", resposta: "Não posso fazer pagamentos: isso é seu, na tela." }), null, "pagar é só dele");
});

test("reclamação: com a IA vale sempre; de um fornecedor só se veio depois de um pedido", () => {
  assert.equal(reclamou("você errou a data"), "direta");
  assert.equal(reclamou("mas eu nem te disse a data"), "direta");
  assert.equal(reclamou("por que não chegou?", { temAntes: true }), "duvida");
  assert.equal(reclamou("o material do fornecedor não chegou"), null);
  assert.equal(reclamou("o que foi feito hoje?"), null);
  assert.equal(perguntouDeVolta("Me diga o valor do aluguel"), true);
});

// ---- Muse e Claude pelo conector
const T0 = Date.parse("2026-12-28T12:00:00Z");
let n = 0;
const c = (min, ferramenta, x = {}) => ({ id: ++n, em: new Date(T0 + min * 60_000).toISOString(), link_id: "L1", ferramenta, ok: true, detalhe: null, pedido: null, vazio: null, ...x });
const depois = (min) => ({ agora: T0 + min * 60_000 });
const tipos = (l, min) => pedidosSemSolucao(l, depois(min)).map((x) => x.tipo);

test("conector: ferramenta que recusou e a IA parou vira aviso; se resolveu depois, não", () => {
  const erro = c(0, "veos_criar_tarefa", { ok: false, detalhe: "setor inválido", pedido: "cria uma tarefa" });
  assert.deepEqual(tipos([erro], 10), [], "ainda pode estar tentando");
  assert.deepEqual(tipos([erro], 20), ["erro"]);
  assert.deepEqual(tipos([erro, c(2, "veos_criar_tarefa")], 60), []);
  assert.deepEqual(tipos([erro, c(2, "veos_pedir_funcao_nova")], 60), [], "a própria IA avisou");
  const faltou = c(0, "veos_criar_conta_a_pagar", { ok: false, detalhe: "Faltou: vencimento" });
  assert.deepEqual([tipos([faltou], 20), tipos([faltou], 60)], [[], ["erro"]], "faltou um campo: a IA pode ter perguntado a ele");
  assert.match(pedidosSemSolucao([erro], depois(20))[0].motivo, /criar tarefa: setor inválido/);
  assert.deepEqual(tipos([erro, c(2, "veos_criar_tarefa", { pedido: "agenda a visita na Vista Mar" })], 60), ["erro"], "a mesma ferramenta deu certo, mas para outro pedido");
  // mais tarde, em outra conversa
  assert.equal(resolveu(c(200, "veos_criar_tarefa", { pedido: "criar a tarefa" }), erro), true);
  assert.equal(resolveu(c(200, "veos_radar", { pedido: "cria uma tarefa" }), erro), false, "ler não é fazer");
  assert.equal(resolveu(c(200, "veos_criar_demanda"), erro), false, "sem dizer o pedido, outra ferramenta não prova nada");
});

test("conector: procurou a mesma coisa duas vezes e não achou (o caso do e-mail do cliente)", () => {
  const v = (min) => c(min, "veos_emails_dos_clientes", { vazio: true, pedido: "veja se chegou o e-mail de teste do Costa Azul 1201" });
  assert.deepEqual(tipos([v(0)], 60), [], "uma busca vazia é só uma busca vazia");
  assert.deepEqual(tipos([v(0), v(3)], 60), ["nao_achou"]);
  assert.deepEqual(tipos([v(0), v(3), c(5, "veos_emails_dos_clientes", { vazio: false })], 60), []);
  assert.equal(pedidosSemSolucao([v(0), v(3)], depois(60))[0].pedido, "veja se chegou o e-mail de teste do Costa Azul 1201");
});

test("conector: o pedido era para gravar e a conversa acabou sem gravar nada", () => {
  const p = "lança o aluguel de 8.200 todo dia 30", l = [c(0, "veos_fornecedores", { pedido: p }), c(1, "veos_radar", { pedido: p })];
  assert.deepEqual(tipos(l, 30), [], "espera 45 minutos: pode ter perguntado algo a ele");
  assert.deepEqual(tipos(l, 60), ["pela_metade"], "um aviso só para o mesmo pedido");
  for (const pedido of [p, "lançar aluguel de R$ 8.200 todo dia 30", null]) assert.deepEqual(tipos([...l, c(2, "veos_criar_conta_a_pagar", { pedido })], 60), [], `gravou: ${pedido}`);
  assert.deepEqual(tipos([...l, c(2, "veos_criar_cliente", { pedido: "cadastre o cliente Costa Azul 1201" })], 60), ["pela_metade"], "gravou outra coisa");
  assert.deepEqual(tipos([c(0, "veos_radar", { pedido: "pague a conta de luz" })], 60), [], "pagar é na tela, só dele");
  assert.deepEqual(tipos([c(0, "veos_radar", { pedido: "o que tenho hoje?" })], 60), []);
});

test("busca vazia: só onde não achar quer dizer que o pedido não saiu", () => {
  assert.equal(respostaVazia("veos_clientes", { clientes: [] }), true);
  assert.equal(respostaVazia("veos_clientes", { clientes: [{ id: 1 }] }), false);
  assert.equal(respostaVazia("veos_emails_dos_clientes", { nada_chegou: true, contas: [{ endereco: "x" }] }), true);
  assert.equal(respostaVazia("veos_radar", { alertas: [] }), false, "nenhum alerta é coisa boa");
  assert.equal(respostaVazia("veos_clientes", null), false);
});

test("o mesmo pedido repetido não vira outra demanda; apartamento ou valor diferente vira", () => {
  assert.equal(mesmoPedido("[FUNÇÃO NOVA] Não saiu: lançar o aluguel da loja todo mês", "lança o aluguel da loja todo mês"), true);
  assert.equal(mesmoPedido("crie o e-mail do cliente Costa Azul 1201", "crie o e-mail do cliente Costa Azul 1203"), false);
  assert.equal(mesmoPedido("lança o aluguel", "marque a visita na Vista Mar"), false);
  assert.equal(pedidoLimpo(tituloDoPedido("lança o aluguel")), "lança o aluguel");
});

test("textos: o aviso ao Claude Code é reconhecido na caixa e o dono sabe com quem está", () => {
  const d = { codigo: "DEM-00020", id: "x1", titulo: tituloDoPedido("lança o aluguel"), setor: "tecnologia", prioridade: "alta", descricao: "PEDIDO DO DONO: lança o aluguel" };
  assert.equal(codigoDoAssunto(assuntoDoAviso(d)), "DEM-00020");
  assert.equal(codigoDoAssunto("Re: qualquer coisa"), null);
  assert.match(textoDoAviso(d), /PEDIDO DO DONO: lança o aluguel[\s\S]*sem o OK do Fernando/);
  for (const t of ["reclamacao", "pela_metade", "nao_fez", "erro"]) assert.match(fraseDoNaoSaiu(t), /Claude Code/);
  const p = { pedido: "lança o aluguel", criado_em: "2026-12-28T12:00:00Z" }, agora = Date.parse("2026-12-28T12:30:00Z");
  assert.equal(situacaoDoPedido(p, agora), "avisando o Claude Code");
  assert.match(situacaoDoPedido(p, agora + 3_600_000), /continua tentando/);
  assert.equal(situacaoDoPedido({ ...p, email_chegou_em: "2026-12-28T12:02:00Z" }, agora), "Claude Code avisado em 28/12 às 09:02");
  assert.equal(situacaoDoPedido({ ...p, email_chegou_em: "2026-12-28T12:02:00Z", demanda: { estado: "bloqueada", bloqueio_motivo: "falta o Muse mandar a lista" } }, agora), "esperando: falta o Muse mandar a lista");
  assert.equal(recadoAoDono(), "");
  assert.match(recadoAoDono({ prontos: [{ ...p, resolucao: "Agora aceita conta que se repete." }], abertos: [p], vence: "2026-12-31T11:22:00Z" }), /ficou pronto[\s\S]*Agora aceita conta que se repete[\s\S]*ainda não saiu[\s\S]*vence em 31\/12 às 08:22/);
  assert.equal(fraseDoPronto(p), 'Ficou pronto o que você pediu em 28/12 às 09:00: "lança o aluguel".');
  assert.deepEqual(["teste Muse 2", "claude.ai", "ChatGPT do celular", ""].map(quemPediu), ["Muse", "Claude", "ChatGPT", "assistente conectado"]);
});
