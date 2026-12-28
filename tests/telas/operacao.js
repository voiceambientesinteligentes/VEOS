// Operacao comercial do zero: montador de orcamento, ficha do orcamento, clientes, captacao e
// "Comecar a operar", com a API simulada (dados TESTE). Cada caso e um hash.
import { api } from "../js/data/api.js";
import { telaCliente, telaClientes } from "../js/ui/views/clientes.js";
import { telaNovoOrcamento, telaOrcamentoFicha, telaOrcamentos } from "../js/ui/views/orcamento.js";
import { telaContatoRapido, telaConteudo, telaProspeccao } from "../js/ui/views/captacao.js";
import { telaOperar } from "../js/ui/views/operar.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "montador";
const CLI = { id: "11111111-1111-1111-1111-111111111111", codigo: "CLI-00001", tipo: "pf", nome: "Cliente TESTE Silva", telefone: "47999998888", email: "teste@veos-teste.invalid", cidade: "Itajaí", uf: "SC", origem: "instagram", aceita_contato: true, estado: "ativo", criado_em: "2026-11-04T10:00:00Z" };
const PROD = [
  { id: "22222222-2222-2222-2222-222222222222", codigo: "PRD-0001", nome: "Interruptor inteligente TESTE", marca: "X", modelo: "4 teclas", unidade: "un", custo_ultimo: 180, preco_venda: null, foto: null },
  { id: "33333333-3333-3333-3333-333333333333", codigo: "PRD-0002", nome: "Access point TESTE", unidade: "un", custo_ultimo: 900, preco_venda: 2400, foto: null },
];
const ORC = { id: "44444444-4444-4444-4444-444444444444", numero: "ORV-00007", versao: 2, serie: "s", cliente_id: CLI.id, cliente_nome: CLI.nome, referencia: null, condicao: "40% na assinatura, 60% na entrega", estado: "enviado", valor_total: "12800.00", desconto: "200.00",
  validade: "2026-11-20", prazo_execucao: "30 dias", enviado_em: "2026-11-04T12:00:00Z", criado_em: "2026-11-04T11:00:00Z", resumo: { mc_politica: 41.2, faixa: "VERDE", alcada: "FLUXO NORMAL" } };
const ITENS = [{ ordem: 1, secao: "Sala", tipo: "produto", nome: "Interruptor inteligente TESTE", quantidade: "4", unidade: "un", preco_unit: "800.00", custo_unit: "217.00", produto_id: PROD[0].id },
  { ordem: 2, secao: "Sala", tipo: "servico", nome: "Programação e configuração", quantidade: "10", unidade: "h", preco_unit: "980.00", custo_unit: "80.00" }];
