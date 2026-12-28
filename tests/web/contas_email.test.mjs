// E-mail da VOICE de cada cliente (28/12/2026): o endereco, quem e o cliente, o codigo da Amazon e a caixa separada por casa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { acharNoCadastro, assuntoDoTeste, buscaDaCaixa, caixasDosClientes, casarContas, codigoDoEmail, ehTesteDeChegada, emailsDoTexto, enderecoPara, enderecoPedido, enderecosDeCliente, enderecosDoCliente, faltaNoCadastro } from "../../apps/web/js/domain/contas_email.js";

const D = "@voiceambientesinteligentes.com";
const usuario = (quem, usados) => enderecoPara(quem, usados).split("@")[0];

test("endereço: prédio com o número do apartamento; pessoa pelo primeiro nome; nunca o de outro", () => {
  for (const q of [{ nome: "Costa Azul 1201" }, { imovel: "Edifício Costa Azul ap 1201" }, { nome: "João Silva", imovel: "Costa Azul 1201" }]) assert.equal(usuario(q), "costaazul1201", JSON.stringify(q));
  assert.notEqual(usuario({ nome: "Costa Azul 1201" }), usuario({ nome: "Costa Azul 1202" }), "o numero separa um apartamento do outro");
  assert.equal(usuario({ nome: "João Silva" }), "joao");
  assert.equal(usuario({ nome: "João Silva" }, [`joao${D}`]), "joao.silva");
  assert.equal(usuario({ nome: "Dr. Paulo Souza" }), "paulo");
  assert.equal(usuario({ nome: "Loja Bella" }), "lojabella");
  assert.notEqual(usuario({ nome: "Costa Azul 1201" }, [`costaazul1201${D}`]), "costaazul1201");
  assert.notEqual(usuario({ nome: "Voice" }), "voice", "endereco da propria VOICE nunca vira conta de cliente");
  assert.throws(() => enderecoPara({}), /nome do cliente ou o prédio/);
});

test("endereço pedido pela pessoa é conferido", () => {
  assert.equal(enderecoPedido("Ana.Lima"), `ana.lima${D}`);
  assert.equal(enderecoPedido(`ana${D}`), `ana${D}`);
  assert.equal(enderecoPedido(""), null);
  for (const ruim of ["voice", "tecnologia", "a b", "x@gmail.com", "ana..lima"]) assert.throws(() => enderecoPedido(ruim), Error, ruim);
});

test("cliente que já existe: igual usa, parecido pergunta, apartamento diferente é outro", () => {
  const cs = [{ id: 1, nome: "Costa Azul 1201" }, { id: 2, nome: "Costa Azul 1202" }, { id: 3, nome: "João Silva Santos", telefone: "47999991234" }, { id: 4, nome: "Luiz Souza" }, { id: 5, nome: "Maria Lima", endereco_obra: "Rua X, Ed. Vista Mar, apto 1203" }];
  const ids = (l) => l.map((x) => x.id), achar = (q) => { const r = acharNoCadastro(q, cs); return [ids(r.iguais), ids(r.parecidos)]; };
  assert.deepEqual(achar({ nome: "costa azul 1201" }), [[1], []]);
  assert.deepEqual(achar({ nome: "Costa Asul 1201" }), [[], [1]], "o pedido chega por audio");
  assert.deepEqual(achar({ nome: "Costa Azul 1999" }), [[], []]);
  assert.deepEqual(achar({ nome: "João Silva" }), [[], [3]]);
  assert.deepEqual(achar({ nome: "Luis Sousa" }), [[], [4]]);
  assert.deepEqual(achar({ nome: "Pedro", telefone: "(47) 99999-1234" }), [[], [3]]);
  assert.deepEqual(achar({ imovel: "Vista Mar 1203" }), [[], [5]]);
  assert.deepEqual(achar({ nome: "João Souza" }), [[], []]);
});

test("código de verificação: só quando a mensagem fala de código", () => {
  assert.equal(codigoDoEmail("Verifique sua nova conta Amazon", "Para verificar seu e-mail, use a senha de uso único (OTP): 482913. Não compartilhe"), "482913");
  assert.equal(codigoDoEmail("Seu código", "O código é 1234"), "1234");
  for (const [a, t] of [["Promoção 2026", "Ofertas 123456"], ["Seu código de 2026", "código do ano 2026"], ["Fale conosco", "ligue 47 99999-1234"], [null, null]]) assert.equal(codigoDoEmail(a, t), null, a);
});

