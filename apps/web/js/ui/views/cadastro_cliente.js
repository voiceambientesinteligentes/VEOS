// CADASTRO COMPLETO na ficha do cliente: o checklist por etapa. Tocar num item abre o campo ali mesmo; salvar marca e ja abre o
// proximo que falta. O que o VEOS ja sabe (orcamento, pedido, casa, backup) se marca sozinho e leva para o lugar certo.
import { api } from "../../data/api.js";
import { campoDoCadastro, itemDoCadastro, juntarPessoas, TERCEIROS } from "../../domain/cadastro_cliente.js";
import { formatarDocumento, formatarTelefone, UFS } from "../../domain/clientes.js";
import { LIMITE_NUVEM, tamanhoLegivel } from "../../domain/instalacao.js";
import { noMeio } from "../../domain/texto.js";
import { manterAberto, revelar } from "../calma.js";
import { clear, errorNotice, field, h, panel } from "../dom.js";

const botao = (texto, cls = "ghost", ao = null) => { const b = h("button", { class: `btn btn-${cls}`, type: "button" }, texto); if (ao) b.addEventListener("click", ao); return b; };
const texto = (id, v = "", extra = {}) => h("input", { class: "input", id, type: "text", autocomplete: "off", value: v ?? "", ...extra });
const area = (id, v = "", extra = {}) => h("textarea", { class: "textarea", id, rows: 3, value: v ?? "", ...extra });
const escolha = (id, opcoes, atual, vazio) => h("select", { class: "select", id }, vazio ? h("option", { value: "" }, vazio) : null, opcoes.map(([v, t]) => h("option", { value: v, selected: v === atual }, t)));
const reais = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBR = (d) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "");
async function abrirArquivo(clienteId, a, erro) {
  if (a.link) { window.open(a.link, "_blank", "noopener"); return; }
  const w = window.open("", "_blank");
  try { const { url } = await api.clienteAcao(clienteId, `arquivos/${a.id}/link`); if (w) { w.opener = null; w.location = url; } else location.assign(url); } catch (e) { w?.close(); erro(e.message); }
}

