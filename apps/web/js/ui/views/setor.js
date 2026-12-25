// Pagina de um setor, montada a partir do catalogo (setores/<id>.json):
// Painel (alertas, tarefas, numeros) · Registros · Processos · Equipe · Rotinas ·
// Regras vivas · Diretor · Modelos. Registros sao gravados na API e disparam a varredura.
import { api } from "../../data/api.js";
import { formatBRL, formatDate } from "../../domain/format.js";
import { cartaoAlerta, descreverSentinela, formularioRegistro, linhaTarefa, nomePapel, setorPorId, SEV_ROTULO, SEV_TOM } from "../componentes.js";
import { clear, errorNotice, h, panel, stamp, table } from "../dom.js";
import { painelEquipeSetor } from "./estrutura.js";
import { calcularIndicadoresSetor } from "../../domain/indicadores_setor.js";
import { linhaHistorico } from "../../domain/historico.js";
import { legivel } from "../../domain/texto.js";
import { carregarManual, painelManual } from "./manual.js";
import { painelReceitaRecorrente } from "./contratos.js";
import { noTopo } from "../titulo.js";

// A empresa usa dados reais: o selo TESTE so existe para os robos de teste (nao aparece na tela do dia a dia).
const testTag = () => null;
const ABAS = [["painel", "Painel"], ["registros", "Registros"], ["processos", "Processos"], ["equipe", "Equipe"], ["rotinas", "Rotinas"], ["regras", "Regras vivas"], ["diretor", "Diretor"], ["manual", "Manual"], ["modelos", "Modelos"]];
const statusTag = (s) => stamp(s === "POLITICA" ? "Política oficial" : "Proposta", s === "POLITICA" ? "live" : "neutral");

