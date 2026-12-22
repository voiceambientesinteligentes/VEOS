// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/catalogo_unico.js - nao editar a mao.
// CATALOGO UNICO (COO-04, BIB-0077): o catalogo do VEOS passa a ter todos os itens do Zoho Books, sem duplicar.
// O espelho books/items continua intacto (somente leitura); cada item do Zoho fica ligado a UM produto do VEOS (produtos.zoho_item_id).
// Sem DOM: usado pela API (previa e importacao) e pela tela. Custo e preco de venda NAO sao copiados (alcada propria,
// mesma regra da fila de pendencias): os valores do Zoho ficam anotados na observacao do produto.
//   planoMesclagem({ itens, produtos, vinculos }) -> { ligados, ligar, a_revisar, parecidos, novos, resumo }

/** Nome comparavel: minusculas, sem acento, sem pontuacao e espacos repetidos. */
export function normalizarNome(v) {
  return String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
const brl = (v) => `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const limpo = (v, max) => { const s = String(v ?? "").trim().replace(/\s+/g, " "); return s ? s.slice(0, max) : null; };

/** Campos do produto do VEOS a partir do item do espelho do Zoho (custo e preco so na observacao). */
export function produtoDoItemZoho(item) {
  const d = item?.dados ?? {};
  const nome = limpo(d.name ?? item?.nome, 200);
  const servico = ["service", "digital_service"].includes(String(d.product_type ?? "")) || String(d.item_type ?? "") === "service";
  const custo = num(d.purchase_rate), venda = num(d.rate);
  const nota = [custo ? `custo ${brl(custo)}` : null, venda ? `venda ${brl(venda)}` : null].filter(Boolean).join(", ");
  return {
    zoho_item_id: String(item?.zoho_id ?? d.item_id ?? ""),
    nome,
    marca: limpo(d.brand ?? d.manufacturer, 120),
    modelo: limpo(d.sku, 120),
    unidade: limpo(d.unit, 20) ?? "un",
    tipo: servico ? "servico" : "produto",
    descricao: limpo(d.description, 5000),
    situacao: String(d.status ?? "active") === "inactive" ? "inativo" : "ativo",
    observacao: `Trazido do Zoho Books (item ${item?.zoho_id ?? d.item_id})${nota ? `. No Zoho: ${nota} (custo e preço de venda do VEOS seguem a alçada própria)` : ""}.`,
  };
}

/**
 * Plano da mesclagem. itens = espelho books/items ({zoho_id, nome, dados, excluido}); produtos = catalogo ({id, codigo, nome, modelo,
 * zoho_item_id, situacao}); vinculos = produto_vinculos_zoho ({produto_id, zoho_item_id, situacao}).
 *  - ligados: item ja ligado a um produto (produtos.zoho_item_id)
 *  - ligar: vinculo CONFIRMADO cujo produto ainda nao guarda o item (so o 1o item confirmado de cada produto)
 *  - a_revisar: item com vinculo a revisar (decisao humana em Catalogo -> Revisar duplicados)
 *  - parecidos: item sem vinculo com o MESMO nome (ou o mesmo SKU = modelo) de um produto: vira vinculo a revisar, nao produto novo
 *  - novos: o resto: vira produto novo do VEOS
 */
export function planoMesclagem({ itens = [], produtos = [], vinculos = [] } = {}) {
  const vivos = itens.filter((i) => !i.excluido);
  const doCatalogo = produtos.filter((p) => p.situacao !== "excluido");
  const ligadoA = new Map(doCatalogo.filter((p) => p.zoho_item_id).map((p) => [String(p.zoho_item_id), p]));
  const confirmados = vinculos.filter((v) => v.situacao === "confirmado");
  const pendentes = new Set(vinculos.filter((v) => v.situacao === "a_revisar").map((v) => String(v.zoho_item_id)));
  const porProduto = new Map(doCatalogo.map((p) => [p.id, p]));
  // vinculo confirmado -> guardar o item no produto (1o de cada produto; item que ja e de outro produto fica so como vinculo)
  const ligar = [];
  const usados = new Set(ligadoA.keys());
  const produtosComItem = new Set(doCatalogo.filter((p) => p.zoho_item_id).map((p) => p.id));
  for (const v of confirmados) {
    const p = porProduto.get(v.produto_id);
    if (!p || produtosComItem.has(p.id) || usados.has(String(v.zoho_item_id))) continue;
    ligar.push({ produto_id: p.id, codigo: p.codigo, zoho_item_id: String(v.zoho_item_id) });
    produtosComItem.add(p.id);
    usados.add(String(v.zoho_item_id));
  }
  const comConfirmado = new Set(confirmados.map((v) => String(v.zoho_item_id)));
  const porNome = new Map(doCatalogo.map((p) => [normalizarNome(p.nome), p]));
  const porModelo = new Map(doCatalogo.filter((p) => normalizarNome(p.modelo).length >= 4).map((p) => [normalizarNome(p.modelo), p]));
  const ligados = [], a_revisar = [], parecidos = [], novos = [];
  const novoPorNome = new Map(); // repetidos dentro do proprio Zoho: o 1o vira produto, os outros ficam como vinculo a revisar dele
  for (const i of vivos) {
    const id = String(i.zoho_id);
    if (ligadoA.has(id)) { ligados.push({ zoho_item_id: id, produto: ligadoA.get(id).codigo }); continue; }
    if (usados.has(id) || comConfirmado.has(id)) { ligados.push({ zoho_item_id: id, produto: null }); continue; }
    if (pendentes.has(id)) { a_revisar.push({ zoho_item_id: id, nome: i.nome }); continue; }
    const p = produtoDoItemZoho(i);
    if (!p.nome || p.nome.length < 2) continue;
    const igual = porNome.get(normalizarNome(p.nome)) ?? (p.modelo && normalizarNome(p.modelo).length >= 4 ? porModelo.get(normalizarNome(p.modelo)) : null);
    if (igual) { parecidos.push({ zoho_item_id: id, nome: p.nome, produto_id: igual.id, codigo: igual.codigo, evidencia: porNome.has(normalizarNome(p.nome)) ? "mesmo nome no Zoho e no VEOS" : "mesmo SKU/modelo no Zoho e no VEOS" }); continue; }
    const chave = normalizarNome(p.nome);
    const primeiro = novoPorNome.get(chave);
    if (primeiro) { (primeiro.repetidos ??= []).push(id); continue; }
    novoPorNome.set(chave, p);
    novos.push(p);
  }
  const repetidos = novos.reduce((s, n) => s + (n.repetidos?.length ?? 0), 0);
  return {
    ligados, ligar, a_revisar, parecidos, novos,
    resumo: { itens_zoho: vivos.length, produtos_veos: doCatalogo.length, ja_ligados: ligados.length, a_ligar: ligar.length, a_revisar: a_revisar.length, parecidos: parecidos.length, novos: novos.length, repetidos_no_zoho: repetidos, pronto: ligar.length + parecidos.length + novos.length === 0 },
  };
}
