// GESTAO INTERNA: caixa de demandas por perfil, demandas, atas, revisao semanal de metas e excecoes da direcao.
// Modulo TRANSVERSAL e INDEPENDENTE: so demandas internas (nao cria ordem de servico, atendimento nem processo financeiro/comercial).
// Regras puras em domain/demandas.js (as mesmas do servidor). Funciona no celular e no computador (mesmas classes do restante do VEOS).
import { api } from "../../data/api.js";
import { CATALOGO } from "../../data/catalogo.js";
import { DICA_EVIDENCIA, ESTADOS, FINAIS, PRIORIDADES, TIPOS, TRANSICOES } from "../../domain/demandas.js";
import { formatDate, formatDateTime } from "../../domain/format.js";
import { clear, errorNotice, h, panel, por, stamp, table } from "../dom.js";
import { frase } from "../frase.js";
import { nomeCodigo } from "../nome.js";

const SETORES = Object.fromEntries(CATALOGO.map((s) => [s.id, s.nome]));
const EXC_ROTULO = { sem_responsavel: ["Sem responsável", "risk"], bloqueada: ["Bloqueada", "warn"], vencida: ["Vencida", "risk"], triagem_parada: ["Triagem parada", "warn"] };
const botao = (t, tom = "ghost") => h("button", { class: `btn btn-${tom}`, type: "button" }, t);
const campo = (rotulo, controle) => h("label", { class: "field" }, h("span", { class: "field-label" }, rotulo), controle);
const input = (attrs = {}) => h("input", { class: "input", type: "text", autocomplete: "off", ...attrs });
const select = (opcoes, atual) => h("select", { class: "select" }, ...opcoes.map(([v, t]) => h("option", { value: v, selected: v === atual ? "selected" : null }, t)));
const optsSetor = () => Object.entries(SETORES);
const data = (v) => (v ? formatDate(String(v).slice(0, 10)) : "—");

function executar(b, saida, fn, depois) {
  b.addEventListener("click", async () => {
    b.disabled = true;
    clear(saida);
    try { await fn(); await depois(); } catch (e) { saida.append(errorNotice(e.message)); b.disabled = false; }
  });
  return b;
}

export async function telaGestao(root, eu, abaInicial = "caixa") {
  const abas = [["caixa", "Minha caixa"], ["demandas", "Demandas"], ["atas", "Atas e decisões"], ["metas", "Metas da semana"], ...(["direcao", "secretaria"].includes(eu.papel) ? [["excecoes", "Exceções"]] : [])];
  const corpo = h("div", { class: "stack" });
  let aba = abas.some(([id]) => id === abaInicial) ? abaInicial : "caixa";
  const botoes = abas.map(([id, t]) => { const b = h("button", { class: "tab", type: "button", role: "tab" }, t); b.addEventListener("click", () => { aba = id; desenhar(); }); return b; });
  root.append(h("div", { class: "tabs", role: "tablist", "aria-label": "Gestão interna" }, botoes), corpo);
  const desenhar = async () => {
    botoes.forEach((b, i) => b.setAttribute("aria-selected", String(abas[i][0] === aba)));
    clear(corpo);
    try {
      if (aba === "caixa") await caixa(corpo, eu, desenhar);
      else if (aba === "demandas") await demandas(corpo, eu, desenhar);
      else if (aba === "atas") await atas(corpo, eu, desenhar);
      else if (aba === "metas") await metas(corpo, eu, desenhar);
      else await excecoes(corpo);
    } catch (e) { corpo.append(errorNotice(e.message)); }
  };
  await desenhar();
}

