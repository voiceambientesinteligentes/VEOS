// ORCAMENTOS do VEOS, do zero ao pedido:
//   #/orcamentos               lista (situacao, validade, proximo passo) + "Retomar do Zoho"
//   #/orcamentos/novo[?cliente=|?zoho=]   montador: cliente, ambientes, produtos do catalogo com foto,
//                              mao de obra, desconto, condicao; margem e alcada ao vivo (Politica V1)
//   #/orcamentos/:id           ficha: itens, conferencia, versoes, historico e as acoes do ciclo
//                              (PDF, enviado, aceito -> pedido, recusado, nova versao)
// Custo e margem nunca vao para o cliente (o PDF e outra tela). Nada e enviado sozinho.
import { api } from "../../data/api.js";
import { hojeSP } from "../../domain/dia.js";
import { impostosSimulados, diagnosticoParams } from "../../domain/cfo_cenarios.js";
import { formatarTelefone } from "../../domain/clientes.js";
import { numeroDigitado } from "../../domain/compras.js";
import { condicaoSugerida } from "../../domain/condicao.js";
import { parametros } from "../../domain/formulario_cfo.js";
import { comNumero, formatBRL, formatDate, formatDateTime } from "../../domain/format.js";
import { AMBIENTES_SUGERIDOS, analise, centavos, linhasDosItens, milesimos, paraSalvar, precoDoProduto, precoHora, proximoPasso, SERVICOS, SITUACOES, totais, totalLinha, errosOrcamento } from "../../domain/orcamento.js";
import { composicao } from "../../domain/tempos.js";
import { legivel, noMeio } from "../../domain/texto.js";
import { abreForm } from "../abre_form.js";
import { clear, errorNotice, field, h, method, panel, stamp, stat, table } from "../dom.js";
import { frase } from "../frase.js";
import { painelFicha } from "../titulo.js";
import { contarAte, reduzido } from "../movimento.js";
import { nomeCodigo } from "../nome.js";
import { historicoDaFicha } from "../passos.js";
import { formularioCliente } from "./clientes.js";

const brl = (v) => (v === null || v === undefined ? "—" : formatBRL(String(Number(v).toFixed(2))));
const pct = (v) => (v === null || v === undefined ? "—" : `${String(Math.round(v * 10) / 10).replace(".", ",")}%`);
const n = (v) => { const s = String(v ?? "").trim(); if (!s) return null; const x = Number(s); return Number.isFinite(x) ? x : null; }; // valor guardado (ponto = decimal)
const digitado = (v) => n(numeroDigitado(v)); // o que a pessoa escreveu: "12.500" e doze mil e quinhentos
// Nos campos: quantidade com ate 3 casas (0,118) e dinheiro com 2. Sem ponto de milhar: apagando o fim de "12.500,00" sobraria "12.50"
const qtdBR = (v) => (n(v) === null ? String(v ?? "") : String(milesimos(n(v))).replace(".", ","));
const valorBR = (v) => (n(v) === null ? String(v ?? "") : centavos(n(v)).toFixed(2).replace(".", ","));
const FAIXA_TOM = { VERDE: "ok", ACEITAVEL: "ok", ATENCAO: "warn", "NAO APROVADO": "risk", "NAO RESOLVIDO": "neutral" };
const FAIXA_TXT = { VERDE: "Verde (35% ou mais)", ACEITAVEL: "Aceitável (30% a 35%)", ATENCAO: "Atenção (25% a 30%)", "NAO APROVADO": "Não aprovado (abaixo de 25%)", "NAO RESOLVIDO": "Margem não resolvida" };
const ALCADA_TXT = { "FLUXO NORMAL": "fluxo normal", "AUTONOMIA COMERCIAL": "autonomia comercial", DIRECAO: "direção", "NAO RESOLVIDO": "margem não resolvida", "EXCEPCIONAL - NOVA ANALISE INTEGRAL": "excepcional: nova análise integral", EXTRAORDINARIA: "extraordinária" };
const ALCADA_TOM = { "FLUXO NORMAL": "ok", "AUTONOMIA COMERCIAL": "ok", DIRECAO: "warn", "NAO RESOLVIDO": "neutral", "EXCEPCIONAL - NOVA ANALISE INTEGRAL": "risk", EXTRAORDINARIA: "risk" };
const alcadaTxt = (a) => ALCADA_TXT[a] ?? String(a ?? "margem não resolvida").toLowerCase();
const situacao = (e) => stamp(...(SITUACOES[e] ?? [e, "neutral"]));

// ---------------------------------------------------------------- contexto de preco (CFO)
/** Impostos, comissao, custo-hora e custo real dos produtos. Sem acesso (vendas): so o que o catalogo mostra. */
async function contextoPreco() {
  const ctx = { p: null, imp: null, v: 0, rotulo: "LACUNA", texto: null, custoHora: null, cfo: null, validadeDias: 7, entradaPct: 40, canais: [], tempos: [], metrosPorPonto: 25 };
  try {
    const [{ respostas }, orc] = await Promise.all([api.cfoFormulario(), api.cfoFaturamento().catch(() => ({ rbt12: null }))]);
    const p = parametros(respostas);
    const dp = diagnosticoParams(p, impostosSimulados(orc.rbt12) ?? impostosSimulados({ valor: 0 }));
    Object.assign(ctx, { p, imp: { produto: dp.params.tProduto, servico: dp.params.tServico }, v: p.v ?? 0, rotulo: dp.rotulo, texto: dp.texto, custoHora: p.hora?.custoHora ?? null,
      validadeDias: p.validadeDias ?? 7, entradaPct: p.entradaPct ?? 40, canais: p.canais ?? [], tempos: p.tempos ?? [], metrosPorPonto: p.metrosPorPonto ?? 25 });
    const [{ produtos }, cb] = await Promise.all([api.cfoProdutos(), api.cfoCambio().catch(() => ({ serie: [] }))]);
    const ptax = cb.serie?.length ? cb.serie[cb.serie.length - 1] : null;
    ctx.cfo = { produtos, p, serie: cb.serie ?? [], cambio: ptax ? Math.round(ptax.venda * (1 + (p.margemCambial ?? 0) / 100) * 10000) / 10000 : null, tProduto: ctx.imp.produto, v: ctx.v, ptax };
  } catch { /* perfil sem acesso ao CFO: preco de tabela e custo do catalogo */ }
  // sem acesso ao CFO (vendas): so os nomes dos canais, para o orcamento levar o canal certo (o servidor calcula a alcada)
  if (!ctx.canais.length) { try { ctx.canais = (await api.comercialCanais()).canais.map((c) => ({ nome: c.nome, v: null })); } catch { /* sem canais */ } }
  return ctx;
}

