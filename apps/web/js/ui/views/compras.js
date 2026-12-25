// Compras e contas a pagar: faltas de estoque -> compra (registrada; o VEOS nao envia nada ao
// fornecedor) -> recebimento da mercadoria (entrada no estoque, reserva dos pedidos completada
// sozinha) -> parcelas viram contas a pagar -> previsao de caixa. Regras no banco.
import { api } from "../../data/api.js";
import { parseMoneyInput } from "../../domain/controls.js";
import { formatBRL, formatDate, formatDateTime } from "../../domain/format.js";
import { dividirParcelas, numeroDigitado, totalCompra } from "../../domain/compras.js";
import { clear, errorNotice, field, h, method, panel, stamp, stat, table } from "../dom.js";
import { nomeCodigo } from "../nome.js";
import { painelFicha } from "../titulo.js";
import { perguntarBaixa, perguntarEstorno } from "../baixa.js";

const ESTADOS = { aberta: ["Aberta", "live"], parcial: ["Recebida em parte", "warn"], recebida: ["Recebida", "ok"], cancelada: ["Cancelada", "risk"] };
const CONTA = { aberta: ["Aberta", "live"], paga: ["Paga", "ok"], cancelada: ["Cancelada", "neutral"] };
const CATEGORIAS = { servico_terceiro: "Serviço de terceiro", frete: "Frete", imposto: "Imposto", despesa_fixa: "Despesa fixa", outro: "Outro", compra: "Compra" };
const brl = (v) => (v === null || v === undefined ? "—" : formatBRL(String(Number(v).toFixed(2))));
const qtd = (v) => Number(v ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const hoje = () => new Date().toISOString().slice(0, 10);
const inp = (attrs = {}) => h("input", { class: "input", type: "text", autocomplete: "off", ...attrs });
const dinheiro = (v) => (v === null || v === undefined || v === "" ? "" : formatBRL(String(Number(v).toFixed(2))).replace("R$ ", ""));
const lerDinheiro = (el) => parseMoneyInput(el.value.trim());
const numero = (s) => numeroDigitado(s); // "1.500" = milhar, "1,5" e "1.5" = um e meio

// ---------------------------------------------------------------- lista + faltas
export async function telaCompras(root) {
  const [{ compras }, { faltas }] = await Promise.all([api.comprasLista(), api.comprasFaltas()]);
  const semCompra = faltas.filter((f) => Number(f.em_compra) < Number(f.falta));
  const abertas = compras.filter((c) => ["aberta", "parcial"].includes(c.estado));
  root.append(
    h("div", { class: "grid-4" },
      stat("Compras em andamento", String(abertas.length), brl(abertas.reduce((s, c) => s + Number(c.valor_total), 0))),
      stat("Atrasadas", String(abertas.filter((c) => c.previsao_entrega && c.previsao_entrega < hoje()).length), "previsão de entrega vencida"),
      stat("Itens faltando", String(faltas.length), `${semCompra.length} sem compra registrada`),
      stat("Recebidas (todas)", String(compras.filter((c) => c.estado === "recebida").length))),
    panel({ title: "Faltas para comprar", subtitle: "Produtos de pedidos confirmados sem estoque reservado. Ao receber a compra, a reserva se completa sozinha.",
      actions: h("a", { class: "btn btn-primary", href: "#/compras/nova" }, "Nova compra") },
      faltas.length
        ? table({ caption: "Faltas", head: ["Produto", "Falta", "Em compra", "Para o pedido", ""], align: ["", "r", "r", "", ""],
          rows: faltas.map((f) => [h("strong", null, f.nome), qtd(f.falta), Number(f.em_compra) ? `${qtd(f.em_compra)} (${f.compras})` : "—",
            nomeCodigo(f.cliente_nome, f.numero, `#/pedidos/${f.pedido_id}`),
            Number(f.em_compra) >= Number(f.falta) ? stamp("Coberta", "ok") : h("a", { class: "btn btn-ghost", href: `#/compras/nova?pedido=${f.pedido_id}` }, "Comprar")]) })
        : h("p", { class: "notice notice-ok" }, "Nenhuma falta: todos os pedidos confirmados têm estoque reservado.")),
    panel({ title: "Compras", subtitle: "Registro do que a equipe comprou. O VEOS não envia pedido ao fornecedor." },
      compras.length
        ? table({ caption: "Compras", head: ["Fornecedor", "Para o pedido", "Previsão", "Total", "Situação"], align: ["", "", "", "r", ""],
          rows: compras.map((c) => [nomeCodigo(c.fornecedor_nome, c.numero, `#/compras/${c.id}`), c.pedido ? nomeCodigo(c.pedido.cliente_nome, c.pedido.numero, `#/pedidos/${c.pedido.id}`) : "—",
            c.previsao_entrega ? h("span", null, formatDate(c.previsao_entrega), ["aberta", "parcial"].includes(c.estado) && c.previsao_entrega < hoje() ? h("span", null, " ", stamp("Atrasada", "risk")) : null) : "—",
            brl(c.valor_total), stamp(...(ESTADOS[c.estado] ?? [c.estado, "neutral"]))]) })
        : h("p", { class: "result-empty" }, "Nenhuma compra registrada.")),
  );
}

// ---------------------------------------------------------------- nova compra
export async function telaNovaCompra(root) {
  const pedidoId = new URLSearchParams(location.hash.split("?")[1] ?? "").get("pedido");
  const [{ faltas }, { fornecedores }] = await Promise.all([api.comprasFaltas(), api.comprasFornecedores()]);
  const doPedido = faltas.filter((f) => (!pedidoId || f.pedido_id === pedidoId) && Number(f.em_compra) < Number(f.falta));
  const linhas = [];
  const corpoItens = h("tbody");
  const total = h("strong", null, brl(0));
  const lista = h("datalist", { id: "fornecedores" }, fornecedores.map((f) => h("option", { value: f.nome })));
  const fornecedor = inp({ id: "nc-forn", list: "fornecedores", required: true });
  const previsao = h("input", { class: "input", id: "nc-prev", type: "date" });
  const obs = h("textarea", { class: "input", id: "nc-obs", rows: "2" });
  const nParc = h("input", { class: "input num", id: "nc-nparc", type: "number", min: "1", max: "24", value: "1" });
  const primeiro = h("input", { class: "input", id: "nc-venc", type: "date" });
  const intervalo = h("input", { class: "input num", id: "nc-int", type: "number", min: "1", max: "120", value: "30" });
  const corpoParc = h("tbody");
  const erro = h("div", { role: "alert" });
  let parcelas = [];

  function recalcular() {
    const t = totalCompra(linhas.filter((l) => l.usar.checked).map((l) => ({ quantidade: numero(l.q.value), custo_unit: lerDinheiro(l.c) ?? "0" })));
    total.textContent = brl(t);
    parcelas = primeiro.value ? dividirParcelas(t, Number(nParc.value) || 1, primeiro.value, Number(intervalo.value) || 30) : [];
    clear(corpoParc).append(...(parcelas.length ? parcelas.map((p, i) => h("tr", null, h("td", null, String(i + 1)), h("td", null, formatDate(p.vencimento)), h("td", { class: "r num" }, brl(p.valor))))
      : [h("tr", null, h("td", { colspan: "3", class: "muted" }, "Informe o vencimento da primeira parcela."))]));
  }
  const semItens = h("tr", null, h("td", { colspan: "4", class: "muted" }, "Nenhum item ainda: busque um produto do catálogo abaixo."));
  /** Linha de item: falta de pedido (f.pedido_id) ou produto do catalogo para o estoque (sem pedido). */
  function adicionar(f, quantidade, custo) {
    semItens.remove();
    const usar = h("input", { type: "checkbox", checked: true, "aria-label": `Comprar ${f.nome}` });
    const q = h("input", { class: "input num", value: qtd(quantidade), inputmode: "decimal", "aria-label": `Quantidade de ${f.nome}` });
    const c = h("input", { class: "input num", value: dinheiro(custo), inputmode: "decimal", "aria-label": `Custo unitário de ${f.nome}` });
    for (const el of [usar, q, c]) el.addEventListener("input", recalcular);
    linhas.push({ f, usar, q, c });
    corpoItens.append(h("tr", null, h("td", null, usar), h("td", null, `${f.nome}`, h("span", { class: "field-hint" }, ` · ${f.numero}`)), h("td", null, q), h("td", null, c)));
    recalcular();
  }
  for (const f of doPedido) adicionar(f, Number(f.falta) - Number(f.em_compra), f.custo_zoho);
  if (!doPedido.length) corpoItens.append(semItens);
  for (const el of [nParc, primeiro, intervalo]) el.addEventListener("input", recalcular);
  recalcular();

  // comprar para o ESTOQUE (sem pedido): produto do catalogo do VEOS, com quantidade e custo; vira conta a pagar e, ao receber,
  // entra no estoque e atualiza o custo (antes so dava para lancar a entrada direto no Estoque, sem conta nem custo)
  const busca = h("input", { class: "input", id: "nc-busca", type: "search", autocomplete: "off", placeholder: "Nome, marca, modelo ou código PRD" });
  const achados = h("div", { "aria-live": "polite" });
  let tBusca;
  busca.addEventListener("input", () => {
    clearTimeout(tBusca);
    tBusca = setTimeout(async () => {
      const termo = busca.value.trim();
      if (termo.length < 2) return clear(achados);
      try {
        const { itens } = await api.fluxoEstoque(termo, 1);
        clear(achados).append(itens.length
          ? h("ul", { class: "list-plain stack-s" }, itens.slice(0, 10).map((i) => {
              const b = h("button", { class: "btn btn-ghost", type: "button" }, "Adicionar");
              const ja = () => linhas.some((l) => l.f.item_id === i.zoho_id && !l.f.pedido_id);
              b.addEventListener("click", () => { if (!ja()) adicionar({ item_id: i.zoho_id, nome: i.nome, numero: i.codigo ?? "estoque", pedido_id: null }, 1, i.compra); b.disabled = true; });
              if (ja()) b.disabled = true;
              return h("li", { class: "row" }, b, h("span", null, `${i.codigo ?? ""} ${i.nome}`, h("span", { class: "field-hint" }, ` · estoque ${qtd(i.saldo?.fisico ?? 0)} · custo ${i.compra ? brl(i.compra) : "sem custo"}`)));
            }))
          : h("p", { class: "result-empty" }, "Nenhum produto com esse termo no catálogo."));
      } catch (e) { clear(achados).append(errorNotice(e.message)); }
    }, 300);
  });

  const salvar = h("button", { class: "btn btn-primary", type: "submit" }, "Registrar compra");
  const form = h("form", { class: "stack", novalidate: true },
    panel({ title: "Fornecedor e entrega" }, lista,
      h("div", { class: "form-grid" }, field(fornecedor.id, "Fornecedor *", fornecedor, "Escolha do cadastro de fornecedores ou digite outro nome."), field(previsao.id, "Previsão de entrega", previsao), field(obs.id, "Observação", obs))),
    panel({ title: "Itens", subtitle: doPedido.length ? "Faltas dos pedidos confirmados. Ajuste quantidade e custo (o custo sugerido vem do cadastro do produto). Para repor o estoque, acrescente produtos do catálogo abaixo." : "Nenhuma falta de pedido sem compra. Para repor o estoque, busque os produtos do catálogo abaixo." },
      h("div", { class: "table-wrap" }, h("table", { class: "table" }, h("thead", null, h("tr", null, ["Comprar", "Produto", "Quantidade", "Custo unit. (R$)"].map((x) => h("th", { scope: "col" }, x)))), corpoItens)),
      field(busca.id, "Comprar para o estoque (produto do catálogo)", busca, "A compra fica sem pedido: ao receber, entra no estoque e atualiza o custo."), achados,
      h("p", null, "Total da compra: ", total)),
    panel({ title: "Pagamento ao fornecedor", subtitle: "As parcelas viram contas a pagar e entram na previsão de caixa. Devem somar o total." },
      h("div", { class: "form-grid" }, field(nParc.id, "Parcelas", nParc), field(primeiro.id, "1º vencimento *", primeiro), field(intervalo.id, "Intervalo (dias)", intervalo)),
      h("div", { class: "table-wrap" }, h("table", { class: "table" }, h("thead", null, h("tr", null, ["#", "Vencimento", "Valor"].map((x, i) => h("th", { scope: "col", class: i === 2 ? "r" : null }, x)))), corpoParc))),
    h("div", { class: "row" }, salvar, h("a", { class: "btn btn-ghost", href: "#/compras" }, "Voltar")), erro);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(erro);
    const itens = [];
    const problemas = [];
    for (const l of linhas.filter((x) => x.usar.checked)) {
      const custo = lerDinheiro(l.c);
      const quant = numero(l.q.value);
      if (!(Number(quant) > 0)) problemas.push(`${l.f.nome}: quantidade`);
      if (custo === null || custo === "") problemas.push(`${l.f.nome}: custo unitário`);
      itens.push({ item_id: l.f.item_id, quantidade: quant, custo_unit: custo });
    }
    if (!fornecedor.value.trim()) problemas.push("fornecedor");
    if (!itens.length) problemas.push("marque ao menos um item");
    if (!parcelas.length) problemas.push("vencimento da 1ª parcela");
    if (problemas.length) return erro.append(errorNotice(`Confira: ${problemas.join(", ")}.`));
    salvar.disabled = true;
    try {
      // um pedido so: a compra fica ligada a ele; produto para o estoque (sem pedido) ou varios pedidos: compra sem pedido
      const marcadas = linhas.filter((x) => x.usar.checked);
      const pedidos = marcadas.some((x) => !x.f.pedido_id) ? [] : [...new Set(marcadas.map((x) => x.f.pedido_id))];
      const escolhido = fornecedores.find((f) => f.nome === fornecedor.value.trim());
      let fornecedorId = escolhido?.id ?? null;
      if (!fornecedorId && escolhido?.zoho_id) { try { fornecedorId = (await api.fornecedorDoZoho(escolhido.zoho_id)).id; } catch { fornecedorId = null; } }
      const r = await api.comprasCriar({ fornecedor_nome: fornecedor.value.trim(), fornecedor_id: fornecedorId, fornecedor_zoho_id: escolhido?.zoho_id ?? null,
        pedido_id: pedidos.length === 1 ? pedidos[0] : null, previsao_entrega: previsao.value || null, observacao: obs.value, itens, parcelas });
      location.hash = `#/compras/${r.id}`;
    } catch (err) {
      erro.append(errorNotice(err.message));
      salvar.disabled = false;
    }
  });
  root.append(form);
}

