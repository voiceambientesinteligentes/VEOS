// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/demandas.js - nao editar a mao.
// GESTAO INTERNA (demandas, atas, metas): regras PURAS, sem DOM e sem rede; o servidor e a tela usam as mesmas.
// Modulo TRANSVERSAL: so demandas internas (solicitacao, tarefa, projeto interno, decisao, incidente do sistema). Nao cria
// ordem de servico, atendimento nem processo financeiro/comercial (secao 5 adiada).

export const TIPOS = {
  solicitacao: "Solicitação",
  tarefa: "Tarefa",
  projeto_interno: "Projeto interno",
  decisao: "Decisão",
  incidente_sistema: "Incidente do sistema",
};
export const ESTADOS = {
  triagem: "Em triagem",
  atribuida: "Atribuída",
  aceita: "Aceita",
  andamento: "Em andamento",
  bloqueada: "Bloqueada",
  revisao: "Em revisão",
  encerrada: "Encerrada",
  reaberta: "Reaberta",
  cancelada: "Cancelada",
};
/** Estados finais: a demanda sai das listas de abertas e das exceções. */
export const FINAIS = ["encerrada", "cancelada"];
export const PRIORIDADES = { baixa: "Baixa", normal: "Normal", alta: "Alta" };

/**
 * Fluxo permitido: triagem → atribuição → aceite → andamento (→ bloqueio justificado) → revisão → encerramento → reabertura.
 * Cancelamento (estado final, com motivo) até a revisão: a demanda deixou de fazer sentido (inclusive aberta por engano
 * ou no setor errado; o solicitante pode cancelar a própria demanda).
 */
export const TRANSICOES = {
  triagem: ["atribuida", "cancelada"],
  atribuida: ["aceita", "triagem", "cancelada"],
  aceita: ["andamento", "bloqueada", "cancelada"],
  andamento: ["bloqueada", "revisao", "cancelada"],
  bloqueada: ["andamento", "cancelada"],
  revisao: ["encerrada", "andamento", "cancelada"],
  encerrada: ["reaberta"],
  reaberta: ["atribuida", "andamento", "cancelada"],
  cancelada: [],
};

/** Evidência mínima exigida para ENCERRAR, por tipo (caracteres de texto que descrevam o que comprova o fechamento). */
export const EVIDENCIA_MINIMA = { solicitacao: 10, tarefa: 10, projeto_interno: 20, decisao: 15, incidente_sistema: 25 };
export const DICA_EVIDENCIA = {
  solicitacao: "o que foi entregue ao solicitante",
  tarefa: "o que foi feito e onde ver",
  projeto_interno: "entregas concluídas e quem aceitou",
  decisao: "onde está registrada (ata ou Biblioteca) e quem decidiu",
  incidente_sistema: "causa, correção e a verificação posterior que prova que voltou ao normal",
};

export const SIGLA_SETOR = { ceo: "direcao", cfo: "financas", cso: "vendas", cmo: "marketing", coo: "operacoes", cio: "tecnologia", cxo: "posvenda", chro: "pessoas", sec: "secretaria" };