const FORM = { respostas: { impostos: { dados: { aliquota_produto_pct: "6", aliquota_servico_pct: "6" } } } };
const salvos = [];
// o banco manda do mais novo para o mais antigo
const passos = (...lista) => lista.map(([acao, detalhe], i) => ({ acao, detalhe, em: `2026-11-0${9 - i}T12:00:00Z`, quem: "Fernando TESTE" }));
Object.assign(api, {
  cfoFormulario: async () => FORM, cfoOrcamentos: async () => ({ rbt12: { valor: 300000 }, orcamentos: [] }),
  cfoFaturamento: async () => ({ rbt12: { valor: 300000 } }), cfoProdutos: async () => ({ produtos: [] }), cfoCambio: async () => ({ serie: [] }),
  produtos: async () => ({ total: PROD.length, produtos: PROD }),
  clientes: async () => ({ clientes: caso === "clientes-vazio" ? [] : [CLI] }),
  cliente: async () => ({ cliente: CLI, orcamentos: [ORC], pedidos: [{ id: "66666666-6666-6666-6666-666666666666", numero: "PED-00001", estado: "em_execucao", valor_total: "12800.00", criado_em: "2026-11-05T10:00:00Z" }], oportunidades: [{ id: "77777777-7777-7777-7777-777777777777", tipo: "oportunidade", titulo: "Projeto TESTE", estado: "visita", valor: "12800.00", atualizado_em: "2026-11-04T10:00:00Z" }], historico: passos(["cadastro", { campos: ["fase_obra", "internet"] }], ["alterado", { campos: ["telefone", "endereco_obra"] }], ["criado", { nome: CLI.nome, tipo: "pf", telefone: CLI.telefone, origem: "instagram" }]),
    parcelas: [{ id: "p1", pedido_id: "66666666-6666-6666-6666-666666666666", numero: 1, descricao: "Entrada", vencimento: "2026-11-10", valor: "6400.00", estado: "recebida", recebido_em: "2026-11-10", valor_recebido: "6400.00" }],
    contratos: [], atividades: [{ id: "a1", tipo: "visita", titulo: "Visita TESTE", quando: "2030-01-10T13:00:00Z", estado: "agendada" }] }),
  clienteSalvar: async (d) => ({ id: CLI.id, codigo: "CLI-00002", ...d }),
  comercialOrcamentos: async () => ({ orcamentos: [ORC, { ...ORC, id: "55555555-5555-5555-5555-555555555555", numero: "ORV-00008", versao: 1, estado: "aceito", pedido_id: "66666666-6666-6666-6666-666666666666" }] }),
  comercialOrcamento: async () => ({ orcamento: ORC, itens: ITENS, cliente: CLI, historico: passos(["enviado", { de: "rascunho" }], ["aprovado_direcao", { alcada: "DIRECAO", motivo: "cliente antigo TESTE" }], ["nova_versao", { versao: 2, total: "12800.00", alcada: "DIRECAO" }]), versoes: [{ id: ORC.id, versao: 2, estado: "enviado", valor_total: "12800.00", criado_em: ORC.criado_em }, { id: "x", versao: 1, estado: "substituido", valor_total: "13000.00", criado_em: ORC.criado_em }] }),
  comercialOrcamentoCriar: async (p) => { salvos.push(p); return { id: ORC.id, numero: "ORV-00009", versao: 1 }; },
  // fila da direcao (23/12/2026): a direcao ve Aprovar/Devolver; os canais (so nomes) para quem nao ve o CFO
  me: async () => ({ papel: "direcao", nome: "Direção TESTE" }),
  comercialCanais: async () => ({ canais: [{ nome: "Arquiteto", padrao: true }, { nome: "Direto", padrao: false }] }),
  comercialOrcamentosAguardando: async () => ({ orcamentos: [{ ...ORC, id: "88888888-8888-8888-8888-888888888888", numero: "ORV-00010", versao: 1, estado: "rascunho", alcada: "DIRECAO", precisa_direcao: "true", aprovado_em: null }] }),
  orcamentoAprovar: async () => ({ ok: true }), orcamentoDevolver: async () => ({ ok: true }),
  retomar: async () => ({ numero: "EST-000123", data: "2026-05-02", status: "draft", cliente_nome: "Cliente TESTE antigo", cliente_zoho_id: null, total: 44500, desconto: 500, notas: "",
    itens: [{ secao: "Rede", tipo: "servico", nome: "Infraestrutura TESTE", descricao: "", quantidade: 0.118, unidade: "serviço", preco_antigo: 45000, item_id: null, custo_zoho: null, produto: null }] }),
  retomarLista: async () => ({ orcamentos: [{ zoho_id: "9001", numero: "EST-000123", data: "2026-05-02", status: "draft", cliente: "Cliente TESTE antigo", total: 45000, retomado: null }] }),
  setor: async (id) => ({ setor: id, registros: id === "vendas" ? [{ id: "r1", tipo: "parceiro", titulo: "Studio TESTE", estado: "prospectado", dados: { escritorio: "Studio TESTE", contato: "Marina", nivel: "A", ultimo_contato: "2026-11-04" } }, { id: "r2", tipo: "lead", titulo: "Lead TESTE", estado: "novo", dados: {} }] : [], tarefas: [], alertas: [] }),
  criarRegistro: async (r) => ({ id: "r9", ...r, cadencia: { toques_gerados: 1, rascunhos: 1 } }),
  // Contato rapido (V37): leads do Comercial com o mesmo telefone
  setorFiltrado: async () => ({ registros: [{ id: "r3", tipo: "lead", titulo: "Lead antigo TESTE", estado: "novo", dados: { telefone: "(47) 98888-1234" } }] }),
});

