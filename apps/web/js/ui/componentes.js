// Componentes compartilhados das telas de setores e do Radar: alerta (com rascunhos),
// tarefa, descricao de sentinela e formulario gerado pelo catalogo.
import { api } from "../data/api.js";
import { CATALOGO } from "../data/catalogo.js";
import { FERRAMENTA } from "../data/ferramentas_ia.js";
import { numeroDigitado } from "../domain/compras.js";
import { hojeSP } from "../domain/dia.js";
import { parseMoneyInput } from "../domain/controls.js";
import { formatBRL, formatDate } from "../domain/format.js";
import { alertaDoSistema } from "../domain/sistema.js";
import { legivel, noMeio, semCodigos } from "../domain/texto.js";
import { clear, errorNotice, field, h, method, stamp } from "./dom.js";
import { frase } from "./frase.js";
import { icone } from "./icones.js";

export const SEV_TOM = { INFO: "ok", MEDIO: "neutral", ALTO: "warn", CRITICO: "risk" };
export const SEV_ROTULO = { INFO: "Info", MEDIO: "Atenção", ALTO: "Alto", CRITICO: "Crítico" };
export const setorPorId = Object.fromEntries(CATALOGO.map((s) => [s.id, s]));
// ferramentas dos diretores e regras vivas pelo nome: "Conferi: cliente_novo" -> "Conferi: cadastro de cliente novo"
const NOMES = { ...Object.fromEntries(CATALOGO.flatMap((s) => (s.sentinelas ?? []).map((x) => [x.id, x.titulo]))), ...FERRAMENTA };
export const emPalavras = (texto) => semCodigos(alertaDoSistema(texto), NOMES);
export const nomePapel = (setor, papel) => (papel === setor?.sigla ? setor.diretor.titulo : setor?.equipe.find((p) => p.papel === papel)?.nome ?? papel ?? "—");

// ---------------------------------------------------------------- alerta
function botaoGuardar(dados) {
  const b = h("button", { class: "btn btn-ghost", type: "button" }, "Levar à caixa de saída");
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { await api.mensagemCriar(dados); b.textContent = "Na caixa de saída ✓"; } catch (e) { b.disabled = false; b.textContent = e.message; }
  });
  return b;
}

function botaoCopiar(texto) {
  const b = h("button", { class: "btn btn-ghost", type: "button" }, "Copiar");
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(texto);
      b.textContent = "Copiado";
    } catch {
      b.textContent = "Não foi possível copiar";
    }
    setTimeout(() => { b.textContent = "Copiar"; }, 1800);
  });
  return b;
}

function rascunho(r, alerta) {
  const texto = r.assunto ? `${r.assunto}\n\n${r.corpo}` : r.corpo;
  const acoes = [botaoCopiar(texto)];
  if (alerta) acoes.push(botaoGuardar({ canal: r.tipo === "whatsapp" ? "whatsapp" : "email", assunto: r.assunto || null, corpo: r.corpo, setor_id: alerta.setor_id, origem: `alerta:${alerta.chave}`.slice(0, 120) }));
  if (r.tipo === "email") {
    acoes.push(h("a", { class: "btn btn-ghost", href: `mailto:?subject=${encodeURIComponent(r.assunto || "")}&body=${encodeURIComponent(r.corpo)}` }, "Abrir no e-mail"));
  }
  if (r.tipo === "whatsapp") {
    acoes.push(h("a", { class: "btn btn-ghost", href: `https://wa.me/?text=${encodeURIComponent(r.corpo)}`, target: "_blank", rel: "noopener noreferrer" }, "Abrir no WhatsApp"));
  }
  return h("details", { class: "rascunho" },
    h("summary", null, `Rascunho de ${noMeio(legivel(r.tipo))}${r.assunto ? `: ${r.assunto}` : ""}`),
    h("pre", { class: "rascunho-corpo" }, texto),
    h("div", { class: "row" }, acoes),
    h("p", { class: "field-hint" }, "Revise antes de enviar. O VEOS não envia nada sozinho."));
}

