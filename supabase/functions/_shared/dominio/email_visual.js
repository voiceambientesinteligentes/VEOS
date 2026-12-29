// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/email_visual.js - nao editar a mao.
// VISUAL DOS E-MAILS da VOICE (sem DOM). Monta o HTML e a versao em TEXTO com o mesmo conteudo (filtros de spam comparam as duas).
// Usado na tela "Modelos de e-mail" e pelo servidor no envio pela Brevo (copia em supabase/functions/_shared/dominio).
// QUATRO ESTILOS (os tres ultimos escolhidos pelo Fernando em 29/12/2026, a partir de referencias do Pinterest e de fora do Brasil):
//   maquete  a campanha "O calunga azul": bonecos de maquete de pe na propria folha do e-mail; o azul e o tecnico da VOICE
//   revista  foto grande de ambiente, fundo claro, titulo com serifa, uma ideia por bloco
//   prancha  folha de projeto: planta em linha fina com os eletrodutos se desenhando em azul e carimbo no fim
//   noite    uma foto so, que passa do dia para a noite, e o texto mais curto
// Resposta, cobranca e aviso saem como CARTA: o mesmo papel da revista, sem foto. Regras: tabelas e estilo inline (o que Gmail,
// Outlook e Hotmail aceitam), largura 640, texto fora da imagem, botao que funciona sem imagem, HTML abaixo de 100 KB.

const PASTA = "https://voiceambientesinteligentes.github.io/VEOS/email/";
export const MARCA_EMAIL = Object.freeze({
  nome: "VOICE Ambientes Inteligentes",
  logo: { marfim: `${PASTA}logo-marfim.png`, branco: `${PASTA}logo-branco.png`, noite: `${PASTA}logo-noite.png`, maquete: `${PASTA}logo-maquete.png` }, // o fundo vai na imagem: no modo escuro o logotipo nao some
  site: "https://voiceambientesinteligentes.com",
  site_rotulo: "voiceambientesinteligentes.com",
  whatsapp: "554730561121",
  whatsapp_rotulo: "(47) 3056-1121",
  email: "contato@voiceambientesinteligentes.com",
  cidades: "Balneário Camboriú · Curitiba",
});

export const ESTILOS_EMAIL = Object.freeze([
  { id: "maquete", nome: "Maquete", resumo: "Campanha das duas horas: o calunga azul" },
  { id: "revista", nome: "Revista", resumo: "Foto grande e fundo claro" },
  { id: "prancha", nome: "Prancha", resumo: "Planta em linha, para falar de projeto" },
  { id: "noite", nome: "Noite", resumo: "Uma foto que anoitece e pouco texto" },
]);

// FOTOS: ambientes inventados, com a luz calculada em scripts/ambiente/ (nenhuma e a casa de um cliente; o rodape diz "imagens conceituais").
// So GIF anda em e-mail, e o Outlook do Windows mostra so o 1o quadro: por isso ele vale sozinho.
const AMBIENTES = {
  sala: { alt: "Sala com parede lisa, painel de nogueira e um único comando na parede", detalhe: "comando", fecho: "canto" },
  jantar: { alt: "Sala de jantar com mesa de pedra, três globos de luz e um único comando na parede", detalhe: "globos", fecho: "comando" },
  suite: { alt: "Suíte com cabeceira de nogueira, luz indireta e um único comando na parede", detalhe: "cabeceira", fecho: "canto" },
};
const DETALHES = { comando: "Comando de quatro teclas na parede, com o sol passando ao lado", canto: "Vaso de barro com oliveira diante do painel de nogueira", globos: "Globos de luz acesos sobre a mesa de jantar", cabeceira: "Abajur aceso ao lado da cama e o comando logo acima" };
const PLANTAS = {
  dutos: { alt: "Planta em linha fina: os eletrodutos (1) saem do rack (3) e chegam a cada comando (2), à TV, às cortinas e às luzes" },
  cenas: { alt: "Planta em linha fina com a sala (1), o jantar (2) e a suíte (3) marcados" },
  limpa: { alt: "Planta em linha fina, com os eletrodutos em azul saindo do rack para cada ambiente" },
};
// MAQUETES da campanha: o fundo da foto e o mesmo do e-mail (#e9e7e3), entao nao ha moldura. "arquivo" troca a foto parada pela animada.
const MAQUETES = {
  pinca: { a: 516, arquivo: "maquete-pinca.gif", alt: "Uma pinça coloca um boneco azul, o técnico da VOICE, no meio dos bonecos pretos de uma maquete" },
  duas: { a: 442, alt: "O técnico da VOICE, um boneco azul com a maleta, passa entre um 2 e um h do tamanho de um prédio" },
  gesso: { a: 451, alt: "Bonecos pretos seguram uma placa de gesso com fios soltos; o boneco azul aponta para ela" },
  teclas: { a: 462, alt: "Bonecos olham para uma parede cheia de interruptores; o boneco azul mostra o caminho" },
  mesa: { a: 445, alt: "A equipe sentada à mesa com o boneco azul, ao lado de uma xícara de café" },
  projeto: { a: 406, alt: "Bonecos de pé sobre uma planta; o boneco azul se abaixa e aponta para a sala" },
  internet: { a: 522, alt: "Um roteador do tamanho de um prédio, caído; o boneco azul mostra o que fazer" },
};
/** Página em que a pessoa escolhe a frase e a sala responde (apps/web/planta/). */
export const PAGINA_PLANTA = "https://voiceambientesinteligentes.github.io/VEOS/planta/";
/** O estilo de cada tipo de e-mail quando ninguém escolheu. O que não está aqui (resposta, cobrança, aviso) sai como carta. */
const DO_TIPO = { prospeccao: { estilo: "revista", ambiente: "sala" }, proposta: { estilo: "revista", ambiente: "sala", titulo: "Sua proposta", destaque: "está pronta." } };

