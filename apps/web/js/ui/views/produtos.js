// CATALOGO DE PRODUTOS do VEOS: grade com fotos, ficha completa (nomes, variantes de origem,
// ficha tecnica, compras, vinculos com o Zoho, historico de precos) e revisao de duplicados.
// Preco de compra = ultimo preco pago (sem frete/impostos). Preco de venda: so com alcada.
import { api } from "../../data/api.js";
import { parseMoneyInput } from "../../domain/controls.js";
import { formatBRL, formatDate, formatDateTime } from "../../domain/format.js";
import { custoAquisicao, precoSugerido } from "../../domain/preco.js";
import { clear, errorNotice, field, h, method, panel, stamp, stat, table } from "../dom.js";

const brl = (v) => (v === null || v === undefined || v === "" ? "—" : formatBRL(String(Number(v).toFixed(2))));
const SIT = { ativo: ["Ativo", "ok"], inativo: ["Inativo", "neutral"], revisar: ["Conferir", "warn"], excluido: ["Excluído", "risk"] };
const produtoCriar = (dados) => api.produtoCriar(dados);
const produtoFoto = (id, imagem) => api.produtoFoto(id, imagem);
const FOTO_MAX = 2 * 1024 * 1024;
/** Arquivo de imagem escolhido -> data URL (so JPEG, PNG ou WebP ate 2 MB; o servidor confere de novo pelos bytes). */
function lerArquivoFoto(arquivo) {
  return new Promise((ok, falha) => {
    if (!arquivo) return ok(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(arquivo.type)) return falha(new Error("a foto precisa ser JPEG, PNG ou WebP"));
    if (arquivo.size > FOTO_MAX) return falha(new Error("foto acima de 2 MB: reduza a imagem e envie de novo"));
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => falha(new Error("não foi possível ler o arquivo da foto"));
    r.readAsDataURL(arquivo);
  });
}
const campoFoto = (id) => h("input", { class: "input", id, type: "file", accept: "image/jpeg,image/png,image/webp" });

/** Formulario "Novo produto" (direcao e operacoes): codigo PRD sai do banco. */
function formularioNovoProduto(d) {
  const inp = (id, attrs = {}) => h("input", { class: "input", id, type: "text", autocomplete: "off", ...attrs });
  const c = {
    nome: inp("np-nome", { maxlength: "200", placeholder: "ex.: Sensor de presença de teto Zigbee" }),
    marca: inp("np-marca", { maxlength: "120" }), modelo: inp("np-modelo", { maxlength: "120" }),
    tipo: h("select", { class: "select", id: "np-tipo" }, h("option", { value: "produto" }, "Produto"), h("option", { value: "servico" }, "Serviço")),
    unidade: h("select", { class: "select", id: "np-unidade" }, (d.unidades ?? ["un"]).map((u) => h("option", { value: u }, u))),
    categoria: h("select", { class: "select", id: "np-categoria" }, h("option", { value: "" }, "Escolha"), (d.categorias ?? []).map((x) => h("option", { value: x }, x))),
    custo: inp("np-custo", { inputmode: "decimal", placeholder: "opcional" }),
    preco: inp("np-preco", { inputmode: "decimal", placeholder: "opcional" }),
    descricao: h("textarea", { class: "input", id: "np-desc", rows: 2, maxlength: "5000", placeholder: "Aparece na proposta (opcional)" }),
    ficha: h("textarea", { class: "input", id: "np-ficha", rows: 4, placeholder: "Uma linha por item, ex.:\nTensão: 127/220 V\nProtocolo: Zigbee 3.0\nGarantia: 12 meses" }),
    foto: campoFoto("np-foto"),
  };
  const previa = h("img", { class: "produto-novo-previa", alt: "Prévia da foto", hidden: true });
  c.foto.addEventListener("change", () => { const f = c.foto.files?.[0]; if (f && f.type.startsWith("image/")) { previa.src = URL.createObjectURL(f); previa.hidden = false; } else previa.hidden = true; });
  const erro = h("div", { role: "alert" });
  const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Cadastrar produto");
  const form = h("form", { class: "stack-s produto-novo", novalidate: true },
    h("div", { class: "form-grid" }, field(c.nome.id, "Nome *", c.nome), field(c.marca.id, "Marca", c.marca), field(c.modelo.id, "Modelo", c.modelo), field(c.tipo.id, "Tipo", c.tipo),
      field(c.unidade.id, "Unidade", c.unidade), field(c.categoria.id, "Categoria", c.categoria),
      d.pode_custo ? field(c.custo.id, "Custo (R$)", c.custo, "Último preço pago; fica no histórico.") : null,
      d.pode_preco ? field(c.preco.id, "Preço de venda (R$)", c.preco, "Só a direção define; fica no histórico.") : null),
    field(c.descricao.id, "Descrição", c.descricao), field(c.ficha.id, "Ficha técnica", c.ficha),
    h("div", { class: "produto-novo-foto" }, field(c.foto.id, "Foto (JPEG, PNG ou WebP até 2 MB)", c.foto), previa),
    h("p", { class: "field-hint" }, "O código PRD é gerado sozinho. Marca, modelo e foto podem ser trocados depois na ficha do produto."),
    h("div", { class: "row" }, botao), erro);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    clear(erro);
    const probs = [];
    if (c.nome.value.trim().length < 2) probs.push("Informe o nome do produto.");
    const custo = c.custo.value.trim() ? parseMoneyInput(c.custo.value) : "";
    const preco = c.preco.value.trim() ? parseMoneyInput(c.preco.value) : "";
    if (custo === null) probs.push("Custo inválido (use 1.234,56).");
    if (preco === null) probs.push("Preço de venda inválido (use 1.234,56).");
    if (probs.length) return erro.append(h("ul", { class: "list-plain" }, probs.map((p) => h("li", { class: "field-error" }, p))));
    botao.disabled = true;
    try {
      const imagem = await lerArquivoFoto(c.foto.files?.[0]); // confere a foto antes de criar o produto
      const dados = { nome: c.nome.value.trim(), marca: c.marca.value, modelo: c.modelo.value, tipo: c.tipo.value, unidade: c.unidade.value, categoria: c.categoria.value, descricao: c.descricao.value, ficha: c.ficha.value };
      if (custo) dados.custo = custo;
      if (preco) dados.preco_venda = preco;
      const r = await produtoCriar(dados);
      let aviso = "";
      if (imagem) { try { await produtoFoto(r.produto_id, imagem); } catch (e) { aviso = `?aviso=${encodeURIComponent(`Produto ${r.codigo} cadastrado, mas a foto não foi enviada: ${e.message}`)}`; } }
      location.hash = `#/produtos/${r.produto_id}${aviso}`;
    } catch (e) { erro.append(errorNotice(e.message)); } finally { botao.disabled = false; }
  });
  return form;
}

