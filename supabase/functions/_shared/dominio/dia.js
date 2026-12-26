// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/dia.js - nao editar a mao.
// QUE DIA E HOJE NO BRASIL (navegador e Edge Function). toISOString() usa a hora de Londres: la o dia vira as 21 h daqui, e de
// noite a tela sugeria a data de amanha, dava como atrasado o que vence hoje e virava o mes antes da hora.

/** "AAAA-MM-DD" de hoje em Brasilia, com mais (ou menos) alguns dias. agora: em milissegundos, para os testes. */
export const hojeSP = (mais = 0, agora = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora + mais * 86_400_000);