test("a caixa separa por endereço, mostra o código mais novo e deixa a VOICE e os testes de fora", () => {
  const agora = Date.parse("2026-12-28T15:00:00Z"), cli = { id: "c1", nome: "Costa Azul 1201" };
  const contas = [{ endereco: `costaazul1201${D}`, cliente: cli }, { endereco: `joao${D}`, cliente: null }];
  const conversas = [
    { thread_id: "t1", assunto: "Código", trecho: "seu código é 111111", para: `x <costaazul1201${D}>`, de: "Amazon", ultima_em: "2026-12-28T10:00:00Z" },
    { thread_id: "t2", assunto: "Código", trecho: "seu código é 482913", para: `costaazul1201${D}`, de: "Amazon", ultima_em: "2026-12-28T14:55:00Z", nao_lida: true },
    { thread_id: "t3", assunto: "pedido", para: `tecnologia${D}`, ultima_em: "2026-12-28T14:00:00Z" },
    { thread_id: "t4", assunto: "x", para: `teste-1${D}`, ultima_em: "2026-12-28T14:00:00Z" },
    { thread_id: "t5", assunto: "Bem-vinda", para: `ana${D}`, ultima_em: "2026-12-28T09:00:00Z" },
  ];
  const r = caixasDosClientes(conversas, contas, { agora });
  assert.deepEqual(r.map((k) => k.endereco), [`costaazul1201${D}`, `ana${D}`, `joao${D}`], "a mais recente primeiro; conta sem mensagem no fim");
  assert.deepEqual([r[0].codigo.valor, r[0].codigo.vale, r[0].nao_lidas, r[0].cliente.nome], ["482913", true, 1, "Costa Azul 1201"]);
  assert.equal(caixasDosClientes(conversas.slice(0, 1), contas, { agora })[0].codigo.vale, false, "codigo antigo aparece como vencido");
  assert.deepEqual(enderecosDeCliente(`Fulano <a${D}>, voice${D}, b@gmail.com`), [`a${D}`]);
});

test("busca do Gmail, endereços da ficha e o que falta no cadastro", () => {
  assert.match(buscaDaCaixa({ dias: 7 }), /^to:voiceambientesinteligentes\.com -to:tecnologia@.* newer_than:7d$/);
  assert.equal(buscaDaCaixa({ dias: 2, enderecos: [`a${D}`, `b${D}`] }), `{to:a${D} to:b${D}} newer_than:2d`);
  assert.doesNotMatch(buscaDaCaixa({ texto: 'x" from:(y) {z}' }), /[(){}]/, "texto da pessoa nao vira comando de busca");
  assert.deepEqual(enderecosDoCliente({ emails_voice: `a${D}, b${D}`, email: `c${D}` }), [`a${D}`, `b${D}`, `c${D}`]);
  assert.deepEqual(enderecosDoCliente({ email: "ana@gmail.com" }), []);
  assert.deepEqual(emailsDoTexto("Ana <ANA@x.com>, ana@x.com."), ["ana@x.com"]);
  assert.deepEqual(faltaNoCadastro({ email: `a${D}`, cidade: "Itajaí" }, { provisorio: true }), ["o nome do dono", "o telefone", "o e-mail pessoal"]);
});

