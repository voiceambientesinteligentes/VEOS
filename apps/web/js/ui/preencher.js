// DIGITE O QUE FALTA (30/12/2026, pedido do Fernando): a janela que o traco vermelho do painel abre. Cada tipo diz o que pede, para que serve e
// onde grava. Grava sempre no lugar de verdade (Formulario do CFO, contas do caixa, funil, ficha do cliente), nunca numa copia do painel.
import { api } from "../data/api.js";
import { FALTAS, DIRETORES, origemDaImportacao, pareceDaVenda } from "../domain/inicio_decisao.js";
import { FASES_OBRA, ORIGENS, TIPOS_IMOVEL } from "../domain/clientes.js";
import { diferencaDaBaixa, numeroDigitado } from "../domain/compras.js";
import { hojeSP } from "../domain/dia.js";
import { comCompatibilidade, numeroBR } from "../domain/formulario_cfo.js";
import { formatBRL, formatDate } from "../domain/format.js";
import { SIMPLES_ATE } from "../domain/precificacao.js";
import { clear, errorNotice, field, h, por } from "./dom.js";

const brl = (v) => formatBRL(Number(v).toFixed(2));
const noCampo = (v) => (v === null || v === undefined || v === "" ? "" : numeroBR(v) === null ? "" : numeroBR(v).toFixed(2).replace(".", ","));
const aviso = (texto) => { throw new Error(texto); };
let vez = 0;
const JANELAS = { ...FALTAS, receber: { nome: "Recebimento", digite: "Recebi", diretor: "financas", serve: "manter o caixa em dia" } };

// ---------------------------------------------------------------- campos
const dinheiro = (id, valor = "", mais = {}) => h("input", { class: "input num", id, type: "text", inputmode: "decimal", autocomplete: "off", placeholder: "R$ 0,00", value: noCampo(valor), ...mais });
const texto = (id, valor = "", mais = {}) => h("input", { class: "input", id, type: "text", autocomplete: "off", value: valor ?? "", ...mais });
const escolha = (id, opcoes, atual, vazio) => h("select", { class: "select", id }, h("option", { value: "" }, vazio), opcoes.map(([v, t]) => h("option", { value: v, selected: v === atual }, t)));
/** Valor digitado em numero. Em branco = null; texto que nao e numero = erro com o nome do campo. */
function ler(el, nome, { negativo = false } = {}) {
  const t = el.value.trim();
  if (!t) return null;
  const n = Number(numeroDigitado(t));
  if (!Number.isFinite(n) || (n < 0 && !negativo) || Math.abs(n) >= 1e11) { el.focus(); aviso(`Não entendi o valor de ${nome}. Exemplo: 8.200,00`); }
  return n;
}
/** Le a secao de novo antes de gravar: cada gravacao guarda a secao inteira, e nada do que ja estava la pode sumir. */
async function gravarSecao(secao, mudar) {
  const { respostas } = await api.cfoFormulario();
  await api.cfoSalvarSecao(secao, mudar(structuredClone(comCompatibilidade(respostas)[secao]?.dados ?? {})));
}
const valoresPorOrcamento = (novos) => gravarSecao("pedidos", (d) => {
  const todos = { ...(d.por_orcamento ?? {}) };
  for (const [numero, campos] of Object.entries(novos)) todos[numero] = { ...(todos[numero] ?? {}), ...campos };
  return { ...d, por_orcamento: todos };
});

