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
const limpo = (v, max) => { const s = String(v ?? "").trim().replace(/\s+/g, " "); return s ? s.slice(0, max) : null; };

// ---------------------------------------------------------------- ficha tecnica a partir do item do Zoho
// So o que o proprio item do Zoho traz (nome, SKU, descricao, NCM, unidade, fornecedor, link do anuncio): nada e inventado.
// Marca: campo do Zoho ou uma marca conhecida escrita no nome ou no SKU.
const MARCAS = ["Intelbras", "Ubiquiti", "Yamaha", "JBL", "Denon", "Marantz", "KEF", "Revel", "Lutron", "LG", "Samsung", "TCL", "Sonoff", "Tuya",
  "AVATTO", "MOES", "Zemismart", "Aubess", "YSRSAI", "Benexmart", "Molsmart", "Broadlink", "Nexans", "Formovie", "Gledopto", "Melery", "Frahm", "AAT",
  "Projetelas", "Amazon", "Alexa", "Google", "Apple", "Sony", "Bose", "Sonos", "Elgin", "ELG", "Tashibra", "Hikvision", "TP-Link", "Mercusys", "Positivo",
  "Ekaza", "Legrand", "Schneider", "Tramontina", "Philips", "Xiaomi", "Aqara", "Shelly", "Ayvolt", "Ambientege", "Trato", "Polk", "Klipsch", "Bowers",
  "Epson", "BenQ", "Optoma", "Intel", "Dahua", "Furukawa", "Nexans", "Multilaser", "Taramps", "Stetsom", "Pioneer", "Onkyo", "Wavetech", "Loud"];
const MARCA_SKU = { ALEXA: "Amazon", AMBIENTEGE: "Ambientege", AMBIENTEGE3: "Ambientege", PROJETELAS: "Projetelas", TRATO: "Trato", AAT: "AAT", NVD: "Intelbras", ELG: "ELG" };
const sem = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "");

export function marcaDoItem(d = {}) {
  const campo = limpo(d.brand ?? d.manufacturer, 120) ?? limpo(String(d.description ?? "").match(/\bmarca:?\s+([A-Za-z0-9][\w-]{1,30})/i)?.[1], 60);
  if (campo) return campo;
  const nome = sem(d.name), sku = String(d.sku ?? "");
  const tem = (m, txt) => new RegExp(`(^|[^A-Za-z])${m.replace("-", "\\-")}([^A-Za-z]|$)`, "i").test(txt);
  const entreParenteses = (nome.match(/\(([^)]+)\)/g) ?? []).join(" ");
  // fabricante entre parenteses primeiro ("TUYA (AVATTO)" = AVATTO); Tuya e a plataforma: so quando nao ha outra marca
  const noNome = MARCAS.find((m) => m !== "Tuya" && tem(m, entreParenteses)) ?? MARCAS.find((m) => m !== "Tuya" && tem(m, nome)) ?? (tem("Tuya", nome) ? "Tuya" : null);
  if (noNome) return noNome === "Alexa" ? "Amazon" : noNome;
  const prefixo = sem(sku.split(/[.\s-]/)[0]).toUpperCase();
  if (MARCA_SKU[prefixo]) return MARCA_SKU[prefixo];
  const noSku = MARCAS.find((m) => m.toUpperCase() === prefixo || (prefixo.startsWith("TV") && new RegExp(`\\.${m}\\.`, "i").test(sku)));
  return noSku ?? null;
}

