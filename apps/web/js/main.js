// VEOS online: abertura, moldura e rotas. Cada tela so carrega quando e aberta (25/12/2026): antes eram 150 arquivos de uma
// vez, e um que falhasse deixava o painel inteiro preto. Fala somente com a Edge Function "api" do Supabase.
import { api, ApiError } from "./data/api.js";
import { capturarRetornoDoLink, guardarPerfil, perfilGuardado, sair, temSessao } from "./auth.js";
import { errorNotice, h } from "./ui/dom.js";
import { enableMotion } from "./ui/motion.js";
import { setupDrawer } from "./ui/shell.js";
import { iniciarAvisos } from "./ui/notificar.js";
import { iniciarFaixa, pararFaixa } from "./ui/faixa.js";
import { abrirBusca, ligarAtalhos } from "./ui/busca_global.js";
import { CATALOGO } from "./data/catalogo.js";
import { abaDaRota, itensDeBusca, menuDoPerfil, NOVOS, rotaInicial, secaoDaRota } from "./data/navegacao.js";
import { icone } from "./ui/icones.js";
import { abrirVoz, arrumarDoca, iniciarAssistente, pararAssistente, pedir } from "./ui/assistente.js";
import { renderIA } from "./ui/views/ia.js"; // a tela inicial abre junto com o VEOS
import { vozDaConta } from "./ui/fala.js";
import { telaCodigo, telaEntrar } from "./ui/entrada.js";
import { esqueleto } from "./ui/esqueleto.js";
import { abasAVista } from "./ui/abas.js";
import { acalmar } from "./ui/calma.js";
import { ligarLuz, transicao } from "./ui/movimento.js";
import { ligarEscolhas } from "./ui/escolha.js";
import { ligarLinhas } from "./ui/linhas.js";
import { tabelasQueCabem } from "./ui/tabelas.js";
import { nucleoPronto } from "./ui/nucleo.js";
import { lembrarTela, montarAbas, montarMenu, telasRecentes } from "./ui/moldura.js";
import { vigiarTeclado } from "./ui/teclado.js";
import { voltarFecha } from "./ui/voltar.js";

const el = Object.fromEntries(Object.entries({ view: "view", nav: "nav", status: "sidebar-status", main: "conteudo", titulo: "view-title", sub: "view-sub", acoes: "view-acoes", volta: "view-voltar", onde: "topbar-onde", nome: "topbar-nome", novo: "novo", subnav: "subnav", abertura: "abertura" })
  .map(([k, id]) => [k, document.getElementById(id)]));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
let eu = null, menu = [], marcar = () => {};
// Fontes automaticas da Negociacao ao Vivo (Zoho); a tela funciona sem elas.
const fontesZoho = { rbt12: api.zohoRbt12, orcamentos: api.zohoOrcamentos, orcamento: api.zohoOrcamento, salvarProposta: api.criarRegistro, salvarOrcamento: api.comercialOrcamentoCriar, criarPedido: api.fluxoCriarPedido, consultarPrecedentes: api.bibConsultar };
const rotaBase = () => location.hash.split("?")[0];
const consulta = () => new URLSearchParams(location.hash.split("?")[1] ?? "");

// ---------------------------------------------------------------- telas
const modulos = new Map(); // telas ja carregadas neste aparelho
class FalhaDeCodigo extends Error {}
/** Baixa o codigo de uma tela. Falha passageira da hospedagem: tenta mais duas vezes antes de desistir. */
async function carregar(arquivo, vez = 1) {
  if (modulos.has(arquivo)) return modulos.get(arquivo);
  try { const m = await import(`./ui/views/${arquivo}.js`); modulos.set(arquivo, m); return m; } catch (e) {
    if (vez > 2) { console.error(e); throw new FalhaDeCodigo("o site não respondeu"); }
    await pausa(600 * vez);
    return carregar(arquivo, vez + 1);
  }
}
/** Tela que so carrega quando e aberta: de("arquivo", "funcao") ou de("arquivo", (modulo, root, signal) => ...). */
function de(arquivo, abrir) {
  const usar = typeof abrir === "string" ? (m, root, signal) => m[abrir](root, signal) : abrir;
  const fn = (root, signal) => { const m = modulos.get(arquivo); return m ? usar(m, root, signal) : carregar(arquivo).then((x) => (signal.aborted ? undefined : usar(x, root, signal))); };
  return Object.assign(fn, { arquivo });
}

