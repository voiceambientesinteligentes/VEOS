// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/contas_fluxos.js - nao editar a mao.
// CONTAS A PAGAR E DESPESAS QUE SE REPETEM, CONVERSAS COM A IA E E-MAIL DOS CLIENTES, pela conversa (IA do VEOS, Muse, Claude).
// 28/12/2026: a IA "lancou" o aluguel como registro solto porque nao tinha funcao de despesa mensal; o Muse procurou uma conversa
// e nao achou onde. Aqui cada pedido tem o seu lugar. Sem E/S propria: chamar(metodo, rota, corpo) = a API com o perfil da pessoa.
import { numeroDigitado } from "./compras.js";
import { DICA_NAO_CHEGOU } from "./contas_email.js";
import { hojeSP } from "./dia.js";
import { montarParcelas, TIPOS_AVULSO } from "./lancamentos.js";

const plano = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBR = (d) => String(d ?? "").slice(0, 10).split("-").reverse().join("/");
const soPreenchidos = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** O tipo dito pela pessoa -> plano de contas do VEOS. */
export const TIPOS_DESPESA = { aluguel: "4.2", condominio: "4.2", energia_agua: "4.2", salarios: "4.1", contador: "4.3", sistemas: "4.4", telefone_internet: "4.5", veiculo: "4.6", marketing: "4.7", escritorio: "4.8",
  retirada_do_socio: "5.1", emprestimo: "6.2", imposto_parcelado: "6.3", aplicacao_ou_cota: "7.4", outro: "4.9" };
const NOME_DO_PLANO = { "4.1": "pessoal", "4.2": "aluguel, condomínio e energia", "4.3": "contador", "4.4": "sistemas", "4.5": "telefone e internet", "4.6": "veículo", "4.7": "marketing", "4.8": "escritório", "4.9": "outras despesas fixas", "5.1": "retirada do sócio", "6.2": "empréstimo", "6.3": "imposto parcelado", "7.4": "aplicação ou cota de capital (não é despesa)" };
export const ONDE_CONTAS = { fixas: "Financeiro → Contas fixas", a_pagar: "Operação → Contas a pagar", a_receber: "Operação → Recebimentos" };

/** Valor falado ou digitado -> numero. "8.200" e oito mil e duzentos. */
export function valorDaConta(v) {
  const n = Number(numeroDigitado(v));
  if (!Number.isFinite(n) || n <= 0) throw new Error(`valor inválido: ${v}. Use, por exemplo, 8200.00`);
  return Math.round(n * 100) / 100;
}
/** 1 a 31. "ultimo", "fim do mes" e 29 a 31 valem o ultimo dia nos meses mais curtos. */
export function diaDoVencimento(v) {
  const t = plano(v);
  if (/ultimo|fim d[eo] mes|final d[eo] mes/.test(t)) return 31;
  const d = Number(t.replace(/^dia\s+/, ""));
  if (!Number.isInteger(d) || d < 1 || d > 31) throw new Error("dia do vencimento inválido: use de 1 a 31 (31 = último dia do mês)");
  return d;
}
export const textoDoDia = (d) => Number(d) === 31 ? "no último dia de cada mês" : `todo dia ${d}${Number(d) > 28 ? " (nos meses mais curtos, no último dia)" : ""}`;
const mesDe = (v) => { const m = /^(\d{4})-(\d{2})(-\d{2})?$/.exec(String(v ?? "").trim()); if (!m) throw new Error("início inválido: use AAAA-MM"); return `${m[1]}-${m[2]}-01`; };

const fixa = (r) => ({ id: r.id, descricao: r.descricao, valor: Number(r.valor), quando: textoDoDia(r.dia_vencimento), tipo: NOME_DO_PLANO[r.plano_conta] ?? r.plano_conta, ...(r.parcelas ? { parcelas: r.parcelas } : {}), ativa: r.ativa, proxima: r.proxima ? { vencimento: dataBR(r.proxima.vencimento), valor: Number(r.proxima.valor) } : null });
const aberta = (c) => soPreenchidos({ id: c.id, descricao: c.descricao, fornecedor: c.fornecedor !== c.descricao ? c.fornecedor : null, vencimento: dataBR(c.vencimento), valor: Number(c.valor), todo_mes: c.recorrente_id ? true : null });

