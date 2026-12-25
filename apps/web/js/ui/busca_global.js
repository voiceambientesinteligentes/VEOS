// BUSCA E COMANDOS (Ctrl+K ou "/"): um campo so para achar tela, cliente, obra ou documento pelo NOME, abrir uma acao
// ("fazer um orcamento") ou entregar a frase ao VEOS (ultima linha da lista). O codigo (CLI-, DEM-, BIB-) tambem acha, mas
// aparece pequeno, depois do nome. So mostra o que o perfil ja acessa (as listas vem da mesma API, com as mesmas permissoes).
import { api } from "../data/api.js";
import { buscarInteligente } from "../domain/busca.js";
import { itensDeIntencao } from "../domain/intencoes.js";
import { h } from "./dom.js";
import { icone } from "./icones.js";
import { nomeCodigo } from "./nome.js";

// tipo do resultado -> [nome do grupo, icone]
const TIPOS = { Recente: ["Abertas por último", "relogio"], Fazer: ["Fazer", "raio"], Tela: ["Telas", "tela"], Criar: ["Criar", "mais"], Setor: ["Setores", "orbita"], Cliente: ["Clientes", "pessoa"], Parceiro: ["Parceiros", "empresa"],
  Fornecedor: ["Fornecedores", "operacao"], "Instalação": ["Instalações", "inicio"], Demanda: ["Demandas", "hoje"], Pedido: ["Pedidos", "operacao"], "Orçamento": ["Orçamentos", "vender"], Biblioteca: ["Biblioteca", "biblioteca"], Pedir: ["Pedir ao VEOS", "ia"] };
let dialogo = null;

function itensDoMenu(nav) {
  return [...nav.querySelectorAll("a.nav-link")].map((a) => ({
    titulo: a.querySelector(".nav-text")?.textContent ?? a.textContent, href: a.getAttribute("href"), tipo: "Tela",
    extra: a.closest(".nav-group")?.querySelector(".nav-label")?.textContent ?? "",
  }));
}

async function itensRemotos(q, fontes, permitido) {
  // so pergunta ao servidor o que a pessoa tem no menu
  const se = (tela, f) => (permitido(tela) ? f() : []);
  const res = await Promise.allSettled([
    se("#/clientes", () => api.clientes(q).then((d) => d.clientes.slice(0, 6).map((c) => ({ titulo: c.nome, codigo: c.codigo, extra: `cliente ${c.codigo} ${c.cidade ?? ""}`, href: `#/clientes/${c.id}`, tipo: "Cliente" })))),
    se("#/prospeccao", () => api.setorBusca("vendas", "parceiro", q).then((d) => d.registros.slice(0, 6).map((r) => ({ titulo: `${r.dados?.escritorio ?? r.titulo}${r.dados?.contato ? ` · ${r.dados.contato}` : ""}`, extra: `parceiro escritorio ${r.titulo} ${r.dados?.cidade ?? ""} ${r.dados?.email ?? ""}`, href: "#/prospeccao", tipo: "Parceiro" })))),
    se("#/fornecedores", () => api.fornecedores(q).then((d) => d.fornecedores.slice(0, 6).map((f) => ({ titulo: f.nome, codigo: f.codigo, extra: `fornecedor ${f.codigo}`, href: `#/fornecedores/${f.id}`, tipo: "Fornecedor" })))),
    se("#/instalacoes", () => api.instalacoes({ busca: q }).then((d) => d.instalacoes.slice(0, 6).map((k) => ({ titulo: `${k.imovel.nome} · ${k.cliente.nome}`, codigo: k.codigo, extra: `instalacao ${k.codigo}`, href: `#/instalacoes/${k.id}`, tipo: "Instalação" })))),
    se("#/gestao", () => api.gestaoDemandas(new URLSearchParams({ visao: "todas", q })).then((d) => d.demandas.slice(0, 6).map((x) => ({ titulo: x.titulo, codigo: x.codigo, extra: `demanda ${x.codigo} ${x.estado}`, href: `#/gestao?aba=demandas&id=${x.id}`, tipo: "Demanda" })))),
    fontes.pedidos ??= api.fluxoPedidos().then((d) => d.pedidos.map((p) => ({ titulo: p.cliente_nome, codigo: p.numero, extra: `pedido ${p.numero} ${p.estado} ${p.orcamento_numero ?? ""}`, href: `#/pedidos/${p.id}`, tipo: "Pedido" }))),
    api.bibListar({ busca: q }).then((d) => d.registros.slice(0, 8).map((r) => ({ titulo: r.titulo, codigo: r.codigo, extra: `${r.codigo} ${r.tipo} ${r.estado}`, href: `#/biblioteca/r/${r.id}`, tipo: "Biblioteca" }))),
    api.zohoEspelhoLista("books", "estimates", q, 1).then((d) => d.linhas.slice(0, 6).map((l) => ({ titulo: l.campos?.customer_name || l.nome, codigo: l.campos?.estimate_number, extra: `orçamento proposta ${l.campos?.estimate_number ?? ""}`, href: `#/propostas/${l.id}`, tipo: "Orçamento" }))),
  ]);
  return res.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}