export function cartaoAlerta(a, { aoDispensar } = {}) {
  const setor = setorPorId[a.setor_id];
  const dispensar = h("button", { class: "btn btn-ghost btn-mini", type: "button", title: "Some da lista enquanto a situação continuar igual" }, "Dispensar");
  dispensar.addEventListener("click", async () => {
    dispensar.disabled = true;
    try {
      await api.dispensarAlerta(a.id);
      aoDispensar?.();
    } catch (e) {
      dispensar.disabled = false;
      dispensar.textContent = e.message;
    }
  });
  // quem avisar e de que regra veio: uteis para conferir, mas nao para decidir. Ficam atras de "De onde veio"
  const origem = [(a.notificar || []).length ? `Avisar: ${a.notificar.map((x) => setorPorId[x]?.nome ?? nomePapel(setor, x)).join(", ")}` : null, a.fonte ? `Fonte: ${a.fonte}` : null].filter(Boolean);
  return h("li", { class: `alerta alerta-${(a.severidade || "").toLowerCase()}` },
    h("div", { class: "alerta-topo" },
      stamp(SEV_ROTULO[a.severidade] || a.severidade, SEV_TOM[a.severidade]),
      setor ? h("a", { class: "alerta-setor", href: `#/setor/${setor.id}` }, setor.nome) : null,
      h("span", { class: "alerta-quando" }, a.atualizado_em ? formatDate(a.atualizado_em) : "")),
    h("p", { class: "alerta-titulo" }, emPalavras(a.titulo)),
    h("p", { class: "alerta-texto" }, emPalavras(a.mensagem)),
    (a.rascunhos || []).map((r) => rascunho(r, a)),
    h("div", { class: "row alerta-rodape" },
      a.severidade === "INFO" ? null : h("a", { class: "btn btn-mini", href: `#/ia?pedido=${encodeURIComponent(`Me ajude a resolver: ${emPalavras(a.titulo)}`)}` }, icone("ia"), "Resolver com o VEOS"),
      dispensar, origem.length ? method("De onde veio", ...origem) : null));
}

// ---------------------------------------------------------------- tarefa
export function linhaTarefa(t, { aoConcluir } = {}) {
  const setor = setorPorId[t.setor_id];
  const hoje = hojeSP();
  const atrasada = t.prazo && t.prazo < hoje;
  const quando = !t.prazo ? "sem prazo" : atrasada ? `atrasada desde ${formatDate(t.prazo)}` : t.prazo === hoje ? "para hoje" : `até ${formatDate(t.prazo)}`;
  const feita = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "Concluir");
  feita.addEventListener("click", async () => {
    feita.disabled = true;
    try {
      await api.concluirTarefa(t.id, "feita");
      aoConcluir?.();
    } catch (e) {
      feita.disabled = false;
      feita.textContent = e.message;
    }
  });
  return h("li", { class: `tarefa${atrasada ? " is-atrasada" : ""}` },
    h("div", { class: "tarefa-texto" },
      h("span", { class: "tarefa-titulo" }, emPalavras(t.titulo)),
      h("span", { class: "field-hint" }, h("span", { class: "tarefa-quando" }, quando), [setor?.nome, t.papel ? nomePapel(setor, t.papel) : null].filter(Boolean).map((x) => ` · ${x}`))),
    feita);
}

// ---------------------------------------------------------------- sentinela em portugues
const OP = { "<": "menor que", "<=": "até", ">": "maior que", ">=": "pelo menos", "==": "igual a" };
function nomeCampo(tipo, c) {
  const base = { titulo: "título", estado: "estado", responsavel: "responsável", criado_em: "data de criação", atualizado_em: "última atualização", prazo: "prazo", valor: "valor" };
  return base[c] ?? tipo?.campos.find((x) => x.id === c)?.rotulo ?? c;
}
function textoFiltros(tipo, filtros = []) {
  return filtros.map((f) => {
    const n = nomeCampo(tipo, f.campo);
    if ("igual" in f) return `${n} = ${f.igual}`;
    if ("diferente" in f) return `${n} ≠ ${f.diferente}`;
    if (f.em) return `${n} em ${f.em.join("/")}`;
    if (f.nao_em) return `${n} fora de ${f.nao_em.join("/")}`;
    return "";
  }).filter(Boolean).join(" e ");
}
export function descreverSentinela(setor, s) {
  const g = s.gatilho;
  const tipo = setor.registros.find((t) => t.tipo === g.registro);
  const nome = tipo?.nome ?? g.registro;
  const filtros = textoFiltros(tipo, g.filtros);
  const onde = filtros ? ` (${filtros})` : "";
  switch (g.tipo) {
    case "contagem": return `Quando a quantidade de ${nome}${onde} nos últimos ${g.janela_dias} dias for ${OP[g.operador]} ${g.valor}.`;
    case "soma": return `Quando a soma de ${nomeCampo(tipo, g.campo)} em ${nome}${onde} nos últimos ${g.janela_dias} dias for ${OP[g.operador]} ${formatBRL(String(g.valor))}.`;
    case "parado": return `Para cada ${nome}${onde} sem atualização há mais de ${g.dias} dias.`;
    case "vencido": return `Para cada ${nome}${onde} com ${nomeCampo(tipo, g.campo)} vencido${g.antecedencia_dias ? ` ou vencendo em até ${g.antecedencia_dias} dias` : ""}.`;
    case "faltando": return `Para cada ${nome}${onde} sem ${nomeCampo(tipo, g.campo)}.`;
  }
  return "";
}