const SANS = "Arial,Helvetica,sans-serif", GROSSA = "'Helvetica Neue',Helvetica,Arial,sans-serif", SERIFA = "Georgia,'Times New Roman',serif", LEVE = "'Segoe UI Light','Helvetica Neue',Roboto,Arial,sans-serif", TECNICA = "Consolas,Menlo,'Courier New',monospace";
const COR = {
  maquete: { fundo: "#e9e7e3", titulo: "#17181a", destaque: "#17181a", texto: "#303234", suave: "#5f605f", linha: "#c6c4bf", botao: "#17181a", rotulo: "#ffffff", link: "#00658a", logo: "maquete" },
  revista: { fundo: "#f5f2ed", titulo: "#282522", destaque: "#8a6444", texto: "#544d46", suave: "#6b6259", linha: "#cdc3b5", botao: "#282522", rotulo: "#f5f2ed", link: "#1a6e8e", logo: "marfim" },
  prancha: { fundo: "#ffffff", fora: "#f1f3f3", titulo: "#23282b", destaque: "#1779a3", texto: "#4a5256", suave: "#5b6468", linha: "#23282b", botao: "#1779a3", rotulo: "#ffffff", link: "#1779a3", logo: "branco" },
  noite: { fundo: "#1c1917", titulo: "#f5f2ed", destaque: "#d3bd98", texto: "#cfc7bc", suave: "#a39a8e", linha: "#3a342f", botao: "#f5f2ed", rotulo: "#1c1917", link: "#d3bd98", logo: "noite" },
};

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/** Trecho com os links (http/https) clicaveis, sem levar a pontuacao do fim. "toque aqui: https://..." vira so "toque aqui" clicavel. */
function comLinks(trecho, cor) {
  const estilo = `color:${cor};text-decoration:underline;word-break:break-word;overflow-wrap:anywhere`;
  return String(trecho).split(/((?:toque aqui: )?https?:\/\/[^\s<>"']+)/g).map((p, i) => {
    if (i % 2 === 0) return esc(p);
    const [, aqui, url, resto] = /^(toque aqui: )?(.*?)([.,;:!?)\]]*)$/.exec(p);
    return `<a href="${esc(url)}" target="_blank" style="${estilo}">${aqui ? "toque aqui" : esc(url)}</a>${esc(resto)}`;
  }).join("");
}

/** Link do WhatsApp da VOICE (com a mensagem ja escrita para a pessoa, se houver). */
export function linkWhatsApp(mensagem = "") {
  const m = String(mensagem ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  return `https://wa.me/${MARCA_EMAIL.whatsapp}${m ? `?text=${encodeURIComponent(m)}` : ""}`;
}

/** Nome do produto para o cliente: sem o " - Marca Modelo" do fim (o nome interno do catalogo traz o fornecedor). */
export function nomeNaVitrine(nome) {
  const n = String(nome ?? "").replace(/\s+/g, " ").trim();
  const sem = n.replace(/\s+[-–—]\s+[^-–—]{1,60}$/, "").trim();
  return (sem.length >= 6 ? sem : n).slice(0, 120);
}

const SAIR_RE = /palavra SAIR|responda (com )?SAIR|n[aã]o (quiser|quer) (mais )?receber|n[aã]o receber mais|descadastr/i;
// fim de palavra sem \b (o \b do JS nao entende acento: "Olá," falharia)
const FECHO_RE = /^(abra[cç]os?|abs|um abra[cç]o|grande abra[cç]o|atenciosamente|att|cordialmente|obrigad[oa]s?|muito obrigad[oa]|at[eé] (breve|logo|mais)|sauda[cç][oõ]es|boa semana|bom trabalho)(?=[\s,.;:!]|$)/i;
// "VOICE Ambientes Inteligentes", "Equipe VOICE" ou "Fernando — VOICE Ambientes Inteligentes" (o nome vem junto)
const EMPRESA_RE = /^(?:([^—–|]{2,40}?)\s+[—–|-]\s+)?(?:equipe\s+)?VOICE\b[^.!?]*$/i;
const CONTATO_RE = /(\d{4,5}[-\s]?\d{4}|wa\.me|whats ?app|https?:|www\.|@|\.com\b|instagram)/i;
const NOME_RE = /^[A-ZÀ-Ý][\p{L}'’.-]*(\s+(d[aeo]s?|[A-ZÀ-Ý][\p{L}'’.-]*)){0,4}$/u;
const SAUDACAO_RE = /^(ol[aá]|oi|bom dia|boa tarde|boa noite|prezad[oa]s?|car[oa]s?|ei)(?=[\s,.;:!]|$).{0,50}$/i;