const foto = (url, alt, cls = "produto-foto") => (url ? h("img", { src: url, alt, class: cls, loading: "lazy" }) : h("div", { class: `${cls} produto-sem-foto`, role: "img", "aria-label": "sem foto" }, "sem foto"));

export async function telaProdutos(root) {
  const busca = h("input", { class: "input", type: "search", placeholder: "Nome, código, marca, modelo ou categoria", "aria-label": "Buscar produto" });
  const sit = h("select", { class: "select", "aria-label": "Situação" }, h("option", { value: "" }, "Todas"), Object.entries(SIT).map(([k, [r]]) => h("option", { value: k }, r)));
  const conteudo = h("div", { class: "stack" });
  const novoArea = h("div");
  const novoBotao = h("button", { class: "btn btn-primary", type: "button", hidden: true }, "Novo produto");
  let pagina = 1, t, ultimo = null;
  novoBotao.addEventListener("click", () => {
    if (!ultimo) return;
    clear(novoArea).append(panel({ title: "Novo produto", subtitle: "Cadastro direto no catálogo do VEOS, com código PRD automático." }, formularioNovoProduto(ultimo)));
    document.getElementById("np-nome")?.focus();
  });
  async function desenhar() {
    const d = await api.produtos({ busca: busca.value, situacao: sit.value, pagina });
    ultimo = d;
    novoBotao.hidden = !d.pode_cadastrar;
    const paginas = Math.max(1, Math.ceil(d.total / 60));
    const nav = h("div", { class: "row" });
    if (pagina > 1) { const b = h("button", { class: "btn btn-ghost", type: "button" }, "‹ Anteriores"); b.addEventListener("click", () => { pagina--; desenhar(); }); nav.append(b); }
    nav.append(h("span", { class: "field-hint" }, `Página ${pagina} de ${paginas} · ${d.total} produto(s)`));
    if (pagina < paginas) { const b = h("button", { class: "btn btn-ghost", type: "button" }, "Próximos ›"); b.addEventListener("click", () => { pagina++; desenhar(); }); nav.append(b); }
    clear(conteudo).append(
      d.produtos.length
        ? h("ul", { class: "produtos-grade list-plain" }, d.produtos.map((p) => h("li", null, h("a", { class: "produto-cartao", href: `#/produtos/${p.id}` },
          foto(p.foto, p.nome),
          h("span", { class: "produto-codigo" }, p.codigo),
          h("strong", { class: "produto-nome" }, p.nome),
          h("span", { class: "field-hint" }, [p.marca, p.modelo].filter(Boolean).join(" · ") || " "),
          h("span", { class: "produto-precos" }, `Compra ${brl(p.custo_ultimo)}`, h("br"), p.preco_venda ? `Venda ${brl(p.preco_venda)}` : "Venda: não definido"),
          h("span", { class: "row" }, p.situacao !== "ativo" ? stamp(...SIT[p.situacao]) : null, p.duplicados_a_revisar ? stamp(`${p.duplicados_a_revisar} duplicado(s) a revisar`, "warn") : null)))))
        : h("p", { class: "result-empty" }, "Nenhum produto encontrado."),
      nav);
  }
  busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { pagina = 1; desenhar(); }, 300); });
  sit.addEventListener("change", () => { pagina = 1; desenhar(); });
  root.append(novoArea, panel({ title: "Catálogo de produtos", subtitle: "Catálogo próprio do VEOS. Preço de compra = último preço pago (sem frete e impostos de importação). A busca não depende de acento e procura em nome, marca, modelo, código e categoria.",
    actions: h("div", { class: "row" }, novoBotao, h("a", { class: "btn btn-ghost", href: "#/produtos/pendentes" }, "Cadastro pendente"), h("a", { class: "btn btn-ghost", href: "#/produtos/revisao" }, "Revisar duplicados"), busca, sit) }, conteudo));
  await desenhar();
  if (new URLSearchParams(location.hash.split("?")[1] ?? "").get("novo") && ultimo?.pode_cadastrar) novoBotao.click();
  root.append(painelCatalogoUnico(desenhar));
  // aviso dos produtos que entraram em orcamentos sem cadastro (nao trava a tela se falhar)
  api.produtosPendentes().then((d) => {
    if (d.totais.pendente) root.prepend(h("p", { class: "notice notice-warn", role: "status" }, `${d.totais.pendente} produto(s) entraram em orçamentos sem cadastro. `, h("a", { href: "#/produtos/pendentes" }, "Resolver")));
  }).catch(() => {});
}