test("contas da Alexa que já existiam: vão para a ficha certa; na dúvida, volta a pergunta", () => {
  const cs = [{ id: "a", nome: "Ana Lima", endereco_obra: "Edifício Costa Azul, apto 1201" }, { id: "b", nome: "Bruno Reis", endereco_obra: "Edifício Costa Azul, apto 1203" }, { id: "c", nome: "Vista Mar 501" }, { id: "d", nome: "Vista Mar 501 cobertura" },
    { id: "e", nome: "Clara Dias", emails_voice: "voice.clara@gmail.com" }];
  const r = (x) => { const [k] = casarContas([x], cs); return [k.situacao, k.cliente?.cliente_id ?? k.opcoes?.map((o) => o.cliente_id).sort() ?? null]; };
  assert.deepEqual(r({ email: "voice.costaazul1201@gmail.com" }), ["certa", "a"], "pelo prédio e pelo apartamento");
  assert.deepEqual(r({ email: "x1@gmail.com", imovel: "Costa Azul 1203" }), ["certa", "b"]);
  assert.deepEqual(r({ email: "x2@gmail.com", cliente: "Ana Lima" }), ["certa", "a"]);
  assert.deepEqual(r({ email: "voice.costaazul1999@gmail.com" }), ["sem_cliente", null], "outro apartamento é outra pessoa");
  assert.deepEqual(r({ email: "voice.vistamar501@gmail.com" }), ["duvida", ["c", "d"]]);
  assert.deepEqual(r({ email: "voice.vistamar501@gmail.com", cliente_id: "d" }), ["certa", "d"], "a resposta dele resolve");
  assert.deepEqual(r({ email: "voice.clara@gmail.com" }), ["ja_esta", "e"]);
  assert.deepEqual(r({ email: "sem arroba" }), ["invalida", null]);
  assert.equal(casarContas([{ email: "VOICE.costaazul1201@gmail.com" }, { email: "voice.costaazul1201@gmail.com" }], cs).length, 1);
});

test("conta que já existia: o nome emendado no endereço também acha o cliente", () => {
  const cs = [{ id: "a", nome: "ESTUDIO LINHA" }, { id: "b", nome: "CLARA MENDES NETO" }, { id: "c", nome: "K9 VIAGENS" }, { id: "d", nome: "JOANA PRADO" }, { id: "e", nome: "SANDRA." }, { id: "f", nome: "Maria da Luz" },
    { id: "g", nome: "Bella Forma Arquitetura" }, { id: "h", nome: "BELLA FORMA ARQUITETURA por Lia" }, { id: "i", nome: "Rita" }];
  const r = (email, mais) => { const [k] = casarContas([{ email: `${email}@gmail.com`, ...mais }], cs); return [k.situacao, k.cliente?.cliente_id ?? k.opcoes?.map((o) => o.cliente_id).sort() ?? null]; };
  assert.deepEqual(r("voice.estudiolinha"), ["certa", "a"], "o nome inteiro");
  assert.deepEqual(r("voice.claramendes"), ["certa", "b"], "as duas primeiras palavras, e só um cliente assim");
  assert.deepEqual(r("voice.k9viagens"), ["certa", "c"], "número que faz parte do nome não é apartamento");
  assert.deepEqual(r("voice.marialuz"), ["certa", "f"], "sem o 'da'");
  assert.deepEqual(r("voice.joana"), ["duvida", ["d"]], "só o primeiro nome: pergunta");
  assert.deepEqual(r("voice.mendes"), ["duvida", ["b"]], "só o sobrenome: pergunta");
  assert.deepEqual(r("voice.sandraferraz"), ["duvida", ["e"]], "o cadastro tem menos nome que o endereço: pergunta");
  assert.deepEqual(r("voice.bellaforma"), ["duvida", ["g", "h"]], "cadastro repetido: pergunta qual");
  assert.deepEqual(r("voice.bellaforma2"), ["duvida", ["g", "h"]]);
  assert.deepEqual(r("voice.claraazul"), ["sem_cliente", null], "outro sobrenome é outra pessoa");
  assert.deepEqual(r("voice.rita"), ["sem_cliente", null], "nome curto demais não decide");
  assert.deepEqual(r("voice.claramendes501"), ["sem_cliente", null], "com apartamento, vale a regra do prédio e do número");
  assert.deepEqual(r("voice.estudiolinha", { cliente: "Joana Prado" }), ["certa", "d"], "o nome que a pessoa disse vale mais");
});

test("teste de chegada: some da caixa dos clientes e é reconhecido na resposta", () => {
  assert.equal(ehTesteDeChegada(assuntoDoTeste(482913)), true);
  assert.equal(ehTesteDeChegada("Re: Teste VEOS 482913"), true);
  assert.equal(ehTesteDeChegada("Teste do som na sala"), false);
  const m = (assunto) => ({ thread_id: assunto, assunto, trecho: "", para: `ana${D}`, de: "x", ultima_em: "2026-12-28T14:00:00Z" });
  assert.deepEqual(caixasDosClientes([m(assuntoDoTeste(482913)), m("Bem-vinda")], [], {}).map((k) => k.mensagens.map((x) => x.assunto)), [["Bem-vinda"]]);
});
