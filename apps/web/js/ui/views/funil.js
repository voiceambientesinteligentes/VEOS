// FUNIL COMERCIAL (CSO-05): quadro de negocios e leads por etapa, agenda de atividades com lembrete e a ficha de cada
// lead/negocio (mover de etapa, atividades, historico). Leads e negocios sao os registros do Comercial: as regras vivas e as
// cadencias de follow-up continuam valendo. Comeca vazio: "+ Adicionar".
// No computador o cartao e arrastado de uma etapa para outra (ou "Mover para...", que tambem serve ao teclado e ao celular); a
// ficha abre ao lado, sem tirar o quadro da frente.
//   #/funil            quadro de negocios      #/funil?aba=leads   quadro de leads      #/funil?aba=agenda   agenda
import { api } from "../../data/api.js";
import { legivel } from "../../domain/texto.js";
import { CATALOGO } from "../../data/catalogo.js";
import {
  agendaPorDia, diaSP, ETAPAS, FINAIS, horaSP, LEMBRETE_PADRAO, LEMBRETES, montarQuadro, normalizarAtividade, resumoFunil, rotuloEtapa,
  rotuloTipoAtividade, SITUACAO_ATIVIDADE, situacaoAtividade, TIPOS_ATIVIDADE,
} from "../../domain/funil.js";
import { linhaHistorico } from "../../domain/historico.js";
import { formatBRL, formatDate } from "../../domain/format.js";
import { formularioRegistro } from "../componentes.js";
import { clear, errorNotice, field, h, panel, stamp, stat } from "../dom.js";
import { icone } from "../icones.js";
import { comemorar } from "../movimento.js";
import { voltarFecha } from "../voltar.js";

const VENDAS = CATALOGO.find((s) => s.id === "vendas");
const TIPO = (t) => VENDAS.registros.find((r) => r.tipo === t);
const brl = (v) => formatBRL(String(Number(v ?? 0).toFixed(2)));
const hojeSP = () => diaSP(new Date().toISOString());
const dataBR = (iso) => diaSP(iso).split("-").reverse().join("/");
const numeroBR = (v) => String(v ?? "").trim().replace(/\s|R\$/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
// "hoje às 15:00", "amanhã às 10:00", "02/01 às 09:00"
const quando = (iso) => { const dia = diaSP(iso), so = dia.split("-"); return `${dia === hojeSP() ? "hoje" : dia === diaSP(new Date(Date.now() + 86_400_000).toISOString()) ? "amanhã" : `${so[2]}/${so[1]}`} às ${horaSP(iso)}`; };
const consulta = () => new URLSearchParams(location.hash.split("?")[1] ?? "");
const OPCOES = (tipo, campo) => TIPO(tipo).campos.find((c) => c.id === campo)?.opcoes ?? [];
const sel = (id, opcoes, vazio = null) => h("select", { class: "select", id }, vazio ? h("option", { value: "" }, vazio) : null, opcoes.map(([v, t]) => h("option", { value: v ?? "sem" }, t)));
const inp = (id, attrs = {}) => h("input", { class: "input", id, type: "text", autocomplete: "off", ...attrs });
const erroLista = (alvo, erros) => alvo.append(h("ul", { class: "list-plain" }, erros.map((x) => h("li", { class: "field-error" }, x))));

/** Formulario de atividade (criar). aoSalvar(atividade). `fixo`: {registro_id?, cliente_id?} ja escolhidos. */
export function formularioAtividade({ fixo = {}, pessoas = [], registros = [], eu = null, aoSalvar }) {
  const amanha = diaSP(new Date(Date.now() + 86_400_000).toISOString());
  const c = {
    tipo: sel("at-tipo", TIPOS_ATIVIDADE),
    titulo: inp("at-titulo", { placeholder: "ex.: Ligar para confirmar a visita técnica" }),
    data: inp("at-data", { type: "date", value: amanha }),
    hora: inp("at-hora", { type: "time", value: "09:00" }),
    lembrete: sel("at-lembrete", LEMBRETES),
    responsavel: sel("at-resp", pessoas.map((p) => [p.user_id, p.nome])),
    registro: fixo.registro_id ? null : sel("at-registro", registros.filter((r) => !(FINAIS[r.tipo] ?? []).includes(r.estado)).map((r) => [r.id, `${r.tipo === "lead" ? "Lead" : "Negócio"}: ${r.titulo}`]), "Sem lead ou negócio"),
    observacao: h("textarea", { class: "input", id: "at-obs", rows: 2 }),
  };
  c.lembrete.value = String(LEMBRETE_PADRAO);
  if (eu?.user_id && pessoas.some((p) => p.user_id === eu.user_id)) c.responsavel.value = eu.user_id;
  const erro = h("div", { role: "alert" });
  const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Agendar atividade");
  const form = h("form", { class: "stack-s", novalidate: true },
    h("div", { class: "form-grid" },
      field("at-tipo", "Tipo", c.tipo), field("at-titulo", "O que fazer *", c.titulo), field("at-data", "Dia *", c.data), field("at-hora", "Hora", c.hora),
      field("at-lembrete", "Lembrete", c.lembrete, "Vira tarefa em Hoje e aviso no navegador."), pessoas.length ? field("at-resp", "Quem faz", c.responsavel) : null,
      c.registro ? field("at-registro", "Ligada a", c.registro) : null),
    field("at-obs", "Observações", c.observacao), h("div", { class: "row" }, botao), erro);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    clear(erro);
    const entrada = {
      tipo: c.tipo.value, titulo: c.titulo.value, data: c.data.value, hora: c.hora.value, lembrete_min: c.lembrete.value === "sem" ? null : c.lembrete.value,
      observacao: c.observacao.value, ...(pessoas.length ? { responsavel: c.responsavel.value } : {}),
      ...fixo, ...(c.registro && c.registro.value ? { registro_id: c.registro.value } : {}),
    };
    const { erros } = normalizarAtividade(entrada);
    if (erros.length) return erroLista(erro, erros);
    botao.disabled = true;
    try { aoSalvar(await api.funilCriarAtividade(entrada)); } catch (e) { erro.append(errorNotice(e.message)); } finally { botao.disabled = false; }
  });
  return form;
}

