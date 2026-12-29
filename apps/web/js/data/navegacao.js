// MAPA DE NAVEGACAO do VEOS: a IA VEOS e a tela inicial (24/12/2026); o menu (gaveta) abre as 9 areas. As telas de cada area aparecem como abas no
// topo so quando a pessoa esta nela (padrao de apps de gestao como Pipedrive, HubSpot e Linear).
// O mesmo mapa alimenta a busca global (Ctrl+K) e respeita o perfil (papeis) de cada tela.
// Sem DOM: testado em tests/web/navegacao.test.mjs.

const DIR = ["direcao"], FIN = ["direcao", "financas"], VENDER = ["direcao", "financas", "vendas", "marketing", "posvenda"];
// Papeis de cada aba = os mesmos que a rota da API aceita (quem nao tem acesso nao ve a aba que daria 403):
//   FLUXO = fluxo.ts VER (pedidos, estoque, parcelas); COMPRAS = compras.ts VER (compras e fornecedores);
//   CATALOGO_PAPEIS = produtos.ts VER; CONTRATOS = contratos.ts VER; projetos = financeiro.ts (FIN).
export const FLUXO = ["direcao", "vendas", "operacoes", "financas"], COMPRAS = ["direcao", "operacoes", "financas"];
export const CATALOGO_PAPEIS = ["direcao", "vendas", "operacoes", "financas"], CONTRATOS = ["direcao", "financas", "posvenda", "vendas"];
// instalacoes.ts VER (o dossie tecnico; vendas e financas veem so o resumo na ficha do cliente)
export const INSTALA = ["direcao", "operacoes", "tecnologia", "posvenda", "secretaria"];
// Secretaria (recepcao) registra o contato de quem liga: so a aba Contato rapido da area Vender (sem valores).
const CONTATO = [...VENDER, "secretaria"];
// agenda = acoes.ts AGENDA_PAPEIS (vendas e pos-venda marcam visita; convite so direcao e secretaria, pela IA)
const AGENDA = ["direcao", "secretaria", "vendas", "posvenda"];
// TELA QUE ABRE COM O VEOS (29/12/2026, pedido do Fernando): o painel. A IA VEOS ficou em segundo plano, igual, em #/ia.
// PARA A IA VOLTAR A SER A PRIMEIRA TELA, quando ele pedir: trocar para false. So isso (ui/views/ia.js nao mudou).
export const PAINEL_NA_ABERTURA = true;
export const rotaInicial = (papel) => (PAINEL_NA_ABERTURA && FIN.includes(papel) ? "#/inicio" : "#/ia"); // o painel tem dinheiro
// espelho do Zoho = zoho.ts ACESSO (quem nao tem acesso ao produto recebia 403 ao abrir a aba)
export const ZOHO = {
  books: ["direcao", "financas", "vendas"],
  crm: ["direcao", "vendas", "marketing", "secretaria", "posvenda"],
  projects: ["direcao", "operacoes", "tecnologia", "posvenda", "vendas", "financas"],
};