/**
 * Separa o texto do e-mail em corpo, assinatura (nome, cargo e linhas extras) e a linha de "sair" (vai para o rodape).
 * Assinatura: a ultima linha "VOICE ..." (nas 6 ultimas) e ate 2 linhas curtas logo acima (nome e cargo); sem ela,
 * a ultima linha com cara de nome logo depois de um fecho ("Abraço,"). Contatos escritos a mao saem (o bloco
 * padrao ja traz WhatsApp e site).
 */
export function separarPartes(texto) {
  const linhas = String(texto ?? "").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/\s+$/, ""));
  let saida = null;
  for (let i = linhas.length - 1; i >= Math.max(0, linhas.length - 8); i--) {
    if (SAIR_RE.test(linhas[i]) && linhas[i].trim().length <= 220) {
      saida = linhas[i].trim();
      linhas.splice(i, 1);
      while (i - 1 >= 0 && /^\s*[—–-]{1,3}\s*$/.test(linhas[i - 1])) { linhas.splice(i - 1, 1); i--; }
      break;
    }
  }
  while (linhas.length && !linhas[linhas.length - 1].trim()) linhas.pop();
  let fim = linhas.length;
  let nome = null, cargo = null, empresa = -1, junto = null;
  for (let i = linhas.length - 1; i >= Math.max(0, linhas.length - 6); i--) {
    const m = EMPRESA_RE.exec(linhas[i].trim());
    if (m) { empresa = i; junto = m[1] && !CONTATO_RE.test(m[1]) ? m[1].trim() : null; break; }
  }
  if (empresa >= 0 && junto) {
    nome = junto;
    fim = empresa;
  } else if (empresa >= 0) {
    const acima = [];
    let j = empresa - 1;
    while (j >= 0 && acima.length < 2) {
      const l = linhas[j].trim();
      if (!l || l.length > 60 || /[.!?:;,]$/.test(l) || FECHO_RE.test(l) || CONTATO_RE.test(l)) break;
      acima.unshift(l);
      j--;
    }
    nome = acima[0] ?? null;
    cargo = acima[1] ?? null;
    fim = j + 1;
  } else if (linhas.length >= 2) {
    const ult = linhas[linhas.length - 1].trim();
    const ant = linhas[linhas.length - 2].trim();
    if (ult.length <= 40 && NOME_RE.test(ult) && FECHO_RE.test(ant)) { nome = ult; fim = linhas.length - 1; }
  }
  const extras = empresa >= 0 ? linhas.slice(empresa + 1).map((l) => l.trim()).filter((l) => l && !CONTATO_RE.test(l)).slice(0, 2) : [];
  const resto = linhas.slice(0, fim);
  while (resto.length && !resto[resto.length - 1].trim()) resto.pop();
  // "Abraço,\nFernando\n\nFernando\nVOICE...": o nome repetido no fim do corpo sai (fica so na assinatura)
  if (nome && resto.length && resto[resto.length - 1].trim().toLowerCase() === nome.toLowerCase()) resto.pop();
  while (resto.length && !resto[resto.length - 1].trim()) resto.pop();
  // o fecho ("Abraço,") vai junto da assinatura, depois do produto e do botao
  let fecho = null;
  if (resto.length > 1 && resto[resto.length - 1].trim().length <= 40 && FECHO_RE.test(resto[resto.length - 1].trim())) fecho = resto.pop().trim();
  const corpo = resto.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { corpo, fecho, nome, cargo, extras, saida };
}

/** Texto que aparece ao lado do assunto na caixa de entrada: o 1o paragrafo que nao e so a saudacao. */
export function previaDoEmail(corpo) {
  const blocos = String(corpo ?? "").split(/\n{2,}/).map((b) => b.replace(/\s+/g, " ").trim()).filter(Boolean);
  const b = blocos.find((x) => !(x.length <= 60 && SAUDACAO_RE.test(x))) ?? blocos[0] ?? "";
  if (b.length <= 120) return b;
  const corte = b.slice(0, 120);
  return `${corte.slice(0, Math.max(corte.lastIndexOf(" "), 80))}…`;
}

