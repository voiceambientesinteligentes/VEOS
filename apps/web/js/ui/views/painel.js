// PAINEL EXECUTIVO (Visao geral, direcao e financas): vendas aceitas, faturado, caixa previsto x
// recebido, pedidos com margem bruta orcada, funil do VEOS, receita recorrente, orcamentos por situacao e alertas.
// Dado ausente aparece como lacuna explicada, nunca como zero.
import { api } from "../../data/api.js";
import { formatBRL } from "../../domain/format.js";
import { h, method, panel, stamp, stat, table } from "../dom.js";
import { barrasMensais } from "../grafico.js";
import { margemEstimada, resumoPainel, rotuloMes, soma } from "../../domain/painel.js";
import { montarQuadro } from "../../domain/funil.js";
import { painelReceitaRecorrente } from "./contratos.js";

const SIT = { accepted: "Aceitos", draft: "Rascunho", sent: "Enviados", declined: "Recusados", expired: "Expirados", invoiced: "Faturados" };

import { SEV_ROTULO, SEV_TOM, setorPorId } from "../componentes.js";

const brl = (v) => (v === null || v === undefined ? "—" : formatBRL(String(Number(v).toFixed(2))));
const mil = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace(".", ",")} mi` : v >= 1e3 ? `${Math.round(v / 1e3)} mil` : String(Math.round(v)));
const pctBR = (v) => `${String(v).replace(".", ",")}%`;

/** Anos que dao para abrir com um toque: o atual e os tres anteriores. */
function seletorDePeriodo(anoHoje, atual) {
  const item = (rotulo, href, ativo) => h("a", { class: "funil-chip", href, "aria-current": ativo ? "page" : null }, rotulo);
  return h("nav", { class: "row painel-periodo", "aria-label": "Período do painel" },
    item("Últimos 12 meses", "#/visao", !atual),
    [0, 1, 2, 3].map((n) => anoHoje - n).map((a) => item(String(a), `#/visao?ano=${a}`, atual === a)));
}

/** Resultado de UM periodo (ano ou intervalo): so o que e daquele periodo; funil, alertas e recorrencia sao de hoje e ficam de fora. */
function resultadoDoPeriodo(p) {
  const r = p.resumo, c = r.comparacao, m = r.margem_bruta_estimada;
  const antes = c && c.vendas_qtd ? `${c.variacao_pct === null ? "" : `${c.variacao_pct > 0 ? "+" : ""}${pctBR(c.variacao_pct)} sobre `}um ano antes (${c.vendas_qtd} venda${c.vendas_qtd > 1 ? "s" : ""}, ${brl(c.vendas_total)})` : "sem vendas registradas um ano antes";
  const linhas = p.meses.filter((x) => x.vendas_qtd).map((x) => { const e = margemEstimada([x]); return [rotuloMes(x.mes), String(x.vendas_qtd), brl(x.vendas_total), e ? pctBR(e.pct) : "sem custo"]; });
  return [
    h("p", { class: "painel-frase" }, h("strong", null, `Resultado de ${p.periodo.rotulo}: `), r.frase),
    h("div", { class: "grid-4" },
      stat("Vendas fechadas", brl(r.vendas_total), antes),
      stat("Ticket médio", brl(r.ticket_medio), r.melhor_mes ? `melhor mês: ${rotuloMes(r.melhor_mes.mes)}, ${brl(r.melhor_mes.vendas_total)}` : "sem vendas no período"),
      stat("Margem bruta estimada", m ? pctBR(m.pct) : "sem dados", m ? `${brl(m.lucro_bruto)} sobre ${pctBR(m.cobertura_pct)} das vendas (itens com custo cadastrado)` : "os itens vendidos não têm custo cadastrado"),
      stat("Conversão de orçamentos", r.conversao_pct === null ? "—" : `${r.conversao_pct}%`, r.orcamentos_decididos ? `de ${r.orcamentos_decididos} decididos no período` : "sem orçamentos decididos")),
    panel({ title: "Vendas fechadas por mês" },
      barrasMensais({ titulo: "Vendas fechadas por mês", meses: p.meses.map((x) => x.mes), series: [{ nome: "Vendas fechadas", valores: p.meses.map((x) => x.vendas_total) }], formatar: brl, compacto: mil }),
      linhas.length ? h("details", null, h("summary", null, "Vendas e margem por mês"), table({ caption: "Vendas por mês", head: ["Mês", "Vendas", "Total", "Margem estimada"], align: ["", "r", "r", "r"], rows: linhas })) : null),
    p.tem_parcelas ? panel({ title: "Caixa: previsto × recebido", subtitle: "Parcelas dos pedidos do VEOS." },
      barrasMensais({ titulo: "Caixa previsto e recebido por mês", meses: p.meses.map((x) => x.mes), series: [{ nome: "Previsto", valores: p.meses.map((x) => x.caixa_previsto) }, { nome: "Recebido", valores: p.meses.map((x) => x.caixa_recebido) }], formatar: brl, compacto: mil })) : null,
    p.orcamentos.length ? panel({ title: "Orçamentos do período por situação" },
      table({ caption: "Orçamentos", head: ["Situação", "Qtd.", "Total"], align: ["", "r", "r"], rows: p.orcamentos.map((o) => [SIT[o.status] ?? o.status, String(o.qtd), brl(o.total)]) })) : null,
    r.lacunas.length ? panel({ title: "O que não está registrado" }, h("ul", { class: "stack-s" }, r.lacunas.map((l) => h("li", null, l)))) : null,
    method("Fontes e limites", `Período: ${p.de.split("-").reverse().join("/")} a ${p.ate.split("-").reverse().join("/")}.`,
      "Venda fechada = orçamento aceito ou faturado: os antigos do Zoho Books (data do orçamento) e os do VEOS (data do aceite).", m ? m.nota : null),
  ];
}