/**
 * nav: elemento do menu ou funcao que devolve as telas; recentes: [{ rotulo, href, icone }]; pedir(texto): entrega ao VEOS.
 * Chamar de novo com a busca aberta fecha.
 */
export function abrirBusca(nav, { recentes = [], pedir = null } = {}) {
  if (dialogo?.open) return dialogo.close();
  const entrada = h("input", { class: "input", type: "search", placeholder: pedir ? "Busque pelo nome ou diga o que quer fazer" : "Busque pelo nome ou pela função", "aria-label": "Buscar no VEOS", autocomplete: "off", role: "combobox", "aria-expanded": "true", "aria-controls": "busca-lista" });
  const lista = h("ul", { class: "list-plain busca-lista", id: "busca-lista", role: "listbox", "aria-label": "Resultados" });
  dialogo = h("dialog", { class: "busca-dialogo", "aria-label": "Busca global" }, h("div", { class: "busca-campo" }, icone("buscar"), entrada,
    h("button", { class: "busca-fechar", type: "button", "aria-label": "Fechar a busca", title: "Fechar (Esc)" }, h("kbd", null, "Esc"), icone("fechar"))), lista);
  document.body.append(dialogo);
  const telas = typeof nav === "function" ? nav() : itensDoMenu(nav);
  // so sugere o que a pessoa acessa: a intencao vale se a tela de destino esta no menu do perfil
  const permitido = (href) => { const base = href.split("?")[0]; return telas.some((m) => { const mb = String(m.href).split("?")[0]; return base === mb || base.startsWith(`${mb}/`); }); };
  const acoes = itensDeIntencao(permitido), menu = [...acoes, ...telas], fontes = {};
  const inicio = [...recentes.filter((r) => r.href !== location.hash).map((r) => ({ titulo: r.rotulo, href: r.href, tipo: "Recente", icone: r.icone })), ...acoes.slice(0, 6)];
  let atuais = [], linhas = [], sel = 0, versao = 0, t = 0, buscando = null, esperando = false;

  const ir = (i) => { if (!i) return; dialogo.close(); if (i.pedir) pedir(i.pedir); else location.hash = i.href; };
  const ehFrase = (q) => /\?$/.test(q) || q.split(/\s+/).length > 4; // pergunta ou frase comprida: provavelmente e um pedido, nao o nome de alguma coisa
  const escolher = (k, rolar = true) => {
    sel = Math.max(0, Math.min(k, linhas.length - 1));
    linhas.forEach((li, n) => { li.classList.toggle("is-sel", n === sel); li.setAttribute("aria-selected", String(n === sel)); });
    if (linhas[sel]) { entrada.setAttribute("aria-activedescendant", linhas[sel].id); if (rolar) linhas[sel].scrollIntoView({ block: "nearest" }); } else entrada.removeAttribute("aria-activedescendant");
  };
  /** Grupos na ordem do melhor resultado; a primeira linha e sempre o melhor de todos (Enter abre). */
  const pintar = (itens) => {
    const q = entrada.value.trim(), grupos = Map.groupBy ? Map.groupBy(itens, (i) => i.tipo) : itens.reduce((m, i) => m.set(i.tipo, [...(m.get(i.tipo) ?? []), i]), new Map());
    const conversa = pedir && q ? [{ tipo: "Pedir", titulo: q, pedir: q }] : [];
    const frase = ehFrase(q);
    const ordem = [...(frase ? [["Pedir", conversa]] : []), ...grupos, ...(frase ? [] : [["Pedir", conversa]])].filter(([, l]) => l.length);
    atuais = ordem.flatMap(([, l]) => l);
    linhas = atuais.map((i, k) => {
      const li = h("li", { role: "option", id: `busca-${k}`, class: `busca-item${i.pedir ? " busca-pedir" : ""}` }, icone(i.icone ?? TIPOS[i.tipo]?.[1] ?? "tela"), i.pedir ? h("span", null, "Pedir: ", h("strong", null, i.titulo)) : nomeCodigo(i.titulo, i.codigo), i.area && i.area !== i.titulo ? h("small", { class: "busca-tipo" }, i.area) : null);
      li.addEventListener("click", () => ir(i));
      li.addEventListener("pointermove", () => { if (sel !== k) escolher(k, false); });
      return li;
    });
    let k = 0;
    lista.replaceChildren(...ordem.flatMap(([tipo, l]) => [h("li", { class: "busca-grupo", role: "presentation" }, TIPOS[tipo]?.[0] ?? tipo), ...l.map(() => linhas[k++])]));
    if (!atuais.length) lista.append(h("li", { class: "busca-nada", role: "presentation" }, q ? "Nada encontrado. Tente com outras palavras." : "Escreva o nome ou o que quer fazer. Pode ter erro de escrita."));
    escolher(0);
  };
  const atualizar = async () => {
    const q = entrada.value.trim(), v = ++versao;
    dialogo?.classList.remove("procurando");
    if (!q) return pintar(inicio);
    pintar(buscarInteligente(q, menu, 8));
    if (q.length < 3) return;
    dialogo.classList.add("procurando");
    const remotos = await itensRemotos(q, fontes, permitido);
    if (v !== versao || !dialogo) return;
    dialogo.classList.remove("procurando");
    const escolhido = atuais[sel]?.href;
    pintar(buscarInteligente(q, [...menu, ...remotos], 14));
    if (sel === 0 && escolhido) { const k = atuais.findIndex((i) => i.href === escolhido); if (mexeu && k > 0) escolher(k); }
  };
  let mexeu = false; // ja andou com as setas: a chegada dos resultados nao muda a escolha
  const buscarJa = () => { clearTimeout(t); t = 0; buscando = atualizar(); };
  entrada.addEventListener("input", () => { clearTimeout(t); mexeu = false; t = setTimeout(buscarJa, 140); });
  async function confirmar() {
    if (esperando) return;
    if (t) buscarJa(); // digitou (ou colou) e deu Enter na hora: vale o texto inteiro, nao o da ultima pausa
    const v = versao, a = atuais[sel];
    // um nome que ainda esta sendo procurado nao vira pedido antes de a resposta chegar
    if (a?.pedir && !mexeu && !ehFrase(a.pedir) && dialogo?.classList.contains("procurando")) {
      esperando = true;
      await buscando;
      esperando = false;
      if (v !== versao || t || !dialogo) return;
    }
    ir(atuais[sel]);
  }
  entrada.addEventListener("keydown", (e) => {
    const passo = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (passo) { e.preventDefault(); mexeu = true; escolher((sel + passo + linhas.length) % Math.max(1, linhas.length)); }
    else if (e.key === "Enter") { e.preventDefault(); confirmar(); }
  });
  dialogo.addEventListener("close", (e) => { clearTimeout(t); versao += 1; e.target.remove(); if (dialogo === e.target) dialogo = null; });
  dialogo.addEventListener("click", (e) => { if (e.target === dialogo || e.target.closest(".busca-fechar")) dialogo.close(); });
  dialogo.showModal();
  pintar(inicio);
  entrada.focus();
  return dialogo;
}

/** Ctrl+K em qualquer lugar; "/" quando a pessoa nao esta escrevendo. */
export function ligarAtalhos(abrir) {
  addEventListener("keydown", (e) => {
    const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "") || document.activeElement?.isContentEditable;
    if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !digitando)) { e.preventDefault(); abrir(); }
  });
}
