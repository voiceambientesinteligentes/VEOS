// Tela inicial com dados TESTE: as tres abas, as tres visoes e o caminho sem dados de caixa.
import { api } from "../js/data/api.js";
import { telaInicio } from "../js/ui/views/inicio.js";
import { ORCAMENTOS, PLANO, RESPOSTAS } from "./_cfo_dados.js";
import { hojeSP } from "../js/domain/dia.js";
import { rodar } from "./_kit.js";

const hoje = hojeSP();
const orc = structuredClone(ORCAMENTOS);
orc.orcamentos[0].data = hoje;
api.cfoFormulario = async () => ({ respostas: structuredClone(RESPOSTAS) });
api.cfoOrcamentos = async () => orc;
api.cfoPainel = async () => ({ leadsPorMes: {}, negociosPorMes: {} });
api.plano = async () => structuredClone(PLANO);
api.comercialOrcamentos = async () => ({ orcamentos: [{ id: "a", numero: "ORC-T1", cliente_nome: "Cliente TESTE com nome comprido para quebrar a linha", valor_total: "18500", estado: "enviado", criado_em: `${hoje}T12:00:00Z` }] });
api.funil = async () => ({ registros: [{ tipo: "oportunidade", estado: "proposta", titulo: "Apartamento TESTE" }] });
api.fluxoPedidos = async () => ({ pedidos: [{ id: "p", numero: "PED-00001", cliente_nome: "Casa TESTE", estado: "confirmado", valor_total: "42000" }] });
api.contasPagar = async (e) => ({ contas: e === "aberta" ? [{ descricao: "Aluguel TESTE", vencimento: hoje, valor: "3500" }] : [] });
api.fluxoResumo = async () => ({ a_receber: "12000.00", vencido: "0.00" });
api.caixaContas = async () => ({ contas: [{ ativa: true, saldo_hoje: "8200" }] });
api.caixaMovimentos = async () => ({ movimentos: [{ id: "1", data: hoje, valor: "5000", descricao: "Sinal TESTE" }, { id: "2", data: hoje, valor: "-1200.50", descricao: "Fornecedor TESTE" }] });
api.painel = async () => ({ meses: [{ mes: hoje.slice(0, 7), nf_total: 9000 }] });

const espera = () => new Promise((r) => setTimeout(r, 60));
const tem = (v, ...xs) => { for (const s of xs) if (!v.textContent.includes(s)) throw new Error(`falta: ${s}`); };
rodar(async (v) => {
  localStorage.clear();
  await telaInicio(v);
  const clicar = async (t) => { [...v.querySelectorAll("button")].find((b) => b.textContent === t).click(); await espera(); };
  const semNulo = () => { if (/undefined|NaN|\bnull\b/.test(v.textContent)) throw new Error("texto ruim"); };
  tem(v, "Ponto de equilíbrio", "Obras para empatar", "Obras que faltam", "Dia útil", "De onde vem a meta"); semNulo();
  for (const s of ["Diário", "Anual", "Mensal"]) { await clicar(s); tem(v, "Obras fechadas"); semNulo(); }
  await clicar("Comercial");
  tem(v, "Não fechadas", "Obras em andamento", "Casa TESTE", "Apartamento TESTE"); semNulo();
  await clicar("Financeiro");
  tem(v, "Entrou no caixa", "Saldo em conta", "Aluguel TESTE", "Sinal TESTE"); semNulo();
  v.querySelector(".ini-seta").click(); await espera(); tem(v, "Contas a pagar"); semNulo();
  await clicar("Hoje"); await clicar("Ponto de equilíbrio");
});