rodar(async (v) => {
  const t = () => v.textContent;
  const exigir = (...xs) => { for (const x of xs) if (!t().includes(x)) throw new Error(`falta: ${x}`); };
  if (caso === "montador") {
    await telaNovoOrcamento(v, { clienteId: CLI.id });
    await new Promise((r) => setTimeout(r, 50));
    exigir("1. Cliente", "Cliente TESTE Silva", "Interruptor inteligente TESTE", "sugerido pela Política V1", "preço de tabela", "Conferência do CFO");
    // adiciona um produto e um servico; a margem aparece
    v.querySelector(".orc-produto button").click();
    [...v.querySelectorAll("button")].find((b) => b.textContent.startsWith("+ Programação"))?.click();
    exigir("Geral", "Total ao cliente");
    // o servico entra sem preco/custo (sem custo-hora): avisa e nao calcula margem inventada
    if (!/sem custo|Faltam/.test(t())) throw new Error("deveria avisar o item de serviço sem custo");
    // preenche custo e preco do servico
    const linhas = v.querySelectorAll(".orc-tabela tbody tr");
    const inputs = linhas[1].querySelectorAll(".input");
    inputs[2].value = "200"; inputs[2].dispatchEvent(new Event("input"));
    inputs[3].value = "80"; inputs[3].dispatchEvent(new Event("input"));
    exigir("Margem ", "Alçada");
    // o subtotal do ambiente e o total acompanham o que foi digitado, mesmo com a contagem do item que entrou ainda correndo
    const centavos = (s) => Number(s.replace(/[^\d]/g, "")), ambiente = () => centavos(v.querySelector(".orc-ambiente .field-hint").textContent.split("·")[1]);
    await new Promise((r) => setTimeout(r, 900));
    const total = () => centavos(v.querySelector(".orc-total").textContent);
    if (total() !== ambiente() || total() !== centavos(v.querySelector(".orc-pilula strong").textContent) || total() <= 80000) throw new Error(`totais diferentes: resumo ${total()}, ambiente ${ambiente()}`);
    // o mesmo produto de novo soma na quantidade; com outro ambiente escrito, a linha pode mudar para ele
    v.querySelector(".orc-produto button").click();
    if (v.querySelectorAll(".orc-tabela tbody tr").length !== 2 || v.querySelector(".orc-qtd input").value !== "2") throw new Error("o mesmo produto deveria somar na quantidade");
    if (v.querySelector(".orc-desc select")) throw new Error("com um ambiente só, não há para onde mudar");
    // o nome comprido do ambiente nao pode esconder o total e o "x" da linha (o kit confere no fim)
    const NOVO = "Área externa e piscina do condomínio TESTE", ambientes = () => [...v.querySelectorAll(".orc-ambiente h3")].map((x) => x.textContent).join();
    const amb = v.querySelector("#orc-ambiente"); amb.value = NOVO; amb.dispatchEvent(new Event("input"));
    // pelo teclado a seta so passa pelos nomes; a linha muda com Enter, e o foco vai junto com ela
    const mudar = v.querySelector(".orc-desc select"), tecla = (key) => mudar.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    tecla("ArrowDown"); mudar.value = NOVO; mudar.dispatchEvent(new Event("change"));
    if (ambientes() !== "Geral") throw new Error("a seta do teclado não deveria mudar a linha de ambiente");
    tecla("Enter");
    if (ambientes() !== `${NOVO},Geral`) throw new Error(`a linha deveria mudar de ambiente: ${ambientes()}`);
    if (document.activeElement !== v.querySelector(".orc-tabela tbody tr")) throw new Error("o foco deveria ir com a linha");
    // com o mouse ou o dedo, escolher ja muda
    const volta = v.querySelector(".orc-desc select"); volta.value = "Geral"; volta.dispatchEvent(new Event("change"));
    if (ambientes() !== "Geral") throw new Error("a linha deveria voltar para o ambiente");
    // "12.500" e doze mil e quinhentos; o campo nao mostra ponto de milhar, para o fim poder ser apagado sem mudar o tamanho do valor
    const campo = (i, k) => v.querySelectorAll(".orc-tabela tbody tr")[i].querySelectorAll(".input")[k], digitar = (i, k, x) => { campo(i, k).value = x; campo(i, k).dispatchEvent(new Event("input")); };
    const servico = [...v.querySelectorAll(".orc-tabela tbody tr")].findIndex((x) => x.querySelector(".input").value.startsWith("Programação"));
    const totalDa = () => v.querySelectorAll(".orc-tot")[servico].textContent;
    digitar(servico, 1, "1"); digitar(servico, 2, "12.500");
    if (!totalDa().includes("12.500,00")) throw new Error(`"12.500" virou ${totalDa()}`);
    digitar(servico, 2, "-5");
    exigir("não podem ser negativos");
    digitar(servico, 2, "12.500"); digitar(servico, 1, "0,118");
    amb.dispatchEvent(new Event("input")); // redesenha: o que foi digitado continua inteiro
    if (campo(servico, 1).value !== "0,118" || campo(servico, 2).value !== "12500,00") throw new Error(`depois de redesenhar: ${campo(servico, 1).value} × ${campo(servico, 2).value}`);
    if (!totalDa().includes("1.475,00")) throw new Error(`0,118 × 12.500 virou ${totalDa()}`);
    digitar(servico, 1, "4"); digitar(servico, 2, "200");
    [...v.querySelectorAll("button")].find((b) => b.textContent === "Salvar orçamento").click();
    await new Promise((r) => setTimeout(r, 30));
    if (salvos.length !== 1) throw new Error("não salvou");
    const p = salvos[0];
    if (p.cliente_id !== CLI.id || p.itens.length !== 2 || p.itens[0].produto_id !== PROD[0].id) throw new Error(`payload errado ${JSON.stringify(p).slice(0, 200)}`);
    if (!(Number(p.itens[0].preco_unit) > 0)) throw new Error("produto sem preço sugerido");
  } else if (caso === "montador-sem-cliente") {
    await telaNovoOrcamento(v, {});
    if (!v.querySelector("#orc-cli-busca")) throw new Error("busca de cliente");
    exigir("+ Cadastrar cliente novo", "Nenhum item ainda");
    [...v.querySelectorAll("button")].find((b) => b.textContent === "Salvar orçamento").click();
    exigir("Escolha ou cadastre o cliente.", "Inclua pelo menos um item.");
    [...v.querySelectorAll("button")].find((b) => b.textContent === "+ Cadastrar cliente novo").click();
    if (!v.querySelector("#cl-nome")) throw new Error("formulário de cliente");
  } else if (caso === "nova-versao") {
    // a versao nova comeca igual a anterior, com o mesmo desconto (antes ele sumia e o total subia sem aviso)
    ITENS[1].unidade = "serviço"; // unidade comprida: no celular o numero nao pode ficar cortado (o kit confere)
    await telaNovoOrcamento(v, { editarId: ORC.id });
    exigir("Nova versão de ORV-00007 (v2)", "R$ 12.800,00", "R$ 200,00 (1,5%)");
    if (v.querySelector("#orc-desc").value !== "200,00" || v.querySelector("#orc-desc-modo").value !== "rs") throw new Error("o desconto da versão anterior sumiu");
    const qtd = v.querySelectorAll(".orc-qtd input")[1]; qtd.value = "1.250,5"; qtd.dispatchEvent(new Event("input"));
    v.querySelector("#orc-ambiente").dispatchEvent(new Event("input"));
    if (v.querySelectorAll(".orc-qtd input")[1].value !== "1250,5") throw new Error("quantidade com milhar e casa decimal");
    // tirar uma linha: o foco fica na que ocupou o lugar
    v.querySelector(".orc-rem button").click();
    if (document.activeElement !== v.querySelector(".orc-tabela tbody tr")) throw new Error("o foco se perdeu ao remover a linha");
    [...v.querySelectorAll("button")].find((b) => b.textContent === "Salvar nova versão").click();
    await new Promise((r) => setTimeout(r, 30));
    if (salvos[0]?.desconto !== "200.00" || salvos[0].substitui !== ORC.id || salvos[0].valor_total !== "1225290.00") throw new Error(`payload errado ${JSON.stringify(salvos[0]).slice(0, 300)}`);
    // termina com um preco grande: o kit confere se o numero cabe no campo
    const preco = v.querySelector(".orc-valor-un input"); preco.value = "125.000"; preco.dispatchEvent(new Event("input")); v.querySelector("#orc-ambiente").dispatchEvent(new Event("input"));
    if (v.querySelector(".orc-valor-un input").value !== "125000,00") throw new Error("preço grande");
  } else if (caso === "retomar") {
    // orcamento antigo do Zoho: volta igual (preco, quantidade e desconto), sem recalcular
    await telaNovoOrcamento(v, { zohoId: "9001" });
    exigir("Retomando EST-000123", "com os mesmos preços, quantidades, desconto, impostos e ajuste");
    if (v.querySelector(".orc-qtd input").value !== "0,118" || v.querySelector("#orc-desc").value !== "500,00") throw new Error("quantidade ou desconto do orçamento antigo");
  } else if (caso === "ficha") {
    await telaOrcamentoFicha(v, ORC.id);
    exigir("ORV-00007 · versão 2", "Enviado ao cliente", "Proposta em PDF e envio", "Cliente aceitou → gerar pedido", "Cliente recusou", "Nova versão (editar)", "v1", "Substituído", "Margem (Política V1)",
      "Aprovado pela direção", "motivo: cliente antigo TESTE", "versão 2 · total de R$ 12.800,00 · precisa da direção");
  } else if (caso === "lista") {
    await telaOrcamentos(v, "veos");
    exigir("ORV-00007 v2", "Aceito", "Em aberto", "+ Novo orçamento", "Aguardando a direção (1)", "ORV-00010 v1", "Aprovar", "Devolver", "Alçada");
  } else if (caso === "zoho") {
    await telaOrcamentos(v, "zoho");
    exigir("Retomar orçamentos antigos do Zoho", "EST-000123", "Retomar");
  } else if (caso === "clientes" || caso === "clientes-vazio") {
    await telaClientes(v);
    exigir("Clientes", caso === "clientes" ? "CLI-00001" : "Nenhum cliente cadastrado ainda");
    [...v.querySelectorAll("button")].find((b) => b.textContent === "+ Novo cliente").click();
    exigir("Cadastrar cliente", "LGPD");
    v.querySelector("form.form-cliente").dispatchEvent(new Event("submit", { cancelable: true }));
    exigir("Informe o nome do cliente.");
    const novo = [...v.querySelectorAll("button")].find((b) => b.textContent === "+ Novo cliente");
    if (novo.getAttribute("aria-expanded") !== "true" || document.activeElement?.id !== "cl-nome") throw new Error("o formulário não abriu com o cursor no nome");
    novo.click();
    if (v.querySelector("form.form-cliente") || novo.getAttribute("aria-expanded") !== "false") throw new Error("tocar de novo não fecha o formulário");
    novo.click(); // termina aberto: o teste geral confere a tela com o formulario
  } else if (caso === "cliente") {
    await telaCliente(v, CLI.id);
    exigir("Cliente TESTE Silva", "CLI-00001", "+ Novo orçamento", "+ Oportunidade no funil", "ORV-00007", "Abrir WhatsApp", "(47) 99999-8888",
      "Contas a receber", "PED-00001", "recebida em", "Contratos de suporte", "Nenhum contrato de suporte", "Atividades", "Visita TESTE", "Visita", "+ Atividade", "Cadastro completado", "fase da obra, internet e Wi-Fi da casa", "telefone, endereço da obra");
    [...v.querySelectorAll("button")].find((b) => b.textContent === "+ Oportunidade no funil").click();
    if (v.querySelector("#f-oportunidade-cliente_ref")?.value !== "CLI-00001") throw new Error("oportunidade não veio ligada ao cliente");
  } else if (caso === "contato") {
    await telaContatoRapido(v);
    exigir("Contato rápido", "Registrar contato");
    v.querySelector("#ct-nome").value = "Lead TESTE"; v.querySelector("#ct-tel").value = "47999990000";
    v.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));
    exigir("Contato registrado", "Já é projeto: cadastrar como cliente e orçar");
  } else if (caso === "contato-duplicado") {
    // mesmo telefone de um cliente e de um lead: avisa e so grava no segundo clique
    await telaContatoRapido(v);
    v.querySelector("#ct-nome").value = "Lead TESTE"; v.querySelector("#ct-tel").value = "(47) 99999-8888";
    v.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));
    exigir("Este telefone já está no VEOS", "Cliente Cliente TESTE Silva (CLI-00001)", "Registrar mesmo assim");
    if (t().includes("Contato registrado")) throw new Error("gravou sem avisar");
    v.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));
    exigir("Contato registrado");
    // o lead com o mesmo numero (5547... / formatado) tambem e achado
    v.querySelector("#ct-nome").value = "Outro TESTE"; v.querySelector("#ct-tel").value = "5547988881234";
    v.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));
    exigir("Lead Lead antigo TESTE (Novo)");
  } else if (caso === "contato-recepcao") {
    // F19 e L4: a recepcao ve so "avise o Comercial"; WhatsApp, telefone e Google sao origens do lead
    await telaContatoRapido(v, { papel: "secretaria", nome: "Recepção TESTE" });
    exigir("Avise o Comercial; a tarefa de retorno em 1 hora já está no Radar dele.");
    if (t().includes("desqualificado") || t().includes("montar o orçamento")) throw new Error("roteiro da recepcao cita acao que ela nao tem");
    const origens = [...v.querySelectorAll("#ct-origem option")].map((o) => o.value);
    for (const o of ["whatsapp", "telefone", "google"]) if (!origens.includes(o)) throw new Error(`origem ausente: ${o}`);
  } else if (caso === "prospeccao") {
    await telaProspeccao(v);
    exigir("Prospecção ativa", "Google Maps", "Studio TESTE", "Mensagem 1:1", "Cuidados");
  } else if (caso === "conteudo") {
    await telaConteudo(v);
    [...v.querySelectorAll("button")].find((b) => b.textContent === "Gerar calendário").click();
    exigir("Levar os 12 posts ao Marketing", "Copiar legenda", "#automacaoresidencial", "Rotina do Instagram");
  } else if (caso === "operar") {
    await telaOperar(v);
    exigir("etapas com movimento", "Próximo passo", "Preparar (uma vez)", "Trazer cliente", "Vender", "Entregar e receber", "Contato rápido", "Novo orçamento");
  }
});