/** Setores citados com @ (ex.: "@cfo precisa ver") em um comentário. */
export function mencoesDe(texto) {
  const achados = new Set();
  for (const m of String(texto ?? "").toLowerCase().matchAll(/@([a-z]{3,4})\b/g)) if (SIGLA_SETOR[m[1]]) achados.add(SIGLA_SETOR[m[1]]);
  return [...achados];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valida uma transição de estado. Devolve {ok:true} ou {ok:false, erro}. */
export function validarTransicao({ de, para, tipo, nota = "", evidencia = "", bloqueio_motivo = "", responsavel = null }) {
  if (!ESTADOS[para]) return { ok: false, erro: `estado desconhecido: ${para}` };
  if (!(TRANSICOES[de] ?? []).includes(para)) return { ok: false, erro: `não é possível ir de "${ESTADOS[de] ?? de}" para "${ESTADOS[para]}"` };
  if (para === "atribuida" && !(typeof responsavel === "string" && UUID.test(responsavel))) return { ok: false, erro: "para atribuir, informe o responsável (uma pessoa do VEOS)" };
  if (para === "bloqueada" && String(bloqueio_motivo).trim().length < 5) return { ok: false, erro: "bloqueio precisa de justificativa (o que impede e quem desbloqueia)" };
  if (para === "encerrada") {
    const min = EVIDENCIA_MINIMA[tipo] ?? 10;
    if (String(evidencia).trim().length < min) return { ok: false, erro: `para encerrar, registre a evidência (${DICA_EVIDENCIA[tipo] ?? "o que comprova o fechamento"}; mínimo ${min} letras)` };
  }
  if (para === "reaberta" && String(nota).trim().length < 5) return { ok: false, erro: "para reabrir, explique o motivo" };
  if (para === "cancelada" && String(nota).trim().length < 5) return { ok: false, erro: "para cancelar, explique o motivo na nota" };
  return { ok: true };
}

/** Quem enxerga a demanda: a direção vê tudo; os demais veem a do próprio setor, as que solicitaram e as atribuídas a eles. */
export function visivelPara(d, eu) {
  if (eu.papel === "direcao") return true;
  return d.setor_id === eu.papel || d.responsavel === eu.user_id || d.solicitante === eu.user_id;
}

/** Quem assumirá uma pendência sem responsável: a diretoria do setor dela (sugestão; ninguém é atribuído sozinho). */
export const sugestaoDeResponsavel = (d) => (d.responsavel ? null : `Diretoria ${d.setor_id}: ainda sem responsável. Atribua uma pessoa.`);

const diasEntre = (a, b) => Math.floor((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 864e5);

/** Classificação de uma demanda para o painel de exceções. `hoje` = AAAA-MM-DD. */
export function classificarDemanda(d, hoje) {
  if (FINAIS.includes(d.estado)) return [];
  const out = [];
  if (!d.responsavel) out.push("sem_responsavel");
  if (d.estado === "bloqueada") out.push("bloqueada");
  if (d.prazo && d.prazo < hoje) out.push("vencida");
  if (d.estado === "triagem" && diasEntre(hoje, String(d.criado_em).slice(0, 10)) >= 2) out.push("triagem_parada");
  return out;
}

/**
 * Situação de uma meta pela última revisão. DISTINGUE atraso de atualização de resultado ruim: uma meta pode estar sem
 * atualização há dias sem que o resultado seja ruim, e vice-versa. Nunca devolve zero quando falta dado.
 */
export function situacaoDaMeta(ultima, hoje, limiteDias = 7) {
  if (!ultima) return { atualizacao: "sem_revisao", resultado: "sem_base", dias_sem_atualizar: null, desvio_pct: null };
  const dias = diasEntre(hoje, String(ultima.data_referencia).slice(0, 10));
  const plan = ultima.valor_planejado, real = ultima.valor_realizado;
  const temDados = plan !== null && plan !== undefined && real !== null && real !== undefined && Number(plan) !== 0;
  const desvio = temDados ? Math.round(((Number(real) - Number(plan)) / Math.abs(Number(plan))) * 1000) / 10 : null;
  const resultado = desvio === null ? "sem_base" : desvio >= -5 ? "no_alvo" : desvio >= -20 ? "atencao" : "abaixo";
  return { atualizacao: dias > limiteDias ? "atrasada" : "em_dia", resultado, dias_sem_atualizar: dias, desvio_pct: desvio, confianca: ultima.confianca };
}

/** Tendência só sobre dados de PRODUÇÃO com realizado informado; com menos de 2 pontos, "sem base". */
export function tendencia(revisoes) {
  const pts = revisoes.filter((r) => (r.ambiente ?? "producao") === "producao" && r.valor_realizado !== null && r.valor_realizado !== undefined)
    .sort((a, b) => String(a.data_referencia).localeCompare(String(b.data_referencia)));
  if (pts.length < 2) return "sem_base";
  const d = Number(pts[pts.length - 1].valor_realizado) - Number(pts[pts.length - 2].valor_realizado);
  return Math.abs(d) < 1e-9 ? "estavel" : d > 0 ? "subindo" : "caindo";
}

/** Texto do resumo diário ao fundador a partir de contagens já calculadas (só leitura; nada é enviado). */
// dependeDeSecao5: a frase das "jornadas adiadas" so quando quem chama pede (vendas, caixa e obras ja estao no VEOS).
export function montarResumoDiario({ hoje, demandas, exc, metasAtrasadas, pareceres, alertas, dependeDeSecao5 = false }) {
  const l = [`Resumo do dia ${hoje.split("-").reverse().join("/")} (dados lidos agora; nada foi enviado).`];
  l.push(`Demandas abertas: ${demandas.abertas} · sem responsável: ${exc.sem_responsavel} · bloqueadas: ${exc.bloqueada} · vencidas: ${exc.vencida}.`);
  l.push(`Metas sem atualização há mais de 7 dias: ${metasAtrasadas}.`);
  l.push(`Pareceres dos diretores nas últimas 24 h: ${pareceres.total} (atenção ${pareceres.atencao}, crítico ${pareceres.critico}, sem dados ${pareceres.sem_dados}). Alertas ativos no Radar: ${alertas}.`);
  if (dependeDeSecao5) l.push("Fora deste resumo (dependem das jornadas adiadas): vendas, caixa operacional, obras, pós-venda e suporte.");
  return l.join("\n");
}
