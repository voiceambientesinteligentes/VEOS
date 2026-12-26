// PECAS DA TELA DE CONVERSAS: icones, avatar, menu que abre no lugar, aviso rapido, foto em tela cheia, audio e o balao da mensagem.
// O que a pessoa escreveu entra sempre como texto puro (textContent), palavra por palavra.
import { resumoDaMensagem, nomeDaConversa, pedacosDoTexto, soEmoji, tamanhoLegivel, telefoneLegivel } from "../domain/conversas.js";
import { h, s } from "./dom.js";

const P = {
  mais: "M12 5v14M5 12h14", pontos: "M12 5.5h.01M12 12h.01M12 18.5h.01", buscar: "M10.8 17.1a6.3 6.3 0 1 0 0-12.6 6.3 6.3 0 0 0 0 12.6zM20 20l-4.7-4.7", voltar: "M19 12H5M11 6l-6 6 6 6", fechar: "M6 6l12 12M18 6L6 18",
  emoji: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14.2c.8 1.3 2 2 3.5 2s2.7-.7 3.5-2M9 9.6h.01M15 9.6h.01", mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21", enviar: "M4 5l16 7-16 7 2.5-7zM6.5 12H12",
  camera: "M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z", foto: "M4 5h16v14H4zM4 16l4.5-4.5 4 4L15 13l5 4.5M15.5 9h.01", video: "M4 6.5h11v11H4zM15 10.5l5-3v9l-5-3", documento: "M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 15.5h6", local: "M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11zM12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z",
  pessoa: "M12 11.5a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6zM4.5 20c.8-3.8 3.8-5.7 7.5-5.7s6.7 1.9 7.5 5.7", figurinha: "M5 4h14v10l-6 6H5zM13 20v-6h6M9 10h.01M14 10h.01", modelo: "M4 5h16v11h-9l-4 3.5V16H4zM8 9h8M8 12h5", raio: "M13 3L5.5 13.5H11L10 21l8-11h-5.5z", lixo: "M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13", pausa: "M8.5 5v14M15.5 5v14", tocar: "M7 4.5l12 7.5-12 7.5z",
  fixar: "M9 4h6l-1 6 3 3H7l3-3zM12 13v7", mudo: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5", arquivo: "M4 5h16v4H4zM5.5 9v10h13V9M10 13h4", baixar: "M12 4v11M7 10.5l5 5 5-5M5 20h14", responder: "M10 6L4 12l6 6M4 12h9c4 0 7 2.5 7 7", estrela: "M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z", encaminhar: "M14 6l6 6-6 6M20 12h-9c-4 0-7 2.5-7 7", copiar: "M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4", baixo: "M6 9l6 6 6-6",
  relogio: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v4l2.5 2", erro: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5v5.5M12 16.2h.01", feito: "M4 12.5l4.5 4.5L18 7", feitos: "M2.5 12.5L7 17l8.5-10M11 15.5l1.5 1.5L21 7", etiqueta: "M4 5h9l7 7-7 7H4zM8.5 12h.01", repetir: "M20 12a8 8 0 1 1-2.5-5.8M20.3 3.5v4.2h-4.2",
};
export const ico = (nome, cls = "cvs-ico") => s("svg", { viewBox: "0 0 24 24", class: cls, "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round" }, s("path", { d: P[nome] ?? P.documento }));
export const botao = (nome, rotulo, aoTocar, cls = "") => h("button", { class: `cvs-bt ${cls}`, type: "button", "aria-label": rotulo, title: rotulo, onclick: aoTocar }, ico(nome));
/** Elemento com o texto ao pe da letra (o h() ajeita plural e "R$": aqui nao pode). */
export function cru(tag, attrs, texto) { const e = h(tag, attrs); e.textContent = texto ?? ""; return e; }