// ---------------------------------------------------------------- Minha caixa (Hoje por perfil)
async function caixa(corpo, eu, recarregar) {
  const { demandas, hoje } = await api.gestaoDemandas("visao=minhas");
  const abertas = demandas.filter((d) => !FINAIS.includes(d.estado));
  const semana = new Date(Date.parse(`${hoje}T00:00:00Z`) + 7 * 864e5).toISOString().slice(0, 10);
  const grupos = [
    ["Vencidas", abertas.filter((d) => d.prazo && d.prazo < hoje)],
    ["Para esta semana", abertas.filter((d) => d.prazo && d.prazo >= hoje && d.prazo <= semana)],
    ["Bloqueadas", abertas.filter((d) => d.estado === "bloqueada")],
    ["Sem responsável no meu setor", abertas.filter((d) => !d.responsavel && d.setor_id === eu.papel)],
  ];
  corpo.append(panel({ title: "Minha caixa", subtitle: "O que é seu e o que vence logo. Mostra só o que você pode ver (suas demandas e as da sua diretoria). Nada aqui é de vendas, obra, caixa ou suporte: essas jornadas estão adiadas." },
    h("p", { class: "field-hint" }, `${abertas.length} demanda(s) aberta(s) · hoje é ${data(hoje)}.`),
    ...grupos.map(([t, xs]) => h("div", { class: "stack-s" }, h("h3", null, `${t} (${xs.length})`), xs.length ? lista(xs) : h("p", { class: "result-empty" }, "Nada aqui.")))));
}

const lista = (xs) => table({ caption: "Demandas", head: ["Título", "Tipo", "Estado", "Prazo", "Responsável"], rows: xs.map((d) => [nomeCodigo(d.titulo, d.codigo), TIPOS[d.tipo], ESTADOS[d.estado], data(d.prazo), d.responsavel_nome ?? "sem responsável"]) });

