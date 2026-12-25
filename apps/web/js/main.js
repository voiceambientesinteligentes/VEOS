// VEOS online: login, moldura e telas. Reutiliza estilos e componentes do portal
// local (copiados no build) e fala somente com a Edge Function "api" do Supabase.
import { api, ApiError } from "./data/api.js";
import { capturarRetornoDoLink, enviarLink, sair, token } from "./auth.js";
import { formatBRL, formatDateTime } from "./domain/format.js";
import { clear, errorNotice, field, h, panel, stamp, table } from "./ui/dom.js";
import { enableMotion } from "./ui/motion.js";
import { setupDrawer } from "./ui/shell.js";
import { renderVigia } from "./ui/views/cfo_vigia.js";
import { atividadeDoRadar, renderOrbita } from "./ui/views/orbita.js";
import { renderIA } from "./ui/views/ia.js";
import { telaProjeto, telaProjetos } from "./ui/views/projetos.js";
import { telaSetor } from "./ui/views/setor.js";
import { telaRadar } from "./ui/views/radar.js";
import { telaConselho } from "./ui/views/conselho.js";
import { telaManualDono } from "./ui/views/manual_dono.js";
import { telaCrmVeos } from "./ui/views/crm_veos.js";
import { telaAlexa } from "./ui/views/alexa.js";
import { telaEmail } from "./ui/views/email.js";
import { telaCalculadora, telaNegociacao } from "./ui/views/precificacao.js";
import { telaIntegracoes } from "./ui/views/integracoes.js";
import { PRODUTOS, telaZoho } from "./ui/views/zoho.js";
import { telaContrato, telaEstoque, telaItemEstoque, telaPedido, telaPedidos, telaRecebimentos } from "./ui/views/fluxo.js";
import { telaBiblioteca, telaRegistroBiblioteca } from "./ui/views/biblioteca.js";
import { telaValidacao } from "./ui/views/validacao.js";
import { telaPainel } from "./ui/views/painel.js";
import { telaTermoAceite } from "./ui/views/obra.js";
import { telaProposta, telaPropostas } from "./ui/views/proposta.js";
import { telaMensagens } from "./ui/views/mensagens.js";
import { telaIndependencia } from "./ui/views/independencia.js";
import { telaDiretores } from "./ui/views/diretores.js";
import { telaDiagnosticoCfo, telaFormularioCfo, telaPrecosCfo } from "./ui/views/cfo.js";
import { telaCaixa, telaFechamento, telaFluxo13, telaIndicadores, telaRecorrentes } from "./ui/views/caixa.js";
import { telaEstoqueEstrategico, telaPlano } from "./ui/views/estrategia.js";
import { telaPainelDono } from "./ui/views/painel_dono.js";
import { telaSetorComercial } from "./ui/views/comercial.js";
import { telaPendencias } from "./ui/views/pendencias.js";
import { telaEstrutura } from "./ui/views/estrutura.js";
import { telaCliente, telaClientes } from "./ui/views/clientes.js";
import { telaFunil } from "./ui/views/funil.js";
import { telaInstalacao, telaInstalacoes, telaPainelMorador } from "./ui/views/instalacoes.js";
import { telaFornecedor, telaFornecedores } from "./ui/views/fornecedores.js";
import { telaContrato as telaContratoSuporte, telaContratos } from "./ui/views/contratos.js";
import { telaNovoOrcamento, telaOrcamentoFicha, telaOrcamentos } from "./ui/views/orcamento.js";
import { telaContatoRapido, telaConteudo, telaModelos, telaModelosWhatsapp, telaProspeccao } from "./ui/views/captacao.js";
import { telaOperar } from "./ui/views/operar.js";
import { telaPendentesProdutos, telaProduto, telaProdutos, telaRevisaoProdutos } from "./ui/views/produtos.js";
import { iniciarAvisos } from "./ui/notificar.js";
import { abrirBusca, ligarAtalhos } from "./ui/busca_global.js";
import { telaCompra, telaCompras, telaContasPagar, telaNovaCompra } from "./ui/views/compras.js";
import { telaAcessos, telaExportar, telaSaude } from "./ui/views/sistema.js";
import { telaEntrevista } from "./ui/views/entrevista.js";
import { telaGestao } from "./ui/views/gestao.js";
import { telaTour } from "./ui/views/tour.js";
import { telaCadastros } from "./ui/views/cadastros.js";
import { telaAgenda } from "./ui/views/agenda.js";
import { formCodigoMfa, telaConta, telaUsuarios } from "./ui/views/usuarios.js";
import { CATALOGO } from "./data/catalogo.js";
import { abaDaRota, itensDeBusca, menuDoPerfil, NOVOS, secaoDaRota } from "./data/navegacao.js";
import { icone } from "./ui/icones.js";
import { telaHoje } from "./ui/views/hoje.js";
import { iniciarAssistente, pararAssistente } from "./ui/assistente.js";
import { acalmar } from "./ui/calma.js";

