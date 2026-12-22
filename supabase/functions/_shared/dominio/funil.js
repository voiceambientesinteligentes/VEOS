// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/funil.js - nao editar a mao.
// FUNIL COMERCIAL PROPRIO (sem DOM; navegador e Edge Function). Leads e negocios sao os registros do Comercial
// (tipos "lead" e "oportunidade" de setores/vendas.json, com as regras vivas e cadencias que ja existem); aqui ficam
// as etapas do quadro, a agenda de atividades (ligacao, visita, follow-up...) e o lembrete de cada atividade.
//   normalizarAtividade(entrada, { parcial, agora }) -> { dados, erros }
//   situacaoAtividade(a, agora) -> "feita" | "cancelada" | "atrasada" | "hoje" | "proxima"
//   montarQuadro(registros, atividades, tipo, agora) -> colunas com cartoes e a proxima atividade de cada um
//   avisoDoLembrete(a) -> { titulo, corpo } (texto da tarefa e do aviso no navegador)

export const TIPOS_ATIVIDADE = [
  ["ligacao", "Ligação"], ["whatsapp", "WhatsApp"], ["email", "E-mail"], ["reuniao", "Reunião"],
  ["visita", "Visita técnica"], ["follow_up", "Follow-up"], ["outro", "Outro"],
];
export const LEMBRETES = [[null, "Sem lembrete"], [0, "Na hora"], [15, "15 min antes"], [30, "30 min antes"], [60, "1 hora antes"], [1440, "1 dia antes"]];
export const LEMBRETE_PADRAO = 30;

// Etapas do quadro: as mesmas do catalogo, com nomes curtos para a tela.
export const ETAPAS = {
  oportunidade: [["qualificacao", "Qualificação"], ["visita", "Visita"], ["projeto", "Projeto"], ["proposta", "Proposta"], ["negociacao", "Negociação"], ["ganha", "Ganho"], ["perdida", "Perdido"]],
  lead: [["novo", "Novo"], ["em_contato", "Em contato"], ["qualificado", "Qualificado"], ["desqualificado", "Descartado"], ["convertido", "Virou negócio"]],
};
export const FINAIS = { oportunidade: ["ganha", "perdida"], lead: ["desqualificado", "convertido"] };

export const rotuloEtapa = (tipo, estado) => (ETAPAS[tipo] ?? []).find(([k]) => k === estado)?.[1] ?? String(estado ?? "—");
export const rotuloTipoAtividade = (t) => TIPOS_ATIVIDADE.find(([k]) => k === t)?.[1] ?? String(t ?? "—");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const txt = (v, max) => { const s = String(v ?? "").trim().replace(/\s+/g, " "); return s ? s.slice(0, max) : null; };
const ms = (iso) => { const n = Date.parse(String(iso ?? "")); return Number.isFinite(n) ? n : NaN; };

/** Dia (AAAA-MM-DD) no fuso de Sao Paulo (sem horario de verao desde 2019: UTC-3). */
export const diaSP = (iso) => new Date(ms(iso) - 3 * 3600_000).toISOString().slice(0, 10);
/** Hora curta (HH:MM) no fuso de Sao Paulo. */
export const horaSP = (iso) => new Date(ms(iso) - 3 * 3600_000).toISOString().slice(11, 16);
/** "2026-12-22" + "14:30" (horario de Sao Paulo) -> ISO UTC. */
export function juntarDataHora(data, hora) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data ?? ""))) return null;
  const h = /^\d{2}:\d{2}$/.test(String(hora ?? "")) ? hora : "09:00";
  const n = Date.parse(`${data}T${h}:00-03:00`);
  return Number.isFinite(n) ? new Date(n).toISOString() : null;
}

/** Momento do lembrete (ISO) ou null quando a atividade nao tem lembrete. */
export function lembreteEm(quando, minutos) {
  if (minutos === null || minutos === undefined || minutos === "") return null;
  const t = ms(quando), m = Number(minutos);
  if (!Number.isFinite(t) || !Number.isInteger(m) || m < 0) return null;
  return new Date(t - m * 60_000).toISOString();
}

