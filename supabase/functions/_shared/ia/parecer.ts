// Regras PURAS do parecer dos agentes (sem banco, sem rede, sem Deno): testaveis no Node.
// Separam tres coisas que o modelo costuma misturar: CALCULO (ferramentas), OPINIAO da IA (texto) e DECISAO HUMANA
// (nunca tomada aqui). O que o texto afirma e VALIDADO no codigo, alem da instrucao dada ao modelo.

export const REGRA_AGENTES_VERSAO = "agentes-2026-12-21.1";

export type Situacao = "ok" | "vazio" | "sem_acesso" | "falha_consulta" | "parcial";
export type Veredito = "OK" | "ATENCAO" | "CRITICO" | "SEM_DADOS";

/**
 * Classifica o resultado de uma ferramenta. Erro, falta de acesso e resultado genuinamente vazio sao coisas
 * DIFERENTES: erro nunca vira zero e vazio e um fato.
 */
export function classificarSituacao(saida: unknown, erroLancado?: string | null): { situacao: Situacao; detalhe?: string } {
  if (erroLancado) return { situacao: "falha_consulta", detalhe: erroLancado.slice(0, 160) };
  if (saida === null || saida === undefined) return { situacao: "vazio" };
  if (typeof saida !== "object") return { situacao: "ok" };
  const o = saida as Record<string, unknown>;
  const erro = typeof o.erro === "string" ? o.erro : null;
  if (erro) return /^sem acesso|n[aã]o tem acesso|somente (a )?(dire[cç][aã]o|financ)/i.test(erro) ? { situacao: "sem_acesso", detalhe: erro.slice(0, 160) } : { situacao: "falha_consulta", detalhe: erro.slice(0, 160) };
  if (Array.isArray(o) ? o.length === 0 : false) return { situacao: "vazio" };
  const aviso = typeof o.aviso === "string" ? o.aviso : typeof o.lacuna === "string" ? o.lacuna : null;
  if (aviso && /^(nenhum|nenhuma|n[aã]o existe|sem )/i.test(aviso)) return { situacao: "vazio", detalhe: aviso.slice(0, 160) };
  if (o.truncado === true || o.parcial === true) return { situacao: "parcial", detalhe: "amostra limitada" };
  const valores = Object.values(o).filter((v) => v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0) && v !== "");
  if (!valores.length) return { situacao: "vazio" };
  return { situacao: "ok" };
}

const VIOLACAO = /N[AÃ]O APROVADO|abaixo do piso|abaixo de 25|fere (a )?pol[ií]tica|viola|acima da al[cç]ada|exposi[cç][aã]o (prevista )?acima|risco concreto|comprovad[oa]|inadimpl|vencid[oa]s? h[aá]/i;
const SO_LACUNA = /LACUNA|falt(a|ou|am)|sem (custo|dado|cadastro)|n[aã]o (foi )?(informad|cadastrad)/i;

export type EntradaVeredito = {
  veredito: Veredito;
  texto: string;
  situacoes: Situacao[]; // uma por ferramenta chamada
  numerosSemOrigem: number; // valores citados que nao vieram de ferramenta nem do evento
  chamouFerramenta: boolean;
};
export type SaidaVeredito = { veredito: Veredito; motivos: string[]; requerRevisao: boolean };

/**
 * Valida no CODIGO o veredito dado pelo modelo:
 *  - sem nenhuma consulta bem-sucedida -> SEM_DADOS (nao ha evidencia);
 *  - CRITICO exige evidencia de risco ou violacao no texto; so "falta dado" vira ATENCAO (ou SEM_DADOS);
 *  - numero material sem origem bloqueia a conclusao: SEM_DADOS + revisao humana.
 */
export function normalizarVeredito(e: EntradaVeredito): SaidaVeredito {
  const motivos: string[] = [];
  let v: Veredito = e.veredito;
  let revisao = false;
  const boas = e.situacoes.filter((s) => s === "ok" || s === "vazio" || s === "parcial").length;
  if (!e.chamouFerramenta || boas === 0) {
    if (v !== "SEM_DADOS") motivos.push("nenhuma consulta bem-sucedida: sem evidência para concluir");
    return { veredito: "SEM_DADOS", motivos, requerRevisao: false };
  }
  if (e.numerosSemOrigem > 0) {
    motivos.push(`${e.numerosSemOrigem} valor(es) citado(s) sem origem em ferramenta: conclusão bloqueada e enviada para revisão`);
    return { veredito: "SEM_DADOS", motivos, requerRevisao: true };
  }
  if (v === "CRITICO" && !VIOLACAO.test(e.texto)) {
    v = SO_LACUNA.test(e.texto) ? "ATENCAO" : "ATENCAO";
    motivos.push("CRITICO sem evidência de violação ou risco concreto: rebaixado para ATENCAO (falta de dado não é crítica)");
  }
  if ((v === "ATENCAO" || v === "CRITICO") && e.situacoes.every((s) => s === "falha_consulta" || s === "sem_acesso")) {
    v = "SEM_DADOS";
    motivos.push("todas as consultas falharam ou foram negadas");
  }
  return { veredito: v, motivos, requerRevisao: revisao };
}