// ---------------------------------------------------------------- lista
export async function telaOrcamentos(root, aba = "veos") {
  const abas = h("div", { class: "segmented", role: "tablist" });
  const corpo = h("div", { class: "stack" });
  for (const [id, t] of [["veos", "Orçamentos do VEOS"], ["zoho", "Retomar do Zoho"]]) {
    const b = h("button", { class: "btn", type: "button", role: "tab", "aria-selected": String(id === aba), dataset: { aba: id } }, t);
    b.addEventListener("click", () => { location.hash = id === "veos" ? "#/orcamentos" : "#/orcamentos?aba=zoho"; });
    abas.append(b);
  }
  root.append(h("div", { class: "barra-lista" }, abas, h("a", { class: "btn btn-primary", href: "#/orcamentos/novo" }, "+ Novo orçamento")), corpo);
  if (aba === "zoho") return listaZoho(corpo);
  const estado = h("select", { class: "select", id: "orc-estado", "aria-label": "Situação" }, h("option", { value: "" }, "Todas (vigentes)"), Object.entries(SITUACOES).filter(([k]) => k !== "substituido").map(([k, [t]]) => h("option", { value: k }, t)));
  const busca = h("input", { class: "input", type: "search", id: "orc-busca", placeholder: "Cliente ou número", "aria-label": "Buscar orçamento" });
  estado.value = new URLSearchParams(location.hash.split("?")[1] ?? "").get("estado") ?? "";
  const lista = h("div", { class: "stack-s", "aria-live": "polite" });
  const fila = h("div", { class: "stack-s", "aria-live": "polite" });
  const eu = await api.me().catch(() => null);
  let t;
  // fila "Aguardando a direção": orcamentos que exigem a alcada da direcao (a direcao aprova ou devolve com motivo)
  async function desenharFila() {
    try {
      const { orcamentos } = await api.comercialOrcamentosAguardando();
      clear(fila);
      if (!orcamentos.length) return;
      const direcao = eu?.papel === "direcao";
      const acao = (o, texto, cls, fn) => { const b = h("button", { class: `btn ${cls} btn-mini`, type: "button" }, texto); b.addEventListener("click", async () => { b.disabled = true; try { if (await fn(o) !== false) { await desenharFila(); await desenhar(); } } catch (e) { fila.append(errorNotice(e.message)); } finally { b.disabled = false; } }); return b; };
      const aprovar = async (o) => { const obs = prompt(`Aprovar ${o.numero} v${o.versao} fora da alçada comercial? Observação (opcional):`, ""); if (obs === null) return false; await api.orcamentoAprovar(o.id, obs.trim() || null); };
      const devolver = async (o) => { const m = prompt(`Devolver ${o.numero} v${o.versao} para quem montou. Motivo (o que mudar: desconto, custo, canal...):`, ""); if (!m || !m.trim()) return false; await api.orcamentoDevolver(o.id, m.trim()); };
      fila.append(panel({ title: `Aguardando a direção (${orcamentos.length})`, subtitle: direcao ? "Fora da alçada comercial: aprove ou devolva com o motivo. A tarefa da direção fecha sozinha." : "Estes orçamentos só vão ao cliente e viram pedido depois da aprovação da direção." },
        table({ head: ["Cliente", "Valor", "Alçada", "Desde", ...(direcao ? [""] : [])], align: ["", "r", "", "", ""],
          rows: orcamentos.map((o) => [nomeCodigo(o.cliente_nome, `${o.numero} v${o.versao}`, `#/orcamentos/${o.id}`), brl(o.valor_total), stamp(alcadaTxt(o.alcada), ALCADA_TOM[o.alcada] ?? "warn"), formatDateTime(o.criado_em),
            ...(direcao ? [h("div", { class: "row" }, acao(o, "Aprovar", "btn-linha", aprovar), acao(o, "Devolver", "btn-ghost", devolver))] : [])]) })));
    } catch (e) { clear(fila).append(errorNotice(`Fila da direção: ${e.message}`)); }
  }
  async function desenhar() {
    clear(lista).append(h("p", { class: "muted" }, "Carregando…"));
    try {
      const { orcamentos } = await api.comercialOrcamentos(busca.value.trim(), estado.value);
      const soma = (f) => orcamentos.filter(f).reduce((a, o) => a + Number(o.valor_total), 0);
      const comAlcada = orcamentos.some((o) => o.alcada); // coluna vazia so faz barulho
      clear(lista).append(
        h("div", { class: "cfo-stats" }, stat("Em aberto", String(orcamentos.filter((o) => ["rascunho", "enviado"].includes(o.estado)).length), brl(soma((o) => ["rascunho", "enviado"].includes(o.estado)))),
          stat("Aceitos", String(orcamentos.filter((o) => o.estado === "aceito").length), brl(soma((o) => o.estado === "aceito"))),
          stat("Recusados", String(orcamentos.filter((o) => o.estado === "recusado").length), "registre o motivo: é o aprendizado")),
        orcamentos.length
          ? table({ head: ["Cliente", "Situação", "Valor", ...(comAlcada ? ["Alçada"] : []), "Validade", "Próximo passo"], align: ["", "", "r"],
            rows: orcamentos.map((o) => [nomeCodigo(o.cliente_nome, `${o.numero} v${o.versao}`, `#/orcamentos/${o.id}`), situacao(o.estado), brl(o.valor_total),
              ...(comAlcada ? [o.alcada ? stamp(o.aprovado_em ? "aprovado pela direção" : alcadaTxt(o.alcada), o.aprovado_em ? "ok" : ALCADA_TOM[o.alcada] ?? "neutral") : "—"] : []),
              o.validade ? formatDate(o.validade) : "—", proximoPasso(o)]) })
          : h("p", { class: "result-empty" }, "Nenhum orçamento ainda. Clique em \"+ Novo orçamento\" ou retome um antigo do Zoho."));
    } catch (e) { clear(lista).append(errorNotice(e.message)); }
  }
  estado.addEventListener("change", desenhar);
  busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(desenhar, 300); });
  corpo.append(fila, panel({ title: "Orçamentos", subtitle: "Do rascunho ao pedido. Cada nova versão substitui a anterior; o histórico fica guardado.", actions: h("div", { class: "row" }, busca, estado) }, lista));
  await Promise.all([desenharFila(), desenhar()]);
}