export async function telaSetor(root, id, signal, aba = "painel") {
  const setor = setorPorId[id];
  if (!setor) return root.append(errorNotice("Setor inexistente."));
  let dados;
  try {
    dados = await api.setor(id);
  } catch (e) {
    if (e.status === 403) return root.append(panel({ title: setor.nome }, h("p", null, "Acesso restrito: este setor guarda dados sensíveis e só é aberto para a direção e a equipe do setor.")));
    throw e;
  }
  const d = setor.diretor;
  const levou = noTopo(root, { title: setor.nome, subtitle: setor.missao });
  const corpo = h("div", { class: "stack" });
  const botoes = ABAS.map(([k, rotulo]) => {
    const b = h("button", { class: "tab", type: "button", role: "tab", "aria-selected": String(k === aba) }, rotulo);
    b.addEventListener("click", () => {
      history.replaceState(null, "", `#/setor/${id}/${k}`);
      botoes.forEach((x) => x.setAttribute("aria-selected", String(x === b)));
      mostrar(k);
    });
    return b;
  });
  root.append(
    ...(levou ? [] : [h("header", null, h("h2", { class: "setor-nome" }, setor.nome), h("p", { class: "setor-missao" }, setor.missao))]),
    h("div", { class: "tabs setor-abas", role: "tablist", "aria-label": `Abas de ${setor.nome}` }, botoes),
    corpo,
  );

  const recarregar = async (k) => {
    dados = await api.setor(id);
    if (!signal.aborted) mostrar(k);
  };

  function mostrar(k) {
    clear(corpo);
    ({ painel, registros, processos, equipe, rotinas, regras, diretor, manual, modelos }[k] ?? painel)();
  }

  // ------------------------------------------------ Manual de atuacao (carregado sob demanda)
  function manual() {
    const area = h("div", { class: "stack" }, h("p", { class: "field-hint" }, "Carregando o manual…"));
    corpo.append(area);
    carregarManual(id).then((m) => {
      if (signal.aborted) return;
      clear(area).append(m ? painelManual(setor, m) : h("p", { class: "result-empty" }, "Manual deste diretor ainda em pesquisa."));
    }).catch((e) => clear(area).append(errorNotice(`Não foi possível abrir o manual: ${e.message}`)));
  }

  // ------------------------------------------------ Painel
  function painel() {
    const porTipo = setor.registros.map((t) => {
      const doTipo = dados.registros.filter((r) => r.tipo === t.tipo);
      const abertos = doTipo.filter((r) => !t.estados_finais.includes(r.estado)).length;
      return [t.nome, String(doTipo.length), String(abertos), t.estados.map((e) => [legivel(e), doTipo.filter((r) => r.estado === e).length]).filter(([, n]) => n).map(([e, n]) => `${e}: ${n}`).join(" · ") || "—"];
    });
    corpo.append(
      panel({ title: "Alertas do setor", subtitle: "Gerados pelas regras vivas. Somem sozinhos quando a situação é resolvida.", actions: testTag() },
        dados.alertas.length
          ? h("ul", { class: "list-plain stack-s" }, dados.alertas.map((a) => cartaoAlerta({ ...a, setor_id: id }, { aoDispensar: () => recarregar("painel") })))
          : h("p", { class: "result-empty" }, "Nenhum alerta ativo. As regras vivas estão vigiando.")),
      panel({ title: "Tarefas abertas" },
        dados.tarefas.length
          ? h("ul", { class: "list-plain stack-s" }, dados.tarefas.map((t) => linhaTarefa({ ...t, setor_id: id }, { aoConcluir: () => recarregar("painel") })))
          : h("p", { class: "result-empty" }, "Nenhuma tarefa aberta.")),
      panel({ title: "Números do setor" },
        table({ caption: "Registros por tipo", head: ["Tipo", "Total", "Em aberto", "Por estado"], rows: porTipo, align: ["", "r", "r", ""] })),
      painelIndicadores(),
      ...(id === "posvenda" ? [painelEntregasPosVenda(), painelRecorrentePosVenda()] : []),
    );
  }

  // Pos-venda (L5 de 23/12/2026): pedidos entregues, aceite e fim da garantia, com os itens instalados. Sem valores.
  function painelEntregasPosVenda() {
    const area = h("div", { "aria-live": "polite" }, h("p", { class: "muted" }, "Carregando as entregas…"));
    const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
    const garantia = (g) => (!g ? "—" : g < hoje ? stamp(`encerrada em ${formatDate(g)}`, "neutral") : stamp(`até ${formatDate(g)}`, g <= new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10) ? "warn" : "ok"));
    api.posvendaEntregas().then((d) => {
      if (signal.aborted) return;
      const lista = d.pedidos ?? [];
      clear(area).append(lista.length
        ? table({ caption: `Entregas (${lista.length})`, head: ["Pedido", "Cliente", "Entregue", "Aceite", "Garantia", "Itens"],
          rows: lista.map((p) => [p.numero, p.cliente_nome, p.entregue_em ? formatDate(p.entregue_em) : "—", p.aceite_em ? formatDate(p.aceite_em) : stamp("sem aceite", "warn"), garantia(p.garantia_ate),
            p.itens.length ? p.itens.slice(0, 6).map((i) => `${i.quantidade > 1 ? `${i.quantidade}× ` : ""}${i.nome}`).join("; ") + (p.itens.length > 6 ? ` e mais ${p.itens.length - 6}` : "") : "—"]) })
        : h("p", { class: "result-empty" }, "Nenhum pedido entregue ainda."));
    }).catch((e) => clear(area).append(e.status === 403 ? h("p", { class: "field-hint" }, "As entregas dos pedidos são vistas pelo pós-venda, operações e direção.") : errorNotice(e.message)));
    return panel({ title: "Entregas e garantias", subtitle: "Pedidos entregues: aceite da obra, fim da garantia e o que foi instalado (sem valores)." }, area);
  }

  // Pos-venda: receita recorrente prevista dos contratos de suporte (mesma conta do Financeiro). Sem contrato: "sem dados".
  function painelRecorrentePosVenda() {
    const area = h("div", null, h("p", { class: "muted" }, "Carregando a receita recorrente…"));
    api.contratosSuporte().then((c) => { if (!signal.aborted) clear(area).append(painelReceitaRecorrente(c, { meses: 6, link: true })); })
      .catch((e) => clear(area).append(e.status === 403 ? h("p", { class: "field-hint" }, "A receita recorrente é vista pela direção, financeiro, pós-venda e vendas.") : errorNotice(e.message)));
    return area;
  }

  // Historico de um registro: quem mudou, o que e quando (append-only no banco)
  function painelHistorico(r, t = null) {
    const rotulos = Object.fromEntries((t?.campos ?? []).map((c) => [c.id, c.rotulo]));
    const area = h("div", { "aria-live": "polite" }, h("p", { class: "muted" }, "Carregando o histórico…"));
    api.registroHistorico(r.id).then((d) => {
      if (signal.aborted) return;
      clear(area).append(d.historico.length ? h("ul", { class: "list-plain stack-s" }, d.historico.map((x) => h("li", { class: "field-hint" }, linhaHistorico(x, rotulos)))) : h("p", { class: "result-empty" }, "Sem histórico."));
    }).catch((e) => clear(area).append(errorNotice(e.message)));
    return panel({ title: "Histórico do registro", subtitle: "Toda criação e mudança fica registrada e não pode ser apagada." }, area);
  }

  // Indicadores: definicao + valor calculado sozinho (Marketing e Pos-venda) ou LACUNA com o motivo
  function painelIndicadores() {
    const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
    const calculo = calcularIndicadoresSetor(id, dados.registros, { hoje });
    const celulas = new Map();
    const montar = (calc) => (setor.indicadores || []).map((i) => {
      const c = calc[i.id];
      const valor = !c ? h("span", { class: "field-hint" }, "calculado quando houver dado") : c.lacuna ? h("span", { class: "field-hint" }, "LACUNA: ", c.lacuna) : h("span", null, h("strong", null, c.texto), h("br"), h("small", { class: "field-hint" }, c.fonte));
      celulas.set(i.id, valor);
      return [i.nome, i.formula, valor, i.meta, i.frequencia, statusTag(i.status)];
    });
    const area = h("div");
    const desenhar = (calc) => clear(area).append(table({ caption: "Indicadores", head: ["Indicador", "Fórmula", "Valor atual", "Meta", "Frequência", "Origem"], rows: montar(calc) }));
    desenhar(calculo);
    if (id === "marketing") {
      api.setor("vendas").then((v) => { if (!signal.aborted) desenhar(calcularIndicadoresSetor(id, dados.registros, { hoje, vendas: v.registros })); }).catch(() => {});
    }
    if (id === "posvenda") {
      api.contratosSuporte().then((c) => { if (!signal.aborted) desenhar(calcularIndicadoresSetor(id, dados.registros, { hoje, mrr: c.indicadores.mrr, contratosAtivos: c.indicadores.contratos_ativos, contratosTotal: c.contratos?.length ?? null })); }).catch(() => {});
    }
    return panel({ title: "Indicadores", subtitle: "Valor calculado sozinho com os registros do setor (últimos 90 dias); sem dado fica LACUNA, nunca zero inventado. Metas: Proposta até a direção aprovar." }, area);
  }

  // ------------------------------------------------ Registros
  function registros() {
    const escolha = h("div", { class: "segmented", role: "radiogroup", "aria-label": "Tipo de registro" });
    const area = h("div", { class: "stack" });
    // #/setor/<id>/registros?registro=<id>: abre o registro pedido (ex.: link da ficha do cliente)
    const pedido = new URLSearchParams(location.hash.split("?")[1] ?? "").get("registro");
    const alvo = pedido ? dados.registros.find((r) => r.id === pedido) : null;
    let tipoAtual = (alvo && setor.registros.find((t) => t.tipo === alvo.tipo)) || setor.registros[0];
    setor.registros.forEach((t) => {
      const r = h("input", { type: "radio", name: "tipo-registro", value: t.tipo, checked: t === tipoAtual });
      r.addEventListener("change", () => { tipoAtual = t; lista(); });
      escolha.append(h("label", null, r, t.nome));
    });
    function lista(editar = null) {
      const t = tipoAtual;
      const doTipo = dados.registros.filter((r) => r.tipo === t.tipo);
      const linhas = doTipo.map((r) => {
        const abrir = h("button", { class: "btn btn-ghost", type: "button" }, "Abrir");
        abrir.addEventListener("click", () => lista(r));
        return [r.titulo, stamp(legivel(r.estado), t.estados_finais.includes(r.estado) ? "neutral" : "live"), nomePapel(setor, r.responsavel), r.prazo ? formatDate(r.prazo) : "—", r.valor ? formatBRL(r.valor) : "—", formatDate(r.atualizado_em), abrir];
      });
      const aoSalvar = async (res) => {
        await recarregar("registros");
        const alertas = res.alertas_do_registro || [];
        if (alertas.length) {
          corpo.prepend(panel({ title: "O setor reagiu a este registro" },
            h("ul", { class: "list-plain stack-s" }, alertas.map((a) => h("li", null, stamp(SEV_ROTULO[a.severidade], SEV_TOM[a.severidade]), " ", h("strong", null, a.titulo), h("p", { class: "field-hint" }, a.mensagem))))));
        }
      };
      clear(area).append(
        panel({ title: t.nome, subtitle: t.descricao || "", actions: testTag() },
          doTipo.length
            ? table({ caption: `${t.nome} (${doTipo.length})`, head: ["Título", "Estado", "Responsável", "Prazo", "Valor", "Atualizado", ""], rows: linhas, align: ["", "", "", "", "r", "", ""] })
            : h("p", { class: "result-empty" }, `Nenhum registro de ${t.nome.toLowerCase()} ainda.`)),
        panel({ title: editar ? `Editar: ${editar.titulo}` : `Novo registro: ${t.nome}` },
          formularioRegistro(setor, t, editar, aoSalvar),
          editar ? h("button", { class: "btn btn-ghost", type: "button", onclick: () => lista() }, "Cancelar edição") : null),
        editar ? painelHistorico(editar, t) : null,
      );
    }
    corpo.append(panel({ title: "Registros do setor", subtitle: "Cada registro é vigiado pelas regras vivas. Toda mudança fica no histórico." }, escolha), area);
    lista(alvo);
  }

  // ------------------------------------------------ Processos, equipe, rotinas
  function processos() {
    corpo.append(...(setor.processos || []).map((p) => panel({ title: p.nome, subtitle: p.descricao || "" },
      h("ol", { class: "processo-etapas" }, (p.etapas || []).map((e) => h("li", null,
        h("strong", null, e.nome), h("span", { class: "field-hint" }, ` · ${nomePapel(setor, e.responsavel)}`),
        e.criterio_saida ? h("p", { class: "field-hint" }, `Sai da etapa quando: ${e.criterio_saida}`) : null))))));
  }
  function equipe() {
    corpo.append(...painelEquipeSetor(setor),
      h("p", { class: "field-hint" }, h("a", { href: "#/estrutura" }, "Ver a estrutura da empresa inteira →")));
  }
  function rotinas() {
    corpo.append(panel({ title: "Rotinas", subtitle: "O ritmo do setor: o que acontece todo dia, semana e mês." },
      h("div", { class: "grade-cartoes" }, (setor.rotinas || []).map((r) => h("article", { class: "panel panel-tight" },
        h("div", { class: "row" }, stamp(r.frequencia, "live"), h("strong", null, r.nome)),
        h("p", { class: "field-hint" }, `Responsável: ${nomePapel(setor, r.responsavel)}`),
        h("ol", null, (r.passos || []).map((x) => h("li", null, x))))))));
  }

  // ------------------------------------------------ Regras vivas
  function regras() {
    corpo.append(panel({ title: "Regras vivas (sentinelas)", subtitle: "O que o setor vigia sozinho e o que faz quando algo sai do esperado." },
      h("ul", { class: "list-plain stack-s" }, setor.sentinelas.map((s) => h("li", { class: "panel panel-tight" },
        h("div", { class: "row" }, stamp(SEV_ROTULO[s.severidade], SEV_TOM[s.severidade]), h("strong", null, s.titulo.replace(/\{\{[^}]+\}\}/g, "…")), statusTag(s.status)),
        h("p", null, descreverSentinela(setor, s)),
        (s.acoes || []).length ? h("p", { class: "field-hint" }, `Então: ${(s.acoes || []).map((a) => a.tipo === "tarefa" ? `cria tarefa para ${nomePapel(setor, a.papel)}` : a.tipo === "rascunho" ? "prepara rascunho de mensagem" : `avisa ${a.para}`).join(" · ")}`) : null,
        h("p", { class: "field-hint" }, `Fonte: ${s.fonte || "—"}`))))));
  }

  // ------------------------------------------------ Diretor
  function diretor() {
    const lista = (titulo, itens) => (itens?.length ? h("div", null, h("p", { class: "diretor-sec" }, titulo), h("ul", null, itens.map((x) => h("li", null, x)))) : null);
    corpo.append(panel({ title: `${d.nome}`, subtitle: `${d.titulo} · persona fictícia do conselho consultivo`, actions: stamp(setor.sigla, "live") },
      h("p", { class: "diretor-perfil" }, d.perfil),
      lista("Especialidades", d.especialidades),
      d.metodos?.length ? h("div", null, h("p", { class: "diretor-sec" }, "Métodos que aplica"),
        h("ul", null, d.metodos.map((m) => h("li", null, h("strong", null, m.nome), m.autor ? ` (${m.autor})` : "", ` — ${m.uso}`)))) : null,
      lista("Princípios", d.principios),
      d.como_aconselha ? h("div", null, h("p", { class: "diretor-sec" }, "Como aconselha"), h("p", null, d.como_aconselha)) : null,
      lista("Perguntas que sempre faz à direção", d.perguntas_chave),
      lista("O que não decide sozinho", d.limites),
      (setor.relacoes || []).length ? lista("Relações com outros setores", setor.relacoes.map((r) => `${setorPorId[r.setor]?.nome ?? r.setor}: ${r.fluxo}`)) : null,
      (setor.fontes || []).length ? lista("Fontes de conhecimento", setor.fontes.map((f) => `${f.titulo} (${f.tipo})`)) : null));
  }

  // ------------------------------------------------ Modelos
  function modelos() {
    corpo.append(panel({ title: "Modelos de mensagens e documentos", subtitle: "Usados pelas regras vivas para preparar rascunhos." },
      h("ul", { class: "list-plain stack-s" }, (setor.modelos || []).map((m) => h("li", { class: "panel panel-tight" },
        h("div", { class: "row" }, stamp(m.tipo, "neutral"), h("strong", null, m.assunto || m.id)),
        h("pre", { class: "rascunho-corpo" }, m.corpo))))),
      (setor.documentos || []).length ? panel({ title: "Documentos e checklists padrão" }, h("ul", null, setor.documentos.map((x) => h("li", null, x)))) : "");
  }

  mostrar(aba);
}
