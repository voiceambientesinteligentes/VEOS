import assert from "node:assert/strict";
import { test } from "node:test";

import { confirmacaoDeEnvio, interpretar, pedidoDeAcao } from "../../apps/web/js/domain/comandos.js";

test("navegacao por voz", () => {
  assert.equal(interpretar("Abrir a órbita").rota, "#/orbita");
  assert.equal(interpretar("mostre os avisos do CFO").rota, "#/cfo");
  assert.equal(interpretar("Histórico").rota, "#/historico");
  assert.equal(interpretar("ir para a visão geral").rota, "#/visao");
  assert.equal(interpretar("VEOS, abre o histórico de orçamentos!").rota, "#/historico");
  assert.equal(interpretar("mostre a tela de descanso").rota, "#/ia?descanso=1");
  assert.equal(interpretar("voltar para a tela inicial").rota, "#/inicio");
});

test("pedido de negocio indica o diretor, sem navegar", () => {
  const r = interpretar("Qual é a margem do projeto da cobertura e o custo dos equipamentos?");
  assert.equal(r.rota, undefined);
  assert.equal(r.diretor.sigla, "CFO");
  assert.equal(interpretar("prepare uma campanha para arquitetos no instagram").diretor.sigla, "CMO");
  assert.equal(interpretar("como está o cronograma da instalação").diretor.sigla, "COO");
  assert.equal(interpretar("quero ver a proposta do cliente").diretor.sigla, "CSO");
});

test("pedido para FAZER vai ao diretor certo em modo execucao; pedido curto de tela continua abrindo a tela", () => {
  const casos = [
    ["Ache 5 escritórios de arquitetura em Itajaí, pegue os e-mails e mande uma apresentação", "CSO"],
    ["abra um chamado para o cliente João, wi-fi lento", "CXO"],
    ["registre as férias do Pedro de 10 a 20/01", "CHRO"],
    ["ache distribuidores de cabo de rede em SC e peça cotação", "COO"],
    ["pode me mandar o resumo por e-mail?", "SEC"],
  ];
  for (const [t, sigla] of casos) {
    const r = interpretar(t);
    assert.equal(r.rota, undefined, t);
    assert.equal(r.acao, true, t);
    assert.equal(r.diretor.sigla, sigla, t);
  }
  assert.equal(interpretar("abrir o radar").rota, "#/radar");
  assert.equal(pedidoDeAcao("Qual é a margem do projeto?"), false);
  assert.equal(pedidoDeAcao("VEOS, cadastre o lead Maria"), true);
  // verbo no comeco de uma frase depois de ":" (achado no teste real de 12/11) vale; pergunta com "devo preparar" nao
  assert.equal(pedidoDeAcao("Teste do e-mail novo da VOICE: prepare um e-mail avulso para felipe@hotmail.com"), true);
  assert.equal(pedidoDeAcao("Qual canal eu trabalho primeiro? Devo preparar e-mails para arquitetos?"), false);
});

test("confirmacao de envio: so palavras de confirmar; 'ok', negacao e pergunta nao enviam", () => {
  for (const s of ["confirmo", "pode enviar", "sim, pode mandar", "manda todos", "envia agora", "sim"]) assert.equal(confirmacaoDeEnvio(s), true, s);
  for (const s of ["ok", "isso", "não envie", "pode enviar amanhã?", "envie só o primeiro", ""]) assert.equal(confirmacaoDeEnvio(s), false, s);
});

test("sem termo conhecido vai para a Secretaria; vazio pede repeticao", () => {
  assert.equal(interpretar("bom dia").diretor, null);
  assert.match(interpretar("   ").fala, /Não entendi/);
});

test("pedido de coisa sem verbo de acao tambem executa (preciso de um e-mail, quero um orcamento)", () => {
  for (const t of ["PRECISO DE UM EMAIL VOICE PARA O CLIENTE JOAO", "Preciso de uma conta Alexa para a Maria", "quero um orçamento para a Casa Praia", "me passe o contato do Paulo"]) assert.equal(pedidoDeAcao(t), true, t);
  for (const t of ["Como está o caixa?", "quero saber quanto vendemos"]) assert.equal(pedidoDeAcao(t), false, t);
});