// A empresa usa dados reais: o selo TESTE so existe para os robos de teste (nao aparece na tela do dia a dia).
const testTag = () => null;
const el = {
  view: document.getElementById("view"),
  nav: document.getElementById("nav"),
  status: document.getElementById("sidebar-status"),
  main: document.getElementById("conteudo"),
  title: document.getElementById("view-title"),
  sub: document.getElementById("view-sub"),
  novo: document.getElementById("novo"),
  subnav: document.getElementById("subnav"),
  celular: document.getElementById("barra-celular"),
};
let menu = [];
const SITUACAO = { OK: ["OK", "ok"], REVISAR: ["Revisar", "warn"], BLOQUEAR_ENVIO: ["Não enviar", "risk"] };
let eu = null;
// Fontes automaticas da Negociacao ao Vivo (Zoho); a tela funciona sem elas.
const fontesZoho = { rbt12: api.zohoRbt12, orcamentos: api.zohoOrcamentos, orcamento: api.zohoOrcamento, salvarProposta: api.criarRegistro, salvarOrcamento: api.comercialOrcamentoCriar, criarPedido: api.fluxoCriarPedido, consultarPrecedentes: api.bibConsultar };
const rotaBase = () => location.hash.split("?")[0];
let atual = null;


// ---------------------------------------------------------------- telas
async function telaOrbita(root, signal) {
  const [{ setores, diretores }, radar] = await Promise.all([api.setores(), api.radar()]);
  const atividade = atividadeDoRadar(setores, radar);
  renderOrbita(root, { setores, diretores, atividade, signal });
}

async function telaVisao(root) {
  const { setores, diretores } = await api.setores();
  const porSetor = Object.fromEntries(diretores.map((d) => [d.setor_id, d]));
  root.append(
    panel(
      { title: `Olá, ${eu.nome}`, subtitle: `Acesso: ${eu.papel} · ${eu.email}. Tudo começa vazio: preencha pelo Tour guiado e pelos botões "+ Adicionar".`, actions: testTag() },
      h("p", null, "Disponível online agora: avisos do CFO sobre orçamentos (sistema vivo) e o histórico gravado. As conversas com os diretores dependem de IA no servidor (decisão de orçamento pendente)."),
    ),
    panel(
      { title: "Setores e diretores", subtitle: "Cadastro no banco do VEOS. A personalidade de cada diretor será definida com a direção." },
      table({
        caption: "Setores ativos",
        head: ["Sigla", "Setor", "Diretor", "Função"],
        rows: setores.map((s) => [s.sigla, s.nome, porSetor[s.id]?.nome ?? "—", s.descricao]),
      }),
    ),
  );
}

function telaAvisos(root, signal) {
  renderVigia(root, {
    signal,
    subtitulo: "Sistema vivo: ao salvar, o CFO confere soma, custos, margem, alçada e ticket pela Política V1, e o orçamento TESTE fica registrado com os avisos. Nada é aprovado.",
  });
}

async function telaHistorico(root) {
  const { orcamentos } = await api.orcamentos();
  const linhas = orcamentos.map((o) => {
    const sit = o.avisos[0]?.situacao;
    const [rotulo, tom] = SITUACAO[sit] || ["—", "neutral"];
    const pior = ["CRITICO", "ALTO", "MEDIO", "INFO"].find((s) => o.avisos.some((a) => a.severidade === s));
    return [formatDateTime(o.criado_em), o.codigo, formatBRL(String(o.valor_total_informado)), stamp(rotulo, tom), `${o.avisos.length}${pior ? ` (pior: ${pior})` : ""}`];
  });
  root.append(
    panel(
      { title: "Orçamentos registrados", subtitle: "Últimos 20. O histórico de avisos não pode ser alterado nem apagado.", actions: testTag() },
      linhas.length
        ? table({ caption: "Orçamentos TESTE", head: ["Quando", "Código", "Total informado", "Situação", "Avisos"], rows: linhas })
        : h("p", { class: "result-empty" }, "Nenhum orçamento salvo ainda. Use a tela Avisos do CFO."),
    ),
  );
}

