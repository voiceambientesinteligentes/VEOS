// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/inicio_decisao.js - nao editar a mao.
// O QUE DECIDIR (30/12/2026): as contas do painel que apontam o proximo passo (parados, margem, proximos meses, de onde vem a venda,
// o que precisa do dono hoje) e a lista dos numeros que so ele pode informar. A tela e os diretores (ferramenta numeros_que_faltam) usam a mesma.
// Sem DOM. O que ninguem informou fica null, nunca zero.
import { numeroBR } from "./formulario_cfo.js";
import { margemEstimada } from "./painel.js";
import { ORIGENS } from "./clientes.js";

const r2 = (v) => Math.round(v * 100) / 100;
const soma = (xs, f) => r2(xs.reduce((t, x) => t + (Number(f(x)) || 0), 0));
const dias = (de, ate) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
const chave = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// ---------------------------------------------------------------- o que falta informar
/** Cada numero que so o dono sabe: o convite que aparece no lugar do valor e o diretor que cuida dele. */
export const FALTAS = {
  meta: { nome: "Meta de vendas", digite: "Digite a meta", diretor: "vendas", serve: "dizer se o mês vai bem e quantas obras faltam" },
  fixos: { nome: "Custos fixos e sua retirada", digite: "Digite os custos fixos", diretor: "financas", serve: "calcular o ponto de equilíbrio" },
  impostos: { nome: "Impostos", digite: "Digite os impostos", diretor: "financas", serve: "saber a margem e o preço certos" },
  saldo: { nome: "Saldo em conta", digite: "Digite o saldo", diretor: "financas", serve: "prever o caixa dos próximos meses" },
  recebimentos: { nome: "Faturado e recebido", digite: "Digite o que recebeu", diretor: "financas", serve: "saber quanto ainda vai entrar" },
  negocio: { nome: "Negócios no funil", digite: "Digite um negócio", diretor: "vendas", serve: "prever as próximas vendas" },
  origem: { nome: "De onde veio a venda", digite: "Digite quem indicou", diretor: "vendas", serve: "saber qual arquiteto traz obra" },
  parados: { nome: "Orçamentos sem resposta", digite: "Diga o que aconteceu", diretor: "vendas", serve: "separar o que ainda dá para vender" },
};
export const DIRETORES = { financas: "Diretor financeiro", vendas: "Diretor comercial", operacoes: "Diretor de operações" };

/** O que falta, na ordem em que mais ajuda. Campo undefined = nao deu para conferir, entao nao cobra. */
export function faltasDoPainel({ p, impostoSimulado, saldo, semInformar, negocios, semOrigem } = {}) {
  const r = [];
  if (p && !(p.metas?.meta_vendas_mes > 0)) r.push("meta");
  if (p && !(p.fixos > 0)) r.push("fixos");
  if (saldo === null) r.push("saldo");
  if (semInformar > 0) r.push("recebimentos");
  if (negocios === 0) r.push("negocio");
  if (semOrigem > 0) r.push("origem");
  if (impostoSimulado) r.push("impostos");
  return r.map((id) => ({ id, ...FALTAS[id] }));
}

// ---------------------------------------------------------------- comercial
export const IDADES = [["ate30", "Até 30 dias", 30], ["ate90", "De 31 a 90 dias", 90], ["ate180", "De 91 a 180 dias", 180], ["mais", "Mais de 180 dias", Infinity]];
/** Orcamentos em rascunho, por tempo parado. Sai da lista o que ele ja disse que nao fechou ou era so outra versao. */
export function parados(orcamentos, porOrcamento = {}, hoje) {
  const lista = orcamentos.filter((o) => o.situacao === "rascunho" && o.total > 0 && !porOrcamento[o.numero]?.situacao)
    .map((o) => ({ ...o, dias: Math.max(0, dias(o.dia, hoje)) })).sort((a, b) => b.total - a.total);
  let de = -1;
  const faixas = IDADES.map(([id, nome, ate]) => { const xs = lista.filter((o) => o.dias > de && o.dias <= ate); de = ate; return { id, nome, lista: xs, total: soma(xs, (o) => o.total) }; });
  return { lista, total: soma(lista, (o) => o.total), faixas };
}

