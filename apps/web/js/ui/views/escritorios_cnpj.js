// PROSPECCAO > ESCRITORIOS PELO CNPJ (#/prospeccao?aba=cnpj, CSO-17): escritorios de arquitetura e design de interiores
// ATIVOS em SC, pelos dados abertos do CNPJ da Receita Federal (job mensal). Busca, filtro por cidade, contagem,
// "Virar parceiro" (o escritorio e especificador: parceiro prospectado do Comercial, com a cadencia de parceiro) e
// "Adicionar a campanha" (varios de uma vez, ate o limite do dia, sem duplicar). A direcao aprova o material de cada
// campanha aqui: sem essa aprovacao, os e-mails da campanha nao saem. Comeca vazia ate a primeira rodada.
import { api } from "../../data/api.js";
import { formatDate } from "../../domain/format.js";
import { capitalizar, formatarCnpj, LIMITE_LOTE, nomeExibicao, ROTULO_AREA, ROTULO_PORTE } from "../../domain/escritorios_cnpj.js";
import { legivel } from "../../domain/texto.js";
import { clear, errorNotice, field, h, method, panel, por, stamp } from "../dom.js";
import { icone } from "../icones.js";

const opc = (lista, atual) => lista.map(([v, t]) => h("option", { value: v, selected: v === atual }, t));
const plural = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
const CAMPANHA_FECHADA = ["encerrada", "analisada", "cancelada"];
// rotas novas da API (o coordenador acrescenta em data/api.js): sem elas, a tela avisa em vez de quebrar
const chamar = (nome, ...args) => (typeof api[nome] === "function" ? api[nome](...args) : Promise.reject(new Error("Esta ação ainda não está disponível nesta versão do VEOS. Atualize a página.")));

function cartao(e, selecao, aoMarcar) {
  const area = h("div", { class: "esc-acao" });
  const jaParceiro = () => h("div", { class: "row esc-lead" }, stamp("Já é parceiro", "ok"), h("a", { class: "btn btn-ghost btn-mini", href: "#/prospeccao" }, "Ver parceiros"));
  let marca = null;
  if (e.lead_registro_id) area.append(jaParceiro());
  else {
    marca = h("input", { type: "checkbox", id: `esc-${e.cnpj}`, checked: selecao.has(e.cnpj) });
    marca.addEventListener("change", () => { if (marca.checked) selecao.add(e.cnpj); else selecao.delete(e.cnpj); aoMarcar(); });
    const b = h("button", { class: "btn btn-linha btn-mini", type: "button" }, "Virar parceiro");
    b.addEventListener("click", async () => {
      b.disabled = true;
      area.querySelector(".notice")?.remove();
      try {
        const r = await api.escritorioVirarLead(e.cnpj);
        e.lead_registro_id = r.registro_id ?? "criado";
        selecao.delete(e.cnpj); aoMarcar();
        clear(area).append(jaParceiro(), h("p", { class: "field-hint" }, r.repetido ? (r.nota ?? "Este escritório já era parceiro.") : "Parceiro prospectado criado no Comercial (nível C). O primeiro toque da cadência de parceiro já está no Radar e na Caixa de saída."));
      } catch (err) { b.disabled = false; area.append(errorNotice(err.message)); }
    });
    area.append(h("div", { class: "row esc-lead" }, h("label", { class: "row", for: `esc-${e.cnpj}` }, marca, " Selecionar"), b));
  }
  const lugar = [e.bairro ? capitalizar(e.bairro) : null, e.municipio ? capitalizar(e.municipio) : null].filter(Boolean).join(", ");
  const tels = e.telefones ?? [];
  return h("article", { class: "esc-cartao" },
    h("div", { class: "row esc-topo" }, h("strong", { class: "esc-nome" }, nomeExibicao(e)), stamp(ROTULO_AREA[e.area] ?? "Arquitetura", "neutral")),
    e.nome_fantasia && e.razao_social ? h("p", { class: "field-hint" }, capitalizar(e.razao_social)) : null,
    h("p", { class: "esc-linha" }, lugar || "Cidade não informada", e.logradouro ? h("span", { class: "field-hint" }, ` · ${capitalizar(e.logradouro)}`) : null),
    h("p", { class: "esc-linha esc-contato" },
      tels.length ? tels.map((t, i) => [i ? " · " : "", h("a", { href: `tel:+55${t.replace(/\D/g, "")}` }, t)]) : h("span", { class: "field-hint" }, "Sem telefone na Receita"),
      " · ",
      e.email ? h("a", { href: `mailto:${e.email}` }, e.email) : h("span", { class: "field-hint" }, "sem e-mail")),
    h("p", { class: "field-hint" }, `CNPJ ${formatarCnpj(e.cnpj)}${e.data_inicio ? ` · aberto em ${formatDate(e.data_inicio)}` : ""}${e.porte && ROTULO_PORTE[e.porte] ? ` · ${ROTULO_PORTE[e.porte]}` : ""}`),
    area);
}

