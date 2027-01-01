// QUAIS FERRAMENTAS O MODELO RECEBE EM CADA MENSAGEM (sem banco nem rede: testavel no Node).
// O Google recomenda no maximo 10 a 20 ferramentas por vez e o VEOS tem mais de 100: com todas juntas o modelo se perde
// e usa a errada. Cada mensagem ganha o basico + as do assunto dela; se faltar, o proprio modelo pede:
//   outras_ferramentas(assunto)  traz as de outro assunto;
//   fazer_no_veos(assunto)       numa conversa de pergunta, libera as que GRAVAM (a pessoa pediu para fazer).
import type { DefFerramenta } from "./provedores.ts";

/** Nunca pela IA do VEOS (so a pessoa, na tela ou confirmando): enviar, dar baixa, aceitar e responder pela pessoa. */
export const PROIBIDAS = /^veos_(enviar_|pagar_|aceitar_|responder_pergunta|responder_protocolo|perguntas_pendentes|manual_diretor|consultar_precedentes)/;
/** Ferramentas que gravam alguma coisa (nome sem o prefixo veos_). */
export const ESCREVE = /^(guardar_|criar_|atualizar_|cancelar_|concluir_|preparar_|registrar_|enviar_|rascunho_|pedir_|onboarding_|agendar_|remarcar_|projeto_|solicitar_|email_conta_|importar_|testar_|lancar_|excluir_|arrumar_)/;

