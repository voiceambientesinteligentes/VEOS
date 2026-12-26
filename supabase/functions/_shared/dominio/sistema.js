// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/sistema.js - nao editar a mao.
// Formatacao da tela Sistema (saude, usuarios, exportacao). Sem dependencias.

export function formatBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 ** 2) return `${(v / 1024).toFixed(0)} KB`;
  if (v < 1024 ** 3) return `${(v / 1024 ** 2).toFixed(1).replace(".", ",")} MB`;
  return `${(v / 1024 ** 3).toFixed(2).replace(".", ",")} GB`;
}

/** Uso de um limite: percentual inteiro e tom (ok < 60% <= warn < 80% <= risk). */
export function usoLimite(usado, limite) {
  const pct = limite > 0 ? Math.round((Number(usado) / Number(limite)) * 100) : 0;
  return { pct, tom: pct >= 80 ? "risk" : pct >= 60 ? "warn" : "ok" };
}

/** "há 3 min", "há 2 h", "há 4 dias" (ou "nunca"). */
export function haQuanto(iso, agora = Date.now()) {
  if (!iso) return "nunca";
  const s = Math.max(0, Math.round((agora - Date.parse(iso)) / 1000));
  if (s < 60) return "agora há pouco";
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  const d = Math.round(s / 86400);
  return `há ${d} dia${d > 1 ? "s" : ""}`;
}

/** Ultima sincronizacao do Zoho (maior ultima_execucao_em entre os modulos). */
export function ultimaSincronizacao(modulos = []) {
  return modulos.reduce((m, x) => (x.ultima_execucao_em && (!m || x.ultima_execucao_em > m) ? x.ultima_execucao_em : m), null);
}

// ---------------------------------------------------------------- tarefas automaticas do banco, em palavras
const AGENDAMENTOS = {
  "veos-agentes": "Diretores-agentes", "veos-contratos-cobrancas": "Cobranças dos contratos de suporte", "veos-crm-recorrencias": "Recorrências do CRM", "veos-crm-regras-negocios": "Regras dos negócios do CRM",
  "veos-ia-fila": "Respostas da IA na fila", "veos-limpa-cron": "Limpeza do registro das tarefas automáticas", "veos-limpa-email-eventos": "Limpeza dos avisos de e-mail", "veos-limpa-mcp": "Limpeza das chamadas do ChatGPT e do Claude",
  "veos-limpa-pesquisa": "Limpeza das pesquisas na web", "veos-recorrentes": "Contas fixas do mês", "veos-saude-sistema": "Vigia da saúde do sistema", "veos-saude-varredura": "Varredura das regras vivas", "veos-zoho-sync": "Sincronização do Zoho",
};
/** "veos-ia-fila" -> "Respostas da IA na fila"; tarefa nova, ainda sem nome aqui: "veos-tarefa-nova" -> "tarefa nova". */
export const nomeAgendamento = (id) => AGENDAMENTOS[id] ?? String(id ?? "").replace(/^veos-/, "").replace(/-/g, " ");

/** Horario do agendador (cron em UTC) em palavras: "*\/10 * * * *" -> "a cada 10 minutos"; "20 6 * * *" -> "todo dia às 3h20" (Brasilia). */
export function quandoRoda(cron) {
  const [min, hora, dia, mes, semana] = String(cron ?? "").trim().split(/\s+/);
  if ([dia, mes, semana].some((x) => x !== "*")) return String(cron ?? "—");
  if (hora === "*") { const n = min === "*" ? 1 : Number(/^\*\/(\d+)$/.exec(min)?.[1]); return n === 1 ? "a cada minuto" : n ? `a cada ${n} minutos` : `toda hora, aos ${min} min`; }
  if (!/^\d+$/.test(min) || !/^\d+$/.test(hora)) return String(cron);
  return `todo dia às ${(Number(hora) + 21) % 24}h${Number(min) ? String(min).padStart(2, "0") : ""}`;
}

/** Alerta em palavras. Vigia: "Agendamento veos-ia-fila com falhas", "Última mensagem: 1 row" -> o nome da tarefa, sem a resposta do banco.
 *  Diretor-agente: sai o " · ATENCAO" do fim, que a etiqueta da gravidade ja diz ao lado. */
export const alertaDoSistema = (texto) => String(texto ?? "").replace(/\bveos(?:-[a-z]+)+\b/g, (id) => (AGENDAMENTOS[id] ? `“${AGENDAMENTOS[id]}”` : id))
  .replace(/^Agendamento “/, "Tarefa automática “").replace(/\s*Última mensagem: (?:\d+ rows?|DELETE \d+|—)\.?$/, " A última vez rodou bem.")
  .replace(/ · (?:ATENCAO|CRITICO)$/, "");
