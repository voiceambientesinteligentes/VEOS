// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/compras.js - nao editar a mao.
// Calculos da compra (sem DOM): total pelo mesmo arredondamento do banco (item a item, 2 casas)
// e divisao em parcelas que somam exatamente o total (centavos de sobra na ultima).

const centavos = (v) => Math.round(Number(v) * 100);

/** Soma de round(quantidade x custo, 2) por item, em reais (number). */
export function totalCompra(itens) {
  // inteiros: quantidade em milesimos x custo em centavos (evita 1,5 x 10,01 = 15,0149999...)
  return itens.reduce((t, i) => {
    const prod = Math.round(Number(i.quantidade || 0) * 1000) * Math.round(Number(i.custo_unit || 0) * 100);
    return t + Math.floor((prod + 500) / 1000);
  }, 0) / 100;
}

/**
 * Numero digitado no padrao brasileiro -> texto com ponto decimal (sem validar).
 * "1.234,56" -> "1234.56"; "12,5" -> "12.5"; "1.500" e "1.500.000" (milhar, sem virgula) -> "1500" e "1500000"; "12.5" -> "12.5".
 */
export function numeroDigitado(v) {
  const s = String(v ?? "").trim().replace(/R\$|\s/g, "");
  if (s.includes(",")) return s.replace(/\./g, "").replace(",", ".");
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) return s.replace(/\./g, "");
  return s;
}

/**
 * Inventario colado da planilha: uma linha por produto "codigo;quantidade;custo" (ponto e virgula ou tabulacao; cabecalho
 * opcional na 1a linha; colunas extras do modelo, como nome e marca, entre o codigo e a quantidade sao ignoradas quando o
 * cabecalho as nomeia). Codigo do VEOS em minusculas vale em maiusculas. "1.500" e milhar (1500), nunca 1,5.
 */
export function lerInventario(texto) {
  const linhas = [], erros = [];
  let colunas = null; // posicao de codigo, quantidade e custo pelo cabecalho (modelo baixado da tela)
  String(texto ?? "").split(/\r?\n/).forEach((bruta, i) => {
    const l = bruta.trim();
    if (!l) return;
    const partes = celulas(l);
    if (i === 0 && /c[oó]digo/i.test(l)) {
      const sem = partes.map((x) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase());
      const q = sem.findIndex((x) => x.startsWith("quantidade")), c = sem.findIndex((x) => x.startsWith("custo"));
      colunas = { codigo: sem.findIndex((x) => x.startsWith("codigo")), quantidade: q, custo: c };
      return;
    }
    const pega = (k, padrao) => (colunas && colunas[k] >= 0 ? partes[colunas[k]] : partes[padrao]) ?? "";
    const bruto = pega("codigo", 0);
    const codigo = /^[a-z]{2,5}-/i.test(bruto) ? bruto.toUpperCase() : bruto;
    const q = numeroDigitado(pega("quantidade", 1)), c = numeroDigitado(pega("custo", 2));
    // no modelo baixado, produto sem quantidade (ou zero) e o que nao tem no estoque: a linha fica de fora
    if (colunas && (!q || Number(q) === 0)) return;
    if (!codigo) return erros.push(`Linha ${i + 1}: falta o código.`);
    if (!/^\d+(\.\d{1,3})?$/.test(q) || Number(q) <= 0) return erros.push(`Linha ${i + 1} (${codigo}): quantidade inválida.`);
    if (c && !/^\d+(\.\d{1,2})?$/.test(c)) return erros.push(`Linha ${i + 1} (${codigo}): custo inválido.`);
    linhas.push({ codigo, quantidade: q, custo: c || null });
  });
  return { linhas, erros };
}

