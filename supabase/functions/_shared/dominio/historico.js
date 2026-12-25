// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/historico.js - nao editar a mao.
// HISTORICO DE UM REGISTRO (sem DOM): transforma uma linha de historico em texto para a tela: QUEM mudou, O QUE (campo e novo
// valor) e QUANDO. `mudancas` e o que foi enviado na gravacao (titulo, estado, responsavel, prazo, valor e campos de `dados`).
// Os cadastros internos guardam o antes e o depois (dados_antes/dados_depois): ali aparece "de → para".

import { legivel } from "./texto.js";

const ROTULOS = { titulo: "título", estado: "estado", responsavel: "responsável", prazo: "prazo", valor: "valor" };
const MAX_VALOR = 40;

/** Campos que a gravacao tocou (legiveis). `rotulos` = {campo: rotulo} do tipo de registro (opcional). */
export function camposAlterados(mudancas = {}, rotulos = {}) {
  const c = mudancas ?? {};
  const base = Object.keys(c).filter((k) => k !== "dados" && k !== "estado").map((k) => ROTULOS[k] ?? k);
  const dados = c.dados && typeof c.dados === "object" ? Object.keys(c.dados).map((k) => rotulos[k] ?? k.replace(/_/g, " ")) : [];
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
  const dados = c.dados && typeof c.dados === "object" ? Object.entries(c.dados).map(([k, v]) => `${rotulos[k] ?? k.replace(/_/g, " ")} = ${valorLegivel(k, v)}`) : [];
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
    .map((k) => `${rotulos[k] ?? k.replace(/_/g, " ")}: ${valorLegivel(k, a[k])} → ${valorLegivel(k, d[k])}`);
}

const ACOES_CADASTRO = { criado: "criou", atualizado: "alterou", arquivado: "arquivou" };
/** Linha do historico de um cadastro interno (cadastros_historico). */
export function linhaHistoricoCadastro(x, rotulos = {}) {
  const quem = x.usuario ?? "sistema";
  const mud = x.acao === "atualizado" ? diferencas(x.dados_antes, x.dados_depois, rotulos) : [];
  return `${dataHora(x.em)} · ${quem} · ${ACOES_CADASTRO[x.acao] ?? x.acao}${mud.length ? ` · ${mud.slice(0, 6).join("; ")}${mud.length > 6 ? `; +${mud.length - 6}` : ""}` : x.acao === "atualizado" ? " · sem mudança nos campos" : ""}${x.nota ? ` · ${x.nota}` : ""}`;
}