/** Linha de uma atividade com as acoes (Feita, Reagendar, Cancelar). */
function linhaAtividade(a, { pessoas = [], nomeAlvo = "", aoMudar, agora = Date.now() }) {
  const sit = situacaoAtividade(a, agora);
  const [rot, tom] = SITUACAO_ATIVIDADE[sit];
  const quem = pessoas.find((p) => p.user_id === a.responsavel)?.nome;
  const area = h("div");
  const acoes = h("div", { class: "row funil-acoes" });
  if (a.estado === "agendada") {
    const feita = h("button", { class: "btn btn-ghost", type: "button" }, "Feita");
    feita.addEventListener("click", () => {
      const res = h("textarea", { class: "input", id: `res-${a.id}`, rows: 2, placeholder: "Como foi? (opcional)" });
      const ok = h("button", { class: "btn btn-primary", type: "button" }, "Confirmar");
      ok.addEventListener("click", async () => { ok.disabled = true; try { await api.funilAlterarAtividade(a.id, { acao: "feita", resultado: res.value }); aoMudar(); } catch (e) { area.append(errorNotice(e.message)); ok.disabled = false; } });
      clear(area).append(field(`res-${a.id}`, "Resultado", res), h("div", { class: "row" }, ok));
    });
    const reag = h("button", { class: "btn btn-ghost", type: "button" }, "Reagendar");
    reag.addEventListener("click", () => {
      const d = inp(`rd-${a.id}`, { type: "date", value: diaSP(a.quando) }), hr = inp(`rh-${a.id}`, { type: "time", value: horaSP(a.quando) });
      const ok = h("button", { class: "btn btn-primary", type: "button" }, "Salvar");
      ok.addEventListener("click", async () => { ok.disabled = true; try { await api.funilAlterarAtividade(a.id, { data: d.value, hora: hr.value }); aoMudar(); } catch (e) { area.append(errorNotice(e.message)); ok.disabled = false; } });
      clear(area).append(h("div", { class: "form-grid" }, field(`rd-${a.id}`, "Novo dia", d), field(`rh-${a.id}`, "Hora", hr)), h("div", { class: "row" }, ok));
    });
    const canc = h("button", { class: "btn btn-ghost", type: "button" }, "Cancelar");
    canc.addEventListener("click", async () => { canc.disabled = true; try { await api.funilAlterarAtividade(a.id, { acao: "cancelar" }); aoMudar(); } catch (e) { area.append(errorNotice(e.message)); canc.disabled = false; } });
    acoes.append(feita, reag, canc);
  }
  return h("li", { class: "panel panel-tight funil-atividade" },
    h("div", { class: "row funil-linha" }, stamp(rot, tom), h("strong", null, a.titulo)),
    h("p", { class: "field-hint" }, `${rotuloTipoAtividade(a.tipo)} · ${dataBR(a.quando)} às ${horaSP(a.quando)}${quem ? ` · ${quem}` : ""}${nomeAlvo ? ` · ${nomeAlvo}` : ""}${a.lembrete_min != null && a.estado === "agendada" ? " · com lembrete" : ""}`),
    a.resultado ? h("p", { class: "field-hint" }, `Resultado: ${a.resultado}`) : null,
    acoes, area);
}