const LOGO = {
  whatsapp: ["M12 3.5a8.5 8.5 0 0 0-7.3 12.8L3.5 20.5l4.3-1.1A8.5 8.5 0 1 0 12 3.5z", "M9 8.5c-.3 3 2.500 6 6 6.300l1-1.500-2-1-1 .8c-1.200-.6-2-1.400-2.400-2.500l.8-.9-.8-2z"],
  instagram: ["M7.500 4h9A3.500 3.500 0 0 1 20 7.500v9a3.500 3.500 0 0 1-3.500 3.500h-9A3.500 3.500 0 0 1 4 16.500v-9A3.500 3.500 0 0 1 7.500 4z", "M12 15.600a3.600 3.600 0 1 0 0-7.200 3.600 3.600 0 0 0 0 7.200z", "M16.700 7.300h.01"],
};
export const seloCanal = (canal) => h("span", { class: `cvs-canal cvs-canal-${canal}`, title: canal === "whatsapp" ? "WhatsApp" : "Instagram" },
  s("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" }, LOGO[canal].map((d) => s("path", { d }))));

export function avatar(c, grande = false) {
  const nome = nomeDaConversa(c), a = h("span", { class: `cvs-avatar${grande ? " cvs-avatar-g" : ""}`, "aria-hidden": "true" });
  const letra = () => a.prepend(/^\p{L}/u.test(nome.replace("@", "")) ? cru("b", {}, nome.replace("@", "")[0].toUpperCase()) : ico("pessoa"));
  if (c.foto) { const img = h("img", { src: c.foto, alt: "", loading: "lazy" }); img.addEventListener("error", () => { img.remove(); letra(); }, { once: true }); a.append(img); } else letra();
  a.append(seloCanal(c.canal));
  return a;
}

const FUSO = "America/Sao_Paulo";
export const hora = (d) => new Date(d).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO });
const chaveDia = (d) => new Date(d).toLocaleDateString("sv-SE", { timeZone: FUSO });
export function nomeDoDia(d, agora = new Date()) {
  const dias = Math.round((Date.parse(chaveDia(agora)) - Date.parse(chaveDia(d))) / 86_400_000);
  if (dias <= 0) return "Hoje";
  if (dias === 1) return "Ontem";
  return dias < 7 ? new Date(d).toLocaleDateString("pt-BR", { weekday: "long", timeZone: FUSO }) : new Date(d).toLocaleDateString("pt-BR", { timeZone: FUSO });
}
export const quandoNaLista = (d) => { const n = d ? nomeDoDia(d) : ""; return n === "Hoje" ? hora(d) : n; };
export const relogio = (seg) => `${Math.floor((seg || 0) / 60)}:${String(Math.floor((seg || 0) % 60)).padStart(2, "0")}`;

const SIT = { enviando: ["relogio", "Enviando"], enviada: ["feito", "Enviada"], entregue: ["feitos", "Entregue"], lida: ["feitos", "Lida"], falhou: ["erro", "Não foi enviada"] };
export function visto(situacao) {
  if (!SIT[situacao]) return null;
  return h("span", { class: `cvs-visto cvs-visto-${situacao}`, role: "img", "aria-label": SIT[situacao][1], title: SIT[situacao][1] }, ico(SIT[situacao][0]));
}