// titulo: [nome na tela, explicacao]; calmo: false = a tela cuida sozinha do que mostra (ui/calma.js nao recolhe nada);
// cabeca: false = a tela ja traz o proprio titulo; repete = nome antigo que um painel da tela ainda usa
const TELAS = {
  "#/hoje": { fn: de("hoje", (m, root, signal) => m.telaHoje(root, eu, signal)), titulo: ["Hoje", "O que precisa de você agora"], calmo: false, cabeca: false },
  "#/operar": { fn: de("operar", (m, root) => m.telaOperar(root)), titulo: ["Começar a operar", "Do primeiro contato ao pedido entregue: o que já está feito e a ferramenta de cada etapa"] },
  "#/funil": { fn: de("funil", (m, root, signal) => m.telaFunil(root, eu, signal)), titulo: ["Funil comercial", "Leads e negócios por etapa, com a agenda de atividades e o lembrete de cada follow-up"] },
  "#/clientes": { fn: de("clientes", (m, root) => m.telaClientes(root)), titulo: ["Clientes", "Cadastro de clientes da VOICE: contato, obra, origem e tudo o que foi orçado"] },
  "#/orcamentos": { fn: de("orcamento", (m, root) => m.telaOrcamentos(root, consulta().get("aba") === "zoho" ? "zoho" : "veos")), titulo: ["Orçamentos", "Do rascunho ao pedido: PDF, envio, aceite e versões"] },
  "#/orcamentos/novo": { calmo: false, fn: de("orcamento", (m, root) => m.telaNovoOrcamento(root, { clienteId: consulta().get("cliente"), zohoId: consulta().get("zoho"), editarId: consulta().get("editar") })), titulo: ["Novo orçamento", "Cliente, ambientes, produtos do catálogo e mão de obra · margem e alçada ao vivo"] },
  "#/contato": { fn: de("captacao", (m, root) => m.telaContatoRapido(root, eu)), titulo: ["Contato rápido", "Quem chegou vira lead em 30 segundos; a cadência cuida do primeiro contato"] },
  "#/prospeccao": { fn: de("captacao", (m, root) => m.telaProspeccao(root)), titulo: ["Prospecção", "Arquitetos, designers, construtoras e lojas: onde achar, como abordar e o registro do alvo"] },
  "#/modelos": { fn: de("captacao", (m, root) => m.telaModelos(root)), titulo: ["Modelos de e-mail", "Chamadas prontas para arquitetos: cada uma responde a uma dúvida e convida para uma reunião"] },
  "#/whatsapp": { fn: de("captacao", (m, root) => m.telaModelosWhatsapp(root)), titulo: ["Modelos de WhatsApp", "Mensagens curtas para arquitetos, prontas para abrir no WhatsApp"] },
  "#/conversas": { fn: de("conversas", (m, root, signal) => m.telaConversas(root, eu, signal)), titulo: ["Conversas", "WhatsApp e Instagram da VOICE na mesma tela"], calmo: false, cabeca: false },
  "#/conteudo": { fn: de("captacao", (m, root) => m.telaConteudo(root)), titulo: ["Calendário do Instagram", "Pautas com legenda, roteiro e hashtags; cada post vira conteúdo no Marketing"] },
  "#/crm-veos": { fn: de("crm_veos", "telaCrmVeos"), titulo: ["CRM VEOS", "O CRM que substitui o Zoho e como ele conversa com o VEOS"] },
  "#/manual-dono": { fn: de("manual_dono", "telaManualDono"), titulo: ["Manual do dono", "Como comandar o VEOS: o que pedir, onde e o que sempre volta para você"] },
  "#/email": { fn: de("email", "telaEmail"), titulo: ["Gestão de e-mail", "E-mails recebidos, caixa de saída, modelos, clientes e a conexão do envio"] },
  "#/emails-clientes": { fn: de("emails_clientes", (m, root, signal) => m.telaEmailsClientes(root, signal, consulta())), titulo: ["E-mails dos clientes", "O endereço da VOICE de cada casa, o que chegou nele e o código da Amazon"] },
  "#/alexa": { fn: de("alexa", "telaAlexa"), titulo: ["Alexa por cliente", "E-mail da VOICE, roteiro com os nomes e rotinas padrão e a situação da implantação de cada casa"] },
  "#/radar": { fn: de("radar", "telaRadar"), titulo: ["Alertas e tarefas", "O Radar: alertas e tarefas de todos os setores"] },
  "#/conselho": { fn: de("conselho", "telaConselho"), titulo: ["Conselho consultivo", "Os diretores especialistas da VOICE"] },
  "#/inicio": { fn: de("inicio", (m, root, signal) => m.telaInicio(root, signal)), titulo: ["Painel", "Visão geral, ponto de equilíbrio, comercial e financeiro, por trimestre, 6 meses ou ano"], calmo: false, cabeca: false },
  "#/ia": { fn: (root, signal) => renderIA(root, signal, eu), titulo: ["IA VEOS", "Converse com os diretores por voz ou texto"], calmo: false, cabeca: false },
  "#/orbita": { fn: de("orbita", "telaOrbita"), titulo: ["Órbita", "Os setores em órbita do VEOS"], calmo: false, cabeca: false },
  "#/visao": { fn: de("avulsas", (m, root) => m.telaVisao(root, eu, { ano: consulta().get("ano"), de: consulta().get("de"), ate: consulta().get("ate") })), titulo: ["Visão geral", "Painel executivo: vendas, faturamento, caixa, funil e alertas"] },
  "#/agenda": { fn: de("agenda", (m, root) => m.telaAgenda(root, eu)), titulo: ["Agenda", "Compromissos da agenda do Google: hoje e a semana"] },
  "#/tour": { calmo: false, fn: de("tour", (m, root) => m.telaTour(root, eu)), titulo: ["Tour guiado", "Preencha, passo a passo, o que o VEOS precisa para funcionar. A empresa começa zerada."] },
  "#/cadastros": { fn: de("cadastros", (m, root) => m.telaCadastros(root, eu)), titulo: ["Cadastros internos", "Pessoas, treinamentos, equipamentos, contratos e outros registros da empresa. Tudo começa vazio: use + Adicionar."] },
  "#/gestao": { fn: de("gestao", (m, root) => m.telaGestao(root, eu, consulta().get("aba") ?? "caixa")), titulo: ["Gestão interna", "Demandas, atas, metas da semana e exceções: o trabalho interno das nove diretorias"] },
  "#/entrevista": { fn: de("entrevista", (m, root) => m.telaEntrevista(root)), titulo: ["Entrevista da empresa", "Responda no seu ritmo: as respostas ficam salvas e valem junto com as do ChatGPT"] },
  "#/pendencias": { fn: de("pendencias", (m, root, signal) => m.telaPendencias(root, signal)), titulo: ["Pendências do projeto", "O que já foi feito, o que falta e os próximos passos, diretor por diretor"] },
  "#/estrutura": { fn: de("estrutura", (m, root, signal) => m.telaEstrutura(root, signal)), titulo: ["Estrutura da empresa", "Organograma da VOICE e o que cada cargo faz todo dia, semana e mês"] },
  "#/painel-dono": { fn: de("painel_dono", "telaPainelDono"), titulo: ["Painel do dono", "Quanto vender, como está indo, o que falta e a quem perguntar"] },
  "#/comercial": { fn: de("comercial", "telaSetorComercial"), titulo: ["Plano comercial", "Captação, atendimento, follow-up e pós-venda: canais, cadências, metas e base real"], repete: "Setor comercial" },
  "#/plano": { fn: de("estrategia", "telaPlano"), titulo: ["Plano da VOICE", "Metas, ações e rotinas propostas pelos diretores e decididas por você"] },
  "#/cfo/caixa": { fn: de("caixa", "telaCaixa"), titulo: ["Caixa e extrato", "Contas da empresa, extrato bancário, conciliação e plano de contas"] },
  "#/cfo/recorrentes": { fn: de("caixa", "telaRecorrentes"), titulo: ["Contas fixas e dívidas", "Recorrentes que viram contas a pagar todo mês"] },
  "#/cfo/fluxo": { fn: de("caixa", "telaFluxo13"), titulo: ["Fluxo de 13 semanas", "Saldo real + a receber − a pagar − imposto, semana a semana"] },
  "#/cfo/fechamento": { fn: de("caixa", "telaFechamento"), titulo: ["Fechamento do mês", "DRE gerencial pelo extrato classificado"] },
  "#/cfo/indicadores": { fn: de("caixa", "telaIndicadores"), titulo: ["Indicadores da Política", "Os indicadores da Política V1 com fórmula, meta e fonte"] },
  "#/cfo/estoque": { fn: de("estrategia", "telaEstoqueEstrategico"), titulo: ["Estoque estratégico", "Itens mais usados, lote sugerido e o momento do dólar"] },
  "#/cfo/diagnostico": { fn: de("cfo", "telaDiagnosticoCfo"), titulo: ["Diagnóstico dos orçamentos", "CFO: desconto, mão de obra, imposto e margem de cada orçamento aceito"] },
  "#/cfo/precos": { fn: de("cfo", "telaPrecosCfo"), titulo: ["Preço dos produtos e da hora", "CFO: preço mínimo pela Política V1 com custo real de importação"] },
  "#/cfo/formulario": { fn: de("cfo", "telaFormularioCfo"), titulo: ["Formulário do CFO", "O que o CFO precisa saber de você para preço, mão de obra e dívidas"] },
  "#/cfo": { fn: de("avulsas", "telaAvisos"), titulo: ["Avisos de orçamento", "Vigia: orçamento salvo → avisos do CFO com regra e fonte"] },
  "#/projetos": { fn: de("projetos", "telaProjetos"), titulo: ["Projetos e caixa", "Setor Financeiro · exposição e cobertura por fase"] },
  "#/pedidos": { fn: de("fluxo", "telaPedidos"), titulo: ["Pedidos", "Orçamento aceito → estoque → parcelas → nota fiscal → recebimento"] },
  "#/instalacoes": { fn: de("instalacoes", "telaInstalacoes"), titulo: ["Instalações", "A pasta técnica de cada imóvel"] },
  "#/estoque": { fn: de("fluxo", (m, root) => m.telaEstoque(root, eu)), titulo: ["Estoque", "Saldo físico, reservas dos pedidos e custo médio"] },
  "#/sistema/acessos": { fn: de("sistema", "telaAcessos"), titulo: ["Acessos a dados pessoais", "LGPD: quem abriu fichas de clientes, pedidos e exportações"] },
  "#/produtos": { fn: de("produtos", "telaProdutos"), titulo: ["Catálogo de produtos", "Catálogo próprio do VEOS: fotos, ficha técnica, compras e preços"] },
  "#/produtos/revisao": { fn: de("produtos", "telaRevisaoProdutos"), titulo: ["Revisar produtos", "Possíveis duplicados com o Zoho e agrupamentos a conferir"] },
  "#/produtos/pendentes": { fn: de("produtos", "telaPendentesProdutos"), titulo: ["Cadastro pendente", "Produtos que entraram em orçamentos sem cadastro no catálogo"] },
  "#/sistema/independencia": { fn: de("independencia", "telaIndependencia"), titulo: ["Independência do Zoho", "Uso real por módulo, cobertura do VEOS e roteiro de desligamento"] },
  "#/diretores": { calmo: false, fn: de("diretores", "telaDiretores"), titulo: ["Perguntar aos diretores", "Respostas da IA na voz de cada diretor, pelo manual de atuação e com as contas feitas pelo VEOS"] },
  "#/mensagens": { fn: de("mensagens", "telaMensagens"), titulo: ["Mensagens a enviar", "Caixa de saída: você revisa, envia e marca como enviada"], repete: "Caixa de saída" },
  "#/propostas": { fn: de("proposta", "telaPropostas"), titulo: ["Propostas antigas", "Proposta comercial em PDF a partir do orçamento do Zoho"], repete: "Propostas" },
  "#/contratos": { fn: de("contratos", (m, root) => m.telaContratos(root)), titulo: ["Contratos de suporte", "Receita recorrente: contrato, cobrança mensal e previsão de caixa"] },
  "#/fornecedores": { fn: de("fornecedores", (m, root) => m.telaFornecedores(root)), titulo: ["Fornecedores", "Quem vende para a VOICE: contato, prazos, compras e contas a pagar"] },
  "#/compras": { fn: de("compras", "telaCompras"), titulo: ["Compras", "Faltas de estoque, compras registradas e recebimento de mercadoria"] },
  "#/compras/nova": { fn: de("compras", "telaNovaCompra"), titulo: ["Nova compra", "Itens, fornecedor e parcelas a pagar"] },
  "#/contas-pagar": { fn: de("compras", "telaContasPagar"), titulo: ["Contas a pagar", "Parcelas de compras e contas avulsas"] },
  "#/recebimentos": { fn: de("fluxo", "telaRecebimentos"), titulo: ["Recebimentos e faturamento", "Previsão de caixa, parcelas e notas fiscais"] },
  "#/integracoes": { fn: de("integracoes", (m, root) => m.telaIntegracoes(root, eu)), titulo: ["Integrações", "Zoho Books, CRM e Projects · somente leitura"] },
  "#/negociacao": { fn: de("precificacao", (m, root) => m.telaNegociacao(root, fontesZoho)), titulo: ["Negociação ao vivo", "Desconto, custos e Simples → margem e alçada pela Política V1"] },
  "#/calculadora": { fn: de("precificacao", (m, root) => m.telaCalculadora(root, fontesZoho)), titulo: ["Calculadora de preços", "Preço mínimo para a margem alvo, já com Simples e provisão de 2%"] },
  "#/sistema/usuarios": { fn: de("usuarios", (m, root) => m.telaUsuarios(root)), titulo: ["Usuários e acessos", "Quem entra no VEOS, em qual setor, com MFA e histórico"] },
  "#/conta": { fn: de("usuarios", (m, root) => m.telaConta(root, eu)), titulo: ["Minha conta", "Seu acesso e a verificação em duas etapas"] },
  "#/sistema/exportar": { fn: de("sistema", (m, root) => m.telaExportar(root)), titulo: ["Exportar dados", "Pedidos, parcelas, estoque e Biblioteca em planilha"] },
  "#/sistema/saude": { fn: de("sistema", (m, root) => m.telaSaude(root)), titulo: ["Saúde do sistema", "Banco, arquivos, sincronização do Zoho, agendamentos e alertas"] },
  "#/sistema/validacao": { fn: de("validacao", (m, root) => m.telaValidacao(root)), titulo: ["Validação guiada", "Roteiro de teste com login real · o resultado vai para a Biblioteca"] },
  "#/historico": { fn: de("avulsas", "telaHistorico"), titulo: ["Histórico", "Orçamentos TESTE gravados e seus avisos"] },
};

