// Alexa por cliente: gera o e-mail da VOICE e o roteiro, salva a implantacao e lista as existentes.
import { api } from "../js/data/api.js";
import { lerAmbientes, telaAlexa } from "../js/ui/views/alexa.js";
import { ate, rodar } from "./_kit.js";

const criados = [];
Object.assign(api, {
  setorFiltrado: async () => ({ registros: [{ id: "r1", titulo: "Alexa · Joao TESTE", estado: "instalada", dados: { cliente: "Joao TESTE", email_conta: "joao@voiceambientesinteligentes.com", conta_dona: "Cliente" } }] }),
  criarRegistro: async (d) => { criados.push(d); return { id: "r2" }; },
  alterarRegistro: async () => ({}),
  // o endereco nasce no servidor, junto do cadastro do cliente (28/12/2026)
  emailContaCriar: async (d) => ({ ok: true, email_da_voice: "joao.silva@voiceambientesinteligentes.com", ja_existia: false, cliente_novo: true, cliente: { id: "c1", nome: d.nome }, link: "#/clientes/c1", cadastro_amazon: "https://exemplo.invalid/" }),
});

rodar(async (v) => {
  if (lerAmbientes("Sala: luz, tv\n\nSuíte: ar").length !== 2) throw new Error("lerAmbientes");
  await telaAlexa(v);
  if (!v.textContent.includes("Joao TESTE")) throw new Error("lista as implantacoes");
  v.querySelector("#alx-cliente").value = "Joao TESTE Silva";
  v.querySelector("#alx-amb").value = "Sala: luz, cortina\nSuíte: luz";
  [...v.querySelectorAll("button")].find((b) => b.textContent.startsWith("Gerar")).click();
  await ate(() => v.textContent.includes("joao.silva@"));
  const t = v.textContent;
  if (!t.includes("joao.silva@voiceambientesinteligentes.com") || !t.includes("Cliente novo cadastrado: Joao TESTE Silva")) throw new Error(`e-mail criado e guardado na ficha: ${t.slice(0, 300)}`);
  if (!t.includes("Luz Sala") || !t.includes("Bom dia")) throw new Error("roteiro com nomes e rotinas padrao");
  [...v.querySelectorAll("button")].find((b) => b.textContent.startsWith("Salvar")).click();
  await new Promise((r) => setTimeout(r, 30));
  if (criados.length !== 1 || criados[0].tipo !== "implantacao_alexa" || criados[0].dados.email_conta !== "joao.silva@voiceambientesinteligentes.com") throw new Error("salvar a implantacao");
  // erro claro quando falta dado
  v.querySelector("#alx-cliente").value = "";
  [...v.querySelectorAll("button")].find((b) => b.textContent.startsWith("Gerar")).click();
  if (!v.textContent.includes("Informe o nome")) throw new Error("falta o nome");
});