/** Campanhas do Marketing: situacao da aprovacao do material e o botao da direcao. */
function painelCampanhas(campanhas, direcao, aoAprovar) {
  const linhas = campanhas.map((c) => {
    const ap = c.dados?.aprovacao_material;
    const saida = h("div", { role: "status" });
    const linha = h("li", { class: "stack-s" },
      h("div", { class: "row" }, h("strong", null, c.titulo), stamp(legivel(c.estado), "neutral"),
        ap ? stamp("Material aprovado", "ok") : stamp("Aguardando aprovação da direção", "warn")),
      h("p", { class: "field-hint" }, ap ? `Aprovado por ${ap.nome ?? "direção"} em ${formatDate(ap.em)}.` : "Os e-mails desta campanha ficam na Caixa de saída e só saem depois da aprovação."),
      saida);
    if (!ap && direcao) {
      const b = h("button", { class: "btn btn-linha btn-mini", type: "button" }, "Aprovar material");
      b.addEventListener("click", async () => {
        if (!confirm(`Aprovar o material da campanha "${c.titulo}"? Confirme que as peças não mostram custo, margem, preço de compra nem promessa de RT.`)) return;
        b.disabled = true;
        try { await chamar("campanhaAprovarMaterial", c.id); await aoAprovar(); } catch (err) { b.disabled = false; saida.append(errorNotice(err.message)); }
      });
      linha.append(b);
    }
    return linha;
  });
  return panel({ title: "Campanhas e aprovação do material", subtitle: "Nenhuma peça sai antes da aprovação registrada da direção (quem e quando ficam na campanha)." },
    linhas.length ? h("ul", { class: "list-plain stack-s" }, linhas) : h("p", { class: "result-empty" }, "Nenhuma campanha em andamento no Marketing. Crie a campanha no setor Marketing para adicionar escritórios a ela."));
}