export const SECOES = [
  { id: "ia", rotulo: "Início", icone: "ia", itens: [["#/inicio", "Painel", FIN], ["#/ia", "IA VEOS"]] },
  { id: "hoje", rotulo: "Hoje", icone: "hoje", itens: [
    ["#/hoje", "Hoje"], ["#/tour", "Tour guiado", DIR], ["#/agenda", "Agenda", AGENDA], ["#/radar", "Alertas e tarefas"], ["#/email", "Gestão de e-mail", ["direcao"]], ["#/emails-clientes", "E-mails dos clientes", DIR], ["#/mensagens", "Mensagens a enviar"], ["#/manual-dono", "Manual do dono", ["direcao", "secretaria"]], ["#/alexa", "Alexa por cliente", ["direcao", "tecnologia", "posvenda"]], ["#/operar", "Começar a operar"],
  ] },
  { id: "orbita", rotulo: "Órbita", icone: "orbita", itens: [["#/orbita", "Órbita dos setores"]] },
  { id: "vender", rotulo: "Vender", icone: "vender", papeis: CONTATO, itens: [
    ["#/funil", "Funil", VENDER], ["#/conversas", "Conversas", DIR], ["#/orcamentos", "Orçamentos", VENDER], ["#/clientes", "Clientes", VENDER], ["#/contato", "Contato rápido", CONTATO], ["#/prospeccao", "Prospecção", VENDER],
    ["#/modelos", "Modelos de e-mail", VENDER], ["#/whatsapp", "Modelos de WhatsApp", VENDER], ["#/conteudo", "Instagram", VENDER], ["#/setor/vendas", "Setor comercial", VENDER],
    ["#/comercial", "Plano comercial", VENDER], ["#/negociacao", "Negociação ao vivo", VENDER], ["#/propostas", "Propostas antigas", VENDER],
  ] },
  { id: "operacao", rotulo: "Operação", icone: "operacao", itens: [
    ["#/pedidos", "Pedidos", FLUXO], ["#/instalacoes", "Instalações", INSTALA], ["#/compras", "Compras", COMPRAS], ["#/fornecedores", "Fornecedores", COMPRAS], ["#/estoque", "Estoque", FLUXO], ["#/produtos", "Catálogo", CATALOGO_PAPEIS],
    ["#/recebimentos", "Recebimentos", FLUXO], ["#/contas-pagar", "Contas a pagar", FIN], ["#/projetos", "Projetos e caixa", FIN], ["#/contratos", "Contratos de suporte", CONTRATOS],
  ] },
  { id: "financeiro", rotulo: "Financeiro", icone: "financeiro", papeis: FIN, itens: [
    ["#/visao", "Visão geral"], ["#/cfo/caixa", "Caixa e extrato"], ["#/cfo/fluxo", "13 semanas"], ["#/cfo/fechamento", "Fechamento"], ["#/cfo/indicadores", "Indicadores"],
    ["#/cfo/recorrentes", "Contas fixas"], ["#/cfo/precos", "Preços"], ["#/cfo/formulario", "Formulário do CFO"], ["#/cfo/diagnostico", "Diagnóstico"],
    ["#/cfo/estoque", "Estoque estratégico"], ["#/calculadora", "Calculadora"], ["#/cfo", "Avisos de orçamento"], ["#/historico", "Histórico"],
  ] },
  { id: "empresa", rotulo: "Empresa", icone: "empresa", itens: [
    ["#/painel-dono", "Painel do dono", FIN], ["#/gestao", "Gestão interna"], ["#/cadastros", "Cadastros internos"], ["#/plano", "Plano da VOICE"], ["#/estrutura", "Estrutura"], ["#/diretores", "Perguntar aos diretores"],
    ["#/conselho", "Conselho"],
  ] },
  { id: "biblioteca", rotulo: "Biblioteca", icone: "biblioteca", itens: [
    ["#/biblioteca/decisoes", "Decisões"], ["#/biblioteca/politicas", "Políticas"], ["#/biblioteca/revisoes", "Revisões"], ["#/biblioteca/aprendizados", "Aprendizados"],
    ["#/biblioteca/referencias", "Referências"], ["#/biblioteca/governanca", "Governança"], ["#/biblioteca/consultar", "Consultar precedentes"],
  ] },
  { id: "ajustes", rotulo: "Ajustes", icone: "ajustes", itens: [
    ["#/conta", "Minha conta"], ["#/sistema/usuarios", "Usuários", ["direcao", "tecnologia", "pessoas"]], ["#/integracoes", "Integrações"], ["#/crm-veos", "CRM VEOS", ["direcao", "vendas", "financas", "marketing", "secretaria", "posvenda", "operacoes"]],
    ["#/sistema/saude", "Saúde do sistema", ["direcao", "tecnologia"]], ["#/sistema/exportar", "Exportar", FIN],
    ["#/sistema/independencia", "Independência do Zoho", DIR], ["#/sistema/acessos", "Acessos (LGPD)", ["direcao", "tecnologia", "pessoas"]], ["#/sistema/validacao", "Validação guiada"], ["#/pendencias", "Pendências do projeto", DIR], ["#/entrevista", "Entrevista da empresa", DIR],
  ] },
];