// fichas e telas com endereco proprio: [endereco, (partes) => tela]. "rota" = a aba do menu que fica acesa
const UUID = "([0-9a-f-]{36})";
const DETALHES = [
  [`instalacoes/${UUID}/guia`, ([, id]) => ({ rota: "#/instalacoes", calmo: false, cabeca: false, fn: de("entrega_casa", (m, root) => m.telaGuiaDaCasa(root, id)), titulo: ["Guia da casa", "Prévia"], volta: [`#/instalacoes/${id}`, "Instalação"] })],
  [`instalacoes/${UUID}/painel`, ([, id]) => ({ rota: "#/instalacoes", calmo: false, fn: de("instalacoes", (m, root) => m.telaPainelMorador(root, id)), titulo: ["Painel do morador", "Prévia"], volta: [`#/instalacoes/${id}`, "Instalação"] })],
  [`instalacoes/${UUID}`, ([, id]) => ({ rota: "#/instalacoes", calmo: false, cabeca: false, fn: de("instalacoes", (m, root, signal) => m.telaInstalacao(root, id, signal)), titulo: ["Instalação", "Pasta técnica do imóvel"] })],
  [`contratos/${UUID}`, ([, id]) => ({ rota: "#/contratos", fn: de("contratos", (m, root) => m.telaContrato(root, id)), titulo: ["Contrato de suporte", "Cobranças mensais, situação e histórico"] })],
  [`fornecedores/${UUID}`, ([, id]) => ({ rota: "#/fornecedores", fn: de("fornecedores", (m, root) => m.telaFornecedor(root, id)), titulo: ["Fornecedor", "Dados, compras, contas a pagar e histórico"] })],
  [`clientes/${UUID}`, ([, id]) => ({ rota: "#/clientes", fn: de("clientes", (m, root) => m.telaCliente(root, id)), titulo: ["Cliente", "Dados, orçamentos, pedidos, funil e histórico"] })],
  [`orcamentos/${UUID}`, ([, id]) => ({ rota: "#/orcamentos", fn: de("orcamento", (m, root) => m.telaOrcamentoFicha(root, id)), titulo: ["Orçamento", "Itens, conferência, versões e o próximo passo"] })],
  ["estrutura/([a-z]+)", ([, aba]) => ({ ...TELAS["#/estrutura"], rota: "#/estrutura", volta: false, fn: de("estrutura", (m, root, signal) => m.telaEstrutura(root, signal, aba)) })],
  ["pendencias/([a-z]+)", ([, aba]) => ({ ...TELAS["#/pendencias"], rota: "#/pendencias", volta: false, fn: de("pendencias", (m, root, signal) => m.telaPendencias(root, signal, aba)) })],
  [`produtos/${UUID}`, ([, id]) => ({ rota: "#/produtos", fn: de("produtos", (m, root) => m.telaProduto(root, id)), titulo: ["Produto", "Nomes, variantes de origem, ficha técnica, compras e preços"] })],
  [`propostas/(?:orcamento/${UUID}|([0-9]{5,25}))`, ([, orc, zoho]) => ({ rota: orc ? "#/orcamentos" : "#/propostas", calmo: false, fn: de("proposta", (m, root) => m.telaProposta(root, orc ?? zoho)), titulo: ["Proposta comercial", "Identidade VOICE · imprimir ou salvar em PDF · envio por rascunho"], volta: orc && [`#/orcamentos/${orc}`, "Orçamento"] })],
  [`pedidos/${UUID}/aceite`, ([, id]) => ({ rota: "#/pedidos", calmo: false, fn: de("obra", (m, root) => m.telaTermoAceite(root, id)), titulo: ["Termo de aceite", "Gerado do pedido · imprimir ou salvar em PDF"], volta: [`#/pedidos/${id}`, "Pedido"] })],
  [`pedidos/${UUID}/contrato`, ([, id]) => ({ rota: "#/pedidos", calmo: false, fn: de("fluxo", (m, root) => m.telaContrato(root, id)), titulo: ["Contrato", "Gerado do pedido · imprimir ou salvar em PDF"], volta: [`#/pedidos/${id}`, "Pedido"] })],
  [`pedidos/${UUID}`, ([, id]) => ({ rota: "#/pedidos", fn: de("fluxo", (m, root) => m.telaPedido(root, id, eu)), titulo: ["Pedido", "Itens, estoque, parcelas, notas fiscais e histórico"] })],
  [`compras/${UUID}`, ([, id]) => ({ rota: "#/compras", fn: de("compras", (m, root) => m.telaCompra(root, id)), titulo: ["Compra", "Itens, recebimento, parcelas a pagar e histórico"] })],
  ["estoque/([0-9A-Za-z_-]{1,40})", ([, item]) => ({ rota: "#/estoque", fn: de("fluxo", (m, root) => m.telaItemEstoque(root, item, eu)), titulo: ["Estoque do item", "Saldo e movimentos"] })],
  [`projetos/${UUID}`, ([, id]) => ({ rota: "#/projetos", fn: de("projetos", (m, root) => m.telaProjeto(root, id)), titulo: ["Projeto", "Caixa, fases e lançamentos · avisos do CFO"] })],
  ["biblioteca/(governanca|decisoes|aprendizados|referencias|politicas|revisoes|consultar)", ([, aba]) => ({ rota: `#/biblioteca/${aba}`, fn: de("biblioteca", (m, root) => m.telaBiblioteca(root, aba, eu)), titulo: [abaDoMenu(`#/biblioteca/${aba}`) ?? "Biblioteca", "Memória institucional: decisões, aprendizados, referências, políticas e revisões"] })],
  [`biblioteca/r/${UUID}`, ([, id]) => ({ rota: "#/biblioteca/decisoes", fn: de("biblioteca", (m, root) => m.telaRegistroBiblioteca(root, id, eu)), titulo: ["Registro da Biblioteca", "Versões, fontes, pareceres e histórico"] })],
  ["zoho/(books|crm|projects)(?:/([A-Za-z0-9_]+)(?:/([0-9A-Za-z_-]+))?)?", ([, produto, modulo, id]) => ({ rota: `#/zoho/${produto}`, fn: de("zoho", (m, root) => m.telaZoho(root, ["zoho", produto, modulo, id && decodeURIComponent(id)], eu)), titulo: [`Zoho ${{ books: "Books", crm: "CRM", projects: "Projects" }[produto]}`, "Cópia completa do Zoho dentro do VEOS · sincronização automática"], volta: ["#/integracoes", "Integrações"] })],
  // ?registro=<id> abre o registro direto (ex.: item de pos-venda na ficha do cliente)
  ["setor/([a-z]+)(?:/([a-z]+))?", ([, id, aba]) => { const s = CATALOGO.find((x) => x.id === id); return s && { rota: `#/setor/${id}`, fn: de("setor", (m, root, signal) => m.telaSetor(root, id, signal, aba)), titulo: [s.nome, s.missao], volta: false }; }],
].map(([endereco, montar]) => [new RegExp(`^#/${endereco}$`), montar]);
const abaDoMenu = (href) => menu.flatMap((s) => s.itens).find((i) => i.href === href)?.rotulo;