export type Assunto = { id: string; sobre: string; re: RegExp; ferramentas: string[] };
/** Em cada assunto, as ferramentas da mais usada para a menos usada (o corte tira do fim). */
export const ASSUNTOS: Assunto[] = [
  { id: "agenda", sobre: "agenda, reunião, visita, compromisso, lembrete",
    re: /\b(agendas?|agendar|agende|agendad[oa]s?|reuni(?:ao|oes)|compromissos?|eventos?|remarcar|remarque|desmarcar|desmarque|visitas?|lembretes?|marque|marcar)\b/g,
    ferramentas: ["agenda", "criar_evento", "remarcar_evento", "agendar_visita", "criar_atividade", "atualizar_atividade"] },
  { id: "contas", sobre: "contas a pagar, despesas que se repetem, receita ou despesa avulsa, boletos, fornecedores",
    re: /\b(contas?|despesas?|alugue(?:l|is)|boletos?|faturas?|vencimentos?|vence(?:m|ndo)?|vencid[oa]s?|recorrentes?|mensal(?:idade|mente|idades)?|todo mes|parcelas?|pagar|pago|pagamentos?|notas? fisca(?:l|is)|salarios?|pro labore|impostos?|fornecedor(?:es)?|gastos?|custos? fixos?|lancar|lance|lanca|lancou|lancei|lancad[oa]s?|lancamentos?|avuls[oa]s?|a receber|receber|recebi|recebid[oa]s?)\b/g,
    ferramentas: ["atualizar_saldo", "contas_a_pagar", "criar_conta_recorrente", "criar_conta_a_pagar", "lancar_avulso", "ligar_recebimento", "atualizar_conta_recorrente", "contas_a_receber", "excluir_conta_recorrente", "cancelar_conta_a_pagar", "cancelar_conta_a_receber", "contas_no_email", "caixa_e_contas", "fornecedores", "criar_fornecedor", "fluxo_13_semanas"] },
  { id: "clientes", sobre: "cadastro e ficha de cliente",
    re: /\b(clientes?|cadastros?|cadastre|cadastrar|cadastrad[oa]s?|telefones?|enderecos?|moradores?|ficha|onboarding)\b/g,
    ferramentas: ["tudo_sobre", "criar_cliente", "atualizar_cliente", "checklist_cliente", "guardar_cadastro_cliente", "onboarding_cliente", "cliente_novo", "base_comercial"] },
  { id: "funil", sobre: "leads, negócios, propostas, follow-up, parceiros",
    re: /\b(leads?|negocios?|oportunidades?|funil|pipeline|follow ?up|parceir[oa]s?|propostas?|cadencias?|indicac(?:ao|oes))\b/g,
    ferramentas: ["funil", "funil_comercial", "criar_lead", "criar_negocio", "criar_atividade", "atualizar_atividade", "historico_contato", "canais_e_cadencias", "tudo_sobre"] },
  { id: "orcamentos", sobre: "orçamentos e estimativas, preço, margem, desconto, produtos",
    re: /\b(orcamentos?|estimativas?|orv|est|margem|margens|descontos?|precos?|precificar|custos?|produtos?|catalogo|planta|cotac(?:ao|oes)|quanto cobr\w+)\b/g,
    ferramentas: ["analisar_orcamento", "buscar_orcamentos", "orcamento_do_veos", "simular_correcao_orcamento", "criar_orcamento_rascunho", "cancelar_orcamento", "preco_pela_politica", "margem_de_um_preco", "custo_real_do_produto", "buscar_produtos", "politica_financeira", "diagnostico_dos_orcamentos", "projeto_automacao", "qualidade_dos_orcamentos"] },
  { id: "anuncios", sobre: "anúncios e campanhas pagas no Instagram e Facebook",
    re: /\b(anuncios?|anunciar|campanhas?|impulsion\w*|turbin\w*|trafego pago|meta ads)\b/g,
    ferramentas: ["anuncios", "publicacoes_instagram", "criar_anuncio", "atualizar_anuncio"] },
  { id: "emails", sobre: "e-mails recebidos, preparar e-mail, caixa de saída",
    re: /\b(e ?mails?|mensage(?:m|ns)|caixa de (?:entrada|saida)|gmail|responda|responder|escreva|escrever|redija|mande|mandar|envie|enviar)\b/g,
    ferramentas: ["emails_recebidos", "ler_conversa_email", "preparar_email", "caixa_de_saida", "emails_dos_clientes", "buscar_produtos", "historico_contato", "entregabilidade_de_email", "correio_tecnologia"] },
  { id: "alexa", sobre: "Alexa, conta da Amazon e e-mail da VOICE para o cliente",
    re: /\b(alexa|amazon|echos?|rotinas?|e ?mail (?:da )?voice|e ?mail (?:do|da|de um|para o|para a) (?:cliente|conta)|codigo d[ae]|conta d[ao] cliente|skills?)\b/g,
    ferramentas: ["email_conta_alexa", "emails_dos_clientes", "testar_email_cliente", "roteiro_alexa", "backup_alexa", "guardar_backup_alexa", "arrumar_aparelhos", "preparar_entrega_casa", "preparar_migracao_alexa", "instalacao", "instalacoes", "projeto_automacao"] },
  { id: "instalacoes", sobre: "instalações, equipamentos, central da casa, passo a passo técnico",
    re: /\b(instalac(?:ao|oes)|equipamentos?|protocolos?|home assistant|zigbee|smart life|imove(?:l|is)|obras?|backup d[ae]|entreg(?:a|ar|ue|uei|amos) (?:d[aeo] |o |a )?(?:apartamento|apto|casa|imovel|chaves)|(?:guia|manual) d[aeo] (?:casa|cliente|morador)|circuitos?|quadro|rede|wi ?fi|cftv|cameras?)\b/g,
    ferramentas: ["instalacoes", "instalacao", "preparar_instalacao", "atualizar_instalacao", "backup_alexa", "guardar_backup_alexa", "arrumar_aparelhos", "preparar_entrega_casa", "solicitar_protocolo", "protocolos_pendentes", "projeto_automacao"] },
  { id: "prospeccao", sobre: "arquitetos, escritórios, mercado, achar empresas e contatos",
    re: /\b(arquitet[oa]s?|arquitetura|escritorios?|designers?|construtoras?|incorporadoras?|prospec\w*|mercado|captar|captac(?:ao|oes)|concorrentes?|distribuidor(?:es)?|apresentac(?:ao|oes))\b/g,
    ferramentas: ["mercado", "encontrar_contatos", "historico_contato", "preparar_email", "guardar_mercado", "canais_e_cadencias", "metas_comerciais", "funil_reverso", "ler_pagina"] },
  { id: "tarefas", sobre: "tarefas, pendências, prioridades, resumo do dia ou da semana",
    re: /\b(tarefas?|pendenc(?:ia|ias)|pendentes?|urgent[ei]s?|urgencia|prioridades?|prioritari[oa]s?|atrasad[oa]s?|atraso|meu dia|resumo|hoje|semana|preciso fazer|demandas?|importante)\b/g,
    ferramentas: ["fechamento", "pendencias_e_agenda", "criar_tarefa", "concluir_tarefa", "agenda", "demandas", "criar_demanda", "caixa_de_saida"] },
  { id: "resultado", sobre: "vendas, faturamento, caixa, lucro, metas, indicadores",
    re: /\b(resultados?|faturamento|faturei|faturamos|vend(?:a|as|i|emos|eu|ido|idos)|receitas?|lucros?|prejuizo|dre|caixa|saldo|fluxo|extrato|indicador(?:es)?|metas?|ponto de equilibrio|como estamos|quanto (?:temos|tenho|entrou|saiu)|recebiveis|a receber|inadimpl\w*|financeir[oa])\b/g,
    ferramentas: ["painel_executivo", "numeros_que_faltam", "caixa_e_contas", "fluxo_13_semanas", "previsao_de_caixa", "fechamento_do_mes", "pedidos_e_recebiveis", "contas_a_pagar", "contas_a_receber", "lancar_avulso", "indicadores_da_politica", "metas_comerciais", "parametros_financeiros"] },
  { id: "pedidos", sobre: "pedidos, compras, estoque, entregas",
    re: /\b(pedidos?|ped|compras?|comprar|estoque|entregas?|faltas?|importac(?:ao|oes)|recebimento de material)\b/g,
    ferramentas: ["pedidos_e_recebiveis", "pedido_operacional", "estoque_e_compras", "fornecedores", "criar_fornecedor", "buscar_produtos"] },
  { id: "posvenda", sobre: "chamados, garantia, suporte, contratos de manutenção",
    re: /\b(chamados?|garantias?|suporte|manutenc(?:ao|oes)|contratos?|reclamac(?:ao|oes)|satisfac(?:ao|oes)|nps)\b/g,
    ferramentas: ["contratos_de_suporte", "criar_contrato_suporte", "tudo_sobre", "instalacao", "criar_atividade"] },
  { id: "equipe", sobre: "equipe, férias, treinamentos e cadastros internos",
    re: /\b(colaborador(?:es)?|funcionari[oa]s?|equipe|ferias|ausencias?|atestados?|treinamentos?|vagas?|contratac(?:ao|oes)|holerites?|cadastros? internos?)\b/g,
    ferramentas: ["cadastros_tipos", "cadastros", "criar_cadastro", "equipe_e_horas"] },
  { id: "metodo", sobre: "como fazer, estratégia, análise, políticas e decisões da VOICE",
    re: /\b(como (?:eu |voce |a gente )?(?:faco|fazer|faria|devo|deveria|posso|melhor\w*|montar|organiz\w*|captar|vender|cobrar)|estrateg\w*|plan(?:o|ejar|ejamento)|metodos?|melhorar|melhoria|recomend\w*|suger\w*|sugest(?:ao|oes)|opini(?:ao|oes)|o que (?:voce )?acha|vale a pena|devo|politicas?|decis(?:ao|oes)|procedimentos?|passo a passo|por ?que)\b/g,
    ferramentas: ["procedimento_do_manual", "conhecimento_senior", "politica_financeira", "ler_registro_da_biblioteca", "consultar_precedentes", "plano_da_voice", "entrevista_da_empresa", "playbook", "manual_do_diretor", "registrar_ideia_ou_proposta", "implantacao_comercial"] },
  { id: "sistema", sobre: "o próprio VEOS: erros, saúde do sistema, função nova, conversas com a IA",
    re: /\b(sistema|veos|erros?|bugs?|travou|nao funciona|integrac(?:ao|oes)|saude do|func(?:ao|oes) nova|te pedi|(?:que|o que) (?:eu )?pedi|(?:ficou|esta|ta) pronto|nao saiu|me respondeu|voce respondeu|conversas?|solicitac(?:ao|oes)|foi parar|onde (?:foi|esta|fica|ficou)|cade|desfaz\w*|desfaca|apag(?:a|ue|ar)|cancel(?:a|e|ar))\b/g,
    ferramentas: ["retorno_dos_pedidos", "conversas_diretores", "demandas", "saude_do_sistema", "correio_tecnologia", "contas_a_pagar", "entregabilidade_de_email"] },
];
const POR_ID = new Map(ASSUNTOS.map((a) => [a.id, a]));