async function listaZoho(corpo) {
  const busca = h("input", { class: "input", type: "search", id: "orz-busca", placeholder: "Cliente ou número", "aria-label": "Buscar orçamento antigo" });
  const lista = h("div", { "aria-live": "polite" });
  const ROT = { draft: "Rascunho", sent: "Enviado", expired: "Expirado", declined: "Recusado" };
  let t;
  // apagar tira so das listas do VEOS; no Zoho nada muda
  const botaoApagar = (o) => h("button", { class: "btn btn-ghost btn-mini", type: "button", onclick: async () => {
    const motivo = prompt(`Apagar a estimativa ${o.numero} de ${o.cliente} das listas do VEOS? O Zoho não muda.\nMotivo:`);
    if (motivo === null) return;
    try { await api.retomarApagar(o.zoho_id, { motivo, numero: o.numero }); await desenhar(); } catch (e) { lista.prepend(errorNotice(e.message)); }
  } }, "Apagar");
  async function desenhar() {
    clear(lista).append(h("p", { class: "muted" }, "Carregando orçamentos antigos…"));
    try {
      const { orcamentos } = await api.retomarLista(busca.value.trim());
      clear(lista).append(orcamentos.length ? table({ caption: `${orcamentos.length} orçamento(s) sem fechar`, head: ["Cliente", "Data", "Situação no Zoho", "Valor", ""], align: ["", "", "", "r", ""],
        rows: orcamentos.map((o) => [nomeCodigo(o.cliente, o.numero), o.data ? formatDate(o.data) : "—", ROT[o.status] ?? o.status, brl(o.total),
          o.retomado ? h("span", { class: "field-hint" }, `retomado: ${o.retomado.numero}`) : h("span", { class: "row" }, h("a", { class: "btn btn-ghost btn-mini", href: `#/orcamentos/novo?zoho=${o.zoho_id}` }, "Retomar"), botaoApagar(o))]) })
        : h("p", { class: "result-empty" }, "Nenhum orçamento antigo em aberto no espelho do Zoho."));
    } catch (e) { clear(lista).append(errorNotice(e.message)); }
  }
  busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(desenhar, 300); });
  corpo.append(panel({ title: "Retomar orçamentos antigos do Zoho", subtitle: "Rascunhos, enviados, expirados e recusados. Retomar cria o cliente no VEOS e um orçamento novo com os itens ligados ao catálogo e o preço recalculado.", actions: busca },
    h("p", { class: "field-hint" }, "Antes de retomar: confirme com o cliente se o projeto ainda está de pé. Preço antigo aparece ao lado do novo para você conversar."), lista));
  await desenhar();
}

