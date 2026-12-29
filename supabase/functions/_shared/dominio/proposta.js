// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/proposta.js - nao editar a mao.
// Proposta comercial a partir do orcamento do Zoho Books (espelho): itens agrupados pelas secoes
// do proprio orcamento (header_name), totais e textos dos rascunhos de envio. Nada de custo de
// compra ou margem entra aqui: e o documento que vai para o cliente.

const n = (v) => Number(v ?? 0);

export function agruparItens(linhas = []) {
  const ordem = [...linhas].sort((a, b) => n(a.item_order) - n(b.item_order));
  const secoes = [];
  for (const [i, l] of ordem.entries()) {
    const nome = (l.header_name ?? "").trim() || "Itens";
    let s = secoes.find((x) => x.secao === nome);
    if (!s) secoes.push((s = { secao: nome, itens: [], subtotal: 0 }));
    s.itens.push({ numero: i + 1, nome: l.name || "Item", descricao: (l.description ?? "").trim(), quantidade: n(l.quantity), unidade: l.unit || "", unitario: n(l.rate), desconto: n(l.discount_amount), total: n(l.item_total) });
    s.subtotal = Math.round((s.subtotal + n(l.item_total)) * 100) / 100;
  }
  return secoes;
}

export function totaisProposta(est) {
  return { subtotal: n(est.sub_total), desconto: n(est.discount_total), impostos: n(est.tax_total), ajuste: n(est.adjustment), total: n(est.total) };
}

/** Itens do orcamento proprio do VEOS (CSO-04) no mesmo formato de linha do Zoho Books, para
 * reaproveitar agruparItens() sem duplicar a logica de secoes/numeracao. O tipo (produto/servico)
 * ja e conhecido por item (nao precisa adivinhar como no orcamento do Zoho). */
export function linhasDoOrcamentoVeos(itens = []) {
  return itens.map((i, k) => ({
    item_order: k + 1, header_name: i.secao ?? "", name: i.nome, description: i.descricao ?? "",
    quantity: n(i.quantidade), unit: i.unidade ?? "", rate: n(i.preco_unit), discount_amount: 0, item_total: Math.round(n(i.quantidade) * n(i.preco_unit) * 100) / 100,
    item_id: i.item_id ?? null, _tipo: i.tipo,
  }));
}

/** Totais do orcamento proprio: nao ha impostos/ajuste destacados (ficam no preco negociado). */
export function totaisDoOrcamentoVeos(orcamento) {
  const total = n(orcamento.valor_total), desconto = n(orcamento.desconto);
  const impostos = n(orcamento.impostos), ajuste = n(orcamento.ajuste);
  return { subtotal: Math.round((total + desconto - impostos - ajuste) * 100) / 100, desconto, impostos, ajuste, total };
}