// ---------------------------------------------------------------- formulario de registro
function controle(c, valor, id) {
  const v = valor ?? "";
  if (c.tipo === "opcao") return h("select", { class: "select", id }, h("option", { value: "" }, "—"), c.opcoes.map((o) => h("option", { value: o, selected: o === v }, legivel(o))));
  if (c.tipo === "sim_nao") return h("select", { class: "select", id }, h("option", { value: "" }, "—"), h("option", { value: "true", selected: v === true }, "Sim"), h("option", { value: "false", selected: v === false }, "Não"));
  if (c.tipo === "texto_longo") return h("textarea", { class: "input", id, rows: "3" }, String(v));
  if (c.tipo === "data") return h("input", { class: "input", id, type: "date", value: v });
  if (c.tipo === "dinheiro") return h("input", { class: "input num", id, type: "text", inputmode: "decimal", value: v ? formatBRL(String(v)).replace("R$ ", "") : "" });
  // o campo type="number" do navegador le "500.000" como 500 e muda sozinho com a roda do mouse: aqui e texto. Quem pode ser negativo (margem) fica com o teclado inteiro
  if (c.tipo === "numero") return h("input", { class: "input num", id, type: "text", inputmode: c.min >= 0 ? (c.inteiro ? "numeric" : "decimal") : null, autocomplete: "off", value: String(v).replace(".", ",") });
  const tipos = { email: "email", telefone: "tel" };
  return tipos[c.tipo] ? h("input", { class: "input", id, type: tipos[c.tipo], value: String(v), autocomplete: "off" }) : frase({ id, value: v });
}

function lerControle(c, el, problemas) {
  const bruto = (el.value ?? "").trim();
  if (!bruto) return "";
  if (c.tipo === "sim_nao") return bruto === "true";
  if (c.tipo === "numero") {
    const n = Number(numeroDigitado(bruto));
    if (!Number.isFinite(n)) problemas.push(`${c.rotulo}: número`);
    else if (c.inteiro && !Number.isInteger(n)) problemas.push(`${c.rotulo}: número inteiro`);
    else if ((typeof c.min === "number" && n < c.min) || (typeof c.max === "number" && n > c.max)) problemas.push(`${c.rotulo}: ${typeof c.min === "number" && typeof c.max === "number" ? `de ${c.min} a ${c.max}` : typeof c.min === "number" ? `no mínimo ${c.min}` : `no máximo ${c.max}`}`);
    return String(n);
  }
  if (c.tipo === "dinheiro") {
    const d = parseMoneyInput(bruto);
    if (d === null) problemas.push(`${c.rotulo}: valor em reais (ex.: 12.500,00)`);
    return d;
  }
  return bruto;
}

