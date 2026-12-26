// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/texto.js - nao editar a mao.
// TEXTO DE GENTE (25/12/2026): opcoes e situacoes ficam no banco sem acento e com "_" ("casa_alto_padrao"). Na tela elas
// aparecem escritas como se fala ("Casa de alto padrão"). Quem ja vem escrito ("Fornecedor de equipamentos") passa igual.

// frases em que faltaria uma palavra de ligacao
const FRASES = {
  casa_alto_padrao: "Casa de alto padrão", apartamento_alto_padrao: "Apartamento de alto padrão", casa_campo_praia: "Casa de campo ou praia",
  comercial_varejo: "Comercial ou varejo", hotelaria_restaurante: "Hotelaria ou restaurante", showroom_evento: "Showroom ou evento", pronto_reforma: "Pronto ou em reforma",
  fundacao_estrutura: "Fundação e estrutura", alvenaria_infraestrutura: "Alvenaria e infraestrutura", automacao_iluminacao: "Automação e iluminação", audio_video: "Áudio e vídeo",
  cftv_seguranca: "CFTV e segurança", climatizacao_integracao: "Climatização e integração", configuracao_programacao: "Configuração e programação", cortinas_persianas: "Cortinas e persianas",
  rede_wifi: "Rede e Wi-Fi", infraestrutura_rede: "Infraestrutura de rede", controle_acesso: "Controle de acesso", aplicativo_controle: "Aplicativo de controle",
  indicacao_arquiteto: "Indicação de arquiteto", indicacao_cliente: "Indicação de cliente", indicacao_construtora: "Indicação de construtora", indicacao_designer: "Indicação de designer",
  cliente_antigo_reativacao: "Cliente antigo (reativação)", cliente_final_alto_padrao: "Cliente final de alto padrão", base_clientes: "Base de clientes", arquitetos_designers: "Arquitetos e designers",
  construtoras_incorporadoras: "Construtoras e incorporadoras", designer_interiores: "Designer de interiores", relacionamento_arquitetos: "Relacionamento com arquitetos",
  cafe_tecnico_arquitetos: "Café técnico com arquitetos", guia_tecnico_arquitetos: "Guia técnico para arquitetos", mostra_decoracao: "Mostra de decoração", evento_clientes: "Evento para clientes",
  evento_showroom: "Evento no showroom", visita_guiada_showroom: "Visita guiada ao showroom", artigo_blog: "Artigo do blog", site_blog: "Blog do site", reel_video: "Reel (vídeo)", whatsapp_lista: "Lista do WhatsApp",
  lancamento_solucao: "Lançamento de solução", reconhecimento_marca: "Reconhecimento da marca", revisao_marca: "Revisão da marca", revisao_pares: "Revisão por pares",
  contrato_suporte: "Contrato de suporte", tecnico_campo: "Técnico de campo", garantia_entrega: "Garantia da entrega", garantia_fabricante: "Garantia do fabricante", garantia_instalacao: "Garantia da instalação",
  defeito_equipamento: "Defeito no equipamento", falha_instalacao: "Falha na instalação", expansao_ambientes: "Mais ambientes", intervencao_terceiros: "Intervenção de terceiros",
  atualizacao_equipamento: "Atualização do equipamento", atualizacao_fabricante: "Atualização do fabricante", aprovacao_cliente: "Aprovação do cliente", analise_margem: "Análise da margem",
  liberado_obra: "Liberado para a obra", treinamento_cliente: "Treinamento do cliente", teste_bancada: "Teste de bancada", provedor_internet: "Provedor de internet", reativar_base: "Reativar a base",
  acompanhamento_30_dias: "Acompanhamento de 30 dias", acompanhamento_90_dias: "Acompanhamento de 90 dias", pos_entrega_30_dias: "30 dias depois da entrega", pos_chamado: "Depois do chamado", pos_incidente: "Depois do incidente",
  pre_admissao: "Pré-admissão", follow_up_concluido: "Follow-up concluído", asbuilt_entregue: "As built entregue", asbuilt_pendente: "As built pendente",
  aguardando_direcao: "Aguardando a direção", avulso_faturavel: "Avulso (faturável)", ate_2_autonomia: "Até 2% (autonomia)", acima_2_ate_5_direcao: "Acima de 2% até 5% (direção)", acima_5_analise_integral: "Acima de 5% (análise integral)",
  tipo_imovel: "Tipo de imóvel", fase_obra: "Fase da obra", endereco_obra: "Endereço da obra", nome_cliente: "Nome do cliente", nome_contato: "Nome do contato", data_proximo_passo: "Data do próximo passo", forma_pagamento: "Forma de pagamento",
};
const PALAVRAS = {
  acao: "ação", admissao: "admissão", analise: "análise", ampliacao: "ampliação", apresentacao: "apresentação", aprovacao: "aprovação", arquitetonico: "arquitetônico", atencao: "atenção", audio: "áudio", autorizacao: "autorização",
  avaliacao: "avaliação", cafe: "café", cobranca: "cobrança", conciliacao: "conciliação", concluida: "concluída", concluido: "concluído", conferencia: "conferência", contencao: "contenção", correcao: "correção", cotacao: "cotação",
  critico: "crítico", direcao: "direção", distribuida: "distribuída", eletrica: "elétrica", email: "e-mail", escritorio: "escritório", execucao: "execução", experiencia: "experiência", google: "Google", identificacao: "identificação",
  indicacao: "indicação", instagram: "Instagram", instalacao: "instalação", integracao: "integração", inviavel: "inviável", invisivel: "invisível", lancamento: "lançamento", linkedin: "LinkedIn", medio: "médio", nao: "não", necessaria: "necessária",
  necessario: "necessário", negociacao: "negociação", orcamento: "orçamento", padrao: "padrão", peca: "peça", preco: "preço", producao: "produção", prospeccao: "prospecção", qualificacao: "qualificação", regiao: "região", relatorio: "relatório",
  renovacao: "renovação", requisicao: "requisição", revisao: "revisão", seguranca: "segurança", so: "só", substituido: "substituído", tecnico: "técnico", transito: "trânsito", valido: "válido", verificacao: "verificação", video: "vídeo",
  whatsapp: "WhatsApp", wifi: "Wi-Fi", youtube: "YouTube", aceitavel: "aceitável", responsavel: "responsável", imovel: "imóvel", proximo: "próximo", titulo: "título", periodo: "período", preventiva: "preventiva",
  bancarios: "bancários", cadencia: "cadência", cadencias: "cadências", catalogo: "catálogo", clausula: "cláusula", cnpj: "CNPJ", codigo: "código", comissao: "comissão", condicao: "condição", conteudo: "conteúdo", cpf: "CPF", crm: "CRM", decisao: "decisão",
  descricao: "descrição", diario: "diário", endereco: "endereço", escritorios: "escritórios", estrategia: "estratégia", excecao: "exceção", exportacao: "exportação", formulario: "formulário",
  gestao: "gestão", historico: "histórico", hipotese: "hipótese", ia: "IA", implantacao: "implantação", importacao: "importação", inicio: "início", instalacoes: "instalações", limitacoes: "limitações", mao: "mão", mcp: "MCP", memoria: "memória",
  mes: "mês", numero: "número", observacao: "observação", orcamentos: "orçamentos", pagina: "página", politica: "política", posicao: "posição", precos: "preços", previsao: "previsão", publico: "público",
  recomendacao: "recomendação", referencia: "referência", rt: "RT", saida: "saída", saude: "saúde", senior: "sênior", servico: "serviço", servicos: "serviços", sincronizacao: "sincronização", situacao: "situação", solucao: "solução", substituida: "substituída",
  tecnica: "técnica", ultimo: "último", uf: "UF", usuario: "usuário", veos: "VEOS", versao: "versão", voce: "você", zoho: "Zoho",
};