/**
 * Valida a atividade. `parcial` = alteracao (so o que veio). `agora` serve para recusar data muito antiga na criacao.
 * Campos: tipo, titulo, quando (ISO) ou data+hora, duracao_min, registro_id, cliente_id, responsavel, lembrete_min, observacao.
 */
export function normalizarAtividade(e = {}, { parcial = false, agora = Date.now() } = {}) {
  const erros = [], dados = {};
  const tem = (k) => !parcial || Object.prototype.hasOwnProperty.call(e, k);
  if (tem("tipo")) { if (!TIPOS_ATIVIDADE.some(([k]) => k === e.tipo)) erros.push("Escolha o tipo da atividade."); else dados.tipo = e.tipo; }
  if (tem("titulo")) { dados.titulo = txt(e.titulo, 200); if (!dados.titulo || dados.titulo.length < 2) erros.push("Diga o que fazer (ex.: Ligar para confirmar a visita)."); }
  const veioQuando = Object.prototype.hasOwnProperty.call(e, "quando") || Object.prototype.hasOwnProperty.call(e, "data");
  if (!parcial || veioQuando) {
    const quando = e.quando ? (Number.isFinite(ms(e.quando)) ? new Date(ms(e.quando)).toISOString() : null) : juntarDataHora(e.data, e.hora);
    if (!quando) erros.push("Informe a data (e a hora) da atividade.");
    else if (!parcial && ms(quando) < agora - 30 * 86_400_000) erros.push("A data está mais de 30 dias no passado. Para registrar algo que já aconteceu, crie e marque como feita.");
    else if (ms(quando) > agora + 2 * 365 * 86_400_000) erros.push("A data está longe demais (mais de 2 anos).");
    else dados.quando = quando;
  }
  if (tem("duracao_min") && e.duracao_min !== undefined && e.duracao_min !== null && e.duracao_min !== "") {
    const d = Number(e.duracao_min);
    if (!Number.isInteger(d) || d < 5 || d > 720) erros.push("Duração: de 5 a 720 minutos."); else dados.duracao_min = d;
  }
  for (const k of ["registro_id", "cliente_id", "responsavel"]) {
    if (!tem(k) || e[k] === undefined) continue;
    if (e[k] === null || e[k] === "") { if (parcial) dados[k] = null; continue; }
    if (!UUID_RE.test(String(e[k]))) erros.push(`Referência inválida (${k}).`); else dados[k] = String(e[k]).toLowerCase();
  }
  if (tem("lembrete_min") && e.lembrete_min !== undefined) {
    if (e.lembrete_min === null || e.lembrete_min === "" || e.lembrete_min === "sem") dados.lembrete_min = null;
    else { const m = Number(e.lembrete_min); if (!Number.isInteger(m) || m < 0 || m > 10080) erros.push("Lembrete: de 0 minuto a 7 dias antes."); else dados.lembrete_min = m; }
  } else if (!parcial) dados.lembrete_min = LEMBRETE_PADRAO;
  if (tem("observacao") && e.observacao !== undefined) dados.observacao = txt(e.observacao, 2000);
  return { dados, erros };
}

/** Situacao para a tela: feita/cancelada; ou atrasada (ja passou), hoje, proxima. */
export function situacaoAtividade(a, agora = Date.now()) {
  if (a.estado === "feita" || a.estado === "cancelada") return a.estado;
  const t = ms(a.quando);
  if (t < agora) return "atrasada";
  return diaSP(a.quando) === diaSP(new Date(agora).toISOString()) ? "hoje" : "proxima";
}
export const SITUACAO_ATIVIDADE = { atrasada: ["Atrasada", "risk"], hoje: ["Hoje", "warn"], proxima: ["Agendada", "live"], feita: ["Feita", "ok"], cancelada: ["Cancelada", "neutral"] };

/** Proxima atividade agendada (a mais cedo, inclusive atrasada) de cada registro. */
export function proximaPorRegistro(atividades = []) {
  const m = new Map();
  for (const a of atividades) {
    if (a.estado !== "agendada" || !a.registro_id) continue;
    const atual = m.get(a.registro_id);
    if (!atual || ms(a.quando) < ms(atual.quando)) m.set(a.registro_id, a);
  }
  return m;
}

