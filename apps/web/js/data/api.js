// Unica camada HTTP do VEOS online: chama a Edge Function "api" com o token do login.
// Mantem a interface usada pelas telas do portal local (ex.: api.vigiaOrcamento).
import { token } from "../auth.js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config.js";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const semRede = () => { throw new ApiError(0, "Sem conexão com o servidor. Confira a internet e tente de novo."); };
async function chamar(method, rota, body, headers = {}) {
  const t = await token().catch(semRede);
  if (!t) throw new ApiError(401, "Sessão expirada. Entre novamente.");
  const r = await fetch(`${SUPABASE_URL}/functions/v1/api/${rota}`, {
    method,
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${t}`, "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(semRede);
  if (!r.ok) throw new ApiError(r.status, (await r.json().catch(() => ({}))).erro || `Erro ${r.status}`);
  return r;
}
const request = async (...pedido) => (await chamar(...pedido)).json().catch(() => ({}));

/** Envia ao acervo privado: pergunta se o conteudo ja existe, sobe so se faltar e pede a conferencia do servidor. */
async function enviarAoAcervo(base, dados, conteudo) {
  const acao = (a) => request("POST", `${base}/${a}`, dados, { "Idempotency-Key": crypto.randomUUID() });
  const r = await acao("arquivos");
  if (!r.url) return r;
  const envio = await fetch(r.url, { method: "PUT", headers: { "Content-Type": dados.mime }, body: conteudo }).catch(() => null);
  // 400/409 = uma tentativa anterior ja tinha subido este conteudo: segue para a conferencia
  if (!envio || (!envio.ok && ![400, 409].includes(envio.status))) throw new ApiError(0, "A conexão caiu durante o envio. Escolha o arquivo de novo: nada fica duplicado.");
  return await acao("arquivos/confirmar");
}

const codigoTeste = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `ORC-TESTE-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

export const api = {
  me: () => request("GET", "me"),
  /** Sessao do CRM VEOS para quem ja entrou aqui. */
  crmEntrar: () => request("POST", "crm/entrar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  /** O texto falado com voz natural. Devolve a resposta aberta: o som chega aos poucos (ui/fala.js). */
  voz: (texto, voz) => chamar("POST", "voz", { texto, voz }),
  setores: () => request("GET", "setores"),
  painel: (periodo = {}) => { const q = new URLSearchParams(Object.entries(periodo).filter(([, v]) => v)).toString(); return request("GET", q ? `painel?${q}` : "painel"); },
  orcamentos: () => request("GET", "orcamentos"),
  projetos: () => request("GET", "projetos"),
  // Instalacoes residenciais: imoveis, dossie tecnico, arquivos privados e a bancada do escritorio
  instalacoes: (filtros = {}) => request("GET", `instalacoes?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v))}`),
  instalacao: (id) => request("GET", `instalacoes/${encodeURIComponent(id)}`),
  instalacaoRevisao: (id, n) => request("GET", `instalacoes/${encodeURIComponent(id)}/revisoes/${encodeURIComponent(n)}`),
  instalacaoClientes: (busca = "") => request("GET", `instalacoes/clientes?${new URLSearchParams({ busca })}`),
  instalacaoCriar: (dados, chave = crypto.randomUUID()) => request("POST", "instalacoes", dados, { "Idempotency-Key": chave }),
  instalacaoSalvar: (id, dados) => request("POST", `instalacoes/${encodeURIComponent(id)}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  instalacaoAcao: (id, acao, dados = {}) => request("POST", `instalacoes/${encodeURIComponent(id)}/${acao}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  instalacaoArquivo: (id, dados, conteudo) => enviarAoAcervo(`instalacoes/${encodeURIComponent(id)}`, dados, conteudo),
  // Conversas (WhatsApp e Instagram)
  conversas: (desde = "", aberta = "") => request("GET", `conversas?${new URLSearchParams(Object.entries({ desde, aberta }).filter(([, v]) => v))}`),
  conversa: (id, f = {}) => request("GET", `conversas/${encodeURIComponent(id)}?${new URLSearchParams(f)}`),
  conversaArquivos: (id) => request("GET", `conversas/${encodeURIComponent(id)}/arquivos`),
  conversaMensagem: (id) => request("GET", `conversas/mensagem/${encodeURIComponent(id)}`),
  conversaModelos: () => request("GET", "conversas/modelos"),
  conversaRespostas: () => request("GET", "conversas/respostas"),
  conversaRespostaSalvar: (dados) => request("POST", "conversas/respostas", dados, { "Idempotency-Key": crypto.randomUUID() }),
  conversaRespostaApagar: (id) => request("POST", `conversas/respostas/${encodeURIComponent(id)}/apagar`, {}, { "Idempotency-Key": crypto.randomUUID() }),
  conversaNova: (dados) => request("POST", "conversas/nova", dados, { "Idempotency-Key": crypto.randomUUID() }),
  // acao: enviar | reagir | lida | digitando | ajustar | marcar. No envio, repetir com a mesma chave nunca manda duas vezes.
  conversaAcao: (id, acao, dados = {}, chave = crypto.randomUUID()) => request("POST", `conversas/${encodeURIComponent(id)}/${acao}`, dados, { "Idempotency-Key": chave }),
  /** Sobe o arquivo direto para o armazenamento privado e devolve o caminho dele. */
  async conversaArquivo(id, tipo, arquivo) {
    const mime = (arquivo.type || "application/octet-stream").split(";")[0];
    const { caminho, url } = await request("POST", `conversas/${encodeURIComponent(id)}/arquivo`, { nome: arquivo.name, tipo, mime, tamanho: arquivo.size }, { "Idempotency-Key": crypto.randomUUID() });
    const r = await fetch(url, { method: "PUT", headers: { "Content-Type": mime }, body: arquivo }).catch(() => null);
    if (!r?.ok) throw new ApiError(0, "A conexão caiu durante o envio do arquivo.");
    return { caminho, mime, tamanho: arquivo.size, nome: arquivo.name };
  },
  radar: () => request("GET", "radar"),
  varrer: () => request("POST", "radar/varrer", {}, { "Idempotency-Key": crypto.randomUUID() }),
  setor: (id) => request("GET", `setor/${encodeURIComponent(id)}`),
  setorBusca: (id, tipo, busca) => request("GET", `setor/${encodeURIComponent(id)}?${new URLSearchParams({ tipo, busca, limite: "6" })}`),
  criarRegistro: (dados) => request("POST", "registros", dados, { "Idempotency-Key": crypto.randomUUID() }),
  alterarRegistro: (id, dados) => request("POST", `registros/${encodeURIComponent(id)}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  criarTarefa: (dados) => request("POST", "tarefas", dados, { "Idempotency-Key": crypto.randomUUID() }),
  concluirTarefa: (id, estado) => request("POST", `tarefas/${encodeURIComponent(id)}`, { estado }, { "Idempotency-Key": crypto.randomUUID() }),
  dispensarAlerta: (id) => request("POST", `alertas/${encodeURIComponent(id)}`, { estado: "dispensado" }, { "Idempotency-Key": crypto.randomUUID() }),
  projeto: (id) => request("GET", `projetos/${encodeURIComponent(id)}`),
  criarProjeto: (dados) => request("POST", "projetos", dados, { "Idempotency-Key": crypto.randomUUID() }),
  // tipo: fases | recebimentos | compromissos
  lancar: (id, tipo, dados) => request("POST", `projetos/${encodeURIComponent(id)}/${tipo}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  compraProposta: (id, dados) => request("POST", `projetos/${encodeURIComponent(id)}/compra-proposta`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  // Zoho (somente leitura; tokens ficam no servidor)
  zohoStatus: () => request("GET", "zoho/status"),
  zohoConectar: () => request("POST", "zoho/conectar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  zohoDesconectar: () => request("POST", "zoho/desconectar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  zohoRbt12: () => request("GET", "zoho/rbt12"),
  zohoOrcamentos: (busca = "", status = "") => request("GET", `zoho/orcamentos?${new URLSearchParams({ busca, status })}`),
  zohoOrcamento: (id) => request("GET", `zoho/orcamentos/${encodeURIComponent(id)}`),
  zohoEtapas: () => request("GET", "zoho/crm/etapas"),
  zohoSincronizar: () => request("POST", "zoho/sincronizar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  zohoEspelho: () => request("GET", "zoho/espelho"),
  zohoEspelhoLista: (produto, modulo, busca = "", pagina = 1) => request("GET", `zoho/espelho/${encodeURIComponent(produto)}/${encodeURIComponent(modulo)}?${new URLSearchParams({ busca, pagina: String(pagina) })}`),
  zohoEspelhoRegistro: (produto, modulo, id) => request("GET", `zoho/espelho/${encodeURIComponent(produto)}/${encodeURIComponent(modulo)}/${encodeURIComponent(id)}`),
  zohoCampos: (produto, modulo) => request("GET", `zoho/campos/${encodeURIComponent(produto)}/${encodeURIComponent(modulo)}`),
  zohoEscrever: (produto, modulo, id, campos, modificadoEm) =>
    request("POST", `zoho/escrever/${encodeURIComponent(produto)}/${encodeURIComponent(modulo)}${id ? `/${encodeURIComponent(id)}` : ""}`, { campos, modificado_em: modificadoEm ?? null }, { "Idempotency-Key": crypto.randomUUID() }),
  // Fluxo vivo: pedidos, estoque, parcelas, NF
  fluxoResumo: () => request("GET", "fluxo/resumo"),
  fluxoOrcamentosAceitos: () => request("GET", "fluxo/orcamentos-aceitos"),
  fluxoPedidos: (estado = "") => request("GET", `fluxo/pedidos${estado ? `?estado=${encodeURIComponent(estado)}` : ""}`),
  fluxoPedido: (id) => request("GET", `fluxo/pedidos/${encodeURIComponent(id)}`),
  fluxoCriarPedido: (dados) => request("POST", "fluxo/pedidos", dados, { "Idempotency-Key": crypto.randomUUID() }),
  fluxoAcao: (id, acao, dados = {}) => request("POST", `fluxo/pedidos/${encodeURIComponent(id)}/${acao}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  fluxoReceber: (parcelaId, dados) => request("POST", `fluxo/parcelas/${encodeURIComponent(parcelaId)}/receber`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  fluxoEstoqueModelo: () => request("GET", "fluxo/estoque/modelo"),
  fluxoEstornarParcela: (parcelaId, dados) => request("POST", `fluxo/parcelas/${encodeURIComponent(parcelaId)}/estorno`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  fluxoAnexo: (pedidoId, dados) => request("POST", `fluxo/pedidos/${encodeURIComponent(pedidoId)}/anexos`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  fluxoAnexoLink: (anexoId) => request("POST", `fluxo/anexos/${encodeURIComponent(anexoId)}/link`, {}, { "Idempotency-Key": crypto.randomUUID() }),
  produtos: (f = {}) => request("GET", `produtos?${new URLSearchParams(Object.entries(f).filter(([, v]) => v !== "" && v !== null && v !== undefined))}`),
  produtosRevisao: () => request("GET", "produtos/revisao"),
  catalogoMesclagem: () => request("GET", "produtos/mesclagem"),
  catalogoMesclar: () => request("POST", "produtos/mesclagem", {}, { "Idempotency-Key": crypto.randomUUID() }),
  produto: (id) => request("GET", `produtos/${encodeURIComponent(id)}`),
  produtoEditar: (id, dados) => request("POST", `produtos/${encodeURIComponent(id)}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  produtoCriar: (dados) => request("POST", "produtos", dados, { "Idempotency-Key": crypto.randomUUID() }),
  produtoFoto: (id, imagem) => request("POST", `produtos/${encodeURIComponent(id)}/foto`, { imagem }, { "Idempotency-Key": crypto.randomUUID() }),
  produtosVitrine: (busca = "") => request("GET", `produtos/vitrine?${new URLSearchParams({ busca })}`),
  produtoPreco: (id, dados) =>request("POST", `produtos/${encodeURIComponent(id)}/preco`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  produtoVinculo: (vid, dados) => request("POST", `produtos/vinculos/${encodeURIComponent(vid)}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  comercialBase: () => request("GET", "comercial/base"),
  comercialImplantacao: () => request("GET", "comercial/implantacao"),
  comercialMarcar: (codigo, dados) => request("POST", `comercial/implantacao/${encodeURIComponent(codigo)}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  comercialCadencias: () => request("GET", "comercial/cadencias"),
  comercialBloqueio: (dados) => request("POST", "comercial/bloqueio", dados, { "Idempotency-Key": crypto.randomUUID() }),
  comercialOrcamentos: (busca = "", estado = "", cliente = "") => request("GET", `comercial/orcamentos?${new URLSearchParams(Object.entries({ busca, estado, cliente }).filter(([, v]) => v))}`),
  orcamentoSituacao: (id, estado, motivo = null) => request("POST", `comercial/orcamentos/${encodeURIComponent(id)}/situacao`, { estado, motivo }, { "Idempotency-Key": crypto.randomUUID() }),
  pedidoDoOrcamento: (id, extra = {}) => request("POST", "fluxo/pedidos", { orcamento_veos_id: id, ...extra }, { "Idempotency-Key": crypto.randomUUID() }),
  clientes: (busca = "", estado = "") => request("GET", `comercial/clientes?${new URLSearchParams(Object.entries({ busca, estado }).filter(([, v]) => v))}`),
  cliente: (id) => request("GET", `comercial/clientes/${encodeURIComponent(id)}`),
  clienteSalvar: (dados, id = null) => request("POST", `comercial/clientes${id ? `/${encodeURIComponent(id)}` : ""}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  // cadastro completo: checklist, dados da obra e arquivos (planta, projetos, orcamento de terceiros, contrato)
  clienteCadastro: (id) => request("GET", `comercial/clientes/${encodeURIComponent(id)}/cadastro`),
  clienteCadastroSalvar: (id, dados) => request("POST", `comercial/clientes/${encodeURIComponent(id)}/cadastro`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  clienteAcao: (id, acao, dados = {}) => request("POST", `comercial/clientes/${encodeURIComponent(id)}/${acao}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  clienteArquivo: (id, dados, conteudo) => enviarAoAcervo(`comercial/clientes/${encodeURIComponent(id)}`, dados, conteudo),
  clienteDoZoho: (zid) => request("POST", `comercial/clientes/zoho/${encodeURIComponent(zid)}`, {}, { "Idempotency-Key": crypto.randomUUID() }),
  // contato fora da copia do Zoho: acha o cliente do VEOS pelo nome do orcamento antigo ou cadastra so com o nome
  clienteDoZohoComNome: (zid, nome) => request("POST", `comercial/clientes/zoho/${encodeURIComponent(zid)}`, { nome }, { "Idempotency-Key": crypto.randomUUID() }),
  orcamentoAprovar: (id, observacao = null) => request("POST", `comercial/orcamentos/${encodeURIComponent(id)}/aprovar`, { observacao }, { "Idempotency-Key": crypto.randomUUID() }),
  comercialNegocios: (busca = "") => request("GET", `comercial/negocios${busca ? `?busca=${encodeURIComponent(busca)}` : ""}`),
  // so os nomes dos canais de venda (sem percentuais): quem nao ve o CFO tambem escolhe o canal do orcamento
  comercialCanais: () => request("GET", "comercial/canais"),
  // fila da direcao: orcamentos que exigem a alcada dela, sem aprovacao nem devolucao
  comercialOrcamentosAguardando: () => request("GET", "comercial/orcamentos?aguardando=direcao"),
  orcamentoDevolver: (id, motivo) => request("POST", `comercial/orcamentos/${encodeURIComponent(id)}/devolver`, { motivo }, { "Idempotency-Key": crypto.randomUUID() }),
  // inventario inicial em lote: a mesma chave em nova tentativa nao duplica as linhas
  fluxoEstoqueLote: (dados, chave = crypto.randomUUID()) => request("POST", "fluxo/estoque/lote", dados, { "Idempotency-Key": chave }),
  retomarLista: (busca = "") => request("GET", `comercial/retomar${busca ? `?busca=${encodeURIComponent(busca)}` : ""}`),
  retomarApagar: (id, d) => request("POST", `comercial/retomar/${encodeURIComponent(id)}`, d, { "Idempotency-Key": crypto.randomUUID() }),
  retomar: (zid) => request("GET", `comercial/retomar/${encodeURIComponent(zid)}`),
  comercialOrcamento: (id) => request("GET", `comercial/orcamentos/${encodeURIComponent(id)}`),
  comercialOrcamentoCriar: (dados) => request("POST", "comercial/orcamentos", dados, { "Idempotency-Key": crypto.randomUUID() }),
  produtosPendentes: (situacao = "") => request("GET", `produtos/pendentes${situacao ? `?situacao=${encodeURIComponent(situacao)}` : ""}`),
  produtoPendenteResolver: (id, dados) => request("POST", `produtos/pendentes/${encodeURIComponent(id)}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  fluxoProjetos: () => request("GET", "fluxo/projetos"),
  comprasLista: (estado = "") => request("GET", `fluxo/compras${estado ? `?estado=${encodeURIComponent(estado)}` : ""}`),
  comprasFaltas: () => request("GET", "fluxo/compras/faltas"),
  registroHistorico: (id) => request("GET", `registros/${encodeURIComponent(id)}/historico`),
  pushChave: () => request("GET", "push/chave"),
  pushInscrever: (dados) => request("POST", "push/inscrever", dados, { "Idempotency-Key": crypto.randomUUID() }),
  pushCancelar: (dados) => request("POST", "push/cancelar", dados, { "Idempotency-Key": crypto.randomUUID() }),
  pushTestar: (dados = {}) => request("POST", "push/testar", dados, { "Idempotency-Key": crypto.randomUUID() }),
  contratosSuporte: () => request("GET", "fluxo/contratos-suporte"),
  contratoSuporte: (id) => request("GET", `fluxo/contratos-suporte/${encodeURIComponent(id)}`),
  contratoSuporteSalvar: (dados) => request("POST", "fluxo/contratos-suporte", dados, { "Idempotency-Key": crypto.randomUUID() }),
  contratoSuporteAlterar: (id, dados) => request("POST", `fluxo/contratos-suporte/${encodeURIComponent(id)}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  contratoSuporteReceber: (id, cid, dados) => request("POST", `fluxo/contratos-suporte/${encodeURIComponent(id)}/cobrancas/${encodeURIComponent(cid)}/receber`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  fornecedores: (busca = "", estado = "") => request("GET", `fluxo/fornecedores?${new URLSearchParams(Object.entries({ busca, estado }).filter(([, v]) => v))}`),
  fornecedor: (id) => request("GET", `fluxo/fornecedores/${encodeURIComponent(id)}`),
  fornecedorSalvar: (dados, id = null) => request("POST", `fluxo/fornecedores${id ? `/${encodeURIComponent(id)}` : ""}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  fornecedorDoZoho: (zid) => request("POST", `fluxo/fornecedores/zoho/${encodeURIComponent(zid)}`, {}, { "Idempotency-Key": crypto.randomUUID() }),
  comprasFornecedores: () => request("GET", "fluxo/compras/fornecedores"),
  compra: (id) => request("GET", `fluxo/compras/${encodeURIComponent(id)}`),
  comprasCriar: (dados) => request("POST", "fluxo/compras", dados, { "Idempotency-Key": crypto.randomUUID() }),
  compraAcao: (id, acao, dados = {}) => request("POST", `fluxo/compras/${encodeURIComponent(id)}/${acao}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  contasPagar: (estado = "aberta") => request("GET", `fluxo/contas-pagar?estado=${encodeURIComponent(estado)}`),
  contaPagarCriar: (dados) => request("POST", "fluxo/contas-pagar", dados, { "Idempotency-Key": crypto.randomUUID() }),
  avulsoDados: () => request("GET", "fluxo/avulsos"),
  avulsoLancar: (dados) => request("POST", "fluxo/avulsos", dados, { "Idempotency-Key": crypto.randomUUID() }),
  contasReceber: (estado = "aberta") => request("GET", `fluxo/contas-receber?estado=${encodeURIComponent(estado)}`),
  contaReceberLigar: (id, venda) => request("POST", `fluxo/contas-receber/${encodeURIComponent(id)}/ligar`, { venda }, { "Idempotency-Key": crypto.randomUUID() }),
  contaReceberAcao: (id, acao, dados = {}) => request("POST", `fluxo/contas-receber/${encodeURIComponent(id)}/${acao}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  contaPagarAcao: (id, acao, dados = {}) => request("POST", `fluxo/contas-pagar/${encodeURIComponent(id)}/${acao}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  mensagens: (estado = "rascunho", filtros = {}) => request("GET", `mensagens?${new URLSearchParams({ estado, ...Object.fromEntries(Object.entries(filtros).filter(([, v]) => v)) })}`),
  mensagemCriar: (dados) => request("POST", "mensagens", dados, { "Idempotency-Key": crypto.randomUUID() }),
  mensagemMarcar: (id, estado, dados = {}) => request("POST", `mensagens/${encodeURIComponent(id)}/${estado}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  // envio pela Brevo ou pelo Gmail da VOICE (confirmado pela pessoa: clique ou voz); via = "brevo" | "gmail" (opcional)
  mensagemEnviar: (id, confirmacao = "tela", via = null) => request("POST", `mensagens/${encodeURIComponent(id)}/enviar`, { confirmacao, ...(via ? { via } : {}) }, { "Idempotency-Key": crypto.randomUUID() }),
  emailSituacao: () => request("GET", "email/situacao"),
  emailPadrao: (via) => request("POST", "email/padrao", { via }, { "Idempotency-Key": crypto.randomUUID() }),
  brevoConectar: (chave) => request("POST", "email/brevo/conectar", { chave }, { "Idempotency-Key": crypto.randomUUID() }),
  brevoCodigo: (codigo) => request("POST", "email/brevo/codigo", { codigo }, { "Idempotency-Key": crypto.randomUUID() }),
  brevoTestar: (enviar = false) => request("POST", "email/brevo/testar", { enviar }, { "Idempotency-Key": crypto.randomUUID() }),
  brevoDesconectar: () => request("POST", "email/brevo/desconectar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  // Instagram e WhatsApp (Meta): so direcao
  metaSituacao: () => request("GET", "meta/situacao"),
  metaConectar: (dados) => request("POST", "meta/conectar", dados, { "Idempotency-Key": crypto.randomUUID() }),
  metaReconectar: (dados) => request("POST", "meta/reconectar", dados, { "Idempotency-Key": crypto.randomUUID() }),
  metaDesconectar: () => request("POST", "meta/desconectar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  emailPrepararPonte: () => request("POST", "email/preparar-ponte", {}, { "Idempotency-Key": crypto.randomUUID() }),
  emailConectar: (url) => request("POST", "email/conectar", { url }, { "Idempotency-Key": crypto.randomUUID() }),
  emailTestar: () => request("POST", "email/testar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  emailDesconectar: () => request("POST", "email/desconectar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  correio: (estado = "nova") => request("GET", `correio?${new URLSearchParams({ estado })}`),
  correioMensagem: (id) => request("GET", `correio/${encodeURIComponent(id)}`),
  emailCaixa: (busca = "", max = 15) => request("GET", `email/caixa?${new URLSearchParams(Object.entries({ busca, max: String(max) }).filter(([, v]) => v))}`),
  emailConversa: (thread) => request("GET", `email/conversa/${encodeURIComponent(thread)}`),
  // e-mail da VOICE de cada cliente: a caixa por endereco e a criacao (acha ou cadastra o cliente e guarda na ficha)
  emailContas: (filtros = {}) => request("GET", `email/contas?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v).map(([k, v]) => [k, String(v)]))}`),
  emailContaCriar: (dados) => request("POST", "email/contas", dados, { "Idempotency-Key": crypto.randomUUID() }),
  pesquisaSituacao: () => request("GET", "pesquisa/situacao"),
  pesquisaChave: (provedor, chave) => request("POST", "pesquisa/chave", { provedor, chave }, { "Idempotency-Key": crypto.randomUUID() }),
  pesquisaContatos: (busca, quantidade = 5) => request("POST", "pesquisa/contatos", { busca, quantidade }, { "Idempotency-Key": crypto.randomUUID() }),
  agendaEventos: (de = "", ate = "") => request("GET", `agenda/eventos?${new URLSearchParams(Object.entries({ de, ate }).filter(([, v]) => v))}`),
  agendaCriarEvento: (dados) => request("POST", "agenda/eventos", dados, { "Idempotency-Key": crypto.randomUUID() }),
  agendaRemarcarEvento: (id, dados) => request("POST", `agenda/eventos/${encodeURIComponent(id)}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  agendaCancelarEvento: (id) => request("POST", `agenda/eventos/${encodeURIComponent(id)}`, { cancelar: true }, { "Idempotency-Key": crypto.randomUUID() }),
  resumo: () => request("GET", "resumo"),
  perguntasDiretores: (f = {}) => request("GET", `diretores/perguntas?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  perguntarDiretor: (dados) => request("POST", "diretores/perguntas", dados, { "Idempotency-Key": crypto.randomUUID() }),
  cancelarPergunta: (id) => request("POST", `diretores/perguntas/${encodeURIComponent(id)}/cancelar`, {}, { "Idempotency-Key": crypto.randomUUID() }),
  caixaContas: () => request("GET", "caixa/contas"),
  caixaCriarConta: (d) => request("POST", "caixa/contas", d, { "Idempotency-Key": crypto.randomUUID() }),
  caixaAlterarConta: (id, d) => request("POST", `caixa/contas/${encodeURIComponent(id)}`, d, { "Idempotency-Key": crypto.randomUUID() }),
  caixaImportar: (id, d) => request("POST", `caixa/contas/${encodeURIComponent(id)}/extrato`, d, { "Idempotency-Key": crypto.randomUUID() }),
  caixaMovimentos: (f = {}) => request("GET", `caixa/movimentos?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  caixaClassificar: (id, d) => request("POST", `caixa/movimentos/${encodeURIComponent(id)}/classificar`, d, { "Idempotency-Key": crypto.randomUUID() }),
  caixaConciliar: (id, d) => request("POST", `caixa/movimentos/${encodeURIComponent(id)}/conciliar`, d, { "Idempotency-Key": crypto.randomUUID() }),
  caixaSugestoes: () => request("GET", "caixa/sugestoes"),
  caixaAplicarSugestoes: () => request("POST", "caixa/sugestoes/aplicar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  caixaPlano: () => request("GET", "caixa/plano"),
  caixaCriarCategoria: (d) => request("POST", "caixa/plano", d, { "Idempotency-Key": crypto.randomUUID() }),
  caixaRecorrentes: () => request("GET", "caixa/recorrentes"),
  caixaSalvarRecorrente: (id, d) => request("POST", id ? `caixa/recorrentes/${encodeURIComponent(id)}` : "caixa/recorrentes", d, { "Idempotency-Key": crypto.randomUUID() }),
  caixaExcluirRecorrente: (id, motivo) => request("POST", `caixa/recorrentes/${encodeURIComponent(id)}/excluir`, { motivo }, { "Idempotency-Key": crypto.randomUUID() }),
  caixaImportarRecorrentes: () => request("POST", "caixa/recorrentes/importar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  caixaSemanas: (n = 13) => request("GET", `caixa/semanas?semanas=${n}`),
  caixaFechamento: (mes) => request("GET", `caixa/fechamento?mes=${encodeURIComponent(mes)}`),
  caixaIndicadores: () => request("GET", "caixa/indicadores"),
  pensarPergunta: (id) => request("POST", `diretores/perguntas/${encodeURIComponent(id)}/pensar`, {}, { "Idempotency-Key": crypto.randomUUID() }),
  motoresIA: () => request("GET", "diretores/motores"),
  cfoFormulario: () => request("GET", "cfo/formulario"),
  cfoSalvarSecao: (secao, dados) => request("POST", "cfo/formulario", { secao, dados }, { "Idempotency-Key": crypto.randomUUID() }),
  cfoOrcamentos: () => request("GET", "cfo/orcamentos"),
  cfoFaturamento: () => request("GET", "cfo/orcamentos?resumo=1"),
  cfoProdutos: () => request("GET", "cfo/produtos"),
  cfoCambio: (desde = "") => request("GET", `cfo/cambio${desde ? `?desde=${encodeURIComponent(desde)}` : ""}`),
  cfoPainel: () => request("GET", "cfo/painel"),
  plano: () => request("GET", "plano"),
  planoCriar: (dados) => request("POST", "plano/itens", dados, { "Idempotency-Key": crypto.randomUUID() }),
  planoMudar: (id, dados) => request("POST", `plano/itens/${encodeURIComponent(id)}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  entrevista: () => request("GET", "entrevista"),
  entrevistaLink: () => request("POST", "entrevista/link", {}, { "Idempotency-Key": crypto.randomUUID() }),
  entrevistaRevogar: () => request("POST", "entrevista/revogar", {}, { "Idempotency-Key": crypto.randomUUID() }),
  mcpRemoto: () => request("GET", "mcp-remoto"),
  mcpRemotoLink: (corpo) => request("POST", "mcp-remoto/link", corpo, { "Idempotency-Key": crypto.randomUUID() }),
  mcpRemotoRenovar: (id) => request("POST", "mcp-remoto/renovar", { id }, { "Idempotency-Key": crypto.randomUUID() }),
  mcpRemotoRevogar: (id) => request("POST", "mcp-remoto/revogar", id ? { id } : {}, { "Idempotency-Key": crypto.randomUUID() }),
  entrevistaArquivo: () => request("GET", "entrevista/arquivo"),
  entrevistaRespostas: () => request("GET", "entrevista/respostas"),
  // Funil comercial proprio: quadro (leads e negocios = registros do Comercial) e agenda de atividades com lembrete
  funil: () => request("GET", "funil"),
  funilAtividades: (f = {}) => request("GET", `funil/atividades?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  funilAtividade: (id) => request("GET", `funil/atividades/${encodeURIComponent(id)}`),
  funilCriarAtividade: (d) => request("POST", "funil/atividades", d, { "Idempotency-Key": crypto.randomUUID() }),
  funilAlterarAtividade: (id, d) => request("POST", `funil/atividades/${encodeURIComponent(id)}`, d, { "Idempotency-Key": crypto.randomUUID() }),
  // Prospeccao: escritorios de arquitetura/interiores pelos dados abertos do CNPJ (CSO-17)
  prospeccaoEscritorios: (f = {}) => request("GET", `prospeccao/escritorios?${new URLSearchParams(Object.entries(f).filter(([, v]) => v !== "" && v !== null && v !== undefined).map(([k, v]) => [k, String(v)]))}`),
  escritorioVirarLead: (cnpj, campanha_id = null) => request("POST", `prospeccao/escritorios/${encodeURIComponent(cnpj)}/parceiro`, campanha_id ? { campanha_id } : {}, { "Idempotency-Key": crypto.randomUUID() }),
  escritoriosParaCampanha: (dados) => request("POST", "prospeccao/escritorios/campanha", dados, { "Idempotency-Key": crypto.randomUUID() }),
  campanhaAprovarMaterial: (id) => request("POST", `prospeccao/campanhas/${encodeURIComponent(id)}/aprovar-material`, {}, { "Idempotency-Key": crypto.randomUUID() }),
  tourEstado: () => request("GET", "tour"),
  cadastrosTipos: () => request("GET", "cadastros/tipos"),
  cadastrosLista: (tipo, estado = "ativo") => request("GET", `cadastros/lista?tipo=${encodeURIComponent(tipo)}&estado=${encodeURIComponent(estado)}`),
  cadastrosCriar: (d) => request("POST", "cadastros", d, { "Idempotency-Key": crypto.randomUUID() }),
  cadastrosAtualizar: (id, d) => request("POST", `cadastros/${encodeURIComponent(id)}`, d, { "Idempotency-Key": crypto.randomUUID() }),
  cadastrosArquivar: (id) => request("POST", `cadastros/${encodeURIComponent(id)}/arquivar`, {}, { "Idempotency-Key": crypto.randomUUID() }),
  cadastrosAVencer: () => request("GET", "cadastros/a-vencer"),
  cadastrosHistorico: (id) => request("GET", `cadastros/${encodeURIComponent(id)}/historico`),
  tourPasso: (passo_id, estado) => request("POST", "tour/passo", { passo_id, estado }, { "Idempotency-Key": crypto.randomUUID() }),
  tourDispensar: (dias = 1) => request("POST", "tour/dispensar", { dias }, { "Idempotency-Key": crypto.randomUUID() }),
  tourConcluir: () => request("POST", "tour/concluir", {}, { "Idempotency-Key": crypto.randomUUID() }),
  entrevistaAceitar: (pergunta_id) => request("POST", "entrevista/aceite", { pergunta_id }, { "Idempotency-Key": crypto.randomUUID() }),
  entrevistaResponder: (dados) => request("POST", "entrevista/resposta", dados, { "Idempotency-Key": crypto.randomUUID() }),
  contaMcp: () => request("POST", "conta/mcp", {}, { "Idempotency-Key": crypto.randomUUID() }),
  contaSairDeTudo: () => request("POST", "conta/sair-de-tudo", {}, { "Idempotency-Key": crypto.randomUUID() }),
  caixaPrevisao: () => request("GET", "fluxo/caixa"),
  fluxoParcelas: (estado = "aberta") => request("GET", `fluxo/parcelas?estado=${encodeURIComponent(estado)}`),
  fluxoEstoque: (busca = "", pagina = 1) => request("GET", `fluxo/estoque?${new URLSearchParams({ busca, pagina: String(pagina) })}`),
  fluxoEstoqueItem: (id) => request("GET", `fluxo/estoque/${encodeURIComponent(id)}`),
  fluxoMovimento: (dados) => request("POST", "fluxo/estoque", dados, { "Idempotency-Key": crypto.randomUUID() }),
  // Biblioteca (memoria institucional e governanca)
  bibListar: (filtros = {}) => request("GET", `biblioteca?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v !== "" && v !== null && v !== undefined))}`),
  bibGovernanca: () => request("GET", "biblioteca/governanca"),
  bibRegistro: (id) => request("GET", `biblioteca/${encodeURIComponent(id)}`),
  bibCriar: (dados) => request("POST", "biblioteca", dados, { "Idempotency-Key": crypto.randomUUID() }),
  bibConsultar: (dados) => request("POST", "biblioteca/consultar", dados, { "Idempotency-Key": crypto.randomUUID() }),
  bibAcao: (id, acao, dados = {}) => request("POST", `biblioteca/${encodeURIComponent(id)}/${acao}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  bibResponderParecer: (pid, dados) => request("POST", `biblioteca/pareceres/${encodeURIComponent(pid)}/responder`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  // Sistema: saude, usuarios e exportacao (direcao)
  sistemaSaude: () => request("GET", "sistema/saude"),
  sistemaAgentes: () => request("GET", "sistema/agentes"),
  sistemaAgenteRetorno: (parecerId, dados) => request("POST", `sistema/agentes/pareceres/${encodeURIComponent(parecerId)}/retorno`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  // o que a pessoa pediu às IAs: o que ainda não saiu e o que ficou pronto
  gestaoPedidos: () => request("GET", "gestao/pedidos"),
  gestaoPedidoVisto: (id) => request("POST", `gestao/pedidos/${encodeURIComponent(id)}/visto`, {}, { "Idempotency-Key": crypto.randomUUID() }),
  // Gestão interna (demandas, atas, metas, exceções)
  gestaoDemandas: (consulta = "") => request("GET", `gestao/demandas${consulta ? `?${consulta}` : ""}`),
  gestaoDemanda: (id) => request("GET", `gestao/demandas/${encodeURIComponent(id)}`),
  gestaoCriarDemanda: (d) => request("POST", "gestao/demandas", d, { "Idempotency-Key": crypto.randomUUID() }),
  gestaoTransicao: (id, d) => request("POST", `gestao/demandas/${encodeURIComponent(id)}/transicao`, d, { "Idempotency-Key": crypto.randomUUID() }),
  gestaoComentar: (id, texto) => request("POST", `gestao/demandas/${encodeURIComponent(id)}/comentarios`, { texto }, { "Idempotency-Key": crypto.randomUUID() }),
  gestaoAtas: () => request("GET", "gestao/atas"),
  gestaoCriarAta: (d) => request("POST", "gestao/atas", d, { "Idempotency-Key": crypto.randomUUID() }),
  gestaoRevisarAta: (id) => request("POST", `gestao/atas/${encodeURIComponent(id)}/revisar`, {}, { "Idempotency-Key": crypto.randomUUID() }),
  gestaoMetas: () => request("GET", "gestao/metas"),
  gestaoRevisarMeta: (d) => request("POST", "gestao/metas/revisao", d, { "Idempotency-Key": crypto.randomUUID() }),
  gestaoExcecoes: () => request("GET", "gestao/excecoes"),
  gestaoResumoDiario: () => request("GET", "gestao/resumo-diario"),
  sistemaAgenteControle: (dados) => request("POST", "sistema/agentes/controle", dados, { "Idempotency-Key": crypto.randomUUID() }),
  sistemaLicaoCriar: (dados) => request("POST", "sistema/agentes/licoes", dados, { "Idempotency-Key": crypto.randomUUID() }),
  sistemaLicaoDecidir: (id, acao) => request("POST", `sistema/agentes/licoes/${encodeURIComponent(id)}`, { acao }, { "Idempotency-Key": crypto.randomUUID() }),
  sistemaMembros: () => request("GET", "sistema/membros"),
  sistemaIndependencia: () => request("GET", "sistema/independencia"),
  sistemaAcessos: (usuario = "") => request("GET", `sistema/acessos${usuario ? `?usuario=${encodeURIComponent(usuario)}` : ""}`),
  sistemaExportar: (conjunto = "") => request("GET", `sistema/exportar${conjunto ? `/${encodeURIComponent(conjunto)}` : ""}`),
  sistemaConvidar: (dados) => request("POST", "sistema/membros", dados, { "Idempotency-Key": crypto.randomUUID() }),
  sistemaMembro: (id, dados) => request("POST", `sistema/membros/${encodeURIComponent(id)}`, dados, { "Idempotency-Key": crypto.randomUUID() }),
  // registros de um setor com filtro (?tipo=&estado=&busca=&limite=; ex.: os leads do Comercial no Contato rapido)
  setorFiltrado: (id, filtros = {}) => request("GET", `setor/${encodeURIComponent(id)}?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v !== "" && v != null))}`),
  // pos-venda: pedidos entregues com aceite, garantia e itens, sem valores (L5 de 23/12/2026)
  posvendaEntregas: () => request("GET", "setor/posvenda/entregas"),
  // Salvar = vigia avalia e o servidor grava orcamento + avisos. Uma chave por clique:
  // se a rede repetir o envio, o servidor nao duplica o registro.
  vigiaOrcamento: (entrada) =>
    request("POST", "orcamentos", { entrada: { ...entrada, id: codigoTeste() } }, { "Idempotency-Key": crypto.randomUUID() }),
};