// ---------------------------------------------------------------- montador
export async function telaNovoOrcamento(root, { clienteId = null, zohoId = null, editarId = null } = {}) {
  const carregando = h("p", { class: "muted" }, "Carregando preços, custos e impostos do CFO…");
  root.append(carregando);
  const ctx = await contextoPreco();
  carregando.remove();
  let cliente = null, substitui = null, referencia = null;
  let linhas = [];
  let observacaoInicial = "";
  let condicaoInicial = "", validadeInicial = hojeSP(ctx.validadeDias || 7), prazoInicial = "";
  let registroId = null, canalInicial = "", descontoInicial = null;
  let extrasInicial = { impostos: 0, ajuste: 0 };
  const avisos = h("div", { class: "stack-s" });

  if (editarId) {
    const d = await api.comercialOrcamento(editarId);
    substitui = d.orcamento.id;
    registroId = d.orcamento.registro_id ?? null;
    canalInicial = d.orcamento.resumo?.canal ?? "";
    descontoInicial = Number(d.orcamento.desconto) || null; // a versao nova comeca com o mesmo desconto, em R$
    extrasInicial = { impostos: Number(d.orcamento.impostos) || 0, ajuste: Number(d.orcamento.ajuste) || 0 };
    linhas = linhasDosItens(d.itens);
    cliente = d.cliente ? { ...d.cliente } : { id: null, nome: d.orcamento.cliente_nome };
    referencia = d.orcamento.referencia;
    observacaoInicial = d.orcamento.observacao ?? ""; condicaoInicial = d.orcamento.condicao ?? ""; prazoInicial = d.orcamento.prazo_execucao ?? "";
    avisos.append(h("p", { class: "notice" }, `Nova versão de ${d.orcamento.numero} (v${d.orcamento.versao}). Ao salvar, a versão anterior fica guardada como "substituída".`));
  } else if (zohoId) {
    const z = await api.retomar(zohoId);
    referencia = `Zoho ${z.numero}`;
    if (z.cliente_zoho_id) {
      // contatos do Zoho sairam da copia em 21/12/2026: o servidor acha o cliente pelo nome ou cadastra so com o nome
      try {
        const r = await api.clienteDoZohoComNome(z.cliente_zoho_id, z.cliente_nome ?? "");
        cliente = (await api.cliente(r.id)).cliente;
        if (r.criado_pelo_nome) avisos.append(h("p", { class: "notice" }, `Cliente ${cliente.nome} cadastrado só com o nome. Complete telefone e e-mail na ficha do cliente.`));
      } catch (e) {
        cliente = z.cliente_nome ? { id: null, nome: z.cliente_nome } : null;
        avisos.append(h("p", { class: "notice notice-warn" }, `Não foi possível achar nem cadastrar o cliente (${e.message}). Cadastre o cliente: clique em "Trocar" e depois em "+ Cadastrar cliente novo".`));
      }
    }
    // retomar = o MESMO orcamento, centavo por centavo (pedido do Fernando): nomes, quantidades (inclusive 0),
    // precos, desconto, imposto e ajuste do Zoho. O preco de hoje pela Politica fica so como aviso na linha.
    let mudou = 0;
    linhas = z.itens.map((i) => {
      const pr = i.produto ? precoDoProduto(i.produto, ctx.cfo) : null;
      const hoje = pr && pr.preco !== null && Math.abs(pr.preco - i.preco_antigo) > 0.5 ? pr.preco : null;
      if (hoje !== null) mudou += 1;
      return { secao: i.secao, tipo: i.tipo, nome: i.nome, descricao: i.descricao, quantidade: String(i.quantidade), unidade: i.unidade, preco_unit: String(i.preco_antigo),
        custo_unit: pr && pr.custo !== null ? String(pr.custo) : i.custo_zoho === null ? "" : String(i.custo_zoho), produto_id: i.produto?.id ?? null, item_id: i.item_id, _origem: hoje === null ? undefined : `preço de hoje: ${brl(hoje)}` };
    });
    descontoInicial = z.desconto || null;
    extrasInicial = { impostos: z.impostos || 0, ajuste: z.ajuste || 0 };
    observacaoInicial = z.notas ?? "";
    avisos.append(h("p", { class: "notice" }, `Retomando ${z.numero} (${formatDate(z.data)}, ${brl(z.total)} no Zoho) com os mesmos preços, quantidades, desconto, impostos e ajuste. ${z.itens.filter((i) => i.produto).length} de ${z.itens.length} itens ligados ao catálogo do VEOS${mudou ? `; ${mudou} com preço diferente hoje (aparece na linha)` : ""}. Itens sem custo precisam do custo para a margem.`));
  } else if (clienteId) {
    cliente = (await api.cliente(clienteId)).cliente;
  }

  // ---- cliente
  const caixaCliente = h("div", { class: "stack-s" });
  function desenharCliente() {
    clear(caixaCliente);
    if (cliente) {
      const trocar = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "Trocar");
      trocar.addEventListener("click", () => { cliente = null; desenharCliente(); recalcular(); });
      caixaCliente.append(h("div", { class: "row orc-cliente" }, h("strong", null, cliente.nome), cliente.codigo ? h("span", { class: "field-hint" }, cliente.codigo) : null,
        cliente.telefone ? h("span", { class: "field-hint" }, formatarTelefone(cliente.telefone)) : null, cliente.cidade ? h("span", { class: "field-hint" }, cliente.cidade) : null, substitui ? null : trocar));
      return;
    }
    const busca = h("input", { class: "input", type: "search", id: "orc-cli-busca", autocomplete: "off", placeholder: "Nome, telefone ou código" });
    const res = h("ul", { class: "list-plain orc-cli-lista" });
    const novo = h("button", { class: "btn btn-ghost", type: "button" }, "+ Cadastrar cliente novo");
    const form = h("div");
    abreForm(novo, form, () => formularioCliente(null, (c) => { cliente = c; desenharCliente(); recalcular(); }, { compacto: true }), "cl-nome");
    let t;
    busca.addEventListener("input", () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const q = busca.value.trim();
        if (q.length < 2) return clear(res);
        const { clientes } = await api.clientes(q);
        clear(res).append(...(clientes.length ? clientes.slice(0, 8).map((c) => {
          const b = h("button", { class: "orc-item", type: "button" }, h("span", { class: "orc-nome" }, c.nome), h("span", { class: "field-hint" }, [c.codigo, c.cidade, c.telefone ? formatarTelefone(c.telefone) : null].filter(Boolean).join(" · ")));
          b.addEventListener("click", () => { cliente = c; desenharCliente(); recalcular(); });
          return h("li", null, b);
        }) : [h("li", { class: "field-hint" }, "Nenhum cliente com esse nome. Cadastre abaixo.")]));
      }, 250);
    });
    caixaCliente.append(busca, res, novo, form);
  }

  // ---- negocio do funil (opcional): quando o cliente aceitar, o negocio vai para "ganho" sozinho
  const negocio = h("select", { class: "select", id: "orc-negocio" }, h("option", { value: "" }, "Sem negócio do funil"));
  negocio.addEventListener("change", () => { registroId = negocio.value || null; });
  async function carregarNegocios() {
    try {
      const { negocios } = await api.comercialNegocios();
      negocio.append(...negocios.map((x) => h("option", { value: x.id }, `${x.titulo}${x.cliente_nome && !String(x.titulo).includes(x.cliente_nome) ? ` · ${x.cliente_nome}` : ""}`)));
      if (registroId && !negocios.some((x) => x.id === registroId)) negocio.append(h("option", { value: registroId }, "Negócio já ligado (fora dos abertos)"));
      negocio.value = registroId ?? "";
    } catch { negocio.disabled = true; }
  }

  // ---- linhas
  const corpoLinhas = h("div", { class: "stack-s", tabindex: "-1" });
  const secaoAtual = h("input", { class: "input", id: "orc-ambiente", list: "orc-ambientes", value: "Geral", autocomplete: "off" });
  const datalist = h("datalist", { id: "orc-ambientes" }, AMBIENTES_SUGERIDOS.map((a) => h("option", { value: a })));
  const ambientesUsados = () => [...new Set(linhas.map((l) => l.secao || "Geral"))];

  secaoAtual.addEventListener("input", () => desenharLinhas()); // ambiente novo escrito ali em cima: as linhas ja podem ir para ele

  let chegou = null; // a linha que acabou de entrar acende por um instante
  const naTela = new Map(); // linha do orcamento -> a linha da tabela
  /** Quem usa o teclado continua onde estava: na linha que mudou de ambiente ou na que ocupou o lugar da removida. */
  const ficarEm = (l) => (naTela.get(l) ?? corpoLinhas).focus({ preventScroll: true });
  /** O mesmo produto no mesmo ambiente soma na quantidade, em vez de virar outra linha. */
  function adicionar(l) {
    const secao = secaoAtual.value.trim() || "Geral";
    chegou = l.produto_id ? linhas.find((x) => x.produto_id === l.produto_id && (x.secao || "Geral") === secao) : null;
    if (chegou) chegou.quantidade = String(milesimos((n(chegou.quantidade) ?? 0) + 1));
    else linhas.push(chegou = { secao, quantidade: "1", unidade: "un", custo_unit: "", ...l });
    desenharLinhas(); recalcular({ contar: true });
  }
  /** Botao de adicionar: diz que entrou, porque no celular a lista fica fora da vista. */
  function botaoAdicionar(rotulo, item, feito = rotulo) {
    const b = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, `+ ${rotulo}`);
    let volta;
    b.addEventListener("click", () => { adicionar(item()); b.textContent = `✓ ${feito}`; clearTimeout(volta); volta = setTimeout(() => { b.textContent = `+ ${rotulo}`; }, 1300); });
    return b;
  }

  function desenharLinhas() {
    clear(corpoLinhas);
    naTela.clear();
    if (!linhas.length) return corpoLinhas.append(h("p", { class: "result-empty" }, "Nenhum item ainda. Escolha o ambiente e adicione produtos do catálogo ou serviços."));
    const usados = ambientesUsados(), destinos = [...new Set([...usados, secaoAtual.value.trim() || "Geral"])];
    for (const amb of usados) {
      const doAmb = linhas.map((l, i) => [l, i]).filter(([l]) => (l.secao || "Geral") === amb);
      const tbody = h("tbody"), soma = h("span", { class: "field-hint" });
      const somar = () => { soma.textContent = comNumero(`${doAmb.length} item(ns) · ${brl(totais(doAmb.map(([l]) => l)).subtotal)}`); };
      for (const [k, [l, i]] of doAmb.entries()) {
        const ctl = (campo, nome, attrs = {}) => {
          const el = campo === "nome" ? frase({ value: l.nome, "aria-label": nome })
            : h("input", { class: "input num", type: "text", inputmode: "decimal", value: (campo === "quantidade" ? qtdBR : valorBR)(l[campo]), "aria-label": nome, ...attrs });
          el.addEventListener("input", () => { l[campo] = campo === "nome" ? el.value : String(digitado(el.value) ?? el.value); recalcular(); tot.textContent = brl(totalLinha(l)); somar(); });
          return el;
        };
        const tot = h("span", { class: "num" }, brl(totalLinha(l)));
        // so ha para onde mudar quando existe outro ambiente
        const mover = destinos.length > 1 ? h("select", { class: "select select-mini", "aria-label": `Mudar ${l.nome} de ambiente` }, h("option", { value: "" }, "Mudar para…"), destinos.filter((a) => a !== amb).map((a) => h("option", { value: a }, a))) : null;
        const mudar = () => { l.secao = mover.value; chegou = l; desenharLinhas(); recalcular(); };
        // pelo teclado as setas (ou a letra) so passam pelos nomes: a linha muda com Enter ou ao sair do campo. Com a lista aberta, o escolhido nela ja vale
        let passando = false;
        mover?.addEventListener("keydown", (e) => { passando = !(e.altKey || [" ", "F4", "Enter"].includes(e.key)); if (e.key === "Enter" && mover.value) { mudar(); ficarEm(l); } });
        mover?.addEventListener("pointerdown", () => { passando = false; });
        mover?.addEventListener("change", () => { if (!passando && mover.value) { mudar(); ficarEm(l); } });
        mover?.addEventListener("blur", (e) => { if (mover.contains(e.relatedTarget)) { passando = false; return; } if (passando && mover.value && mover.isConnected) { mudar(); if (e.relatedTarget && !e.relatedTarget.isConnected) ficarEm(l); } });
        const rem = h("button", { class: "btn btn-ghost btn-mini", type: "button", "aria-label": `Remover ${l.nome}` }, "×");
        rem.addEventListener("click", () => { linhas.splice(i, 1); desenharLinhas(); recalcular({ contar: true }); ficarEm((doAmb[k + 1] ?? doAmb[k - 1])?.[0] ?? linhas[0]); });
        const nota = [l.tipo === "servico" ? "Serviço" : null, l._origem, l._antigo !== undefined && Math.abs(Number(l._antigo) - Number(l.preco_unit)) > 0.5 ? `antes: ${brl(l._antigo)}` : null].filter(Boolean).join(" · ");
        const cel = (rotulo, classe, ...filhos) => h("td", { class: classe, "data-nome": rotulo }, filhos);
        const tr = h("tr", { class: l === chegou ? "chegou" : null, tabindex: "-1" },
          cel("", "orc-desc", ctl("nome", "Nome do item"), nota ? h("span", { class: "field-hint" }, nota) : null, mover),
          cel("Qtd", "orc-qtd", ctl("quantidade", `Quantidade de ${l.nome}`), h("small", null, l.unidade || "un")),
          cel("Preço unit.", "orc-valor-un", ctl("preco_unit", `Preço unitário de ${l.nome}`)), cel("Custo unit.", "orc-valor-un", ctl("custo_unit", `Custo unitário de ${l.nome}`, { placeholder: "custo" })),
          cel("Total", "orc-tot r", tot), cel("", "orc-rem", rem));
        naTela.set(l, tr); tbody.append(tr);
      }
      somar();
      corpoLinhas.append(h("div", { class: "orc-ambiente" }, h("div", { class: "row" }, h("h3", { class: "h3-like" }, amb), soma),
        h("div", { class: "table-wrap" }, h("table", { class: "table orc-tabela" }, h("thead", null, h("tr", null, [["Item"], ["Qtd"], ["Preço unit."], ["Custo unit."], ["Total", "r"], [""]].map(([x, c]) => h("th", { scope: "col", class: c }, x)))), tbody))));
    }
    chegou = null;
  }

  // ---- catalogo
  const buscaProd = h("input", { class: "input", type: "search", id: "orc-prod-busca", autocomplete: "off", placeholder: "Buscar no catálogo: interruptor…" });
  const gradeProd = h("div", { class: "orc-produtos", "aria-live": "polite" });
  let tp;
  async function buscarProdutos() {
    clear(gradeProd).append(h("p", { class: "muted" }, "Buscando…"));
    try {
      const r = await api.produtos({ busca: buscaProd.value.trim(), situacao: "ativo" });
      const lista = r.produtos ?? r.itens ?? [];
      clear(gradeProd).append(...(lista.length ? lista.slice(0, 24).map((p) => {
        const pr = precoDoProduto(p, ctx.cfo);
        const add = botaoAdicionar("Adicionar", () => ({ tipo: "produto", nome: p.nome, descricao: [p.marca, p.modelo].filter(Boolean).join(" ") || "", unidade: p.unidade || "un", preco_unit: pr.preco === null ? "" : String(pr.preco), custo_unit: pr.custo === null ? "" : String(pr.custo), produto_id: p.id, item_id: p.zoho_item_id ?? p.codigo ?? null, _origem: `${pr.origemPreco}${pr.custo !== null ? "" : " · sem custo"}` }), "Adicionado");
        return h("div", { class: "panel panel-tight orc-produto" },
          p.foto ? h("img", { src: p.foto, alt: p.nome, loading: "lazy", class: "orc-foto" }) : h("div", { class: "orc-foto produto-sem-foto" }, "sem foto"),
          h("strong", null, p.nome), h("span", { class: "field-hint" }, p.codigo),
          h("span", null, pr.preco === null ? "sem preço" : brl(pr.preco)), h("span", { class: "field-hint" }, pr.origemPreco), add);
      }) : [h("p", { class: "result-empty" }, "Nada encontrado no catálogo. Use \"+ Item livre\" e cadastre o produto depois (Catálogo → Cadastro pendente).")]));
    } catch (e) { clear(gradeProd).append(errorNotice(e.message)); }
  }
  buscaProd.addEventListener("input", () => { clearTimeout(tp); tp = setTimeout(buscarProdutos, 300); });

  // ---- servicos
  const ph = precoHora(ctx.custoHora, ctx.imp?.servico ?? null, ctx.v);
  const botoesServ = h("div", { class: "row" }, SERVICOS.map((s) => {
    return botaoAdicionar(s.nome, () => ({ tipo: "servico", nome: s.nome, descricao: s.descricao, unidade: s.unidade, quantidade: "4", preco_unit: ph === null ? "" : String(ph), custo_unit: ctx.custoHora === null ? "" : String(ctx.custoHora), _origem: ph === null ? "preço da hora: informe (falta o custo-hora no Formulário do CFO)" : "hora pela Política V1 (margem de 35%)" }));
  }));
  const estimar = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "Estimar horas pelos tempos-padrão");
  const estimativa = h("p", { class: "field-hint", "aria-live": "polite" });
  estimar.addEventListener("click", () => {
    if (!ctx.tempos.length) { estimativa.textContent = "Ainda não há tempos-padrão cadastrados (Formulário do CFO → Tempos de serviço). Lance as horas à mão."; return; }
    const comp = composicao(linhas.map((l) => ({ tipo: l.tipo === "servico" ? "service" : "goods", nome: l.nome, qtd: n(l.quantidade) ?? 0, unidade: l.unidade })), ctx.tempos, { metrosPorPonto: ctx.metrosPorPonto });
    if (!comp.horas) { estimativa.textContent = comNumero(`Os itens do orçamento não têm tempo-padrão${comp.faltam.length ? ` (${comp.faltam.length} dispositivo(s) sem tempo)` : ""}.`); return; }
    adicionar({ tipo: "servico", nome: "Mão de obra: instalação, configuração e programação", descricao: "Conforme os tempos-padrão de cada dispositivo do escopo.", unidade: "h", quantidade: String(comp.horas), preco_unit: ph === null ? "" : String(ph), custo_unit: ctx.custoHora === null ? "" : String(ctx.custoHora), _origem: `${comp.horas} h pelos tempos-padrão${comp.faltam.length ? ` · ${comp.faltam.length} dispositivo(s) sem tempo` : ""}` });
    estimativa.textContent = comNumero(`${comp.horas} h estimadas para ${comp.linhas.length} tipo(s) de dispositivo.`);
  });
  const livre = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "+ Item livre");
  livre.addEventListener("click", () => adicionar({ tipo: "produto", nome: "Item", preco_unit: "", _origem: "item livre: informe preço e custo" }));

  // ---- condicoes
  const descModo = h("select", { class: "select", id: "orc-desc-modo" }, h("option", { value: "pct" }, "%"), h("option", { value: "rs" }, "R$"));
  const descValor = h("input", { class: "input num", id: "orc-desc", inputmode: "decimal", autocomplete: "off", placeholder: "0" });
  if (descontoInicial) { descModo.value = "rs"; descValor.value = valorBR(descontoInicial); }
  const impostosValor = h("input", { class: "input num", id: "orc-impostos", inputmode: "decimal", autocomplete: "off", placeholder: "0" });
  const ajusteValor = h("input", { class: "input num", id: "orc-ajuste", inputmode: "text", autocomplete: "off", placeholder: "0" });
  if (extrasInicial.impostos) impostosValor.value = valorBR(extrasInicial.impostos);
  if (extrasInicial.ajuste) ajusteValor.value = String(extrasInicial.ajuste.toFixed(2)).replace(".", ",");
  const extras = () => ({ impostos: digitado(impostosValor.value) ?? 0, ajuste: Number(numeroDigitado(ajusteValor.value)) || 0 });
  // sem canal escolhido o servidor conta o canal mais caro (o principal e o arquiteto, com RT): escolha o canal certo
  const vMaisCaro = ctx.canais.reduce((m, c) => Math.max(m, Number(c.v) || 0), Number(ctx.v) || 0);
  const canal = h("select", { class: "select", id: "orc-canal" },
    h("option", { value: "" }, ctx.canais.length ? `Não informado (conta o mais caro${ctx.p ? `: ${pct(vMaisCaro)}` : ""})` : `Venda direta${ctx.v ? ` (${pct(ctx.v)} sobre o preço)` : ""}`),
    ctx.canais.map((c) => h("option", { value: c.nome }, c.v === null || c.v === undefined ? c.nome : `${c.nome} · ${pct(c.v)} (comissão, RT, cartão)`)));
  if (canalInicial && ctx.canais.some((c) => c.nome === canalInicial)) canal.value = canalInicial;
  const condicao = frase({ id: "orc-condicao", class: "input frase larga", value: condicaoInicial, placeholder: "Ex.: 40% na assinatura, 60% na entrega dos equipamentos" });
  const sugerir = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "Sugestão do CFO");
  const validade = h("input", { class: "input", id: "orc-validade", type: "date", value: validadeInicial });
  const prazo = frase({ id: "orc-prazo", value: prazoInicial, placeholder: "Ex.: 30 dias após a liberação da obra" });
  const obs = h("textarea", { class: "input", id: "orc-obs", rows: 3 }, observacaoInicial || "Garantia de 12 meses para a instalação e conforme o fabricante para os equipamentos. Infraestrutura elétrica e civil por conta da obra, salvo quando listada.");
  const vCanal = () => (canal.value ? ctx.canais.find((c) => c.nome === canal.value)?.v ?? ctx.v : ctx.canais.length ? vMaisCaro : ctx.v);
  sugerir.addEventListener("click", () => {
    const t = totais(linhas, { modo: descModo.value, valor: digitado(descValor.value) ?? 0 }, extras());
    const custoProd = linhas.filter((l) => l.tipo !== "servico").reduce((a, l) => a + (n(l.custo_unit) ?? 0) * (n(l.quantidade) ?? 0), 0);
    const c = condicaoSugerida({ custoProdutos: custoProd, total: t.total, entradaMinima: ctx.entradaPct, validadeDias: ctx.validadeDias, ptax: ctx.cfo?.ptax ?? null, pagoNaAssinatura: 0 });
    condicao.value = c.texto; if (c.validade) validade.value = c.validade;
  });
  for (const el of [descModo, descValor, impostosValor, ajusteValor, canal]) el.addEventListener("input", () => recalcular());

  // ---- conferencia
  const conferencia = h("div", { class: "stack-s", "aria-live": "polite" });
  const total = h("strong", { class: "orc-total num" }), partes = h("dl", { class: "orc-partes" });
  // no celular o resumo fica no fim da pagina: esta pilula mostra o total o tempo todo e leva ate ele
  const totalPilula = h("strong", { class: "num" }), margemPilula = h("span");
  const pilula = h("button", { class: "orc-pilula", type: "button", hidden: true, title: "Ver o resumo e salvar" }, h("span", null, "Total"), totalPilula, margemPilula);
  let ultimo = null;
  function recalcular({ contar = false } = {}) {
    const desconto = { modo: descModo.value, valor: digitado(descValor.value) ?? 0 };
    const a = analise(linhas, desconto, { imp: ctx.imp, v: vCanal(), extras: extras() });
    const antes = ultimo?.total ?? 0;
    ultimo = a;
    for (const el of [total, totalPilula]) contarAte(el, a.total, brl, contar ? antes : a.total);
    clear(partes).append(...[["Produtos", brl(a.produtos)], ["Serviços", brl(a.servicos)], ["Desconto", a.desconto ? `${brl(a.desconto)} (${pct(a.descontoPct)})` : "sem desconto"], ...(extras().impostos ? [["Impostos destacados", brl(extras().impostos)]] : []), ...(extras().ajuste ? [["Ajuste", brl(extras().ajuste)]] : []), ["Itens", String(linhas.length)]].flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)]));
    pilula.hidden = !linhas.length;
    margemPilula.textContent = a.resolvido ? `Margem ${pct(a.mcPct)}` : "";
    margemPilula.className = a.resolvido ? `tone-${FAIXA_TOM[a.faixa] ?? "neutral"}` : "";
    clear(conferencia);
    if (!a.resolvido) conferencia.append(h("p", { class: "notice notice-warn" }, a.motivo));
    else conferencia.append(
      h("div", { class: "row" }, stamp(`Margem ${pct(a.mcPct)} · ${FAIXA_TXT[a.faixa] ?? a.faixa}`, FAIXA_TOM[a.faixa] ?? "neutral"), stamp(`Alçada: ${alcadaTxt(a.alcada)}`, ALCADA_TOM[a.alcada] ?? "neutral")),
      h("ul", { class: "list-plain stack-s" }, a.exigencias.map((x) => h("li", null, x)), a.ticket ? h("li", { class: "field-hint" }, a.ticket) : null,
        h("li", { class: "field-hint" }, `Lucro com nota estimado: ${brl(a.lucroComNota)} (${pct(a.margemComNota)}) · impostos ${brl(a.impostos)} · custo direto ${brl(a.custo)}.`)));
    // avisos que nao impedem (decisao do Fernando em 23/12/2026): custo faltando e canal nao informado
    const avisosTela = [...(a.avisos ?? []), ...(!canal.value ? ["Canal de venda não informado: informe de onde veio o cliente (RT e comissão mudam a margem)."] : [])];
    for (const x of avisosTela) conferencia.append(h("p", { class: "notice notice-warn" }, `Aviso: ${x}`));
    if (ctx.texto) conferencia.append(h("p", { class: "field-hint" }, ctx.texto));
    if (!ctx.p) conferencia.append(h("p", { class: "field-hint" }, "Seu perfil não vê os parâmetros do CFO: a margem não é calculada aqui. Ao salvar, o VEOS calcula a alçada; se ela exigir a direção, a direção aprova antes de o orçamento ir ao cliente."));
  }

  // ---- salvar
  const saida = h("div", { role: "status" });
  const salvar = h("button", { class: "btn btn-primary", type: "button" }, substitui ? "Salvar nova versão" : "Salvar orçamento");
  salvar.addEventListener("click", async () => {
    clear(saida);
    const erros = errosOrcamento({ cliente, linhas });
    if (cliente && !cliente.id) erros.push("Cadastre o cliente no VEOS antes de salvar (clique em Trocar e cadastre).");
    if (erros.length) return saida.append(h("ul", { class: "list-plain" }, erros.map((e) => h("li", { class: "field-error" }, e))));
    if (ultimo?.resolvido && !["FLUXO NORMAL", "AUTONOMIA COMERCIAL"].includes(ultimo.alcada) && !confirm(`Alçada: ${alcadaTxt(ultimo.alcada)}. O orçamento será salvo, mas precisa da aprovação da direção antes de ir ao cliente e de virar pedido. Salvar?`)) return;
    salvar.disabled = true;
    try {
      const payload = paraSalvar({ cliente: { ...cliente, referencia }, linhas, desconto: { modo: descModo.value, valor: digitado(descValor.value) ?? 0 }, condicao: condicao.value.trim(), validade: validade.value, prazo: prazo.value.trim(), observacao: obs.value.trim(), analise: ultimo, substitui, canal: canal.value || null, registroId, extras: extras() });
      const r = await api.comercialOrcamentoCriar(payload);
      location.hash = `#/orcamentos/${r.id}`;
    } catch (e) { saida.append(errorNotice(`Não foi possível salvar: ${e.message}`)); salvar.disabled = false; }
  });

  const resumo = panel({ title: "Resumo" }, h("div", { class: "orc-soma" }, h("span", { class: "stat-label" }, "Total ao cliente"), total), partes, salvar, h("p", { class: "field-hint" }, "Depois de salvo: gerar o PDF, enviar e marcar aceito (vira pedido) ou recusado."), saida);
  resumo.tabIndex = -1;
  pilula.addEventListener("click", () => { resumo.focus({ preventScroll: true }); resumo.scrollIntoView({ block: "center", behavior: reduzido() ? "auto" : "smooth" }); });
  new IntersectionObserver(([e]) => pilula.classList.toggle("fora", e.isIntersecting), { threshold: 0.4 }).observe(resumo);
  root.append(
    avisos,
    h("div", { class: "orc-montador" },
      h("div", { class: "stack orc-esq" },
        panel({ title: "1. Cliente" }, caixaCliente, field("orc-negocio", "Negócio do funil (opcional)", negocio, "Ligue ao negócio: quando o cliente aceitar, ele vai para \"ganho\" sozinho.")),
        panel({ title: "2. Itens por ambiente", subtitle: "Escolha o ambiente e adicione. Preço e custo podem ser ajustados na linha; a margem se recalcula na hora." },
          h("div", { class: "form-grid" }, field("orc-ambiente", "Ambiente dos próximos itens", secaoAtual, "Sala, cozinha, suíte… ou o seu nome."), datalist),
          h("div", { class: "stack-s" }, h("strong", null, "Produtos do catálogo"), buscaProd, gradeProd),
          h("div", { class: "stack-s" }, h("strong", null, "Mão de obra e serviços"), botoesServ, h("div", { class: "row" }, estimar, livre), estimativa),
          corpoLinhas),
        panel({ title: "3. Condições" },
          h("div", { class: "form-grid" }, field("orc-desc", "Desconto", h("div", { class: "orc-desconto" }, descValor, descModo), "Política V1: até 2% com margem de 32% ou mais é do vendedor; acima, direção."),
          field("orc-impostos", "Impostos destacados (R$)", impostosValor), field("orc-ajuste", "Ajuste (R$)", ajusteValor, "Arredondamento, como no Zoho. Negativo abate."),
            field("orc-canal", "Canal de venda", canal, "Comissão e RT entram como custo sobre o preço. Sem canal, a alçada conta o canal mais caro."),
            field("orc-validade", "Validade", validade, "Curta para importados (dólar)."), field("orc-prazo", "Prazo de execução", prazo), field("orc-condicao", "Condição de pagamento", condicao, sugerir)),
          field("orc-obs", "Observações e garantias (vão para a proposta)", obs))),
      h("div", { class: "stack orc-dir" },
        resumo,
        panel({ title: "Conferência do CFO", subtitle: "Interna: nunca vai para o cliente." }, conferencia,
          method("Como é calculado", "Margem oficial (Política V1) = receita líquida − custos diretos − comissão/RT − provisão de risco de 2%, sem o custo fixo da empresa.", "Faixas: 35% ou mais, verde · 30% a 35%, aceitável · 25% a 30%, atenção (direção) · abaixo de 25%, extraordinária.", "Preço sugerido do produto = preço que dá margem de 35% com o custo real de importação (tela Preço dos produtos)."))),
      pilula));
  desenharCliente();
  desenharLinhas();
  recalcular();
  buscarProdutos();
  carregarNegocios();
}