const consulta = () => new URLSearchParams(location.hash.split("?")[1] ?? "");
const TELAS = {
  "#/hoje": { fn: (root, signal) => telaHoje(root, eu, signal), titulo: ["Hoje", "O que precisa de você agora"], calmo: false },
  "#/operar": { fn: (root) => telaOperar(root), titulo: ["Começar a operar", "Do primeiro contato ao pedido entregue: o que já está feito e a ferramenta de cada etapa"] },
  "#/funil": { fn: (root) => telaFunil(root, eu), titulo: ["Funil comercial", "Leads e negócios por etapa, com a agenda de atividades e o lembrete de cada follow-up"] },
  "#/clientes": { fn: (root) => telaClientes(root), titulo: ["Clientes", "Cadastro de clientes da VOICE: contato, obra, origem e tudo o que foi orçado"] },
  "#/orcamentos": { fn: (root) => telaOrcamentos(root, consulta().get("aba") === "zoho" ? "zoho" : "veos"), titulo: ["Orçamentos", "Do rascunho ao pedido: PDF, envio, aceite e versões"] },
  "#/orcamentos/novo": { fn: (root) => telaNovoOrcamento(root, { clienteId: consulta().get("cliente"), zohoId: consulta().get("zoho"), editarId: consulta().get("editar") }), titulo: ["Novo orçamento", "Cliente, ambientes, produtos do catálogo e mão de obra · margem e alçada ao vivo"] },
  "#/contato": { fn: (root) => telaContatoRapido(root, eu), titulo: ["Contato rápido", "Quem chegou vira lead em 30 segundos; a cadência cuida do primeiro contato"] },
  "#/prospeccao": { fn: (root) => telaProspeccao(root), titulo: ["Prospecção", "Arquitetos, designers, construtoras e lojas: onde achar, como abordar e o registro do alvo"] },
  "#/modelos": { fn: (root) => telaModelos(root), titulo: ["Modelos de e-mail", "Chamadas prontas para arquitetos: cada uma responde a uma dúvida e convida para uma reunião"] },
  "#/whatsapp": { fn: (root) => telaModelosWhatsapp(root), titulo: ["Modelos de WhatsApp", "Mensagens curtas para arquitetos, prontas para abrir no WhatsApp"] },
  "#/conteudo": { fn: (root) => telaConteudo(root), titulo: ["Calendário do Instagram", "Pautas com legenda, roteiro e hashtags; cada post vira conteúdo no Marketing"] },
  "#/crm-veos": { fn: telaCrmVeos, titulo: ["CRM VEOS", "O CRM que substitui o Zoho e como ele conversa com o VEOS"] },
  "#/manual-dono": { fn: telaManualDono, titulo: ["Manual do dono", "Como comandar o VEOS: o que pedir, onde e o que sempre volta para você"] },
  "#/email": { fn: telaEmail, titulo: ["Gestão de e-mail", "E-mails recebidos, caixa de saída, modelos, clientes e a conexão do envio"] },
  "#/alexa": { fn: telaAlexa, titulo: ["Alexa por cliente", "E-mail da VOICE, roteiro com os nomes e rotinas padrão e a situação da implantação de cada casa"] },
  "#/radar": { fn: telaRadar, titulo: ["Radar", "Alertas e tarefas de todos os setores"] },
  "#/conselho": { fn: telaConselho, titulo: ["Conselho consultivo", "Os diretores especialistas da VOICE"] },
  "#/ia": { fn: (root, signal) => renderIA(root, signal, eu), titulo: ["IA VEOS", "Converse com os diretores por voz ou texto"], calmo: false },
  "#/orbita": { fn: telaOrbita, titulo: ["Órbita", "Os setores em órbita do VEOS"], calmo: false },
  "#/visao": { fn: (root) => (["direcao", "financas"].includes(eu.papel) ? telaPainel(root, { ano: consulta().get("ano"), de: consulta().get("de"), ate: consulta().get("ate") }) : telaVisao(root)), titulo: ["Visão geral", "Painel executivo: vendas, faturamento, caixa, funil e alertas"] },
  "#/agenda": { fn: (root) => telaAgenda(root, eu), titulo: ["Agenda", "Compromissos da agenda do Google: hoje e a semana"] },
  "#/tour": { calmo: false, fn: (root) => telaTour(root, eu), titulo: ["Tour guiado", "Preencha, passo a passo, o que o VEOS precisa para funcionar. A empresa começa zerada."] },
  "#/cadastros": { fn: (root) => telaCadastros(root, eu), titulo: ["Cadastros internos", "Pessoas, treinamentos, equipamentos, contratos e outros registros da empresa. Tudo começa vazio: use + Adicionar."] },
  "#/gestao": { fn: (root) => telaGestao(root, eu, consulta().get("aba") ?? "caixa"), titulo: ["Gestão interna", "Demandas, atas, metas da semana e exceções: o trabalho interno das nove diretorias"] },
  "#/entrevista": { fn: (root) => telaEntrevista(root), titulo: ["Entrevista da empresa", "Responda no seu ritmo: as respostas ficam salvas e valem junto com as do ChatGPT"] },
  "#/pendencias": { fn: (root, signal) => telaPendencias(root, signal), titulo: ["Pendências do projeto", "O que já foi feito, o que falta e os próximos passos, diretor por diretor"] },
  "#/estrutura": { fn: (root, signal) => telaEstrutura(root, signal), titulo: ["Estrutura da empresa", "Organograma da VOICE e o que cada cargo faz todo dia, semana e mês"] },
  "#/painel-dono": { fn: telaPainelDono, titulo: ["Painel do dono", "Quanto vender, como está indo, o que falta e a quem perguntar"] },
  "#/comercial": { fn: telaSetorComercial, titulo: ["Setor comercial", "Captação, atendimento, follow-up e pós-venda: canais, cadências, metas e base real"] },
  "#/plano": { fn: telaPlano, titulo: ["Plano da VOICE", "Metas, ações e rotinas propostas pelos diretores e decididas por você"] },
  "#/cfo/caixa": { fn: telaCaixa, titulo: ["Caixa e extrato", "Contas da empresa, extrato bancário, conciliação e plano de contas"] },
  "#/cfo/recorrentes": { fn: telaRecorrentes, titulo: ["Contas fixas e dívidas", "Recorrentes que viram contas a pagar todo mês"] },
  "#/cfo/fluxo": { fn: telaFluxo13, titulo: ["Fluxo de 13 semanas", "Saldo real + a receber − a pagar − imposto, semana a semana"] },
  "#/cfo/fechamento": { fn: telaFechamento, titulo: ["Fechamento do mês", "DRE gerencial pelo extrato classificado"] },
  "#/cfo/indicadores": { fn: telaIndicadores, titulo: ["Indicadores da Política", "Os indicadores da Política V1 com fórmula, meta e fonte"] },
  "#/cfo/estoque": { fn: telaEstoqueEstrategico, titulo: ["Estoque estratégico", "Itens mais usados, lote sugerido e o momento do dólar"] },
  "#/cfo/diagnostico": { fn: telaDiagnosticoCfo, titulo: ["Diagnóstico dos orçamentos", "CFO: desconto, mão de obra, imposto e margem de cada orçamento aceito"] },
  "#/cfo/precos": { fn: telaPrecosCfo, titulo: ["Preço dos produtos e da hora", "CFO: preço mínimo pela Política V1 com custo real de importação"] },
  "#/cfo/formulario": { fn: telaFormularioCfo, titulo: ["Formulário do CFO", "O que o CFO precisa saber de você para preço, mão de obra e dívidas"] },
  "#/cfo": { fn: telaAvisos, titulo: ["Avisos de orçamento", "Vigia: orçamento salvo → avisos do CFO com regra e fonte"] },
  "#/projetos": { fn: telaProjetos, titulo: ["Projetos e caixa", "Setor Financeiro · exposição e cobertura por fase"] },
  "#/pedidos": { fn: telaPedidos, titulo: ["Pedidos", "Orçamento aceito → estoque → parcelas → nota fiscal → recebimento"] },
  "#/instalacoes": { fn: telaInstalacoes, titulo: ["Instalações", "A pasta técnica de cada imóvel"] },
  "#/estoque": { fn: (root) => telaEstoque(root, eu), titulo: ["Estoque", "Saldo físico, reservas dos pedidos e custo médio"] },
  "#/sistema/acessos": { fn: telaAcessos, titulo: ["Acessos a dados pessoais", "LGPD: quem abriu fichas de clientes, pedidos e exportações"] },
  "#/produtos": { fn: telaProdutos, titulo: ["Catálogo de produtos", "Catálogo próprio do VEOS: fotos, ficha técnica, compras e preços"] },
  "#/produtos/revisao": { fn: telaRevisaoProdutos, titulo: ["Revisar produtos", "Possíveis duplicados com o Zoho e agrupamentos a conferir"] },
  "#/produtos/pendentes": { fn: telaPendentesProdutos, titulo: ["Cadastro pendente", "Produtos que entraram em orçamentos sem cadastro no catálogo"] },
  "#/sistema/independencia": { fn: telaIndependencia, titulo: ["Independência do Zoho", "Uso real por módulo, cobertura do VEOS e roteiro de desligamento"] },
  "#/diretores": { calmo: false, fn: telaDiretores, titulo: ["Perguntar aos diretores", "Respostas da IA na voz de cada diretor, pelo manual de atuação e com as contas feitas pelo VEOS"] },
  "#/mensagens": { fn: telaMensagens, titulo: ["Caixa de saída", "Mensagens preparadas: você revisa, envia e marca como enviada"] },
  "#/propostas": { fn: telaPropostas, titulo: ["Propostas", "Proposta comercial em PDF a partir do orçamento do Zoho"] },
  "#/contratos": { fn: (root) => telaContratos(root), titulo: ["Contratos de suporte", "Receita recorrente: contrato, cobrança mensal e previsão de caixa"] },
  "#/fornecedores": { fn: (root) => telaFornecedores(root), titulo: ["Fornecedores", "Quem vende para a VOICE: contato, prazos, compras e contas a pagar"] },
  "#/compras": { fn: telaCompras, titulo: ["Compras", "Faltas de estoque, compras registradas e recebimento de mercadoria"] },
  "#/compras/nova": { fn: telaNovaCompra, titulo: ["Nova compra", "Itens, fornecedor e parcelas a pagar"] },
  "#/contas-pagar": { fn: telaContasPagar, titulo: ["Contas a pagar", "Parcelas de compras e contas avulsas"] },
  "#/recebimentos": { fn: telaRecebimentos, titulo: ["Recebimentos e faturamento", "Previsão de caixa, parcelas e notas fiscais"] },
  "#/integracoes": { fn: (root) => telaIntegracoes(root, eu), titulo: ["Integrações", "Zoho Books, CRM e Projects · somente leitura"] },
  "#/negociacao": { fn: (root) => telaNegociacao(root, fontesZoho), titulo: ["Negociação ao Vivo", "Desconto, custos e Simples → margem e alçada pela Política V1"] },
  "#/calculadora": { fn: (root) => telaCalculadora(root, fontesZoho), titulo: ["Calculadora de Preços", "Preço mínimo para a margem alvo, já com Simples e provisão de 2%"] },
  "#/sistema/usuarios": { fn: (root) => telaUsuarios(root), titulo: ["Usuários e acessos", "Quem entra no VEOS, em qual setor, com MFA e histórico"] },
  "#/conta": { fn: (root) => telaConta(root, eu), titulo: ["Minha conta", "Seu acesso e a verificação em duas etapas"] },
  "#/sistema/exportar": { fn: (root) => telaExportar(root), titulo: ["Exportar dados", "Pedidos, parcelas, estoque e Biblioteca em planilha"] },
  "#/sistema/saude": { fn: (root) => telaSaude(root), titulo: ["Saúde do sistema", "Banco, arquivos, sincronização do Zoho, agendamentos e alertas"] },
  "#/sistema/validacao": { fn: (root) => telaValidacao(root), titulo: ["Validação guiada", "Roteiro de teste com login real · o resultado vai para a Biblioteca"] },
  "#/historico": { fn: telaHistorico, titulo: ["Histórico", "Orçamentos TESTE gravados e seus avisos"] },
};