// ---------------------------------------------------------------- menu, aviso e tela cheia
let menuAberto = null;
export function fecharMenu() { menuAberto?.(); }
/** itens: [icone, rotulo, funcao, classe] ou um elemento pronto (faixa de reacoes). */
export function menu(ancora, itens) {
  const mesmo = menuAberto?.ancora === ancora;
  fecharMenu();
  if (mesmo) return;
  const caixa = h("div", { class: "cvs-menu", role: "menu" }, itens.filter(Boolean).map((i) => (i instanceof Node ? i : h("button", { type: "button", role: "menuitem", class: i[3] ?? null, onclick: () => { fecharMenu(); i[2](); } }, ico(i[0]), h("span", null, i[1])))));
  document.getElementById("view").append(caixa);
  const r = ancora.getBoundingClientRect(), w = caixa.offsetWidth, alt = caixa.offsetHeight;
  caixa.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + w > innerWidth - 8 ? r.right - w : r.left))}px`;
  caixa.style.top = `${Math.max(8, r.bottom + alt + 6 > innerHeight ? r.top - alt - 6 : r.bottom + 6)}px`;
  const fora = (e) => { if (!caixa.contains(e.target) && !ancora.contains(e.target)) fecharMenu(); };
  const tecla = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); fecharMenu(); ancora.focus?.(); }
    const bs = [...caixa.querySelectorAll("button")], passo = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (passo) { e.preventDefault(); bs.at((bs.indexOf(document.activeElement) + passo) % bs.length)?.focus(); }
  };
  menuAberto = () => { caixa.remove(); removeEventListener("pointerdown", fora, true); removeEventListener("keydown", tecla, true); menuAberto = null; };
  menuAberto.ancora = ancora;
  addEventListener("pointerdown", fora, true); addEventListener("keydown", tecla, true);
  caixa.querySelector("button")?.focus({ focusVisible: false });
}

export function avisar(texto) {
  document.querySelector(".cvs-aviso")?.remove();
  const a = h("div", { class: "cvs-aviso", role: "status" }, texto);
  document.getElementById("view").append(a);
  setTimeout(() => a.remove(), 5000);
}

/** Janela por cima da tela. montar(corpo, fechar) desenha dentro. */
export function janela(titulo, montar, cls = "") {
  const d = h("dialog", { class: `cvs-janela ${cls}`, "aria-label": titulo }), corpo = h("div", { class: "cvs-janela-corpo" }), fechar = () => d.close();
  d.append(h("header", null, botao("fechar", "Fechar", fechar), h("strong", null, titulo)), corpo);
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => { if (e.target === d) fechar(); });
  document.getElementById("view").append(d);
  montar(corpo, fechar);
  d.showModal();
  return d;
}
export function telaCheia(x, legenda, aoBaixar) {
  janela(legenda || (x.tipo === "video" ? "Vídeo" : "Foto"), (corpo) => corpo.append(x.tipo === "video" ? h("video", { src: x.link, controls: true, autoplay: true, playsinline: true }) : h("img", { src: x.link, alt: legenda || "Foto" }),
    h("div", { class: "cvs-cheia-pe" }, botao("baixar", "Baixar", aoBaixar))), "cvs-cheia");
}
export async function baixar(x, nome) {
  try {
    const b = await (await fetch(x.link)).blob(), url = URL.createObjectURL(b), ext = /\.([a-z0-9]{1,8})(?:\?|$)/.exec(x.link)?.[1] ?? "";
    const a = h("a", { href: url, download: x.nome || `${nome}${ext ? `.${ext}` : ""}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch { avisar("Não consegui baixar. Abra a conversa de novo e tente."); }
}

// ---------------------------------------------------------------- audio
let tocando = null;
function player(x, m, aoFalhar) {
  const som = h("audio", { src: x.link, preload: "metadata" }), barra = h("input", { type: "range", min: "0", max: "1000", value: "0", "aria-label": "Posição do áudio" }), tempo = h("span", { class: "cvs-audio-tempo" }, relogio(x.segundos));
  const bt = h("button", { class: "cvs-bt", type: "button", "aria-label": "Tocar" }, ico("tocar")), vel = h("button", { class: "cvs-audio-vel", type: "button", "aria-label": "Velocidade", hidden: true }, "1×");
  const total = () => (Number.isFinite(som.duration) ? som.duration : x.segundos || 0);
  bt.addEventListener("click", () => { if (som.paused) som.play().catch(aoFalhar); else som.pause(); });
  som.addEventListener("play", () => { if (tocando && tocando !== som) tocando.pause(); tocando = som; vel.hidden = false; bt.replaceChildren(ico("pausa")); bt.setAttribute("aria-label", "Pausar"); });
  som.addEventListener("pause", () => { bt.replaceChildren(ico("tocar")); bt.setAttribute("aria-label", "Tocar"); });
  som.addEventListener("loadedmetadata", () => { tempo.textContent = relogio(total()); });
  som.addEventListener("timeupdate", () => { if (total()) barra.value = String((som.currentTime / total()) * 1000); tempo.textContent = relogio(som.currentTime || total()); });
  som.addEventListener("ended", () => { barra.value = "0"; tempo.textContent = relogio(total()); });
  som.addEventListener("error", aoFalhar);
  barra.addEventListener("input", () => { if (total()) som.currentTime = (Number(barra.value) / 1000) * total(); });
  vel.addEventListener("click", () => { som.playbackRate = { 1: 1.5, 1.5: 2, 2: 1 }[som.playbackRate] ?? 1; vel.textContent = `${String(som.playbackRate).replace(".", ",")}×`; });
  return h("div", { class: "cvs-audio" }, h("span", { class: `cvs-audio-mic${m.minha ? " minha" : ""}` }, ico(x.voz ? "mic" : "raio")), bt, h("div", { class: "cvs-audio-meio" }, barra, tempo), vel, som);
}
export const pararAudio = () => { tocando?.pause(); tocando = null; };