/** Celulas de uma linha de planilha (ponto e virgula ou tabulacao), respeitando "aspas" (com "" dentro). */
function celulas(linha) {
  const out = [];
  let atual = "", aspas = false;
  for (let k = 0; k < linha.length; k++) {
    const ch = linha[k];
    if (aspas) {
      if (ch === '"' && linha[k + 1] === '"') { atual += '"'; k++; }
      else if (ch === '"') aspas = false;
      else atual += ch;
    } else if (ch === '"' && !atual.trim()) aspas = true;
    else if (ch === ";" || ch === "\t") { out.push(atual.trim()); atual = ""; }
    else atual += ch;
  }
  out.push(atual.trim());
  return out;
}

/** Colunas do modelo de planilha do inventario inicial (as que lerInventario entende pelo cabecalho). */
export const COLUNAS_INVENTARIO = ["codigo", "nome", "marca", "modelo", "quantidade", "custo_atual"];

/**
 * Modelo de planilha do inventario (CSV com ponto e virgula, para abrir no Excel/Sheets): uma linha por produto do catalogo com
 * o codigo PRD, nome, marca e modelo; quantidade em branco para preencher (linha sem quantidade e ignorada ao lancar) e o
 * custo do cadastro (pode ajustar; entra no custo medio). Valores com ; ou aspas vao entre aspas.
 */
export function modeloInventarioCSV(itens) {
  const cel = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const custo = (v) => (v === null || v === undefined || v === "" || !(Number(v) > 0) ? "" : Number(v).toFixed(2).replace(".", ","));
  const linhas = itens.map((i) => [i.codigo, i.nome, i.marca, i.modelo, "", custo(i.custo)].map(cel).join(";"));
  return `﻿${[COLUNAS_INVENTARIO.join(";"), ...linhas].join("\r\n")}\r\n`;
}

/** Previa legivel do inventario (ate `max` linhas): "PRD-0001 · 1.500 un · custo R$ 125,90". */
export function previaInventario(linhas, max = 15) {
  const n = (v, casas) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas[0], maximumFractionDigits: casas[1] });
  const corpo = linhas.slice(0, max).map((l) => `${l.codigo} · ${n(l.quantidade, [0, 3])} un${l.custo ? ` · custo R$ ${n(l.custo, [2, 2])}` : ""}`);
  return [...corpo, ...(linhas.length > max ? [`… e mais ${linhas.length - max} linha(s)`] : [])].join("\n");
}

/** Dia de hoje no fuso da empresa (America/Sao_Paulo), AAAA-MM-DD: recebimento e pagamento nao podem ser depois dele. */
export const hojeSP = (agora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);

/** Baixa de titulo (parcela ou conta a pagar): o valor informado e "igual", "menor" ou "maior" que o do titulo (em centavos). */
export function diferencaDaBaixa(valor, devido) {
  const a = centavos(valor), b = centavos(devido);
  return a === b ? "igual" : a < b ? "menor" : "maior";
}

/** Resposta digitada para o modo da baixa com valor diferente: P = parcial (o saldo vira novo titulo), Q = quitar. */
export function modoDaResposta(resposta, diferenca) {
  const r = String(resposta ?? "").trim().toLowerCase();
  if (diferenca === "igual") return null;
  if (/^q/.test(r)) return "quitar";
  if (/^p/.test(r) && diferenca === "menor") return "parcial"; // parcial so quando entrou menos que o titulo
  return null;
}

/** n parcelas a partir do 1o vencimento (AAAA-MM-DD), a cada `dias`; valores em texto "1234.56". */
export function dividirParcelas(total, n, primeiro, dias = 30) {
  const tc = centavos(total);
  if (!(tc > 0) || !(n >= 1)) return [];
  const base = Math.floor(tc / n);
  const d0 = new Date(`${primeiro}T12:00:00Z`);
  return Array.from({ length: n }, (_, i) => {
    const venc = new Date(d0.getTime() + i * dias * 86_400_000).toISOString().slice(0, 10);
    const c = i === n - 1 ? tc - base * (n - 1) : base;
    return { vencimento: venc, valor: (c / 100).toFixed(2) };
  });
}