// ---------------------------------------------------------------- compra (detalhe + recebimento)
export async function telaCompra(root, id) {
  const desenhar = async (msg) => {
    const d = await api.compra(id);
    const c = d.compra;
    const saida = h("div", { role: "status" });
    const pendentes = d.itens.filter((i) => Number(i.recebido) < Number(i.quantidade));
    const campos = pendentes.map((i) => [i, h("input", { class: "input num", inputmode: "decimal", value: qtd(Number(i.quantidade) - Number(i.recebido)), "aria-label": `Recebido de ${i.nome}` })]);
    const receber = h("button", { class: "btn btn-primary", type: "button" }, "Registrar recebimento");
    receber.addEventListener("click", async () => {
      receber.disabled = true;
      clear(saida);
      try {
        const r = await api.compraAcao(id, "receber", { itens: campos.map(([i, el]) => ({ ordem: i.ordem, quantidade: numero(el.value) || "0" })) });
        await desenhar(`Recebimento registrado no estoque.${r.reservas_completadas?.length ? ` Reservas completadas: ${r.reservas_completadas.join(", ")}.` : ""}`);
      } catch (e) {
        saida.append(errorNotice(e.message));
        receber.disabled = false;
      }
    });
    const cancelar = h("button", { class: "btn btn-ghost", type: "button" }, "Cancelar compra");
    cancelar.addEventListener("click", async () => {
      const motivo = prompt("Motivo do cancelamento:");
      if (!motivo) return;
      try {
        await api.compraAcao(id, "cancelar", { motivo });
        await desenhar("Compra cancelada; as parcelas em aberto foram canceladas.");
      } catch (e) {
        saida.append(errorNotice(e.message));
      }
    });
    // recebida em parte e o resto nao vem: encerra o saldo (as contas abertas diminuem o que nao chegou)
    const encerrar = h("button", { class: "btn btn-ghost", type: "button" }, "Encerrar saldo (o resto não vem)");
    encerrar.addEventListener("click", async () => {
      clear(saida);
      if (!confirm("Encerrar o saldo desta compra? O que não chegou sai das compras em andamento e as parcelas em aberto diminuem o valor não recebido.")) return;
      const motivo = prompt("Motivo (ex.: fornecedor sem estoque):");
      if (!motivo || !motivo.trim()) return;
      try {
        const r = await api.compraAcao(id, "encerrar", { motivo: motivo.trim() });
        await desenhar(`Saldo encerrado. Total da compra: ${brl(r.total_recebido)}; contas em aberto reduzidas em ${brl(r.contas_reduzidas_em)}.${r.credito_fornecedor ? ` Já foi pago ${brl(r.credito_fornecedor)} a mais que o recebido: combine o crédito ou a devolução com o fornecedor.` : ""}`);
      } catch (e) { saida.append(errorNotice(e.message)); }
    });
    const emAndamento = ["aberta", "parcial"].includes(c.estado);
    const algoRecebido = d.itens.some((i) => Number(i.recebido) > 0);
    clear(root).append(...[
      msg ? h("p", { class: "notice notice-ok", role: "status" }, msg) : null,
      painelFicha(root, { title: c.fornecedor_nome || c.numero, subtitle: `${c.numero} · registrada em ${formatDateTime(c.criado_em)}${c.pedido ? ` · para o pedido ${c.pedido.numero} (${c.pedido.cliente_nome})` : ""}`, actions: stamp(...(ESTADOS[c.estado] ?? [c.estado, "neutral"])) },
        h("div", { class: "grid-4" }, stat("Total", brl(c.valor_total)), stat("Previsão de entrega", c.previsao_entrega ? formatDate(c.previsao_entrega) : "—"),
          stat("Itens", String(d.itens.length), `${pendentes.length} com recebimento pendente`), stat("A pagar em aberto", brl(d.contas.filter((k) => k.estado === "aberta").reduce((s, k) => s + Number(k.valor), 0)))),
        c.observacao ? h("p", null, c.observacao) : null,
        c.estado === "aberta" && !algoRecebido ? h("div", { class: "row" }, cancelar) : null,
        emAndamento && algoRecebido && pendentes.length ? h("div", { class: "row" }, encerrar) : null, saida),
      panel({ title: "Itens e recebimento", subtitle: pendentes.length && emAndamento ? "Informe o que chegou. Entra no estoque pelo custo da compra." : pendentes.length ? "Saldo encerrado: o que faltou não vem mais." : "Tudo recebido." },
        table({ caption: "Itens", head: ["Produto", "Comprado", "Recebido", "Custo unit.", "Subtotal", ...(pendentes.length && emAndamento ? ["Chegou agora"] : [])], align: ["", "r", "r", "r", "r", "r"],
          rows: d.itens.map((i) => [h("a", { href: `#/estoque/${encodeURIComponent(i.item_id)}` }, i.nome), qtd(i.quantidade), qtd(i.recebido), brl(i.custo_unit), brl(Number(i.quantidade) * Number(i.custo_unit)),
            ...(pendentes.length && emAndamento ? [campos.find(([x]) => x.id === i.id)?.[1] ?? "—"] : [])]) }),
        pendentes.length && emAndamento ? h("div", { class: "row" }, receber) : null),
      panel({ title: "Parcelas a pagar", subtitle: "Pagamento registrado em Contas a pagar." },
        table({ caption: "Parcelas", head: ["#", "Vencimento", "Valor", "Situação"], align: ["", "", "r", ""],
          rows: d.contas.map((k) => [String(k.numero), formatDate(k.vencimento), brl(k.valor), stamp(...(CONTA[k.estado] ?? [k.estado, "neutral"]))]) })),
      panel({ title: "Histórico", subtitle: "Não pode ser alterado." },
        h("ul", { class: "list-plain stack-s" }, d.historico.map((x) => h("li", null, h("strong", null, x.acao), ` · ${formatDateTime(x.em)}${x.quem ? ` · ${x.quem}` : ""}`)))),
    ].filter(Boolean));
  };
  await desenhar();
}