/** Linha opcional do parecer: "RISCO: alto", "AÇÃO SUGERIDA: ...", "PRAZO: ...", "RESPONSÁVEL: ...". */
export function lerLinha(texto: string, rotulo: RegExp): string | null {
  const m = texto.split("\n").map((l) => l.trim()).find((l) => rotulo.test(l));
  if (!m) return null;
  return m.replace(/^[^:]*:\s*/, "").slice(0, 300) || null;
}

export type ChamadaFerramenta = { nome: string; situacao: Situacao; detalhe?: string; ms?: number };

export type Evidencia = {
  regra_versao: string;
  evento: { id: string; tipo: string; dados: Record<string, unknown> };
  diretor: string;
  fontes: { titulo: string; natureza: string }[];
  campos_utilizados: string[]; // ferramentas consultadas
  calculo_reproduzivel: string[]; // ferramentas deterministicas que podem ser chamadas de novo com os mesmos argumentos
  lacunas: string[];
  veredito_modelo: Veredito;
  veredito_final: Veredito;
  motivos_de_ajuste: string[];
  risco: string | null;
  acao_sugerida: string | null;
  responsavel_sugerido: string;
  prazo_sugerido: string | null;
  requer_revisao: boolean;
  separacao: { decisao_humana: string; calculo: string; opiniao_ia: string };
  gravidade_parecer: Veredito;
  severidade_radar: "INFO" | "MEDIO" | "ALTO" | "CRITICO" | null;
};

export const SEVERIDADE_DO_RADAR: Record<Veredito, "INFO" | "MEDIO" | "ALTO" | "CRITICO" | null> = { OK: null, SEM_DADOS: null, ATENCAO: "MEDIO", CRITICO: "ALTO" };

export function montarEvidencia(o: {
  evento: { id: string; tipo: string; dados: Record<string, unknown> };
  setor: string;
  fontes: { titulo: string; natureza: string }[];
  chamadas: ChamadaFerramenta[];
  vereditoModelo: Veredito;
  final: SaidaVeredito;
  texto: string;
}): Evidencia {
  const lacunas = [
    ...o.chamadas.filter((c) => c.situacao === "falha_consulta" || c.situacao === "sem_acesso" || c.situacao === "parcial").map((c) => `${c.nome}: ${c.situacao}${c.detalhe ? ` (${c.detalhe})` : ""}`),
    ...[...o.texto.matchAll(/LACUNA[^.\n]{0,140}/g)].map((m) => m[0].trim()),
  ].slice(0, 12);
  return {
    regra_versao: REGRA_AGENTES_VERSAO,
    evento: { id: o.evento.id, tipo: o.evento.tipo, dados: o.evento.dados },
    diretor: o.setor,
    fontes: o.fontes,
    campos_utilizados: [...new Set(o.chamadas.map((c) => c.nome))],
    calculo_reproduzivel: [...new Set(o.chamadas.filter((c) => c.situacao === "ok").map((c) => c.nome))],
    lacunas,
    veredito_modelo: o.vereditoModelo,
    veredito_final: o.final.veredito,
    motivos_de_ajuste: o.final.motivos,
    risco: lerLinha(o.texto, /^RISCO\s*:/i),
    acao_sugerida: lerLinha(o.texto, /^A[CÇ][AÃ]O( SUGERIDA)?\s*:/i),
    responsavel_sugerido: lerLinha(o.texto, /^RESPONS[AÁ]VEL\s*:/i) ?? o.setor,
    prazo_sugerido: lerLinha(o.texto, /^PRAZO\s*:/i),
    requer_revisao: o.final.requerRevisao,
    separacao: {
      decisao_humana: "nenhuma: o agente não decide; aguarda o responsável humano",
      calculo: o.chamadas.filter((c) => c.situacao === "ok").map((c) => c.nome).join(", ") || "nenhum",
      opiniao_ia: "texto do parecer",
    },
    gravidade_parecer: o.final.veredito,
    severidade_radar: SEVERIDADE_DO_RADAR[o.final.veredito],
  };
}