export async function telaPainel(root, periodo = {}) {
  if (periodo.ano || periodo.de) {
    const p = await api.painel(periodo);
    root.append(seletorDePeriodo(Number(p.periodo.hoje.slice(0, 4)), p.periodo.ano), ...resultadoDoPeriodo(p).filter(Boolean));
    return;
  }
  const [p, funil, contratos] = await Promise.all([api.painel(), api.funil().catch(() => null), api.contratosSuporte().catch(() => null)]);
  const etapas = funil ? montarQuadro(funil.registros, funil.atividades, "oportunidade").filter((c) => c.cartoes.length) : [];
  const r = resumoPainel(p);
  const meses = p.meses.map((m) => m.mes);
  const alertasPorSetor = Object.entries(p.alertas.reduce((acc, a) => {
    (acc[a.setor] ??= {})[a.severidade] = a.qtd;
    return acc;
  }, {}));

  root.append(
    seletorDePeriodo(Number((p.periodo?.hoje ?? p.ate).slice(0, 4)), null),
    h("div", { class: "grid-4" },
      stat("Vendas aceitas (12 meses)", brl(r.vendas12), `orçamentos aceitos (Zoho Books e VEOS) · últimos 3 meses: ${brl(r.vendas3)}`),
      stat("Faturado (12 meses)", r.faturado12 === null ? "sem dados" : brl(r.faturado12), p.tem_nf || p.tem_faturas_zoho ? "notas registradas no VEOS + faturas do Zoho" : "nenhuma NF registrada e o Books não tem faturas"),
      stat("A receber", brl(p.a_receber?.aberto), p.a_receber?.vencido ? `vencido: ${brl(p.a_receber.vencido)}` : p.tem_parcelas ? "nada vencido" : "sem parcelas de pedidos"),
      stat("Conversão de orçamentos", r.conversao === null ? "—" : `${r.conversao}%`, r.totalFechados ? `aceitos ÷ (aceitos + recusados + expirados), ${r.totalFechados} decididos em 12 meses` : "sem orçamentos decididos")),
    panel({ title: "Vendas aceitas por mês", subtitle: "Orçamentos aceitos: os antigos do Zoho Books (data do orçamento) e os do VEOS (data do aceite)." },
      barrasMensais({ titulo: "Vendas aceitas por mês", meses, series: [{ nome: "Vendas aceitas", valores: p.meses.map((m) => m.vendas_total) }], formatar: brl, compacto: mil })),
    panel({ title: "Caixa: previsto × recebido", subtitle: "Parcelas dos pedidos do VEOS: previsto pelo vencimento, recebido pela data do recebimento." },
      p.tem_parcelas
        ? barrasMensais({ titulo: "Caixa previsto e recebido por mês", meses, series: [{ nome: "Previsto", valores: p.meses.map((m) => m.caixa_previsto) }, { nome: "Recebido", valores: p.meses.map((m) => m.caixa_recebido) }], formatar: brl, compacto: mil })
        : h("p", { class: "result-empty" }, "Ainda não há pedidos com parcelas no VEOS. O gráfico aparece quando o primeiro pedido for criado (Operação → Pedidos).")),
    panel({ title: "Faturado por mês", subtitle: "Notas fiscais registradas no VEOS (emissão manual) e faturas do Zoho Books." },
      p.tem_nf || p.tem_faturas_zoho
        ? barrasMensais({ titulo: "Faturado por mês", meses, series: [{ nome: "Faturado", valores: p.meses.map((m) => soma([m.nf_total, m.faturas_zoho_total])) }], formatar: brl, compacto: mil })
        : h("p", { class: "result-empty" }, "Lacuna: nenhuma nota fiscal registrada no VEOS e o Zoho Books não tem faturas. O faturamento passa a aparecer quando as NFs dos pedidos forem registradas.")),
    h("div", { class: "grid-2" },
      panel({ title: "Pedidos (12 meses)", subtitle: "Pedidos não cancelados." },
        p.pedidos.qtd
          ? h("div", { class: "stack-s" },
            h("p", null, `${p.pedidos.qtd} pedido(s) · ${brl(p.pedidos.valor)}`),
            h("p", null, "Margem bruta orçada: ", p.pedidos.margem_bruta_orcada_pct === null ? "— (sem custo informado)" : h("strong", null, `${String(p.pedidos.margem_bruta_orcada_pct).replace(".", ",")}%`),
              ` (${p.pedidos.qtd_com_custo} com custo)`),
            h("p", { class: "field-hint" }, "Preço − custo direto, sobre o preço. Não é a margem de contribuição oficial da Política V1 (que desconta impostos, comissão e provisão); a margem realizada depende de compras e horas (backlog P1.9)."))
          : h("p", { class: "result-empty" }, "Nenhum pedido criado no VEOS ainda.")),
      panel({ title: "Funil comercial", subtitle: "Negócios do VEOS por etapa.", actions: h("a", { class: "btn btn-ghost", href: "#/funil" }, "Abrir o funil") },
        !funil ? h("p", { class: "result-empty" }, "Sem acesso ao funil.")
          : etapas.length
            ? table({ caption: "Negócios por etapa", head: ["Etapa", "Negócios", "Valor"], align: ["", "r", "r"],
              rows: etapas.map((c) => [c.rotulo, String(c.cartoes.length), c.total === null ? "sem dados" : `${brl(c.total)}${c.sem_valor ? ` (+${c.sem_valor} sem valor)` : ""}`]) })
            : h("p", { class: "result-empty" }, "Nenhum negócio no funil ainda. Use Vender → Funil → + Adicionar negócio."))),
    contratos ? painelReceitaRecorrente(contratos, { link: true }) : null,
    h("div", { class: "grid-2" },
      panel({ title: "Orçamentos por situação (12 meses)", subtitle: "Zoho Books e VEOS." },
        table({ caption: "Orçamentos", head: ["Situação", "Qtd.", "Total"], align: ["", "r", "r"], rows: p.orcamentos.map((o) => [SIT[o.status] ?? o.status, String(o.qtd), brl(o.total)]) })),
      panel({ title: "Alertas ativos por setor", subtitle: "Regras vivas, fluxo, Biblioteca e saúde do sistema." },
        alertasPorSetor.length
          ? h("ul", { class: "list-plain stack-s" }, alertasPorSetor.map(([setor, sev]) => h("li", { class: "row" },
            h("a", { href: `#/setor/${setor}` }, setorPorId[setor] ? `${setorPorId[setor].sigla} · ${setorPorId[setor].nome}` : setor),
            ["CRITICO", "ALTO", "MEDIO", "INFO"].filter((k) => sev[k]).map((k) => stamp(`${sev[k]} ${SEV_ROTULO[k]}`, SEV_TOM[k])))))
          : h("p", { class: "notice notice-ok" }, "Nenhum alerta ativo."))),
    method("Fontes e limites", `Período: ${p.de.split("-").reverse().join("/")} a ${p.ate.split("-").reverse().join("/")}.`,
      "Vendas e orçamentos: orçamentos do VEOS + espelho do Zoho Books (sincronização automática). Funil e receita recorrente: VEOS (negócios e contratos de suporte). Pedidos, parcelas e NF: fluxo do VEOS.",
      "Valores sem dado aparecem como “—” ou como lacuna explicada; nada é estimado."),
  );
}
