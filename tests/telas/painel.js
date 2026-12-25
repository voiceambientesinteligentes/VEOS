import { api } from "../js/data/api.js";
import { telaPainel } from "../js/ui/views/painel.js";
import { resumoPeriodo } from "../js/domain/painel.js";
import { rodar } from "./_kit.js";

const cheio = location.hash === "#cheio";
const meses = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(Date.UTC(2025, 10 + i, 1));
  const v = cheio ? (i % 4 === 0 ? null : 20000 + i * 9000) : null;
  return { mes: d.toISOString().slice(0, 7), vendas_qtd: v ? 2 : 0, vendas_total: v, nf_total: cheio && i > 8 ? 30000 : null, faturas_zoho_total: null,
    caixa_previsto: cheio && i > 7 ? 25000 + i * 1000 : null, caixa_recebido: cheio && i > 8 && i < 11 ? 20000 : null };
});
const anoPedido = [];
api.painel = async (periodo) => (periodo ? doAno(periodo) : {
  de: "2025-11-01", ate: "2026-10-01", meses, tem_faturas_zoho: false, tem_nf: cheio, tem_parcelas: cheio,
  pedidos: cheio ? { qtd: 3, valor: 90000, custo: 54000, qtd_com_custo: 3, margem_bruta_orcada_pct: 40, por_estado: { entregue: 2 } } : { qtd: 0, valor: null, custo: null, qtd_com_custo: 0, margem_bruta_orcada_pct: null, por_estado: {} },
  a_receber: cheio ? { aberto: 45000, vencido: 5000 } : { aberto: null, vencido: null },
  orcamentos: [{ status: "draft", qtd: 89, total: 900000 }, { status: "accepted", qtd: 45, total: 1200000 }, { status: "declined", qtd: 32, total: 500000 }, { status: "expired", qtd: 5, total: 10000 }],
  funil_crm: [{ etapa: "Análise de Necessidades", qtd: 1, valor: null, probabilidade: 30 }, { etapa: "Ganho", qtd: 1, valor: null, probabilidade: 100 }],
  alertas: cheio ? [{ setor: "financas", severidade: "ALTO", qtd: 2 }, { setor: "tecnologia", severidade: "MEDIO", qtd: 1 }] : [],
});

/** Painel de um ano: as contas de verdade (domain/painel.js) sobre meses ficticios. */
function doAno(periodo) {
  anoPedido.push(periodo.ano);
  const m = (ano) => Array.from({ length: 12 }, (_, i) => ({ mes: `${ano}-${String(i + 1).padStart(2, "0")}`, vendas_qtd: cheio && i % 3 === 0 ? 1 : 0, vendas_total: cheio && i % 3 === 0 ? 50000 : null, venda_com_custo: cheio && i % 3 === 0 ? 50000 : null, custo_estimado: cheio && i % 3 === 0 ? 30000 : null, nf_total: null, faturas_zoho_total: null, caixa_previsto: null, caixa_recebido: null }));
  const base = (ano) => ({ de: `${ano}-01-01`, ate: `${ano}-12-31`, meses: m(ano), tem_faturas_zoho: false, tem_nf: false, tem_parcelas: false, pedidos: { qtd: 0 }, a_receber: {}, orcamentos: cheio ? [{ status: "accepted", qtd: 4, total: 200000 }, { status: "declined", qtd: 4, total: 90000 }] : [], funil_crm: [], alertas: [] });
  const p = base(2025), antes = base(2024);
  if (cheio) antes.meses[0].vendas_total = 150000; // um ano antes: 300 mil
  return { ...p, periodo: { de: p.de, ate: p.ate, rotulo: "2025", ano: 2025, hoje: "2026-12-25" }, resumo: resumoPeriodo(p, antes) };
}

const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
api.funil = async () => ({ registros: cheio ? [{ id: "r1", tipo: "oportunidade", titulo: "Projeto TESTE", estado: "proposta", valor: "90000.00", dados: {} }, { id: "r2", tipo: "oportunidade", titulo: "Projeto TESTE 2", estado: "proposta", valor: null, dados: {} }] : [], atividades: [], pessoas: [] });
api.contratosSuporte = async () => (cheio
  ? { contratos: [{ id: "c1", estado: "ativo", valor_mensal: "1200.00", inicio: "2026-01-01", fim: null }], cobrancas: [{ contrato_id: "c1", competencia: `${hoje.slice(0, 7)}-01`, vencimento: hoje, estado: "aberta", valor: "1200.00" }] }
  : { contratos: [], cobrancas: [] });

rodar(async (v) => {
  await telaPainel(v);
  const t = v.textContent;
  if (!t.includes("55%")) throw new Error("conversao 45/(45+32+5)=55% ausente");
  if (cheio) {
    if (v.querySelectorAll("svg.grafico").length !== 3) throw new Error("esperava 3 graficos");
    if (!v.querySelector(".grafico-legenda")) throw new Error("legenda do caixa ausente");
    if (!t.includes("40%")) throw new Error("margem bruta ausente");
    for (const x of ["Funil comercial", "Proposta", "R$ 90.000,00 (+1 sem valor)", "Receita recorrente prevista", "R$ 1.200,00"]) if (!t.includes(x)) throw new Error(`falta: ${x}`);
  } else {
    if (v.querySelectorAll("svg.grafico").length !== 1) throw new Error("so vendas deveria ter grafico");
    if (!t.includes("Lacuna: nenhuma nota fiscal")) throw new Error("lacuna do faturamento ausente");
    for (const x of ["Nenhum negócio no funil ainda", "Sem dados: nenhum contrato de suporte"]) if (!t.includes(x)) throw new Error(`falta: ${x}`);
  }
  // os anos a um toque, com os 12 meses marcados
  const anos = [...v.querySelectorAll(".painel-periodo a")];
  if (anos.length !== 5 || anos[0].getAttribute("aria-current") !== "page" || anos[2].getAttribute("href") !== "#/visao?ano=2025") throw new Error("seletor de ano incompleto");
  // resultado de 2025: so o que e do ano
  v.replaceChildren();
  await telaPainel(v, { ano: "2025" });
  const a = v.textContent;
  if (anoPedido.join() !== "2025") throw new Error("não pediu o ano ao servidor");
  if (a.includes("Funil comercial") || a.includes("Alertas ativos")) throw new Error("o ano fechado mostrou o que é de hoje");
  for (const x of cheio ? ["Resultado de 2025: ", "4 vendas, R$ 200.000,00", "R$ 50.000,00", "40%", "-33,3% sobre um ano antes (4 vendas, R$ 300.000,00)", "50%", "Vendas e margem por mês", "O que não está registrado"] : ["Nenhuma venda fechada registrada neste período.", "sem vendas registradas um ano antes"]) if (!a.replaceAll("\u00a0", " ").includes(x)) throw new Error(`falta no ano: ${x}`);
  if (v.querySelector('.painel-periodo a[aria-current="page"]')?.textContent !== "2025") throw new Error("2025 deveria estar marcado");
});