// ---------------------------------------------------------------- Demandas
async function demandas(corpo, eu, recarregar) {
  const direcao = eu.papel === "direcao";
  const visao = select([["minhas", "Minhas"], ["setor", "Da minha diretoria"], ["todas", "Todas que posso ver"]], "setor");
  const estado = select([["", "Todos os estados"], ...Object.entries(ESTADOS)], "");
  const busca = input({ placeholder: "Buscar no título" });
  const detalhe = h("div", { class: "stack" });
  const saida = h("div", { role: "status" });
  const tabela = h("div", { class: "stack-s" });
  let membros = [];

  async function carregar() {
    const q = new URLSearchParams({ visao: visao.value });
    if (estado.value) q.set("estado", estado.value);
    if (busca.value.trim()) q.set("q", busca.value.trim());
    const r = await api.gestaoDemandas(q.toString());
    membros = r.membros;
    clear(tabela).append(r.demandas.length ? table({
      caption: "Demandas", head: ["Título", "Tipo", "Diretoria", "Estado", "Prazo", "Responsável", "Alertas", ""],
      rows: r.demandas.map((d) => {
        const ver = botao("Abrir");
        ver.addEventListener("click", () => abrir(d.id));
        return [nomeCodigo(d.titulo, d.codigo), TIPOS[d.tipo], SETORES[d.setor_id] ?? d.setor_id, ESTADOS[d.estado], data(d.prazo), d.responsavel_nome ?? "sem responsável", h("span", null, ...d.excecoes.map((x) => stamp(EXC_ROTULO[x][0], EXC_ROTULO[x][1]))), ver];
      }),
    }) : h("p", { class: "result-empty" }, "Nenhuma demanda com esses filtros."));
  }

  async function abrir(id) {
    const r = await api.gestaoDemanda(id);
    const d = r.demanda;
    const proximos = (TRANSICOES[d.estado] ?? []).map((e) => [e, ESTADOS[e]]);
    const para = select(proximos, d.estado === "andamento" ? "revisao" : proximos[0]?.[0]);
    const texto = (maxlength, dica = "") => frase({ class: "input frase larga", maxlength, placeholder: dica.charAt(0).toUpperCase() + dica.slice(1) });
    const nota = texto("800"), evid = texto("1500", DICA_EVIDENCIA[d.tipo]), motivo = texto("500", "O que impede e quem desbloqueia");
    const resp = select(membros.map((m) => [m.user_id, `${m.nome} (${SETORES[m.papel] ?? m.papel})`]), d.responsavel);
    // aparece (e vai) so o que a etapa escolhida pede: validarTransicao(), em domain/demandas.js
    const pede = { atribuida: campo("Responsável", resp), bloqueada: campo("Por que parou", motivo), encerrada: campo("O que comprova", evid) }, daNota = campo("", nota);
    const ajustar = () => { for (const [etapa, c] of Object.entries(pede)) c.hidden = etapa !== para.value; daNota.firstChild.textContent = ["reaberta", "cancelada"].includes(para.value) ? "Motivo" : "Nota (opcional)"; };
    para.addEventListener("change", ajustar); ajustar();
    const so = (etapa, c) => (etapa === para.value && c.value.trim()) || undefined;
    const mover = executar(FINAIS.includes(d.estado) ? botao("Reabrir demanda", "linha") : botao("Mover demanda", "primary"), saida, () => api.gestaoTransicao(id, { para: para.value, nota: nota.value.trim() || undefined, evidencia: so("encerrada", evid), bloqueio_motivo: so("bloqueada", motivo), responsavel: so("atribuida", resp) }), async () => { await carregar(); await abrir(id); });
    const comentario = frase({ "aria-label": "Comentário", placeholder: "Comentário. Para chamar uma diretoria: @cfo, @coo, @sec…" });
    const comentar = executar(botao("Comentar"), saida, () => api.gestaoComentar(id, comentario.value), async () => abrir(id));
    clear(detalhe).append(panel({ title: d.titulo, subtitle: `${d.codigo} · ${TIPOS[d.tipo]} · ${SETORES[d.setor_id] ?? d.setor_id} · ${ESTADOS[d.estado]} · prioridade ${PRIORIDADES[d.prioridade]} · prazo ${data(d.prazo)}` },
      h("p", null, d.descricao ?? "Sem descrição."),
      h("p", { class: "field-hint" }, `Solicitante: ${d.solicitante_nome} · responsável: ${d.responsavel_nome ?? "SEM RESPONSÁVEL"}${d.criterio_de_aceite ? ` · aceite: ${d.criterio_de_aceite}` : ""}${d.bloqueio_motivo ? ` · bloqueio: ${d.bloqueio_motivo}` : ""}${d.evidencia ? ` · evidência: ${d.evidencia}` : ""}`),
      d.excecoes.length ? h("p", null, ...d.excecoes.map((x) => stamp(EXC_ROTULO[x][0], EXC_ROTULO[x][1]))) : null,
      proximos.length ? h("div", { class: "stack-s" }, h("h3", null, "Mover"), h("div", { class: "form-grid" }, campo("Para", para), Object.values(pede), daNota), mover) : null,
      r.subtarefas.length ? table({ caption: "Subtarefas", head: ["Título", "Estado", "Prazo"], rows: r.subtarefas.map((x) => [nomeCodigo(x.titulo, x.codigo), ESTADOS[x.estado], data(x.prazo)]) }) : null,
      h("details", { class: "method" }, h("summary", null, `Histórico (${r.historico.length})`), h("ul", { class: "list-plain" }, r.historico.map((x) => h("li", null, `${formatDateTime(x.em)} · ${x.nome}: ${ESTADOS[x.de_estado] ?? "—"} → ${ESTADOS[x.para_estado]}${x.nota ? ` — ${x.nota}` : ""}`)))),
      h("div", { class: "stack-s" }, h("h3", null, `Comentários (${r.comentarios.length})`), ...r.comentarios.map((x) => h("p", null, h("strong", null, `${x.nome} · ${formatDateTime(x.em)}: `), x.texto)), comentario, comentar), saida));
    detalhe.scrollIntoView?.({ behavior: "smooth" });
  }

  // abrir nova demanda
  const f = { tipo: select(Object.entries(TIPOS), "tarefa"), titulo: input({ placeholder: "Título curto" }), desc: h("textarea", { class: "input", rows: "3", maxlength: "4000", placeholder: "Descrição" }), setor: select(optsSetor(), eu.papel), prio: select(Object.entries(PRIORIDADES), "normal"), prazo: input({ type: "date" }), aceite: frase({ placeholder: "Quando está pronto" }) };
  const criar = executar(botao("Abrir demanda", "primary"), saida, () => api.gestaoCriarDemanda({ tipo: f.tipo.value, titulo: f.titulo.value, descricao: f.desc.value, setor_id: f.setor.value, prioridade: f.prio.value, prazo: f.prazo.value || null, criterio_de_aceite: f.aceite.value }), recarregar);
  const atualizar = botao("Filtrar");
  atualizar.addEventListener("click", carregar);
  corpo.append(
    panel({ title: "Demandas internas", subtitle: "Solicitação, tarefa, projeto interno, decisão e incidente do sistema: triagem, atribuição, aceite, andamento, bloqueio justificado, revisão, encerramento com evidência e reabertura." },
      h("div", { class: "row" }, campo("Ver", visao), campo("Estado", estado), campo("Busca", busca), atualizar), tabela),
    detalhe,
    panel({ title: "Abrir nova demanda" }, h("div", { class: "row" }, campo("Tipo", f.tipo), campo("Diretoria responsável", f.setor), campo("Prioridade", f.prio), campo("Prazo", f.prazo)), campo("Título", f.titulo), campo("Descrição", f.desc), campo("Aceite", f.aceite), criar, saida));
  await carregar();
  const pedido = new URLSearchParams(location.hash.split("?")[1] ?? "").get("id"); // veio da busca global
  if (pedido) await abrir(pedido).catch((e) => clear(saida).append(errorNotice(e.message)));
}