/** A importacao do Zoho marcou todo mundo como "cliente antigo": isso nao diz quem trouxe a venda, entao a origem continua faltando. */
export const origemDaImportacao = (c) => c?.origem === "cliente_antigo_reativacao" && Boolean(c.zoho_contact_id) && !c.parceiro?.trim();
/** Vendas do periodo por quem trouxe: o parceiro da ficha do cliente; sem parceiro, como ele chegou; sem nada, "sem origem". */
export function origens(fechadas, clientes = []) {
  const ficha = new Map(clientes.map((c) => [chave(c.nome), c])), grupos = new Map(), sem = [];
  for (const o of fechadas) {
    const c = ficha.get(chave(o.cliente)) ?? null, nome = c?.parceiro?.trim() || (origemDaImportacao(c) ? null : ORIGENS.find(([id]) => id === c?.origem)?.[1]);
    if (!nome) { sem.push({ ...o, ficha: c }); continue; }
    const g = grupos.get(chave(nome)) ?? { nome, parceiro: Boolean(c.parceiro?.trim()), lista: [] };
    g.lista.push(o); grupos.set(chave(nome), g);
  }
  return { grupos: [...grupos.values()].map((g) => ({ ...g, total: soma(g.lista, (o) => o.total) })).sort((a, b) => b.total - a.total), sem, totalSem: soma(sem, (o) => o.total) };
}

// ---------------------------------------------------------------- financeiro
/** Margem bruta estimada do periodo (o dia usa o mes dele): venda menos o custo dos itens, antes de imposto e comissao. */
export const margemDoPeriodo = (meses, visao, ref) => margemEstimada((meses ?? []).filter((m) => m.mes.startsWith(ref.slice(0, visao === "ano" ? 4 : 7))));
/** Venda e custo dos mesmos itens, mes a mes, e os meses em que o custo passou da venda (cadastro para conferir). */
export function serieMargem(meses, chaves) {
  const de = new Map((meses ?? []).map((m) => [m.mes, m])), v = (k, c) => { const x = Number(de.get(k)?.[c]); return x > 0 ? x : null; };
  const venda = chaves.map((k) => v(k, "venda_com_custo")), custo = chaves.map((k) => v(k, "custo_estimado"));
  return { chaves, venda, custo, noVermelho: chaves.filter((_, i) => venda[i] && custo[i] > venda[i]) };
}

/**
 * O dinheiro de cada venda fechada que nao virou pedido no VEOS (com pedido, valem as parcelas e notas dele): o que o dono informou.
 * porOrcamento = secao 9 do Formulario do CFO: { faturado, recebido, a_receber, a_receber_em }.
 */
export function dinheiroDasVendas(vendas, porOrcamento = {}, pedidos = []) {
  const comPedido = new Set(pedidos.filter((x) => x.estado !== "cancelado").map((x) => x.orcamento_numero).filter(Boolean));
  const lista = vendas.filter((o) => !comPedido.has(o.numero)).map((o) => {
    const d = porOrcamento[o.numero] ?? {}, n = (k) => numeroBR(d[k]);
    return { ...o, faturado: n("faturado"), recebido: n("recebido"), aReceber: n("a_receber"), aReceberEm: d.a_receber_em || null };
  });
  const total = (k) => { const xs = lista.filter((x) => x[k] !== null); return xs.length ? soma(xs, (x) => x[k]) : null; };
  return { lista, faturado: total("faturado"), recebido: total("recebido"), aReceber: total("aReceber"), semInformar: lista.filter((x) => x.recebido === null && x.aReceber === null) };
}
/** Soma que respeita o "nao sei": so e null quando nenhum dos lados sabe. */
export const juntar = (a, b) => (a === null || a === undefined ? b ?? null : b === null || b === undefined ? a : r2(Number(a) + Number(b)));

/**
 * Contas fixas dos meses que o VEOS ainda nao gerou (ele cria uns 100 dias a frente): sem elas, os ultimos meses pareceriam sem gasto.
 * Conta so depois do ultimo mes ja gerado de cada uma, para nao somar duas vezes; divida para na ultima parcela.
 */
