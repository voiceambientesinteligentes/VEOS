// NOVO LANCAMENTO AVULSO (30/12/2026, pedido do Fernando): despesa ou receita sem orcamento, no mesmo formulario em Contas a pagar e em
// Recebimentos. A vista ficam so o que e, quem, quanto e quando; parcelas, centro de custo e observacao abrem em "Mais opcoes".
import { api } from "../data/api.js";
import { hojeSP } from "../domain/dia.js";
import { formatBRL, formatDate } from "../domain/format.js";
import { montarParcelas, SETORES_CENTRO } from "../domain/lancamentos.js";
import { clear, errorNotice, field, h } from "./dom.js";

const brl = (v) => formatBRL(Number(v).toFixed(2));
const campo = (id, mais = {}) => h("input", { class: "input", type: "text", id, autocomplete: "off", ...mais });

/** natureza inicial: "despesa" | "receita"; fornecedores: lista do cadastro; aoGravar(mensagem, natureza). */
export async function formAvulso({ natureza = "despesa", fornecedores = [], aoGravar }) {
  const { plano, centros } = await api.avulsoDados();
  const desc = campo("cp-desc"), quem = campo("cp-forn", { list: "cp-pessoas" }), venc = h("input", { class: "input", id: "cp-venc", type: "date" }), valor = campo("cp-valor", { class: "input num", inputmode: "decimal", placeholder: "R$ 0,00" });
  const cat = h("select", { class: "select", id: "cp-cat" }), vezes = h("input", { class: "input num", id: "cp-vezes", type: "number", min: 1, max: 120, value: 1, inputmode: "numeric" });
  const cada = h("select", { class: "select", id: "cp-cada" }, h("option", { value: "mes" }, "Todo mês, no mesmo dia"), h("option", { value: "30dias" }, "A cada 30 dias"));
  const centro = campo("cp-centro", { list: "cp-centros", maxlength: 80 }), obs = campo("cp-obs", { maxlength: 500 }), feito = h("input", { type: "checkbox", id: "cp-feito" });
  const pessoas = h("datalist", { id: "cp-pessoas" }), previa = h("p", { class: "field-hint", role: "status" }), erro = h("div", { role: "alert" }), gravar = h("button", { class: "btn btn-primary", type: "submit" });
  const rotFeito = h("span"), lugarQuem = h("div");
  let clientes = null;
  const lados = ["despesa", "receita"].map((n) => h("button", { class: "btn btn-ghost", type: "button", "aria-pressed": String(n === natureza), onclick: () => trocar(n) }, n === "despesa" ? "Despesa" : "Receita"));

  async function trocar(n) {
    natureza = n;
    lados.forEach((b, i) => b.setAttribute("aria-pressed", String((i === 0) === (n === "despesa"))));
    const receita = n === "receita";
    clear(lugarQuem).append(field(quem.id, receita ? "De quem você recebe *" : "A quem você paga *", quem));
    clear(cat).append(...plano.filter((p) => p.natureza === (receita ? "entrada" : "saida")).map((p) => h("option", { value: p.codigo, selected: p.codigo === (receita ? "1.1" : "4.9") }, p.nome)));
    rotFeito.textContent = receita ? "Já recebi" : "Já paguei";
    gravar.textContent = receita ? "Lançar receita" : "Lançar despesa";
    if (receita && !clientes) clientes = (await api.clientes().catch(() => ({ clientes: [] }))).clientes ?? [];
    if (natureza === n) clear(pessoas).append(...(receita ? clientes : fornecedores).map((x) => h("option", { value: x.nome })));
    conta();
  }
  const linhas = () => montarParcelas({ valor: valor.value, vencimento: venc.value, vezes: vezes.value, cada: cada.value, jaBaixado: feito.checked, hoje: hojeSP() });
  function conta() {
    previa.textContent = "";
    if (!valor.value.trim() || !venc.value) return;
    try {
      const l = linhas(), prontas = l.filter((x) => x.baixa_em).length;
      if (l.length > 1) previa.textContent = `${l.length} parcelas de ${brl(l[0].valor)}, de ${formatDate(l[0].vencimento)} a ${formatDate(l[l.length - 1].vencimento)}. Total: ${brl(l.reduce((t, x) => t + Number(x.valor), 0))}.${feito.checked ? ` ${prontas} já ${natureza === "receita" ? "recebida" : "paga"}${prontas === 1 ? "" : "s"}, ${l.length - prontas} em aberto.` : ""}`;
    } catch { /* ainda digitando: o erro aparece ao gravar */ }
  }
  for (const e of [valor, venc, vezes, cada, feito]) e.addEventListener("input", conta);

  const form = h("form", { class: "stack-s", novalidate: true },
    h("div", { class: "segmented", role: "group", "aria-label": "Tipo do lançamento" }, lados),
    h("div", { class: "form-grid" }, field(desc.id, "O que é *", desc), lugarQuem, field(valor.id, "Valor de cada parcela *", valor), field(venc.id, "Vencimento *", venc, "Pode ser uma data que já passou."), field(cat.id, "Categoria", cat)), pessoas,
    h("label", { class: "row" }, feito, " ", rotFeito),
    h("details", null, h("summary", null, "Mais opções: parcelas, centro de custo e observação"),
      h("div", { class: "form-grid" }, field(vezes.id, "Quantas parcelas", vezes), field(cada.id, "Intervalo", cada), field(centro.id, "Centro de custo (opcional)", centro, "Escolha da lista ou escreva: uma obra, um setor."), field(obs.id, "Observação (opcional)", obs)),
      h("datalist", { id: "cp-centros" }, [...new Set([...centros, ...SETORES_CENTRO])].map((c) => h("option", { value: c })))),
    previa, h("div", { class: "row" }, gravar), erro);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(erro);
    try {
      const vazio = [[desc, "o que é"], [quem, natureza === "receita" ? "de quem você recebe" : "a quem você paga"], [valor, "o valor"], [venc, "o vencimento"]].find(([c]) => !c.value.trim());
      if (vazio) { vazio[0].focus(); throw new Error(`Falta ${vazio[1]}.`); }
      const l = linhas(), pessoa = quem.value.trim();
      gravar.disabled = true;
      const dados = { natureza, descricao: desc.value, pessoa, plano_conta: cat.value, centro_custo: centro.value || null, observacao: obs.value || null, linhas: l,
        ...(natureza === "receita" ? { cliente_id: unico(clientes, pessoa) } : { fornecedor_id: unico(fornecedores, pessoa) }) };
      const r = await api.avulsoLancar(dados), ja = r.ja_existe;
      if (ja) {
        if (!confirm(`Já existe um lançamento de ${brl(ja.valor)} para ${formatDate(ja.vencimento)}: ${ja.quem}, ${ja.descricao}.\n\nEste é outro? OK lança mesmo assim. Cancelar não lança.`)) { gravar.disabled = false; return; }
        await api.avulsoLancar({ ...dados, repetir: true });
      }
      await aoGravar(`${natureza === "receita" ? "Receita lançada" : "Despesa lançada"}${l.length > 1 ? ` em ${l.length} parcelas` : ""}. Já está na previsão de caixa.`, natureza);
    } catch (x) { erro.append(errorNotice(x.message)); gravar.disabled = false; }
  });
  await trocar(natureza);
  return form;
}
const unico = (lista, nome) => { const l = (lista ?? []).filter((x) => x.nome === nome); return l.length === 1 ? l[0].id : null; };