// ---------------------------------------------------------------- Atas
async function atas(corpo, eu, recarregar) {
  const { atas: lista } = await api.gestaoAtas();
  const saida = h("div", { role: "status" });
  const podeCriar = ["direcao", "secretaria"].includes(eu.papel);
  const partes = Object.entries(SETORES).map(([id, nome]) => ({ id, nome, marca: h("input", { type: "checkbox", checked: "checked" }) }));
  const f = { titulo: input({ placeholder: "Título da reunião" }), quando: input({ type: "datetime-local" }), tipo: select([["semanal", "Semanal"], ["conselho", "Conselho"], ["outra", "Outra"]], "semanal"), pauta: h("textarea", { class: "input", rows: "2", placeholder: "Pauta" }), resumo: h("textarea", { class: "input", rows: "3", placeholder: "Resumo" }), div: h("textarea", { class: "input", rows: "2", placeholder: "Divergências (opinião contrária, risco levantado)" }), res: h("textarea", { class: "input", rows: "2", placeholder: "Itens reservados ao fundador" }), acoes: h("textarea", { class: "input", rows: "4", placeholder: "Uma por linha. DECISÃO: texto  |  ou  ação | setor (ex.: financas) | AAAA-MM-DD" }) };
  const interpretar = () => f.acoes.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    if (/^decis[aã]o\s*:/i.test(l)) return { tipo: "decisao", texto: l.replace(/^decis[aã]o\s*:/i, "").trim() };
    const [texto, setor, prazo] = l.split("|").map((x) => x.trim());
    return { tipo: "acao", texto, setor_id: setor || null, prazo: prazo || null };
  });
  const gravar = executar(botao("Registrar ata (rascunho)", "primary"), saida, () => api.gestaoCriarAta({ titulo: f.titulo.value, tipo: f.tipo.value, reuniao_em: f.quando.value ? new Date(f.quando.value).toISOString() : "", participantes: partes.filter((p) => p.marca.checked).map((p) => p.id), ausentes: partes.filter((p) => !p.marca.checked).map((p) => p.id), pauta: f.pauta.value, resumo: f.resumo.value, divergencias: f.div.value, reservado_ao_fundador: f.res.value, acoes: interpretar() }), recarregar);
  por(corpo,
    panel({ title: "Atas e decisões", subtitle: "Uma ata NÃO aprova política. Decisão fica registrada; cada AÇÃO vira uma demanda rastreável quando a direção revisa a ata. Ausência de parecer é registrada, nunca vale como aprovação." },
      lista.length ? h("div", { class: "stack-s" }, ...lista.map((a) => {
        const rev = botao("Revisar e gerar demandas", "linha");
        executar(rev, saida, () => api.gestaoRevisarAta(a.id), recarregar);
        return h("details", { class: "method" }, h("summary", null, nomeCodigo(a.titulo, a.codigo), ` · ${formatDateTime(a.reuniao_em)} `, stamp(a.estado === "revisada" ? "Revisada" : "Rascunho", a.estado === "revisada" ? "ok" : "warn")),
          h("p", { class: "field-hint" }, `Presentes: ${(a.participantes ?? []).map((x) => SETORES[x] ?? x).join(", ") || "—"} · ausentes: ${(a.ausentes ?? []).map((x) => SETORES[x] ?? x).join(", ") || "—"}`),
          a.resumo ? h("p", null, a.resumo) : null, a.divergencias ? h("p", null, h("strong", null, "Divergências: "), a.divergencias) : null, a.reservado_ao_fundador ? h("p", null, h("strong", null, "Reservado ao fundador: "), a.reservado_ao_fundador) : null,
          h("ul", { class: "list-plain" }, (a.acoes ?? []).map((x) => h("li", null, `${x.tipo === "decisao" ? "Decisão" : "Ação"}: ${x.texto}${x.setor_id ? ` (${SETORES[x.setor_id] ?? x.setor_id})` : ""}${x.prazo ? ` · até ${data(x.prazo)}` : ""}${x.demanda_id ? " · já virou demanda" : ""}`))),
          eu.papel === "direcao" && a.estado !== "revisada" ? rev : null);
      })) : h("p", { class: "result-empty" }, "Nenhuma ata registrada ainda."), saida),
    podeCriar ? panel({ title: "Registrar ata" }, h("div", { class: "row" }, campo("Quando", f.quando), campo("Tipo", f.tipo)), campo("Título", f.titulo), h("div", { class: "row" }, ...partes.map((p) => h("label", { class: "row" }, p.marca, h("span", null, p.nome)))), h("p", { class: "field-hint" }, "Marcados = presentes; desmarcados = ausentes."), campo("Pauta", f.pauta), campo("Resumo", f.resumo), campo("Divergências", f.div), campo("Reservado ao fundador", f.res), campo("Decisões e ações", f.acoes), gravar, saida) : null);
}

