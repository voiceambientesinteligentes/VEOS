// Obra no pedido: obra e checklists do setor Operacoes ligados pelo codigo do pedido, horas da equipe (custo para a
// margem realizada), aceite e garantia, e o termo de aceite para imprimir. O texto do termo e
// colado (aprovado pelo juridico): o VEOS nao inventa redacao juridica nem prazo de garantia.
import { api } from "../../data/api.js";
import { hojeSP as hoje } from "../../domain/dia.js";
import { parseMoneyInput } from "../../domain/controls.js";
import { formatBRL, formatDate, formatDateTime } from "../../domain/format.js";
import { custoHoras, somaHoras } from "../../domain/obra.js";
import { legivel } from "../../domain/texto.js";
import { aoPeDaLetra, clear, errorNotice, field, h, panel, stamp, table } from "../dom.js";
import { frase } from "../frase.js";

const brl = (v) => (v === null || v === undefined ? "—" : formatBRL(String(v)));
const qtd = (v) => Number(v ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const botao = (texto, tom = "ghost") => h("button", { class: `btn btn-${tom}`, type: "button" }, texto);
const inp = (attrs = {}) => h("input", { class: "input", type: "text", autocomplete: "off", ...attrs });
function acao(b, saida, fn) {
  b.addEventListener("click", async () => {
    b.disabled = true;
    clear(saida);
    try { await fn(); } catch (e) { saida.append(errorNotice(e.message)); b.disabled = false; }
  });
  return b;
}

export function painelObra(d, id, recarregar) {
  const p = d.pedido;
  // Desde 21/12/2026 o Zoho Projects saiu do espelho: o checklist da obra e o registro "Obra" e os "Checklists" do setor
  // Operacoes com o codigo do pedido (campo "Pedido do VEOS"). O projeto do Zoho ligado antes continua aparecendo (historico).
  const lista = h("div", null, h("p", { class: "field-hint" }, "Carregando obra e checklists…"));
  api.setor("operacoes").then(({ registros }) => {
    const meus = (registros ?? []).filter((r) => (r.tipo === "obra" || r.tipo === "checklist") && String(r.dados?.pedido_ref ?? "").trim().toUpperCase() === String(p.numero).toUpperCase());
    const cks = meus.filter((r) => r.tipo === "checklist");
    const ok = cks.filter((r) => ["aprovado", "dispensado"].includes(r.estado)).length;
    clear(lista).append(meus.length
      ? h("div", { class: "stack-s" },
        cks.length ? h("p", null, stamp(`${ok}/${cks.length} checklists aprovados`, ok === cks.length ? "ok" : "warn")) : null,
        table({ caption: "Obra e checklists deste pedido", head: ["Registro", "Tipo", "Etapa", "Prazo"], rows: meus.map((r) => [h("a", { href: "#/setor/operacoes" }, r.titulo), r.tipo === "obra" ? "Obra" : "Checklist", legivel(r.estado), r.prazo ? formatDate(r.prazo) : "—"]) }))
      : h("p", { class: "result-empty" }, `Nenhuma obra ou checklist com o pedido ${p.numero}. No setor Operações, crie a "Obra" e os "Checklists de instalação" informando ${p.numero} no campo "Pedido do VEOS".`));
  }).catch((e) => clear(lista).append(errorNotice(e.message)));
  const ob = d.obra;
  const tarefas = ob?.tarefas ?? [];
  const feitas = tarefas.filter((t) => t.concluida === "true" || Number(t.pct) === 100).length;
  return panel({ title: "Obra", subtitle: "Etapas da obra e checklists de instalação e qualidade (setor Operações), ligados pelo código do pedido.", actions: h("a", { class: "btn btn-ghost", href: "#/setor/operacoes" }, "+ Obra ou checklist") },
    lista,
    p.projeto_zoho_id && ob ? h("details", null, h("summary", null, "Projeto antigo do Zoho Projects (histórico)"),
      h("p", null, ob.projeto ? `${ob.projeto.nome} · ${ob.projeto.pct ?? 0}% concluído` : "Projeto não encontrado no espelho.",
        tarefas.length ? h("span", null, " · ", stamp(`${feitas}/${tarefas.length} tarefas concluídas`, feitas === tarefas.length ? "ok" : "warn")) : null),
      tarefas.length ? table({ caption: "Tarefas do Zoho", head: ["Tarefa", "Lista", "Situação", "%"], align: ["", "", "", "r"],
        rows: tarefas.map((t) => [t.nome, t.lista ?? "—", t.status?.name ?? (t.concluida === "true" ? "Concluída" : "—"), t.pct ?? "—"]) }) : null) : null);
}

export function painelHoras(d, id, recarregar) {
  const hs = d.horas ?? [];
  const total = somaHoras(hs), custo = custoHoras(hs);
  const data = h("input", { class: "input", id: "hr-data", type: "date", value: hoje() });
  const pessoa = inp({ id: "hr-pessoa" }), horas = inp({ id: "hr-horas", inputmode: "decimal", class: "input num" }), custoH = inp({ id: "hr-custo", inputmode: "decimal", class: "input num" }), desc = inp({ id: "hr-desc" });
  const saida = h("div", { role: "status" });
  const lancar = acao(botao("Lançar horas", "primary"), saida, async () => {
    const ch = custoH.value.trim() ? parseMoneyInput(custoH.value.trim()) : null;
    if (custoH.value.trim() && !ch) throw new Error("Custo/hora: valor em reais (ex.: 45,00).");
    await api.fluxoAcao(id, "horas", { data: data.value, pessoa: pessoa.value, horas: horas.value.trim().replace(",", "."), custo_hora: ch, descricao: desc.value });
    await recarregar("Horas lançadas.");
  });
  const custoTxt = custo === null ? (hs.length ? "incompleto (há lançamento sem custo/hora)" : "—") : brl(custo.toFixed(2));
  return panel({ title: "Horas da equipe", subtitle: `${total.toFixed(2).replace(".", ",")} h lançadas · custo ${custoTxt}` },
    h("div", { class: "form-grid" }, field(data.id, "Data", data), field(pessoa.id, "Quem", pessoa), field(horas.id, "Horas", horas, "Correção: negativo com descrição."), field(custoH.id, "Custo/hora (R$)", custoH, "Entra na margem realizada."), field(desc.id, "Descrição", desc)),
    h("div", { class: "row" }, lancar), saida,
    hs.length ? table({ caption: "Lançamentos", head: ["Data", "Quem", "Horas", "Custo/hora", "Descrição"], align: ["", "", "r", "r", ""],
      rows: hs.map((x) => [formatDate(x.data), x.pessoa, String(x.horas).replace(".", ","), x.custo_hora === null ? "—" : brl(x.custo_hora), x.descricao ?? ""]) }) : null);
}

export function painelAceite(d, id, recarregar) {
  const p = d.pedido;
  const saida = h("div", { role: "status" });
  const pode = ["entregue", "faturado", "concluido"].includes(p.estado), falta = p.aceite_em ? null : (d.casas ?? []).find((k) => k.trava);
  const data = h("input", { class: "input", id: "ac-data", type: "date", value: p.aceite_em ?? hoje() });
  const gar = h("input", { class: "input", id: "ac-gar", type: "date", value: p.garantia_ate ?? "" });
  const gravar = acao(botao(p.aceite_em ? "Atualizar aceite" : "Registrar aceite", "primary"), saida, async () => {
    await api.fluxoAcao(id, "aceite", { data: data.value, garantia_ate: gar.value || null });
    await recarregar("Aceite registrado.");
  });
  // sem o backup da casa a entrega nao finaliza: diz o que falta e leva direto a ele
  if (pode && falta) return panel({ title: "Aceite da obra e garantia" }, h("p", null, h("strong", null, `${falta.imovel}: ${falta.trava.titulo.charAt(0).toLowerCase()}${falta.trava.titulo.slice(1)}. `), "Sem ele a entrega não é finalizada. Falta:"), h("ul", null, falta.trava.faltas.map((x) => h("li", null, x))),
    h("div", { class: "row" }, h("a", { class: "btn btn-primary", href: `#/instalacoes/${falta.id}?aba=backup` }, "Fazer o backup"), h("a", { class: "btn btn-ghost", href: `#/pedidos/${id}/aceite` }, "Termo de aceite (PDF)")));
  return panel({ title: "Aceite da obra e garantia", subtitle: pode ? "Depois da entrega: registre a data do aceite e, se houver, o fim da garantia combinada." : "Disponível depois da entrega." },
    p.aceite_em ? h("p", null, stamp(`Aceite em ${formatDate(p.aceite_em)}`, "ok"), p.garantia_ate ? ` Garantia até ${formatDate(p.garantia_ate)}.` : " Garantia: não informada.") : null,
    pode ? h("div", { class: "form-grid" }, field(data.id, "Data do aceite", data), field(gar.id, "Garantia até", gar, "Prazo combinado com o cliente (o VEOS não presume).")) : null,
    h("div", { class: "row" }, pode ? gravar : null, h("a", { class: "btn btn-ghost", href: `#/pedidos/${id}/aceite` }, "Termo de aceite (PDF)")),
    saida);
}

export async function telaTermoAceite(root, id) {
  const d = await api.fluxoPedido(id);
  const p = d.pedido;
  const campo = (idc, rot, valor = "", attrs = {}) => field(idc, rot, attrs.type ? h("input", { class: "input", id: idc, value: valor, ...attrs }) : frase({ id: idc, value: valor, ...attrs }));
  const texto = h("textarea", { class: "input", id: "ta-texto", rows: 6, placeholder: "Cole aqui o texto do termo aprovado (declaração de recebimento, condições de garantia...)." });
  const doc = h("article", { class: "contrato-doc" });
  const v = (x) => document.getElementById(x)?.value?.trim() ?? "";
  const montar = () => aoPeDaLetra(escrever); // o que foi colado ou digitado sai palavra por palavra
  function escrever() {
    clear(doc).append(
      h("img", { class: "doc-logo", src: "email/logo-branco.png", width: 336, height: 107, alt: "VOICE Ambientes Inteligentes" }),
      h("h1", null, "Termo de aceite da obra"),
      h("p", { class: "contrato-modelo" }, "Modelo gerado pelo VEOS a partir do pedido. Validar o texto com o jurídico antes de usar."),
      h("p", null, h("strong", null, "Cliente: "), v("ta-cli") || "________________________"),
      h("p", null, h("strong", null, "Endereço da obra: "), v("ta-obra") || "________________________"),
      h("p", null, h("strong", null, "Pedido: "), `${p.numero}${p.orcamento_numero ? ` (orçamento ${p.orcamento_numero})` : ""} · entregue em ${p.entregue_em ? formatDate(String(p.entregue_em).slice(0, 10)) : "____/____/______"}`),
      h("table", { class: "contrato-tabela" }, h("thead", null, h("tr", null, ["Item", "Tipo", "Qtd"].map((t, i) => h("th", { class: i > 1 ? "r" : null }, t)))),
        h("tbody", null, d.itens.map((i) => h("tr", null, h("td", null, i.nome), h("td", null, i.tipo === "produto" ? "Produto" : "Serviço"), h("td", { class: "r" }, qtd(i.quantidade)))))),
      texto.value.trim() ? h("div", { class: "zoho-texto" }, texto.value.trim()) : h("p", { class: "contrato-modelo" }, "[Texto do termo aprovado ainda não incluído]"),
      h("p", null, h("strong", null, "Pendências registradas: "), v("ta-pend") || "nenhuma"),
      h("p", null, h("strong", null, "Garantia até: "), v("ta-gar") ? formatDate(v("ta-gar")) : "____/____/______"),
      h("p", { class: "contrato-local" }, `${v("ta-local") || "Balneário Camboriú/SC"}, ${v("ta-data") ? formatDate(v("ta-data")) : "____/____/______"}.`),
      h("div", { class: "contrato-assinaturas" }, h("div", null, h("span", null, "CLIENTE"), h("span", null, v("ta-cli"))), h("div", null, h("span", null, "VOICE"), h("span", null, v("ta-resp")))),
      h("p", { class: "contrato-rodape" }, `Pedido ${p.numero} · gerado pelo VEOS em ${formatDateTime(new Date().toISOString())}. Depois de assinado, anexe no pedido (Anexos → Termo de aceite).`));
  }
  const imprimir = botao("Imprimir / salvar em PDF", "primary");
  imprimir.addEventListener("click", () => { montar(); window.print(); });
  const form = panel({ title: `Termo de aceite do pedido ${p.numero}`, subtitle: "Complete, imprima, colete as assinaturas e anexe no pedido. Registre a data do aceite no pedido." },
    h("div", { class: "form-grid" }, campo("ta-cli", "Cliente", p.cliente_nome), campo("ta-obra", "Endereço da obra"), campo("ta-resp", "Responsável VOICE"),
      campo("ta-pend", "Pendências (se houver)"), campo("ta-gar", "Garantia até", p.garantia_ate ?? "", { type: "date" }),
      campo("ta-local", "Local", "Balneário Camboriú/SC"), campo("ta-data", "Data", p.aceite_em ?? hoje(), { type: "date" })),
    field("ta-texto", "Texto do termo (aprovado)", texto), h("div", { class: "row" }, imprimir));
  form.classList.add("nao-imprimir");
  form.addEventListener("input", montar);
  root.append(form, doc);
  montar();
}

// ---------------------------------------------------------------- margem orcada x realizada
const pctTxt = (v) => (v === null || v === undefined ? "—" : `${String(v).replace(".", ",")}%`);
export function painelMargem(d, id, eu, recarregar) {
  const m = d.margem;
  const c = m.custo_real;
  const saida = h("div", { role: "status" });
  const podeRegistrar = ["direcao", "financas"].includes(eu?.papel) && ["entregue", "faturado", "concluido"].includes(d.pedido.estado) && !d.aprendizado;
  const registrar = acao(botao("Registrar aprendizado na Biblioteca"), saida, async () => {
    const r = await api.fluxoAcao(id, "aprendizado");
    await recarregar(`Aprendizado ${r.codigo} registrado (hipótese a validar).`);
  });
  const desvio = m.desvio_pp === null ? "—" : `${Number(m.desvio_pp) > 0 ? "+" : ""}${String(m.desvio_pp).replace(".", ",")} p.p.`;
  return panel({ title: "Margem: orçada × realizada", subtitle: "Margem bruta (preço − custo direto). Não é a margem de contribuição oficial da Política V1.",
    actions: m.completo ? stamp("Custo real completo", "ok") : stamp("Parcial", "warn") },
    table({ caption: "Custos do pedido", head: ["", "Valor"], align: ["", "r"], rows: [
      ["Receita do pedido", brl(m.receita)], ["Custo orçado (cadastro)", m.custo_orcado === null ? "incompleto" : brl(m.custo_orcado)],
      ["Materiais comprados para o pedido", brl(c.materiais_comprados)], ["Materiais do estoque (custo médio)", brl(c.materiais_estoque)],
      ["Outras despesas do pedido", brl(c.outras_despesas)], ["Mão de obra (horas × custo/hora)", brl(c.mao_de_obra)], ["Custo real", brl(c.total)],
      ["Margem orçada", pctTxt(m.margem_orcada_pct)], ["Margem realizada", pctTxt(m.margem_realizada_pct)], ["Desvio (realizada − orçada)", desvio]] }),
    m.lacunas.length ? h("p", { class: "notice notice-warn" }, `Lacunas: ${m.lacunas.join("; ")}.`) : null,
    d.aprendizado ? h("p", null, "Aprendizado na Biblioteca: ", h("a", { href: `#/biblioteca/r/${d.aprendizado.id}` }, d.aprendizado.codigo), ` (${legivel(d.aprendizado.estado)})`) : null,
    podeRegistrar ? h("div", { class: "row" }, registrar) : null,
    h("p", { class: "field-hint" }, "Ao concluir o pedido (última parcela recebida), o VEOS registra este comparativo na Biblioteca como hipótese para a equipe validar."),
    saida);
}