/**
 * CATALOGO UNICO (COO-04): mostra quanto do Zoho ja esta no catalogo do VEOS e traz o resto (so a direcao), sem duplicar.
 * Custo e preco de venda nao sao copiados: ficam anotados no produto e seguem a alcada propria.
 */
export function painelCatalogoUnico(aoMesclar = () => {}) {
  const area = h("div", { class: "stack-s", "aria-live": "polite" }, h("p", { class: "muted" }, "Conferindo os itens do Zoho…"));
  async function carregar() {
    try {
      const d = await api.catalogoMesclagem();
      const r = d.resumo;
      const botao = h("button", { class: "btn btn-primary", type: "button" }, `Trazer para o catálogo (${r.novos + r.a_ligar + r.parecidos})`);
      botao.addEventListener("click", async () => {
        botao.disabled = true;
        try {
          const f = await api.catalogoMesclar();
          clear(area).append(h("p", { class: "notice notice-ok", role: "status" }, f.mensagem ?? `Pronto: ${f.criados} produto(s) novo(s), ${f.ligados} ligado(s) ao item do Zoho e ${f.vinculos_a_revisar} para revisar em Revisar duplicados.`));
          aoMesclar();
          setTimeout(carregar, 1500);
        } catch (e) { area.append(errorNotice(e.message)); botao.disabled = false; }
      });
      clear(area).append(
        h("div", { class: "cfo-stats" },
          stat("Itens no Zoho", String(r.itens_zoho), "espelho do Zoho Books (continua igual)"), stat("Já no catálogo", String(r.ja_ligados), "ligados a um produto"),
          stat("Para trazer", String(r.novos + r.a_ligar), r.repetidos_no_zoho ? `${r.repetidos_no_zoho} repetido(s) no Zoho entram no mesmo produto` : "viram produto do VEOS"),
          stat("Para revisar", String(r.a_revisar + r.parecidos), "mesmo nome/modelo: decida em Revisar duplicados")),
        r.pronto ? h("p", { class: "notice notice-ok" }, "Catálogo único: todos os itens do Zoho já estão no catálogo do VEOS.")
          : d.pode_mesclar ? h("div", { class: "row" }, botao, h("a", { class: "btn btn-ghost", href: "#/produtos/revisao" }, "Revisar duplicados"))
            : h("p", { class: "field-hint" }, "Só a direção traz os itens do Zoho para o catálogo."),
        d.novos.length ? method(`Ver os itens que viram produto (${r.novos})`, ...d.novos.map((n) => `${n.nome}${n.tipo === "servico" ? " (serviço)" : ""}${n.situacao === "inativo" ? " (inativo no Zoho)" : ""}${n.repetidos ? ` · +${n.repetidos} repetido(s)` : ""}`)) : null,
        d.parecidos.length ? method(`Ver os parecidos com produtos do VEOS (${r.parecidos})`, ...d.parecidos.map((x) => `${x.nome} ↔ ${x.codigo} (${x.evidencia})`)) : null,
        h("p", { class: "field-hint" }, "Cada produto novo vem completo: ficha técnica, categoria, marca, descrição, foto, custo e preço de venda que estão no Zoho (com histórico). Item que já existe no catálogo do AliExpress não é duplicado: fica ligado ao produto que já existe."));
    } catch (e) { clear(area).append(e.status === 403 ? h("p", { class: "field-hint" }, "Sem acesso.") : errorNotice(e.message)); }
  }
  carregar();
  return panel({ title: "Catálogo único com o Zoho", subtitle: "Um catálogo só: cada item do Zoho Books ligado a um produto do VEOS, sem duplicar." }, area);
}