/** Endereco -> tela. Endereco desconhecido cai na conversa. */
function resolver(hash) {
  const base = hash.split("?")[0];
  if (base === "#/inicio" && rotaInicial(eu?.papel) !== "#/inicio") return { rota: "#/ia", ...TELAS["#/ia"] };
  if (TELAS[base]) return { rota: base, ...TELAS[base] };
  for (const [re, montar] of DETALHES) { const achou = re.exec(base), tela = achou && montar(achou); if (tela) return tela; }
  const inicial = rotaInicial(eu?.papel);
  return { rota: inicial, ...TELAS[inicial] };
}
/** Adianta o codigo de uma tela que a pessoa provavelmente vai abrir. */
const adiantar = (href) => { const { arquivo } = resolver(href).fn; if (arquivo) carregar(arquivo).catch(() => {}); };

// ---------------------------------------------------------------- moldura
const gaveta = setupDrawer({ sidebar: document.getElementById("sidebar"), toggle: document.getElementById("menu-toggle"), backdrop: document.getElementById("backdrop"), sempre: true });
voltarFecha(document.getElementById("sidebar"), () => document.getElementById("sidebar").classList.contains("is-open"), () => gaveta.close());

function montarMoldura() {
  menu = menuDoPerfil(eu.papel);
  marcar = montarMenu({ nav: el.nav, rodape: el.status }, menu, eu, { buscar: () => { gaveta.close(false); buscar(); }, aoSair: async () => { await sair(); entrar(); } });
  // "+ Novo": o que mais se cria no dia a dia
  const lista = h("div", { class: "novo-menu", role: "menu", id: "novo-menu", hidden: true }, NOVOS.filter(([, , , p]) => !p || p.includes(eu.papel)).map(([href, t, sub]) => h("a", { href, role: "menuitem", class: "novo-item" }, h("strong", null, t), h("small", null, sub))));
  const botao = h("button", { class: "btn btn-ghost novo-botao", type: "button", "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": "novo-menu", title: "Criar" }, icone("mais"), h("span", null, "Novo"));
  abrirNovo = (abrir) => { lista.hidden = !abrir; botao.setAttribute("aria-expanded", String(abrir)); if (abrir) lista.querySelector("a")?.focus({ focusVisible: false }); };
  botao.addEventListener("click", () => abrirNovo(lista.hidden));
  lista.addEventListener("click", () => abrirNovo(false));
  lista.addEventListener("keydown", (e) => {
    const itens = [...lista.children], passo = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (passo) { e.preventDefault(); itens.at((itens.indexOf(document.activeElement) + passo) % itens.length).focus(); }
  });
  el.novo.replaceChildren(botao, lista);
}
let abrirNovo = () => {};
document.addEventListener("click", (e) => { if (!el.novo.contains(e.target)) abrirNovo(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && el.novo.querySelector("[aria-expanded='true']")) { abrirNovo(false); el.novo.querySelector("button").focus(); } });