// ---------------------------------------------------------------- ficha
export async function telaOrcamentoFicha(root, id) {
  const d = await api.comercialOrcamento(id);
  const o = d.orcamento;
  const a = o.resumo ?? {};
  const saida = h("div", { role: "status" });
  const acoes = h("div", { class: "row" });
  const vigente = !["substituido"].includes(o.estado);
  const btn = (t, cls, fn) => { const b = h("button", { class: `btn ${cls}`, type: "button" }, t); b.addEventListener("click", async () => { clear(saida); b.disabled = true; try { await fn(); } catch (e) { saida.append(errorNotice(e.message)); } finally { b.disabled = false; } }); return b; };
  const mudar = async (estado, motivo = null) => { await api.orcamentoSituacao(id, estado, motivo); location.reload(); };
  // alcada da Politica V1 calculada no servidor: fora do comercial, so a direcao envia e gera o pedido (ou aprova antes)
  const ap = d.aprovacao ?? null;
  const livre = !ap || ap.livre;
  let blocoAprovacao = null;
  if (ap?.precisa && ["rascunho", "enviado", "expirado"].includes(o.estado)) {
    const nivel = ALCADA_TXT[a.alcada] ?? String(a.alcada ?? "margem não resolvida").toLowerCase();
    blocoAprovacao = ap.aprovado
      ? h("p", { class: "notice notice-ok" }, `Aprovado pela direção${ap.aprovado_por ? ` (${ap.aprovado_por})` : ""} em ${formatDateTime(ap.aprovado_em)}. Alçada: ${nivel}.`)
      : h("div", { class: "stack-s" },
        h("p", { class: "notice notice-warn" }, `Precisa de aprovação da direção (alçada: ${nivel}${a.pendente ? `; ${a.pendente}` : ""}) antes de ir ao cliente e de virar pedido.`),
        o.devolvido_em ? h("p", { class: "notice notice-warn" }, `Devolvido pela direção em ${formatDateTime(o.devolvido_em)}${o.motivo_devolucao ? `: ${o.motivo_devolucao}` : ""}. Ajuste e salve uma nova versão.`) : null,
        ap.pode_aprovar ? h("div", { class: "row" }, btn("Aprovar (direção)", "btn-primary", async () => {
          const obs = prompt("Aprovar este orçamento fora da alçada comercial? Observação (opcional):", "");
          if (obs === null) return;
          await api.orcamentoAprovar(id, obs.trim() || null);
          location.reload();
        }), o.devolvido_em ? null : btn("Devolver (direção)", "btn-ghost", async () => {
          const motivo = prompt("Devolver para quem montou o orçamento. Motivo (o que mudar: desconto, custo, canal...):", "");
          if (!motivo || !motivo.trim()) return;
          await api.orcamentoDevolver(id, motivo.trim());
          location.reload();
        })) : null);
  }
  if (["rascunho", "enviado", "expirado"].includes(o.estado)) {
    acoes.append(h("a", { class: "btn btn-primary", href: `#/propostas/orcamento/${id}` }, livre ? "Proposta em PDF e envio" : "Proposta em PDF (só conferência: aguardando aprovação)"));
    if (o.estado !== "enviado" && livre) acoes.append(btn("Marcar como enviado", "btn-ghost", () => mudar("enviado")));
    acoes.append(h("a", { class: "btn btn-ghost", href: `#/orcamentos/novo?editar=${id}` }, "Nova versão (editar)"));
    if (livre) acoes.append(btn("Cliente aceitou → gerar pedido", "btn-ghost", async () => {
      if (!confirm(`Gerar o pedido de ${o.cliente_nome} por ${brl(o.valor_total)}? Em seguida você define as parcelas (previsão de caixa), compras e obra.`)) return;
      const r = await api.pedidoDoOrcamento(id);
      if (r.aviso_negocio) alert(r.aviso_negocio);
      location.hash = `#/pedidos/${r.id}`;
    }));
    acoes.append(btn("Cliente recusou", "btn-ghost", async () => {
      const motivo = prompt("Motivo da recusa (preço, concorrente, obra adiada, escopo…):");
      if (motivo && motivo.trim()) await mudar("recusado", motivo.trim());
    }));
    if (o.estado === "enviado" && o.validade && o.validade < hojeSP()) acoes.append(btn("Marcar expirado", "btn-ghost", () => mudar("expirado")));
    acoes.append(btn("Cancelar orçamento", "btn-ghost", async () => {
      const motivo = prompt("Cancelar este orçamento? Ele sai das vendas e pode ser reaberto depois.\nMotivo (duplicado, lançado errado…):");
      if (motivo && motivo.trim()) await mudar("cancelado", motivo.trim());
    }));
  } else if (["recusado", "cancelado"].includes(o.estado)) {
    acoes.append(btn("Reabrir (voltar a rascunho)", "btn-ghost", () => mudar("rascunho")));
  } else if (o.estado === "aceito" && o.pedido_id) {
    acoes.append(h("a", { class: "btn btn-primary", href: `#/pedidos/${o.pedido_id}` }, "Abrir o pedido"));
  }
  const secoes = totais(linhasDosItens(d.itens)).secoes;
  root.append(
    painelFicha(root, { title: o.cliente_nome || o.numero, subtitle: `${o.numero} · versão ${o.versao} · criado em ${formatDateTime(o.criado_em)}`, actions: situacao(o.estado) },
      h("div", { class: "cfo-stats" }, stat("Total ao cliente", brl(o.valor_total), [o.desconto ? `desconto ${brl(o.desconto)}` : "sem desconto", Number(o.impostos) ? `impostos ${brl(o.impostos)}` : null, Number(o.ajuste) ? `ajuste ${brl(o.ajuste)}` : null].filter(Boolean).join(" · ")),
        stat("Validade", o.validade ? formatDate(o.validade) : "—", o.prazo_execucao ?? ""),
        a.mc_politica !== undefined && a.mc_politica !== null ? stat("Margem (Política V1)", pct(Number(a.mc_politica)), `${FAIXA_TXT[a.faixa] ?? a.faixa ?? ""} · ${ALCADA_TXT[a.alcada] ?? `alçada ${String(a.alcada ?? "").toLowerCase()}`}`)
          : a.alcada ? stat("Alçada (Política V1)", ALCADA_TXT[a.alcada] ?? String(a.alcada).toLowerCase(), a.faixa && a.faixa !== "NAO RESOLVIDO" ? `faixa ${FAIXA_TXT[a.faixa] ?? a.faixa}` : a.pendente ?? "")
          : stat("Margem (Política V1)", "—", a.pendente ?? "não calculada")),
      vigente ? h("p", { class: "proximo-passo" }, h("strong", null, "Próximo passo"), proximoPasso(o)) : null,
      Array.isArray(a.avisos) && a.avisos.length ? h("ul", { class: "list-plain stack-s" }, a.avisos.map((x) => h("li", { class: "field-error" }, `Aviso: ${x}`))) : null,
      blocoAprovacao,
      d.cliente ? h("p", null, "Cliente: ", h("a", { href: `#/clientes/${d.cliente.id}` }, `${d.cliente.nome} (${d.cliente.codigo})`), d.cliente.telefone ? ` · ${formatarTelefone(d.cliente.telefone)}` : "") : null,
      d.negocio ? h("p", null, "Negócio do funil: ", h("a", { href: "#/funil" }, d.negocio.titulo), ` · ${noMeio(d.negocio.estado === "ganha" ? "Ganho" : legivel(d.negocio.estado))}`) : null,
      o.condicao ? h("p", null, h("strong", null, "Pagamento: "), o.condicao) : null,
      o.motivo_recusa ? h("p", { class: "notice notice-warn" }, `${o.estado === "cancelado" ? "Cancelado" : "Recusado"}: ${o.motivo_recusa}`) : null,
      vigente ? acoes : h("p", { class: "notice" }, "Esta versão foi substituída. Abra a versão vigente abaixo."), saida),
    panel({ title: "Itens", subtitle: secoes.map((s) => `${s.secao}: ${brl(s.total)}`).join(" · ") },
      table({ head: ["Ambiente", "Item", "Qtd", "Preço unit.", "Total", "Custo unit."], align: ["", "", "r", "r", "r", "r"],
        rows: d.itens.map((i) => [i.secao ?? "Geral", h("span", null, h("strong", null, i.nome), i.descricao ? h("span", { class: "field-hint" }, ` ${i.descricao}`) : null), `${Number(i.quantidade).toLocaleString("pt-BR")} ${i.unidade ?? ""}`, brl(i.preco_unit), brl(Number(i.quantidade) * Number(i.preco_unit)), i.custo_unit === null ? "—" : brl(i.custo_unit)]) })),
    panel({ title: "Versões" }, table({ head: ["Versão", "Situação", "Valor", "Criada"], align: ["", "", "r", ""],
      rows: d.versoes.map((v) => [v.id === id ? `v${v.versao} (esta)` : h("a", { href: `#/orcamentos/${v.id}` }, `v${v.versao}`), situacao(v.estado), brl(v.valor_total), formatDateTime(v.criado_em)]) })),
    panel({ title: "Histórico" }, historicoDaFicha(d.historico)),
  );
}