/** Dinheiro como se le: -7962.9 -> "-R$ 7.962,90". */
export function reais(v) {
  const n = Number(v) || 0;
  return `${n < 0 ? "-" : ""}R$ ${Math.abs(n).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/** O nome no meio de uma frase: "Telefone / WhatsApp" -> "telefone / WhatsApp"; sigla ("CPF ou CNPJ") e marca ("Alexa") ficam como estao. */
export function noMeio(nome) {
  const s = String(nome ?? "").trim();
  return /^([A-Z][A-Z0-9]|Alexa|Echo|Google|Home Assistant|Instagram|LinkedIn|Smart Life|WhatsApp|Wi-Fi|YouTube|Zoho)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
}

/** "em_contato" -> "Em contato"; "P1_critico" -> "P1 · Crítico"; texto ja escrito -> igual. */
export function legivel(v) {
  const s = String(v ?? "").trim();
  if (FRASES[s]) return FRASES[s];
  const grau = /^([PS]\d)_(\w+)$/.exec(s);
  if (grau) return `${grau[1]} · ${legivel(grau[2])}`;
  if (!/^[a-z0-9]+(_[a-z0-9]+)*$/.test(s)) return s;
  const frase = s.split("_").map((p) => PALAVRAS[p] ?? p).join(" ");
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}

/** Texto corrido que cita um codigo ("ferramenta funil_comercial"): o codigo vira o nome dele (nomes) ou palavras. Codigo em maiusculas
 *  ("COM_LEAD_SEM_RESPOSTA") so muda se tiver nome: pode ser o nome de alguem. Endereco, e-mail e arquivo ficam como estao. */
export function semCodigos(texto, nomes = {}) {
  return String(texto ?? "").replace(/(?<![\w@./:=&?-])(?:[a-z][a-z0-9]*(?:_[a-z0-9]+)+|[A-Z][A-Z0-9]*(?:_[A-Z][A-Z0-9]*)+)(?![\w@/=-]|[.:]\w)/g,
    (c) => (nomes[c] ? noMeio(nomes[c]) : /[a-z]/.test(c) ? noMeio(legivel(c)) : c));
}
