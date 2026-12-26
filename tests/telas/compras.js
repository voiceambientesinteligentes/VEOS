import { api } from "../js/data/api.js";
import { telaCompra, telaCompras, telaContasPagar, telaNovaCompra } from "../js/ui/views/compras.js";
import { telaEstoque, telaPedido, telaPedidos, telaRecebimentos } from "../js/ui/views/fluxo.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1);
const PED = "11111111-1111-1111-1111-111111111111", COM = "22222222-2222-2222-2222-222222222222";
const enviados = [];
const FALTAS = [{ pedido_id: PED, numero: "PED-00001", cliente_nome: "Cliente TESTE", item_id: "900", nome: "Central TESTE", falta: "5", em_compra: "0", compras: null, custo_zoho: "480" },
  { pedido_id: PED, numero: "PED-00001", cliente_nome: "Cliente TESTE", item_id: "901", nome: "Sensor TESTE", falta: "2", em_compra: "2", compras: "COM-00002", custo_zoho: null }];
const COMPRA = { id: COM, numero: "COM-00002", fornecedor_nome: "Fornecedor TESTE", estado: "parcial", valor_total: "2400.00", previsao_entrega: "2026-09-25", criado_em: "2026-09-20T10:00:00Z", observacao: null, pedido: { id: PED, numero: "PED-00001", cliente_nome: "Cliente TESTE" } };
Object.assign(api, {
  comprasLista: async () => ({ compras: [COMPRA, { ...COMPRA, id: "33333333-3333-3333-3333-333333333333", numero: "COM-00003", estado: "recebida", pedido: null, previsao_entrega: null }] }),
  comprasFaltas: async () => ({ faltas: FALTAS }),
  comprasFornecedores: async () => ({ fornecedores: [{ nome: "Fornecedor TESTE", zoho_id: "77" }] }),
  comprasCriar: async (d) => { enviados.push(d); return { id: COM, numero: "COM-00009" }; },
  compra: async () => ({ compra: COMPRA, itens: [{ id: "i1", ordem: 1, item_id: "900", nome: "Central TESTE", quantidade: "5", recebido: "3", custo_unit: "480" }],
    contas: [{ id: "k1", numero: 1, vencimento: "2026-10-01", valor: "1200", estado: "paga" }, { id: "k2", numero: 2, vencimento: "2026-11-10", valor: "1200", estado: "aberta" }],
    historico: [["criada", { total: 2400, itens: 1 }], ["recebimento", { itens: [{ ordem: 1, quantidade: "3" }] }], ["paga", { data: "2026-10-01", valor: 1000, valor_conta: 1200, modo: "parcial", saldo: 200, conta_saldo: "k3" }]]
      .map(([acao, detalhe], i) => ({ acao, detalhe, em: `2026-09-${20 + i * 5}T10:00:00Z`, quem: "Fernando TESTE" })) }),
  compraAcao: async (id, acao, d) => { enviados.push([acao, d]); return { estado: "recebida", reservas_completadas: ["PED-00001"] }; },
  contasPagar: async (estado) => ({ contas: estado === "aberta" ? [
    { id: "k2", descricao: "COM-00002 parcela 2", fornecedor: "Fornecedor TESTE", categoria: "compra", vencimento: "2026-09-01", valor: "1200", estado: "aberta", compra_id: COM, compra: { id: COM, numero: "COM-00002" }, pedido: null },
    { id: "k3", descricao: "Frete TESTE", fornecedor: "Transportadora TESTE", categoria: "frete", vencimento: "2027-01-10", valor: "150", estado: "aberta", compra_id: null, compra: null, pedido: { id: PED, numero: "PED-00001" } }] : [] }),
  contaPagarCriar: async (d) => { enviados.push(d); return { id: "k9" }; },
  caixaPrevisao: async () => ({ mes_atual: "2026-10", entradas_vencidas: "500", saidas_vencidas: "1200",
    meses: ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04"].map((mes, i) => ({ mes, entradas_previstas: i > 1 ? 3000 : 0, entradas_realizadas: i < 3 ? 2000 : 0, saidas_previstas: i === 3 ? 1200 : 0, saidas_realizadas: i === 2 ? 1350 : 0 })) }),
  fluxoResumo: async () => ({ pedidos: {}, a_receber: "9000.00", vencido: "500.00", faturado_mes: "0.00", recebido_mes: "2000.00", estoque_valor: "1440.00", previsao: [], mes: "2026-10" }),
  fluxoParcelas: async () => ({ parcelas: [] }),
  fluxoPedido: async () => ({ pedido: { id: PED, numero: "PED-00001", cliente_nome: "Cliente TESTE", orcamento_numero: "EST-1", estado: "confirmado", valor_total: "5000", custo_total: "2500", criado_em: "2026-09-20T10:00:00Z" },
    itens: [{ item_id: "900", nome: "Central TESTE", tipo: "produto", quantidade: 5, preco_unit: 1000, custo_unit: 500, reservado_pedido: 3, estoque: { fisico: 3, reservado: 3 } }],
    parcelas: [], notas: [], historico: [], anexos: [],
    caixa: { recebido: "R$ 0,00", compromissos: "R$ 2.400,00", posicao: "-R$ 2.400,00", exposicao: "R$ 2.400,00", pct: "48,00%", gatilho: "ACIONADO", contas: 2, fonte: "Política V1.1 sec.4-9" },
    compras: [{ id: COM, numero: "COM-00002", fornecedor_nome: "Fornecedor TESTE", estado: "parcial", valor_total: "2400.00" }] }),
});
window.prompt = (msg, padrao) => padrao ?? "TESTE";
window.confirm = () => true;
const espera = (ms = 120) => new Promise((r) => setTimeout(r, ms));

rodar(async (v) => {
  if (caso === "lista") {
    await telaCompras(v);
    const t = v.textContent;
    if (!t.includes("Coberta") || !t.includes("Atrasada") || !t.includes("COM-00003")) throw new Error("lista incompleta");
  }
  if (caso === "nova") {
    history.replaceState(null, "", `#nova?pedido=${PED}`);
    await telaNovaCompra(v);
    if (v.querySelectorAll("tbody tr input[type=checkbox]").length !== 1) throw new Error("so a falta sem compra deveria aparecer");
    v.querySelector("#nc-forn").value = "Fornecedor TESTE";
    const venc = v.querySelector("#nc-venc");
    venc.value = "2026-10-20";
    v.querySelector("#nc-nparc").value = "2";
    venc.dispatchEvent(new Event("input"));
    if (!v.textContent.includes("R$ 2.400,00")) throw new Error("total 5 x 480 ausente");
    v.querySelector("form").requestSubmit();
    await espera();
    const d = enviados[0];
    if (!d || d.pedido_id !== PED || d.fornecedor_zoho_id !== "77" || d.parcelas.length !== 2 || d.parcelas[1].valor !== "1200.00" || d.itens[0].custo_unit !== "480.00") throw new Error(JSON.stringify(d));
    history.replaceState(null, "", "#nova");
  }
  if (caso === "detalhe") {
    await telaCompra(v, COM);
    const passos = [...v.querySelectorAll(".trilha li")].map((x) => x.textContent); // a API manda do primeiro para o ultimo; na tela, o mais novo em cima
    if (!passos[0]?.startsWith("Conta paga") || !passos[0].includes("a conta era de R$ 1.200,00 · faltaram R$ 200,00, em uma conta nova") || !passos[2]?.includes("total de R$ 2.400,00 · 1 item")) throw new Error(`histórico: ${JSON.stringify(passos)}`);
    const b = [...v.querySelectorAll("button")].find((x) => x.textContent === "Registrar recebimento");
    b.click();
    await espera();
    if (JSON.stringify(enviados[0]) !== JSON.stringify(["receber", { itens: [{ ordem: 1, quantidade: "2" }] }])) throw new Error(JSON.stringify(enviados));
    if (!v.textContent.includes("Reservas completadas: PED-00001")) throw new Error("sem aviso de reserva");
  }
  if (caso === "contas") {
    await telaContasPagar(v);
    const t = v.textContent;
    if (!t.includes("Vencida") || !t.includes("COM-00002") || !t.includes("PED-00001")) throw new Error("contas incompletas");
    if ([...v.querySelectorAll("tr")].find((tr) => tr.textContent.includes("COM-00002 parcela"))?.textContent.includes("Cancelar")) throw new Error("parcela de compra nao se cancela avulsa");
  }
  if (caso === "recebimentos") {
    await telaRecebimentos(v);
    if (!v.querySelector(".grafico-legenda") || !v.textContent.includes("Acumulado a partir de hoje")) throw new Error("previsao de caixa ausente");
  }
  if (caso === "pedidos") {
    // um "Criar pedido" por orcamento aceito: sao acoes de lista, nenhuma leva o ouro
    api.fluxoPedidos = async () => ({ pedidos: [{ id: PED, numero: "PED-00001", cliente_nome: "Cliente TESTE", orcamento_numero: "EST-1", estado: "confirmado", valor_total: "5000", criado_em: "2026-09-20T10:00:00Z" }] });
    api.fluxoOrcamentosAceitos = async () => ({ orcamentos: ["Um", "Dois", "Três"].map((n, i) => ({ zoho_id: `z${i}`, cliente: `Cliente ${n} TESTE`, nome: `EST-1${i}`, data: "2026-10-01", total: "12800" })) });
    await telaPedidos(v);
    const criar = [...v.querySelectorAll("button")].filter((b) => b.textContent === "Criar pedido");
    if (criar.length !== 3 || !v.textContent.includes("Cliente Três TESTE") || !v.textContent.includes("PED-00001")) throw new Error("lista de pedidos incompleta");
    if (criar.some((b) => b.classList.contains("btn-primary"))) throw new Error("ouro em toda linha da lista");
  }
  if (caso === "pedido") {
    await telaPedido(v, PED, { papel: "direcao" });
    const t = v.textContent;
    if (!t.includes("Caixa do pedido (Política V1.1)") || !t.includes("exige autorização expressa da direção") || !t.includes("Comprar o que falta")) throw new Error("caixa do pedido ausente");
  }
  if (caso === "estoque") {
    // L2: comprar para o estoque (sem pedido) pela busca do catalogo
    api.comprasFaltas = async () => ({ faltas: [] });
    api.fluxoEstoque = async () => ({ itens: [{ zoho_id: "PRD-0042", codigo: "PRD-0042", nome: "Módulo TESTE", compra: "75.5", saldo: { fisico: "1" } }] });
    await telaNovaCompra(v);
    if (!v.textContent.includes("Nenhum item ainda")) throw new Error("sem aviso de itens vazios");
    const busca = v.querySelector("#nc-busca");
    busca.value = "modulo";
    busca.dispatchEvent(new Event("input"));
    await espera(450);
    [...v.querySelectorAll("button")].find((x) => x.textContent === "Adicionar").click();
    v.querySelector("#nc-forn").value = "Fornecedor TESTE";
    const venc = v.querySelector("#nc-venc");
    venc.value = "2026-10-20";
    venc.dispatchEvent(new Event("input"));
    if (!v.textContent.includes("R$ 75,50")) throw new Error("total 1 x 75,50 ausente");
    v.querySelector("form").requestSubmit();
    await espera();
    const d = enviados.at(-1);
    if (!d || d.pedido_id !== null || d.itens.length !== 1 || d.itens[0].item_id !== "PRD-0042" || d.itens[0].custo_unit !== "75.50") throw new Error(JSON.stringify(d));
  }
  if (caso === "estoque_tela") {
    // F17/L3: inventario em lote so para direcao e operacoes; coluna Codigo e o modelo da planilha
    api.fluxoEstoque = async () => ({ pagina: 1, itens: [{ zoho_id: "PRD-0042", codigo: "PRD-0042", nome: "Módulo TESTE", sku: "M1", compra: "75.5", saldo: { fisico: "2", reservado: "0", custo_medio: "70" } }] });
    await telaEstoque(v, { papel: "vendas" });
    if (v.textContent.includes("Inventário inicial em lote")) throw new Error("vendas nao lanca inventario (a rota recusa)");
    if (!v.textContent.includes("PRD-0042")) throw new Error("coluna Código ausente");
    v.replaceChildren();
    await telaEstoque(v, { papel: "operacoes" });
    if (!v.textContent.includes("Inventário inicial em lote") || !v.textContent.includes("Baixar modelo de inventário")) throw new Error("operacoes sem o inventario e o modelo");
  }
  if (caso === "parcelas") {
    // V3/L1: receber com o valor do titulo e estornar o recebido (financas)
    const base = await api.fluxoPedido();
    api.fluxoPedido = async () => ({ ...base, pedido: { ...base.pedido, estado: "faturado" },
      parcelas: [{ id: "p1", numero: 1, descricao: "Entrada", vencimento: "2026-09-01", valor: "2000", estado: "recebida", recebido_em: "2026-09-01", valor_recebido: "2000" },
        { id: "p2", numero: 2, descricao: null, vencimento: "2026-10-01", valor: "3000", estado: "aberta" }] });
    api.fluxoReceber = async (id, d) => { enviados.push(["receber", id, d]); return {}; };
    api.fluxoEstornarParcela = async (id, d) => { enviados.push(["estorno", id, d]); return {}; };
    await telaPedido(v, PED, { papel: "financas" });
    [...v.querySelectorAll("button")].find((x) => x.textContent === "Registrar recebimento").click();
    await espera();
    const r = enviados.find((x) => x[0] === "receber");
    if (!r || r[1] !== "p2" || r[2].valor !== "3000.00" || r[2].modo) throw new Error(JSON.stringify(enviados));
    [...v.querySelectorAll("button")].find((x) => x.textContent === "Estornar").click();
    await espera();
    const e = enviados.find((x) => x[0] === "estorno");
    if (!e || e[1] !== "p1" || e[2].motivo !== "TESTE") throw new Error(JSON.stringify(enviados));
  }
  if (caso === "encerrar") {
    // V13: compra recebida em parte encerra o saldo
    await telaCompra(v, COM);
    const b = [...v.querySelectorAll("button")].find((x) => x.textContent.startsWith("Encerrar saldo"));
    if (!b) throw new Error("sem botao de encerrar saldo");
    api.compraAcao = async (id, acao, d) => { enviados.push([acao, d]); return { estado: "recebida", total_recebido: "1440.00", contas_reduzidas_em: "960.00" }; };
    b.click();
    await espera();
    if (JSON.stringify(enviados.at(-1)) !== JSON.stringify(["encerrar", { motivo: "TESTE" }])) throw new Error(JSON.stringify(enviados));
  }
});