// ---------------------------------------------------------------- balao
export function textoFormatado(texto) {
  const e = h("span", { class: `cvs-texto${soEmoji(texto) ? " cvs-so-emoji" : ""}` });
  for (const { t, tipo } of pedacosDoTexto(texto)) {
    e.append(tipo === "link" ? cru("a", { href: t, target: "_blank", rel: "noopener noreferrer" }, t) : tipo ? cru({ negrito: "strong", italico: "em", riscado: "s", codigo: "code" }[tipo], {}, t) : document.createTextNode(t));
  }
  return e;
}
export function citacao(m, nome) {
  return h("span", { class: `cvs-citacao${m?.minha ? " minha" : ""}` }, cru("b", {}, m ? (m.minha ? "Você" : nome) : "Mensagem"), cru("span", {}, m ? resumoDaMensagem(m) : "Mensagem anterior"));
}

function arquivo(x, m, i, ctx) {
  if (!x.link) return h("button", { class: "cvs-doc", type: "button", onclick: () => ctx.renovar(m) }, ico(x.erro ? "erro" : "relogio"), h("span", null, h("b", null, x.erro ? "Não consegui trazer o arquivo" : "Trazendo o arquivo…"), h("small", null, x.erro ? `${x.erro}. Toque para tentar.` : "Toque se demorar")));
  let falhou = false;
  const renovar = () => { if (!falhou) { falhou = true; ctx.renovar(m); } }; // o link vence depois de algumas horas
  const abrir = () => telaCheia(x, m.texto, () => baixar(x, x.tipo === "video" ? "video" : "foto"));
  if (x.tipo === "figurinha") { const g = h("img", { class: "cvs-figurinha", src: x.link, alt: "Figurinha" }); g.addEventListener("error", renovar); return g; }
  if (x.tipo === "imagem") { const g = h("img", { src: x.link, alt: m.texto || "Foto", loading: "lazy" }); g.addEventListener("error", renovar); return h("button", { class: "cvs-foto", type: "button", "aria-label": "Abrir a foto", onclick: abrir }, g); }
  if (x.tipo === "video") { const v = h("video", { src: `${x.link}#t=0.1`, preload: "metadata", muted: true, playsinline: true }); v.addEventListener("error", renovar); return h("button", { class: "cvs-foto", type: "button", "aria-label": "Abrir o vídeo", onclick: abrir }, v, h("span", { class: "cvs-foto-play" }, ico("tocar"))); }
  if (x.tipo === "audio") return player(x, m, renovar);
  const nome = x.nome || "Documento", ext = /\.([A-Za-z0-9]{1,8})$/.exec(nome)?.[1]?.toUpperCase() ?? "";
  return h("button", { class: "cvs-doc", type: "button", title: "Baixar", onclick: () => baixar(x, "documento") }, h("span", { class: "cvs-doc-ext" }, ext.slice(0, 4) || ico("documento")), h("span", null, cru("b", {}, nome), h("small", null, [ext, x.tamanho ? tamanhoLegivel(x.tamanho) : null].filter(Boolean).join(" · "))), ico("baixar"));
}