/** Sem assunto na mensagem: o que cada setor mais usa. */
const PADRAO: Record<string, string[]> = {
  direcao: ["tarefas", "resultado"], financas: ["contas", "resultado"], vendas: ["funil", "orcamentos"], marketing: ["prospeccao", "metodo"], operacoes: ["pedidos", "instalacoes"],
  tecnologia: ["instalacoes", "alexa"], posvenda: ["posvenda", "clientes"], pessoas: ["equipe", "tarefas"], secretaria: ["agenda", "emails"],
};
const LER = ["registros", "clientes", "o_que_foi_feito", "pesquisar_web", "ler_pagina"];
const FAZER = ["registros", "clientes", "tipos_de_registro", "criar_registro", "atualizar_registro", "criar_tarefa", "o_que_foi_feito", "pedir_funcao_nova", "pesquisar_web"];

export const normalizar = (t: unknown) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9@]+/g, " ").trim();

/** Assuntos da mensagem, do mais citado para o menos. A mensagem anterior, se recente, soma com peso menor ("e a outra?"). */
export function assuntosDaMensagem(texto: string, setor: string, anterior = ""): string[] {
  const contar = (t: string) => { const n = normalizar(t); return ASSUNTOS.map((a, i) => ({ id: a.id, i, n: new Set(n.match(a.re) ?? []).size })); };
  const antes = anterior ? contar(anterior) : [];
  const achados = contar(texto).map((x, k) => ({ ...x, n: x.n + (antes[k]?.n ? 0.5 : 0) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.i - b.i);
  return achados.length ? achados.slice(0, 3).map((x) => x.id) : PADRAO[setor] ?? PADRAO.direcao;
}

/** Nomes das ferramentas do assunto que a pessoa tem (disponiveis ja vem filtrado pelo perfil e pelo modo). */
export const doAssunto = (id: string, disponiveis: Set<string>) => (POR_ID.get(id)?.ferramentas ?? []).filter((n) => disponiveis.has(n));

/** O conjunto inicial: basico + dados ja levantados + os assuntos em rodizio (o mais util de cada um primeiro), ate o maximo. */
export function escolherFerramentas(o: { assuntos: string[]; fazer: boolean; disponiveis: Set<string>; previstas?: string[]; max?: number }): string[] {
  const max = o.max ?? 18;
  const escolhidas = new Set([...(o.previstas ?? []), ...(o.fazer ? FAZER : LER)].filter((n) => o.disponiveis.has(n)));
  const filas = o.assuntos.map((id) => doAssunto(id, o.disponiveis));
  for (let k = 0; escolhidas.size < max && filas.some((f) => k < f.length); k++) {
    for (const f of filas) if (k < f.length && escolhidas.size < max) escolhidas.add(f[k]);
  }
  return [...escolhidas];
}

const temas = ASSUNTOS.map((a) => `${a.id} (${a.sobre})`).join("; ");
const assunto = { type: "string", description: `o assunto: ${temas}`, enum: ASSUNTOS.map((a) => a.id) };
/** Ferramentas que mudam o proprio conjunto durante a conversa (executadas pelo motor, sem banco). */
export const OUTRAS: DefFerramenta = { nome: "outras_ferramentas", descricao: "Traz as ferramentas de OUTRO assunto do VEOS para esta conversa. Use quando nenhuma das que você tem agora resolve, ANTES de dizer que não dá ou que o dado não existe.",
  parametros: { type: "object", properties: { assunto }, required: ["assunto"] } };
export const FAZER_NO_VEOS: DefFerramenta = { nome: "fazer_no_veos", descricao: "Use quando a pessoa pede para FAZER ou MUDAR algo no VEOS (lançar conta, marcar na agenda, cadastrar, corrigir, cancelar, preparar e-mail, pedir função nova). Libera as ferramentas que gravam; em seguida faça, nesta mesma resposta. Não use para simples pergunta.",
  parametros: { type: "object", properties: { assunto }, required: ["assunto"] } };