/** O nome da tela, no topo da pagina, na barra e na janela. `ficha` = o nome do registro aberto (o VEOS sugere pedidos com ele). */
function intitular(nome, explica, ficha = "") {
  el.titulo.textContent = nome; el.titulo.title = explica; el.sub.textContent = explica; el.titulo.dataset.ficha = ficha;
  el.nome.textContent = nome === el.onde.textContent ? "" : nome;
  document.title = `${nome} · VEOS`;
}
// a ficha terminou de carregar: diz o nome do que abriu e entrega os botoes dela (js/ui/titulo.js)
el.view.addEventListener("veos:titulo", (e) => {
  const { nome, explica, acoes } = e.detail;
  intitular(nome, explica, nome); el.sub.className = explica ? "tela-sub" : "sr-only";
  el.acoes.replaceChildren(...[acoes].filter(Boolean));
  e.preventDefault();
});

/** Titulo, volta, abas e menu da tela que esta entrando. */
function vestir(tela, signal, nome = tela.titulo[0]) {
  const area = secaoDaRota(tela.rota, menu), aba = abaDaRota(tela.rota, area), corpo = document.body.classList;
  // area com o mesmo nome da primeira aba (Hoje): a aba ja diz
  el.onde.textContent = area?.itens.length > 1 && area.itens[0].rotulo === area.rotulo ? "" : area?.rotulo ?? "VEOS";
  el.sub.className = "sr-only"; el.acoes.replaceChildren();
  intitular(nome, tela.titulo[1], nome === tela.titulo[0] ? "" : nome);
  corpo.remove("tela-entrar");
  corpo.toggle("tela-inicio", tela.rota === "#/ia");
  corpo.toggle("sem-cabeca", tela.cabeca === false);
  document.body.dataset.rota = tela.rota.slice(2).replaceAll("/", "-");
  // ficha ou subtela: um toque para voltar para a lista de onde ela vem
  const [href, rotulo] = tela.volta === false ? [] : tela.volta || (aba && rotaBase() !== aba ? [aba, abaDoMenu(aba)] : []); // false: as abas da propria tela ja voltam
  el.volta.hidden = !href;
  if (href) { el.volta.href = href; el.volta.replaceChildren(icone("voltar"), rotulo); }
  montarAbas(el.subnav, ["#/ia", "#/inicio"].includes(tela.rota) ? null : area, aba, signal);
  marcar(area, aba);
  arrumarDoca(tela.rota);
  lembrarTela(aba);
  gaveta.close(false);
}
// veio da propria lista: volta na historia, para achar a lista no mesmo ponto e com o mesmo filtro
el.volta.addEventListener("click", (e) => {
  const antes = window.navigation?.entries?.()[navigation.currentEntry.index - 1]?.url;
  if (antes && new URL(antes).hash.split("?")[0] === el.volta.getAttribute("href")) { e.preventDefault(); history.back(); }
});

