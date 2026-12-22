// CADASTROS INTERNOS: catalogo de cadastros que a empresa preenche pelo uso (comeca vazio). Tipos agrupados por diretoria
// (no celular viram um seletor no topo), lista do tipo escolhido com a situacao de validade e formulario gerado dos campos do tipo.
// Regras puras em domain/cadastros.js (as mesmas do servidor). Textos em portugues simples.
import { api } from "../../data/api.js";
import { agruparPorDiretoria, ROTULO_SITUACAO, TIPOS_POR_ID, validarCadastro, valorLegivel } from "../../domain/cadastros.js";
import { formatDate } from "../../domain/format.js";
import { linhaHistoricoCadastro } from "../../domain/historico.js";
import { clear, errorNotice, h, panel, stamp, table } from "../dom.js";

const botao = (t, tom = "ghost") => h("button", { class: `btn btn-${tom}`, type: "button" }, t);
const dia = (v) => (v ? formatDate(String(v).slice(0, 10)) : "—");
const celular = () => Boolean(globalThis.matchMedia?.("(max-width: 720px)").matches);

function executar(b, saida, fn, depois) {
  b.addEventListener("click", async () => {
    b.disabled = true;
    clear(saida);
    try { await fn(); await depois(); } catch (e) { saida.append(errorNotice(e.message)); b.disabled = false; }
  });
  return b;
}

// Controle de formulario para um campo do tipo.
function controleDe(c, valor) {
  const v = valor === undefined || valor === null ? "" : String(valor);
  if (c.tipo === "textarea") return h("textarea", { class: "input", rows: "3", maxlength: "2000" }, v);
  if (c.tipo === "opcoes" || c.tipo === "sim_nao") {
    const ops = c.tipo === "sim_nao" ? [["sim", "Sim"], ["nao", "Não"]] : c.opcoes;
    return h("select", { class: "select" }, h("option", { value: "" }, "Escolha..."), ...ops.map(([x, t]) => h("option", { value: x, selected: x === v ? "selected" : null }, t)));
  }
  if (c.tipo === "data") return h("input", { class: "input", type: "date", value: v });
  if (c.tipo === "numero") return h("input", { class: "input", type: "number", inputmode: "decimal", step: "any", min: c.min, max: c.max, value: v });
  return h("input", { class: "input", type: c.formato === "hora" ? "time" : "text", autocomplete: "off", maxlength: "200", value: v });
}