function painelPreco(d, recarregar) {
  const p = d.produto;
  const saida = h("div", { role: "status" });
  const inp = (id, rot, dica) => field(id, rot, h("input", { class: "input num", id, inputmode: "decimal", autocomplete: "off" }), dica);
  const resultado = h("div", { class: "stack-s" });
  const ler = (id) => document.getElementById(id)?.value?.trim() ?? "";
  const calc = () => {
    const custo = custoAquisicao(p.custo_ultimo, parseMoneyInput(ler("pr-frete") || "0"), parseMoneyInput(ler("pr-imp") || "0"));
    const r = precoSugerido(custo, ler("pr-dv"), ler("pr-df"), ler("pr-ml"));
    clear(resultado).append(
      h("p", null, "Custo de aquisição considerado: ", h("strong", null, brl(custo)), ler("pr-frete") || ler("pr-imp") ? "" : " (sem frete/impostos: informe para não subestimar)"),
      r ? h("p", null, `Markup ${String(r.markup).replace(".", ",")} → preço sugerido `, h("strong", null, brl(r.preco)), " (simulação)")
        : h("p", { class: "field-hint" }, "Preencha DV, DF e ML (a soma precisa ser menor que 100%)."));
    return r;
  };
  const form = h("div", { class: "form-grid" },
    inp("pr-frete", "Frete por unidade (R$)", "Rateio do frete da compra."), inp("pr-imp", "Impostos de importação por unidade (R$)", "Ex.: imposto de importação e ICMS pagos."),
    inp("pr-dv", "DV · despesas variáveis (%)", "Impostos sobre a venda, comissão, taxas de cartão."), inp("pr-df", "DF · despesas fixas (%)", "Despesas fixas ÷ faturamento médio."), inp("pr-ml", "ML · margem de lucro (%)", "Meta desejada."));
  form.addEventListener("input", calc);
  const definir = h("button", { class: "btn btn-primary", type: "button" }, "Registrar como preço de venda");
  definir.addEventListener("click", async () => {
    const r = calc();
    if (!r) return saida.append(errorNotice("Complete a simulação antes."));
    const motivo = prompt(`Registrar ${brl(r.preco)} como preço de venda? Informe a base (ex.: markup Sebrae DV x DF y ML z):`, `Markup Sebrae: DV ${ler("pr-dv")}% DF ${ler("pr-df")}% ML ${ler("pr-ml")}% sobre custo de aquisição`);
    if (!motivo) return;
    try { await api.produtoPreco(p.id, { campo: "preco_venda", valor: r.preco.toFixed(2), motivo }); await recarregar("Preço de venda registrado (histórico guardado)."); } catch (e) { saida.append(errorNotice(e.message)); }
  });
  calc();
  return panel({ title: "Formação de preço (simulação)", subtitle: "Método de markup do Sebrae: Markup = 100 ÷ [100 − (DV + DF + ML)]. Os percentuais da VOICE ainda não estão definidos." },
    h("div", { class: "grid-4" }, stat("Último preço pago", brl(p.custo_ultimo), p.custo_data ? `em ${formatDate(p.custo_data)}` : ""), stat("Menor / maior pago", `${brl(p.custo_min)} / ${brl(p.custo_max)}`),
      stat("Preço de venda", p.preco_venda ? brl(p.preco_venda) : "não definido", p.preco_venda ? "" : "lacuna: definir com a alçada"), stat("Margem bruta", p.preco_venda && p.custo_ultimo ? `${(((p.preco_venda - p.custo_ultimo) / p.preco_venda) * 100).toFixed(1).replace(".", ",")}%` : "—", "sobre o último preço pago")),
    form, resultado, d.pode.preco ? h("div", { class: "row" }, definir) : h("p", { class: "field-hint" }, "Só a direção registra preço de venda (proposta de alçada na Biblioteca)."), saida,
    method("Fonte e cuidados", "Sebrae: formação de preço por markup (despesas variáveis, fixas e margem de lucro em % do preço).", "O preço pago no AliExpress não inclui frete nem impostos de importação: o custo real é maior.",
      "A margem de contribuição oficial da Política V1 continua sendo conferida na Negociação ao Vivo."));
}