// ---------------------------------------------------------------- contas a pagar
export async function telaContasPagar(root) {
  const conteudo = h("div", { class: "stack" });
  root.append(conteudo);
  let estado = "aberta";
  let proprios = [];
  try { proprios = (await api.fornecedores()).fornecedores; } catch { proprios = []; }
  const desenhar = async (msg) => {
    const { contas } = await api.contasPagar(estado);
    const saida = h("div", { role: "status" });
    const abas = h("div", { class: "segmented" }, Object.entries({ aberta: "Em aberto", paga: "Pagas", cancelada: "Canceladas" }).map(([k, rot]) => {
      const b = h("button", { class: "btn btn-ghost", type: "button", "aria-pressed": String(k === estado) }, rot);
      b.addEventListener("click", () => { estado = k; desenhar(); });
      return b;
    }));
    const linha = (k) => {
      const acoes = h("div", { class: "row" });
      if (k.estado === "aberta") {
        const pagar = h("button", { class: "btn btn-ghost", type: "button" }, "Pagar");
        pagar.addEventListener("click", async () => {
          clear(saida);
          try {
            // valor diferente: quitar (desconto/juros) ou pagamento parcial (o saldo vira nova conta), com o motivo
            const baixa = perguntarBaixa({ devido: k.valor, titulo: "conta", rotulo: "pagamento", lerValor: parseMoneyInput });
            if (!baixa) return;
            const r = await api.contaPagarAcao(k.id, "pagar", baixa);
            await desenhar(`${r?.saldo ? `Pagamento parcial registrado. O saldo de ${brl(r.saldo)} ficou em aberto como nova conta.` : "Pagamento registrado."}${r?.aviso ? ` Aviso: ${r.aviso}.` : ""}`);
          } catch (e) { saida.append(errorNotice(e.message)); }
        });
        acoes.append(pagar);
        if (!k.compra_id) {
          const canc = h("button", { class: "btn btn-ghost", type: "button" }, "Cancelar");
          canc.addEventListener("click", async () => {
            const motivo = prompt("Motivo do cancelamento:");
            if (!motivo) return;
            try { await api.contaPagarAcao(k.id, "cancelar", { motivo }); await desenhar("Conta cancelada."); } catch (e) { saida.append(errorNotice(e.message)); }
          });
          acoes.append(canc);
        }
      } else if (k.estado === "paga") {
        // estorno (so direcao e financas veem Contas a pagar): reabre a conta e desfaz a conciliacao ligada
        const est = h("button", { class: "btn btn-ghost", type: "button" }, "Estornar");
        est.addEventListener("click", async () => {
          clear(saida);
          try {
            const motivo = perguntarEstorno(`o pagamento de "${k.descricao}"`);
            if (!motivo) return;
            await api.contaPagarAcao(k.id, "estorno", { motivo });
            await desenhar("Pagamento estornado: a conta voltou para Em aberto.");
          } catch (e) { saida.append(errorNotice(e.message)); }
        });
        acoes.append(est);
      }
      return [formatDate(k.vencimento), k.descricao, k.fornecedor, CATEGORIAS[k.categoria] ?? k.categoria,
        k.compra ? h("a", { href: `#/compras/${k.compra.id}` }, k.compra.numero) : k.pedido ? h("a", { href: `#/pedidos/${k.pedido.id}` }, k.pedido.numero) : "—",
        brl(k.estado === "paga" ? k.valor_pago : k.valor),
        k.estado === "aberta" && k.vencimento < hoje() ? stamp("Vencida", "risk") : k.estado === "paga" ? `paga em ${formatDate(k.pago_em)}` : k.estado === "cancelada" ? (k.motivo_cancelamento ?? "cancelada") : "",
        acoes];
    };
    const desc = inp({ id: "cp-desc" }), forn = inp({ id: "cp-forn", list: "cp-fornecedores" }), venc = h("input", { class: "input", id: "cp-venc", type: "date" }), valor = inp({ id: "cp-valor", inputmode: "decimal", class: "input num" });
    const cat = h("select", { class: "select", id: "cp-cat" }, Object.entries(CATEGORIAS).filter(([k]) => k !== "compra").map(([k, v]) => h("option", { value: k }, v)));
    const erro = h("div", { role: "alert" });
    const criar = h("button", { class: "btn btn-primary", type: "submit" }, "Lançar conta");
    const form = h("form", { class: "stack-s", novalidate: true },
      h("div", { class: "form-grid" }, field(desc.id, "Descrição *", desc), h("datalist", { id: "cp-fornecedores" }, proprios.map((f) => h("option", { value: f.nome }))), field(forn.id, "Fornecedor / favorecido *", forn, "Escolha do cadastro de Fornecedores ou digite outro."), field(cat.id, "Categoria", cat), field(venc.id, "Vencimento *", venc), field(valor.id, "Valor (R$) *", valor)),
      h("div", { class: "row" }, criar), erro);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      clear(erro);
      const v = parseMoneyInput(valor.value.trim());
      if (!desc.value.trim() || !forn.value.trim() || !venc.value || !v) return erro.append(errorNotice("Preencha descrição, fornecedor, vencimento e valor."));
      criar.disabled = true;
      try {
        await api.contaPagarCriar({ descricao: desc.value, fornecedor: forn.value, fornecedor_id: proprios.find((f) => f.nome === forn.value.trim())?.id ?? null, categoria: cat.value, vencimento: venc.value, valor: v });
        await desenhar("Conta lançada.");
      } catch (err) { erro.append(errorNotice(err.message)); criar.disabled = false; }
    });
    const abertasTotal = estado === "aberta" ? contas.reduce((s, k) => s + Number(k.valor), 0) : null;
    clear(conteudo).append(...[
      msg ? h("p", { class: "notice notice-ok", role: "status" }, msg) : null,
      panel({ title: "Contas a pagar", subtitle: estado === "aberta" ? `${contas.length} em aberto · ${brl(abertasTotal)} · vencidas: ${brl(contas.filter((k) => k.vencimento < hoje()).reduce((s, k) => s + Number(k.valor), 0))}` : "", actions: abas },
        saida,
        contas.length ? table({ caption: "Contas", head: ["Vencimento", "Descrição", "Fornecedor", "Categoria", "Origem", "Valor", "", ""], align: ["", "", "", "", "", "r", "", ""], rows: contas.map(linha) })
          : h("p", { class: "result-empty" }, "Nenhuma conta nesta situação.")),
      panel({ title: "Lançar conta avulsa", subtitle: "Frete, serviço de terceiro, imposto, despesa fixa. Parcelas de compra nascem em Compras." }, form,
        method("Regras", "Pagamento não pode ter data futura. Valor diferente da conta exige o motivo: quitar (desconto, juros) ou pagamento parcial (o saldo vira nova conta). Pagamento errado se corrige pelo estorno, com motivo. Cancelar exige motivo; parcela de compra só se cancela cancelando ou encerrando a compra.", "Tudo fica no histórico, que não pode ser alterado.")),
    ].filter(Boolean));
  };
  await desenhar();
}
