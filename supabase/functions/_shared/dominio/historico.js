// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/historico.js - nao editar a mao.
// HISTORICO DE UM REGISTRO (sem DOM): transforma uma linha de historico em texto para a tela: QUEM mudou, O QUE (campo e novo
// valor) e QUANDO. `mudancas` e o que foi enviado na gravacao (titulo, estado, responsavel, prazo, valor e campos de `dados`).
// Os cadastros internos guardam o antes e o depois (dados_antes/dados_depois): ali aparece "de → para".

import { CAMPOS_CADASTRO } from "./cadastro_cliente.js";
import { legivel, noMeio, reais } from "./texto.js";

const ROTULOS = { titulo: "título", estado: "estado", responsavel: "responsável", prazo: "prazo", valor: "valor" };
const MAX_VALOR = 40;

/** Campos que a gravacao tocou (legiveis). `rotulos` = {campo: rotulo} do tipo de registro (opcional). */
export function camposAlterados(mudancas = {}, rotulos = {}) {
  const c = mudancas ?? {};
  const base = Object.keys(c).filter((k) => k !== "dados" && k !== "estado").map((k) => ROTULOS[k] ?? k);
  const dados = c.dados && typeof c.dados === "object" ? Object.keys(c.dados).map((k) => rotulos[k] ?? noMeio(legivel(k))) : [];
  return [...base, ...dados];
}

const dataHora = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso ?? "");
  return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/** Valor curto e legivel: data AAAA-MM-DD -> DD/MM/AAAA; dinheiro em campos de valor -> R$; opcao_com_underline -> texto; longo -> cortado. */