export function fixasNaoGeradas(chaves, { recorrentes = [], abertas = [] } = {}, hoje) {
  const n = (k) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)), horizonte = new Date(Date.parse(`${hoje}T12:00:00Z`) + 100 * 86_400_000).toISOString().slice(0, 7);
  const ativas = recorrentes.filter((r) => r.ativa && r.inicio).map((r) => {
    const ultimo = abertas.filter((c) => c.recorrente_id === r.id).map((c) => c.competencia ?? c.vencimento.slice(0, 7)).sort().at(-1);
    return { valor: Number(r.valor) || 0, de: Math.max(n(r.inicio), n(ultimo ?? horizonte) + 1), ate: r.parcelas ? n(r.inicio) + Number(r.parcelas) - 1 : Infinity };
  });
  return chaves.map((k) => soma(ativas.filter((r) => n(k) >= r.de && n(k) <= r.ate), (r) => r.valor));
}
/** Entradas e saidas previstas do mes atual em diante. O que ele disse que vai receber entra no mes informado (atrasado: neste mes; sem data: a parte). */
export function proximosMeses(previsao, informadas = [], hoje, fixas = {}) {
  const atual = hoje.slice(0, 7), meses = (previsao ?? []).filter((m) => m.mes >= atual);
  if (!meses.length) return null;
  const comData = informadas.filter((x) => x.aReceber > 0 && x.aReceberEm), mesDe = (x) => (x.aReceberEm.slice(0, 7) < atual ? atual : x.aReceberEm.slice(0, 7));
  const entradas = meses.map((m) => r2(Number(m.entradas_previstas) + soma(comData.filter((x) => mesDe(x) === m.mes), (x) => x.aReceber))), porVir = fixasNaoGeradas(meses.map((m) => m.mes), fixas, hoje), saidas = meses.map((m, i) => r2((Number(m.saidas_previstas) || 0) + porVir[i]));
  const s = (xs) => r2(xs.reduce((t, v) => t + v, 0));
  return { chaves: meses.map((m) => m.mes), entradas, saidas, entra: s(entradas), sai: s(saidas), semData: soma(informadas.filter((x) => x.aReceber > 0 && !x.aReceberEm), (x) => x.aReceber) };
}
/** Primeiro mes em que o saldo de hoje, com o previsto, fica negativo. null = sem saldo informado ou nao fica. */
export function quandoFalta(saldo, x) {
  if (saldo === null || !x) return null;
  let v = saldo;
  for (let i = 0; i < x.chaves.length; i++) { v = r2(v + x.entradas[i] - x.saidas[i]); if (v < 0) return { mes: x.chaves[i], falta: -v }; }
  return null;
}

// ---------------------------------------------------------------- o que precisa dele hoje
/** Ate `max` linhas, da mais urgente para a menos: { id, nome, detalhe, tom, valor?, href? }. A tela decide o que cada uma abre. */
export function precisaDeVoce({ abertas, alertas, tarefas, instalacoes, eventos, orcParados, semResposta, hoje, max = 6 }) {
  const r = [], em7 = new Date(Date.parse(`${hoje}T12:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const vencidas = (abertas ?? []).filter((c) => c.vencimento < hoje), vencem = (abertas ?? []).filter((c) => c.vencimento >= hoje && c.vencimento <= em7);
  const graves = (alertas ?? []).filter((a) => ["CRITICO", "ALTO"].includes(a.severidade)), atrasadas = (tarefas ?? []).filter((t) => t.prazo && t.prazo < hoje);
  const obras = (instalacoes ?? []).filter((k) => k.pendencias?.length);
  if (vencidas.length) r.push({ id: "vencidas", nome: plural(vencidas.length, "conta vencida", "contas vencidas"), valor: soma(vencidas, (c) => c.valor), detalhe: vencidas[0].descricao, tom: "grave" });
  if (vencem.length) r.push({ id: "semana", nome: `${plural(vencem.length, "conta vence", "contas vencem")} em 7 dias`, valor: soma(vencem, (c) => c.valor), detalhe: vencem[0].descricao, lista: vencem });
  if (eventos?.length) r.push({ id: "agenda", nome: plural(eventos.length, "compromisso em 7 dias", "compromissos em 7 dias"), detalhe: eventos[0].titulo ?? "", href: "#/agenda" });
  if (graves.length) r.push({ id: "alertas", nome: plural(graves.length, "alerta grave", "alertas graves"), detalhe: graves[0].titulo, lista: graves });
  if (semResposta?.length) r.push({ id: "semResposta", nome: plural(semResposta.length, "proposta sem resposta", "propostas sem resposta"), valor: soma(semResposta, (o) => o.total), detalhe: "enviadas há mais de 90 dias" });
  if (orcParados?.lista.length) r.push({ id: "parados", nome: plural(orcParados.lista.length, "orçamento parado", "orçamentos parados"), valor: orcParados.total, detalhe: "nunca enviados ao cliente" });
  if (obras.length) r.push({ id: "obras", nome: plural(obras.length, "obra com pendência", "obras com pendência"), detalhe: `${obras[0].cliente?.nome ?? obras[0].codigo}: ${obras[0].pendencias[0]}`, href: "#/instalacoes" });
  if (atrasadas.length) r.push({ id: "tarefas", nome: plural(atrasadas.length, "tarefa atrasada", "tarefas atrasadas"), detalhe: atrasadas[0].titulo, href: "#/radar" });
  return r.slice(0, max);
}