const umaLinha = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** Confere o visual pedido: texto numa linha, estilo, foto e planta da lista. Nada de fora entra como endereço. */
function visualLimpo(v, tipo, titulo) {
  const b = { ...(DO_TIPO[tipo] ?? {}), ...(v ?? {}) }, estilo = COR[b.estilo] ? b.estilo : v ? "revista" : "carta";
  const [t, d] = b.titulos?.[estilo] ?? [b.titulo || titulo, b.destaque];
  const linhas = (Array.isArray(b.linhas) ? b.linhas : []).map((l) => ({ titulo: umaLinha(l?.titulo, 60), texto: umaLinha(l?.texto, 160) })).filter((l) => l.titulo).slice(0, estilo === "maquete" ? 5 : 4);
  return { estilo, titulo: estilo === "carta" ? "" : umaLinha(t, 120), destaque: estilo === "carta" ? "" : umaLinha(d, 80), ambiente: AMBIENTES[b.ambiente] ? b.ambiente : "sala", planta: PLANTAS[b.planta] ? b.planta : "limpa", maquete: MAQUETES[b.maquete] ? b.maquete : "duas", ordem: Boolean(b.ordem),
    linhas: estilo === "noite" || estilo === "carta" ? [] : linhas, previa: umaLinha(b.previa, 120) };
}

// ---------------------------------------------------------------- pecas comuns
const tabela = (dentro, extra = "") => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${extra}>${dentro}</table>`;
const imagem = (arquivo, l, a, alt, classe = "") => `<img${classe ? ` class="${classe}"` : ""} src="${esc(PASTA + arquivo)}" width="${l}" height="${a}" alt="${esc(alt)}" style="display:block;width:100%;max-width:${l}px;height:auto;border:0;font-family:${SANS};font-size:14px;line-height:20px;color:#8a837a">`;
const naPagina = (dentro) => `<a href="${esc(PAGINA_PLANTA)}" target="_blank" style="text-decoration:none">${dentro}</a>`;
const logo = (c, l) => `<a href="${esc(MARCA_EMAIL.site)}" target="_blank" style="text-decoration:none"><img src="${esc(MARCA_EMAIL.logo[c.logo])}" width="${l}" height="${Math.round((l * 107) / 336)}" alt="VOICE" style="display:block;border:0;width:${l}px;height:auto;font-family:${SANS};font-size:20px;font-weight:bold;color:${c.titulo}"></a>`;
const tituloDe = (v, c, fonte, corpo, peso) => (v.titulo ? `<h1 class="titulo" style="margin:0;font-family:${fonte};font-size:${corpo}px;line-height:${Math.round(corpo * 1.13)}px;font-weight:${peso};letter-spacing:-0.6px;color:${c.titulo}">${esc(v.titulo)}${v.destaque ? `<br><span style="color:${c.destaque}">${esc(v.destaque)}</span>` : ""}</h1>` : "");
const textos = (blocos, c, alinha = "left") => blocos.map((b, i) => `<p style="margin:${i ? "16px" : "0"} 0 0;font-family:${SANS};font-size:17px;line-height:28px;color:${c.texto};text-align:${alinha}">${comLinks(b, c.link).replace(/\n/g, "<br>")}</p>`).join("\n");
/** Botão reto, que funciona sem imagem, com a saída para quem prefere responder. */
const botaoDe = (b, c, alinha = "left") => (b ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="cheio"${alinha === "center" ? ' align="center" style="margin:0 auto"' : ""}><tr>
<td align="center" bgcolor="${c.botao}" style="background-color:${c.botao}"><a href="${esc(b.url)}" target="_blank" style="display:block;padding:15px 28px;font-family:${SANS};font-size:16px;line-height:20px;color:${c.rotulo};text-decoration:none">${esc(b.rotulo)}</a></td>
</tr></table>
<div style="font-family:${SANS};font-size:14px;line-height:20px;color:${c.suave};padding-top:10px;text-align:${alinha}">ou responda este e-mail</div>` : "");
function assinaturaDe(p, c, fonte, alinha = "left") {
  const M = MARCA_EMAIL, l = (url, t) => `<a href="${esc(url)}" target="_blank" style="color:${c.link};text-decoration:none">${esc(t)}</a>`;
  return `<div style="font-family:${SANS};font-size:14px;line-height:22px;color:${c.suave};text-align:${alinha}">${p.fecho ? `<div style="font-size:17px;line-height:28px;color:${c.texto};padding-bottom:6px">${esc(p.fecho)}</div>` : ""}<div style="font-family:${fonte};font-size:18px;line-height:26px;color:${c.titulo}">${esc(p.nome || M.nome)}</div>${p.cargo ? `<div>${esc(p.cargo)}</div>` : ""}${p.nome ? `<div>${esc(M.nome)}</div>` : ""}${p.extras.map((x) => `<div>${esc(x)}</div>`).join("")}<div>${l(linkWhatsApp(), `WhatsApp ${M.whatsapp_rotulo}`)}</div><div>${l(M.site, M.site_rotulo)}</div></div>`;
}
/** Produto em destaque (novidade do catálogo): foto real do produto e uma frase, entre linhas finas. */
const produtoDe = (p, c) => `<tr><td class="lado" style="padding:0 40px 28px">${tabela(`<tr>
${p.foto ? `<td class="col" width="220" valign="middle" bgcolor="#ffffff" style="width:220px;background-color:#ffffff;font-size:0;line-height:0;text-align:center"><img src="${esc(p.foto)}" width="220" alt="${esc(p.titulo)}" style="display:block;width:100%;max-width:220px;height:auto;border:0;margin:0 auto"></td>` : ""}
<td class="col" valign="middle" style="padding:20px 24px;font-family:${SANS};border-top:1px solid ${c.linha};border-bottom:1px solid ${c.linha}"><div style="font-size:14px;line-height:20px;color:${c.suave}">Em destaque</div><div style="font-family:${SERIFA};font-size:21px;line-height:28px;color:${c.titulo};padding-top:4px">${esc(p.titulo)}</div>${p.destaque ? `<div style="font-size:15px;line-height:23px;color:${c.texto};padding-top:6px">${esc(p.destaque)}</div>` : ""}</td>
</tr>`)}</td></tr>`;