/** Link e codigo do anuncio do AliExpress guardado no item (descricao de compra ou de venda), quando houver. */
export function anuncioDoItem(d = {}) {
  const texto = [d.purchase_description, d.description].filter(Boolean).join(" ");
  const url = texto.match(/https?:\/\/[^\s"']*aliexpress[^\s"']*/i)?.[0] ?? null;
  const id = url?.match(/(?:objectId=|item\/|productIds=)(\d{10,17})/)?.[1] ?? null;
  return { link: id ? `https://pt.aliexpress.com/item/${id}.html` : url, aliexpress_id: id };
}

const CATEGORIAS = [
  [/m[aã]o de obra|instala[cç][aã]o|configura[cç][aã]o|manuten[cç][aã]o|avalia[cç][aã]o|visita|projeto|estrutura[cç][aã]o|programa[cç][aã]o|treinamento|consultoria|servi[cç]o/i, "Serviços"],
  [/c[aâ]mera|gravador|dvr|nvr|cftv|sensor (magn|infra|de barreira)|sirene|central de alarme|alarme|fechadura|controle de acesso|porteiro|interfone|v[ií]deo ?porteiro/i, "Segurança e acesso"],
  [/switch|roteador|access point|\bap\b|wi-?fi|rede|poe|patch|keystone|rj45|cabo de rede|cat\.? ?[56]|gateway empresarial|unifi|firewall|nobreak|rack/i, "Rede e Wi-Fi"],
  [/caixa (de som|ac[uú]stica)|subwoofer|receiver|amplificador|soundbar|arandela|som |[aá]udio|alto-?falante|transmissor wireless/i, "Áudio"],
  [/\btv\b|smart tv|projetor|tela de proje|flap|lift|suporte.*tv|hdmi|v[ií]deo/i, "Vídeo e home theater"],
  [/cortina|persiana|trilho|motor/i, "Cortinas e persianas"],
  [/fita|led|l[aâ]mpada|lampada|spot|lumin[aá]ria|downlight|dimmer|controlador de led|fibra [oó]ptica|c[eé]u estrelado|ilumina/i, "Iluminação"],
  [/interruptor|tomada|m[oó]dulo|rel[eé]|hub|gateway|central|painel|sensor|controlador|controle|termostato|assistente de voz|alexa|zigbee|tuya|automa/i, "Automação"],
  [/fio|cabo|disjuntor|conector|fita isolante|caixa de passagem|eletroduto|plugue|fonte|bateria|espelho|suporte/i, "Infraestrutura elétrica"],
];
/** Categoria do catalogo pelo nome (servico do Zoho = Servicos). */
export function categoriaDoItem(nome, servico = false) {
  if (servico || ehServicoPeloNome(nome)) return "Serviços";
  const n = String(nome ?? "");
  return CATEGORIAS.slice(1).find(([re]) => re.test(n))?.[1] ?? "Outros";
}
/** Nome que comeca como servico ("Mao de obra...", "Instalacao de...", "Configuracao..."), mesmo cadastrado como mercadoria no Zoho. */
export function ehServicoPeloNome(nome) {
  return /^\s*(m[aã]o de obra|instala[cç][aã]o|configura[cç][aã]o|manuten[cç][aã]o|avalia[cç][aã]o|personaliza[cç][aã]o|programa[cç][aã]o|visita|treinamento|estrutura[cç][aã]o|consultoria|projeto|servi[cç]o)/i.test(String(nome ?? ""))
    || /m[aã]o de obra/i.test(String(nome ?? ""));
}
/** Valor do Zoho que vale como custo/preco: R$ 1 ou menos e marcador provisorio, nao preco (vira lacuna). */
const valorReal = (v) => { const n = num(v); return n && n > 1 ? n : null; };

const tirarLinks = (s) => String(s ?? "").replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " ").trim();

/** Ficha tecnica [{atributo, valor}] com o que o item do Zoho traz (nome, SKU, NCM, descricao "-- chave: valor", fornecedor). */
export function fichaDoItemZoho(item) {
  const d = item?.dados ?? {};
  const nome = String(d.name ?? item?.nome ?? "");
  const n = sem(nome);
  const desc = String(d.description ?? "");
  const ficha = [];
  const por = (atributo, valor) => { const v = limpo(valor, 200); if (v && !ficha.some((x) => x.atributo === atributo)) ficha.push({ atributo, valor: v }); };
  por("Marca", marcaDoItem(d));
  por("SKU / modelo", d.sku);
  const ncm = (desc + " " + (d.purchase_description ?? "")).match(/NCM:?\s*(\d{4}\.?\d{2}\.?\d{2})/i)?.[1];
  por("NCM", ncm?.replace(/\D/g, ""));
  por("Unidade", d.unit);
  const protocolos = [/zigbee/i.test(n) && "Zigbee", /wi-?fi|wifi/i.test(n) && "Wi-Fi", /bluetooth/i.test(n) && "Bluetooth", /matter/i.test(n) && "Matter",
    /rf ?433|\brf\b/i.test(n) && "RF 433 MHz", /infravermelho|\bir\b/i.test(n) && "Infravermelho (IR)", /\bpoe\b/i.test(n) && "PoE", /sem fio/i.test(n) && !/wi-?fi|zigbee/i.test(n) && "Sem fio"].filter(Boolean);
  por("Comunicação", protocolos.join(", "));
  const canais = n.match(/(?<![\d.])(\d+(?:\s*,\s*\d+)*(?:\s*e\s*\d+)?)\s*(canais|canal|ch\b|teclas?|bot[oõ]es|zonas?)/i);
  if (canais) por(/tecla/i.test(canais[2]) ? "Teclas" : "Canais", canais[1].replace(/\s+/g, " "));
  por("Corrente", n.match(/(\d+(?:[.,]\d+)?)\s?A\b/)?.[1] && `${n.match(/(\d+(?:[.,]\d+)?)\s?A\b/)[1]} A`);
  por("Potência", n.match(/(\d+(?:[.,]\d+)?)\s?W\b(?:\s*RMS)?/i)?.[0]);
  por("Tensão", n.match(/(\d+(?:[.,]\d+)?)\s?V\b/i)?.[0]);
  const tela = n.match(/(\d+(?:[.,]\d+)?)\s?(?:"|”|''|polegadas)/i)?.[1];
  por("Tamanho", tela && `${tela}"`);
  por("Resolução", n.match(/\b(8K|4K|UHD|Full HD|1080P|720P)\b/i)?.[0]?.toUpperCase());
  por("Cor", n.match(/\b(branc[oa]|pret[oa]|cinza|prata|dourad[oa]|marfim|azul|vermelh[oa]|verde|amarel[oa])\b/i)?.[0]?.toLowerCase());
  por("Cores da luz", n.match(/\b(RGBCCT|RGBCW|RGBW|RGBIC|RGB|CCT)\b/i)?.[0]?.toUpperCase());
  por("Comprimento", n.match(/(\d+(?:[.,]\d+)?)\s?(m|mt|metros)\b/i) && `${n.match(/(\d+(?:[.,]\d+)?)\s?(m|mt|metros)\b/i)[1]} m`);
  // descricao no formato "-- Chave: valor -- Chave: valor"
  for (const parte of desc.split(/\s*--\s*|\n+/)) {
    const m = parte.match(/^\s*([A-Za-zÀ-ú][A-Za-zÀ-ú ./()]{1,40}?)\s*:\s*(.{1,160})$/);
    if (m && !/^(https?|ncm)$/i.test(m[1].trim())) por(m[1].trim().replace(/^./, (c) => c.toUpperCase()), m[2].trim());
  }
  por("Fornecedor", d.vendor_name);
  const { link } = anuncioDoItem(d);
  por("Anúncio de origem", link);
  return ficha;
}

/** Campos do produto do VEOS a partir do item do espelho do Zoho, com ficha tecnica, categoria, custo e preco do Zoho. */
export function produtoDoItemZoho(item) {
  const d = item?.dados ?? {};
  const nome = limpo(d.name ?? item?.nome, 200);
  const servico = ["service", "digital_service"].includes(String(d.product_type ?? "")) || String(d.item_type ?? "") === "service" || ehServicoPeloNome(nome);
  const custo = valorReal(d.purchase_rate), venda = valorReal(d.rate);
  const { link, aliexpress_id } = anuncioDoItem(d);
  const descricao = limpo(tirarLinks(String(d.description ?? "").replace(/NCM:?\s*\d{4}\.?\d{2}\.?\d{2}/gi, "")), 5000);
  const compra = limpo(tirarLinks(d.purchase_description), 2000);
  const ficha = fichaDoItemZoho(item);
  const dataZoho = String(d.last_modified_time ?? d.created_time ?? "").slice(0, 10) || null;
  return {
    zoho_item_id: String(item?.zoho_id ?? d.item_id ?? ""),
    nome,
    marca: marcaDoItem(d),
    modelo: limpo(d.sku, 120),
    unidade: limpo(d.unit, 20) ?? "un",
    tipo: servico ? "servico" : "produto",
    categoria: categoriaDoItem(nome, servico),
    descricao,
    situacao: String(d.status ?? "active") === "inactive" ? "inativo" : "ativo",
    custo, venda, data_zoho: dataZoho,
    tem_foto: Boolean(d.image_name),
    fonte: {
      fornecedor: limpo(d.vendor_name, 200) ?? "Zoho Books",
      nome_fornecedor: nome,
      ficha,
      ficha_texto: ficha.map((a) => `${a.atributo}: ${a.valor}`).join("\n"),
      fonte_ficha: "Cadastro do item no Zoho Books (nome, SKU, NCM, descrição e fornecedor)",
      descricao: [descricao, compra && compra !== descricao ? `Compra: ${compra}` : null].filter(Boolean).join("\n\n") || null,
      link, aliexpress_id,
      ultimo_preco: custo,
    },
    observacao: `Trazido do Zoho Books (item ${item?.zoho_id ?? d.item_id})${custo || venda ? `. Custo e preço de venda vieram do Zoho${dataZoho ? ` (atualizado lá em ${dataZoho.split("-").reverse().join("/")})` : ""}` : ""}.`,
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
    // mesmo nome no proprio Zoho = mesmo produto, salvo quando os dois tem SKU e os SKUs sao diferentes (outro modelo)
    const chave = normalizarNome(p.nome);
    const sku = String(p.modelo ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const lista = novoPorNome.get(chave) ?? [];
    const primeiro = lista.find((x) => { const s = String(x.modelo ?? "").toLowerCase().replace(/[^a-z0-9]/g, ""); return !s || !sku || s === sku; });
    if (primeiro) { (primeiro.repetidos ??= []).push(id); continue; }
    novoPorNome.set(chave, [...lista, p]);
    novos.push(p);
  }
  const repetidos = novos.reduce((s, n) => s + (n.repetidos?.length ?? 0), 0);
  return {
    ligados, ligar, a_revisar, parecidos, novos,
    resumo: { itens_zoho: vivos.length, produtos_veos: doCatalogo.length, ja_ligados: ligados.length, a_ligar: ligar.length, a_revisar: a_revisar.length, parecidos: parecidos.length, novos: novos.length, repetidos_no_zoho: repetidos, pronto: ligar.length + parecidos.length + novos.length === 0 },
  };
}