// ---------------------------------------------------------------- troca de tela
let naTela = null, pedida = null; // AbortController da tela aberta e da que esta entrando
// tocou no nome de um registro: a ficha ja abre com esse nome no titulo, e ele voa da linha para o topo
let tocado = null;
addEventListener("click", (e) => { const a = e.target instanceof Element && e.target.closest(".nome-codigo a[href^='#/']"); tocado = a ? { a, href: a.getAttribute("href"), nome: a.textContent.trim() } : null; }, { capture: true });
const pontos = new Map(); // ponto da rolagem em cada passo da historia
const passo = () => window.navigation?.currentEntry?.key ?? null;
let aqui = null;
history.scrollRestoration = "manual";
// rolou: guarda o ponto e, quando o titulo grande sai da vista, o nome da tela sobe para a barra
addEventListener("scroll", () => { if (aqui) pontos.set(aqui, scrollY); document.body.classList.toggle("rolou", scrollY > 56); }, { passive: true });

/** Voltou para uma tela: devolve a rolagem assim que o conteudo cresce ate aquele ponto (ou a pessoa mexe antes). */
function voltarAoPonto(root, y, signal) {
  if (!y) return;
  const olho = new ResizeObserver(() => { if (document.documentElement.scrollHeight - innerHeight >= y - 4) { scrollTo({ top: y, behavior: "instant" }); parar(); } });
  const parar = () => { olho.disconnect(); clearTimeout(limite); }, limite = setTimeout(parar, 6000);
  olho.observe(root);
  for (const ev of ["wheel", "touchmove", "keydown"]) addEventListener(ev, parar, { signal, once: true, passive: true });
  signal.addEventListener("abort", parar);
}

/** Enquanto a tela nao tem nada para mostrar (nem que ja tenha criado as caixas vazias), o esqueleto segura o lugar; ele sai com o
 *  primeiro conteudo. Devolve a funcao que o tira. */
function segurarLugar(root, signal) {
  const espera = esqueleto(5, "Abrindo…"), vazia = () => !root.innerText.trim() && !root.querySelector("canvas, img, input, select, textarea");
  let olho;
  const tirar = () => { clearTimeout(hora); olho?.disconnect(); espera.remove(); }, hora = setTimeout(() => {
    if (signal.aborted || !vazia()) return;
    root.before(espera);
    olho = new MutationObserver(() => { if (!vazia()) tirar(); });
    olho.observe(root, { childList: true, subtree: true, characterData: true });
  }, 160);
  signal.addEventListener("abort", tirar);
  return tirar;
}