const brl = (v) => `R$ ${n(v).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;

/** Textos dos rascunhos (o envio e humano: o VEOS so prepara). Uma ideia, um pedido: a proposta esta pronta, posso apresentar? */
export function rascunhosEnvio({ numero, cliente, total, validade, contato, planta }) {
  const ate = validade ? ` e vale até ${validade.split("-").reverse().join("/")}` : "";
  const assunto = `${cliente}, sua proposta está pronta (${numero})`.replace(/^, s/, "S");
  const corpo = `Olá, ${cliente}!\n\nSua proposta está pronta e vai em anexo, com o que entra, o valor e as etapas da obra.\n\nO investimento total é de ${brl(total)}${ate}.${planta ? `\n\nPara ver uma casa responder a uma frase, toque aqui: ${planta}` : ""}\n\nPosso te apresentar em 20 minutos, por vídeo ou pessoalmente? Qual dia fica melhor?\n\n${contato || "Equipe VOICE"}\nVOICE Ambientes Inteligentes`;
  const whatsapp = `Olá, ${cliente}! Sua proposta ${numero} está pronta: ${brl(total)}${ate}. Posso te ligar para apresentar em 20 minutos?`;
  return { assunto, corpo, whatsapp };
}

const SERVICO = /^(instala|configura|programa|m[aã]o de obra|projeto|servi[cç]o|visita|treinamento)/i;
// a ordem importa: o item entra no primeiro sistema que combinar ("video porteiro" e seguranca, nao video; "motor da cortina com central" e cortina)
const SISTEMAS = [
  ["Segurança", /c[aâ]mera|cftv|\bdvr\b|\bnvr\b|alarme|fechadura|porteiro|sensor de (abertura|presen[cç]a|movimento)|vigil[aâ]ncia/i],
  ["Cortinas e persianas", /cortina|persiana|toldo/i],
  ["Climatização", /ar[- ]condicionado|climatiza|termostato|piso aquecido|infravermelho/i],
  ["Som", /\bsom\b|caixas? ac[uú]stica|amplificador|receiver|sub-?woofer|soundbar|[aá]udio/i],
  ["TV e vídeo", /\btvs?\b|televis|projetor|hdmi|home ?theater|v[ií]deo|tela de proje/i],
  ["Rede e Wi-Fi", /wi-?fi|\brede\b|roteador|access point|\brack\b|cabeamento|patch|no-?break|switch poe|switch gerenci/i],
  ["Iluminação", /ilumina|lumin[aá]ria|l[aâ]mpada|dimm?er|interruptor|teclado|keypad|pulsador|rel[eé]s?(?=\W|$)|fita (de )?led|spot/i],
  ["Voz e central", /alexa|\becho\b|assistente de voz|central de automa|central\b|\bhub\b|zigbee|controlador/i],
];

/**
 * O que a proposta inclui, por sistema, para o cliente entender antes da tabela. So junta o que esta escrito nos itens: nao promete
 * funcao nenhuma. Produto que nao combina com nenhum sistema nao entra aqui (continua na tabela).
 */
export function sistemasDaProposta(linhas = []) {
  const achados = new Map(), juntar = (nome, l) => {
    const s = achados.get(nome) ?? { nome, ambientes: [], itens: [] }, onde = (l.header_name ?? "").trim(); achados.set(nome, s);
    if (onde && !s.ambientes.includes(onde)) s.ambientes.push(onde);
    if (l.name && !s.itens.includes(l.name)) s.itens.push(l.name);
  };
  for (const l of [...linhas].sort((a, b) => n(a.item_order) - n(b.item_order))) {
    if (l._tipo === "servico" || (!l._tipo && SERVICO.test((l.name ?? "").trim()))) { juntar("Instalação e programação", l); continue; }
    const s = SISTEMAS.find(([, re]) => re.test(l.name ?? "")) ?? SISTEMAS.find(([, re]) => re.test(l.description ?? ""));
    if (s) juntar(s[0], l);
  }
  const ordem = ["Iluminação", "Voz e central", "Cortinas e persianas", "Climatização", "Som", "TV e vídeo", "Rede e Wi-Fi", "Segurança", "Instalação e programação"];
  return [...achados.values()].sort((a, b) => ordem.indexOf(a.nome) - ordem.indexOf(b.nome));
}

/** Textos que toda proposta precisa ter e que a pessoa ajusta antes de mandar. O que as notas ou os termos ja dizem nao se repete. */
export function textosDaProposta(linhas = [], termos = "") {
  const tudo = linhas.map((l) => `${l.name ?? ""} ${l.description ?? ""}`).join(" "), soServico = linhas.length > 0 && linhas.every((l) => l._tipo === "servico" || (!l._tipo && SERVICO.test((l.name ?? "").trim())));
  const fora = [
    soServico ? "Equipamentos e materiais: esta proposta é só da mão de obra." : "Equipamentos e materiais que não estão na lista acima.",
    /eletroduto|passagem de cabo|infraestrutura el[eé]trica/i.test(tudo) ? null : "Eletrodutos, fiação elétrica e quadros até os pontos de instalação.",
    "Obra civil, gesso, pintura e marcenaria.",
    /dimm?er/i.test(tudo) ? null : "Dimerização das luzes.",
  ].filter(Boolean).join("\n");
  return {
    etapas: "Estrutura: conferimos cabos e eletrodutos no início da obra.\nInstalação: dispositivos e rede, junto com a marcenaria.\nConfiguração: cenas e comandos de voz com o nome certo, no fim da obra.\nPersonalização: ajustes à rotina de quem mora, depois da mudança.",
    garantia: /garantia/i.test(termos) ? "" : "12 meses, a contar da entrega.",
    fora: /n[aã]o (est[aá] |est[aã]o )?inclu|exclus[oõ]|n[aã]o contempla/i.test(termos) ? "" : fora,
    passos: `Você confere a proposta e tira as dúvidas com a gente.\nVocê assina o aceite e faz o pagamento da entrada.\nNós ${soServico ? "" : "compramos os equipamentos e "}marcamos a primeira etapa.`,
  };
}

/** Telefone para o link do WhatsApp: so digitos, com 55 se for numero brasileiro sem DDI. */
export function telefoneWhatsApp(tel) {
  const d = String(tel ?? "").replace(/\D/g, "");
  if (d.length < 10) return "";
  return d.length <= 11 ? `55${d}` : d;
}