function painelDuplicados(d, recarregar) {
  const saida = h("div", { role: "status" });
  const linhas = d.vinculos.map((v) => {
    const acoes = h("div", { class: "row" });
    if (d.pode.duplicados && v.situacao === "a_revisar") {
      for (const [pref, rot] of [["novo", "É o mesmo: fica o novo"], ["ambos", "É o mesmo: manter os dois"]]) {
        const b = h("button", { class: "btn btn-ghost", type: "button" }, rot);
        b.addEventListener("click", async () => { try { await api.produtoVinculo(v.id, { situacao: "confirmado", preferencia: pref }); await recarregar("Decisão registrada."); } catch (e) { saida.append(errorNotice(e.message)); } });
        acoes.append(b);
      }
      const nao = h("button", { class: "btn btn-ghost", type: "button" }, "Não é o mesmo");
      nao.addEventListener("click", async () => { try { await api.produtoVinculo(v.id, { situacao: "descartado" }); await recarregar("Registrado: são produtos diferentes."); } catch (e) { saida.append(errorNotice(e.message)); } });
      acoes.append(nao);
    }
    return h("li", { class: "panel panel-tight stack-s" },
      h("div", { class: "row" }, stamp(v.relacao === "mesmo_produto" ? "Mesmo produto" : "Possível duplicado", v.relacao === "mesmo_produto" ? "live" : "warn"),
        stamp(v.situacao === "a_revisar" ? "A revisar" : v.situacao === "confirmado" ? `Confirmado · fica ${v.preferencia === "novo" ? "o novo" : v.preferencia === "antigo" ? "o antigo" : "os dois"}` : "Descartado", v.situacao === "a_revisar" ? "warn" : "ok")),
      h("p", null, h("strong", null, "Item do Zoho: "), v.zoho ? `${v.zoho.nome}${v.zoho.sku ? ` · ${v.zoho.sku}` : ""} · compra ${brl(v.zoho.compra)} · venda ${brl(v.zoho.venda)}` : v.zoho_item_id, " ",
        h("a", { href: `#/zoho/books/items/${v.zoho_item_id}` }, "abrir")),
      h("p", { class: "field-hint" }, v.evidencia), acoes);
  });
  return panel({ title: "Itens parecidos no Zoho", subtitle: "Duplicado certo (mesmo anúncio): preferência pelo cadastro novo. Só nome parecido: os dois ficam até você decidir." },
    linhas.length ? h("ul", { class: "list-plain stack-s" }, linhas) : h("p", { class: "result-empty" }, "Nenhum item parecido no Zoho."), saida);
}

