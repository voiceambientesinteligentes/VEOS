// ENTRADA DAS CONVERSAS: escrever, anexar, emoji, figurinha, contato, localizacao, modelos, respostas rapidas e voz.
// Nada sai sozinho: todo envio e um toque da pessoa. enviar(corpo, arquivo?) e da tela (views/conversas.js).
import { api } from "../data/api.js";
import { EMOJIS } from "../data/emojis.js";
import { janelaAberta, LIMITE_TEXTO, nomeDaConversa, preencherModelo, recusaDoArquivo, tamanhoLegivel, telefoneDeEnvio, tipoDeEnvio } from "../domain/conversas.js";
import { avisar, botao, citacao, cru, fecharMenu, ico, janela, menu, relogio } from "./conversa_pecas.js";
import { h } from "./dom.js";
import { gravar, prepararFoto, virarFigurinha, vozParaCanal } from "./gravador.js";

const noToque = () => matchMedia("(pointer: coarse)").matches;
const rascunhos = new Map(); // o que ficou escrito em cada conversa

/** Busca de cliente com escolha; aoEscolher({id, nome, telefone}). */
export function buscaCliente(aoEscolher, rotulo = "Buscar cliente") {
  const campo = h("input", { class: "cvs-campo", type: "search", placeholder: rotulo, "aria-label": rotulo, autocomplete: "off" }), lista = h("div", { class: "cvs-escolha" });
  let espera, vez = 0;
  const buscar = async () => {
    const n = ++vez, t = campo.value.trim();
    if (t.length < 2) return lista.replaceChildren();
    try {
      const { clientes = [] } = await api.clientes(t);
      if (n !== vez) return;
      lista.replaceChildren(...(clientes.length ? clientes.slice(0, 12).map((c) => h("button", { type: "button", onclick: () => aoEscolher(c) }, ico("pessoa"), h("span", null, cru("b", {}, c.nome), cru("small", {}, c.telefone || "Sem telefone")))) : [h("p", null, "Nenhum cliente com esse nome.")]));
    } catch (e) { if (n === vez) lista.replaceChildren(h("p", null, e.message)); }
  };
  campo.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(buscar, 250); });
  return h("div", { class: "cvs-buscacliente" }, campo, lista);
}