export async function telaFunil(root, eu = null, signal = null) {
  const abaInicial = ["leads", "agenda"].includes(consulta().get("aba")) ? consulta().get("aba") : "negocios";
  let d = await api.funil();
  const corpo = h("div", { class: "stack" });
  const topo = h("div", { class: "funil-topo" });
  const recado = h("div", { role: "status" });
  // a ficha e os formularios abrem ao lado (no celular, na tela toda)
  const gaveta = h("aside", { class: "funil-gaveta", "aria-label": "Ficha", hidden: true, dataset: { calma: "nao" } });
  let aba = abaInicial, etapaMovel = {}, arrastando = null, chegou = "", voltarPara = null;

  const recarregar = async () => { d = await api.funil(); desenhar(); };
  const fecharGaveta = () => { if (gaveta.hidden) return; clear(gaveta); gaveta.hidden = true; gaveta.dataset.ficha = ""; voltarPara?.isConnected && voltarPara.focus?.(); };
  const abrirGaveta = (titulo, sub, ...conteudo) => {
    if (gaveta.hidden) voltarPara = document.activeElement;
    clear(gaveta).append(panel({ title: titulo, subtitle: sub, actions: h("button", { class: "as-botao funil-fechar", type: "button", "aria-label": "Fechar", title: "Fechar (Esc)", onclick: fecharGaveta }, icone("fechar")) }, ...conteudo));
    gaveta.hidden = false;
    gaveta.scrollTop = 0;
    gaveta.dataset.ficha = "";
    gaveta.querySelector(".funil-fechar").focus({ preventScroll: true }); // Esc fecha sem precisar clicar nela antes
  };
  gaveta.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); fecharGaveta(); } });
  voltarFecha(gaveta, () => !gaveta.hidden, fecharGaveta, signal);

  // ------------------------------------------------ adicionar lead e negocio (o essencial; o resto na ficha)
  function novoLead() {
    const c = {
      nome: inp("ld-nome", { placeholder: "Nome de quem chegou" }), telefone: inp("ld-tel", { inputmode: "tel", placeholder: "(47) 99999-9999" }),
      origem: sel("ld-origem", OPCOES("lead", "origem").map((o) => [o, legivel(o)]), "Como chegou?"), imovel: sel("ld-imovel", OPCOES("lead", "tipo_imovel").map((o) => [o, legivel(o)]), "Tipo de imóvel"),
      email: inp("ld-email", { type: "email" }), cidade: inp("ld-cidade"), interesse: h("textarea", { class: "input", id: "ld-int", rows: 2 }),
    };
    const erro = h("div", { role: "alert" });
    const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Adicionar lead");
    const form = h("form", { class: "stack-s", novalidate: true },
      h("div", { class: "form-grid" }, field("ld-nome", "Nome *", c.nome), field("ld-tel", "Telefone / WhatsApp *", c.telefone), field("ld-origem", "Origem *", c.origem), field("ld-imovel", "Imóvel *", c.imovel)),
      h("details", null, h("summary", null, "Mais dados (e-mail, cidade, interesse)"), h("div", { class: "form-grid" }, field("ld-email", "E-mail", c.email), field("ld-cidade", "Cidade", c.cidade)), field("ld-int", "Interesse", c.interesse)),
      h("div", { class: "row" }, botao), erro);
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      clear(erro);
      const faltas = [];
      if (c.nome.value.trim().length < 2) faltas.push("Informe o nome.");
      if (c.telefone.value.replace(/\D/g, "").length < 8) faltas.push("Informe o telefone (com DDD).");
      if (!c.origem.value) faltas.push("Escolha a origem.");
      if (!c.imovel.value) faltas.push("Escolha o tipo de imóvel.");
      if (faltas.length) return erroLista(erro, faltas);
      const dados = { nome_contato: c.nome.value.trim(), telefone: c.telefone.value.trim(), origem: c.origem.value, tipo_imovel: c.imovel.value };
      if (c.email.value.trim()) dados.email = c.email.value.trim();
      if (c.cidade.value.trim()) dados.cidade = c.cidade.value.trim();
      if (c.interesse.value.trim()) dados.interesse = c.interesse.value.trim();
      botao.disabled = true;
      try { await api.criarRegistro({ setor: "vendas", tipo: "lead", titulo: dados.nome_contato, dados }); fecharGaveta(); aba = "leads"; await recarregar(); } catch (e) { erro.append(errorNotice(e.message)); } finally { botao.disabled = false; }
    });
    abrirGaveta("Novo lead", "Quem chegou e ainda não foi qualificado. A cadência cria a tarefa de responder em até 1 hora.", form);
    c.nome.focus?.();
  }

  async function novoNegocio(prefill = {}) {
    const clientes = await api.clientes().then((x) => x.clientes).catch(() => []);
    const c = {
      cliente: inp("ng-cliente", { list: "ng-clientes", placeholder: "Nome do cliente", value: prefill.cliente ?? "" }),
      imovel: sel("ng-imovel", OPCOES("oportunidade", "tipo_imovel").map((o) => [o, legivel(o)]), "Tipo de imóvel"), fase: sel("ng-fase", OPCOES("oportunidade", "fase_obra").map((o) => [o, legivel(o)]), "Fase da obra"),
      valor: inp("ng-valor", { inputmode: "decimal", placeholder: "150.000,00" }), passo: inp("ng-passo", { placeholder: "ex.: Visita técnica na obra" }),
      data: inp("ng-data", { type: "date", value: diaSP(new Date(Date.now() + 2 * 86_400_000).toISOString()) }), parceiro: inp("ng-parceiro", { placeholder: "Arquiteto ou designer que indicou", value: prefill.parceiro ?? "" }),
    };
    if (prefill.tipo_imovel) c.imovel.value = prefill.tipo_imovel;
    const agendar = h("input", { type: "checkbox", id: "ng-agendar", checked: true });
    const erro = h("div", { role: "alert" });
    const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Adicionar negócio");
    const form = h("form", { class: "stack-s", novalidate: true },
      h("datalist", { id: "ng-clientes" }, clientes.map((x) => h("option", { value: x.nome }))),
      h("div", { class: "form-grid" }, field("ng-cliente", "Cliente *", c.cliente, "Escolha da lista para ligar à ficha do cliente."), field("ng-imovel", "Imóvel *", c.imovel), field("ng-fase", "Fase da obra *", c.fase),
        field("ng-valor", "Valor estimado (R$) *", c.valor), field("ng-passo", "Próximo passo *", c.passo), field("ng-data", "Data do próximo passo *", c.data), field("ng-parceiro", "Parceiro indicador", c.parceiro)),
      h("label", { class: "row field-hint", for: "ng-agendar" }, agendar, "Colocar o próximo passo na agenda (com lembrete)"),
      h("div", { class: "row" }, botao), erro);
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      clear(erro);
      const valor = numeroBR(c.valor.value);
      const faltas = [];
      if (c.cliente.value.trim().length < 2) faltas.push("Informe o cliente.");
      if (!c.imovel.value) faltas.push("Escolha o tipo de imóvel.");
      if (!c.fase.value) faltas.push("Escolha a fase da obra.");
      if (!/^\d{1,13}(\.\d{1,2})?$/.test(valor) || !(Number(valor) > 0)) faltas.push("Informe o valor estimado em reais.");
      if (c.passo.value.trim().length < 2) faltas.push("Diga o próximo passo.");
      if (!c.data.value) faltas.push("Informe a data do próximo passo.");
      if (faltas.length) return erroLista(erro, faltas);
      const cli = clientes.find((x) => x.nome === c.cliente.value.trim());
      const dados = { cliente_nome: c.cliente.value.trim(), tipo_imovel: c.imovel.value, fase_obra: c.fase.value, valor_estimado: valor, proximo_passo: c.passo.value.trim(), data_proximo_passo: c.data.value };
      if (cli) dados.cliente_ref = cli.codigo;
      if (c.parceiro.value.trim()) dados.parceiro_indicador = c.parceiro.value.trim();
      botao.disabled = true;
      try {
        const r = await api.criarRegistro({ setor: "vendas", tipo: "oportunidade", titulo: `Projeto ${dados.cliente_nome}`.slice(0, 200), valor, dados });
        if (agendar.checked) await api.funilCriarAtividade({ tipo: "follow_up", titulo: dados.proximo_passo, data: dados.data_proximo_passo, hora: "09:00", registro_id: r.id, ...(cli ? { cliente_id: cli.id } : {}) }).catch(() => null);
        fecharGaveta(); aba = "negocios"; await recarregar();
      } catch (e) { erro.append(errorNotice(e.message)); } finally { botao.disabled = false; }
    });
    abrirGaveta("Novo negócio", "Projeto em negociação com cliente qualificado: da visita ao ganho.", form);
    c.cliente.focus?.();
  }

  function novaAtividade(fixo = {}) {
    abrirGaveta("Nova atividade", "Ligação, visita, reunião ou follow-up, com lembrete.",
      formularioAtividade({ fixo, pessoas: d.pessoas, registros: d.registros, eu, aoSalvar: async () => { fecharGaveta(); await recarregar(); } }));
  }

  // ------------------------------------------------ mover de etapa (pede o que a etapa final exige)
  async function mover(r, estado, area, desfazer = () => {}) {
    clear(area);
    const extra = {};
    if (r.tipo === "oportunidade" && estado === "ganha") extra.data_ganho = hojeSP();
    const motivo = r.tipo === "oportunidade" && estado === "perdida" ? "motivo_perda" : r.tipo === "lead" && estado === "desqualificado" ? "motivo_desqualificacao" : null;
    // sair de etapa final (ganha, perdida, convertido, desqualificado): so a direcao, com o motivo (fica no historico)
    const reabrindo = (FINAIS[r.tipo] ?? []).includes(r.estado);
    let porque = null;
    const salvar = async () => {
      // o cartao ja muda de coluna; se o servidor recusar, ele volta e a tela diz por que
      const antes = r.estado, daFicha = gaveta.contains(area);
      r.estado = estado; chegou = r.id;
      clear(recado); desenhar();
      try {
        await api.alterarRegistro(r.id, { setor: "vendas", estado, ...(Object.keys(extra).length ? { dados: extra } : {}), ...(reabrindo ? { motivo: porque } : {}) });
      } catch (e) {
        r.estado = antes; desenhar(); desfazer();
        const onde = gaveta.contains(area) ? clear(area) : recado; // no celular a ficha cobre o quadro: o erro aparece nela
        onde.append(errorNotice(`${r.titulo} continua em ${rotuloEtapa(r.tipo, antes)}: ${e.message}`));
        return onde.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      }
      // gravado. Daqui em diante, internet que cair na recarga do quadro nao desmente a mudanca
      if (r.tipo === "oportunidade" && estado === "ganha") comemorar("Negócio ganho", Number(r.valor ?? r.dados?.valor_estimado), brl);
      if (daFicha) fecharGaveta(); // quem arrastou pode estar escrevendo ao lado: o que esta aberto fica
      await recarregar().catch(() => {});
      if (gaveta.dataset.ficha === r.id) return void abrirFicha(d.registros.find((x) => x.id === r.id) ?? r);
      if (r.tipo === "lead" && estado === "convertido" && gaveta.hidden) return novoNegocio({ cliente: r.dados?.nome_contato, tipo_imovel: r.dados?.tipo_imovel, parceiro: r.dados?.parceiro_indicador });
    };
    if (reabrindo) {
      const m2 = motivo ? sel(`mv2-${r.id}`, OPCOES(r.tipo, motivo).map((o) => [o, legivel(o)]), "Qual o motivo?") : null;
      const t = h("input", { class: "input", id: `rb-${r.id}`, maxlength: "500", placeholder: "Ex.: cliente voltou a negociar" });
      const ok = h("button", { class: "btn btn-primary", type: "button" }, "Reabrir");
      ok.addEventListener("click", () => {
        if ([...t.value.trim()].length < 5) return area.append(errorNotice("Explique o motivo da reabertura."));
        porque = t.value.trim();
        if (motivo && !m2.value) return area.append(errorNotice("Escolha o motivo."));
        if (motivo) extra[motivo] = m2.value;
        salvar();
      });
      return area.append(field(t.id, `Por que reabrir? (sai de "${rotuloEtapa(r.tipo, r.estado)}")`, t), m2 ? field(m2.id, "Motivo", m2) : "", h("div", { class: "row" }, ok));
    }
    if (!motivo) return salvar();
    const m = sel(`mv-${r.id}`, OPCOES(r.tipo, motivo).map((o) => [o, legivel(o)]), "Qual o motivo?");
    const ok = h("button", { class: "btn btn-primary", type: "button" }, "Confirmar");
    ok.addEventListener("click", () => { if (!m.value) return area.append(errorNotice("Escolha o motivo.")); extra[motivo] = m.value; salvar(); });
    area.append(field(`mv-${r.id}`, "Motivo", m), h("div", { class: "row" }, ok));
    m.focus?.();
  }
  const seletorEtapa = (r, area) => {
    if ((FINAIS[r.tipo] ?? []).includes(r.estado) && eu?.papel !== "direcao") return h("span", { class: "field-hint" }, "Etapa final: só a direção reabre.");
    const s = h("select", { class: "select select-mini", "aria-label": `Mover ${r.titulo} de etapa` }, h("option", { value: "" }, "Mover para…"),
      (ETAPAS[r.tipo] ?? []).filter(([k]) => k !== r.estado).map(([k, t]) => h("option", { value: k }, t)));
    s.addEventListener("change", () => { if (s.value) mover(r, s.value, area, () => { s.value = ""; }); });
    return s;
  };

  // ------------------------------------------------ ficha do lead/negocio
  async function abrirFicha(r) {
    const tipoDef = TIPO(r.tipo);
    const area = h("div");
    const lista = h("ul", { class: "list-plain stack-s" }, h("li", { class: "muted" }, "Carregando atividades…"));
    const hist = h("div", { "aria-live": "polite" }, h("p", { class: "muted" }, "Carregando o histórico…"));
    const editar = h("button", { class: "btn btn-ghost", type: "button" }, "Editar todos os dados");
    editar.addEventListener("click", () => clear(area).append(formularioRegistro(VENDAS, tipoDef, r, async () => { fecharGaveta(); await recarregar(); })));
    const nova = h("button", { class: "btn btn-primary", type: "button" }, "+ Atividade");
    const novaArea = h("div");
    nova.addEventListener("click", () => clear(novaArea).append(formularioAtividade({ fixo: { registro_id: r.id }, pessoas: d.pessoas, eu, aoSalvar: async () => { await recarregar(); abrirFicha(r); } })));
    const dd = r.dados ?? {};
    const pares = r.tipo === "lead"
      ? [["Telefone", dd.telefone], ["E-mail", dd.email], ["Origem", legivel(dd.origem)], ["Imóvel", legivel(dd.tipo_imovel)], ["Cidade", dd.cidade], ["Interesse", dd.interesse]]
      : [["Cliente", dd.cliente_nome], ["Valor estimado", dd.valor_estimado ? brl(dd.valor_estimado) : null], ["Próximo passo", dd.proximo_passo], ["Data do passo", dd.data_proximo_passo ? formatDate(dd.data_proximo_passo) : null], ["Parceiro", dd.parceiro_indicador], ["Imóvel", legivel(dd.tipo_imovel)], ["Fase da obra", legivel(dd.fase_obra)]];
    abrirGaveta(r.titulo, `${r.tipo === "lead" ? "Lead" : "Negócio"} · ${rotuloEtapa(r.tipo, r.estado)}`,
      h("div", { class: "row funil-acoes" }, seletorEtapa(r, area), nova, editar),
      area,
      h("dl", { class: "zoho-grade" }, pares.filter(([, v]) => v).map(([k, v]) => h("div", { class: "zoho-campo" }, h("dt", null, k), h("dd", null, v)))),
      novaArea,
      h("h3", { class: "h3-like" }, "Atividades"), lista,
      h("h3", { class: "h3-like" }, "Histórico"), hist);
    gaveta.dataset.ficha = r.id;
    try {
      const { atividades, pessoas } = await api.funilAtividades({ registro: r.id });
      clear(lista).append(...(atividades.length ? atividades.map((a) => linhaAtividade(a, { pessoas, aoMudar: async () => { await recarregar(); abrirFicha(r); } }))
        : [h("li", { class: "result-empty" }, "Nenhuma atividade ainda. Use \"+ Atividade\" para agendar o próximo contato.")]));
    } catch (e) { clear(lista).append(h("li", null, errorNotice(e.message))); }
    try {
      const x = await api.registroHistorico(r.id);
      clear(hist).append(x.historico.length ? h("ul", { class: "list-plain stack-s" }, x.historico.map((y) => h("li", { class: "field-hint" }, linhaHistorico(y, Object.fromEntries(tipoDef.campos.map((c) => [c.id, c.rotulo])))))) : h("p", { class: "result-empty" }, "Sem histórico."));
    } catch (e) { clear(hist).append(errorNotice(e.message)); }
  }

  // ------------------------------------------------ quadro
  function quadro(tipo) {
    const agora = Date.now();
    const colunas = montarQuadro(d.registros, d.atividades, tipo, agora);
    const total = colunas.reduce((s, c) => s + c.cartoes.length, 0);
    if (!total) {
      return panel({ title: tipo === "lead" ? "Leads" : "Negócios" },
        h("p", { class: "result-empty" }, tipo === "lead" ? "Nenhum lead ainda. A empresa começa zerada: use \"+ Adicionar lead\" quando alguém chegar." : "Nenhum negócio ainda. A empresa começa zerada: use \"+ Adicionar negócio\" para o primeiro projeto em conversa."),
        h("div", { class: "row" }, h("button", { class: "btn btn-primary", type: "button", onclick: () => (tipo === "lead" ? novoLead() : novoNegocio()) }, tipo === "lead" ? "+ Adicionar lead" : "+ Adicionar negócio")));
    }
    const escolhida = etapaMovel[tipo] ?? colunas.find((c) => !c.final && c.cartoes.length)?.estado ?? colunas[0].estado;
    const chips = h("div", { class: "funil-etapas", role: "tablist", "aria-label": "Etapas" });
    const cols = colunas.map((col) => {
      const lista = col.cartoes.map((k) => {
        const r = k.registro;
        const area = h("div");
        const abrir = h("button", { class: "funil-titulo", type: "button" }, r.titulo);
        abrir.addEventListener("click", () => abrirFicha(r));
        // o proximo passo: so o que foge do normal (atrasada, hoje) ganha selo
        const prox = k.proxima
          ? h("p", { class: "funil-passo" }, h("span", null, k.proxima.titulo), h("small", null, k.situacao === "proxima" ? null : stamp(SITUACAO_ATIVIDADE[k.situacao][0], SITUACAO_ATIVIDADE[k.situacao][1]), quando(k.proxima.quando)))
          : col.final ? null : h("p", { class: "funil-passo funil-sem" }, "Sem próxima atividade");
        const mais = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "+ Atividade");
        mais.addEventListener("click", () => novaAtividade({ registro_id: r.id }));
        const solta = !col.final || eu?.papel === "direcao";
        const cartao = h("li", { class: `funil-cartao${r.id === chegou ? " chegou" : ""}`, draggable: solta ? "true" : null }, abrir,
          k.valor !== null ? h("p", { class: "funil-valor" }, brl(k.valor)) : null,
          tipo === "lead" && r.dados?.origem ? h("p", { class: "field-hint" }, legivel(r.dados.origem)) : null,
          prox, col.final ? null : h("div", { class: "funil-rodape" }, seletorEtapa(r, area), mais), area);
        cartao.addEventListener("click", (e) => { if (!e.target.closest("button, select, input, label, a")) abrirFicha(r); });
        cartao.addEventListener("dragstart", (e) => {
          arrastando = { r, area, de: col.estado };
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", r.titulo);
          setTimeout(() => { cartao.classList.add("indo"); cartao.closest(".funil-quadro")?.classList.add("arrastando"); });
        });
        cartao.addEventListener("dragend", () => { arrastando = null; cartao.classList.remove("indo"); root.querySelectorAll(".arrastando, .recebe").forEach((x) => x.classList.remove("arrastando", "recebe")); });
        return cartao;
      });
      const chip = h("button", { class: "funil-chip", type: "button", role: "tab", "aria-selected": String(col.estado === escolhida) }, `${col.rotulo} (${col.cartoes.length})`);
      chip.addEventListener("click", () => { etapaMovel[tipo] = col.estado; desenhar(); });
      chips.append(chip);
      const coluna = h("section", { class: `funil-coluna${col.estado === escolhida ? " ativa" : ""}${col.final ? " final" : ""}`, "aria-label": col.rotulo },
        h("header", { class: "funil-cab" }, h("strong", null, col.rotulo), h("span", { class: "funil-conta" }, String(col.cartoes.length)), col.total !== null ? h("span", { class: "funil-total" }, brl(col.total)) : null),
        lista.length ? h("ul", { class: "list-plain funil-lista" }, lista) : h("p", { class: "field-hint funil-vazio" }, "Vazio"));
      // soltar aqui = mover para esta etapa (as finais pedem o motivo no proprio cartao)
      coluna.addEventListener("dragover", (e) => { if (!arrastando || arrastando.de === col.estado) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; coluna.classList.add("recebe"); });
      coluna.addEventListener("dragleave", (e) => { if (!coluna.contains(e.relatedTarget)) coluna.classList.remove("recebe"); });
      coluna.addEventListener("drop", (e) => { if (!arrastando) return; e.preventDefault(); const { r, area } = arrastando; arrastando = null; mover(r, col.estado, area); });
      return coluna;
    });
    chegou = "";
    return h("div", { class: "stack-s" }, chips, h("div", { class: "funil-quadro" }, cols));
  }

  // ------------------------------------------------ agenda
  function agenda() {
    const agora = Date.now();
    const nomes = new Map(d.registros.map((r) => [r.id, r.titulo]));
    const grupos = agendaPorDia(d.atividades, agora, 30);
    const feitas = d.atividades.filter((a) => a.estado !== "agendada").slice(0, 15);
    const rotuloDia = (dia) => (dia === "atrasadas" ? "Atrasadas" : dia === hojeSP() ? "Hoje" : dia === diaSP(new Date(agora + 86_400_000).toISOString()) ? "Amanhã" : dia.split("-").reverse().join("/"));
    const aoMudar = recarregar;
    return h("div", { class: "stack" },
      panel({ title: "Agenda de atividades", subtitle: "Próximos 30 dias. O lembrete vira tarefa em Hoje e aviso no navegador.", actions: h("button", { class: "btn btn-primary", type: "button", onclick: () => novaAtividade() }, "+ Atividade") },
        grupos.length ? h("div", { class: "stack" }, grupos.map((g) => h("div", { class: "stack-s" }, h("h3", { class: "h3-like" }, `${rotuloDia(g.dia)} (${g.itens.length})`),
          h("ul", { class: "list-plain stack-s" }, g.itens.map((a) => linhaAtividade(a, { pessoas: d.pessoas, nomeAlvo: nomes.get(a.registro_id) ?? "", aoMudar, agora }))))))
          : h("p", { class: "result-empty" }, "Nenhuma atividade agendada. Use \"+ Atividade\" para marcar uma ligação, visita ou follow-up.")),
      feitas.length ? panel({ title: "Feitas e canceladas (últimos 30 dias)" }, h("ul", { class: "list-plain stack-s" }, feitas.map((a) => linhaAtividade(a, { pessoas: d.pessoas, nomeAlvo: nomes.get(a.registro_id) ?? "", aoMudar, agora })))) : null);
  }

  function desenhar() {
    const r = resumoFunil(d.registros, d.atividades);
    const rolado = corpo.querySelector(".funil-quadro")?.scrollLeft ?? 0;
    clear(topo).append(h("div", { class: "barra-lista" },
      h("div", { class: "segmented", role: "tablist", "aria-label": "Visões do funil comercial" }, [["negocios", "Negócios"], ["leads", "Leads"], ["agenda", "Agenda"]].map(([k, t]) => {
        const b = h("button", { class: "btn", type: "button", role: "tab", "aria-selected": String(k === aba) }, t);
        b.addEventListener("click", () => { aba = k; history.replaceState(null, "", k === "negocios" ? "#/funil" : `#/funil?aba=${k}`); desenhar(); });
        return b;
      })),
      h("div", { class: "row funil-acoes" },
        h("button", { class: "btn btn-ghost", type: "button", onclick: () => novaAtividade() }, "+ Atividade"),
        h("button", { class: `btn ${aba === "leads" ? "btn-primary" : "btn-ghost"}`, type: "button", onclick: novoLead }, "+ Adicionar lead"),
        h("button", { class: `btn ${aba === "leads" ? "btn-ghost" : "btn-primary"}`, type: "button", onclick: () => novoNegocio() }, "+ Adicionar negócio"))),
    h("div", { class: "cfo-stats funil-numeros" },
      stat("Negócios abertos", String(r.negocios_abertos), r.valor_em_aberto !== null ? brl(r.valor_em_aberto) : "valor: sem dados"),
      stat("Leads abertos", String(r.leads_abertos), "a qualificar"),
      stat("Sem próxima atividade", String(r.sem_proxima), r.sem_proxima ? "agende o próximo contato" : r.negocios_abertos + r.leads_abertos ? "todos com próximo passo" : "nada em aberto"),
      stat("Atividades", `${r.hoje} hoje`, r.atrasadas ? `${r.atrasadas} atrasada(s)` : "nenhuma atrasada")));
    clear(corpo).append(aba === "agenda" ? agenda() : quadro(aba === "leads" ? "lead" : "oportunidade"));
    const novoQuadro = corpo.querySelector(".funil-quadro");
    if (novoQuadro) novoQuadro.scrollLeft = rolado;
  }

  root.append(topo, recado, corpo, gaveta);
  desenhar();
  const pedido = consulta().get("novo");
  if (pedido === "lead") novoLead();
  else if (pedido === "negocio") novoNegocio();
  else if (pedido === "atividade") novaAtividade();
}