/** ctx: {c, citada(provedor), acoes(m, ancora), irPara(provedor), renovar(m), reenviar(m)} */
export function balao(m, ctx) {
  const fig = m.midia?.[0]?.tipo === "figurinha", sozinho = fig || (m.tipo === "texto" && !m.resposta_a && soEmoji(m.texto));
  const abrir = h("button", { class: "cvs-abre", type: "button", "aria-label": "Opções da mensagem", "aria-haspopup": "menu" }, ico("baixo"));
  abrir.addEventListener("click", () => ctx.acoes(m, abrir));
  const pe = h("span", { class: "cvs-pe" }, m.favorita ? ico("estrela", "cvs-ico cvs-cheio") : null, m.extra?.editada ? "Editada" : null, hora(m.ocorrido_em), m.minha ? visto(m.situacao) : null);
  const caixa = h("div", { class: `cvs-balao${sozinho ? " cvs-solto" : ""}${m.midia?.some((x) => ["imagem", "video"].includes(x.tipo)) ? " cvs-com-foto" : ""}` });
  if (m.tipo === "apagada") caixa.append(h("em", { class: "cvs-apagada" }, "Esta mensagem foi apagada"));
  else {
    if (m.extra?.encaminhada) caixa.append(h("span", { class: "cvs-nota" }, ico("encaminhar"), "Encaminhada"));
    const nota = { comentario: "Comentou na publicação", historia: m.midia?.some((x) => x.tipo !== "historia") || m.texto ? "Sobre o seu story" : "Mencionou você no story", publicacao: "Enviou uma publicação", modelo: null }[m.tipo];
    if (nota) caixa.append(h("span", { class: "cvs-nota" }, nota));
    if (m.resposta_a) caixa.append(h("button", { class: "cvs-cita", type: "button", "aria-label": "Ir para a mensagem citada", onclick: () => ctx.irPara(m.resposta_a) }, citacao(ctx.citada(m.resposta_a), nomeDaConversa(ctx.c))));
    if (m.midia?.length) caixa.append(h("div", { class: m.midia.length > 1 ? "cvs-album" : "cvs-midia" }, m.midia.map((x, i) => arquivo(x, m, i, ctx))));
    if (m.tipo === "local") caixa.append(h("a", { class: "cvs-doc", target: "_blank", rel: "noopener noreferrer", href: `https://maps.google.com/?q=${Number(m.extra?.latitude)},${Number(m.extra?.longitude)}` }, ico("local"), h("span", null, h("b", null, m.texto || "Localização"), h("small", null, "Abrir no mapa"))));
    else if (m.tipo === "contato") for (const x of m.extra?.contatos ?? []) caixa.append(h("div", { class: "cvs-doc" }, ico("pessoa"), h("span", null, cru("b", {}, x.nome), h("small", null, x.telefones.map(telefoneLegivel).join(" · ")))));
    else if (m.texto) caixa.append(textoFormatado(m.texto));
    else if (m.tipo === "outro" && !m.midia?.length) caixa.append(h("em", { class: "cvs-apagada" }, "Essa mensagem só abre no celular"));
  }
  caixa.append(pe, abrir);
  const reac = [m.reacoes?.dele, m.reacoes?.minha].filter(Boolean);
  if (reac.length) caixa.append(h("button", { class: "cvs-reacao", type: "button", "aria-label": "Reações", onclick: () => ctx.acoes(m, abrir) }, [...new Set(reac)].join(""), reac.length > 1 ? h("small", null, "2") : null));
  const linha = h("div", { class: `cvs-linha${m.minha ? " minha" : ""}${reac.length ? " com-reacao" : ""}`, dataset: { id: m.id } }, caixa);
  if (m.situacao === "falhou") linha.append(h("p", { class: "cvs-falhou" }, h("span", null, m.erro || "Não foi enviada."), h("button", { type: "button", onclick: () => ctx.reenviar(m) }, "Tentar de novo")));
  caixa.addEventListener("dblclick", (e) => { if (!e.target.closest("button, a, input")) ctx.responder(m); });
  let toque;
  caixa.addEventListener("touchstart", () => { toque = setTimeout(() => ctx.acoes(m, abrir), 450); }, { passive: true });
  for (const ev of ["touchend", "touchmove", "touchcancel"]) caixa.addEventListener(ev, () => clearTimeout(toque), { passive: true });
  return linha;
}