export function valorLegivel(campo, v) {
  if (v === null || v === undefined || v === "") return "(vazio)";
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (typeof v === "object") return "(alterado)";
  let s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.split("-").reverse().join("/");
  if (/^-?\d{1,13}(\.\d{1,2})?$/.test(s) && /valor|preco|custo|investimento|receita/.test(String(campo))) {
    return `R$ ${Number(s).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(s)) s = legivel(s);
  return s.length > MAX_VALOR ? `${s.slice(0, MAX_VALOR - 1)}…` : s;
}

/** "campo = valor" de cada mudanca (sem o estado, que ja aparece como de → para). */
export function mudancasLegiveis(mudancas = {}, rotulos = {}) {
  const c = mudancas ?? {};
  const base = Object.entries(c).filter(([k]) => k !== "dados" && k !== "estado").map(([k, v]) => `${ROTULOS[k] ?? k} = ${valorLegivel(k, v)}`);
  const dados = c.dados && typeof c.dados === "object" ? Object.entries(c.dados).map(([k, v]) => `${rotulos[k] ?? noMeio(legivel(k))} = ${valorLegivel(k, v)}`) : [];
  return [...base, ...dados];
}

export function linhaHistorico(x, rotulos = {}) {
  const quem = x.usuario ?? "sistema";
  const estado = x.acao === "criado" ? `criado como "${legivel(x.para_estado)}"` : x.de_estado && x.para_estado && x.de_estado !== x.para_estado ? `estado: ${legivel(x.de_estado)} → ${legivel(x.para_estado)}` : "alterado";
  const campos = mudancasLegiveis(x.mudancas, rotulos);
  return `${dataHora(x.em)} · ${quem} · ${estado}${campos.length && x.acao !== "criado" ? ` · campos: ${campos.slice(0, 6).join("; ")}${campos.length > 6 ? `; +${campos.length - 6}` : ""}` : ""}`;
}

/** Diferencas entre o antes e o depois de um cadastro: ["campo: antigo → novo", ...]. */
export function diferencas(antes = {}, depois = {}, rotulos = {}) {
  const a = antes ?? {}, d = depois ?? {};
  const chaves = [...new Set([...Object.keys(a), ...Object.keys(d)])];
  return chaves.filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(d[k] ?? null))
    .map((k) => `${rotulos[k] ?? noMeio(legivel(k))}: ${valorLegivel(k, a[k])} → ${valorLegivel(k, d[k])}`);
}

const ACOES_CADASTRO = { criado: "criou", atualizado: "alterou", arquivado: "arquivou" };
/** Linha do historico de um cadastro interno (cadastros_historico). */
export function linhaHistoricoCadastro(x, rotulos = {}) {
  const quem = x.usuario ?? "sistema";
  const mud = x.acao === "atualizado" ? diferencas(x.dados_antes, x.dados_depois, rotulos) : [];
  return `${dataHora(x.em)} · ${quem} · ${ACOES_CADASTRO[x.acao] ?? x.acao}${mud.length ? ` · ${mud.slice(0, 6).join("; ")}${mud.length > 6 ? `; +${mud.length - 6}` : ""}` : x.acao === "atualizado" ? " · sem mudança nos campos" : ""}${x.nota ? ` · ${x.nota}` : ""}`;
}

// ---------------------------------------------------------------- fichas (pedido, compra, cadastro, contrato, orcamento, Biblioteca)
// O banco guarda cada passo com um codigo ("parcela_recebida") e os detalhes em JSON. Aqui vira a frase que a pessoa le.
const PASSOS = {
  // pedido
  criado: "Criado", confirmado: "Confirmado", parcelas: "Parcelas definidas", parcela_recebida: "Parcela recebida", parcela_estornada: "Recebimento desfeito", nota_fiscal: "Nota fiscal registrada",
  entregue: "Entregue", concluido: "Concluído", cancelado: "Cancelado", reaberto: "Reaberto", projeto_vinculado: "Projeto ligado ao pedido", aceite: "Aceite do cliente", rt_definida: "RT e comissão definidas",
  conta_rt_gerada: "Conta a pagar criada", anexo: "Arquivo anexado",
  // compra e conta a pagar
  criada: "Criada", recebimento: "Mercadoria recebida", cancelada: "Cancelada", saldo_encerrado: "Saldo encerrado", paga: "Conta paga", pagamento_estornado: "Pagamento desfeito", conta_criada: "Conta criada", conta_cancelada: "Conta cancelada",
  // cliente, fornecedor e contrato de suporte
  alterado: "Dados alterados", cadastro: "Cadastro completado", ativo: "Ativado", suspenso: "Suspenso", encerrado: "Encerrado", recebida: "Mensalidade recebida",
  // orcamento
  nova_versao: "Nova versão", substituido: "Substituído pela versão nova", enviado: "Enviado ao cliente", aceito: "Aceito pelo cliente", recusado: "Recusado pelo cliente", expirado: "Venceu", rascunho: "Voltou para rascunho",
  aprovado_direcao: "Aprovado pela direção", devolvido_direcao: "Devolvido pela direção",
  // Biblioteca
  estado: "Situação mudou", substituida: "Substituída pela versão nova", revisao: "Versão nova registrada", questionado: "Questionado", parecer_pedido: "Parecer pedido", parecer_respondido: "Parecer dado",
};
const ALCADA = {
  "FLUXO NORMAL": "dentro da política", "AUTONOMIA COMERCIAL": "na autonomia do comercial", "NAO RESOLVIDO": "margem a conferir", DIRECAO: "precisa da direção", "EXCEPCIONAL - NOVA ANALISE INTEGRAL": "precisa de nova análise",
  EXTRAORDINARIA: "só com aprovação extraordinária",
};
const RT_QUANDO = { assinatura: "pagas na assinatura", parcelas: "pagas a cada parcela recebida", fim: "pagas no fim da obra" };
const CAMPOS_FICHA = {
  ...Object.fromEntries(CAMPOS_CADASTRO.map(([k, rotulo]) => [k, rotulo])), contato_nome: "nome do contato", endereco_obra: "endereço da obra", tipo_imovel: "tipo de imóvel", fase_obra: "fase da obra", parceiro: "quem indicou",
  aceita_contato: "aceita receber mensagens", cadastro: "dados do cadastro", pessoas: "pessoas da obra", prazo_pagamento_dias: "prazo de pagamento", prazo_entrega_dias: "prazo de entrega", condicao: "condição de pagamento",
  cliente_nome: "nome do cliente", dia_vencimento: "dia do vencimento", documento: "CPF ou CNPJ", uf: "UF", estado: "situação",
};
const dia = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v)) ? String(v).slice(0, 10).split("-").reverse().join("/") : String(v));
const pct = (v) => `${String(Number(v)).replace(".", ",")}%`;
const contar = (n, um, varios) => `${Number(n)} ${Number(n) === 1 ? um : varios}`;
const lista = (v) => (Array.isArray(v) ? v : []);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Detalhes de cada passo, na ordem em que se conta a historia. d = detalhe do banco; acao = codigo do passo. */
function detalhesDoPasso(d, acao, { setor, tipo }) {
  const p = [], tem = (k) => d[k] !== undefined && d[k] !== null && d[k] !== "" && d[k] !== false, por = (k, texto) => { if (tem(k)) p.push(texto(d[k])); };
  const difere = (k) => tem(k) && tem("valor") && Number(d[k]) !== Number(d.valor);
  if (acao === "criado" && !tem("versao") && !tem("orcamento") && !tem("tipo") && !tem("total")) return p; // o cadastro inteiro: a ficha ja mostra
  if (acao === "criado" && Object.keys(d).length === 1) por("tipo", (v) => noMeio(tipo(v)));
  por("orcamento", (v) => (UUID.test(v) ? null : `do orçamento ${v}`));
  por("versao", (v) => `versão ${v}`);
  por("total", (v) => `total de ${reais(v)}`);
  if (!/_direcao$/.test(acao)) por("alcada", (v) => ALCADA[v] ?? noMeio(legivel(v)));
  if (acao === "nota_fiscal") { p.push(`${d.tipo ?? "nota"}${tem("numero") ? ` nº ${d.numero}` : ""}`); por("valor", reais); por("total_nf", (v) => `notas do pedido somam ${reais(v)}`); }
  if (/^parcela_/.test(acao)) por("numero", (v) => `parcela ${v}`);
  por("quantidade", (v) => contar(v, "parcela", "parcelas"));
  por("soma", (v) => `somam ${reais(v)}`);
  if (acao === "conta_rt_gerada") p.push(d.tipo === "rt" ? "RT do arquiteto" : "comissão ou indicação");
  if (acao === "anexo") { por("nome", String); if (d.tipo !== "outro") por("tipo", (v) => noMeio(legivel(v))); }
  por("competencia", (v) => `mês ${String(v).slice(0, 7).split("-").reverse().join("/")}`);
  if (acao !== "nota_fiscal") por("valor", reais);
  por("valor_estornado", reais);
  if (acao !== "aceite") por("data", (v) => `em ${dia(v)}`);
  if (acao === "aceite") { por("data", dia); por("garantia_ate", (v) => `garantia até ${dia(v)}`); por("anterior", (v) => `antes era ${dia(v)}`); }
  for (const [k, oque] of [["valor_parcela", "a parcela"], ["valor_conta", "a conta"]]) if (difere(k)) p.push(`${oque} era de ${reais(d[k])}${d.modo === "quitar" ? " e foi dada como paga" : ""}`);
  por("saldo", (v) => `faltaram ${reais(v)}${tem("parcela_saldo") ? `, na parcela ${d.parcela_saldo}` : tem("conta_saldo") ? ", em uma conta nova" : ""}`);
  por("saldo_devolvido", (v) => `o saldo de ${reais(v)} voltou para ${/parcela/.test(acao) ? "a parcela" : "a conta"}`);
  por("conciliacao_desfeita", () => "conciliação com o extrato desfeita");
  if (Array.isArray(d.faltas)) p.push(d.faltas.length ? `falta no estoque: ${d.faltas.map((f) => (f && typeof f === "object" ? `${f.nome ?? ""}${f.falta ? ` (${String(f.falta).replace(".", ",")})` : ""}`.trim() : String(f))).join(", ")}` : "nada falta no estoque");
  por("itens", (v) => contar(Array.isArray(v) ? v.length : v, "item", "itens"));
  if (acao === "rt_definida") { p.push(tem("rt_pct") && Number(d.rt_pct) > 0 ? `RT de ${pct(d.rt_pct)}` : "sem RT", tem("comissao_pct") && Number(d.comissao_pct) > 0 ? `comissão de ${pct(d.comissao_pct)}` : "sem comissão"); por("rt_quando", (v) => RT_QUANDO[v] ?? noMeio(legivel(v))); }
  if (acao === "saldo_encerrado") {
    if (tem("total_recebido")) p.push(`chegou ${reais(d.total_recebido)}${tem("total_original") ? ` de ${reais(d.total_original)}` : ""}`);
    if (lista(d.pendentes).length) p.push(`não vem mais: ${d.pendentes.map((x) => `${x.nome}${x.nao_recebido ? ` (${String(x.nao_recebido).replace(".", ",")})` : ""}`).join(", ")}`);
    if (Number(d.contas_reduzidas_em) > 0) p.push(`contas a pagar reduzidas em ${reais(d.contas_reduzidas_em)}`);
    if (Number(d.contas_canceladas) > 0) p.push(contar(d.contas_canceladas, "conta cancelada", "contas canceladas"));
    por("credito_fornecedor", (v) => `crédito de ${reais(v)} com o fornecedor`);
  }
  const campos = lista(d.campos).filter((c) => c !== "estado" || acao === "alterado"); // "Suspenso" ja diz qual foi a mudanca de estado
  if (campos.length) p.push(campos.map((c) => noMeio(CAMPOS_FICHA[c] ?? legivel(c))).join(", "));
  // Biblioteca
  por("setor", (v) => setor(v));
  por("participacao", (v) => ({ informado: "para ciência", consultado: "para opinar", aprovador: "para aprovar" })[v] ?? noMeio(legivel(v)));
  por("encaminhamento", (v) => `encaminhado ao ${v === "ceo" ? "CEO" : noMeio(legivel(v))}`);
  por("posicao", (v) => noMeio(({ nao_aprova: "Não aprova", abstem: "Não opinou" })[v] ?? legivel(v)));
  if (acao === "substituida" || acao === "questionado") por("por", (v) => (UUID.test(v) ? null : `${acao === "questionado" ? "proposta" : "agora vale"} ${v}`));
  por("substitui", (v) => `no lugar de ${v}`);
  por("hipotese", (v) => `hipótese: ${v}`);
  por("justificativa", (v) => `motivo: ${v}`);
  por("verificacao", (v) => `como foi conferido: ${v}`);
  por("motivo", (v) => `motivo: ${v}`);
  return p.filter(Boolean);
}

/** Um passo do historico de uma ficha: { acao: "Parcela recebida", partes: ["parcela 2", "R$ 1.500,00", "em 12/12/2026"] }.
 *  nomes: setor(id), tipo(id) e estado(id) como a tela chama cada um. */
export function passoDaFicha(x, { setor = legivel, tipo = legivel, estado = legivel } = {}) {
  const mudou = x.de_estado && x.para_estado && x.de_estado !== x.para_estado ? `${estado(x.de_estado)} → ${estado(x.para_estado)}` : null;
  const nasceu = !x.de_estado && x.para_estado ? noMeio(estado(x.para_estado)) : null;
  const criado = x.acao === "criado" && x.para_estado; // so a Biblioteca guarda o estado: "Registro criado · decisão · vigente"
  const partes = detalhesDoPasso(x.detalhe ?? {}, x.acao, { setor, tipo });
  return { acao: criado ? "Registro criado" : PASSOS[x.acao] ?? legivel(x.acao), partes: (criado ? [...partes, nasceu] : [mudou, nasceu, ...partes]).filter(Boolean) };
}