// ---------------------------------------------------------------- os estilos: cada um devolve as linhas da tabela de 640
const pe = (c, saida, conceito, alinha = "left") => { const M = MARCA_EMAIL, st = `color:${c.suave};text-decoration:underline`;
  return `<div style="font-family:${SANS};font-size:13px;line-height:20px;color:${c.suave};text-align:${alinha}">${conceito ? `${conceito} ` : ""}${saida ? `${esc(saida)}<br>` : conceito ? "<br>" : ""}${esc(M.nome)} &middot; ${esc(M.cidades)}<br><a href="mailto:${esc(M.email)}" style="${st}">${esc(M.email)}</a></div>`; };

function carta(v, p, c) {
  return `<tr><td class="lado" style="padding:36px 40px 26px">${logo(c, 112)}</td></tr>
<tr><td class="lado" style="padding:0 40px 34px">${textos(p.blocos, c)}</td></tr>
${p.itens.map((x) => produtoDe(x, c)).join("\n")}
${p.botao ? `<tr><td class="lado" style="padding:0 40px 32px">${botaoDe(p.botao, c)}</td></tr>` : ""}
<tr><td class="lado" style="padding:0 40px 30px">${assinaturaDe(p, c, SERIFA)}</td></tr>
<tr><td class="lado" style="padding:0 40px 34px">${tabela(`<tr><td style="border-top:1px solid ${c.linha};padding-top:18px">${pe(c, p.saida, "")}</td></tr>`)}</td></tr>`;
}

function revista(v, p, c) {
  const a = AMBIENTES[v.ambiente], comLista = v.linhas.length > 0, letra = comLista && p.blocos.length > 2 ? p.blocos.slice(0, -1) : p.blocos, convite = comLista && p.blocos.length > 2 ? p.blocos.slice(-1) : [];
  const lista = v.linhas.map((l) => `<tr><td style="border-top:1px solid ${c.linha};padding:16px 0 18px"><div style="font-family:${SERIFA};font-size:21px;line-height:28px;color:${c.titulo}">${esc(l.titulo)}</div><div style="font-family:${SANS};font-size:15px;line-height:23px;color:${c.texto};padding-top:4px">${esc(l.texto)}</div></td></tr>`).join("");
  const fim = `${convite.length ? `${textos(convite, c)}<div style="height:24px;line-height:24px;font-size:0">&nbsp;</div>` : ""}${botaoDe(p.botao, c)}<div style="height:28px;line-height:28px;font-size:0">&nbsp;</div>${assinaturaDe(p, c, SERIFA)}`;
  // a foto do fim vem antes no codigo (dir="rtl" troca o lado): no celular ela aparece em cima do texto
  return `<tr><td class="lado" style="padding:28px 40px">${logo(c, 112)}</td></tr>
<tr><td style="font-size:0;line-height:0">${naPagina(imagem(`${v.ambiente}-dia.jpg`, 640, 456, a.alt))}</td></tr>
<tr><td class="lado" style="padding:${v.titulo ? 54 : 44}px 40px ${comLista ? 56 : 40}px">${tituloDe(v, c, SERIFA, 46, 400)}<div class="recuo" style="padding:${v.titulo ? "26px 0 0 160px" : "0"}">${textos(letra, c)}</div></td></tr>
${comLista ? `<tr><td>${tabela(`<tr><td class="col" width="300" valign="middle" style="width:300px;font-size:0;line-height:0">${imagem(`${a.detalhe}.jpg`, 300, 360, DETALHES[a.detalhe], "largo")}</td><td class="col lado" valign="middle" style="padding:0 40px">${tabela(lista)}</td></tr>`)}</td></tr>` : ""}
${p.itens.length ? p.itens.map((x) => produtoDe(x, c)).join("\n") : ""}
${comLista ? `<tr><td style="padding:56px 0 0">${tabela(`<tr><td class="col" dir="ltr" width="300" valign="middle" style="width:300px;font-size:0;line-height:0">${imagem(`${a.fecho}.jpg`, 300, 360, DETALHES[a.fecho], "largo")}</td><td class="col lado sobe" dir="ltr" valign="middle" style="padding:0 40px;text-align:left">${fim}</td></tr>`, ' dir="rtl"')}</td></tr>` : `<tr><td class="lado" style="padding:0 40px 12px">${fim}</td></tr>`}
<tr><td class="lado" style="padding:34px 40px 36px">${pe(c, p.saida, "Imagens conceituais.")}</td></tr>`;
}