test("telas de e-mail, Alexa e manual abrem por comando; pedido de acao curto nao vira navegacao", () => {
  assert.equal(interpretar("abra a gestão de e-mail").rota, "#/email");
  assert.equal(interpretar("email").rota, "#/email");
  assert.equal(interpretar("abrir a caixa de saída").rota, "#/mensagens");
  assert.equal(interpretar("abre os modelos de e-mail").rota, "#/modelos");
  assert.equal(interpretar("alexa por cliente").rota, "#/alexa");
  assert.equal(interpretar("abrir o manual do dono").rota, "#/manual-dono");
  assert.equal(interpretar("abra os clientes").rota, "#/clientes");
  assert.equal(interpretar("mande email").rota, undefined, "mande email e uma acao (vai para a IA), nao abre tela");
  assert.equal(interpretar("mande email").acao, true);
});

test("resultado de um ano abre o painel naquele ano; pergunta continua indo para a IA", () => {
  for (const [frase, rota] of [["Crie dashboard do resultado do ano passado", "#/visao?ano=passado"], ["abrir o resultado de 2025", "#/visao?ano=2025"], ["resultado do ano passado", "#/visao?ano=passado"], ["mostre o painel de 2024", "#/visao?ano=2024"], ["painel deste ano", "#/visao?ano=atual"]]) assert.equal(interpretar(frase).rota, rota, frase);
  for (const frase of ["Qual foi o resultado do ano passado?", "quanto vendemos em 2025", "compare o resultado de 2024 com o de 2025", "prepare um e-mail contando as vendas de 2025 para o contador"]) assert.equal(interpretar(frase).rota, undefined, frase);
  assert.equal(interpretar("ir para a visão geral").rota, "#/visao");
});

test("pedido falado no dia a dia é para fazer (28/12/2026); substantivo e pergunta continuam conversa", () => {
  for (const t of ["lança o aluguel de 8.200 todo dia 31", "marca reunião com fornecedor amanhã às 12:00", "então cancela a conta do veículo", "me cria um e-mail para o Costa Azul 1201", "desfaz", "quero lançar uma despesa", "agenda uma visita na quinta", "remarca para sexta às 10", "e marca com o Pedro também", "vamos marcar um café com o arquiteto",
    "você já pode lançar como despesa recorrente 8.200 de aluguel", "me mostre uma reunião para amanhã ao meio-dia para poder conversar com um fornecedor"]) assert.equal(pedidoDeAcao(t), true, t);
  for (const t of ["marca da empresa está registrada?", "agenda da semana", "pesquisa de mercado em SC", "acha que devo contratar?", "preciso montar uma estratégia para captar arquitetos", "agora pouco foi solicitado para lançar algumas despesas recorrentes, onde foi parar?", "o que você consegue fazer?", "me fala o que tem de mais urgente uma coisa só"]) assert.equal(pedidoDeAcao(t), false, t);
});

test("agenda e e-mails dos clientes: abrir a tela é uma coisa, pedir é outra", () => {
  for (const [t, rota] of [["abrir a agenda", "#/agenda"], ["agenda", "#/agenda"], ["abrir os e-mails dos clientes", "#/emails-clientes"], ["abre a caixa dos clientes", "#/emails-clientes"], ["email", "#/email"], ["abra os clientes", "#/clientes"]]) assert.equal(interpretar(t).rota, rota, t);
  for (const t of ["marca na agenda uma visita sexta às 9", "marca reunião com fornecedor amanhã às 12:00", "cria um evento na agenda sexta às 10", "o que tenho na agenda esta semana?"]) { const r = interpretar(t); assert.equal(r.rota, undefined, t); assert.equal(r.diretor?.sigla, "SEC", t); }
});