// ---------------------------------------------------------------- login
function telaLogin(mensagem) {
  el.title.textContent = "Entrar";
  el.sub.textContent = "Acesso restrito à equipe VOICE";
  clear(el.nav);
  el.status.textContent = "";
  const email = h("input", { class: "input", id: "login-email", type: "email", autocomplete: "email", required: true });
  const out = h("div", { role: "status" }, mensagem ? errorNotice(mensagem) : null);
  const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Enviar link de acesso");
  const form = h("form", { class: "stack-s" }, field("login-email", "Seu e-mail", email, "Você recebe um link para entrar. Só e-mails cadastrados pela direção têm acesso."), h("div", { class: "row" }, botao), out);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    botao.disabled = true;
    clear(out).append(h("p", { class: "muted" }, "Enviando…"));
    try {
      await enviarLink(email.value.trim());
      clear(out).append(h("p", null, "Pronto. Abra o e-mail e clique no link para entrar (confira também o spam)."));
    } catch (err) {
      clear(out).append(errorNotice(`Não foi possível enviar: ${err.message}`));
    } finally {
      botao.disabled = false;
    }
  });
  clear(el.view).append(panel({ title: "VEOS", subtitle: "Portal executivo da VOICE Ambientes Inteligentes" }, form));
}

// Direcao exige MFA: a sessao do link precisa do codigo do app antes de abrir o VEOS.
function telaMfa() {
  el.title.textContent = "Entrar";
  el.sub.textContent = "Verificação em duas etapas";
  clear(el.nav);
  const sairBtn = h("button", { class: "btn btn-ghost", type: "button" }, "Sair");
  sairBtn.addEventListener("click", async () => { await sair(); telaLogin(); });
  clear(el.status).append(sairBtn);
  const box = h("div", { class: "stack" });
  clear(el.view).append(box);
  formCodigoMfa(box, () => iniciar()).catch((e) => box.append(errorNotice(e.message)));
}

