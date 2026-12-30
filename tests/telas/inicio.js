// Painel inicial com dados TESTE: os quatro campos, as tres visoes, os graficos que respondem ao toque e a lista por tras do numero.
import { api } from "../js/data/api.js";
import { telaInicio } from "../js/ui/views/inicio.js";
import { ORCAMENTOS, PLANO, RESPOSTAS } from "./_cfo_dados.js";
import { hojeSP } from "../js/domain/dia.js";
import { rodar } from "./_kit.js";

const hoje = hojeSP(), ano = hoje.slice(0, 4), dia = (n) => `${hoje.slice(0, 7)}-${String(Math.min(n, Number(hoje.slice(8)))).padStart(2, "0")}`;
const orc = structuredClone(ORCAMENTOS);
orc.orcamentos[0].data = dia(9);
const venda = (n, data, total, status = "accepted") => ({ ...orc.orcamentos[0], numero: `EST-V${n}`, cliente: `Obra TESTE ${n}`, data, total, status });
for (let m = 1; m <= Number(hoje.slice(5, 7)); m++) {
  const mes = `${ano}-${String(m).padStart(2, "0")}`;
  orc.orcamentos.push(venda(m, `${mes}-01`, 14000 + ((m * 7919) % 23) * 1500), venda(m + 20, `${mes}-01`, 9000 + m * 400, m % 3 ? "declined" : "accepted"));
}
api.cfoFormulario = async () => ({ respostas: structuredClone(RESPOSTAS) });
api.cfoOrcamentos = async () => orc;
api.cfoPainel = async () => ({ leadsPorMes: {}, negociosPorMes: {} });
api.plano = async () => structuredClone(PLANO);
api.comercialOrcamentos = async () => ({ orcamentos: [{ id: "a", numero: "ORC-T1", cliente_nome: "Cliente TESTE com nome comprido para quebrar a linha", valor_total: "18500", estado: "enviado", criado_em: `${hoje}T12:00:00Z` }] });
api.funil = async () => ({ registros: [["qualificacao", 4], ["visita", 3], ["projeto", 2], ["proposta", 2], ["negociacao", 1]].flatMap(([estado, n]) => Array.from({ length: n }, (_, i) => ({ tipo: "oportunidade", estado, titulo: `Apartamento TESTE ${i + 1}`, valor: "25000" }))) });
api.fluxoPedidos = async () => ({ pedidos: [{ id: "p", numero: "PED-00001", cliente_nome: "Casa TESTE", estado: "confirmado", valor_total: "42000" }] });
api.contasPagar = async (e) => ({ contas: e === "aberta" ? [{ descricao: "Aluguel TESTE", vencimento: hoje, valor: "3500" }, { descricao: "Fornecedor TESTE", vencimento: dia(5), valor: "1900" }] : [{ descricao: "Internet TESTE", vencimento: dia(8), pago_em: dia(8), valor: "390" }, { descricao: "Contador TESTE", vencimento: dia(12), pago_em: dia(12), valor: "1200" }] });
api.fluxoResumo = async () => ({ a_receber: "12000.00", vencido: "0.00" });
api.caixaContas = async () => ({ contas: [{ ativa: true, saldo_hoje: "8200" }] });
api.caixaMovimentos = async () => ({ movimentos: [3, 6, 9, 13, 17, 20, 24, 28].flatMap((n, i) => [{ id: `e${n}`, data: dia(n), valor: String(3000 + i * 900), descricao: "Sinal TESTE" }, { id: `s${n}`, data: dia(n), valor: String(-(1800 + ((i * 7) % 5) * 800)), descricao: "Fornecedor TESTE" }]) });
api.painel = async () => ({ meses: Array.from({ length: Number(hoje.slice(5, 7)) }, (_, i) => ({ mes: `${ano}-${String(i + 1).padStart(2, "0")}`, nf_total: 9000 + ((i * 5) % 7) * 3000 })) });

const espera = () => new Promise((r) => setTimeout(r, 60));
const tem = (v, ...xs) => { for (const s of xs) if (!v.textContent.includes(s)) throw new Error(`falta: ${s}`); };
async function percorrer(v) {
  localStorage.clear();
  await telaInicio(v);
  await espera();
  const clicar = async (t) => { [...v.querySelectorAll("button")].find((b) => b.textContent === t).click(); await espera(); };
  const semNulo = () => { if (/undefined|NaN|\bnull\b/.test(v.textContent)) throw new Error("texto ruim"); };
  tem(v, "Vendas acumuladas", "do ponto de equilíbrio", "Para onde foram as propostas", "Funil", "Para onde vai o dinheiro", "Saldo em conta"); semNulo();
  if (v.querySelectorAll(".gr").length < 2) throw new Error("os gráficos não desenharam");
  for (const s of ["Diário", "Anual", "Mensal"]) { await clicar(s); tem(v, "Vendas acumuladas"); semNulo(); }
  const palco = v.querySelector(".gr-palco");
  palco.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
  if (palco.querySelector(".gr-dica").hidden) throw new Error("a dica do gráfico não apareceu");
  v.querySelector("button.db-cartao").click(); await espera();
  if (!v.querySelector(".db-folha").open) throw new Error("a lista não abriu");
  tem(v, "Obras fechadas"); semNulo();
  v.querySelector(".db-fechar").click();
  await clicar("Ponto de equilíbrio"); tem(v, "Obras que faltam", "De onde vem a meta"); semNulo();
  await clicar("Comercial"); tem(v, "Fechou ou não fechou", "Obra média", "Maiores vendas"); semNulo();
  await clicar("Financeiro"); tem(v, "Entrou e saiu do caixa", "Em atraso", "Vendido e faturado"); semNulo();
  v.querySelector(".ini-seta").click(); await espera(); semNulo();
  await clicar("Hoje"); await clicar("Visão geral");
}
rodar(percorrer);
