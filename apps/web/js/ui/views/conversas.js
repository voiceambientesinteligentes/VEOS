// CONVERSAS: WhatsApp e Instagram na mesma tela, com o desenho do WhatsApp do computador: lista a esquerda, conversa no meio e a
// ficha do contato a direita. Consulta o servidor de tempo em tempo e troca so o que mudou (um audio tocando nao para).
import { api } from "../../data/api.js";
import { EMOJIS_RAPIDOS, ICONE_TIPO, janelaAberta, janelaLivre, nomeDaConversa, resumoDaMensagem, telefoneLegivel } from "../../domain/conversas.js";
import { buscaCliente, montarEntrada } from "../conversa_entrada.js";
import { avatar, avisar, baixar, balao, botao, cru, fecharMenu, ico, janela, menu, nomeDoDia, pararAudio, quandoNaLista, telaCheia, visto } from "../conversa_pecas.js";
import { h } from "../dom.js";
import { voltarFecha } from "../voltar.js";

const normal = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const chaveDia = (d) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

export async function telaConversas(root, _eu, signal) {
  const cs = new Map(); // id -> conversa
  let canais = [], desde = "", filtro = "tudo", etiqueta = null, arquivadas = false, aberta = null, relogioId, ultimoToque = Date.now();

  // ------------------------------------------------------------ lista
  const busca = h("input", { class: "cvs-busca", type: "search", placeholder: "Pesquisar uma conversa", "aria-label": "Pesquisar uma conversa", autocomplete: "off" }), chips = h("div", { class: "cvs-chips" }), lista = h("div", { class: "cvs-lista" });
  const btMenu = botao("pontos", "Mais opções", () => menu(btMenu, [
    ["arquivo", arquivadas ? "Voltar às conversas" : "Conversas arquivadas", () => { arquivadas = !arquivadas; desenharLista(); }],
    ...[...new Set([...cs.values()].flatMap((c) => c.etiquetas ?? []))].sort().map((e) => ["etiqueta", etiqueta === e ? `Tirar o filtro ${e}` : `Etiqueta ${e}`, () => { etiqueta = etiqueta === e ? null : e; desenharLista(); }]),
  ]));
  const lado = h("aside", { class: "cvs-lado", "aria-label": "Lista de conversas" }, h("header", null, h("h1", null, "Conversas"), botao("mais", "Nova conversa", novaConversa), btMenu), h("label", { class: "cvs-pesquisa" }, ico("buscar"), busca), chips, lista);
  const meio = h("section", { class: "cvs-meio", "aria-label": "Conversa" }), ficha = h("aside", { class: "cvs-ficha", "aria-label": "Dados do contato", hidden: true }), tela = h("div", { class: "cvs" }, lado, meio, ficha);
  busca.addEventListener("input", () => desenharLista());

  const vazio = () => h("div", { class: "cvs-vazio" }, ico("modelo"), h("h2", null, "WhatsApp e Instagram num lugar só"), h("p", null, canais.length ? "Escolha uma conversa ao lado." : "Ligue o WhatsApp e o Instagram em Integrações para começar."), canais.length ? null : h("a", { class: "cvs-acao", href: "#/integracoes" }, "Abrir Integrações"));
  function linhaDaLista(c) {
    const u = c.ultima, naoLida = c.nao_lidas > 0 || c.marcada;
    const b = h("button", { class: `cvs-item${aberta?.id === c.id ? " ativa" : ""}${naoLida ? " nova" : ""}`, type: "button", dataset: { id: c.id }, onclick: () => abrir(c.id) }, avatar(c),
      h("span", { class: "cvs-item-meio" }, h("span", { class: "cvs-item-topo" }, cru("b", {}, nomeDaConversa(c)), h("time", null, quandoNaLista(c.ultima_em))),
        h("span", { class: "cvs-item-pe" }, u?.minha ? visto(u.situacao) : null, u && ICONE_TIPO[u.tipo] ? ico(ICONE_TIPO[u.tipo]) : null, cru("span", { class: "cvs-previa-texto" }, resumoDaMensagem(u) || "Conversa nova"),
          c.silenciada ? ico("mudo") : null, c.fixada_em ? ico("fixar") : null, naoLida ? h("span", { class: "cvs-conta", "aria-label": "Não lidas" }, c.nao_lidas ? String(c.nao_lidas) : "") : null)));
    const mais = botao("baixo", "Opções da conversa", () => opcoesDaConversa(c, mais), "cvs-item-mais"), item = h("div", { class: "cvs-item-caixa" }, b, mais);
    item.addEventListener("contextmenu", (e) => { e.preventDefault(); opcoesDaConversa(c, b); });
    return item;
  }
  function desenharLista() {
    const t = normal(busca.value.trim()), num = t.replace(/\D/g, "");
    const todas = [...cs.values()], vista = todas.filter((c) => (t ? true : Boolean(c.arquivada) === arquivadas) && (filtro === "tudo" || (filtro === "novas" ? c.nao_lidas > 0 || c.marcada : c.canal === filtro)) && (!etiqueta || c.etiquetas?.includes(etiqueta))
      && (!t || normal([nomeDaConversa(c), c.nome, c.cliente, c.usuario, ...(c.etiquetas ?? []), resumoDaMensagem(c.ultima)].join(" ")).includes(t) || (num.length > 3 && c.contato.includes(num))));
    vista.sort((a, b) => Boolean(b.fixada_em) - Boolean(a.fixada_em) || String(b.ultima_em ?? "").localeCompare(String(a.ultima_em ?? "")));
    chips.replaceChildren(...[["tudo", "Tudo"], ["novas", "Não lidas"], ["whatsapp", "WhatsApp"], ["instagram", "Instagram"]].map(([k, r]) => h("button", { type: "button", "aria-pressed": String(filtro === k), onclick: () => { filtro = k; desenharLista(); } }, r)));
    const topo = lista.scrollTop, foco = lista.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    const aviso = arquivadas || etiqueta ? h("button", { class: "cvs-lista-aviso", type: "button", onclick: () => { arquivadas = false; etiqueta = null; desenharLista(); } }, ico("voltar"), cru("span", {}, etiqueta ? `Etiqueta ${etiqueta}` : "Arquivadas")) : null;
    lista.replaceChildren(...[aviso, ...vista.map(linhaDaLista), vista.length ? null : h("p", { class: "cvs-lista-vazia" }, todas.length ? "Nada com esse filtro." : "Quando alguém escrever, a conversa aparece aqui.")].filter(Boolean));
    lista.scrollTop = topo;
    if (foco) lista.querySelector(`[data-id="${foco}"]`)?.focus({ preventScroll: true });
    const novas = todas.filter((c) => c.nao_lidas > 0 && !c.silenciada && !c.arquivada).length;
    document.title = `${novas ? `(${novas}) ` : ""}Conversas · VEOS`;
  }
  async function ajustar(c, dados) {
    try {
      const r = await api.conversaAcao(c.id, "ajustar", dados);
      if (signal.aborted) return;
      cs.set(c.id, r.conversa); desenharLista();
      if (aberta?.id === c.id) aberta.atualizar();
    } catch (e) { avisar(e.message); }
  }
  function opcoesDaConversa(c, ancora) {
    menu(ancora, [
      ["arquivo", c.arquivada ? "Desarquivar" : "Arquivar", () => ajustar(c, { arquivada: !c.arquivada })],
      ["mudo", c.silenciada ? "Voltar a avisar" : "Silenciar avisos", () => ajustar(c, { silenciada: !c.silenciada })],
      ["fixar", c.fixada_em ? "Desafixar" : "Fixar no topo", () => ajustar(c, { fixada: !c.fixada_em })],
      c.nao_lidas || c.marcada ? ["feitos", "Marcar como lida", () => marcarLida(c)] : ["modelo", "Marcar como não lida", () => { if (aberta?.id === c.id) fechar(); ajustar(c, { marcada: true }); }],
    ]);
  }
  function marcarLida(c) {
    if (!c.nao_lidas && !c.marcada) return;
    cs.set(c.id, { ...c, nao_lidas: 0, marcada: false }); desenharLista();
    api.conversaAcao(c.id, "lida").catch(() => {});
  }
  function novaConversa() {
    janela("Nova conversa no WhatsApp", (corpo, fecharJanela) => {
      const nome = h("input", { class: "cvs-campo", placeholder: "Nome", "aria-label": "Nome", maxlength: "120" }), tel = h("input", { class: "cvs-campo", type: "tel", placeholder: "Telefone com DDD", "aria-label": "Telefone com DDD" }), erro = h("p", { class: "cvs-erro", role: "alert" });
      let cliente = null;
      const ir = h("button", { class: "cvs-acao", type: "button", onclick: async () => {
        ir.disabled = true; erro.textContent = "";
        try { const { id } = await api.conversaNova({ nome: nome.value.trim(), telefone: tel.value, cliente_id: cliente }); await atualizarTudo(); fecharJanela(); await abrir(id); } catch (e) { erro.textContent = e.message; ir.disabled = false; }
      } }, "Conversar");
      corpo.append(buscaCliente((c) => { cliente = c.id; nome.value = c.nome; tel.value = c.telefone ?? ""; }), nome, tel, erro, ir, h("p", { class: "cvs-dica" }, "No Instagram, a conversa só começa quando a pessoa escreve para a VOICE."));
      nome.addEventListener("input", () => { cliente = null; });
    });
  }

  // ------------------------------------------------------------ conversa aberta
  function fechar() {
    aberta?.fim.abort(); aberta = null;
    pararAudio(); fecharMenu();
    ficha.hidden = true; tela.classList.remove("com-conversa");
    meio.replaceChildren(vazio());
    history.replaceState(history.state, "", "#/conversas");
    desenharLista();
  }
  async function abrir(id) {
    if (aberta?.id === id) { tela.classList.add("com-conversa"); return; }
    if (!cs.has(id)) return;
    aberta?.fim.abort(); pararAudio(); fecharMenu(); ficha.hidden = true;
    const fim = new AbortController(), x = aberta = montarConversa(id, fim);
    signal.addEventListener("abort", () => fim.abort(), { signal: fim.signal });
    history.replaceState(history.state, "", `#/conversas?c=${id}`);
    tela.classList.add("com-conversa");
    meio.replaceChildren(...x.partes);
    desenharLista();
    await x.carregar();
  }

  function montarConversa(id, fim) {
    const c = () => cs.get(id), ms = new Map(), citadas = new Map(), nos = new Map(), dias = new Map(), renovadas = new Map();
    let temMais = false, carregando = false, novasEmbaixo = 0, comecoNovas = null;
    const rolo = h("div", { class: "cvs-rolo", tabindex: "0", "aria-label": "Mensagens" }), corpo = h("div", { class: "cvs-mensagens" }), aviso = h("p", { class: "cvs-carregando" }, "Abrindo a conversa…");
    rolo.append(aviso, corpo);
    const descer = botao("baixo", "Ir para o fim", () => aoFim(true), "cvs-descer");
    descer.hidden = true;
    const noFim = () => rolo.scrollHeight - rolo.scrollTop - rolo.clientHeight < 120;
    const aoFim = (suave = false) => { rolo.scrollTo({ top: rolo.scrollHeight, behavior: suave ? "smooth" : "instant" }); novasEmbaixo = 0; };
    rolo.addEventListener("scroll", () => {
      const f = noFim();
      if (f) novasEmbaixo = 0;
      descer.hidden = f; descer.dataset.novas = novasEmbaixo || "";
      if (rolo.scrollTop < 240) maisAntigas();
    }, { passive: true });
    // foto que termina de abrir empurra o texto: quem estava no fim continua no fim
    let colado = true;
    rolo.addEventListener("scroll", () => { colado = noFim(); }, { passive: true });
    const olho = new ResizeObserver(() => { if (colado) aoFim(); });
    olho.observe(corpo); olho.observe(rolo);
    fim.signal.addEventListener("abort", () => olho.disconnect());

    // cabecalho
    const quem = h("button", { class: "cvs-quem", type: "button", title: "Dados do contato", onclick: () => mostrarFicha() }), faixaBusca = h("div", { class: "cvs-achar", hidden: true });
    const btOp = botao("pontos", "Opções da conversa", () => menu(btOp, [["pessoa", "Dados do contato", () => mostrarFicha()], ["buscar", "Pesquisar mensagens", acharMensagem], ["mudo", c().silenciada ? "Voltar a avisar" : "Silenciar avisos", () => ajustar(c(), { silenciada: !c().silenciada })], ["arquivo", c().arquivada ? "Desarquivar" : "Arquivar", () => ajustar(c(), { arquivada: !c().arquivada })], ["fechar", "Fechar a conversa", fechar]]));
    const topo = h("header", { class: "cvs-topo" }, botao("voltar", "Voltar às conversas", fechar, "cvs-volta"), quem, botao("buscar", "Pesquisar mensagens", acharMensagem), btOp);
    let sigTopo = "";
    const desenharTopo = () => {
      const k = c(), sub = k.canal === "whatsapp" ? telefoneLegivel(k.contato) : k.usuario ? `@${k.usuario}` : "Instagram", sig = JSON.stringify([k.foto?.split("?")[0], nomeDaConversa(k), sub]);
      if (sig === sigTopo) return;
      sigTopo = sig;
      quem.replaceChildren(avatar(k), h("span", null, cru("b", {}, nomeDaConversa(k)), cru("small", {}, sub === nomeDaConversa(k) ? (k.canal === "whatsapp" ? "WhatsApp" : "Instagram") : sub)));
    };
    const entrada = montarEntrada({ conversa: c, enviar, signal: fim.signal });
    const comentarioAberto = () => c().canal === "instagram" && [...ms.values()].some((m) => m.tipo === "comentario" && !m.extra?.respondido && Date.now() - Date.parse(m.ocorrido_em) < 7 * 86_400_000);

    // ---------------- mensagens
    const ctx = {
      get c() { return c(); }, responder: entrada.responder, reenviar, acoes, irPara: (prov) => irPara((m) => m.provedor_id === prov),
      citada: (prov) => [...ms.values()].find((m) => m.provedor_id === prov) ?? citadas.get(prov) ?? null,
      renovar: async (m) => { if (m.local || Date.now() - (renovadas.get(m.id) ?? 0) < 60_000) return; renovadas.set(m.id, Date.now()); try { const r = await api.conversaMensagem(m.id); ms.delete(m.id); receber([r.mensagem]); } catch (e) { avisar(e.message); } },
    };
    /** Junta o que chegou ao que ja esta na tela, sem trocar o link de um arquivo que ja abriu. */
    function receber(novas) {
      let chegou = 0;
      for (const m of novas) {
        if (m.chave && ms.has(m.chave)) ms.delete(m.chave); // a copia provisoria sai quando a do servidor chega
        const antes = ms.get(m.id);
        if (antes && antes.atualizado_em > m.atualizado_em) continue;
        if (antes) m.midia = m.midia.map((x) => ({ ...x, link: antes.midia.find((y) => y.caminho && y.caminho === x.caminho)?.link ?? x.link }));
        else if (!m.minha) chegou++;
        ms.set(m.id, m);
      }
      desenhar(chegou);
    }
    function desenhar(chegou = 0) {
      const embaixo = colado || noFim(), ordem = [...ms.values()].sort((a, b) => a.ocorrido_em.localeCompare(b.ocorrido_em)), fila = [], vivos = new Set();
      let dia = "", quemFalou = null;
      for (const m of ordem) {
        const d = chaveDia(m.ocorrido_em);
        if (d !== dia) { dia = d; quemFalou = null; if (!dias.has(d)) dias.set(d, h("div", { class: "cvs-dia" }, h("span"))); const n = dias.get(d); n.firstChild.textContent = nomeDoDia(m.ocorrido_em); fila.push(n); }
        if (m.id === comecoNovas) { fila.push(faixaNovas); quemFalou = null; }
        // so a situacao mudou (enviada, entregue, lida): troca os risquinhos e deixa o resto como esta
        const sig = JSON.stringify([m.tipo, m.texto, m.midia.map((x) => [x.caminho, x.link, x.erro]), m.extra, m.resposta_a, m.reacoes, m.favorita, m.situacao === "falhou", m.erro, c().canal]);
        let n = nos.get(m.id);
        if (n?.sig !== sig) { const el = balao(m, ctx); n?.el.replaceWith(el); n = { el, sig, situacao: m.situacao }; nos.set(m.id, n); } else if (n.situacao !== m.situacao) { n.situacao = m.situacao; n.el.querySelector(".cvs-visto")?.replaceWith(visto(m.situacao)); }
        n.el.classList.toggle("ponta", quemFalou !== m.minha);
        quemFalou = m.minha; vivos.add(m.id); fila.push(n.el);
      }
      for (const [k, n] of nos) if (!vivos.has(k)) { n.el.remove(); nos.delete(k); }
      const querem = new Set(fila);
      for (const n of [...corpo.children]) if (!querem.has(n)) n.remove();
      fila.forEach((n, i) => { if (corpo.children[i] !== n) corpo.insertBefore(n, corpo.children[i] ?? null); });
      aviso.hidden = ms.size > 0;
      if (!ms.size) aviso.textContent = "Nenhuma mensagem ainda.";
      if (embaixo) aoFim(); else if (chegou) { novasEmbaixo += chegou; descer.hidden = false; descer.dataset.novas = novasEmbaixo; }
    }
    const faixaNovas = h("div", { class: "cvs-dia cvs-novas" }, h("span", null, "Não lidas"));
    async function carregar() {
      const novas = c().nao_lidas;
      desenharTopo(); entrada.conferirJanela();
      try {
        const r = await api.conversa(id);
        if (fim.signal.aborted) return;
        temMais = r.tem_mais;
        for (const m of r.citadas) citadas.set(m.provedor_id, m);
        const dele = r.mensagens.filter((m) => !m.minha);
        if (novas) comecoNovas = dele[Math.min(novas, dele.length) - 1]?.id ?? null;
        receber(r.mensagens);
        entrada.conferirJanela(comentarioAberto());
        if (comecoNovas && novas > 8) { faixaNovas.scrollIntoView({ block: "center", behavior: "instant" }); colado = noFim(); } else aoFim();
        marcarLida(c()); entrada.focar();
      } catch (e) {
        if (fim.signal.aborted) return;
        aviso.replaceChildren(cru("span", {}, e.message), h("button", { class: "cvs-acao", type: "button", onclick: () => { aviso.textContent = "Abrindo a conversa…"; carregar(); } }, "Tentar de novo"));
      }
    }
    async function maisAntigas() {
      if (!temMais || carregando || !ms.size) return false;
      carregando = true;
      try {
        const primeira = [...ms.values()].reduce((a, b) => (a.ocorrido_em < b.ocorrido_em ? a : b)), r = await api.conversa(id, { antes: primeira.ocorrido_em });
        if (fim.signal.aborted) return false;
        temMais = r.tem_mais;
        for (const m of r.citadas) citadas.set(m.provedor_id, m);
        const resto = rolo.scrollHeight - rolo.scrollTop;
        colado = false;
        for (const m of r.mensagens) if (!ms.has(m.id)) ms.set(m.id, m);
        desenhar();
        rolo.scrollTop = rolo.scrollHeight - resto;
        return r.mensagens.length > 0;
      } catch { return false; } finally { carregando = false; }
    }
    async function irPara(achar) {
      let m = [...ms.values()].find(achar);
      for (let i = 0; !m && i < 40; i++) { if (carregando) { await new Promise((r) => setTimeout(r, 150)); continue; } if (!(await maisAntigas())) break; m = [...ms.values()].find(achar); }
      const el = m && nos.get(m.id)?.el;
      if (!el) return avisar("Não achei essa mensagem na conversa.");
      colado = false;
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.classList.remove("destaque"); void el.offsetWidth; el.classList.add("destaque");
    }
    function acharMensagem() {
      const campo = h("input", { class: "cvs-campo", type: "search", placeholder: "Pesquisar nesta conversa", "aria-label": "Pesquisar nesta conversa" }), achados = h("div", { class: "cvs-escolha" });
      let espera;
      const fecharBusca = () => { faixaBusca.hidden = true; faixaBusca.replaceChildren(); };
      campo.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(async () => {
        const t = campo.value.trim();
        if (t.length < 2) return achados.replaceChildren();
        try {
          const r = await api.conversa(id, { busca: t });
          if (campo.value.trim() !== t) return;
          achados.replaceChildren(...(r.mensagens.length ? r.mensagens.map((m) => h("button", { type: "button", onclick: () => { fecharBusca(); irPara((x) => x.id === m.id); } }, h("span", null, h("small", null, `${m.minha ? "Você" : ""} ${quandoNaLista(m.ocorrido_em)}`.trim()), cru("span", {}, resumoDaMensagem(m))))) : [h("p", null, "Nada encontrado.")]));
        } catch (e) { achados.replaceChildren(cru("p", {}, e.message)); }
      }, 300); });
      campo.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); fecharBusca(); } });
      faixaBusca.replaceChildren(h("div", null, campo, botao("fechar", "Fechar a pesquisa", fecharBusca)), achados);
      faixaBusca.hidden = false; campo.focus();
    }

    // ---------------- enviar
    /** Aparece na hora como "enviando"; se a internet cair, "Tentar de novo" repete com a mesma chave. */
    async function enviar(corpo, extra = {}) {
      const chave = crypto.randomUUID(), { arquivo, url, voz, segundos, previa } = extra, agora = new Date().toISOString(), citada = corpo.resposta_a ? ms.get(corpo.resposta_a) : null;
      const { resposta_a, ...resto } = corpo, vai = { ...resto, ...(resposta_a && /^[0-9a-f-]{36}$/.test(resposta_a) && !citada?.local ? { resposta_a } : {}) };
      const tmp = { id: chave, local: true, minha: true, tipo: corpo.tipo, texto: corpo.texto ?? previa ?? null, midia: arquivo ? [{ tipo: corpo.tipo, nome: arquivo.name, tamanho: arquivo.size, voz, segundos, link: url ?? URL.createObjectURL(arquivo) }] : [], extra: corpo.local ?? (corpo.contatos ? { contatos: corpo.contatos } : {}), resposta_a: citada?.provedor_id ?? null, reacoes: {}, situacao: "enviando", ocorrido_em: agora, atualizado_em: agora };
      let subiu = null;
      tmp.tentar = async () => {
        ms.set(chave, { ...tmp, situacao: "enviando", erro: null }); colado = true; desenhar();
        try {
          if (arquivo && !subiu) subiu = { ...(await api.conversaArquivo(id, corpo.tipo, arquivo)), voz, segundos };
          const { mensagem } = await api.conversaAcao(id, "enviar", { ...vai, ...(subiu ? { midia: subiu } : {}) }, chave);
          ms.delete(chave);
          if (mensagem.situacao !== "falhou") comecoNovas = null;
          receber([mensagem]);
        } catch (e) { if (ms.has(chave)) { ms.set(chave, { ...tmp, situacao: "falhou", erro: e.message }); desenhar(); } }
        ultimoToque = Date.now(); if (!signal.aborted) agendar(800);
      };
      await tmp.tentar();
    }
    async function reenviar(m) {
      if (m.tentar) return m.tentar();
      const x = m.midia?.[0], citada = [...ms.values()].find((y) => y.provedor_id && y.provedor_id === m.resposta_a), chave = crypto.randomUUID();
      // arquivo que veio de outra conversa (encaminhado) segue pelo mesmo caminho do encaminhar
      const corpo = m.extra?.encaminhada ? { encaminhar: m.id } : { tipo: m.tipo, texto: m.tipo === "contato" ? null : m.texto, ...(x ? { midia: x } : {}), ...(m.tipo === "local" ? { local: m.extra } : {}), ...(m.tipo === "contato" ? { contatos: m.extra.contatos } : {}), ...(citada ? { resposta_a: citada.id } : {}),
        ...(m.tipo === "modelo" ? { modelo: { ...m.extra.modelo, valores: Object.fromEntries(m.extra.modelo.valores.map((v, i) => [v.nome ?? String(i + 1), v.valor])) } } : {}) };
      try {
        const r = await api.conversaAcao(id, "enviar", corpo, chave);
        await api.conversaAcao(id, "marcar", { mensagem: m.id, oculta: true });
        ms.delete(m.id); receber([r.mensagem]);
      } catch (e) { avisar(e.message); }
    }

    // ---------------- acoes da mensagem
    async function reagir(m, emoji) {
      const antes = ms.get(m.id), mesma = antes.reacoes?.minha === emoji, { minha: _x, ...outras } = antes.reacoes ?? {};
      ms.set(m.id, { ...antes, reacoes: mesma ? outras : { ...outras, minha: emoji } }); desenhar();
      try { await api.conversaAcao(id, "reagir", { mensagem: m.id, emoji: mesma ? "" : emoji }); } catch (e) { ms.set(m.id, antes); desenhar(); avisar(e.message); }
    }
    async function marcar(m, dados) {
      try {
        await api.conversaAcao(id, "marcar", { mensagem: m.id, ...dados });
        if (dados.oculta) ms.delete(m.id); else ms.set(m.id, { ...ms.get(m.id), ...dados });
        desenhar();
      } catch (e) { avisar(e.message); }
    }
    function acoes(m, ancora) {
      if (m.local) return m.situacao === "falhou" ? menu(ancora, [["repetir", "Tentar de novo", () => m.tentar()], ["lixo", "Tirar da tela", () => { ms.delete(m.id); desenhar(); }]]) : undefined;
      const x = m.midia?.find((y) => y.link), reage = m.provedor_id && !["apagada", "comentario"].includes(m.tipo) && janelaLivre(c());
      const emojis = c().canal === "instagram" ? ["❤️"] : EMOJIS_RAPIDOS; // pela API, o Instagram so recebe o coracao
      menu(ancora, [
        reage && h("div", { class: "cvs-reagir" }, emojis.map((e) => h("button", { type: "button", "aria-label": `Reagir com ${e}`, "aria-pressed": String(m.reacoes?.minha === e), onclick: () => { fecharMenu(); reagir(m, e); } }, e))),
        m.provedor_id && m.tipo !== "apagada" && ["responder", "Responder", () => entrada.responder(m)],
        m.texto && ["copiar", "Copiar", () => navigator.clipboard.writeText(m.texto).then(() => avisar("Copiado."), () => avisar("Não consegui copiar."))],
        x && ["baixar", "Baixar", () => baixar(x, x.tipo)],
        !["apagada", "outro", "historia", "publicacao"].includes(m.tipo) && ["encaminhar", "Encaminhar", () => encaminhar(m)],
        ["estrela", m.favorita ? "Tirar dos favoritos" : "Favoritar", () => marcar(m, { favorita: !m.favorita })],
        ["lixo", "Apagar só aqui", () => apagar(m)],
      ]);
    }
    function apagar(m) {
      janela("Apagar esta mensagem?", (cx, fecharJanela) => cx.append(h("p", { class: "cvs-dica" }, "Ela sai do VEOS. A pessoa continua vendo a mensagem no celular dela."), h("button", { class: "cvs-acao", type: "button", onclick: () => { fecharJanela(); marcar(m, { oculta: true }); } }, "Apagar só aqui")));
    }
    function encaminhar(m) {
      janela("Encaminhar para", (cx, fecharJanela) => {
        const campo = h("input", { class: "cvs-campo", type: "search", placeholder: "Pesquisar conversa", "aria-label": "Pesquisar conversa" }), opcoes = h("div", { class: "cvs-escolha" });
        const ver = () => {
          const t = normal(campo.value), podem = [...cs.values()].filter((k) => janelaAberta(k) && normal(nomeDaConversa(k)).includes(t));
          opcoes.replaceChildren(...(podem.length ? podem.map((k) => h("button", { type: "button", onclick: async () => {
            fecharJanela();
            try { const r = await api.conversaAcao(k.id, "enviar", { encaminhar: m.id }); if (r.mensagem.situacao === "falhou") return avisar(r.mensagem.erro); if (k.id === id) receber([r.mensagem]); avisar("Encaminhada."); agendar(300); } catch (e) { avisar(e.message); }
          } }, avatar(k), cru("b", {}, nomeDaConversa(k)))) : [h("p", null, "Nenhuma conversa no prazo para responder.")]));
        };
        campo.addEventListener("input", ver);
        cx.append(campo, opcoes); ver();
      });
    }

    // ---------------- ficha do contato
    function mostrarFicha() {
      if (!ficha.hidden) { ficha.hidden = true; return; }
      desenharFicha(); ficha.hidden = false;
    }
    function desenharFicha() {
      const k = c(), nome = h("input", { class: "cvs-campo", value: k.apelido ?? "", placeholder: k.nome || "Nome", "aria-label": "Nome", maxlength: "120" }), nota = h("textarea", { class: "cvs-campo", rows: "3", placeholder: "Anotação interna", "aria-label": "Anotação interna", maxlength: "4000" }), nova = h("input", { class: "cvs-campo", placeholder: "Nova etiqueta", "aria-label": "Nova etiqueta", maxlength: "40" });
      nota.value = k.nota ?? "";
      nome.addEventListener("change", () => ajustar(c(), { apelido: nome.value }));
      nota.addEventListener("change", () => ajustar(c(), { nota: nota.value }));
      const etiquetas = h("div", { class: "cvs-etiquetas" }), mudarEtiquetas = async (es) => { await ajustar(c(), { etiquetas: es }); verEtiquetas(); };
      const verEtiquetas = () => etiquetas.replaceChildren(...(c().etiquetas ?? []).map((e) => h("button", { type: "button", "aria-label": `Tirar a etiqueta ${e}`, onclick: () => mudarEtiquetas(c().etiquetas.filter((y) => y !== e)) }, cru("span", {}, e), ico("fechar"))));
      verEtiquetas();
      nova.addEventListener("keydown", (e) => { if (e.key === "Enter" && nova.value.trim()) { e.preventDefault(); mudarEtiquetas([...(c().etiquetas ?? []), nova.value.trim()]); nova.value = ""; } });
      const cliente = h("div"), verCliente = () => cliente.replaceChildren(...(c().cliente_id ? [h("div", { class: "cvs-cliente" }, cru("a", { href: `#/clientes/${c().cliente_id}` }, c().cliente || "Abrir cliente"), botao("fechar", "Desligar do cliente", async () => { await ajustar(c(), { cliente_id: null }); verCliente(); }))] : [buscaCliente(async (y) => { await ajustar(c(), { cliente_id: y.id }); verCliente(); }, "Ligar a um cliente do VEOS")]));
      verCliente();
      const arquivos = h("div", { class: "cvs-arquivos" }, h("p", { class: "cvs-dica" }, "Buscando…"));
      ficha.replaceChildren(h("header", null, botao("fechar", "Fechar", () => { ficha.hidden = true; }), h("strong", null, "Dados do contato")),
        h("div", { class: "cvs-ficha-corpo" }, avatar(k, true), cru("h2", {}, nomeDaConversa(k)), cru("p", { class: "cvs-ficha-sub" }, k.canal === "whatsapp" ? telefoneLegivel(k.contato) : k.usuario ? `@${k.usuario}` : "Instagram"),
          h("h3", null, "Nome no VEOS"), nome, h("h3", null, "Cliente"), cliente, h("h3", null, "Etiquetas"), etiquetas, nova, h("h3", null, "Anotação"), nota, h("h3", null, "Fotos e documentos"), arquivos));
      api.conversaArquivos(id).then(({ mensagens }) => {
        if (fim.signal.aborted) return;
        const xs = mensagens.flatMap((m) => m.midia.filter((y) => y.link).map((y) => [m, y])), docs = xs.filter(([, y]) => y.tipo === "documento");
        arquivos.replaceChildren(...(xs.length ? [h("div", { class: "cvs-grade" }, xs.filter(([, y]) => y.tipo !== "documento").map(([m, y]) => h("button", { type: "button", "aria-label": y.tipo === "video" ? "Abrir o vídeo" : "Abrir a foto", onclick: () => telaCheia(y, m.texto, () => baixar(y, y.tipo)) }, y.tipo === "video" ? h("video", { src: `${y.link}#t=0.1`, preload: "metadata", muted: true }) : h("img", { src: y.link, alt: "", loading: "lazy" })))),
          ...docs.map(([, y]) => h("button", { class: "cvs-doc", type: "button", onclick: () => baixar(y, "documento") }, ico("documento"), cru("span", {}, y.nome || "Documento"), ico("baixar")))] : [h("p", { class: "cvs-dica" }, "Nada por aqui ainda.")]));
      }, (e) => arquivos.replaceChildren(cru("p", { class: "cvs-erro" }, e.message)));
    }

    // arrastar arquivos para cima da conversa
    const palco = h("div", { class: "cvs-palco" }, rolo, descer);
    for (const ev of ["dragenter", "dragover"]) meio.addEventListener(ev, (e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); palco.classList.add("soltar"); } }, { signal: fim.signal });
    meio.addEventListener("dragleave", (e) => { if (!meio.contains(e.relatedTarget)) palco.classList.remove("soltar"); }, { signal: fim.signal });
    meio.addEventListener("drop", (e) => { palco.classList.remove("soltar"); const fs = [...(e.dataTransfer?.files ?? [])]; if (fs.length) { e.preventDefault(); entrada.previa(fs); } }, { signal: fim.signal });
    return { id, fim, partes: [topo, faixaBusca, palco, entrada.el], carregar, receber, atualizar: () => { desenharTopo(); entrada.conferirJanela(comentarioAberto()); } };
  }

  // ------------------------------------------------------------ o que mudou no servidor
  async function atualizarTudo() {
    const x = aberta, r = await api.conversas(desde, x?.id ?? "");
    if (signal.aborted) return;
    desde = r.agora;
    if (r.canais) canais = r.canais;
    for (const c of r.conversas) {
      const antes = cs.get(c.id);
      if (c.foto && antes?.foto && antes.foto.split("?")[0] === c.foto.split("?")[0]) c.foto = antes.foto; // mesmo arquivo: nao pisca
      cs.set(c.id, c);
    }
    if (x && x === aberta) {
      if (r.mensagens.length) x.receber(r.mensagens);
      x.atualizar();
      const c = cs.get(x.id);
      if (document.visibilityState === "visible" && c.nao_lidas) marcarLida(c);
    }
    if (r.conversas.length) { ultimoToque = Date.now(); desenharLista(); }
  }
  let rodando = false;
  function agendar(ms) { clearTimeout(relogioId); if (!signal.aborted && document.visibilityState === "visible") relogioId = setTimeout(rodada, ms); }
  async function rodada() {
    if (rodando) return;
    rodando = true;
    try { await atualizarTudo(); tela.classList.remove("sem-rede"); } catch (e) { if (e.status === 401) { signal.aborted || location.reload(); return; } tela.classList.add("sem-rede"); } finally { rodando = false; }
    agendar(Date.now() - ultimoToque < 180_000 ? 4000 : 15_000); // conversa parada: pergunta menos
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { ultimoToque = Date.now(); rodada(); } else clearTimeout(relogioId); }, { signal });
  for (const ev of ["pointerdown", "keydown"]) tela.addEventListener(ev, () => { ultimoToque = Date.now(); }, { signal, passive: true });
  tela.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented && aberta && !document.querySelector("dialog[open]")) fechar(); });
  signal.addEventListener("abort", () => { clearTimeout(relogioId); pararAudio(); fecharMenu(); });
  // botao voltar do Android: fecha a ficha, depois a conversa
  voltarFecha(tela, () => tela.classList.contains("com-conversa") && matchMedia("(max-width: 860px)").matches, fechar, signal);

  await atualizarTudo();
  if (signal.aborted) return;
  meio.append(vazio());
  root.append(tela, h("p", { class: "cvs-semrede", role: "status" }, "Sem conexão. Tentando de novo…"));
  desenharLista();
  const pedida = new URLSearchParams(location.hash.split("?")[1] ?? "").get("c");
  if (pedida) await abrir(pedida);
  agendar(4000);
}
