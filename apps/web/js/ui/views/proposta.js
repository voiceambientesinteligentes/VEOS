// PROPOSTA COMERCIAL em PDF com a identidade da VOICE, a partir do orcamento do Zoho Books
// (espelho): secoes do proprio orcamento, descricoes, termos e notas escritos pela VOICE no Zoho.
// Custo e margem nunca aparecem. Envio: rascunho de e-mail ou WhatsApp + botao (envio humano).
import { condicaoSugerida } from "../../domain/condicao.js";
import { parametros } from "../../domain/formulario_cfo.js";
import { api } from "../../data/api.js";
import { formatBRL, formatDate, formatDateTime } from "../../domain/format.js";
import { agruparItens, linhasDoOrcamentoVeos, rascunhosEnvio, telefoneWhatsApp, totaisDoOrcamentoVeos, totaisProposta } from "../../domain/proposta.js";
import { clear, errorNotice, field, h, panel, s, stamp, table } from "../dom.js";
import { nomeCodigo } from "../nome.js";
import { botaoCaixaSaida } from "./mensagens.js";

const brl = (v) => formatBRL(String(Number(v ?? 0).toFixed(2)));
const qtd = (v) => Number(v ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STATUS = { draft: ["Rascunho", "neutral"], sent: ["Enviado", "live"], accepted: ["Aceito", "ok"], declined: ["Recusado", "risk"], expired: ["Expirado", "neutral"], invoiced: ["Faturado", "ok"] };
const endereco = (e) => (e ? [e.address, e.street2, [e.city, e.state].filter(Boolean).join(" - "), e.zip].filter(Boolean).join(", ") : "");

// marca VOICE (mesmo desenho do portal), em SVG para sair nitida no PDF
function marca() {
  return s("svg", { viewBox: "0 0 36 36", class: "proposta-marca", "aria-hidden": "true" },
    s("circle", { cx: 18, cy: 18, r: 16.5, fill: "none", stroke: "#a8862f", "stroke-opacity": ".8" }),
    s("circle", { cx: 18, cy: 18, r: 10, fill: "none", stroke: "#2fa3bb", "stroke-opacity": ".7", "stroke-dasharray": "3 3" }),
    s("circle", { cx: 18, cy: 18, r: 3.2, fill: "#a8862f" }),
    s("circle", { cx: 18, cy: 1.5, r: 2, fill: "#ffffff", stroke: "#a8862f", "stroke-width": 1.4 }));
}

export async function telaPropostas(root) {
  const conteudo = h("div", { class: "stack" });
  const busca = h("input", { class: "input", type: "search", placeholder: "Buscar por número ou cliente", "aria-label": "Buscar orçamento" });
  let t;
  busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => desenhar(busca.value), 300); });
  root.append(panel({ title: "Propostas comerciais", subtitle: "Escolha um orçamento do Zoho Books para gerar a proposta em PDF com a identidade da VOICE.", actions: busca }, conteudo));
  async function desenhar(q = "") {
    const d = await api.zohoEspelhoLista("books", "estimates", q, 1);
    clear(conteudo).append(d.linhas.length
      ? table({ caption: "Orçamentos", head: ["Cliente", "Data", "Total", "Situação"], align: ["", "", "r", ""],
        rows: d.linhas.map((l) => [nomeCodigo(l.campos?.customer_name, l.campos?.estimate_number ?? l.nome, `#/propostas/${l.id}`), l.campos?.date ? formatDate(l.campos.date) : "—",
          l.campos?.total !== undefined ? brl(l.campos.total) : "—", stamp(...(STATUS[l.campos?.status] ?? [l.campos?.status ?? "—", "neutral"]))]) })
      : h("p", { class: "result-empty" }, "Nenhum orçamento encontrado no espelho do Zoho."));
  }
  await desenhar();
}

/** Totais por grupo (CDC art. 40: discriminar mao de obra, materiais e equipamentos) sem preco unitario. */
function gruposGlobais(linhas, tipos) {
  const g = { "Equipamentos e materiais": 0, "Mão de obra (instalação, configuração e programação)": 0, "Outros": 0 };
  for (const l of linhas) {
    // orcamento proprio do VEOS: tipo ja conhecido por item (_tipo), nao precisa adivinhar
    const t = l._tipo === "servico" ? "service" : l._tipo === "produto" ? "goods"
      : tipos.get(String(l.item_id ?? "")) ?? (/instala|configura|m[aã]o de obra|programa/i.test(l.name ?? "") ? "service" : "goods");
    g[t === "service" ? "Mão de obra (instalação, configuração e programação)" : t === "goods" ? "Equipamentos e materiais" : "Outros"] += Number(l.item_total) || 0;
  }
  return Object.entries(g).filter(([, v]) => v > 0);
}