// ---------------------------------------------------------------- moldura
const drawer = setupDrawer({ sidebar: document.getElementById("sidebar"), toggle: document.getElementById("menu-toggle"), backdrop: document.getElementById("backdrop"), sempre: true });

function montarMenu() {
  const botaoSair = h("button", { class: "btn btn-ghost", type: "button" }, "Sair");
  botaoSair.addEventListener("click", async () => {
    await sair();
    eu = null;
    pararAssistente();
    telaLogin();
  });
  menu = menuDoPerfil(eu.papel);
  clear(el.nav).append(...menu.map((s) => h("a", { class: "nav-link nav-area", href: s.itens[0].href, "data-area": s.id }, icone(s.icone), h("span", { class: "nav-text" }, s.rotulo))));
  // "+ Novo": o que mais se cria no dia a dia
  const novos = NOVOS.filter(([, , , p]) => !p || p.includes(eu.papel));
  const painelNovo = h("div", { class: "novo-menu", role: "menu", hidden: true }, novos.map(([href, t, sub]) => h("a", { href, role: "menuitem", class: "novo-item" }, h("strong", null, t), h("small", null, sub))));
  const botaoNovo = h("button", { class: "btn btn-primary novo-botao", type: "button", "aria-haspopup": "menu", "aria-expanded": "false" }, icone("mais"), "Novo");
  const alternar = (abrir) => { painelNovo.hidden = !abrir; botaoNovo.setAttribute("aria-expanded", String(abrir)); };
  botaoNovo.addEventListener("click", (e) => { e.stopPropagation(); alternar(painelNovo.hidden); });
  painelNovo.addEventListener("click", () => alternar(false));
  document.addEventListener("click", (e) => { if (!el.novo.contains(e.target)) alternar(false); });
  clear(el.novo).append(botaoNovo, painelNovo);
  // celular: barra inferior so com o essencial (as areas ficam no menu)
  const areaCel = (id, rotulo, href, nome) => h("a", { class: "bc-item", href, "data-area": id }, icone(nome), h("span", null, rotulo));
  const vender = menu.find((s) => s.id === "vender");
  const botaoMenuCel = h("button", { class: "bc-item", type: "button", "aria-label": "Abrir o menu completo" }, icone("menu"), h("span", null, "Menu"));
  botaoMenuCel.addEventListener("click", () => document.getElementById("menu-toggle").click());
  const novoCel = h("a", { class: "bc-item bc-novo", href: vender ? "#/contato" : "#/diretores", "aria-label": "Novo" }, icone("mais"), h("span", null, "Novo"));
  clear(el.celular).append(areaCel("ia", "Conversa", "#/ia", "ia"), areaCel("hoje", "Hoje", "#/hoje", "hoje"), novoCel, botaoMenuCel);
  clear(el.status).append(h("a", { class: "pill tone-ok", href: "#/conta", title: "Minha conta" }, h("span", { class: "dot" }), eu.email), botaoSair);
}