// Palavras que a pessoa usa e que nao estao no titulo da tela (a busca global acha a tela por elas). Sem acento, minusculo.
export const PALAVRAS = {
  "#/hoje": "meu dia prioridades",
  "#/radar": "alertas tarefas pendencias avisos",
  "#/email": "email e-mail emails recebidos caixa de entrada gmail inbox responder codigo amazon catch-all cloudflare",
  "#/emails-clientes": "email e-mail cliente casa alexa amazon codigo conta voice caixa endereco criar novo",
  "#/mensagens": "email e-mail caixa de saida enviar whatsapp rascunho mensagem aprovar envio",
  "#/modelos": "email e-mail template modelo apresentacao arquiteto",
  "#/conversas": "whatsapp zap instagram direct dm mensagem conversa responder audio foto manychat atendimento",
  "#/whatsapp": "whatsapp zap mensagem modelo",
  "#/alexa": "alexa amazon email da voice conta cliente roteiro rotinas dispositivos implantacao",
  "#/agenda": "agenda calendario reuniao compromisso visita google",
  "#/clientes": "cliente cadastro contato obra arquiteto lead",
  "#/instalacoes": "instalacao imovel obra bancada kit painel zigbee home assistant planta equipamento backup tecnico assist satelite",
  "#/funil": "leads negocios pipeline follow-up oportunidade",
  "#/orcamentos": "orcamento proposta aprovar devolver aguardando direcao alcada",
  "#/integracoes": "email gmail brevo meta instagram whatsapp facebook webhook conexao mcp chatgpt claude zoho google ponte celular",
  "#/manual-dono": "manual ajuda como comandar frases pedir ia voz",
  "#/inicio": "inicio pagina inicial tela inicial dashboard painel comercial financeiro ponto de equilibrio",
  "#/ia": "ia veos assistente voz pedir comando chat",
  "#/diretores": "perguntar diretor cfo cso cmo coo cio cxo chro ia",
  "#/painel-dono": "dono ponto de equilibrio meta faturamento",
  "#/conta": "senha mfa avisos notificacao push celular minha conta",
  "#/biblioteca/decisoes": "decisao politica precedente governanca",
  "#/sistema/usuarios": "usuarios convidar equipe acesso papel",
};

/** Atalhos do botao "+ Novo" (o que mais se cria no dia a dia). */
export const NOVOS = [
  ["#/contato", "Contato que chegou", "Lead em 30 segundos", CONTATO],
  ["#/funil?novo=negocio", "Negócio no funil", "Projeto em conversa, com o próximo passo na agenda", VENDER],
  ["#/funil?novo=atividade", "Atividade / follow-up", "Ligação, visita ou reunião com lembrete", VENDER],
  ["#/orcamentos/novo", "Orçamento", "Cliente, ambientes, produtos e mão de obra", VENDER],
  ["#/clientes?novo=1", "Cliente", "Cadastro com contato e obra", VENDER],
  ["#/compras/nova", "Compra", "Itens, fornecedor e parcelas", ["direcao", "financas", "operacoes"]],
  ["#/fornecedores?novo=1", "Fornecedor", "Cadastro com prazos e condições", ["direcao", "financas", "operacoes"]],
  ["#/instalacoes?novo=1", "Instalação", "Preparar o imóvel de um cliente", ["direcao", "operacoes", "tecnologia", "posvenda"]],
  ["#/agenda?novo=1", "Compromisso", "Na agenda do Google, sem convidar ninguém", AGENDA],
  ["#/produtos?novo=1", "Produto", "Código PRD, marca, modelo, categoria e foto", ["direcao", "operacoes"]],
  ["#/diretores", "Pergunta a um diretor", "Resposta da IA na voz do diretor", null],
];

const pode = (papeis, papel) => !papeis || papeis.includes(papel);

/** Areas e abas visiveis para o perfil. */
export function menuDoPerfil(papel) {
  return SECOES.filter((s) => pode(s.papeis, papel))
    .map((s) => ({ ...s, itens: s.itens.filter(([, , p]) => pode(p, papel)).map(([href, rotulo]) => ({ href, rotulo })) }))
    .filter((s) => s.itens.length);
}

/** Area da rota atual (a rota ja vem normalizada pelo roteador, ex.: "#/pedidos"). */
export function secaoDaRota(rota, menu) {
  const r = String(rota ?? "").split("?")[0];
  if (/^#\/setor\//.test(r)) return menu.find((s) => s.id === (r.startsWith("#/setor/vendas") ? "vender" : "orbita")) ?? null;
  const exata = menu.find((s) => s.itens.some((i) => i.href === r));
  if (exata) return exata;
  // prefixo mais longo (ex.: #/orcamentos/novo -> Vender)
  let melhor = null, tam = 0;
  for (const s of menu) for (const i of s.itens) if (r.startsWith(`${i.href}/`) && i.href.length > tam) { melhor = s; tam = i.href.length; }
  return melhor;
}

/** Aba ativa dentro da area. */
export function abaDaRota(rota, secao) {
  const r = String(rota ?? "").split("?")[0];
  if (!secao) return null;
  return secao.itens.find((i) => i.href === r)?.href
    ?? secao.itens.filter((i) => r.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]?.href
    ?? (/^#\/setor\//.test(r) ? (r.startsWith("#/setor/vendas") ? "#/setor/vendas" : "#/orbita") : null);
}

/** Itens para a busca global (todas as telas do perfil, com a area). */
export const itensDeBusca = (menu) => menu.flatMap((s) => s.itens.map((i) => ({ titulo: i.rotulo, href: i.href, tipo: "Tela", area: s.rotulo, icone: s.icone, extra: `${s.rotulo} ${PALAVRAS[i.href] ?? ""}`.trim() })));