function prancha(v, p, c) {
  const L = `1px solid ${c.linha}`, letra = p.blocos.length > 2 ? p.blocos.slice(0, -1) : p.blocos, convite = p.blocos.length > 2 ? p.blocos.slice(-1) : [], numerar = v.planta !== "limpa" || v.ordem, dois = v.linhas.length === 4 || v.linhas.length === 2;
  const bola = (n) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="28" height="28" align="center" bgcolor="${c.destaque}" style="width:28px;height:28px;background-color:${c.destaque};border-radius:14px;font-family:${SANS};font-size:14px;line-height:28px;font-weight:bold;color:#ffffff">${n}</td></tr></table>`;
  const celula = (l, i, porLinha) => `<td class="col celula" width="${porLinha === 2 ? "50%" : "33%"}" valign="top" style="padding:22px 18px 24px 24px;border-top:${L};${i % porLinha ? `border-left:${L}` : ""}">${numerar ? `${bola(i + 1)}<div style="height:12px;line-height:12px;font-size:0">&nbsp;</div>` : ""}<div style="font-family:${SANS};font-size:17px;line-height:23px;font-weight:bold;color:${c.titulo}">${esc(l.titulo)}</div><div style="font-family:${SANS};font-size:15px;line-height:22px;color:${c.texto};padding-top:5px">${esc(l.texto)}</div></td>`;
  const porLinha = dois ? 2 : 3, filas = []; for (let i = 0; i < v.linhas.length; i += porLinha) filas.push(`<tr>${v.linhas.slice(i, i + porLinha).map((l, k) => celula(l, i + k, porLinha)).join("")}</tr>`);
  const rotulo = (t) => `<div style="font-family:${TECNICA};font-size:13px;line-height:18px;color:${c.suave}">${esc(t)}</div>`, dado = (t, x) => `${rotulo(t)}<div style="font-family:${SANS};font-size:15px;line-height:22px;color:${c.titulo};padding-top:3px">${x}</div>`, M = MARCA_EMAIL;
  return `<tr><td class="folha" bgcolor="${c.fora}" style="padding:20px;background-color:${c.fora}">${tabela(`
<tr><td>${tabela(`<tr><td class="celula" valign="middle" style="padding:18px 24px">${logo(c, 108)}</td><td class="celula" width="190" valign="middle" style="width:190px;padding:14px 20px;border-left:${L}">${rotulo("Automação residencial")}${rotulo("Infraestrutura e cenas")}</td></tr>`)}</td></tr>
<tr><td class="celula" style="padding:42px 24px 12px;border-top:${L}">${tituloDe(v, c, SANS, 42, 400)}<div style="padding:${v.titulo ? "18px" : "0"} 40px 0 0" class="recuo">${textos(letra, c)}</div></td></tr>
<tr><td style="padding:16px 6px 20px;font-size:0;line-height:0">${naPagina(imagem(`prancha-${v.planta}.gif`, 586, 422, PLANTAS[v.planta].alt))}</td></tr>
${filas.length ? `<tr><td>${tabela(filas.join(""))}</td></tr>` : ""}
${p.itens.length ? `<tr><td style="padding:28px 0 0;border-top:${L}">${tabela(p.itens.map((x) => produtoDe(x, c)).join(""))}</td></tr>` : ""}
<tr><td class="celula" style="padding:30px 24px 32px;border-top:${L}">${convite.length ? `${textos(convite, c)}<div style="height:22px;line-height:22px;font-size:0">&nbsp;</div>` : ""}${botaoDe(p.botao, c)}</td></tr>
<tr><td>${tabela(`<tr><td class="col celula" width="50%" valign="top" style="padding:14px 24px 16px;border-top:${L}">${dado("Responsável", `${esc(p.nome || M.nome)}${p.cargo ? `, ${esc(p.cargo)}` : ""}${p.nome ? `<br>${esc(M.nome)}` : ""}${p.extras.map((x) => `<br>${esc(x)}`).join("")}`)}</td><td class="col celula" width="50%" valign="top" style="padding:14px 24px 16px;border-top:${L};border-left:${L}">${dado("Contato", `<a href="${esc(linkWhatsApp())}" target="_blank" style="color:${c.link};text-decoration:none">WhatsApp ${esc(M.whatsapp_rotulo)}</a><br><a href="${esc(M.site)}" target="_blank" style="color:${c.link};text-decoration:none;word-break:break-word">${esc(M.site_rotulo)}</a>`)}</td></tr>`)}</td></tr>`, ` bgcolor="${c.fundo}" style="background-color:${c.fundo};border:${L}"`)}</td></tr>
<tr><td class="lado" bgcolor="${c.fora}" style="background-color:${c.fora};padding:4px 44px 32px">${pe(c, p.saida, "Planta ilustrativa.")}</td></tr>`;
}

function noite(v, p, c) {
  const a = AMBIENTES[v.ambiente];
  return `<tr><td align="center" style="padding:30px 24px">${logo(c, 112)}</td></tr>
<tr><td style="font-size:0;line-height:0">${naPagina(imagem(`${v.ambiente}-anoitece.gif`, 640, 600, `${a.alt}: a luz do dia dá lugar à cena da noite`))}</td></tr>
<tr><td class="lado" align="center" style="padding:42px 72px 30px;text-align:center">${tituloDe(v, c, LEVE, 48, 300)}<div style="padding:${v.titulo ? "20px" : "0"} 0 0">${textos(p.blocos, c, "center")}</div></td></tr>
${p.itens.length ? p.itens.map((x) => produtoDe(x, c)).join("\n") : ""}
<tr><td class="lado" align="center" style="padding:0 72px 34px">${botaoDe(p.botao, c, "center")}</td></tr>
<tr><td class="lado" align="center" style="padding:0 72px 34px">${assinaturaDe(p, c, SANS, "center")}</td></tr>
<tr><td class="lado" align="center" style="padding:0 72px 44px">${pe(c, p.saida, "Imagem conceitual.", "center")}</td></tr>`;
}
// a letra grande, a cena e o texto na mesma folha; a lista vem sem caixa, so com o numero quando a ordem importa
function maquete(v, p, c) {
  const m = MAQUETES[v.maquete], separa = v.linhas.length > 0 && p.blocos.length > 2, letra = separa ? p.blocos.slice(0, -1) : p.blocos, convite = separa ? p.blocos.slice(-1) : [];
  const lista = v.linhas.map((l, i) => `<tr>${v.ordem ? `<td width="34" valign="top" style="width:34px;padding:0 0 18px;font-family:${SANS};font-size:17px;line-height:25px;color:${c.suave}">${i + 1}</td>` : ""}<td valign="top" style="padding:0 0 18px;font-family:${SANS}"><div style="font-size:17px;line-height:25px;font-weight:bold;color:${c.titulo}">${esc(l.titulo)}</div>${l.texto ? `<div style="font-size:16px;line-height:24px;color:${c.texto};padding-top:2px">${esc(l.texto)}</div>` : ""}</td></tr>`).join("");
  return `<tr><td class="lado" style="padding:34px 40px 0">${logo(c, 104)}</td></tr>
${v.titulo ? `<tr><td class="lado" style="padding:44px 40px 0"><h1 class="grande" style="margin:0;font-family:${GROSSA};font-size:58px;line-height:58px;font-weight:bold;letter-spacing:-2.6px;color:${c.titulo}">${esc(v.titulo)}${v.destaque ? `<br>${esc(v.destaque)}` : ""}</h1></td></tr>` : ""}
<tr><td style="padding:14px 0 0;font-size:0;line-height:0">${imagem(m.arquivo ?? `maquete-${v.maquete}.jpg`, 640, m.a, m.alt)}</td></tr>
<tr><td class="lado recuo-maquete" style="padding:26px 120px 0 40px">${textos(letra, c)}</td></tr>
${lista ? `<tr><td class="lado recuo-maquete" style="padding:30px 120px 0 40px">${tabela(lista)}</td></tr>` : ""}
${p.itens.length ? `<tr><td style="padding:30px 0 0">${tabela(p.itens.map((x) => produtoDe(x, c)).join(""))}</td></tr>` : ""}
<tr><td class="lado recuo-maquete" style="padding:${convite.length ? 14 : 30}px 120px 0 40px">${convite.length ? `${textos(convite, c)}<div style="height:26px;line-height:26px;font-size:0">&nbsp;</div>` : ""}${botaoDe(p.botao, c)}</td></tr>
<tr><td class="lado" style="padding:40px 40px 0">${assinaturaDe(p, c, GROSSA)}</td></tr>
<tr><td class="lado" style="padding:40px 40px 44px">${pe(c, p.saida, "")}</td></tr>`;
}
const DESENHO = { maquete, carta, revista, prancha, noite };

/**
 * E-mail pronto para enviar: {html, texto, previa}. produtos: [{titulo, destaque?, foto?}] (foto ja publica).
 * tipo "interna" (aviso para a propria VOICE) sai sem o botao do WhatsApp.
 * visual: {estilo: "maquete"|"revista"|"prancha"|"noite", maquete: "pinca"|"duas"|"gesso"|"teclas"|"mesa"|"projeto"|"internet", titulo, destaque, titulos?: {estilo: [titulo, destaque]}, ambiente: "sala"|"jantar"|"suite",
 * planta: "dutos"|"cenas"|"limpa", ordem?, linhas: [{titulo, texto}], previa}. Na maquete, na revista e na prancha o ultimo paragrafo do texto (o convite)
 * vai para junto do botao. Como a VOICE escreve e desenha: docs/conhecimento/email_que_vende.md.
 */
export function montarEmail({ texto, assunto = "", tipo = "avulsa", produtos = [], titulo = "", chamada = null, visual = null } = {}) {
  const M = MARCA_EMAIL;
  const { corpo, fecho, nome, cargo, extras, saida } = separarPartes(texto);
  const itens = (Array.isArray(produtos) ? produtos : [])
    .map((p) => ({ titulo: umaLinha(p?.titulo, 120), destaque: umaLinha(p?.destaque, 220) || null, foto: /^https:\/\/[^\s"'<>]+$/.test(String(p?.foto ?? "")) ? p.foto : null }))
    .filter((p) => p.titulo)
    .slice(0, 3);
  const v = visualLimpo(visual, tipo, titulo), c = COR[v.estilo] ?? COR.revista;
  const rotulo = umaLinha(chamada?.rotulo, 40) || "Conversar no WhatsApp";
  const wa = linkWhatsApp(chamada?.mensagem ? chamada.mensagem : itens.length === 1 ? `Olá! Vi no e-mail da VOICE: ${itens[0].titulo}. Quero saber mais.` : "Olá! Recebi o e-mail da VOICE e quero conversar.");
  const botao = tipo !== "interna" ? { rotulo, url: wa } : null;
  const previa = v.previa || previaDoEmail(corpo);

  // ---- versao em texto (mesmo conteudo do HTML)
  const partes = [[v.titulo, v.destaque].filter(Boolean).join(" "), corpo].filter(Boolean);
  if (v.linhas.length) partes.push(v.linhas.map((l) => `• ${l.titulo}: ${l.texto}`).join("\n"));
  if (itens.length) partes.push(itens.map((p) => `• ${p.titulo}${p.destaque ? ` — ${p.destaque}` : ""}`).join("\n"));
  if (botao) partes.push(`${rotulo}: ${wa}\n(ou responda este e-mail)`);
  partes.push([fecho, nome, cargo, M.nome, ...extras, `WhatsApp ${M.whatsapp_rotulo} · ${M.site_rotulo}`].filter(Boolean).join("\n"));
  if (saida) partes.push(`—\n${saida}`);

  // ---- HTML
  const blocos = corpo.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean), fora = c.fora ?? c.fundo;
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${esc(assunto || M.nome)}</title>
<style>@media (max-width:560px){.lado{padding-left:24px!important;padding-right:24px!important}.titulo{font-size:33px!important;line-height:38px!important}.recuo{padding-left:0!important;padding-right:0!important}.grande{font-size:42px!important;line-height:42px!important;letter-spacing:-1.8px!important}.recuo-maquete{padding-right:24px!important}.col{display:block!important;width:auto!important;border-left:0!important}.col.lado{padding-top:26px!important}.col.sobe{padding-top:36px!important}.largo{max-width:none!important}.celula{padding-left:16px!important;padding-right:16px!important}.folha{padding:12px!important}.cheio{width:100%!important}}</style>
</head>
<body style="margin:0;padding:0;width:100%;background-color:${fora}">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${esc(previa)}${"&#847;&zwnj;&nbsp;".repeat(30)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${fora}" style="background-color:${fora}"><tr><td align="center">
<!--[if mso]><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${c.fundo}" style="max-width:640px;background-color:${c.fundo}">
${DESENHO[v.estilo](v, { blocos, itens, botao, fecho, nome, cargo, extras, saida }, c)}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`;
  return { html, texto: partes.join("\n\n"), previa };
}