export async function telaProduto(root, id) {
  async function desenhar(msg) {
    const d = await api.produto(id);
    const p = d.produto;
    const recarregar = (m) => desenhar(m);
    const nomeEd = h("input", { class: "input", id: "pd-nome", value: p.nome });
    const marcaEd = h("input", { class: "input", id: "pd-marca", value: p.marca ?? "", maxlength: "120", autocomplete: "off" });
    const modeloEd = h("input", { class: "input", id: "pd-modelo", value: p.modelo ?? "", maxlength: "120", autocomplete: "off" });
    const descEd = h("textarea", { class: "input", id: "pd-desc", rows: 3 }, p.descricao ?? "");
    // categoria: lista do catalogo unico; uma categoria antiga fora da lista continua aparecendo para nao se perder
    const cats = [...new Set([...(d.categorias ?? []), ...(p.categoria ? [p.categoria] : [])])];
    const catEd = cats.length
      ? h("select", { class: "select", id: "pd-cat" }, h("option", { value: "" }, "Sem categoria"), cats.map((x) => h("option", { value: x, selected: x === p.categoria }, x)))
      : h("input", { class: "input", id: "pd-cat", value: p.categoria ?? "" });
    const sitEd = h("select", { class: "select", id: "pd-sit" }, Object.entries(SIT).map(([k, [r]]) => h("option", { value: k, selected: k === p.situacao }, r)));
    const saida = h("div", { role: "status" });
    const salvar = h("button", { class: "btn btn-ghost", type: "button" }, "Salvar dados");
    salvar.addEventListener("click", async () => {
      try { await api.produtoEditar(p.id, { nome: nomeEd.value, marca: marcaEd.value, modelo: modeloEd.value, descricao: descEd.value, categoria: catEd.value, situacao: sitEd.value }); await desenhar("Dados salvos."); } catch (e) { saida.append(errorNotice(e.message)); }
    });
    const fotoEd = campoFoto("pd-foto");
    const enviarFoto = h("button", { class: "btn btn-ghost", type: "button" }, p.imagem ? "Trocar foto" : "Enviar foto");
    enviarFoto.addEventListener("click", async () => {
      clear(saida);
      if (!fotoEd.files?.[0]) return saida.append(errorNotice("Escolha o arquivo da foto."));
      enviarFoto.disabled = true;
      try { await produtoFoto(p.id, await lerArquivoFoto(fotoEd.files[0])); await desenhar("Foto salva."); } catch (e) { saida.append(errorNotice(e.message)); enviarFoto.disabled = false; }
    });
    const fichaUnica = [];
    const vistos = new Set();
    for (const f of d.fontes) for (const a of f.ficha ?? []) { const k = `${a.atributo}=${a.valor}`; if (!vistos.has(k)) { vistos.add(k); fichaUnica.push(a); } }
    clear(root).append(...[
      h("p", null, h("a", { href: "#/produtos" }, "‹ Catálogo")),
      msg ? h("p", { class: "notice notice-ok", role: "status" }, msg) : null,
      panel({ title: `${p.codigo} · ${p.nome}`, subtitle: [p.marca, p.modelo, p.unidade].filter(Boolean).join(" · "), actions: stamp(...SIT[p.situacao]) },
        h("div", { class: "produto-topo" }, foto(p.foto, p.nome, "produto-foto produto-foto-grande"),
          h("div", { class: "stack-s produto-dados" },
            d.pode.editar ? h("div", { class: "form-grid" }, field(nomeEd.id, "Nome interno", nomeEd), field(marcaEd.id, "Marca", marcaEd), field(modeloEd.id, "Modelo", modeloEd),
              field(catEd.id, "Categoria", catEd), field(sitEd.id, "Situação", sitEd)) : null,
            d.pode.editar ? field(descEd.id, "Descrição (aparece na proposta)", descEd) : (p.descricao ? h("p", null, p.descricao) : null),
            d.pode.editar ? h("div", { class: "row" }, salvar) : null,
            d.pode.foto ? h("div", { class: "produto-novo-foto" }, field(fotoEd.id, "Foto (JPEG, PNG ou WebP até 2 MB)", fotoEd), enviarFoto) : null, saida,
            h("p", { class: "field-hint" }, `Origem: ${p.origem}${p.zoho_item_id ? ` · item do Zoho ${p.zoho_item_id}` : " · ainda não está no Zoho"}`)))),
      painelPreco(d, recarregar),
      panel({ title: `Anúncios e variantes de origem (${d.fontes.length})`, subtitle: "Nome do fornecedor exatamente como no pedido. Um produto pode ter vários anúncios/fornecedores." },
        h("ul", { class: "list-plain stack-s" }, d.fontes.map((f) => h("li", { class: "panel panel-tight produto-fonte" },
          foto(f.foto, f.variante ?? f.sku_interno, "produto-foto produto-foto-mini"),
          h("div", { class: "stack-s" },
            h("div", { class: "row" }, h("strong", null, f.sku_interno), f.variante ? stamp(f.variante, "neutral") : null, f.agrupamento_a_confirmar ? stamp("Conferir foto", "warn") : null,
              /removido|não está mais/i.test(f.situacao_anuncio ?? "") ? stamp("Anúncio removido", "risk") : null),
            h("p", null, f.nome_fornecedor ?? ""),
            h("p", { class: "field-hint" }, [f.fornecedor, f.ultimo_preco ? `último ${brl(f.ultimo_preco)} em ${f.ultima_compra ? formatDate(f.ultima_compra) : "—"}` : null, f.qtd_total ? `${f.qtd_total} comprado(s) em ${f.n_pedidos ?? "?"} pedido(s)` : null].filter(Boolean).join(" · ")),
            h("div", { class: "row" }, f.link ? h("a", { href: f.link, target: "_blank", rel: "noopener noreferrer" }, "Anúncio") : null, f.link_alternativo ? h("a", { href: f.link_alternativo, target: "_blank", rel: "noopener noreferrer" }, "Anúncio alternativo") : null),
            f.descricao ? h("details", { class: "method" }, h("summary", null, "Descrição do fornecedor"), h("div", { class: "zoho-texto" }, f.descricao)) : null))))),
      panel({ title: `Ficha técnica (${fichaUnica.length})`, subtitle: "Do anúncio de origem (AliExpress) ou do cadastro do item no Zoho Books." },
        fichaUnica.length ? table({ caption: "Ficha técnica", head: ["Atributo", "Valor"], rows: fichaUnica.map((a) => [a.atributo, a.valor ?? "—"]) }) : h("p", { class: "result-empty" }, "Sem ficha técnica.")),
      painelDuplicados(d, recarregar),
      panel({ title: `Compras de origem (${d.compras.length})` },
        table({ caption: "Pedidos", head: ["Data", "Pedido", "Loja", "Variante", "Qtd", "Preço unit.", "Situação"], align: ["", "", "", "", "r", "r", ""],
          rows: d.compras.map((c) => [c.data ? formatDate(c.data) : "—", c.pedido, c.loja ?? "—", c.variante ?? "—", String(c.quantidade ?? "—"), brl(c.preco_unit), c.status ?? "—"]) })),
      panel({ title: "Histórico de preços", subtitle: "Não pode ser alterado." },
        table({ caption: "Histórico", head: ["Quando", "Campo", "De", "Para", "Quem", "Motivo"], rows: d.historico.map((x) => [formatDateTime(x.em), x.campo === "preco_venda" ? "Venda" : "Compra", brl(x.de), brl(x.para), x.quem, x.motivo ?? ""]) })),
    ].filter(Boolean));
  }
  const aviso = new URLSearchParams(location.hash.split("?")[1] ?? "").get("aviso");
  await desenhar();
  if (aviso) root.prepend(h("p", { class: "notice notice-warn", role: "status" }, aviso.slice(0, 300)));
}