/** Abas da area: as primeiras (e a atual) na tela; o resto em "Mais". */
function montarAbas(area, aba) {
  const itens = area?.itens ?? [], cabem = innerWidth < 640 ? 2 : innerWidth < 1000 ? 4 : 5;
  const link = (i, cls) => h("a", { class: cls, href: i.href, "aria-current": i.href === aba ? "page" : null }, i.rotulo);
  el.subnav.hidden = itens.length < 2;
  if (itens.length <= cabem + 1) return clear(el.subnav).append(...itens.map((i) => link(i, "subnav-aba")));
  const visiveis = itens.slice(0, cabem), atualFora = itens.slice(cabem).find((i) => i.href === aba);
  if (atualFora) visiveis.splice(cabem - 1, 1, atualFora);
  const resto = itens.filter((i) => !visiveis.includes(i)), lista = h("div", { class: "subnav-lista", id: "subnav-lista", hidden: true }, resto.map((i) => link(i, "novo-item")));
  const botao = h("button", { class: "subnav-aba", type: "button", "aria-expanded": "false", "aria-controls": "subnav-lista" }, "Mais");
  const abrir = (v) => { lista.hidden = !v; botao.setAttribute("aria-expanded", String(v)); };
  botao.addEventListener("click", (e) => { e.stopPropagation(); abrir(lista.hidden); });
  document.addEventListener("click", () => abrir(false), { signal: atual.signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !lista.hidden) { abrir(false); botao.focus(); } }, { signal: atual.signal });
  clear(el.subnav).append(...visiveis.map((i) => link(i, "subnav-aba")), h("div", { class: "subnav-mais" }, botao, lista));
}