async function navegar() {
  if (!eu) return;
  const tela = resolver(location.hash), y = pontos.get(passo()) ?? 0, veio = tocado?.href === location.hash && tela.cabeca !== false ? tocado : null;
  tocado = null;
  pedida?.abort();
  const controle = pedida = new AbortController(), { signal } = controle;
  // o codigo da tela quase sempre ja esta aqui; se demorar, a moldura troca agora e o esqueleto avisa
  if (tela.fn.arquivo && !modulos.has(tela.fn.arquivo)) await Promise.race([carregar(tela.fn.arquivo).catch(() => {}), pausa(180)]);
  await cenario;
  if (signal.aborted) return;
  const root = h("div", { class: "stack view-enter entrando" });
  let abrindo, tirarEspera;
  el.titulo.style.viewTransitionName = "";
  if (veio) veio.a.style.viewTransitionName = "ficha";
  await transicao(() => {
    if (signal.aborted) return; // outra tela foi pedida enquanto esta esperava a vez
    if (veio) el.titulo.style.viewTransitionName = "ficha";
    naTela?.abort(); // so agora: a tela que sai fica inteira ate a troca
    naTela = controle;
    aqui = passo();
    vestir(tela, signal, veio?.nome);
    el.view.replaceChildren(root);
    scrollTo({ top: 0, behavior: "instant" });
    if (tela.calmo !== false) acalmar(root, { rota: `${tela.rota} ${tela.titulo[0]}`, titulo: () => [tela.repete, el.titulo.textContent], toque: el.main, signal });
    if (!el.abertura.isConnected) el.main.focus({ preventScroll: true });
    abrindo = (async () => tela.fn(root, signal))(); // o que a tela desenha na hora ja entra na passagem
    abrindo.catch(() => {}); // o erro e tratado logo abaixo
    tirarEspera = segurarLugar(root, signal);
    pronto();
  });
  voltarAoPonto(root, y, signal);
  try { await abrindo; } catch (e) {
    if (signal.aborted) return;
    if (e instanceof ApiError && e.status === 401) return iniciar("Sua sessão expirou. Entre novamente.");
    if (e instanceof FalhaDeCodigo && recarregar()) return;
    const deNovo = h("button", { class: "btn", type: "button" }, icone("repetir"), "Tentar de novo");
    deNovo.addEventListener("click", () => (e instanceof FalhaDeCodigo ? location.reload() : navegar()));
    root.append(h("div", { class: "tela-falhou" }, errorNotice(`Não foi possível abrir esta tela: ${e.message}`), deNovo));
  } finally { setTimeout(() => tirarEspera?.(), 12_000); } // a tela que busca os dados por conta propria ainda pode estar vazia
  if (signal.aborted) return;
  signal.addEventListener("abort", enableMotion(root));
  setTimeout(() => root.classList.remove("entrando"), 900); // dai em diante, o que a tela redesenha troca no lugar
}
/** Tela que nao carregou (site atualizado com o painel aberto, por exemplo): recarrega uma vez, no mesmo endereco. */
function recarregar() {
  const antes = Number(sessionStorage.getItem("veos.recarregou") ?? 0);
  if (Date.now() - antes < 60_000) return false;
  sessionStorage.setItem("veos.recarregou", String(Date.now()));
  location.reload();
  return true;
}

// ---------------------------------------------------------------- entrada
// o logo e o nome terminam de se escrever antes de a abertura sair (css/abertura.css). Nunca prende: sem animacao nao ha o que
// esperar, e com a aba escondida (o navegador para o desenho) o tempo tem limite
const escrita = () => Promise.race([document.getElementById("ab-fim")?.getAnimations()[0]?.finished.then(() => pausa(150)), pausa(1800)]).catch(() => {});
// os estilos e o desenho do nucleo chegam em paralelo com o codigo: a primeira tela espera por eles para nao piscar
const cenario = Promise.all([Promise.race([nucleoPronto, pausa(700)]), ...[...document.querySelectorAll("link[rel='stylesheet']")].map((l) => l.sheet || new Promise((r) => { l.addEventListener("load", r); l.addEventListener("error", r); }))]).then(escrita);
/** A abertura (index.html) sai de cena quando ha o que mostrar; js/partida.js para de vigiar. */
function pronto() {
  if (!el.abertura.isConnected || el.abertura.classList.contains("saindo")) return;
  if (document.body.dataset.rota === "inicio") deslizar();
  else el.abertura.remove();
  dispatchEvent(new Event("veos:pronto"));
}
/** Depois da abertura, o painel entra pela lateral: a abertura sai para o lado do menu (css/inicio.css). */
function deslizar() {
  const fim = () => { el.abertura.remove(); document.body.classList.remove("ini-entrando"); };
  el.abertura.classList.add("saindo");
  document.body.classList.add("ini-entrando");
  setTimeout(fim, 750);
}
/** Moldura vazia para o login e o codigo do app. */
async function cenaDeEntrada(desenhar) {
  pedida?.abort();
  const controle = pedida = new AbortController();
  eu = null; vez += 1;
  await cenario;
  await transicao(() => {
    if (controle.signal.aborted) return;
    naTela?.abort();
    naTela = controle;
    pararAssistente();
    pararFaixa();
    gaveta.close(false);
    document.title = "Entrar · VEOS";
    el.titulo.textContent = "Entrar";
    document.body.className = "tela-entrar";
    el.nav.replaceChildren(); el.status.replaceChildren(); el.novo.replaceChildren(); el.subnav.hidden = true;
    desenhar(controle.signal);
    pronto();
  });
}
const entrar = (mensagem) => cenaDeEntrada((signal) => telaEntrar(el.view, signal, mensagem));
const pedirCodigo = () => cenaDeEntrada((signal) => telaCodigo(el.view, signal, { aoEntrar: () => iniciar(), aoSair: async () => { await sair(); entrar(); } }));