export async function telaRevisaoProdutos(root) {
  async function desenhar(msg) {
    const d = await api.produtosRevisao();
    const porProduto = new Map();
    for (const v of d.vinculos) { const k = v.produto.id; if (!porProduto.has(k)) porProduto.set(k, { produto: v.produto, foto: v.foto, vinculos: [] }); porProduto.get(k).vinculos.push(v); }
    const saida = h("div", { role: "status" });
    clear(root).append(...[
      h("p", null, h("a", { href: "#/produtos" }, "‹ Catálogo")),
      msg ? h("p", { class: "notice notice-ok", role: "status" }, msg) : null,
      panel({ title: `Possíveis duplicados (${porProduto.size} produto(s))`, subtitle: "Os dois cadastros ficam até você decidir. Abra o item do Zoho para comparar." },
        porProduto.size ? h("ul", { class: "list-plain stack-s" }, [...porProduto.values()].map((g) => h("li", { class: "panel panel-tight produto-fonte" },
          foto(g.foto, g.produto.nome, "produto-foto produto-foto-mini"),
          h("div", { class: "stack-s" }, h("a", { href: `#/produtos/${g.produto.id}` }, h("strong", null, `${g.produto.codigo} · ${g.produto.nome}`)),
            h("ul", { class: "list-plain stack-s" }, g.vinculos.map((v) => {
              const acoes = h("span", { class: "row" });
              for (const [sit, pref, rot] of [["confirmado", "novo", "Mesmo: fica o novo"], ["confirmado", "ambos", "Mesmo: manter os dois"], ["descartado", null, "Não é o mesmo"]]) {
                const b = h("button", { class: "btn btn-ghost", type: "button" }, rot);
                b.addEventListener("click", async () => { try { await api.produtoVinculo(v.id, { situacao: sit, preferencia: pref }); await desenhar("Decisão registrada."); } catch (e) { saida.append(errorNotice(e.message)); } });
                acoes.append(b);
              }
              return h("li", null, h("span", null, "Zoho: ", h("a", { href: `#/zoho/books/items/${v.zoho_item_id}` }, v.zoho?.nome ?? v.zoho_item_id), ` · ${v.evidencia}`), acoes);
            })))))) : h("p", { class: "notice notice-ok" }, "Nada a revisar."),
        saida),
      panel({ title: `Agrupamentos a conferir pela foto (${d.agrupamentos.length})`, subtitle: "Anúncios diferentes juntados no mesmo código por modelo/aparência. Abra e confira as fotos das variantes; depois marque como Ativo." },
        d.agrupamentos.length ? h("ul", { class: "produtos-grade list-plain" }, d.agrupamentos.map((p) => h("li", null, h("a", { class: "produto-cartao", href: `#/produtos/${p.id}` }, foto(p.foto, p.nome), h("span", { class: "produto-codigo" }, p.codigo), h("strong", { class: "produto-nome" }, p.nome)))))
          : h("p", { class: "notice notice-ok" }, "Nada a conferir.")),
    ].filter(Boolean));
  }
  await desenhar();
}

// ================================================================ cadastro pendente
const MOTIVO = { sem_item_zoho: ["Digitado no orçamento, sem item no Zoho", "warn"], sem_produto_veos: ["Item do Zoho sem produto no VEOS", "neutral"] };
const SIT_PEND = { pendente: "Pendentes", cadastrado: "Cadastrados", dispensado: "Dispensados" };