/** Tudo o que a VOICE tem a pagar: em atraso, a vencer e o que se repete. */
export async function contasAPagar({ busca, dias } = {}, chamar, { hoje = hojeSP() } = {}) {
  const [{ contas }, fixas] = await Promise.all([chamar("GET", "fluxo/contas-pagar?estado=aberta"), chamar("GET", "caixa/recorrentes")]);
  const b = plano(busca), serve = (x) => !b || plano(`${x.descricao} ${x.fornecedor}`).includes(b);
  const ate = Number(dias) > 0 ? new Date(Date.parse(`${hoje}T12:00:00Z`) + Number(dias) * 86_400_000).toISOString().slice(0, 10) : null;
  const l = contas.filter(serve), atrasadas = l.filter((c) => c.vencimento < hoje), aVencer = l.filter((c) => c.vencimento >= hoje && (!ate || c.vencimento <= ate));
  const soma = (x) => brl(x.reduce((t, c) => t + Number(c.valor), 0)), mensais = fixas.recorrentes.filter((r) => r.ativa && serve(r));
  return { resumo: l.length || mensais.length ? `${atrasadas.length ? `${atrasadas.length} em atraso (${soma(atrasadas)}); ` : ""}${aVencer.length} a vencer${ate ? ` até ${dataBR(ate)}` : ""} (${soma(aVencer)}); ${mensais.length} despesa(s) que se repetem (${soma(mensais)} por mês)` : b ? `nada a pagar com "${busca}"` : "nenhuma conta a pagar lançada",
    em_atraso: atrasadas.slice(0, 40).map(aberta), a_vencer: aVencer.slice(0, 60).map(aberta), todo_mes: mensais.map(fixa), onde_ver: ONDE_CONTAS };
}

/**
 * Dinheiro que a empresa JA TEM (banco ou em especie), numa data: e o saldo da conta, nao uma receita.
 * Acha a conta pelo nome; sem nome, pelo tipo (so quando ha uma); nao achando, cria.
 */