let vez = 0; // sair ou entrar de novo cancela a conferencia que estava em curso
async function iniciar(mensagem) {
  const erroDoLink = capturarRetornoDoLink();
  if (!temSessao()) return entrar(mensagem || erroDoLink);
  const minha = ++vez;
  // o VEOS abre na hora com quem entrou por ultimo neste aparelho; o servidor confere em seguida (e so ele libera dados)
  const guardado = mensagem ? null : perfilGuardado();
  if (guardado) comecar(guardado);
  let perfil;
  for (let n = 0; !perfil; n++) {
    try { perfil = await api.me(); } catch (e) {
      if (minha !== vez) return;
      if (e.status === 403 && e.message === "mfa_necessario") return pedirCodigo();
      if (e.status >= 400 && e.status < 500 && ![408, 429].includes(e.status)) {
        await sair();
        return entrar(e.status === 403 ? "Este e-mail não tem acesso ao VEOS. Fale com a direção." : mensagem ?? e.message);
      }
      // sem internet ou servidor fora: ninguem e deslogado, tenta de novo sozinho
      dispatchEvent(new CustomEvent("veos:sem-servidor"));
      await pausa(Math.min(15_000, 1500 * 2 ** n));
    }
    if (minha !== vez) return;
  }
  guardarPerfil(perfil);
  vozDaConta(perfil.voz);
  if (guardado && guardado.user_id === perfil.user_id && guardado.papel === perfil.papel && guardado.nome === perfil.nome) { eu = perfil; return; }
  comecar(perfil);
}

function comecar(perfil) {
  eu = perfil;
  montarMoldura();
  iniciarAvisos();
  iniciarFaixa();
  iniciarAssistente(eu);
  // o icone instalado antes de 29/12/2026 ainda aponta para #/ia: abrir o VEOS leva ao painel (recarregar a pagina fica onde estava)
  const antigo = rotaBase() === "#/ia" && !location.hash.includes("?") && el.abertura.isConnected && performance.getEntriesByType("navigation")[0]?.type !== "reload";
  if (!rotaBase() || antigo) history.replaceState(null, "", rotaInicial(eu.papel));
  // os numeros do painel comecam a vir enquanto o logo se escreve
  if (rotaBase() === "#/inicio" && rotaInicial(eu.papel) === "#/inicio") carregar("inicio").then((m) => m.adiantarInicio()).catch(() => {});
  navegar();
  conferirTour();
  // com a tela pronta, adianta o que a pessoa mais abre
  const folga = window.requestIdleCallback ?? ((f) => setTimeout(f, 1500));
  folga(() => { for (const href of [...telasRecentes(menu, 3).map((t) => t.href), "#/hoje", "#/radar", "#/mensagens"]) adiantar(href); import("./ui/modo_voz.js").catch(() => {});
    import("./ui/descanso.js").then((m) => m.iniciarDescanso(() => eu)).catch(() => {}); }); // VEOS aberto sem ninguem usando
}

/** Primeiro acesso da direcao: o tour guiado abre uma vez neste aparelho; depois ele fica no menu Hoje. */
async function conferirTour() {
  if (eu.papel !== "direcao" || localStorage.getItem("veos.tour_visto") || sessionStorage.getItem("tour_checado")) return;
  try {
    const { estado } = await api.tourEstado();
    sessionStorage.setItem("tour_checado", "1");
    if (estado?.concluido_em || estado?.dispensado_ate) return;
    localStorage.setItem("veos.tour_visto", "1");
    if (rotaBase() === rotaInicial(eu.papel) && !document.querySelector("dialog[open]")) location.hash = "#/tour";
  } catch { /* sem tour: segue no VEOS normalmente */ }
}

// ---------------------------------------------------------------- atalhos
addEventListener("hashchange", navegar);
// passou o mouse ou encostou o dedo num link: o codigo da tela ja vem vindo
addEventListener("pointerover", (e) => { const a = eu && e.target instanceof Element && e.target.closest("a[href^='#/']"); if (a) adiantar(a.getAttribute("href")); }, { passive: true });
addEventListener("keydown", (e) => { if (eu && e.ctrlKey && e.code === "Space") { e.preventDefault(); if (!e.repeat) abrirVoz(); } });
// busca global: todas as telas do perfil (mapa de navegacao), atalhos de criacao e os setores
// (V9 de 23/12/2026) so o que o perfil abre: "Novo:" pelos papeis do atalho e os setores que a API libera para o papel
const SETOR_RESTRITO = { financas: ["direcao", "financas"], pessoas: ["direcao", "pessoas"] };
const setorNaBusca = (id) => (eu?.papel === "secretaria" ? id === "secretaria" : !SETOR_RESTRITO[id] || SETOR_RESTRITO[id].includes(eu?.papel));
const telasDaBusca = () => [...itensDeBusca(menu), ...NOVOS.filter(([, , , p]) => !p || p.includes(eu?.papel)).map(([href, t]) => ({ titulo: `Novo: ${t}`, href, tipo: "Criar", extra: "novo" })),
  ...CATALOGO.filter((s) => setorNaBusca(s.id)).map((s) => ({ titulo: s.nome, codigo: s.sigla, href: `#/setor/${s.id}`, tipo: "Setor", extra: `setor ${s.sigla}` }))];
const buscar = () => { if (eu) abrirBusca(telasDaBusca, { recentes: telasRecentes(menu, 4), pedir }); };
ligarAtalhos(buscar);
vigiarTeclado();
document.getElementById("busca-botao").addEventListener("click", buscar);
// "Pular para o conteudo": so leva o foco (um # no endereco trocaria de tela)
document.querySelector(".skip-link").addEventListener("click", (e) => { e.preventDefault(); el.main.focus(); });
ligarLuz(".hj-num, .hj-foco, .stat, .cartao-luz");
ligarLinhas(el.view);
ligarEscolhas();
abasAVista(el.view);
tabelasQueCabem(el.view);
// PWA: instalavel no celular; o service worker so guarda os arquivos do site (nunca dados)
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
iniciar();