// ---------------------------------------------------------------- Metas
async function metas(corpo, eu, recarregar) {
  const { metas: ms, hoje } = await api.gestaoMetas();
  const saida = h("div", { role: "status" });
  const ATUAL = { em_dia: ["Atualizada", "ok"], atrasada: ["Sem atualização", "warn"], sem_revisao: ["Sem revisão", "neutral"] };
  const RES = { no_alvo: ["No alvo", "ok"], atencao: ["Atenção", "warn"], abaixo: ["Abaixo", "risk"], sem_base: ["Sem base", "neutral"] };
  const TEND = { subindo: "subindo", estavel: "estável", caindo: "caindo", sem_base: "sem base (menos de 2 pontos de produção)" };
  const f = { ref: input({ placeholder: "Ex.: captacao-escritorios" }), titulo: input({ placeholder: "Título" }), setor: select(optsSetor(), eu.papel), plan: input({ placeholder: "Planejado (vazio = sem dado)" }), real: input({ placeholder: "Realizado (vazio = sem dado)" }), un: input({ placeholder: "Unidade" }), fonte: input({ placeholder: "Fonte do número (obrigatória)" }), dataRef: input({ type: "date", value: hoje }), conf: select([["alta", "Alta"], ["media", "Média"], ["baixa", "Baixa"]], "media"), exp: h("textarea", { class: "input", rows: "2", placeholder: "Explicação do desvio" }), plano: h("textarea", { class: "input", rows: "2", placeholder: "Plano de ação" }) };
  const gravar = executar(botao("Registrar revisão", "primary"), saida, () => api.gestaoRevisarMeta({ meta_ref: f.ref.value, titulo: f.titulo.value, setor_id: f.setor.value, valor_planejado: f.plan.value, valor_realizado: f.real.value, unidade: f.un.value, fonte: f.fonte.value, data_referencia: f.dataRef.value, confianca: f.conf.value, explicacao: f.exp.value, plano_de_acao: f.plano.value, proposta: true }), recarregar);
  corpo.append(
    panel({ title: "Revisão semanal das metas", subtitle: "Planejado, realizado, fonte, data de referência, confiança e plano de ação. Sem dado aparece como \"sem base\", nunca como zero. Atraso de atualização e resultado ruim são coisas diferentes. Meta PROPOSTA continua separada da vigente." },
      ms.length ? table({ caption: "Metas", head: ["Meta", "Diretoria", "Planejado", "Realizado", "Desvio", "Resultado", "Atualização", "Tendência", "Confiança", "Fonte"],
        rows: ms.map((m) => [m.ultima.titulo, SETORES[m.ultima.setor_id] ?? m.ultima.setor_id, m.ultima.valor_planejado ?? "sem dado", m.ultima.valor_realizado ?? "sem dado", m.desvio_pct === null ? "—" : `${m.desvio_pct}%`, stamp(RES[m.resultado][0], RES[m.resultado][1]), stamp(`${ATUAL[m.atualizacao][0]}${m.dias_sem_atualizar !== null ? ` (${m.dias_sem_atualizar} d)` : ""}`, ATUAL[m.atualizacao][1]), TEND[m.tendencia], m.confianca, m.ultima.fonte]),
      }) : h("p", { class: "result-empty" }, "Nenhuma meta revisada ainda. Registre a primeira revisão abaixo."), saida),
    panel({ title: "Registrar revisão" }, h("div", { class: "row" }, campo("Meta", f.ref), campo("Diretoria", f.setor), campo("Data de referência", f.dataRef), campo("Confiança", f.conf)), campo("Título", f.titulo), h("div", { class: "row" }, campo("Planejado", f.plan), campo("Realizado", f.real), campo("Unidade", f.un)), campo("Fonte", f.fonte), campo("Explicação", f.exp), campo("Plano de ação", f.plano), gravar, saida));
}