/**
 * Quadro do funil: uma coluna por etapa com os cartoes (registro + proxima atividade) e o total em R$.
 * Sem registro na etapa, a coluna vem vazia (a tela mostra o convite "+ Adicionar"). Valor so soma o que foi informado.
 */
export function montarQuadro(registros = [], atividades = [], tipo = "oportunidade", agora = Date.now()) {
  const prox = proximaPorRegistro(atividades);
  const doTipo = registros.filter((r) => r.tipo === tipo);
  return (ETAPAS[tipo] ?? []).map(([estado, rotulo]) => {
    const cartoes = doTipo.filter((r) => r.estado === estado).map((r) => {
      const p = prox.get(r.id) ?? null;
      const valor = Number(r.valor ?? r.dados?.valor_estimado);
      return { registro: r, valor: Number.isFinite(valor) && valor > 0 ? valor : null, proxima: p, situacao: p ? situacaoAtividade(p, agora) : null };
    }).sort((a, b) => (a.proxima ? ms(a.proxima.quando) : Infinity) - (b.proxima ? ms(b.proxima.quando) : Infinity));
    const comValor = cartoes.filter((c) => c.valor !== null);
    return { estado, rotulo, final: (FINAIS[tipo] ?? []).includes(estado), cartoes, total: comValor.length ? comValor.reduce((s, c) => s + c.valor, 0) : null, sem_valor: cartoes.length - comValor.length };
  });
}

/** Numeros do topo: abertos, sem proxima atividade, atrasadas, valor em aberto (null quando nao ha valor informado). */
export function resumoFunil(registros = [], atividades = [], agora = Date.now()) {
  const abertos = registros.filter((r) => (r.tipo === "oportunidade" || r.tipo === "lead") && !(FINAIS[r.tipo] ?? []).includes(r.estado));
  const prox = proximaPorRegistro(atividades);
  const negocios = abertos.filter((r) => r.tipo === "oportunidade");
  const valores = negocios.map((r) => Number(r.valor ?? r.dados?.valor_estimado)).filter((v) => Number.isFinite(v) && v > 0);
  const agendadas = atividades.filter((a) => a.estado === "agendada");
  return {
    leads_abertos: abertos.filter((r) => r.tipo === "lead").length,
    negocios_abertos: negocios.length,
    valor_em_aberto: valores.length ? valores.reduce((s, v) => s + v, 0) : null,
    sem_proxima: abertos.filter((r) => !prox.has(r.id)).length,
    atrasadas: agendadas.filter((a) => situacaoAtividade(a, agora) === "atrasada").length,
    hoje: agendadas.filter((a) => situacaoAtividade(a, agora) === "hoje").length,
  };
}

/** Agenda: atividades agendadas agrupadas por dia (atrasadas primeiro), ate `dias` a frente. */
export function agendaPorDia(atividades = [], agora = Date.now(), dias = 14) {
  const limite = agora + dias * 86_400_000;
  const lista = atividades.filter((a) => a.estado === "agendada" && ms(a.quando) <= limite).sort((a, b) => ms(a.quando) - ms(b.quando));
  const grupos = new Map();
  for (const a of lista) {
    const chave = situacaoAtividade(a, agora) === "atrasada" ? "atrasadas" : diaSP(a.quando);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(a);
  }
  return [...grupos.entries()].map(([dia, itens]) => ({ dia, itens }));
}

/** Texto da tarefa e do aviso do lembrete. */
export function avisoDoLembrete(a, alvo = "") {
  const quando = `${diaSP(a.quando).split("-").reverse().join("/")} às ${horaSP(a.quando)}`;
  return {
    titulo: `Lembrete: ${a.titulo}`.slice(0, 240),
    corpo: `${rotuloTipoAtividade(a.tipo)} ${quando}${alvo ? ` · ${alvo}` : ""}`.slice(0, 200),
  };
}

/** Atividades cujo lembrete ja venceu e ainda nao foi avisado (a atividade nao pode ter passado ha mais de 1 dia). */
export function lembretesVencidos(atividades = [], agora = Date.now()) {
  return atividades.filter((a) => a.estado === "agendada" && a.lembrete_em && !a.lembrete_enviado_em && ms(a.lembrete_em) <= agora && ms(a.quando) > agora - 86_400_000);
}
