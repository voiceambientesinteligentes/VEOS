// PROSPECCAO > ESCRITORIOS PELO CNPJ (#/prospeccao?aba=cnpj, CSO-17): escritorios de arquitetura e design de interiores
// ATIVOS em SC, pelos dados abertos do CNPJ da Receita Federal (job mensal). Busca, filtro por cidade, contagem e
// "Virar lead" (cria o lead do Comercial com a cadencia de primeiro contato). Comeca vazia ate a primeira rodada.
import { api } from "../../data/api.js";
import { formatDate } from "../../domain/format.js";
import { capitalizar, formatarCnpj, nomeExibicao, ROTULO_AREA, ROTULO_PORTE } from "../../domain/escritorios_cnpj.js";
import { clear, errorNotice, field, h, method, panel, stamp } from "../dom.js";

const opc = (lista, atual) => lista.map(([v, t]) => h("option", { value: v, selected: v === atual }, t));
const plural = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

function cartao(e) {
  const area = h("div", { class: "esc-acao" });
  const jaLead = () => h("div", { class: "row esc-lead" }, stamp("Já é lead", "ok"), h("a", { class: "btn btn-ghost btn-mini", href: "#/funil?aba=leads" }, "Ver no funil"));
  if (e.lead_registro_id) area.append(jaLead());
  else {
    const b = h("button", { class: "btn btn-primary btn-mini", type: "button" }, "Virar lead");
    b.addEventListener("click", async () => {
      b.disabled = true;
      area.querySelector(".notice")?.remove();
      try {
        const r = await api.escritorioVirarLead(e.cnpj);
        e.lead_registro_id = r.registro_id ?? "criado";
        clear(area).append(jaLead(), h("p", { class: "field-hint" }, r.repetido ? "Este escritório já tinha virado lead." : "Lead criado no Comercial. A tarefa de primeiro contato já está no Radar."));
      } catch (err) { b.disabled = false; area.append(errorNotice(err.message)); }
    });
    area.append(b);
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

export async function telaEscritoriosCnpj(root) {
  const busca = h("input", { class: "input", id: "ec-busca", type: "search", placeholder: "Nome do escritório, bairro ou CNPJ", autocomplete: "off" });
  const cidade = h("select", { class: "select", id: "ec-cidade" }, h("option", { value: "" }, "Todas as cidades"));
  const contato = h("select", { class: "select", id: "ec-contato" }, opc([["", "Com ou sem contato"], ["algum", "Com telefone ou e-mail"], ["telefone", "Com telefone"], ["email", "Com e-mail"]], ""));
  const area = h("select", { class: "select", id: "ec-area" }, opc([["", "Arquitetura e interiores"], ["arquitetura", "Só arquitetura"], ["interiores", "Só design de interiores"]], ""));
  const lead = h("select", { class: "select", id: "ec-lead" }, opc([["sem", "Ainda não são lead"], ["", "Todos"], ["com", "Já viraram lead"]], "sem"));
  const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Buscar");
  const resumo = h("p", { class: "esc-resumo", "aria-live": "polite" });
  const lista = h("div", { class: "esc-lista" });
  const paginacao = h("div", { class: "row esc-paginas" });
  let pagina = 1, cidadesCarregadas = false;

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
          h("p", null, "Não precisa fazer nada agora. Quando a primeira rodada terminar, os escritórios aparecem aqui, prontos para virar lead.")));
        return;
      }
      const r = d.ultima_rodada;
      resumo.append(h("strong", null, plural(d.total, "escritório encontrado", "escritórios encontrados")),
        r ? h("span", { class: "field-hint" }, ` · dados da Receita de ${r.competencia.split("-").reverse().join("/")}, atualizados em ${formatDate(r.concluida_em)}`) : null);
      if (!d.itens.length) {
        lista.append(h("p", { class: "result-empty" }, semFiltro && lead.value === "sem" ? "Todos os escritórios da lista já viraram lead." : "Nenhum escritório com esses filtros. Tente outra cidade ou tire um filtro."));
        return;
      }
      lista.append(...d.itens.map(cartao));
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

  const form = h("form", { class: "stack-s", role: "search" },
    h("div", { class: "form-grid" }, field("ec-busca", "Buscar", busca), field("ec-cidade", "Cidade", cidade), field("ec-contato", "Contato", contato), field("ec-area", "Área", area), field("ec-lead", "Situação no funil", lead)),
    h("div", { class: "row" }, botao));
  form.addEventListener("submit", (ev) => { ev.preventDefault(); pagina = 1; carregar(); });
  for (const s of [cidade, contato, area, lead]) s.addEventListener("change", () => { pagina = 1; carregar(); });

  root.append(panel({ title: "Escritórios pelo CNPJ", subtitle: "Escritórios de arquitetura e design de interiores ativos em SC, pelos dados abertos da Receita Federal. Atualiza sozinho todo mês." },
    form, resumo, lista, paginacao,
    method("De onde vêm esses dados e cuidados",
      "Fonte: dados abertos do CNPJ publicados pela Receita Federal todo mês (CNAE principal ou secundário 7111-1/00 Arquitetura ou 7410-2/02 Design de interiores, situação ATIVA).",
      "São dados públicos de empresa. Não raspamos Instagram nem sites.",
      "O telefone e o e-mail são os que a empresa informou à Receita e às vezes são do contador: confirme antes de contar como contato do escritório.",
      "Virar lead cria o lead no Comercial (origem: prospecção ativa) com a cadência de primeiro contato. Mensagem sempre 1:1, com opção de não receber mais contato.")));
  await carregar();
}