// ---------------------------------------------------------------- Exceções (direção e secretaria)
async function excecoes(corpo) {
  const x = await api.gestaoExcecoes();
  const saida = h("div", { role: "status" });
  const resumoBtn = botao("Gerar resumo do dia (só leitura)");
  resumoBtn.addEventListener("click", async () => { clear(saida); try { saida.append(h("pre", { class: "texto-pre" }, (await api.gestaoResumoDiario()).texto)); } catch (e) { saida.append(errorNotice(e.message)); } });
  const bloco = (titulo, d) => h("div", { class: "stack-s" }, h("h3", null, `${titulo} (${d.total})`), d.total ? table({ caption: titulo, head: ["Título", "Diretoria", "Estado", "Prazo"], rows: d.itens.map((i) => [nomeCodigo(i.titulo, i.codigo), SETORES[i.setor_id] ?? i.setor_id, ESTADOS[i.estado], data(i.prazo)]) }) : h("p", { class: "result-empty" }, "Nenhuma."));
  const sit = (o) => (o.situacao === "indisponível" ? "indisponível agora" : Object.entries(o).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v ?? "—"}`).join(" · "));
  corpo.append(panel({ title: "Exceções para a direção", subtitle: `Em um só lugar, sem abrir nove telas. Lido agora (${data(x.hoje)}).`, actions: resumoBtn },
    saida,
    bloco("Demandas sem responsável", x.demandas.sem_responsavel), bloco("Demandas bloqueadas", x.demandas.bloqueada), bloco("Demandas vencidas", x.demandas.vencida), bloco("Triagem parada há 2 dias ou mais", x.demandas.triagem_parada),
    h("p", null, h("strong", null, "Metas: "), x.metas.aviso, ` Sem atualização: ${x.metas.atrasadas.length} · abaixo ou em atenção: ${x.metas.abaixo_do_planejado.length}.`),
    h("p", null, h("strong", null, "Decisões pendentes na Biblioteca: "), sit(x.decisoes_pendentes)),
    h("p", null, h("strong", null, "Sincronização do Zoho: "), sit(x.sincronizacao_zoho)),
    h("p", null, h("strong", null, "Provedor de IA (24 h): "), sit(x.provedor_de_ia)),
    h("p", null, h("strong", null, "Pareceres dos diretores (24 h): "), sit(x.pareceres_24h), ` · corrigidos pelo Fernando em 7 dias: ${x.pareceres_corrigidos_7d.total ?? "indisponível"}`),
    h("details", { class: "method" }, h("summary", null, "O que ainda não tem fonte de dados"), h("ul", { class: "list-plain" }, x.sem_fonte_de_dados.map((t) => h("li", null, t))))));
}