export async function atualizarSaldo(a, chamar) {
  const emEspecie = /especie|dinheiro|caixa/.test(plano(a.onde)), valor = Number(numeroDigitado(a.valor)), data = String(a.data ?? "").trim() || hojeSP();
  if (!Number.isFinite(valor)) throw new Error(`valor inválido: ${a.valor}. Use, por exemplo, 8200.00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error("data inválida: use AAAA-MM-DD");
  const { contas } = await chamar("GET", "caixa/contas"), ativas = contas.filter((k) => k.ativa), nome = plano(a.conta);
  const achadas = nome ? ativas.filter((k) => plano(k.nome).includes(nome)) : ativas.filter((k) => (k.tipo === "caixa") === emEspecie);
  if (achadas.length > 1) return { ok: false, pergunta: "Em qual conta?", opcoes: achadas.map((k) => k.nome) };
  const saldo = { saldo_inicial: Math.round(valor * 100) / 100, saldo_inicial_em: data };
  if (achadas.length) await chamar("POST", `caixa/contas/${achadas[0].id}`, saldo);
  else await chamar("POST", "caixa/contas", { nome: String(a.conta ?? "").trim() || (emEspecie ? "Dinheiro em espécie" : "Conta no banco"), tipo: emEspecie ? "caixa" : "corrente", ...saldo });
  const depois = (await chamar("GET", "caixa/contas")).contas.filter((k) => k.ativa && k.saldo_hoje !== null);
  return { ok: true, saldo_da_empresa: brl(depois.reduce((t, k) => t + Number(k.saldo_hoje), 0)), contas: depois.map((k) => ({ conta: k.nome, saldo: brl(k.saldo_hoje) })), onde_ver: "Início → Saldo em conta" };
}

/** Conta de uma vez so. Mesmo valor no mesmo dia, com qualquer descricao, pergunta antes de gravar. */
export async function criarContaAPagar(a, chamar) {
  const descricao = String(a.descricao ?? "").trim(), valor = valorDaConta(a.valor), vencimento = String(a.vencimento ?? "").trim(), fornecedor = String(a.fornecedor ?? "").trim() || descricao;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) throw new Error("vencimento inválido: use AAAA-MM-DD");
  const { contas } = await chamar("GET", "fluxo/contas-pagar?estado=aberta");
  const igual = contas.find((c) => c.vencimento === vencimento && Math.abs(Number(c.valor) - valor) < 0.01);
  if (igual && a.repetir !== true) return { ok: false, ja_existe: aberta(igual), motivo: "já existe conta com o mesmo valor no mesmo dia", como_seguir: PERGUNTE };
  const r = await chamar("POST", "fluxo/contas-pagar", soPreenchidos({ descricao, fornecedor, categoria: a.categoria || "outro", vencimento, valor: valor.toFixed(2), fornecedor_id: a.fornecedor_id }));
  return { ok: true, id: r.id, ...(r.repetido ? { ja_existia: true } : {}), descricao, vencimento: dataBR(vencimento), valor, repete: false, onde_ver: ONDE_CONTAS.a_pagar };
}

/** Despesa que se repete: vira conta a pagar todo mes. Igual ja lancada nao duplica: diz qual e. */
export async function criarContaRecorrente(a, chamar, { hoje = hojeSP() } = {}) {
  const descricao = String(a.descricao ?? "").trim(), valor = valorDaConta(a.valor), dia = diaDoVencimento(a.dia_vencimento), tipo = plano(a.tipo).replace(/ /g, "_");
  if (tipo && !TIPOS_DESPESA[tipo]) throw new Error(`tipo inválido: use ${Object.keys(TIPOS_DESPESA).join(", ")}`);
  const antes = (await chamar("GET", "caixa/recorrentes")).recorrentes, igual = antes.find((r) => r.ativa && plano(r.descricao) === plano(descricao));
  if (igual) return { ok: false, ja_existe: fixa(igual), como_seguir: Number(igual.valor) === valor && Number(igual.dia_vencimento) === dia ? "já está lançada igual: não precisa fazer nada" : "para mudar valor ou dia, use atualizar_conta_recorrente com o id" };
  // sem mes de inicio: este mes, se o dia ainda nao passou; senao, o proximo (nada nasce vencido)
  const ultimo = new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 0)).getUTCDate(), passou = Math.min(dia, ultimo) < Number(hoje.slice(8, 10));
  const inicio = a.inicio ? mesDe(a.inicio) : passou ? new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 1)).toISOString().slice(0, 10) : `${hoje.slice(0, 7)}-01`;
  const r = await chamar("POST", "caixa/recorrentes", soPreenchidos({ descricao, fornecedor: a.fornecedor, plano_conta: TIPOS_DESPESA[tipo] ?? "4.9", valor, dia_vencimento: dia, inicio, parcelas: a.parcelas ? Number(a.parcelas) : null }));
  const nova = (await chamar("GET", "caixa/recorrentes")).recorrentes.find((x) => x.id === r.id);
  return { ok: true, ...fixa(nova ?? { id: r.id, descricao, valor, dia_vencimento: dia, plano_conta: TIPOS_DESPESA[tipo] ?? "4.9", ativa: true }), onde_ver: ONDE_CONTAS };
}
/** Muda valor, dia ou nome (vale para as proximas ainda nao pagas) ou encerra. */
export async function atualizarContaRecorrente(a, chamar) {
  const l = (await chamar("GET", "caixa/recorrentes")).recorrentes, qual = String(a.id ?? "").trim();
  const achadas = UUID_RE.test(qual) ? l.filter((r) => r.id === qual) : l.filter((r) => r.ativa && plano(r.descricao).includes(plano(qual)));
  if (achadas.length !== 1) return { ok: false, pergunta: achadas.length ? "Qual destas despesas?" : `Não achei despesa mensal com "${qual}".`, opcoes: (achadas.length ? achadas : l.filter((r) => r.ativa)).map(fixa) };
  const r = achadas[0];
  const mudou = soPreenchidos({ descricao: a.descricao, fornecedor: a.fornecedor, valor: a.valor ? valorDaConta(a.valor) : null, dia_vencimento: a.dia_vencimento ? diaDoVencimento(a.dia_vencimento) : null, parcelas: a.parcelas ? Number(a.parcelas) : null, plano_conta: a.tipo ? TIPOS_DESPESA[plano(a.tipo).replace(/ /g, "_")] : null, ativa: a.encerrar === true ? false : a.encerrar === false ? true : null });
  if (!Object.keys(mudou).length) throw new Error("diga o que muda: valor, dia_vencimento, descricao, fornecedor, tipo, parcelas ou encerrar=true");
  await chamar("POST", `caixa/recorrentes/${r.id}`, mudou);
  const nova = (await chamar("GET", "caixa/recorrentes")).recorrentes.find((x) => x.id === r.id);
  return { ok: true, antes: { valor: Number(r.valor), quando: textoDoDia(r.dia_vencimento) }, agora: fixa(nova ?? { ...r, ...mudou }), vale_para: a.encerrar === true ? "as contas futuras em aberto foram canceladas; as pagas ficam como estão" : "as próximas contas ainda não pagas", onde_ver: ONDE_CONTAS };
}

/** Exclui a despesa mensal que nunca foi paga. O motivo e quem excluiu ficam no historico; com pagamento, o banco recusa. */
export async function excluirContaRecorrente({ id, motivo }, chamar) {
  const l = (await chamar("GET", "caixa/recorrentes")).recorrentes, qual = String(id ?? "").trim();
  const achadas = UUID_RE.test(qual) ? l.filter((r) => r.id === qual) : l.filter((r) => plano(r.descricao).includes(plano(qual)));
  if (achadas.length !== 1) return { ok: false, pergunta: achadas.length ? "Qual destas despesas?" : `Não achei despesa mensal com "${qual}".`, opcoes: (achadas.length ? achadas : l).map(fixa) };
  const r = await chamar("POST", `caixa/recorrentes/${achadas[0].id}/excluir`, { motivo });
  return { ok: true, excluida: achadas[0].descricao, contas_em_aberto_canceladas: r.contas_canceladas, registro: "motivo, data e quem excluiu ficaram no histórico", onde_ver: ONDE_CONTAS.fixas };
}

const PERGUNTE = "NADA foi gravado. Mostre ao dono o que já existe e pergunte se este é outro. Só se ele disser que é outro, chame de novo com repetir=true";
/** Despesa ou receita avulsa, sem orcamento. Quem confere se ja existe e o banco (lancamento_avulso_conferido): uma vez ou em parcelas, em aberto ou ja paga/recebida. */
export async function lancarAvulso(a, chamar, { hoje = hojeSP() } = {}) {
  if (plano(a.natureza).startsWith("receita") && /saldo (da|em) conta|inicializacao de caixa|saldo inicial|em especie/.test(plano(a.descricao)))
    return { ok: false, como_seguir: "isto é dinheiro que a empresa já tem, não uma receita: use veos_atualizar_saldo" };
  const natureza = plano(a.natureza), receita = natureza === "receita", tipos = TIPOS_AVULSO[natureza], tipo = plano(a.tipo).replace(/ /g, "_");
  if (!tipos) throw new Error("natureza: despesa ou receita");
  if (tipo && !tipos[tipo]) throw new Error(`tipo de ${natureza}: use ${Object.keys(tipos).join(", ")}`);
  if (!a.valor && !a.total) throw new Error("diga o valor de cada parcela (valor) ou o total (total)");
  const descricao = String(a.descricao ?? "").trim(), pessoa = String(a.pessoa ?? "").trim() || descricao;
  const linhas = montarParcelas({ valor: a.valor, total: a.total, vencimento: a.vencimento, vezes: a.vezes, cada: a.cada, jaBaixado: a.ja_pago_ou_recebido === true, hoje });
  let cliente_id = null;
  if (receita && a.pessoa) {
    const { clientes } = await chamar("GET", `comercial/clientes?busca=${encodeURIComponent(pessoa)}`).catch(() => ({ clientes: [] })), iguais = (clientes ?? []).filter((c) => plano(c.nome) === plano(pessoa));
    if (iguais.length === 1) cliente_id = iguais[0].id;
  }
  const venda = String(a.venda ?? "").trim().toUpperCase() || null;
  if (venda && !receita) throw new Error("venda: só para receita");
  const r = await chamar("POST", "fluxo/avulsos", soPreenchidos({ perguntar: true, repetir: a.repetir === true || null, natureza, descricao, pessoa, cliente_id, plano_conta: tipos[tipo || "outro"], centro_custo: a.centro_custo, observacao: a.observacao, linhas }));
  if (r.ja_existe) {
    const j = r.ja_existe, mesmo = j.motivo === "mesmo_cliente";
    return { ok: false, ja_existe: mesmo ? { cliente: j.quem, parcelas_em_aberto: j.quantas, total: Number(j.total), de: dataBR(j.primeiro), ate: dataBR(j.ultimo) } : { id: j.id, de_quem: j.quem, descricao: j.descricao, vencimento: dataBR(j.vencimento), valor: Number(j.valor), situacao: j.estado },
      motivo: mesmo ? "este cliente já tem recebimento em aberto" : "já existe lançamento com o mesmo valor no mesmo dia", como_seguir: PERGUNTE };
  }
  let ligado = null;
  if (venda) {
    const { contas } = await chamar("GET", "fluxo/contas-receber?estado=vivas"), minha = contas.filter((c) => c.descricao.startsWith(descricao) && c.vencimento === linhas[0].vencimento && Math.abs(Number(c.valor) - Number(linhas[0].valor)) < 0.01 && !c.venda_numero);
    ligado = minha.length === 1 ? await chamar("POST", `fluxo/contas-receber/${minha[0].id}/ligar`, { venda }).then(() => venda, (e) => `não liguei à venda ${venda}: ${e.message}. O lançamento foi gravado; use veos_ligar_recebimento`) : `lançado, mas falta ligar à venda ${venda} com veos_ligar_recebimento`;
  }
  return soPreenchidos({ ok: true, ja_existia: r.repetido || null, venda: ligado, natureza, descricao, pessoa, parcelas: linhas.map((l) => ({ vencimento: dataBR(l.vencimento), valor: Number(l.valor), situacao: l.baixa_em ? (receita ? "recebida" : "paga") : "em aberto" })), total: brl(linhas.reduce((t, l) => t + Number(l.valor), 0)),
    centro_de_custo: a.centro_custo, entra_em: "previsão de caixa e fechamento do mês (não conta como venda)", onde_ver: receita ? ONDE_CONTAS.a_receber : ONDE_CONTAS.a_pagar });
}

/** Receitas avulsas em aberto (o que e de pedido fica em veos_pedidos). */
export async function contasAReceber({ busca } = {}, chamar, { hoje = hojeSP() } = {}) {
  const { contas } = await chamar("GET", "fluxo/contas-receber?estado=aberta"), b = plano(busca), l = contas.filter((c) => !b || plano(`${c.cliente_nome} ${c.descricao}`).includes(b)), soma = (x) => brl(x.reduce((t, c) => t + Number(c.valor), 0));
  const linha = (c) => soPreenchidos({ id: c.id, cliente: c.cliente_nome, descricao: c.descricao, vencimento: dataBR(c.vencimento), valor: Number(c.valor), centro_de_custo: c.centro_custo, venda: c.venda_numero }), atrasadas = l.filter((c) => c.vencimento < hoje);
  return { resumo: l.length ? `${l.length} a receber (${soma(l)})${atrasadas.length ? `, ${atrasadas.length} em atraso (${soma(atrasadas)})` : ""}` : "nenhuma receita avulsa em aberto", em_atraso: atrasadas.map(linha), a_vencer: l.filter((c) => c.vencimento >= hoje).slice(0, 80).map(linha), observacao: "parcelas de pedido ficam em veos_pedidos", onde_ver: ONDE_CONTAS.a_receber };
}

/** Liga (ou desliga) um recebimento avulso, com todas as parcelas, a venda de onde o dinheiro vem: o painel deixa de contar duas vezes. */
export async function ligarRecebimento({ recebimento, venda, desligar }, chamar) {
  const t = String(recebimento ?? "").trim(), numero = String(venda ?? "").trim().toUpperCase();
  if (desligar !== true && !numero) throw new Error("diga o número da venda (EST-000000 ou ORV-00000)");
  const { contas } = await chamar("GET", "fluxo/contas-receber?estado=vivas"), grupos = new Map();
  for (const c of contas.filter((x) => (UUID_RE.test(t) ? x.id === t : plano(`${x.cliente_nome} ${x.descricao}`).includes(plano(t))))) grupos.set(c.grupo, [...(grupos.get(c.grupo) ?? []), c]);
  const limpo = (l) => soPreenchidos({ id: l[0].id, cliente: l[0].cliente_nome, descricao: l[0].descricao, parcelas: l.length, valor_da_parcela: Number(l[0].valor), venda: l.find((c) => c.venda_numero)?.venda_numero }), achados = [...grupos.values()];
  if (achados.length !== 1) return { ok: false, pergunta: achados.length ? "Qual destes recebimentos?" : `Não achei recebimento com "${t}".`, opcoes: achados.slice(0, 12).map(limpo) };
  const r = await chamar("POST", `fluxo/contas-receber/${achados[0][0].id}/ligar`, { venda: desligar === true ? null : numero });
  return { ok: true, recebimento: { ...limpo(achados[0]), venda: r.venda ?? "nenhuma" }, observacao: r.venda ? "o painel usa estas parcelas para o que falta receber desta venda e não soma de novo" : "desligado da venda", onde_ver: ONDE_CONTAS.a_receber };
}

/** Cancela o orcamento pelo numero (ou id). Numero de versao antiga vale para a versao que esta valendo. */
export async function cancelarOrcamento({ orcamento, motivo }, chamar) {
  const t = String(orcamento ?? "").trim(), limpo = (o) => ({ id: o.id, numero: o.numero, cliente: o.cliente_nome, valor: Number(o.valor_total), situacao: o.estado });
  let id = UUID_RE.test(t) ? t : null, nome = t;
  if (!id) {
    const { orcamentos } = await chamar("GET", `comercial/orcamentos?estado=todas&busca=${encodeURIComponent(t)}`), numero = orcamentos.filter((o) => plano(o.numero) === plano(t));
    const vivos = numero.length ? numero : orcamentos.filter((o) => !["substituido", "cancelado", "aceito"].includes(o.estado));
    if (vivos.length !== 1) return { ok: false, pergunta: vivos.length ? "Qual destes orçamentos?" : `Não achei orçamento com "${t}".`, opcoes: vivos.slice(0, 10).map(limpo) };
    if (vivos[0].estado === "cancelado") return { ok: true, ja_estava_cancelado: true, ...limpo(vivos[0]) };
    id = vivos[0].id; nome = `${vivos[0].numero} · ${vivos[0].cliente_nome}`;
  }
  const r = await chamar("POST", `comercial/orcamentos/${id}/situacao`, { estado: "cancelado", motivo });
  return { ok: true, cancelado: nome, id: r.id, observacao: "saiu das vendas e da negociação; o motivo ficou no histórico e dá para reabrir na ficha", onde_ver: "Vender → Orçamentos" };
}

/** O que foi perguntado a IA do painel e o que ela respondeu e fez. Do mais novo para o mais antigo. */
export async function conversasDiretores({ setor, dia, dias, busca, limite } = {}, chamar, { hoje = hojeSP() } = {}) {
  const { perguntas } = await chamar("GET", `diretores/perguntas?estado=respondida${setor ? `&setor=${encodeURIComponent(setor)}` : ""}&limite=200`);
  const local = (em) => new Date(Date.parse(em) - 3 * 3_600_000).toISOString(), b = plano(busca).split(" ").filter((p) => p.length > 2);
  const desde = Number(dias) > 0 ? new Date(Date.parse(`${hoje}T12:00:00Z`) - (Number(dias) - 1) * 86_400_000).toISOString().slice(0, 10) : null;
  const max = Math.min(40, Math.max(1, Number(limite) || 12)), curto = Math.max(400, Math.floor(24_000 / max));
  const l = perguntas.filter((p) => {
    const quando = local(p.criada_em).slice(0, 10), texto = plano(`${p.pergunta} ${(p.respostas ?? []).map((r) => r.resposta).join(" ")}`);
    return (!dia || quando === dia) && (!desde || quando >= desde) && b.every((x) => texto.includes(x));
  });
  return { achadas: l.length, conversas: l.slice(0, max).map((p) => {
    const r = p.respostas?.[p.respostas.length - 1], x = p.execucoes?.[p.execucoes.length - 1], h = local(p.criada_em);
    return soPreenchidos({ quando: `${dataBR(h)} ${h.slice(11, 16)}`, setor: p.setor_id, quem: p.autor_nome, pergunta: String(p.pergunta).slice(0, 1500), resposta: r ? String(r.resposta).slice(0, curto) : "sem resposta", ferramentas_usadas: x?.passos?.length ? x.passos.map((s) => `${s.ferramenta}${s.ok === false ? " (falhou)" : ""}`) : null, modelo: x?.modelo, conversa_id: p.conversa_id ?? p.id });
  }), ...(l.length > max ? { ha_mais: `mostrando ${max} de ${l.length}: use busca, dia ou limite` } : {}) };
}

/** A caixa dos e-mails dos clientes: por endereco, com o codigo de verificacao em destaque. */
export async function emailsDosClientes({ busca, dias } = {}, chamar) {
  const p = new URLSearchParams(soPreenchidos({ busca, dias: dias ? String(dias) : "" })).toString();
  const d = await chamar("GET", `email/contas${p ? `?${p}` : ""}`), hora = (em) => { const h = new Date(Date.parse(em) - 3 * 3_600_000).toISOString(); return `${dataBR(h)} ${h.slice(11, 16)}`; };
  return { contas_no_veos: d.contas, periodo: `últimos ${d.dias} dias`, clientes: d.caixas.slice(0, 40).map((k) => soPreenchidos({ email_da_voice: k.endereco, cliente: k.cliente?.nome ?? "sem cadastro", cliente_id: k.cliente?.id, nao_lidos: k.nao_lidas || null,
    codigo: k.codigo ? `${k.codigo.valor}, chegou ${hora(k.codigo.em)}${k.codigo.vale ? "" : " (já deve ter vencido: peça outro)"}` : null,
    mensagens: k.mensagens.length ? k.mensagens.slice(0, 6).map((m) => soPreenchidos({ quando: hora(m.em), de: m.de, assunto: m.assunto, trecho: String(m.trecho ?? "").replace(/\s+/g, " ").slice(0, 220), thread_id: m.thread_id })) : "nenhuma no período" })),
    ...(busca && d.caixas.every((k) => !k.mensagens.length) ? { nada_chegou: true, dica: DICA_NAO_CHEGOU } : {}),
    ...(d.mais ? { ha_mais: "há mensagens mais antigas: use busca com o cliente ou mais dias" } : {}), tela: "Hoje → E-mails dos clientes", aviso: d.aviso };
}