/** Formulario de criacao/edicao de registro gerado pelo catalogo. */
export function formularioRegistro(setor, tipo, existente, aoSalvar, prefill = null) {
  const pre = `f-${tipo.tipo}`;
  const base = existente ?? prefill; // prefill: criacao ja preenchida (ex.: oportunidade aberta da ficha do cliente)
  const campos = [
    { id: "titulo", rotulo: "Título", tipo: "texto", obrigatorio: true, base: true },
    ...tipo.campos,
  ];
  const estado = h("select", { class: "select", id: `${pre}-estado` }, tipo.estados.map((e) => h("option", { value: e, selected: e === (base?.estado ?? tipo.estado_inicial) }, legivel(e))));
  const papeis = [...setor.equipe.map((p) => [p.papel, p.nome]), [setor.sigla, setor.diretor.titulo]];
  const resp = h("select", { class: "select", id: `${pre}-resp` }, papeis.map(([p, n]) => h("option", { value: p, selected: p === (base?.responsavel ?? tipo.responsavel) }, n)));
  const prazo = h("input", { class: "input", id: `${pre}-prazo`, type: "date", value: base?.prazo ?? "" });
  const valor = h("input", { class: "input num", id: `${pre}-valor`, type: "text", inputmode: "decimal", value: base?.valor ? formatBRL(base.valor).replace("R$ ", "") : "" });
  const controles = campos.map((c) => [c, controle(c, c.base ? base?.titulo : base?.dados?.[c.id], `${pre}-${c.id}`)]);
  // campo derivado (ex.: classificacao NPS pela nota): o servidor calcula; no formulario, so leitura
  for (const [c, el] of controles) if (tipo.derivados?.[c.id]) el.disabled = true;
  // registro em estado final: so a direcao reabre ou altera, explicando o motivo (o servidor confere e guarda no historico).
  // Para os outros papeis o formulario fica so de leitura (aviso no lugar do motivo); libera quando a sessao e da direcao.
  const finalAntes = existente && (tipo.estados_finais ?? []).includes(existente.estado);
  const motivo = frase({ id: `${pre}-motivo`, maxlength: "500", placeholder: "Por que reabre ou altera um registro em estado final?" });
  const campoMotivo = finalAntes ? h("div", { hidden: true }, field(motivo.id, `Motivo para reabrir ou alterar (estava "${legivel(existente.estado)}")`, motivo)) : "";
  const avisoFinal = finalAntes ? h("p", { class: "muted" }, `Estado final ("${legivel(existente.estado)}"): só a direção reabre ou altera este registro. Você pode completar os campos vazios.`) : "";
  const erro = h("div", { role: "alert" });
  const botao = h("button", { class: "btn btn-primary", type: "submit" }, existente ? "Salvar alterações" : `Criar ${noMeio(tipo.nome)}`);
  // ate saber o papel: campos so_direcao travados; em estado final, so os campos VAZIOS ficam abertos (completar o que
  // a regra viva pede e permitido a todos; trocar um valor ja preenchido e com a direcao, com motivo)
  const travados = controles.filter(([c]) => c.so_direcao).map(([, el]) => el);
  if (finalAntes) {
    travados.push(estado, resp, prazo, valor);
    for (const [c, el] of controles) {
      const atual = c.base ? existente.titulo : existente.dados?.[c.id];
      if (!(atual === null || atual === undefined || (typeof atual === "string" && !atual.trim()))) travados.push(el);
    }
  }
  for (const el of travados) el.disabled = true;
  if (travados.length) {
    api.me().then((m) => {
      if (m?.papel !== "direcao") return;
      for (const el of travados) el.disabled = false;
      for (const [c, el] of controles) if (tipo.derivados?.[c.id]) el.disabled = true;
      if (finalAntes) { campoMotivo.hidden = false; avisoFinal.remove(); }
    }).catch(() => {});
  }
  const form = h("form", { class: "stack-s", novalidate: true },
    h("div", { class: "form-grid" },
      // so_direcao (ex.: revisao do material da campanha): para os outros papeis o servidor ignora o valor; o rotulo avisa
      controles.map(([c, el]) => field(el.id, `${c.rotulo}${c.obrigatorio ? " *" : ""}${c.so_direcao ? " (só a direção grava)" : ""}`, el)),
      field(estado.id, "Estado", estado), field(resp.id, "Responsável", resp), field(prazo.id, "Prazo", prazo), field(valor.id, "Valor (R$)", valor), campoMotivo),
    avisoFinal, h("div", { class: "row" }, botao), erro);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(erro);
    const problemas = [];
    const dados = {};
    let titulo = "";
    for (const [c, el] of controles) {
      const v = lerControle(c, el, problemas);
      if (c.base) titulo = v;
      else dados[c.id] = v;
    }
    const valorLido = valor.value.trim() ? parseMoneyInput(valor.value) : "";
    if (valorLido === null) problemas.push("Valor: em reais (ex.: 12.500,00)");
    const reabre = finalAntes && estado.value !== existente.estado;
    if (reabre && [...motivo.value.trim()].length < 5) problemas.push("Motivo para reabrir: explique em poucas palavras");
    if (problemas.length) return erro.append(h("ul", { class: "list-plain" }, problemas.map((p) => h("li", { class: "field-error" }, p))));
    botao.disabled = true;
    try {
      // estado final: o motivo vai junto (reabrir ou alterar); o servidor recusa a alteracao sem motivo
      const comMotivo = finalAntes && motivo.value.trim();
      const corpo = { setor: setor.id, titulo, estado: estado.value, responsavel: resp.value, prazo: prazo.value, valor: valorLido, dados, ...(comMotivo ? { motivo: motivo.value.trim() } : {}) };
      const r = existente ? await api.alterarRegistro(existente.id, corpo) : await api.criarRegistro({ ...corpo, tipo: tipo.tipo });
      aoSalvar(r);
    } catch (err) {
      erro.append(errorNotice(err.message));
    } finally {
      botao.disabled = false;
    }
  });
  return form;
}
