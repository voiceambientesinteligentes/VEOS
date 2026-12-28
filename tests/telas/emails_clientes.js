// E-mails dos clientes: uma linha por casa com o codigo a vista; "+ Novo e-mail" cria sem confirmar e so pergunta quando ha um cliente parecido.
import { api } from "../js/data/api.js";
import { telaEmailsClientes } from "../js/ui/views/emails_clientes.js";
import { ate, rodar } from "./_kit.js";

const caso = location.hash.slice(1), D = "@voiceambientesinteligentes.com", agora = Date.now(), em = (min) => new Date(agora - min * 60_000).toISOString();
const buscas = [], criados = [];
const CAIXAS = [
  { endereco: `predioteste1201${D}`, cliente: { id: "11111111-1111-1111-1111-111111111111", nome: "Prédio TESTE 1201" }, nao_lidas: 1, ultima_em: em(3), codigo: { valor: "482913", em: em(3), de: "Amazon", vale: true },
    mensagens: [{ thread_id: "t1", assunto: "Verifique a sua nova conta", de: "\"Amazon\" <conta@exemplo.invalid>", em: em(3), nao_lida: true, trecho: "Seu código é 482913.", codigo: "482913" }, { thread_id: "t0", assunto: "Bem-vindo", de: "Amazon", em: em(400), nao_lida: false, trecho: "" }] },
  { endereco: `ana.teste${D}`, cliente: null, nao_lidas: 0, ultima_em: em(3000), codigo: { valor: "111222", em: em(3000), de: "Amazon", vale: false }, mensagens: [{ thread_id: "t2", assunto: "Seu código", de: "Amazon", em: em(3000), nao_lida: false, trecho: "código 111222" }] },
  { endereco: `casateste${D}`, cliente: { id: "22222222-2222-2222-2222-222222222222", nome: "Casa TESTE" }, nao_lidas: 0, ultima_em: null, codigo: null, mensagens: [] },
];
const pronto = (nome) => ({ ok: true, email_da_voice: `predioteste1202${D}`, ja_existia: false, cliente_novo: true, cliente: { id: "33333333-3333-3333-3333-333333333333", codigo: "CLI-T00001", nome }, link: "#/clientes/33333333-3333-3333-3333-333333333333", cadastro_amazon: "https://exemplo.invalid/", falta: ["o nome do dono", "o telefone"] });
Object.assign(api, {
  emailContas: async (f) => { buscas.push(f); return { dias: 30, contas: CAIXAS.length, caixas: caso === "vazio" ? [] : f.antes ? [CAIXAS[1]] : f.busca ? CAIXAS.filter((c) => c.endereco.includes(f.busca) || (c.cliente?.nome ?? "").includes(f.busca)) : CAIXAS, mais: caso === "cheio" && !f.antes && !f.busca ? 1766900000 : null }; },
  emailContaCriar: async (d) => { criados.push(d); return caso === "escolher" && !d.cliente_id && !d.cadastrar_novo ? { ok: false, precisa_escolher: true, pergunta: "Já existe Prédio TESTE 1202. É o mesmo cliente?", opcoes: [{ cliente_id: "c9", nome: "Prédio TESTE 1202", cidade: "Itajaí", motivo: "o nome é quase igual" }] } : pronto("Prédio TESTE 1202"); },
  emailConversa: async () => ({ mensagens: [{ texto: "Texto inteiro da mensagem TESTE" }] }),
});

rodar(async (v) => {
  const exige = (certo, o_que) => { if (!certo) throw new Error(`${o_que}: ${v.textContent.slice(0, 400)}`); };
  const botao = (t) => [...v.querySelectorAll("button, a.btn")].find((b) => b.textContent.startsWith(t));
  await telaEmailsClientes(v, undefined, new URLSearchParams(caso === "cheio" || caso === "vazio" ? "" : "novo=1"));
  if (caso === "vazio") return exige(v.textContent.includes("Nenhum e-mail de cliente ainda"), "orienta quando nao ha nenhum");
  if (caso === "cheio") {
    exige(v.querySelectorAll(".caixa-cli").length === 3 && v.textContent.includes("482913"), "uma linha por casa, com o codigo");
    exige(v.querySelectorAll(".caixa-cli-codigo.vencido").length === 1 && v.textContent.includes("Sem cadastro"), "codigo antigo e endereco sem cliente");
    const topo = v.querySelector(".caixa-cli-topo"); topo.click(); exige(topo.getAttribute("aria-expanded") === "true" && !v.querySelector(".caixa-cli-dentro").hidden, "a linha abre");
    botao("Ler inteiro").click(); await ate(() => v.textContent.includes("Texto inteiro da mensagem TESTE")); exige(v.textContent.includes("Texto inteiro da mensagem TESTE"), "ler inteiro");
    botao("Ver mais antigos").click(); await ate(() => v.querySelectorAll(".caixa-cli").length === 4); exige(v.querySelectorAll(".caixa-cli").length === 4 && buscas.at(-1).antes === 1766900000, "pagina mais antiga");
    return;
  }
  // formulario: aberto por ?novo=1; vazio explica; com o predio, cria
  exige(v.querySelector("#ec-imovel"), "abre o formulario");
  botao("Criar e-mail").click(); await ate(() => v.textContent.includes("Escreva o nome")); exige(!criados.length && v.textContent.includes("Escreva o nome"), "sem dado nao cria");
  v.querySelector("#ec-imovel").value = "Prédio TESTE 1202"; botao("Criar e-mail").click();
  if (caso === "escolher") {
    await ate(() => botao("É Prédio TESTE 1202")); exige(v.textContent.includes("É o mesmo cliente?") && botao("É outro cliente"), "pergunta so quando ha um parecido");
    botao("É Prédio TESTE 1202, de Itajaí").click(); await ate(() => criados.length === 2);
    exige(criados[1].cliente_id === "c9", "usa o cliente escolhido");
  }
  await ate(() => v.textContent.includes(`predioteste1202${D}`));
  exige(v.textContent.includes("Cliente novo cadastrado") && v.textContent.includes("Falta no cadastro: o nome do dono, o telefone") && botao("Abrir a Amazon") && botao("Esperar o código"), "mostra o endereco pronto e o que falta");
  exige(criados[0].imovel === "Prédio TESTE 1202" && !("nome" in criados[0]), "manda so o que foi escrito");
  exige(!/null|undefined/.test(v.textContent), "sem texto quebrado");
});