/** Produtos que entraram em orcamentos sem cadastro (desde 06/10/2026): cadastrar, ligar ou dispensar. */
export async function telaPendentesProdutos(root) {
  const conteudo = h("div", { class: "stack" });
  const filtro = h("select", { class: "select", "aria-label": "Situação" });
  let situacao = "pendente";
  filtro.addEventListener("change", () => { situacao = filtro.value; desenhar(); });

  function cartao(it, pode) {
    const saida = h("div", { role: "status" });
    const feito = async (dados, msg) => {
      try { await api.produtoPendenteResolver(it.id, dados); await desenhar(msg); } catch (e) { clear(saida).append(errorNotice(e.message)); }
    };
    const acoes = [];
    if (pode && it.situacao === "pendente") {
      const id = (x) => `pend-${it.id}-${x}`;
      const inp = (x, rot, valor = "") => field(id(x), rot, h("input", { class: "input", id: id(x), type: "text", autocomplete: "off", value: valor }));
      const cadastrar = h("button", { class: "btn btn-primary btn-mini", type: "button" }, "Cadastrar produto");
      cadastrar.addEventListener("click", () => {
        const v = (x) => document.getElementById(id(x))?.value ?? "";
        feito({ acao: "cadastrar", nome: v("nome"), marca: v("marca"), modelo: v("modelo"), unidade: v("unidade"), categoria: v("categoria") }, `${it.nome}: produto cadastrado. Custo e preço de venda ficam para quem tem a alçada.`);
      });
      const busca = h("input", { class: "input", type: "search", placeholder: "Buscar no catálogo", "aria-label": `Buscar produto para ${it.nome}` });
      const opcoes = h("div", { class: "stack-s" });
      let t;
      busca.addEventListener("input", () => {
        clearTimeout(t);
        t = setTimeout(async () => {
          if (busca.value.trim().length < 2) { clear(opcoes); return; }
          const d = await api.produtos({ busca: busca.value });
          clear(opcoes).append(d.produtos.length ? h("ul", { class: "list-plain stack-s" }, d.produtos.slice(0, 8).map((p) => {
            const b = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, `Ligar a ${p.codigo} · ${p.nome}`);
            b.addEventListener("click", () => feito({ acao: "ligar", produto_id: p.id }, `${it.nome}: ligado a ${p.codigo}.`));
            return h("li", null, b);
          })) : h("p", { class: "field-hint" }, "Nenhum produto com esse nome."));
        }, 300);
      });
      const motivo = h("input", { class: "input", type: "text", placeholder: "Ex.: item genérico de orçamento (kit de componentes)", "aria-label": `Motivo para dispensar ${it.nome}` });
      const dispensar = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "Dispensar");
      dispensar.addEventListener("click", () => feito({ acao: "dispensar", motivo: motivo.value }, `${it.nome}: dispensado.`));
      acoes.push(
        h("details", null, h("summary", null, "Cadastrar como produto novo"),
          h("div", { class: "form-grid" }, inp("nome", "Nome", it.nome), inp("marca", "Marca"), inp("modelo", "Modelo"), inp("unidade", "Unidade", it.unidade ?? "un"), inp("categoria", "Categoria")),
          h("p", { class: "field-hint" }, "Custo e preço de venda não são definidos aqui: ficam como lacuna até quem tem a alçada preencher na ficha do produto."), cadastrar),
        h("details", null, h("summary", null, "É um produto que já existe no catálogo"), busca, opcoes),
        h("details", null, h("summary", null, "Dispensar (não precisa de cadastro)"), h("div", { class: "row" }, motivo, dispensar)));
    }
    return h("li", { class: "panel panel-tight stack-s" },
      h("div", { class: "row" }, h("strong", null, it.nome), stamp(...(MOTIVO[it.motivo] ?? [it.motivo, "neutral"]))),
      h("p", { class: "field-hint" },
        `${it.ocorrencias} vez(es) em ${it.orcamentos.length} orçamento(s): ${it.orcamentos.join(", ")}`,
        it.ultimo_preco_venda !== null ? ` · último preço cobrado ${brl(it.ultimo_preco_venda)}${it.unidade ? `/${it.unidade}` : ""}` : "",
        it.primeiro_em ? ` · desde ${formatDate(it.primeiro_em)}` : ""),
      it.situacao === "cadastrado" && it.produto ? h("p", null, "Produto: ", h("a", { href: `#/produtos/${it.produto.id}` }, `${it.produto.codigo} · ${it.produto.nome}`)) : null,
      it.situacao === "dispensado" ? h("p", { class: "field-hint" }, `Dispensado: ${it.motivo_dispensa ?? "—"}`) : null,
      ...acoes, saida);
  }

  async function desenhar(msg) {
    const d = await api.produtosPendentes(situacao);
    clear(filtro).append(...Object.entries(SIT_PEND).map(([k, r]) => h("option", { value: k, selected: k === situacao ? "" : null }, `${r} (${d.totais[k] ?? 0})`)));
    clear(conteudo).append(...[
      msg ? h("p", { class: "notice notice-ok", role: "status" }, msg) : null,
      d.itens.length ? h("ul", { class: "list-plain stack" }, d.itens.map((it) => cartao(it, d.pode_resolver)))
        : h("p", { class: "result-empty" }, situacao === "pendente" ? "Nenhum produto sem cadastro nos orçamentos desde 06/10/2026." : "Nada aqui."),
      !d.pode_resolver && situacao === "pendente" && d.itens.length ? h("p", { class: "field-hint" }, "Quem resolve: direção ou operações.") : null].filter(Boolean));
  }
  root.append(panel({ title: "Cadastro pendente", subtitle: "Produtos que entraram em orçamentos sem cadastro no catálogo do VEOS, contando a partir de 06/10/2026 (os itens antigos do Zoho ficam para a mesclagem do fim do projeto, BIB-0077). Serviços ficam fora: conferem-se pelas horas.",
    actions: h("div", { class: "row" }, h("a", { class: "btn btn-ghost", href: "#/produtos" }, "‹ Catálogo"), filtro) }, conteudo));
  await desenhar();
}
