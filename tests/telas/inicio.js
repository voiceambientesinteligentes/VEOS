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
api.painel = async () => ({ meses: Array.from({ length: Number(hoje.slice(5, 7)) }, (_, i) => ({ mes: `${ano}-${String(i + 1).padStart(2, "0")}`, nf_total: 9000 + ((i * 5) % 7) * 3000, vendas_total: 20000 + i * 900, venda_com_custo: 19000 + i * 800, custo_estimado: i === 8 ? 41000 : 11000 + ((i * 3) % 5) * 900 })) });

// o que decidir e o que falta informar (30/12/2026)
const naFrente = (n) => { const [a, m] = hoje.split("-").map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); }, gravadas = [];
for (const [i, d] of [12, 55, 130, 240, 300].entries()) orc.orcamentos.push(venda(60 + i, hojeSP(-d), 21000 + i * 9000, "draft"));
api.clientes = async () => ({ clientes: [{ id: "c1", codigo: "CLI-T1", nome: "Obra TESTE 1", parceiro: "Arquiteta TESTE", origem: "indicacao_arquiteto" }, { id: "c2", codigo: "CLI-T2", nome: `Obra TESTE ${Number(hoje.slice(5, 7))}`, origem: "instagram" }] });
api.radar = async () => ({ alertas: [{ severidade: "ALTO", titulo: "Proposta TESTE parada", mensagem: "Ligar para o cliente" }], tarefas: [{ titulo: "Tarefa TESTE", prazo: hojeSP(-3) }] });
api.caixaPrevisao = async () => ({ mes_atual: naFrente(0), meses: Array.from({ length: 7 }, (_, i) => ({ mes: naFrente(i), entradas_previstas: i < 2 ? 6000 : 0, saidas_previstas: 13000 + (i === 1 ? 6000 : 0) })) });
api.agendaEventos = async () => ({ eventos: [{ titulo: "Visita TESTE", inicio: `${hoje}T14:00:00-03:00` }] });
api.instalacoes = async () => ({ instalacoes: [{ codigo: "INS-T1", cliente: { nome: "Casa TESTE" }, pendencias: ["anexar a planta"] }] });
api.caixaRecorrentes = async () => ({ recorrentes: [{ ativa: true, descricao: "Aluguel TESTE", valor: "3500", plano_conta: "4.2" }] });
// recebimentos avulsos: um atrasado, um da semana e uma serie que fecha com a ultima venda do mes
const avulsa = (id, cliente_nome, valor, vencimento, grupo = id, parcela = 1, parcelas = 1) => ({ id, grupo, cliente_nome, descricao: "Parcelas TESTE", valor: String(valor), vencimento, estado: "aberta", parcela, parcelas, venda_numero: null });
const totalUm = orc.orcamentos.find((o) => o.numero === `EST-V${Number(hoje.slice(5, 7))}`).total;
api.contasReceber = async () => ({ contas: [avulsa("r1", "Cliente atrasado TESTE", 3200, hojeSP(-9)), avulsa("r2", "Cliente da semana TESTE", 1500, hojeSP(3)), ...[1, 2, 3, 4].map((n) => avulsa(`r3${n}`, "Obra parcelada TESTE", totalUm / 4, hojeSP(20 + n * 30), "g3", n, 4))] });
api.fluxoParcelas = async () => ({ parcelas: [{ id: "pp", numero: 2, descricao: "Entrega", valor: "9000", vencimento: hojeSP(15), pedido: { numero: "PED-00001", cliente_nome: "Casa TESTE", estado: "confirmado" } }] });
api.cfoSalvarSecao = async (secao, dados) => { gravadas.push([secao, dados]); RESPOSTAS[secao] = { dados }; return { id: "t" }; };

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
  for (const s of ["6 meses", "1 ano", "Trimestre"]) { await clicar(s); tem(v, "Vendas acumuladas"); semNulo(); }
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
  // o traco vermelho: digitar a meta grava a secao sem apagar o resto dela e o painel passa a mostrar a meta
  await clicar("Hoje"); await clicar("Visão geral"); tem(v, "Precisa de você", "Digite a meta");
  const antes = structuredClone(RESPOSTAS.metas?.dados ?? {});
  [...v.querySelectorAll(".db-em-falta")].find((b) => b.textContent.includes("Digite a meta")).click(); await espera();
  const janela = v.querySelector(".db-popup");
  if (!janela.open) throw new Error("a janela de digitar não abriu");
  janela.querySelector("form").requestSubmit(); await espera();
  if (gravadas.length || !janela.open) throw new Error("gravou sem valor");
  janela.querySelector("#pf-meta").value = "90.000"; janela.querySelector("form").requestSubmit(); await espera(); await espera();
  if (janela.open || gravadas[0]?.[0] !== "metas" || gravadas[0][1].meta_vendas_mes !== "30000,00") throw new Error("a meta não foi gravada");
  for (const k of Object.keys(antes)) if (k !== "meta_vendas_mes" && gravadas[0][1][k] !== antes[k]) throw new Error(`apagou ${k}`);
  tem(v, "90.000", "Painel atualizado"); semNulo();
  await clicar("Hoje"); await clicar("Visão geral");
}
rodar(percorrer);