async function navegar() {
  if (!eu) return;
  const detalhe = /^#\/projetos\/([0-9a-f-]{36})$/.exec(location.hash);
  // ?registro=<id> abre o registro direto (ex.: item de pos-venda na ficha do cliente)
  const setorRota = /^#\/setor\/([a-z]+)(?:\/([a-z]+))?$/.exec(rotaBase());
  const setor = setorRota && CATALOGO.find((s) => s.id === setorRota[1]);
  let rota, def;
  const zohoRota = /^#\/zoho\/(books|crm|projects)(?:\/([A-Za-z0-9_]+)(?:\/([0-9A-Za-z_-]+))?)?$/.exec(rotaBase());
  const pedidoRota = /^#\/pedidos\/([0-9a-f-]{36})$/.exec(rotaBase());
  const estoqueRota = /^#\/estoque\/([0-9A-Za-z_-]{1,40})$/.exec(rotaBase());
  const bibRota = /^#\/biblioteca\/(governanca|decisoes|aprendizados|referencias|politicas|revisoes|consultar)$/.exec(rotaBase());
  const bibReg = /^#\/biblioteca\/r\/([0-9a-f-]{36})$/.exec(rotaBase());
  const contratoRota = /^#\/pedidos\/([0-9a-f-]{36})\/contrato$/.exec(rotaBase());
  const produtoRota = /^#\/produtos\/([0-9a-f-]{36})$/.exec(rotaBase());
  const propostaRota = /^#\/propostas\/(?:orcamento\/([0-9a-f-]{36})|([0-9]{5,25}))$/.exec(rotaBase());
  const aceiteRota = /^#\/pedidos\/([0-9a-f-]{36})\/aceite$/.exec(rotaBase());
  const compraRota = /^#\/compras\/([0-9a-f-]{36})$/.exec(rotaBase());
  const pendRota = /^#\/pendencias\/([a-z]+)$/.exec(rotaBase());
  const estrRota = /^#\/estrutura\/([a-z]+)$/.exec(rotaBase());
  const suporteRota = /^#\/contratos\/([0-9a-f-]{36})$/.exec(rotaBase());
  const fornRota =/^#\/fornecedores\/([0-9a-f-]{36})$/.exec(rotaBase());
  const clienteRota = /^#\/clientes\/([0-9a-f-]{36})$/.exec(rotaBase());
  const orcRota = /^#\/orcamentos\/([0-9a-f-]{36})$/.exec(rotaBase());
  const instalaRota = /^#\/instalacoes\/([0-9a-f-]{36})(\/painel)?$/.exec(rotaBase());
  if (instalaRota) {
    rota = "#/instalacoes";
    def = instalaRota[2] ? { calmo: false, fn: (root) => telaPainelMorador(root, instalaRota[1]), titulo: ["Painel do morador", "Prévia"] }
      : { calmo: false, fn: (root, signal) => telaInstalacao(root, instalaRota[1], signal), titulo: ["Instalação", "Pasta técnica do imóvel"] };
  } else if (suporteRota) {
    rota = "#/contratos";
    def = { fn: (root) => telaContratoSuporte(root, suporteRota[1]), titulo: ["Contrato de suporte", "Cobranças mensais, situação e histórico"] };
  } else if (fornRota) {
    rota = "#/fornecedores";
    def = { fn: (root) => telaFornecedor(root, fornRota[1]), titulo: ["Fornecedor", "Dados, compras, contas a pagar e histórico"] };
  } else if (clienteRota) {
    rota = "#/clientes";
    def = { fn: (root) => telaCliente(root, clienteRota[1]), titulo: ["Cliente", "Dados, orçamentos, pedidos, funil e histórico"] };
  } else if (orcRota) {
    rota = "#/orcamentos";
    def = { fn: (root) => telaOrcamentoFicha(root, orcRota[1]), titulo: ["Orçamento", "Itens, conferência, versões e o próximo passo"] };
  } else if (estrRota) {
    rota = "#/estrutura";
    def = { ...TELAS[rota], fn: (root, signal) => telaEstrutura(root, signal, estrRota[1]) };
  } else if (pendRota) {
    rota = "#/pendencias";
    def = { ...TELAS[rota], fn: (root, signal) => telaPendencias(root, signal, pendRota[1]) };
  } else if (produtoRota) {
    rota = "#/produtos";
    def = { fn: (root) => telaProduto(root, produtoRota[1]), titulo: ["Produto", "Nomes, variantes de origem, ficha técnica, compras e preços"] };
  } else if (propostaRota) {
    rota = "#/propostas";
    def = { calmo: false, fn: (root) => telaProposta(root, propostaRota[1] ?? propostaRota[2]), titulo: ["Proposta comercial", "Identidade VOICE · imprimir ou salvar em PDF · envio por rascunho"] };
  } else if (aceiteRota) {
    rota = "#/pedidos";
    def = { calmo: false, fn: (root) => telaTermoAceite(root, aceiteRota[1]), titulo: ["Termo de aceite", "Gerado do pedido · imprimir ou salvar em PDF"] };
  } else if (compraRota) {
    rota = "#/compras";
    def = { fn: (root) => telaCompra(root, compraRota[1]), titulo: ["Compra", "Itens, recebimento, parcelas a pagar e histórico"] };
  } else if (contratoRota) {
    rota = "#/pedidos";
    def = { calmo: false, fn: (root) => telaContrato(root, contratoRota[1]), titulo: ["Contrato", "Gerado do pedido · imprimir ou salvar em PDF"] };
  } else if (bibRota) {
    rota = `#/biblioteca/${bibRota[1]}`;
    def = { fn: (root) => telaBiblioteca(root, bibRota[1], eu), titulo: ["Biblioteca", "Memória institucional: decisões, aprendizados, referências, políticas e revisões"] };
  } else if (bibReg) {
    rota = "#/biblioteca/decisoes";
    def = { fn: (root) => telaRegistroBiblioteca(root, bibReg[1], eu), titulo: ["Biblioteca", "Registro, versões, fontes, pareceres e histórico"] };
  } else if (pedidoRota) {
    rota = "#/pedidos";
    def = { fn: (root) => telaPedido(root, pedidoRota[1], eu), titulo: ["Pedido", "Itens, estoque, parcelas, notas fiscais e histórico"] };
  } else if (estoqueRota) {
    rota = "#/estoque";
    def = { fn: (root) => telaItemEstoque(root, estoqueRota[1], eu), titulo: ["Estoque do item", "Saldo e movimentos"] };
  } else if (zohoRota) {
    rota = `#/zoho/${zohoRota[1]}`;
    def = { fn: (root) => telaZoho(root, ["zoho", zohoRota[1], zohoRota[2], zohoRota[3] && decodeURIComponent(zohoRota[3])], eu), titulo: [`Zoho ${PRODUTOS[zohoRota[1]].nome}`, "Cópia completa do Zoho dentro do VEOS · sincronização automática"] };
  } else if (detalhe) {
    rota = "#/projetos";
    def = { fn: (root) => telaProjeto(root, detalhe[1]), titulo: ["Projeto", "Caixa, fases e lançamentos · avisos do CFO"] };
  } else if (setor) {
    rota = `#/setor/${setor.id}`;
    def = { fn: (root, signal) => telaSetor(root, setor.id, signal, setorRota[2]), titulo: [`${setor.sigla} · ${setor.nome}`, setor.diretor.titulo] };
  } else {
    rota = TELAS[rotaBase()] ? rotaBase() : "#/ia";
    def = TELAS[rota];
  }
  atual?.abort();
  const controle = new AbortController();
  atual = controle;
  [el.title.textContent, el.sub.textContent] = def.titulo;
  el.title.title = def.titulo[1];
  document.body.classList.toggle("tela-inicio", rota === "#/ia");
  document.title = `${def.titulo[0]} · VEOS`;
  // area no menu lateral + abas da area no topo (so as telas da area atual)
  const area = secaoDaRota(rota, menu);
  for (const a of [...el.nav.querySelectorAll(".nav-area"), ...el.celular.querySelectorAll("[data-area]")]) {
    if (a.dataset.area === area?.id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  const aba = abaDaRota(rota, area);
  montarAbas(area, aba);
  drawer.close(false);
  const root = h("div", { class: "stack view-enter" });
  clear(el.view).append(root);
  if (def.calmo !== false) acalmar(root, { rota: `${rota} ${def.titulo[0]}`, titulo: def.titulo[0], signal: controle.signal });
  // tela lenta: aviso de carregamento depois de 300 ms (nunca tela em branco)
  const espera = h("div", { class: "carregando-tela", role: "status" }, h("span", { class: "carregando-ponto", "aria-hidden": "true" }), "Carregando…");
  const mostrar = setTimeout(() => root.prepend(espera), 300);
  try {
    await def.fn(root, controle.signal);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return iniciar("Sua sessão expirou. Entre novamente.");
    root.append(errorNotice(`Não foi possível abrir esta tela: ${e.message}`));
  }
  clearTimeout(mostrar);
  espera.remove();
  if (!controle.signal.aborted) enableMotion(root);
  if (!root.contains(document.activeElement)) el.main.focus({ preventScroll: true });
}

async function iniciar(mensagem) {
  const erroLink = capturarRetornoDoLink();
  if (!(await token())) return telaLogin(mensagem || erroLink);
  try {
    eu = await api.me();
  } catch (e) {
    if (e.status === 403 && e.message === "mfa_necessario") return telaMfa();
    await sair();
    return telaLogin(e.status === 403 ? "Este e-mail não tem acesso ao VEOS. Fale com a direção." : e.message);
  }
  montarMenu();
  iniciarAvisos();
  iniciarAssistente(eu);
  // PRIMEIRO ACESSO: a direção cai no tour guiado uma vez; depois a tela inicial é sempre a conversa (o tour segue no menu Hoje).
  if (eu.papel === "direcao" && !sessionStorage.getItem("tour_checado")) {
    try {
      const t = await api.tourEstado();
      sessionStorage.setItem("tour_checado", "1");
      if (!t.estado?.concluido_em && !t.estado?.dispensado_ate && !localStorage.getItem("veos.tour_visto") && rotaBase() !== "#/tour") { localStorage.setItem("veos.tour_visto", "1"); location.hash = "#/tour"; }
    } catch { /* sem tour: segue para o VEOS normalmente */ }
  }
  if (!TELAS[rotaBase()] && !/^#\/(projetos|setor|zoho|pedidos|estoque|biblioteca|compras|propostas|produtos|pendencias|estrutura|clientes|orcamentos|fornecedores|contratos|instalacoes)\//.test(location.hash)) history.replaceState(null, "", "#/ia");
  navegar();
}

window.addEventListener("hashchange", navegar);
// busca global: todas as telas do perfil (mapa de navegacao), atalhos de criacao e os setores
// (V9 de 23/12/2026) so o que o perfil abre: "Novo:" pelos papeis do atalho e os setores que a API libera para o papel
const SETOR_RESTRITO = { financas: ["direcao", "financas"], pessoas: ["direcao", "pessoas"] };
const setorNaBusca = (id) => (eu?.papel === "secretaria" ? id === "secretaria" : !SETOR_RESTRITO[id] || SETOR_RESTRITO[id].includes(eu?.papel));
const telasDaBusca = () => [...itensDeBusca(menu), ...NOVOS.filter(([, , , p]) => !p || p.includes(eu?.papel)).map(([href, t]) => ({ titulo: `Novo: ${t}`, href, tipo: "Criar", extra: "novo" })),
  ...CATALOGO.filter((s) => setorNaBusca(s.id)).map((s) => ({ titulo: `${s.sigla} · ${s.nome}`, href: `#/setor/${s.id}`, tipo: "Setor", extra: "setor" }))];
ligarAtalhos(telasDaBusca);
document.getElementById("busca-botao")?.addEventListener("click", () => eu && abrirBusca(telasDaBusca));
// PWA: instalavel no celular; o service worker so guarda os arquivos do site (nunca dados)
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
iniciar();