// ---------------------------------------------------------------- um montador por tipo: devolve { corpo, salvar }
const TIPOS = {
  meta(c) {
    const m = c.d.base?.p.metas ?? {}, porMes = numeroBR(m.meta_vendas_mes), campo = dinheiro("pf-meta", porMes > 0 ? Math.round(porMes * 3) : "");
    const usar = (v, nome) => (v > 0 ? h("button", { type: "button", class: "pf-dica", onclick: () => { campo.value = noCampo(Math.round(v)); campo.focus(); } }, h("small", null, nome), h("b", null, brl(Math.round(v)))) : null);
    return {
      corpo: [field("pf-meta", "Quanto quer vender por trimestre (R$)", campo, "Para 6 meses e 1 ano, o VEOS faz a conta a partir daqui."), c.mediaMes > 0 || c.meta ? h("div", { class: "pf-dicas" }, usar(c.meta?.valor * 3, "Para empatar"), usar(c.mediaMes * 3, "Sua média por trimestre")) : null],
      async salvar() {
        const v = ler(campo, "meta");
        if (!(v > 0)) { campo.focus(); aviso("Digite a meta de vendas por trimestre."); }
        await gravarSecao("metas", (d) => ({ ...d, meta_vendas_mes: noCampo(v / 3) })); // guardada por mes: e assim que o resto do VEOS usa
      },
    };
  },
  async fixos(c) {
    const itens = c.d.base?.respostas.fixos?.dados?.itens ?? [], p = c.d.base?.p ?? {}, TIPO = { 4.2: "ocupacao", 4.3: "contador", 4.4: "sistemas", 4.5: "utilidades", 4.6: "veiculo_adm", 4.7: "marketing" };
    // primeira vez: traz as contas que ja se repetem todo mes no VEOS (sem retirada, impostos, dividas e compras, que tem lugar proprio)
    const repetem = itens.length ? [] : (await api.caixaRecorrentes().catch(() => ({ recorrentes: [] }))).recorrentes.filter((x) => x.ativa && String(x.plano_conta).startsWith("4."))
      .map((x) => ({ descricao: x.descricao, valor: x.valor, categoria: TIPO[x.plano_conta] ?? "outros", natureza: "fixo" }));
    const base = itens.length ? itens : [...repetem, ...[["Aluguel e condomínio", "ocupacao"], ["Luz, água e internet", "utilidades"], ["Sistemas e assinaturas", "sistemas"], ["Contador", "contador"]]
      .filter(([, k]) => !repetem.some((x) => x.categoria === k)).map(([descricao, categoria]) => ({ descricao, categoria, natureza: "fixo" }))];
    const linhas = h("div", { class: "pf-linhas" }), total = h("strong", null), lista = [];
    const somar = () => { total.textContent = brl(lista.reduce((t, l) => t + (numeroBR(l.valor.value) ?? 0), 0)); };
    const linha = (x = {}) => {
      const n = ++vez, l = { x, nome: texto(`pf-n${n}`, x.descricao, { "aria-label": "Nome do custo", placeholder: "Nome do custo" }), valor: dinheiro(`pf-v${n}`, x.valor, { "aria-label": `Valor por mês de ${x.descricao ?? "outro custo"}` }) };
      l.el = h("div", { class: "pf-linha" }, l.nome, l.valor, h("button", { type: "button", class: "pf-tirar", "aria-label": "Tirar este custo", onclick: () => { l.el.remove(); lista.splice(lista.indexOf(l), 1); somar(); } }, "×"));
      l.valor.addEventListener("input", somar); lista.push(l); linhas.append(l.el); return l;
    };
    base.forEach(linha); somar();
    const retirada = dinheiro("pf-retirada", p.metas?.retirada_planejada ?? p.retirada);
    return {
      corpo: [repetem.length ? h("p", null, "Já trouxe as contas que se repetem no VEOS. Confira e complete.") : null, linhas,
        h("div", { class: "pf-soma" }, h("button", { type: "button", class: "btn btn-ghost", onclick: () => linha().nome.focus() }, "+ Outro custo"), h("span", null, "Total ", total)),
        field("pf-retirada", "Sua retirada por mês (R$)", retirada, "Sem ela, o ponto de equilíbrio sai menor do que é. Equipe de obra e dívidas ficam no Formulário do CFO.")],
      async salvar() {
        const novos = [];
        for (const l of lista) {
          const v = ler(l.valor, l.nome.value.trim() || "um custo");
          if (v === null || v === 0) continue;
          if (!l.nome.value.trim()) { l.nome.focus(); aviso("Diga o nome desse custo."); }
          novos.push({ ...l.x, descricao: l.nome.value.trim(), valor: noCampo(v) });
        }
        const r = ler(retirada, "retirada");
        if (!novos.length) aviso("Digite o valor de pelo menos um custo.");
        await gravarSecao("fixos", (d) => ({ ...d, itens: novos }));
        if (r > 0) await gravarSecao("metas", (d) => ({ ...d, retirada_planejada: noCampo(r) }));
      },
    };
  },
  impostos(c) {
    // o que se vende agora e faturado depois de 31/12/2026, fora do Simples: vale o campo de 2027
    const pos = hojeSP(7) > SIMPLES_ATE, p = c.d.base?.p ?? {}, k = pos ? ["aliquota_produto_2027_pct", "aliquota_servico_2027_pct"] : ["aliquota_produto_pct", "aliquota_servico_pct"];
    const pct = (id, v) => dinheiro(id, v, { placeholder: "%" }), prod = pct("pf-prod", pos ? p.tProduto2027 : p.tProduto), serv = pct("pf-serv", pos ? p.tServico2027 : p.tServico);
    return {
      corpo: [h("p", null, `Hoje a conta usa ${c.d.base?.imp.tProduto ?? "—"}% em produto e ${c.d.base?.imp.tServico ?? "—"}% em serviço, calculados pelo VEOS. Peça os dois números ao contador.`.replace(/(\d)\.(\d)/g, "$1,$2")),
        h("div", { class: "pf-par" }, field("pf-prod", `Imposto sobre produto${pos ? " em 2027" : ""} (%)`, prod), field("pf-serv", `Imposto sobre serviço${pos ? " em 2027" : ""} (%)`, serv))],
      async salvar() {
        const a = ler(prod, "imposto sobre produto"), b = ler(serv, "imposto sobre serviço");
        if (a === null || b === null) aviso("Digite os dois impostos.");
        if (a >= 60 || b >= 60) aviso("Confira: o imposto é uma porcentagem, como 8,5.");
        await gravarSecao("impostos", (d) => ({ ...d, [k[0]]: noCampo(a), [k[1]]: noCampo(b) }));
      },
    };
  },
  saldo(c) {
    const semSaldo = (c.d.bancos?.contas ?? []).filter((x) => x.ativa && x.saldo_hoje === null), nome = texto("pf-banco", "", { placeholder: "Ex.: Conta do banco" }), novo = dinheiro("pf-saldo");
    const campos = semSaldo.map((x) => ({ x, campo: dinheiro(`pf-c${++vez}`) }));
    return {
      corpo: campos.length ? campos.map(({ x, campo }) => field(campo.id, `${x.nome}: saldo de hoje (R$)`, campo)) : h("div", { class: "pf-par" }, field("pf-banco", "Conta", nome), field("pf-saldo", "Saldo de hoje (R$)", novo)),
      nota: ["Depois, o extrato mantém o saldo em dia. ", h("a", { href: "#/cfo/caixa" }, "Importar o extrato")],
      async salvar() {
        const hoje = hojeSP();
        if (campos.length) {
          const cheios = campos.map(({ x, campo }) => [x, ler(campo, x.nome, { negativo: true })]).filter(([, v]) => v !== null);
          if (!cheios.length) aviso("Digite o saldo de pelo menos uma conta.");
          for (const [x, v] of cheios) await api.caixaAlterarConta(x.id, { saldo_inicial: v, saldo_inicial_em: hoje });
          return;
        }
        const v = ler(novo, "saldo", { negativo: true });
        if (nome.value.trim().length < 2) { nome.focus(); aviso("Diga o nome da conta."); }
        if (v === null) { novo.focus(); aviso("Digite o saldo de hoje."); }
        await api.caixaCriarConta({ nome: nome.value.trim(), saldo_inicial: v, saldo_inicial_em: hoje });
      },
    };
  },
  recebimentos(c, { dinheiro: qual = c.dinheiro } = {}) {
    // primeiro as que parecem ja lancadas em Recebimentos, depois as sem nenhuma resposta; as ja informadas ficam no fim, para corrigir
    const ligar1 = (c.ligar ?? []).map(({ o }) => o.numero), ordem = (x) => (ligar1.includes(x.numero) ? 0 : qual.semInformar.includes(x) ? 1 : 2);
    const todas = [...qual.lista].sort((a, b) => ordem(a) - ordem(b)).slice(0, 12);
    const linhas = todas.map((o) => { const n = ++vez, l = { o, faturado: dinheiro(`pf-f${n}`, o.faturado), recebido: dinheiro(`pf-r${n}`, o.recebido), falta: dinheiro(`pf-a${n}`, o.aReceber), quando: h("input", { class: "input", type: "date", id: `pf-q${n}`, value: o.aReceberEm ?? "" }) };
      // o que falta e a conta de menos ate ele digitar outro valor
      let mexeu = o.aReceber !== null; l.falta.addEventListener("input", () => { mexeu = true; });
      l.recebido.addEventListener("input", () => { const r = numeroBR(l.recebido.value); if (!mexeu) l.falta.value = r === null ? "" : noCampo(Math.max(0, o.total - r)); });
      // o que falta ja foi lancado em Recebimentos? Ligado, vale o que esta la e o painel nao soma de novo
      const livres = (c.grupos ?? []).filter((g) => !g.venda || g.venda === o.numero).map((g) => ({ g, parece: !g.venda && pareceDaVenda(g, o.total) })).sort((a, b) => b.parece - a.parece);
      l.ligado = o.lancado?.id ?? ""; l.ligar = livres.length ? escolha(`pf-l${n}`, livres.map(({ g, parece }) => [g.id, `${g.cliente}: ${g.quantas > 1 ? `${g.quantas} de ${brl(g.parcela)}` : brl(g.total)}${parece ? " (parece ser este)" : ""}`]), l.ligado, "Não, ainda não lancei") : null;
      l.resto = h("div", { class: "pf-par" }, field(l.falta.id, "Falta receber (R$)", l.falta), field(l.quando.id, "Quando entra o resto", l.quando));
      const mostrar = () => { l.resto.hidden = Boolean(l.ligar?.value); }; l.ligar?.addEventListener("change", mostrar); mostrar();
      l.tudo = h("button", { type: "button", class: "btn btn-ghost btn-mini", onclick: () => { l.recebido.value = noCampo(o.total); l.falta.value = noCampo(0); mexeu = true; } }, "Recebi tudo");
      return l; });
    return {
      corpo: linhas.length ? linhas.map((l) => h("fieldset", { class: "pf-venda" }, h("legend", null, l.o.cliente || l.o.numero, h("small", null, `${brl(l.o.total)} · fechada em ${formatDate(l.o.dia)}`)),
        h("div", { class: "pf-par" }, field(l.recebido.id, "Já recebeu (R$)", l.recebido), field(l.faturado.id, "Nota emitida (R$)", l.faturado)), l.ligar ? field(l.ligar.id, "O que falta já está em Recebimentos?", l.ligar) : null, l.resto, l.tudo))
        : h("p", null, "Nenhuma venda para informar."),
      nota: ["Obra que já tem pedido no VEOS é controlada em ", h("a", { href: "#/recebimentos" }, "Recebimentos"), "."],
      async salvar() {
        const novos = {}, ligar = [];
        for (const l of linhas) {
          const nome = l.o.cliente || l.o.numero, qual = l.ligar?.value ?? l.ligado;
          if (qual !== l.ligado) ligar.push(...(l.ligado ? [[l.ligado, null]] : []), ...(qual ? [[qual, l.o.numero]] : []));
          const r = ler(l.recebido, nome), f = ler(l.falta, nome), n = ler(l.faturado, nome);
          if (r === null && f === null && n === null && l.o.recebido === null && l.o.aReceber === null && l.o.faturado === null) continue;
          novos[l.o.numero] = { recebido: noCampo(r), faturado: noCampo(n), ...(qual ? {} : { a_receber: noCampo(f), a_receber_em: f > 0 ? l.quando.value : "" }) };
        }
        if (new Set(ligar.filter(([, v]) => v).map(([id]) => id)).size < ligar.filter(([, v]) => v).length) aviso("O mesmo recebimento está em duas vendas. Deixe em uma só.");
        if (!Object.keys(novos).length && !ligar.length) aviso("Digite o que recebeu em pelo menos uma venda.");
        for (const [id, venda] of ligar.sort((a, b) => Boolean(a[1]) - Boolean(b[1]))) await api.contaReceberLigar(id, venda); // primeiro desliga, depois liga
        if (Object.keys(novos).length) await valoresPorOrcamento(novos);
      },
    };
  },
  receber(c, { conta }) {
    const hoje = hojeSP(), data = h("input", { class: "input", type: "date", id: "pf-rdata", max: hoje, value: hoje }), valor = dinheiro("pf-rvalor", conta.valor);
    const resto = escolha("pf-rmodo", [["parcial", "Continua a receber"], ["quitar", "Não vou receber: dei desconto"]], "", "Escolha"), lugar = h("div", { hidden: true }, field("pf-rmodo", "E a diferença?", resto));
    const menor = () => { const v = numeroBR(valor.value); return v > 0 && diferencaDaBaixa(v.toFixed(2), conta.valor.toFixed(2)) === "menor"; };
    valor.addEventListener("input", () => { lugar.hidden = !menor(); });
    return {
      titulo: `Recebi de ${conta.nome}`,
      corpo: [h("p", null, `${conta.detalhe} · vence em ${formatDate(conta.vencimento)} · ${brl(conta.valor)}`), h("div", { class: "pf-par" }, field("pf-rdata", "Que dia entrou", data), field("pf-rvalor", "Quanto entrou (R$)", valor)), lugar],
      nota: ["Lançou errado? Dá para desfazer em ", h("a", { href: "#/recebimentos" }, "Recebimentos"), "."],
      async salvar() {
        const v = ler(valor, "quanto entrou");
        if (!(v > 0)) { valor.focus(); aviso("Digite quanto entrou."); }
        if (!data.value || data.value > hoje) { data.focus(); aviso("Escolha o dia em que o dinheiro entrou, até hoje."); }
        if (menor() && !resto.value) { resto.focus(); aviso("Diga o que acontece com a diferença."); }
        const dif = diferencaDaBaixa(v.toFixed(2), conta.valor.toFixed(2)), dados = { data: data.value, valor: v.toFixed(2), ...(dif === "igual" ? {} : { modo: dif === "menor" ? resto.value : "quitar" }) };
        await (conta.tipo === "parcela" ? api.fluxoReceber(conta.id, dados) : api.contaReceberAcao(conta.id, "receber", dados));
      },
    };
  },
  negocio(c) {
    const f = { cliente: texto("pf-cliente", "", { list: "pf-clientes" }), valor: dinheiro("pf-valor"), imovel: escolha("pf-imovel", TIPOS_IMOVEL, "", "Escolha"), fase: escolha("pf-fase", FASES_OBRA, "", "Escolha"),
      parceiro: texto("pf-parceiro", "", { placeholder: "Arquiteto ou designer" }), passo: texto("pf-passo", "", { placeholder: "Ex.: Visita técnica na obra" }), data: h("input", { class: "input", type: "date", id: "pf-data", min: hojeSP(), value: hojeSP(2) }) };
    return {
      corpo: [h("datalist", { id: "pf-clientes" }, (c.d.clientes?.clientes ?? []).map((x) => h("option", { value: x.nome }))),
        h("div", { class: "pf-par" }, field("pf-cliente", "Cliente", f.cliente), field("pf-valor", "Valor estimado (R$)", f.valor), field("pf-imovel", "Imóvel", f.imovel), field("pf-fase", "Fase da obra", f.fase),
          field("pf-passo", "Próximo passo", f.passo), field("pf-data", "Dia do próximo passo", f.data), field("pf-parceiro", "Quem indicou (se houver)", f.parceiro))],
      nota: "O próximo passo entra na agenda do funil às 9h. Ninguém é convidado.",
      async salvar() {
        const nome = f.cliente.value.trim(), passo = f.passo.value.trim(), v = ler(f.valor, "valor estimado");
        for (const [falta, campo, t] of [[nome.length < 2, f.cliente, "Digite o cliente."], [!(v > 0), f.valor, "Digite o valor estimado."], [!f.imovel.value, f.imovel, "Escolha o tipo de imóvel."], [!f.fase.value, f.fase, "Escolha a fase da obra."], [passo.length < 2, f.passo, "Diga o próximo passo."], [!f.data.value, f.data, "Escolha o dia do próximo passo."]]) if (falta) { campo.focus(); aviso(t); }
        const cli = (c.d.clientes?.clientes ?? []).find((x) => x.nome === nome), valor = v.toFixed(2);
        const r = await api.criarRegistro({ setor: "vendas", tipo: "oportunidade", titulo: `Projeto ${nome}`.slice(0, 200), valor, dados: { cliente_nome: nome, tipo_imovel: f.imovel.value, fase_obra: f.fase.value, valor_estimado: valor, proximo_passo: passo, data_proximo_passo: f.data.value,
          ...(cli ? { cliente_ref: cli.codigo } : {}), ...(f.parceiro.value.trim() ? { parceiro_indicador: f.parceiro.value.trim() } : {}) } });
        await api.funilCriarAtividade({ tipo: "follow_up", titulo: passo, data: f.data.value, hora: "09:00", registro_id: r.id, ...(cli ? { cliente_id: cli.id } : {}) }).catch(() => null);
      },
    };
  },
  origem(c, { origem = c.origem } = {}) {
    // um cliente com varias vendas aparece uma vez so
    const nomes = new Map(); for (const o of origem.sem) if (o.cliente && !nomes.has(o.cliente)) nomes.set(o.cliente, o);
    const parceiros = [...new Set((c.d.clientes?.clientes ?? []).map((x) => x.parceiro).filter(Boolean))];
    const linhas = [...nomes.values()].slice(0, 10).map((o) => { const n = ++vez, veio = origemDaImportacao(o.ficha); return { o, origem: escolha(`pf-o${n}`, veio ? ORIGENS.filter(([k]) => k !== o.ficha.origem) : ORIGENS, veio ? "" : o.ficha?.origem, "Como chegou?"), parceiro: texto(`pf-p${n}`, o.ficha?.parceiro, { list: "pf-parceiros", placeholder: "Nome do arquiteto ou parceiro" }) }; });
    return {
      corpo: linhas.length ? [h("datalist", { id: "pf-parceiros" }, parceiros.map((x) => h("option", { value: x }))), linhas.map((l) => h("fieldset", { class: "pf-venda" }, h("legend", null, l.o.cliente, h("small", null, brl(l.o.total))),
        h("div", { class: "pf-par" }, field(l.origem.id, "Como chegou na primeira vez", l.origem), field(l.parceiro.id, "Quem indicou", l.parceiro))))] : h("p", null, "Todas as vendas deste período já têm origem."),
      nota: "Fica gravado na ficha do cliente. Quem ainda não tem ficha ganha uma.",
      async salvar() {
        const feitas = linhas.filter((l) => l.origem.value || l.parceiro.value.trim());
        if (!feitas.length) aviso("Escolha como chegou pelo menos um cliente.");
        for (const l of feitas) {
          const dados = { ...(l.origem.value ? { origem: l.origem.value } : {}), ...(l.parceiro.value.trim() ? { parceiro: l.parceiro.value.trim() } : {}) };
          // a lista do painel traz os 300 clientes mais recentes: antes de criar ficha, procura pelo nome
          const ficha = l.o.ficha ?? (await api.clientes(l.o.cliente)).clientes.find((x) => x.nome.trim().toLowerCase() === l.o.cliente.trim().toLowerCase());
          await api.clienteSalvar(ficha ? dados : { tipo: "pf", nome: l.o.cliente, ...dados }, ficha?.id ?? null);
        }
      },
    };
  },
  parados(c, { faixa } = {}) {
    const f = c.parados.faixas.find((x) => x.id === faixa), xs = (f?.lista ?? c.parados.lista).slice(0, 15);
    const linhas = xs.map((o) => ({ o, sit: escolha(`pf-s${++vez}`, [["nao_fechou", "Não fechou"], ["versao", "Era só outra versão"]], "", "Ainda dá para vender") }));
    return {
      titulo: f ? `Parados: ${f.nome.toLowerCase()}` : null,
      corpo: linhas.length ? h("div", { class: "pf-linhas" }, linhas.map((l) => h("div", { class: "pf-parado" }, h("label", { for: l.sit.id }, l.o.href ? h("a", { href: l.o.href }, l.o.cliente || l.o.numero) : l.o.cliente || l.o.numero, h("small", null, `${brl(l.o.total)} · há ${l.o.dias} dias`)), l.sit))) : h("p", null, "Nenhum orçamento parado aqui."),
      nota: ["Mostro os 15 maiores. Se um deles fechou, abra em ", h("a", { href: "#/propostas" }, "Propostas antigas"), " para virar pedido."],
      async salvar() {
        const novos = Object.fromEntries(linhas.filter((l) => l.sit.value).map((l) => [l.o.numero, { situacao: l.sit.value }]));
        if (!Object.keys(novos).length) aviso("Marque pelo menos um que não fechou, ou feche a janela.");
        await valoresPorOrcamento(novos);
      },
    };
  },
};