export async function telaCadastros(root, eu) {
  const topo = h("div", { class: "stack" });
  root.append(topo);
  let tipos = [];
  let hoje = "";
  let escolhido = null;
  let verArquivados = false;

  async function recarregarTipos() {
    const r = await api.cadastrosTipos();
    tipos = r.tipos;
    hoje = r.hoje;
    if (!tipos.some((t) => t.id === escolhido)) escolhido = tipos[0]?.id ?? null;
  }

  async function desenhar() {
    clear(topo);
    if (!tipos.length) { topo.append(panel({ title: "Cadastros" }, h("p", { class: "result-empty" }, "Nenhum cadastro está liberado para o seu perfil."))); return; }
    const grade = h("div", { style: celular() ? "display:block" : "display:grid;grid-template-columns:minmax(200px,260px) minmax(0,1fr);gap:16px;align-items:start" });
    const lateral = h("div", { class: "stack-s" });
    const principal = h("div", { class: "stack" });
    grade.append(lateral, principal);
    topo.append(grade);

    const escolher = async (id) => { escolhido = id; await desenhar(); };
    const grupos = agruparPorDiretoria(tipos);
    if (celular()) {
      const sel = h("select", { class: "select", "aria-label": "Escolha o cadastro" },
        ...grupos.map((g) => h("optgroup", { label: g.rotulo }, ...g.tipos.map((t) => h("option", { value: t.id, selected: t.id === escolhido ? "selected" : null }, `${t.rotulo} (${t.total})`)))));
      sel.addEventListener("change", () => escolher(sel.value));
      lateral.append(h("label", { class: "field" }, h("span", { class: "field-label" }, "Cadastro"), sel));
    } else {
      lateral.append(...grupos.map((g) => h("div", { class: "stack-s" }, h("h3", null, g.rotulo),
        ...g.tipos.map((t) => {
          const b = botao(`${t.rotulo} (${t.total})`, t.id === escolhido ? "primary" : "ghost");
          b.setAttribute("style", "width:100%;text-align:left");
          b.addEventListener("click", () => escolher(t.id));
          return b;
        }))));
    }
    try { await tipoEscolhido(principal); } catch (e) { principal.append(errorNotice(e.message)); }
  }

  async function tipoEscolhido(principal) {
    const meta = tipos.find((t) => t.id === escolhido);
    const tipo = TIPOS_POR_ID[escolhido];
    const { cadastros } = await api.cadastrosLista(escolhido, verArquivados ? "arquivado" : "ativo");
    const area = h("div", { class: "stack" });
    const saida = h("div", { role: "status" });
    const recarregar = async () => { await recarregarTipos(); await desenhar(); };

    const adicionar = botao("+ Adicionar", "primary");
    adicionar.setAttribute("style", "font-size:1.1rem;padding:12px 22px;min-height:48px");
    adicionar.addEventListener("click", () => formulario(null));
    const alternar = botao(verArquivados ? "Ver os ativos" : "Ver os arquivados");
    alternar.addEventListener("click", async () => { verArquivados = !verArquivados; await desenhar(); });

    const avisoSensivel = meta.sensivel ? h("p", { class: "field-hint" }, "Contém dados de pessoas: só a direção e a diretoria responsável veem esta lista.") : null;
    const comValidade = Boolean(tipo.validade);

    function linhaDe(c) {
      const sv = c.validade_situacao;
      const [rotulo, tom] = ROTULO_SITUACAO[sv.situacao];
      const dias = sv.dias === null ? "" : sv.dias < 0 ? ` (há ${-sv.dias} dia(s))` : sv.dias === 0 ? " (hoje)" : ` (em ${sv.dias} dia(s))`;
      // historico (quem mudou o que e quando): carregado so quando a pessoa abre
      const hist = h("details", { class: "method" }, h("summary", null, "Histórico"), h("p", { class: "muted" }, "Carregando…"));
      const rotulos = Object.fromEntries(tipo.campos.map((f) => [f.id, f.rotulo]));
      hist.addEventListener("toggle", async () => {
        if (!hist.open || hist.dataset.carregado) return;
        hist.dataset.carregado = "1";
        const lista = h("ul", { class: "list-plain stack-s" });
        try {
          const d = await api.cadastrosHistorico(c.id);
          lista.append(...(d.historico.length ? d.historico.map((x) => h("li", { class: "field-hint" }, linhaHistoricoCadastro(x, rotulos))) : [h("li", { class: "result-empty" }, "Sem histórico.")]));
        } catch (e) { lista.append(h("li", null, errorNotice(e.message))); }
        hist.lastChild.replaceWith(lista);
      });
      const ver = h("details", { class: "method" }, h("summary", null, c.titulo),
        h("ul", { class: "list-plain" }, tipo.campos.filter((f) => c.dados?.[f.id] !== undefined).map((f) => h("li", null, h("strong", null, `${f.rotulo}: `), valorLegivel(f, c.dados[f.id])))), hist);
      const acoes = h("div", { class: "row" });
      if (c.estado === "ativo") {
        const ed = botao("Editar");
        ed.addEventListener("click", () => formulario(c));
        const ar = botao("Arquivar");
        let confirmando = false;
        ar.addEventListener("click", async () => {
          if (!confirmando) { confirmando = true; ar.textContent = "Clique de novo para arquivar"; return; }
          ar.disabled = true;
          clear(saida);
          try { await api.cadastrosArquivar(c.id); await recarregar(); } catch (e) { saida.append(errorNotice(e.message)); ar.disabled = false; }
        });
        acoes.append(ed, ar);
      }
      return [ver, ...(comValidade ? [h("span", null, stamp(`${rotulo}${sv.situacao === "vencido" || sv.situacao === "a_vencer" ? dias : ""}`, tom), sv.data ? ` até ${dia(sv.data)}` : "")] : []), dia(c.atualizado_em), acoes];
    }

    function formulario(existente) {
      const controles = tipo.campos.map((c) => ({ c, el: controleDe(c, existente?.dados?.[c.id]) }));
      const erros = h("div", { role: "alert" });
      const lerDados = () => Object.fromEntries(controles.map(({ c, el }) => [c.id, el.value]));
      const salvar = botao("Salvar", "primary");
      salvar.setAttribute("style", "min-height:44px");
      salvar.addEventListener("click", async () => {
        clear(erros);
        const dados = lerDados();
        const v = validarCadastro(tipo.id, dados, hoje);
        if (!v.ok) { erros.append(...v.erros.map((e) => errorNotice(e.mensagem))); return; }
        salvar.disabled = true;
        try {
          if (existente) await api.cadastrosAtualizar(existente.id, { dados: v.dados });
          else await api.cadastrosCriar({ tipo: tipo.id, dados: v.dados });
          await recarregar();
        } catch (e) { erros.append(errorNotice(e.message)); salvar.disabled = false; }
      });
      const cancelar = botao("Cancelar");
      cancelar.addEventListener("click", () => clear(area));
      clear(area).append(panel({ title: existente ? `Editar: ${existente.titulo}` : `Adicionar em "${tipo.rotulo}"`, subtitle: "Os campos marcados como opcionais podem ficar em branco." },
        ...controles.map(({ c, el }) => h("label", { class: "field" }, h("span", { class: "field-label" }, `${c.rotulo}${c.obrigatorio ? "" : " (opcional)"}`), el, c.dica ? h("span", { class: "field-hint" }, c.dica) : null)),
        erros, h("div", { class: "row" }, salvar, cancelar)));
      area.scrollIntoView?.({ behavior: "smooth" });
    }

    principal.append(
      panel({ title: meta.rotulo, subtitle: meta.descricao, actions: h("div", { class: "row" }, alternar, adicionar) },
        avisoSensivel,
        cadastros.length
          ? table({ caption: meta.rotulo, head: ["Cadastro", ...(comValidade ? ["Validade"] : []), "Atualizado em", ""], rows: cadastros.map(linhaDe) })
          : h("p", { class: "result-empty" }, verArquivados ? "Nada arquivado neste cadastro." : "Nada cadastrado ainda: isto é preenchido conforme o uso."),
        saida),
      area);
  }

  await recarregarTipos();
  await desenhar();
  // No celular o seletor substitui a lista lateral; ao girar ou redimensionar, redesenha.
  let eraCelular = celular();
  globalThis.matchMedia?.("(max-width: 720px)").addEventListener?.("change", () => { if (eraCelular !== celular()) { eraCelular = celular(); desenhar(); } });
}