/** c = conversa(); enviar(corpo, arquivo) ; signal = a conversa fechou. */
export function montarEntrada({ conversa, enviar, signal }) {
  const id = conversa().id, canal = conversa().canal, raiz = h("footer", { class: "cvs-entrada" });
  let resposta = null, gravando = null, avisou = 0, fechadaAgora = null;
  const campo = h("textarea", { class: "cvs-escrever", rows: "1", placeholder: "Digite uma mensagem", "aria-label": "Digite uma mensagem", maxlength: String(LIMITE_TEXTO[canal]) });
  campo.value = rascunhos.get(id) ?? "";
  const citada = h("div", { class: "cvs-respondendo", hidden: true }), rapidas = h("div", { class: "cvs-rapidas", hidden: true }), painelEmoji = h("div", { class: "cvs-emojis", hidden: true });
  const btEnviar = botao("enviar", "Enviar", () => mandarTexto(), "cvs-mandar"), btVoz = botao("mic", "Gravar áudio", () => gravarVoz(), "cvs-voz");
  const btMais = botao("mais", "Anexar", () => anexos()), btEmoji = botao("emoji", "Emojis", () => abrirEmojis());
  const linha = h("div", { class: "cvs-entrada-linha" }, btMais, btEmoji, campo, btVoz, btEnviar), voz = h("div", { class: "cvs-gravando", hidden: true });
  const fechada = h("div", { class: "cvs-fechada", hidden: true });

  // ------------------------------------------------------------ texto
  const crescer = () => { campo.style.height = "auto"; campo.style.height = `${Math.min(campo.scrollHeight, 150)}px`; };
  const mudou = () => {
    const tem = Boolean(campo.value.trim());
    btEnviar.hidden = !tem; btVoz.hidden = tem;
    crescer();
    if (campo.value) rascunhos.set(id, campo.value); else rascunhos.delete(id);
  };
  function mandarTexto() {
    const texto = campo.value.trim();
    if (!texto) return;
    campo.value = ""; mudou(); rapidas.hidden = true;
    mandar({ tipo: "texto", texto });
    campo.focus();
  }
  function mandar(corpo, arquivo) {
    const r = resposta;
    responder(null);
    return enviar({ ...corpo, ...(r ? { resposta_a: r.id } : {}) }, arquivo);
  }
  function inserir(t) {
    const i = campo.selectionStart ?? campo.value.length;
    campo.setRangeText(t, i, campo.selectionEnd ?? i, "end");
    mudou();
  }
  function responder(m) {
    resposta = m;
    citada.hidden = !m;
    citada.replaceChildren(...(m ? [citacao(m, nomeDaConversa(conversa())), botao("fechar", "Cancelar a resposta", () => responder(null))] : []));
    if (m && !raiz.classList.contains("sem-janela")) campo.focus();
  }
  campo.addEventListener("input", () => {
    mudou(); mostrarRapidas();
    if (campo.value && Date.now() - avisou > 20_000) { avisou = Date.now(); api.conversaAcao(id, "digitando").catch(() => {}); }
  });
  campo.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (!rapidas.hidden && (e.key === "Enter" || e.key === "Tab")) { e.preventDefault(); rapidas.querySelector("button")?.click(); return; }
    if (e.key === "Escape") { if (!rapidas.hidden || !painelEmoji.hidden || resposta) e.stopPropagation(); rapidas.hidden = true; painelEmoji.hidden = true; responder(null); return; }
    if (e.key === "Enter" && !e.shiftKey && !noToque()) { e.preventDefault(); mandarTexto(); }
  });
  campo.addEventListener("paste", (e) => { const fs = [...(e.clipboardData?.files ?? [])]; if (fs.length) { e.preventDefault(); previa(fs); } });

  // ------------------------------------------------------------ respostas rapidas ("/" no comeco)
  let prontas = null;
  const carregarProntas = async () => (prontas ??= (await api.conversaRespostas()).respostas);
  async function mostrarRapidas() {
    const m = /^\/([\p{L}\d-]*)$/u.exec(campo.value);
    if (!m) { rapidas.hidden = true; return; }
    try { await carregarProntas(); } catch { return; }
    if (!campo.value.startsWith("/")) return;
    const t = m[1].toLowerCase(), achadas = prontas.filter((r) => r.atalho.includes(t)).slice(0, 8);
    rapidas.replaceChildren(...achadas.map((r) => h("button", { type: "button", onclick: () => { campo.value = r.texto; rapidas.hidden = true; mudou(); campo.focus(); } }, cru("b", {}, `/${r.atalho}`), cru("span", {}, r.texto))), h("button", { type: "button", onclick: () => { rapidas.hidden = true; campo.value = ""; mudou(); respostas(); } }, h("b", null, "Criar ou apagar respostas rápidas")));
    rapidas.hidden = false;
  }
  function respostas() {
    janela("Respostas rápidas", async (corpo) => {
      const nome = h("input", { class: "cvs-campo", placeholder: "Nome curto (ex.: endereco)", "aria-label": "Nome curto", maxlength: "30" }), texto = h("textarea", { class: "cvs-campo", rows: "4", placeholder: "Texto da resposta", "aria-label": "Texto da resposta", maxlength: "4000" }), lista = h("div", { class: "cvs-escolha" }), erro = h("p", { class: "cvs-erro", role: "alert" });
      const desenhar = async () => {
        prontas = null;
        try {
          const rs = await carregarProntas();
          lista.replaceChildren(...rs.map((r) => h("div", { class: "cvs-resposta" }, h("button", { type: "button", onclick: () => { nome.value = r.atalho; texto.value = r.texto; } }, h("span", null, cru("b", {}, `/${r.atalho}`), cru("small", {}, r.texto))), botao("lixo", "Apagar esta resposta", async () => { try { await api.conversaRespostaApagar(r.id); await desenhar(); } catch (e) { erro.textContent = e.message; } }))));
        } catch (e) { erro.textContent = e.message; }
      };
      const salvar = h("button", { class: "cvs-acao", type: "button", onclick: async () => { erro.textContent = ""; try { await api.conversaRespostaSalvar({ atalho: nome.value, texto: texto.value }); nome.value = texto.value = ""; await desenhar(); } catch (e) { erro.textContent = e.message; } } }, "Guardar");
      corpo.append(h("p", { class: "cvs-dica" }, "Na conversa, digite / e o nome para usar."), nome, texto, salvar, erro, lista);
      await desenhar();
    });
  }

  // ------------------------------------------------------------ emoji
  function abrirEmojis() {
    if (!painelEmoji.childElementCount) {
      const grade = h("div", { class: "cvs-emojis-grade" });
      const grupo = (i) => { grade.replaceChildren(...EMOJIS[i][2].map((e) => h("button", { type: "button", "aria-label": e, onclick: () => { inserir(e); if (!noToque()) campo.focus(); } }, e))); grade.scrollTop = 0; for (const [j, b] of [...abas.children].entries()) b.setAttribute("aria-pressed", String(i === j)); };
      const abas = h("div", { class: "cvs-emojis-abas" }, EMOJIS.map(([nome, icone], i) => h("button", { type: "button", "aria-label": nome, title: nome, onclick: () => grupo(i) }, icone)));
      painelEmoji.append(abas, grade);
      grupo(0);
    }
    painelEmoji.hidden = !painelEmoji.hidden;
  }
  addEventListener("pointerdown", (e) => { if (!painelEmoji.hidden && !painelEmoji.contains(e.target) && !btEmoji.contains(e.target)) painelEmoji.hidden = true; }, { signal });

  // ------------------------------------------------------------ anexos
  const escolher = (aceita, aoEscolher, extra = {}) => {
    const i = h("input", { type: "file", accept: aceita, hidden: true, ...extra });
    i.addEventListener("change", () => { const fs = [...i.files]; i.remove(); if (fs.length) aoEscolher(fs); });
    i.addEventListener("cancel", () => i.remove());
    raiz.append(i); // o iPhone so avisa a escolha de campo que esta na pagina
    i.click();
  };
  function anexos() {
    const zap = canal === "whatsapp";
    menu(btMais, [
      ["documento", "Documento", () => escolher(zap ? "" : "application/pdf", (fs) => previa(fs, "documento"), { multiple: true }), "c1"],
      ["foto", "Fotos e vídeos", () => escolher("image/*,video/*", (fs) => previa(fs), { multiple: true }), "c2"],
      ["camera", "Câmera", () => (noToque() ? escolher("image/*", (fs) => previa(fs), { capture: "environment" }) : camera()), "c3"],
      ["raio", "Arquivo de áudio", () => escolher("audio/*", (fs) => previa(fs)), "c4"],
      ["pessoa", "Contato", contato, "c5"],
      ["local", "Localização", localizacao, "c6"],
      zap && ["figurinha", "Nova figurinha", () => escolher("image/*", async ([f]) => { try { const g = await virarFigurinha(f); mandar({ tipo: "figurinha" }, { arquivo: g }); } catch (e) { avisar(e.message); } }), "c7"],
      ["raio", "Respostas rápidas", respostas, "c8"],
      zap && ["modelo", "Modelo aprovado", modelos, "c9"],
    ]);
  }

  /** Mostra os arquivos antes de enviar, com legenda. */
  async function previa(arquivos, pedido = null) {
    if (raiz.classList.contains("sem-janela")) return avisar("O prazo para responder acabou: não dá para enviar arquivo agora.");
    const itens = [];
    for (const f of arquivos.slice(0, 10)) {
      const arq = pedido !== "documento" && f.type.startsWith("image/") ? await prepararFoto(f) : f, dados = { mime: arq.type || "application/octet-stream", tamanho: arq.size };
      const tipo = tipoDeEnvio(canal, dados, pedido);
      itens.push({ arquivo: arq, tipo, url: URL.createObjectURL(arq), motivo: recusaDoArquivo(canal, { tipo, ...dados }) });
    }
    if (signal.aborted) return;
    let atual = 0, enviado = false;
    const d = janela(itens.length > 1 ? `${itens.length} arquivos` : "Enviar arquivo", (corpo, fechar) => {
      const palco = h("div", { class: "cvs-previa" }), fila = h("div", { class: "cvs-previa-fila" }), legenda = h("input", { class: "cvs-campo", placeholder: "Adicione uma legenda", "aria-label": "Legenda", maxlength: "1000", value: campo.value.trim().slice(0, 1000) });
      const pode = () => itens.filter((x) => !x.motivo);
      const mandarTudo = h("button", { class: "cvs-bt cvs-mandar", type: "button", "aria-label": "Enviar", title: "Enviar", onclick: () => {
        const vao = pode();
        if (!vao.length) return;
        enviado = true;
        const texto = legenda.value.trim(), semLegenda = vao[0].tipo === "audio" && canal === "whatsapp"; // audio do WhatsApp nao leva legenda
        campo.value = ""; mudou(); fechar();
        vao.forEach((x, i) => mandar({ tipo: x.tipo, texto: i === 0 && texto && !semLegenda ? texto : null }, { arquivo: x.arquivo, url: x.url }));
        if (semLegenda && texto) mandar({ tipo: "texto", texto });
      } }, ico("enviar"));
      const ver = () => {
        const x = itens[atual];
        palco.replaceChildren(x.tipo === "imagem" ? h("img", { src: x.url, alt: "Prévia da foto" }) : x.tipo === "video" ? h("video", { src: x.url, controls: true, playsinline: true }) : x.tipo === "audio" ? h("audio", { src: x.url, controls: true }) : h("div", { class: "cvs-previa-doc" }, ico("documento"), cru("b", {}, x.arquivo.name), h("small", null, tamanhoLegivel(x.arquivo.size))), ...(x.motivo ? [h("p", { class: "cvs-erro", role: "alert" }, x.motivo)] : []));
        fila.hidden = itens.length < 2;
        fila.replaceChildren(...itens.map((y, i) => h("button", { type: "button", "aria-label": `Arquivo ${i + 1}`, "aria-pressed": String(i === atual), class: y.motivo ? "recusado" : null, onclick: () => { atual = i; ver(); } }, y.tipo === "imagem" ? h("img", { src: y.url, alt: "" }) : ico(y.tipo === "video" ? "video" : y.tipo === "audio" ? "mic" : "documento"))));
        mandarTudo.disabled = !pode().length;
      };
      legenda.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); mandarTudo.click(); } });
      corpo.append(palco, fila, h("div", { class: "cvs-previa-pe" }, legenda, mandarTudo));
      ver();
    }, "cvs-janela-previa");
    d.addEventListener("close", () => { if (!enviado) itens.forEach((x) => URL.revokeObjectURL(x.url)); });
  }

  async function camera() {
    let fluxo;
    try { fluxo = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 } } }); } catch { return avisar("Não consegui abrir a câmera. Libere no cadeado ao lado do endereço do site."); }
    const d = janela("Tirar foto", (corpo, fechar) => {
      const v = h("video", { autoplay: true, playsinline: true, muted: true });
      v.srcObject = fluxo; v.muted = true;
      corpo.append(h("div", { class: "cvs-previa" }, v), h("div", { class: "cvs-previa-pe cvs-centro" }, botao("camera", "Tirar foto", () => {
        const t = document.createElement("canvas");
        t.width = v.videoWidth; t.height = v.videoHeight;
        t.getContext("2d").drawImage(v, 0, 0);
        t.toBlob((b) => { fechar(); if (b) previa([new File([b], "foto.jpg", { type: "image/jpeg" })]); }, "image/jpeg", 0.9);
      }, "cvs-mandar")));
    }, "cvs-janela-previa");
    d.addEventListener("close", () => fluxo.getTracks().forEach((t) => t.stop()));
  }

  function localizacao() {
    if (!navigator.geolocation) return avisar("Este aparelho não informa a localização.");
    avisar("Procurando a sua localização…");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (signal.aborted) return;
      janela("Enviar localização", (corpo, fechar) => corpo.append(h("p", { class: "cvs-dica" }, `Precisão de cerca de ${Math.round(coords.accuracy)} metros.`),
        h("a", { class: "cvs-doc", target: "_blank", rel: "noopener noreferrer", href: `https://maps.google.com/?q=${coords.latitude},${coords.longitude}` }, ico("local"), h("span", null, h("b", null, "Conferir no mapa"))),
        h("button", { class: "cvs-acao", type: "button", onclick: () => { fechar(); mandar({ tipo: "local", local: { latitude: coords.latitude, longitude: coords.longitude } }); } }, "Enviar onde estou")));
    }, () => avisar("Não consegui a localização. Libere no cadeado ao lado do endereço do site."), { enableHighAccuracy: true, timeout: 15_000 });
  }

  function contato() {
    janela("Enviar contato", (corpo, fechar) => {
      const nome = h("input", { class: "cvs-campo", placeholder: "Nome", "aria-label": "Nome", maxlength: "200" }), tel = h("input", { class: "cvs-campo", type: "tel", placeholder: "Telefone com DDD", "aria-label": "Telefone com DDD" }), erro = h("p", { class: "cvs-erro", role: "alert" });
      corpo.append(buscaCliente((c) => { nome.value = c.nome; tel.value = c.telefone ?? ""; }), nome, tel, erro, h("button", { class: "cvs-acao", type: "button", onclick: () => {
        if (!nome.value.trim() || !telefoneDeEnvio(tel.value)) { erro.textContent = "Preencha o nome e o telefone com DDD."; return; }
        fechar(); mandar({ tipo: "contato", contatos: [{ nome: nome.value.trim(), telefones: [tel.value] }] });
      } }, "Enviar contato"));
    });
  }

  function modelos() {
    janela("Modelos aprovados", async (corpo, fechar) => {
      corpo.append(h("p", { class: "cvs-dica" }, "Buscando os modelos na Meta…"));
      let ms;
      try { ({ modelos: ms } = await api.conversaModelos()); } catch (e) { corpo.replaceChildren(h("p", { class: "cvs-erro", role: "alert" }, e.message)); return; }
      const lista = () => corpo.replaceChildren(...(ms.length ? [h("div", { class: "cvs-escolha" }, ms.map((m) => h("button", { type: "button", onclick: () => preencher(m) }, h("span", null, cru("b", {}, m.nome.replaceAll("_", " ")), cru("small", {}, m.corpo)))))] : [h("p", { class: "cvs-dica" }, "Nenhum modelo aprovado ainda. Eles são criados no Gerenciador do WhatsApp, na Meta.")]));
      const preencher = (m) => {
        const valores = {}, ver = h("div", { class: "cvs-modelo-ver" }), erro = h("p", { class: "cvs-erro", role: "alert" }), mostrar = () => { ver.textContent = preencherModelo(m.corpo, valores); };
        mostrar();
        corpo.replaceChildren(botao("voltar", "Voltar aos modelos", lista), ver, ...m.campos.map((k, i) => { const x = h("input", { class: "cvs-campo", placeholder: /^\d+$/.test(k) ? `Espaço ${k}` : k.replaceAll("_", " "), "aria-label": `Espaço ${k}`, maxlength: "500" }); x.addEventListener("input", () => { valores[k] = x.value.trim(); mostrar(); }); if (i === 0) setTimeout(() => x.focus()); return x; }), erro,
          h("button", { class: "cvs-acao", type: "button", onclick: () => { if (m.campos.some((k) => !valores[k])) { erro.textContent = "Preencha todos os espaços."; return; } fechar(); mandar({ tipo: "modelo", texto: null, modelo: { nome: m.nome, idioma: m.idioma, valores } }, { previa: preencherModelo(m.corpo, valores) }); } }, "Enviar modelo"));
      };
      lista();
    });
  }

  // ------------------------------------------------------------ voz
  async function gravarVoz() {
    if (gravando) return;
    btVoz.disabled = true;
    try { gravando = await gravar(); } catch (e) { btVoz.disabled = false; return avisar(e.message); }
    btVoz.disabled = false;
    if (signal.aborted) { gravando.cancelar(); return; }
    const g = gravando, tempo = h("span", { class: "cvs-gravando-tempo", role: "timer" }, "0:00"), onda = h("span", { class: "cvs-onda", "aria-hidden": "true" });
    let pausado = false;
    const fim = () => { clearInterval(tique); gravando = null; voz.hidden = true; linha.hidden = false; };
    const tique = setInterval(() => {
      tempo.textContent = relogio(g.segundos());
      if (pausado) return;
      const b = h("i"); b.style.height = `${Math.round(3 + g.volume() * 23)}px`;
      onda.append(b); if (onda.childElementCount > 60) onda.firstChild.remove();
    }, 120);
    const pausar = botao("pausa", "Pausar", () => { pausado = !pausado; if (pausado) g.pausar(); else g.continuar(); pausar.replaceChildren(ico(pausado ? "mic" : "pausa")); pausar.setAttribute("aria-label", pausado ? "Continuar" : "Pausar"); });
    voz.replaceChildren(botao("lixo", "Descartar o áudio", () => { g.cancelar(); fim(); }), h("span", { class: "cvs-ponto", "aria-hidden": "true" }), tempo, onda, pausar, botao("enviar", "Enviar o áudio", async () => {
      fim();
      try {
        const { som, segundos } = await g.parar(), arquivo = await vozParaCanal(som, canal);
        await mandar({ tipo: "audio" }, { arquivo, voz: true, segundos });
      } catch (e) { avisar(e.message); }
    }, "cvs-mandar"));
    linha.hidden = true; voz.hidden = false;
  }
  signal.addEventListener("abort", () => { gravando?.cancelar(); gravando = null; fecharMenu(); });

  /** Fora do prazo (24 h no WhatsApp, 7 dias no Instagram), a Meta so aceita modelo (WhatsApp) ou nada (Instagram). comentario = da para responder em particular uma vez. */
  function conferirJanela(comentario = false) {
    const fecha = !janelaAberta(conversa()) && !comentario;
    if (fechadaAgora === fecha) return;
    fechadaAgora = fecha;
    raiz.classList.toggle("sem-janela", fecha);
    fechada.hidden = !fecha;
    if (!gravando) linha.hidden = fecha;
    if (fecha) fechada.replaceChildren(...[h("p", null, canal === "whatsapp" ? (conversa().recebida_em ? "Passaram 24 horas da última mensagem da pessoa." : "Para começar a conversa, a Meta exige um modelo aprovado.") : conversa().recebida_em ? "Passaram 7 dias. O Instagram libera quando a pessoa escrever de novo." : "O Instagram permite uma resposta por comentário. A conversa continua quando a pessoa escrever."), canal === "whatsapp" ? h("button", { class: "cvs-acao", type: "button", onclick: modelos }, "Enviar modelo") : null].filter(Boolean));
    else crescer();
  }

  raiz.append(rapidas, painelEmoji, citada, linha, voz, fechada);
  mudou();
  requestAnimationFrame(crescer);
  return { el: raiz, responder, previa, conferirJanela, focar: () => { if (!noToque() && !linha.hidden) campo.focus(); }, inserir };
}