export async function telaEscritoriosCnpj(root) {
  const busca = h("input", { class: "input", id: "ec-busca", type: "search", placeholder: "Nome do escritório, bairro ou CNPJ", "aria-label": "Buscar escritório", autocomplete: "off" });
  const cidade = h("select", { class: "select", id: "ec-cidade", "aria-label": "Cidade" }, h("option", { value: "" }, "Todas as cidades"));
  const contato = h("select", { class: "select", id: "ec-contato" }, opc([["", "Com ou sem contato"], ["algum", "Com telefone ou e-mail"], ["telefone", "Com telefone"], ["email", "Com e-mail"]], ""));
  const area = h("select", { class: "select", id: "ec-area" }, opc([["", "Arquitetura e interiores"], ["arquitetura", "Só arquitetura"], ["interiores", "Só design de interiores"]], ""));
  const lead = h("select", { class: "select", id: "ec-lead" }, opc([["sem", "Ainda não são parceiros"], ["", "Todos"], ["com", "Já viraram parceiros"]], "sem"));
  const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Buscar");
  const resumo = h("p", { class: "esc-resumo", "aria-live": "polite" });
  const lista = h("div", { class: "esc-lista" });
  const paginacao = h("div", { class: "row esc-paginas" });
  const campanhasEl = h("div");
  let pagina = 1, cidadesCarregadas = false;

  // ---- selecao multipla -> "Adicionar a campanha"
  const selecao = new Set();
  const campanha = h("select", { class: "select", id: "ec-campanha", "aria-label": "Campanha" }, h("option", { value: "" }, "Sem campanha"));
  const adicionar = h("button", { class: "btn btn-ghost", type: "button", disabled: true }, "Adicionar à campanha");
  const loteErro = h("div", { role: "alert" }), loteSaida = h("div", { class: "stack-s", role: "status", "aria-live": "polite" });
  const aoMarcar = () => {
    adicionar.disabled = barraLote.hidden = selecao.size === 0;
    // com escritorios marcados, o passo da vez (em ouro) passa da busca para a campanha
    adicionar.className = `btn ${selecao.size ? "btn-primary" : "btn-ghost"}`;
    botao.className = `btn ${selecao.size ? "btn-ghost" : "btn-primary"}`;
    adicionar.textContent = selecao.size ? `Adicionar à campanha (${selecao.size})` : "Adicionar à campanha";
  };
  adicionar.addEventListener("click", async () => {
    clear(loteSaida); clear(loteErro);
    if (selecao.size > LIMITE_LOTE) return loteErro.append(errorNotice(`Marque até ${LIMITE_LOTE} escritórios por vez (prospecção 1:1, sem disparo em massa).`));
    adicionar.disabled = true;
    try {
      const r = await chamar("escritoriosParaCampanha", { cnpjs: [...selecao], campanha_id: campanha.value || null });
      selecao.clear();
      await carregar();
      por(loteSaida,
        h("p", { class: "notice notice-ok" }, `${plural(r.criados?.length ?? 0, "parceiro criado", "parceiros criados")}${r.campanha ? ` na campanha ${r.campanha.titulo}` : ""}. Cabem mais ${r.restante_hoje ?? 0} hoje.`),
        r.nota ? h("p", { class: "notice notice-warn" }, r.nota) : null,
        (r.pulados ?? []).length ? h("details", null, h("summary", null, `${plural(r.pulados.length, "ficou de fora", "ficaram de fora")}`),
          h("ul", null, r.pulados.map((p) => h("li", null, `${p.nome ?? formatarCnpj(p.cnpj)}: ${p.motivo}`)))) : null);
      loteSaida.scrollIntoView({ block: "center" }); // a lista mudou: leva ate o resultado
    } catch (err) { loteErro.append(errorNotice(err.message)); } finally { aoMarcar(); }
  });

  async function carregarCampanhas() {
    try {
      const [eu, mk] = await Promise.all([api.me().catch(() => null), api.setor("marketing")]);
      const abertas = (mk.registros ?? []).filter((r) => r.tipo === "campanha" && !CAMPANHA_FECHADA.includes(r.estado));
      const atual = campanha.value;
      clear(campanha).append(h("option", { value: "" }, "Sem campanha"), ...abertas.map((c) => h("option", { value: c.id, selected: c.id === atual }, `${c.titulo}${c.dados?.aprovacao_material ? "" : " (material sem aprovação)"}`)));
      clear(campanhasEl).append(painelCampanhas(abertas, eu?.papel === "direcao", carregarCampanhas));
    } catch (e) { clear(campanhasEl).append(errorNotice(`Não foi possível ler as campanhas do Marketing: ${e.message}`)); }
  }

  async function carregar() {
    botao.disabled = true;
    clear(resumo).append("Buscando…");
    try {
      const d = await api.prospeccaoEscritorios({ busca: busca.value.trim(), municipio: cidade.value, contato: contato.value, area: area.value, lead: lead.value, pagina });
      if (!cidadesCarregadas && (d.cidades ?? []).length) {
        cidade.append(...d.cidades.map((c) => h("option", { value: c.municipio }, `${capitalizar(c.municipio)} (${Number(c.total).toLocaleString("pt-BR")})`)));
        cidadesCarregadas = true;
      }
      clear(lista); clear(paginacao); clear(resumo);
      const semFiltro = !busca.value.trim() && !cidade.value && !contato.value && !area.value;
      if (!d.ultima_rodada && !d.total) {
        lista.append(h("div", { class: "notice esc-vazio" },
          h("strong", null, "A lista chega na primeira rodada mensal."),
          h("p", null, "Todo mês o VEOS baixa os dados abertos do CNPJ da Receita Federal e traz para cá os escritórios de arquitetura e de design de interiores ativos em Santa Catarina, com o telefone e o e-mail públicos da empresa."),
          h("p", null, "Não precisa fazer nada agora. Quando a primeira rodada terminar, os escritórios aparecem aqui, prontos para virar parceiros.")));
        return;
      }
      const r = d.ultima_rodada;
      por(resumo, h("strong", null, plural(d.total, "escritório encontrado", "escritórios encontrados")),
        d.itens.length ? h("span", { class: "field-hint" }, " · marque para adicionar a uma campanha") : null,
        r ? h("span", { class: "field-hint" }, ` · dados da Receita de ${r.competencia.split("-").reverse().join("/")}, atualizados em ${formatDate(r.concluida_em)}`) : null);
      if (!d.itens.length) {
        lista.append(h("p", { class: "result-empty" }, semFiltro && lead.value === "sem" && pagina === 1 ? "Todos os escritórios da lista já viraram parceiros." : pagina > 1 ? "Esta página está vazia: volte para a primeira." : "Nenhum escritório com esses filtros. Tente outra cidade ou tire um filtro."));
        return;
      }
      lista.append(...d.itens.map((e) => cartao(e, selecao, aoMarcar)));
      const paginas = Math.max(1, Math.ceil(d.total / (d.por_pagina || 30)));
      if (paginas > 1) {
        const ant = h("button", { class: "btn btn-ghost btn-mini", type: "button", disabled: pagina <= 1 }, "‹ Anterior");
        const prox = h("button", { class: "btn btn-ghost btn-mini", type: "button", disabled: pagina >= paginas }, "Próxima ›");
        ant.addEventListener("click", () => { pagina -= 1; carregar(); });
        prox.addEventListener("click", () => { pagina += 1; carregar(); });
        paginacao.append(ant, h("span", { class: "field-hint" }, `Página ${pagina} de ${paginas}`), prox);
      }
    } catch (e) { clear(resumo); clear(lista).append(errorNotice(e.message)); } finally { botao.disabled = false; }
  }

  const form = h("form", { class: "barra-filtro", role: "search" }, busca, cidade, botao,
    h("details", { class: "filtros" }, h("summary", null, icone("filtro"), "Filtros"), h("div", { class: "form-grid" }, field("ec-contato", "Contato", contato), field("ec-area", "Área", area), field("ec-lead", "Situação", lead))));
  form.addEventListener("submit", (ev) => { ev.preventDefault(); pagina = 1; carregar(); });
  for (const s of [cidade, contato, area, lead]) s.addEventListener("change", () => { pagina = 1; carregar(); });

  // com algum marcado, a barra acompanha a rolagem: da para marcar la embaixo e adicionar sem voltar ao topo
  const barraLote = h("div", { class: "barra-marcados", hidden: true }, campanha, adicionar,
    h("span", { class: "field-hint" }, `Até ${LIMITE_LOTE} por dia. Quem já é parceiro ou está bloqueado fica de fora.`), loteErro);

  root.append(panel({ title: "Escritórios pelo CNPJ", subtitle: "Escritórios de arquitetura e design de interiores ativos em SC, pelos dados abertos da Receita Federal. Atualiza sozinho todo mês." },
    form, resumo, loteSaida, lista, barraLote, paginacao,
    method("De onde vêm esses dados e cuidados",
      "Fonte: dados abertos do CNPJ publicados pela Receita Federal todo mês (CNAE principal ou secundário 7111-1/00 Arquitetura ou 7410-2/02 Design de interiores, situação ATIVA).",
      "São dados públicos de empresa. Não raspamos Instagram nem sites.",
      "O telefone e o e-mail são os que a empresa informou à Receita e às vezes são do contador: confirme antes de contar como contato do escritório.",
      "Virar parceiro cria o parceiro prospectado no Comercial (arquiteto ou designer de interiores, nível C, contato a descobrir) com a cadência de parceiro: café técnico e caderno técnico. Mensagem sempre 1:1, com opção de não receber mais contato.")),
    campanhasEl);
  await Promise.all([carregar(), carregarCampanhas()]);
}
