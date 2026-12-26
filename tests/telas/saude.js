import { api } from "../js/data/api.js";
import { telaSaude } from "../js/ui/views/sistema.js";
import { rodar } from "./_kit.js";

const problemas = location.hash === "#problemas", comAgentes = location.hash === "#agentes";
const agora = "2026-10-01T12:00:00Z";
api.sistemaSaude = async () => ({
  agora, limites: { banco_bytes: 524288000, armazenamento_bytes: 1073741824 },
  banco_bytes: problemas ? 450 * 1048576 : 38 * 1048576,
  tabelas: [{ tabela: "zoho_registros", bytes: 30 * 1048576, linhas: 12000 }, { tabela: "biblioteca_registros", bytes: 400000, linhas: 45 }],
  armazenamento: [{ bucket: "anexos", arquivos: 3, bytes: 900000 }],
  zoho_conectado: true,
  zoho_modulos: [
    { produto: "books", modulo: "invoices", estado: "ok", total: 812, ultima_execucao_em: problemas ? "2026-10-01T10:00:00Z" : "2026-10-01T11:58:00Z", ultima_volta_em: "2026-10-01T11:00:00Z", erro: null },
    { produto: "crm", modulo: "Deals", estado: problemas ? "erro" : "ok", total: null, ultima_execucao_em: "2026-10-01T11:58:00Z", ultima_volta_em: null, erro: problemas ? "401 TESTE token expirado" : null },
  ],
  zoho_24h: { rodadas: 700, chamadas: 5400, gravados: 120, rodadas_com_erro: problemas ? 4 : 0, ultima_em: agora },
  zoho_erros: problemas ? [{ em: "2026-10-01T11:00:00Z", erros: ["\"crm Deals: 401 TESTE\""] }] : [],
  agendamentos: [
    { nome: "veos-saude-sistema", quando: "*/10 * * * *", ativo: true, ultima: { status: "succeeded", inicio: "2026-10-01T11:50:00Z", fim: "2026-10-01T11:50:01Z", mensagem: "1 row" }, falhas_24h: 0 },
    { nome: "veos-zoho-sync", quando: "*/2 * * * *", ativo: true, ultima: problemas ? { status: "failed", inicio: "2026-10-01T11:58:00Z", fim: null, mensagem: "TESTE erro" } : null, falhas_24h: problemas ? 3 : 0 },
  ],
  http_6h: { total: 180, falhas: problemas ? 5 : 0, ultima_falha: null },
  varreduras: [{ em: "2026-10-01T06:17:00Z", origem: "automatica", novos: 1, resolvidos: 0, ativos: 12, ms: 900 }],
  usuarios: { contas: 4, membros_ativos: 4 },
  alertas: problemas ? [
    { codigo: "SIS_ZOHO_SYNC_PARADO", chave: "SIS_ZOHO_SYNC_PARADO", severidade: "ALTO", titulo: "Sincronização do Zoho parada", mensagem: "A última sincronização foi em 01/10/2026 07:00." },
    { codigo: "SIS_BANCO_LIMITE", chave: "SIS_BANCO_LIMITE", severidade: "ALTO", titulo: "Banco perto do limite do plano gratuito", mensagem: "O banco usa 450 MB de 500 MB." },
    { codigo: "SIS_AGENDAMENTO", chave: "SIS_AGENDAMENTO:veos-ia-fila", severidade: "MEDIO", titulo: "Agendamento veos-ia-fila com falhas", mensagem: "3 falha(s) nas últimas 24 h. Última mensagem: 1 row" },
  ] : [],
});

// os diretores de IA, com os nomes em codigo que o servidor manda de verdade
if (comAgentes) api.sistemaAgentes = async () => ({
  pode_gerir: true, eventos_7d: { feito: 3, pendente: 1, falhou: 0 }, retorno_por_setor: { financas: { util: 2, errado: 1 } },
  uso: [{ setor_id: "financas", origem: "evento", execucoes_ok: 2, execucoes: 3, tokens_entrada: 12000, tokens_saida: 900, tokens_total: 12900 }],
  pareceres: [{ id: "p1", criado_em: agora, setor_id: "financas", veredito: "ATENCAO", motor: "gemini", modo: "observacao", ambiente: "producao", uso: { entrada: 5000, saida: 300 }, evento: { tipo: "orcamento.criado", dados: { numero: "ORC-T001" } }, retornos: [{ avaliacao: "errado", motivo: "Motivo TESTE" }],
    texto: "Parecer TESTE: a margem ficou abaixo da meta.", evidencia: { regra_versao: "agentes-2026-12-21.1", diretor: "financas", campos_utilizados: ["consultar_precedentes"], calculo_reproduzivel: ["margem_contribuicao"], lacunas: ["Lacuna TESTE"], risco: "Risco TESTE", acao_sugerida: "Ação TESTE", responsavel_sugerido: "Pessoa TESTE", prazo_sugerido: "3 dias", separacao: { decisao_humana: "Fernando decide" } } }],
  licoes: [{ id: "l1", setor_id: "financas", texto: "Lição TESTE", estado: "proposta" }, { id: "l2", setor_id: "vendas", texto: "Outra lição TESTE", estado: "aprovada" }],
  controle: [{ setor_id: "vendas", evento_tipo: "pedido.criado", modo: "pausado", motivo: "Motivo TESTE" }],
});

rodar(async (v) => {
  await telaSaude(v);
  const t = v.textContent;
  if (problemas ? !t.includes("Sincronização do Zoho parada") : !t.includes("Tudo funcionando")) throw new Error("situação errada");
  if (!t.includes("8% de 500,0 MB") && !problemas) throw new Error("uso do banco errado");
  if (/veos-[a-z]|\d rows?\b/.test(t) || !t.includes("a cada 10 minutos") || (problemas && !t.includes("Tarefa automática “Respostas da IA na fila” com falhas"))) throw new Error("nome do agendador ou horário em código");
  if (comAgentes && (!t.includes("Regra: versão de 21/12/2026") || !t.includes("orçamento criado ORC-T001") || !t.includes("pedido criado: Pausado"))) throw new Error("diretor de IA com nome em código");
});