export function painelCadastro({ cliente, dados }) {
  let d = dados, c = { ...cliente }, aberto = null, aviso = null;
  const abertas = new Set(), raiz = h("div", { class: "stack-s" }), resumo = h("span", { class: "muted" }), el = panel({ title: "Cadastro", actions: resumo }, raiz);
  el.id = "cadastro";
  manterAberto(el);
  const erro = (m) => { aviso = errorNotice(m); desenhar(); };
  const recarregar = async () => { d = await api.clienteCadastro(c.id); };
  const itens = () => d.checklist.etapas.flatMap((e) => e.itens);

  /** Depois de gravar: le o checklist de novo e abre o proximo que falta na mesma etapa. */
  async function gravou(item) {
    await recarregar();
    const daEtapa = itens().filter((i) => i.etapa === item.etapa), n = daEtapa.findIndex((i) => i.id === item.id);
    aberto = [...daEtapa.slice(n + 1), ...daEtapa.slice(0, n)].find((i) => i.estado === "falta" && i.de !== "auto" && !i.opcional)?.id ?? null;
    aviso = null;
    desenhar(true);
  }
  /** Um formulario por item: devolve { campos, salvar } conforme de onde vem o dado. */
  function edicao(item) {
    const def = itemDoCadastro(item.id), id = `cad-${item.id}`;
    if (def.de === "coluna") {
      if (item.id === "cidade") { const cid = texto(id, c.cidade), uf = escolha("cad-uf", UFS.map((u) => [u, u]), c.uf || "SC"); return { campos: [field(id, "Cidade", cid), field("cad-uf", "UF", uf)], salvar: () => coluna({ cidade: cid.value.trim(), uf: uf.value }) }; }
      const atual = c[item.id] ?? "", e = def.lista ? escolha(id, def.lista, atual, "Escolha") : texto(id, item.id === "telefone" ? formatarTelefone(atual) : item.id === "documento" ? formatarDocumento(atual) : atual, item.id === "email" ? { type: "email" } : item.id === "telefone" ? { inputmode: "tel" } : {});
      return { campos: [field(id, item.nome, e)], salvar: () => coluna({ [item.id]: e.value.trim() }) };
    }
    if (def.de === "cadastro") {
      const [k, nome, tipo, max, dica] = campoDoCadastro(item.id), v = d.cadastro[k] ?? "";
      const e = tipo === "area" ? area(id, v, { maxlength: max }) : tipo === "simnao" ? escolha(id, [["sim", "Sim"], ["nao", "Não"]], v, "Escolha") : texto(id, v, tipo === "data" ? { type: "date" } : tipo === "numero" ? { inputmode: "decimal" } : { maxlength: max });
      return { campos: [h("div", { class: "in-largo" }, field(id, nome, e, dica))], salvar: () => api.clienteCadastroSalvar(c.id, { cadastro: { [k]: e.value.trim() || null } }) };
    }
    if (def.de === "pessoa") {
      const p = (d.cadastro.pessoas ?? []).find((x) => x.papel === def.papel) ?? {}, n = texto(id, p.nome || (def.coluna ? c[def.coluna] : "")), t = texto(`${id}-t`, p.telefone, { inputmode: "tel" }), m = texto(`${id}-m`, p.email, { type: "email" });
      return { campos: [field(id, "Nome", n), field(`${id}-t`, "Telefone", t), field(`${id}-m`, "E-mail", m)], salvar: () => {
        const outras = (d.cadastro.pessoas ?? []).filter((x) => x !== p);
        return api.clienteCadastroSalvar(c.id, { cadastro: { pessoas: juntarPessoas(outras, [{ papel: def.papel, nome: n.value.trim(), telefone: t.value.trim(), email: m.value.trim() }]) } });
      } };
    }
    return edicaoArquivo(item, def, id);
  }
  const coluna = async (x) => { await api.clienteSalvar(x, c.id); c = { ...c, ...x }; };

  function edicaoArquivo(item, def, id) {
    const terceiros = def.tipos[0] === TERCEIROS, tipo = def.tipos.length > 1 ? escolha(`${id}-tipo`, def.tipos.map((x) => [x, x]), def.tipos[0]) : null;
    const arq = h("input", { class: "input", type: "file", id, multiple: !terceiros }), link = texto(`${id}-link`, "", { type: "url", placeholder: "https://" });
    const emp = texto(`${id}-emp`), valor = texto(`${id}-valor`, "", { inputmode: "decimal", placeholder: "120.000,00" }), quando = texto(`${id}-data`, "", { type: "date" }), escopo = area(`${id}-esc`);
    const campos = [...(terceiros ? [field(emp.id, "Empresa", emp), field(valor.id, "Valor (R$)", valor), field(quando.id, "Data", quando)] : []), tipo ? field(tipo.id, "Tipo", tipo) : null, field(id, "Arquivo", arq, "Até 50 MB."), field(link.id, "Ou o link", link, "Drive, OneDrive ou WeTransfer."), terceiros ? h("div", { class: "in-largo" }, field(escopo.id, "O que incluía", escopo)) : null];
    return { campos, salvar: async (dizer) => {
      const base = { tipo: tipo?.value ?? def.tipos[0], detalhe: terceiros ? { empresa: emp.value.trim(), valor: valor.value.trim(), data: quando.value, escopo: escopo.value.trim() } : {} };
      const lista = [...arq.files];
      if (!lista.length) return await api.clienteAcao(c.id, "arquivos", { ...base, link: link.value.trim() || undefined });
      for (const [n, a] of lista.entries()) {
        if (a.size > LIMITE_NUVEM) throw new Error(`${a.name} tem mais de 50 MB: cole o link dele.`);
        dizer(`Enviando ${lista.length > 1 ? `${n + 1} de ${lista.length} · ` : ""}${tamanhoLegivel(a.size)}…`);
        const buf = await a.arrayBuffer(), sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
        await api.clienteArquivo(c.id, { ...base, nome: a.name, tamanho: a.size, sha256, mime: a.type || "application/octet-stream" }, buf);
      }
    } };
  }
  const listaArquivos = (tipos) => {
    const l = (d.arquivos ?? []).filter((a) => !a.arquivado && tipos.includes(a.tipo));
    return l.length ? h("ul", { class: "in-arquivos in-largo" }, l.map((a) => h("li", { class: "in-arquivo" }, h("div", null, h("strong", null, a.detalhe?.empresa || a.nome), h("small", null, [tipos.length > 1 ? a.tipo : null, a.detalhe?.valor ? reais(a.detalhe.valor) : null, dataBR(a.detalhe?.data || a.enviado_em), a.detalhe?.escopo, a.link ? "link" : null].filter(Boolean).join(" · "))),
      h("div", { class: "row" }, a.tem_arquivo || a.link ? botao("Abrir", "ghost", () => abrirArquivo(c.id, a, erro)) : null, botao("Arquivar", "ghost", async () => { try { await api.clienteAcao(c.id, `arquivos/${a.id}`, { arquivado: true }); await recarregar(); desenhar(); } catch (e) { erro(e.message); } }))))) : null;
  };

  /** O que nao se digita aqui: leva para onde se faz. */
  function caminho(item) {
    const casa = d.instalacoes.find((k) => k.backup.estado !== "completo") ?? d.instalacoes[0], naCasa = casa && `#/instalacoes/${casa.id}`;
    const ir = (texto, href) => h("a", { class: "btn btn-primary", href }, texto);
    return { orcamento: () => ir("Fazer orçamento", `#/orcamentos/novo?cliente=${c.id}`), pedido: () => ir("Abrir orçamentos", "#/orcamentos"), suporte: () => ir("Novo contrato de suporte", "#/contratos?novo=1"),
      instalacao: () => botao("Preparar a casa", "primary", () => { const p = document.getElementById("instalacoes"); revelar(p); p?.scrollIntoView({ behavior: "smooth" }); p?.querySelector(".btn")?.focus(); }),
      equipamentos: () => (naCasa ? ir("Abrir equipamentos", `${naCasa}?aba=equipamentos`) : null), conta_alexa: () => (naCasa ? ir("Abrir o backup da casa", `${naCasa}?aba=backup`) : null), backup: () => (naCasa ? ir("Abrir o backup da casa", `${naCasa}?aba=backup`) : null), aceite: () => (naCasa ? ir("Abrir a casa", naCasa) : null) }[item.id]?.() ?? h("p", { class: "field-hint" }, "Primeiro prepare a pasta da casa.");
  }

  function editor(item) {
    const saida = h("p", { class: "field-hint", role: "status" }), def = itemDoCadastro(item.id), fechar = botao("Fechar", "ghost", () => { aberto = null; desenhar(); });
    const dispensar = async (v) => { try { await api.clienteCadastroSalvar(c.id, { dispensar: { [item.id]: v } }); await gravou(item); } catch (e) { erro(e.message); } };
    const nao = item.estado === "falta" ? botao("Não se aplica", "ghost", () => dispensar(true)) : item.estado === "dispensado" ? botao("Voltar a pedir", "ghost", () => dispensar(false)) : null;
    if (def.de === "auto") return h("div", { class: "in-editor stack-s da-vez" }, item.aviso ? h("p", null, item.aviso) : null, h("div", { class: "row" }, caminho(item), nao, fechar));
    if (def.de === "arquivo" && !d.pode.arquivos) return h("div", { class: "in-editor" }, h("p", null, "Seu perfil não vê os arquivos do cliente."));
    const { campos, salvar } = edicao(item), enviar = h("button", { class: "btn btn-primary", type: "submit" }, "Salvar");
    const f = h("form", { class: "in-editor stack-s da-vez", novalidate: true }, def.de === "arquivo" ? listaArquivos(def.tipos) : null, h("p", { class: "field-hint" }, item.pergunta), h("div", { class: "form-grid" }, campos), h("div", { class: "row" }, enviar, nao, fechar), saida);
    f.addEventListener("submit", async (e) => { e.preventDefault(); enviar.disabled = true; try { await salvar((t) => { saida.textContent = t; }); await gravou(item); } catch (x) { saida.replaceChildren(errorNotice(x.message)); enviar.disabled = false; } });
    return f;
  }
  function linha(i) {
    const b = h("button", { class: "in-item in-item-curto", type: "button", "aria-expanded": String(aberto === i.id) }, h("span", { class: `in-bola ${i.estado === "ok" ? "ok" : ""}`, "aria-hidden": "true" }),
      h("span", null, h("strong", null, i.nome), i.valor || i.aviso ? h("small", { class: "in-corta" }, i.valor || i.aviso) : null), h("span", { class: "in-item-lado" }, i.estado === "dispensado" ? "Não se aplica" : i.estado === "ok" ? "" : i.opcional ? "Opcional" : "Falta"));
    b.addEventListener("click", () => { aberto = aberto === i.id ? null : i.id; aviso = null; desenhar(true); });
    return aberto === i.id ? [b, editor(i)] : [b];
  }
  function desenhar(focar = false) {
    const k = d.checklist, faltam = k.falta_agora;
    resumo.textContent = `${k.feitos} de ${k.total}`;
    clear(raiz).append(...[aviso, h("p", { class: "in-falta-agora" }, faltam.length ? h("strong", null, "Falta agora: ") : null, faltam.length ? `${faltam.slice(0, 4).map((i) => noMeio(i.nome)).join(", ")}${faltam.length > 4 ? ` e mais ${faltam.length - 4}` : ""}.` : "Tudo certo até aqui."),
      ...(d.comparacao ?? []).map((x) => h("p", { class: "notice" }, x.texto)),
      ...k.etapas.map((e) => {
        const dentro = e.itens.some((i) => i.id === aberto), x = h("details", { class: "in-fase", open: dentro || abertas.has(e.id) }, h("summary", null, h("strong", null, e.nome), h("span", { class: "muted" }, `${e.feitos} de ${e.total}`)), h("div", { class: "in-lista" }, e.itens.flatMap(linha)));
        x.addEventListener("toggle", () => { if (x.open) abertas.add(e.id); else abertas.delete(e.id); });
        return x;
      })].filter(Boolean));
    if (focar) { const f = raiz.querySelector(".in-editor"); f?.querySelector("input:not([type=file]),textarea,select")?.focus({ preventScroll: true }); f?.scrollIntoView({ block: "nearest" }); }
  }
  const atual = d.checklist.etapas.find((e) => e.atual && e.feitos < e.total) ?? d.checklist.etapas.find((e) => e.itens.some((i) => i.estado === "falta" && !i.opcional));
  if (atual) abertas.add(atual.id);
  desenhar();
  return el;
}