/**
 * Cria a janela. aoSalvar(nome) recarrega o painel. Devolve abrir(tipo, contexto, opcoes).
 * O painel atras nao muda enquanto a pessoa digita; erro aparece dentro da janela e nada do que foi digitado se perde.
 */
export function janelaDePreencher(raiz, aoSalvar, signal) {
  const janela = h("dialog", { class: "db-popup", "aria-labelledby": "pf-titulo" });
  raiz.append(janela);
  janela.addEventListener("click", (e) => { if (e.target.closest("a")) janela.close(); });
  signal?.addEventListener("abort", () => janela.close());
  return async function abrir(tipo, c, opcoes = {}) {
    const f = JANELAS[tipo], m = await TIPOS[tipo](c, opcoes);
    if (signal?.aborted) return;
    const erro = h("div", { role: "alert" }), botao = h("button", { type: "submit", class: "btn btn-primary" }, "Salvar");
    const form = h("form", { novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      if (botao.disabled) return;
      clear(erro); botao.disabled = true; botao.textContent = "Gravando…";
      try { await m.salvar(); janela.close(); await aoSalvar(f.nome); } catch (x) { erro.append(errorNotice(x.message)); erro.scrollIntoView({ block: "nearest" }); } finally { botao.disabled = false; botao.textContent = "Salvar"; }
    } }, h("div", { class: "pf-corpo" }, m.corpo, m.nota ? h("p", { class: "pf-nota" }, m.nota) : null), erro,
    h("footer", null, h("a", { class: "btn btn-ghost", href: `#/diretores?setor=${f.diretor}&pergunta=${encodeURIComponent(`Me ajude a preencher "${f.nome}" no painel: o que devo considerar e qual número usar?`)}` }, "Pedir ajuda ao diretor"), botao));
    por(clear(janela), h("header", null, h("div", null, h("h2", { id: "pf-titulo" }, m.titulo ?? f.digite), h("p", null, `Serve para ${f.serve}. Cuida disso: ${DIRETORES[f.diretor].toLowerCase()}.`)), h("button", { type: "button", class: "db-fechar", "aria-label": "Fechar", onclick: () => janela.close() }, "×")), form);
    if (!janela.open) janela.showModal();
    janela.scrollTop = 0; const campos = [...form.querySelectorAll("input, select")]; (campos.find((x) => !x.value) ?? campos[0])?.focus();
  };
}
