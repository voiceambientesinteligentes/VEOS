// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/campanha.js - nao editar a mao.
// MATERIAL DE CAMPANHA SEM CUSTOS (CMO-04; sem DOM: navegador e Edge Function). Peca que sai para arquiteto ou cliente
// nunca mostra custo interno, preco de compra, margem, markup, lucro, custo de importacao ou desconto de fornecedor.
// Preco de VENDA nao e vazamento (mas citar preco em campanha e decisao do Fernando: ver o manual do CMO).
//   vazamentosDeCusto(texto) -> [{ trecho, motivo }]   (vazio = pode seguir para a revisao do Fernando)
//   avisoVazamento(lista)    -> frase curta para a tela e para o erro do servidor ("" quando nao ha nada)
// Usado em: preparar e-mail de prospeccao (api/notificacoes.ts recusa) e telas de modelos (aviso).

// Termos procurados no texto sem acento e em minusculas. Especificos de proposito: "custo-beneficio",
// "sem custo para o escritorio" e "evita custo de retrabalho" continuam livres.
const REGRAS = [
  [/\bmarge(m|ns)\b/g, "margem"],
  [/\bmark[\s-]?ups?\b/g, "markup"],
  [/\blucr(o|os|atividade)\b/g, "lucro"],
  [/\bprecos? (de|do|da) (compra|custo|fabrica|fornecedor|distribuidor|importacao)\b/g, "preço de compra"],
  [/\bcustos? (unitario|medio|real|interno|fob|cif|landed|de (compra|aquisicao|importacao|fabrica)|(do|dos|da|das) (produtos?|equipamentos?|itens?|item|materia(l|is)|fornecedor(es)?|fabricante|importacao))\b/g, "custo interno"],
  [/\b(nossos?|meus?) custos?\b/g, "custo interno"],
  [/\blanded cost\b/g, "custo interno"],
  [/\bdescontos? (do|de|dos|da) (fornecedor|fornecedores|fabricante|distribuidor)\b/g, "desconto de fornecedor"],
  [/\b(pago|pagamos|pagou|paga) (ao|aos|a|para o|para a) (fornecedor|fornecedores|fabricante|distribuidor)\b/g, "valor pago ao fornecedor"],
  [/\bcompr(amos|ado|ada|ados|adas) por (r\$ ?)?\d/g, "preço de compra"],
  [/\b(fob|cif)\b/g, "custo de importação (FOB/CIF)"],
];

/** Mesma posicao de cada letra, sem acento e minuscula (o trecho devolvido sai do texto original). */
function semAcento(texto) {
  let s = "";
  for (const ch of texto) {
    const n = ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    s += n.length === ch.length ? n : ch.toLowerCase().slice(0, ch.length).padEnd(ch.length, " ");
  }
  return s;
}

/** Trechos do texto que expoem custo, margem ou preco de compra. */
export function vazamentosDeCusto(texto) {
  const original = String(texto ?? "");
  if (!original.trim()) return [];
  const base = semAcento(original);
  const achados = [];
  for (const [re, motivo] of REGRAS) {
    re.lastIndex = 0;
    for (const m of base.matchAll(re)) achados.push({ inicio: m.index, trecho: original.slice(m.index, m.index + m[0].length), motivo });
  }
  return achados.sort((a, b) => a.inicio - b.inicio).map(({ trecho, motivo }) => ({ trecho, motivo }));
}

/** Frase para a tela e para o erro: o que apareceu e como reescrever. */
export function avisoVazamento(lista = []) {
  if (!lista.length) return "";
  const trechos = [...new Set(lista.map((x) => `"${x.trecho}"`))].slice(0, 5).join(", ");
  return `O texto fala de custo interno (${trechos}). Material para arquiteto ou cliente não mostra custo, margem nem preço de compra: reescreva falando de benefício, prazo e processo.`;
}