export async function telaProposta(root, id) {
  const veos = UUID_RE.test(id);
  let e, custoProdutos = 0, orcVeos = null, cliVeos = null, aprovacao = null;
  if (veos) {
    const { orcamento: o, itens, cliente: cv, aprovacao: ap } = await api.comercialOrcamento(id);
    orcVeos = o; cliVeos = cv ?? null; aprovacao = ap ?? null;
    const t = totaisDoOrcamentoVeos(o);
    e = { estimate_number: o.numero, customer_name: o.cliente_nome, customer_id: o.cliente_zoho_id ?? null, line_items: linhasDoOrcamentoVeos(itens),
      sub_total: t.subtotal, discount_total: t.desconto, tax_total: t.impostos, adjustment: t.ajuste, total: t.total,
      date: (o.criado_em ?? "").slice(0, 10), expiry_date: o.validade ?? null, notes: o.observacao ?? "", terms: "", salesperson_name: "",
      reference_number: o.referencia ?? null, payment_terms_label: o.condicao ?? "", shipping_address: cv?.endereco_obra ? { address: cv.endereco_obra, city: cv.cidade, state: cv.uf } : null, billing_address: null };
    // tipo e custo de cada item ja sao conhecidos (nao precisam do cruzamento com o Diagnostico, so Zoho)
    custoProdutos = itens.filter((i) => i.tipo === "produto" && Number(i.custo_unit) > 0).reduce((a, i) => a + Number(i.custo_unit) * Number(i.quantidade), 0);
  } else {
    e = (await api.zohoEspelhoRegistro("books", "estimates", id)).dados;
  }
  let cli = {};
  if (e.customer_id) { try { cli = (await api.zohoEspelhoRegistro("books", "contacts", String(e.customer_id))).dados ?? {}; } catch { cli = {}; } }
  const secoes = agruparItens(e.line_items);
  // tipo de cada item (produto/servico) pelo cruzamento com o Diagnostico: so para o orcamento do Zoho
  // (do VEOS ja vem em cada item, via _tipo); so direcao/financas leem, sem acesso segue sem
  let tipos = new Map(), ptax = null, pForm = null;
  try {
    const [orcs, cb, f] = await Promise.all([veos ? { orcamentos: [] } : api.cfoOrcamentos(), api.cfoCambio().catch(() => ({ serie: [] })), api.cfoFormulario().catch(() => null)]);
    const este = orcs.orcamentos.find((x) => x.numero === e.estimate_number);
    for (const [i, l] of (este?.linhas ?? []).entries()) { const li = e.line_items[i]; if (li) tipos.set(String(li.item_id ?? ""), l.tipo); if (l.tipo === "goods" && Number(l.custo) > 1) custoProdutos += Number(l.custo) * (Number(l.qtd) || 0); }
    ptax = cb.serie?.length ? cb.serie[cb.serie.length - 1] : null;
    pForm = f ? parametros(f.respostas) : null;
  } catch { /* vendas: sem custos */ }
  const tot = totaisProposta(e);
  const contatoCli = (cli.contact_persons ?? []).find((c) => c.is_primary_contact) ?? (cli.contact_persons ?? [])[0] ?? {};
  const emailCli = cliVeos ? (cliVeos.aceita_contato ? cliVeos.email ?? "" : "") : cli.email || contatoCli.email || "";
  const foneCli = cliVeos ? (cliVeos.aceita_contato ? cliVeos.telefone ?? "" : "") : cli.mobile || contatoCli.mobile || cli.phone || contatoCli.phone || "";

  const canalPadrao = pForm?.canais?.find((x) => x.padrao) ?? null;
  const naAssinatura = canalPadrao && (pForm?.quandoPagaRt ?? "assinatura") === "assinatura" ? (tot.total * (canalPadrao.rt + canalPadrao.comissao)) / 100 : 0;
  const cond = condicaoSugerida({ custoProdutos, total: tot.total, entradaMinima: pForm?.entradaPct ?? 40, validadeDias: pForm?.validadeDias ?? 7, ptax, pagoNaAssinatura: naAssinatura });
  const campo = (idc, rot, valor = "", attrs = {}, dica) => field(idc, rot, h("input", { class: "input", id: idc, type: "text", autocomplete: "off", value: valor, ...attrs }), dica);
  const area = (idc, rot, valor = "", dica) => field(idc, rot, h("textarea", { class: "input", id: idc, rows: 4 }, valor), dica);
  const v = (x) => document.getElementById(x)?.value?.trim() ?? "";
  const doc = h("article", { class: "contrato-doc proposta-doc" });

  // mesmas colunas do orcamento no Zoho Books: No, item e descricao, quantidade, valor unitario, (desconto) e total
  const comDesconto = secoes.some((sec) => sec.itens.some((i) => i.desconto > 0));
  const celItem = (i) => h("td", null, h("strong", null, i.nome), i.descricao ? h("div", { class: "proposta-desc" }, i.descricao) : null);
  const celQtd = (i) => h("td", { class: "r" }, `${qtd(i.quantidade)}${i.unidade ? ` ${i.unidade}` : ""}`);
  function montar() {
    const cab = ["Nº", "Item e descrição", "Qtd", "Valor unit.", ...(comDesconto ? ["Desconto"] : []), "Total"];
    const linhasSecao = (sec) => [
      secoes.length > 1 || sec.secao !== "Itens" ? h("h3", { class: "proposta-secao" }, sec.secao) : null,
      h("table", { class: "contrato-tabela" },
        h("thead", null, h("tr", null, cab.map((t, i) => h("th", { class: i > 1 ? "r" : null }, t)))),
        h("tbody", null, sec.itens.map((i) => h("tr", null,
          h("td", null, String(i.numero)), celItem(i), celQtd(i), h("td", { class: "r" }, brl(i.unitario)),
          comDesconto ? h("td", { class: "r" }, i.desconto > 0 ? `− ${brl(i.desconto)}` : "—") : null, h("td", { class: "r" }, brl(i.total))))),
        secoes.length > 1 ? h("tfoot", null, h("tr", null, h("td", { colspan: cab.length - 1 }, `Subtotal ${sec.secao}`), h("td", { class: "r" }, brl(sec.subtotal)))) : null),
    ];
    const global = v("pp-formato") === "global";
    const blocoEscopo = global
      ? [...secoes.flatMap((sec) => [
          secoes.length > 1 || sec.secao !== "Itens" ? h("h3", { class: "proposta-secao" }, sec.secao) : null,
          h("table", { class: "contrato-tabela" },
            h("thead", null, h("tr", null, h("th", null, "Nº"), h("th", null, "Item e descrição"), h("th", { class: "r" }, "Qtd"))),
            h("tbody", null, sec.itens.map((i) => h("tr", null, h("td", null, String(i.numero)), celItem(i), celQtd(i)))))]),
        h("table", { class: "contrato-tabela" }, h("tbody", null, gruposGlobais(e.line_items, tipos).map(([g, val]) => h("tr", null, h("td", null, g), h("td", { class: "r" }, brl(val))))))]
      : secoes.flatMap(linhasSecao);
    clear(doc).append(...[
      h("header", { class: "proposta-topo" }, marca(), h("div", null, h("p", { class: "proposta-empresa" }, v("pp-emp")), h("p", { class: "proposta-dados" }, [v("pp-cnpj") && `CNPJ ${v("pp-cnpj")}`, v("pp-end"), v("pp-contato")].filter(Boolean).join(" · "))),
        h("div", { class: "proposta-num" }, h("span", null, "Proposta"), h("strong", null, e.estimate_number ?? ""), h("span", null, v("pp-data") ? formatDate(v("pp-data")) : ""))),
      h("h1", null, v("pp-titulo") || "Proposta comercial"),
      h("section", { class: "proposta-cliente" },
        h("p", null, h("strong", null, "Cliente: "), e.customer_name ?? ""),
        endereco(e.shipping_address) || endereco(e.billing_address) ? h("p", null, h("strong", null, "Local: "), endereco(e.shipping_address) || endereco(e.billing_address)) : null,
        e.reference_number ? h("p", null, h("strong", null, "Referência: "), e.reference_number) : null),
      v("pp-intro") ? h("div", { class: "zoho-texto" }, v("pp-intro")) : null,
      h("h2", null, "Escopo e investimento"),
      ...blocoEscopo,
      h("table", { class: "contrato-tabela proposta-totais" }, h("tbody", null,
        tot.desconto ? h("tr", null, h("td", null, "Subtotal"), h("td", { class: "r" }, brl(tot.subtotal))) : null,
        tot.desconto ? h("tr", null, h("td", null, "Desconto"), h("td", { class: "r" }, `− ${brl(tot.desconto)}`)) : null,
        tot.impostos ? h("tr", null, h("td", null, "Impostos destacados"), h("td", { class: "r" }, brl(tot.impostos))) : null,
        tot.ajuste ? h("tr", null, h("td", null, "Ajuste"), h("td", { class: "r" }, brl(tot.ajuste))) : null,
        h("tr", { class: "proposta-total" }, h("td", null, "Investimento total"), h("td", { class: "r" }, brl(tot.total))))),
      h("h2", null, "Condições"),
      v("pp-pag") ? h("p", null, h("strong", null, "Pagamento: "), v("pp-pag")) : h("p", { class: "contrato-modelo" }, "[Condições de pagamento a preencher]"),
      v("pp-prazo") ? h("p", null, h("strong", null, "Prazo: "), v("pp-prazo")) : null,
      h("p", null, h("strong", null, "Validade da proposta: "), v("pp-validade") ? formatDate(v("pp-validade")) : "____/____/______"),
      v("pp-termos") ? h("div", { class: "zoho-texto" }, v("pp-termos")) : null,
      h("div", { class: "contrato-assinaturas" }, h("div", null, h("span", null, "VOICE"), h("span", null, v("pp-contato"))), h("div", null, h("span", null, "DE ACORDO (CLIENTE)"), h("span", null, e.customer_name ?? ""))),
      h("p", { class: "contrato-rodape" }, `Orçamento ${e.estimate_number ?? ""} (${veos ? "VEOS" : "Zoho Books"}) · gerado pelo VEOS em ${formatDateTime(new Date().toISOString())}.`)].filter(Boolean));
  }

  const imprimir = h("button", { class: "btn btn-primary", type: "button" }, "Imprimir / salvar em PDF");
  imprimir.addEventListener("click", () => { montar(); window.print(); });
  const envio = h("div", { class: "stack-s" });
  function desenharEnvio() {
    // alcada da Politica V1 fora do comercial: nada vai ao cliente antes da aprovacao da direcao (o servidor tambem recusa
    // preparar ou enviar a mensagem com origem proposta:<id>); o PDF pode ser gerado para a conferencia interna
    if (aprovacao && !aprovacao.livre) {
      clear(envio).append(h("p", { class: "notice notice-warn" }, "Este orçamento precisa de aprovação da direção antes de ir ao cliente: o PDF serve só para conferência interna. Peça a aprovação na ficha do orçamento."),
        h("a", { class: "btn btn-ghost", href: `#/orcamentos/${id}` }, "Abrir a ficha do orçamento"));
      return;
    }
    const r = rascunhosEnvio({ numero: e.estimate_number ?? "", cliente: (cliVeos?.contato_nome || contatoCli.first_name || e.customer_name || "").trim().split(" ")[0], total: tot.total, validade: v("pp-validade"), contato: v("pp-contato") });
    const tel = telefoneWhatsApp(foneCli);
    clear(envio).append(...[
      h("p", { class: "field-hint" }, "1. Salve o PDF (botão acima). 2. Abra o rascunho, anexe o PDF, revise e envie. O VEOS não envia nada sozinho."),
      h("div", { class: "row" },
        h("a", { class: "btn btn-ghost", href: `mailto:${encodeURIComponent(emailCli)}?subject=${encodeURIComponent(r.assunto)}&body=${encodeURIComponent(r.corpo)}` }, emailCli ? `E-mail para ${emailCli}` : "Rascunho de e-mail"),
        h("a", { class: "btn btn-ghost", href: `https://wa.me/${tel}?text=${encodeURIComponent(r.whatsapp)}`, target: "_blank", rel: "noopener noreferrer" }, tel ? "WhatsApp do cliente" : "WhatsApp (escolher contato)")),
      h("div", { class: "row" },
        botaoCaixaSaida({ canal: "email", destinatario: emailCli || null, assunto: r.assunto, corpo: r.corpo, origem: `proposta:${id}` }, "Guardar e-mail na caixa de saída"),
        botaoCaixaSaida({ canal: "whatsapp", destinatario: foneCli || null, corpo: r.whatsapp, origem: `proposta:${id}` }, "Guardar WhatsApp na caixa de saída")),
      h("details", { class: "rascunho" }, h("summary", null, "Ver texto do e-mail"), h("pre", { class: "rascunho-corpo" }, `${r.assunto}\n\n${r.corpo}`)),
      cliVeos && !cliVeos.aceita_contato ? h("p", { class: "notice notice-warn" }, "Este cliente não autorizou mensagens da VOICE (LGPD): entregue a proposta pessoalmente ou peça a autorização antes.") : null,
      orcVeos && ["rascunho", "expirado"].includes(orcVeos.estado) ? marcarEnviado() : orcVeos?.estado === "enviado" ? h("p", { class: "notice notice-ok" }, `Marcado como enviado em ${formatDateTime(orcVeos.enviado_em)}.`) : null].filter(Boolean));
  }
  function marcarEnviado() {
    // alcada da Politica V1 fora do comercial: so depois da aprovacao da direcao (o servidor confere de novo)
    if (aprovacao && !aprovacao.livre) return h("p", { class: "notice notice-warn" }, "Este orçamento precisa de aprovação da direção antes de ir ao cliente. Peça a aprovação na ficha do orçamento.");
    const b = h("button", { class: "btn btn-ghost", type: "button" }, "Já enviei ao cliente: marcar como enviado");
    b.addEventListener("click", async () => { b.disabled = true; try { await api.orcamentoSituacao(id, "enviado"); orcVeos.estado = "enviado"; orcVeos.enviado_em = new Date().toISOString(); desenharEnvio(); } catch (err) { b.disabled = false; b.after(errorNotice(err.message)); } });
    return b;
  }
  const form = panel({ title: `Proposta do orçamento ${e.estimate_number ?? ""}`, subtitle: `${e.customer_name ?? ""} · ${brl(tot.total)} · confira, complete e gere o PDF.` },
    h("div", { class: "form-grid" },
      campo("pp-titulo", "Título", e.subject || `Automação para ${e.customer_name ?? "o seu ambiente"}`),
      campo("pp-data", "Data", e.date ?? new Date().toISOString().slice(0, 10), { type: "date" }),
      campo("pp-validade", "Validade", e.expiry_date ?? cond.validade ?? "", { type: "date" }, "Curta para itens importados (o CDC presume 10 dias se não estiver escrita)."),
      field("pp-formato", "Formato", h("select", { class: "select", id: "pp-formato" }, h("option", { value: "detalhado" }, "Detalhado (como no Zoho Books): Nº, item, quantidade, valor unitário e total"), h("option", { value: "global" }, "Global: itens com quantidade e totais por grupo")), "O detalhado repete as colunas do orçamento no Books. O global esconde o preço de cada item e mostra os totais de mão de obra e de materiais (o CDC pede os dois separados)."),
      campo("pp-pag", "Condições de pagamento", (veos && e.payment_terms_label) || cond.texto || (e.payment_terms_label ?? ""), {}, veos && e.payment_terms_label ? "A condição salva no orçamento." : cond.texto ? "Sugerida pelo CFO: sinal cobre o material, etapas, validade e dólar do dia. Ajuste se precisar." : "Preencha conforme a negociação."),
      campo("pp-prazo", "Prazo de execução", orcVeos?.prazo_execucao ?? ""),
      campo("pp-contato", "Responsável VOICE", e.salesperson_name ?? ""),
      campo("pp-emp", "Empresa", "VOICE Ambientes Inteligentes"), campo("pp-cnpj", "CNPJ", "12.323.599/0001-83"), campo("pp-end", "Endereço", "Balneário Camboriú/SC")),
    area("pp-intro", "Apresentação (opcional)", ""),
    area("pp-termos", "Termos e observações", [e.notes, e.terms].filter(Boolean).join("\n\n"), veos ? "Vêm da observação do orçamento; ajuste se precisar." : "Vêm das notas e termos do orçamento no Zoho; ajuste se precisar."),
    h("div", { class: "row" }, imprimir));
  form.classList.add("nao-imprimir");
  const painelEnvio = panel({ title: "Enviar ao cliente", subtitle: emailCli || foneCli ? `Contato${veos ? "" : " do Zoho"}: ${[emailCli, foneCli].filter(Boolean).join(" · ")}` : `Cliente sem e-mail/telefone${veos ? "" : " no Zoho"}.` }, envio);
  painelEnvio.classList.add("nao-imprimir");
  form.addEventListener("input", () => { montar(); desenharEnvio(); });
  root.append(h("p", { class: "nao-imprimir" }, veos ? h("a", { href: `#/orcamentos/${id}` }, "‹ Orçamento") : h("a", { href: "#/propostas" }, "‹ Propostas")), form, painelEnvio, doc);
  montar();
  desenharEnvio();
  if (!secoes.length) root.prepend(errorNotice(veos ? "Este orçamento não tem itens." : "Este orçamento não tem itens no espelho do Zoho."));
}
