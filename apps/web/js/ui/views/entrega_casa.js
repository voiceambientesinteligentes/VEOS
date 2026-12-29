// ENTREGA DA CASA (aba da pasta do imóvel): uma frase diz se dá para finalizar. Sem o backup não finaliza, e o botão leva direto a ele
// (a única trava; o resto é aviso). Daqui saem também o guia do cliente (link, prévia e PDF) e o ajuste da planta em que ele toca.
import { api } from "../../data/api.js";
import { hojeSP as hoje } from "../../domain/dia.js";
import { ajeitar, CONFERIR_SEMPRE, conferirNoComodo, entregaVazia, finalizarEntrega, garantiaAte, guiaDaCasa, plantaDaCasa, totalDeFrases, travaDaEntrega } from "../../domain/entrega_casa.js";
import { formatDateTime } from "../../domain/format.js";
import { clear, errorNotice, field, h } from "../dom.js";
import { desenharPlanta, guiaInterativo, posicionar } from "../guia_casa.js";

const dataBR = (d) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "");
const frase = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const botao = (texto, cls = "ghost", ao = null) => { const b = h("button", { class: `btn btn-${cls}`, type: "button" }, texto); if (ao) b.addEventListener("click", ao); return b; };
const plantasDaCasa = (d) => d.arquivos.filter((a) => a.tipo === "Planta" && a.na_nuvem && !a.detalhe.arquivado && /^image\/(png|jpeg|webp)$/.test(a.mime ?? ""));
async function enderecoDoFundo(id, d, sha) {
  const a = sha && plantasDaCasa(d).find((x) => x.sha256 === sha);
  return a ? (await api.instalacaoAcao(id, `arquivos/${a.id}/link`)).url : "";
}

/** ctx: { id, editar, tela (sobrevive ao redesenho), ficha(), trocar(ficha), d(), salvar(agora), recarregar(), dizer(texto), irPara(aba) } */
export function verEntregaCasa(ctx) {
  const raiz = h("div", { class: "stack" }), { editar, tela, id } = ctx;
  tela.abertos ??= new Set(["conferir"]);
  const entrega = () => { const f = ctx.ficha(); f.entrega ??= entregaVazia(); return f.entrega; };
  const dobra = (nome, titulo, lado, ...conteudo) => {
    const el = h("details", { class: "in-fase", open: tela.abertos.has(nome) }, h("summary", null, h("strong", null, titulo), h("span", { class: "muted" }, lado)), conteudo);
    el.addEventListener("toggle", () => { if (el.open) tela.abertos.add(nome); else tela.abertos.delete(nome); });
    return el;
  };
  const doGuia = () => guiaDaCasa({ titulo: ctx.d().instalacao.imovel.nome, ficha: ctx.ficha() });

  // ---- dá para finalizar?
  function verSituacao(guia) {
    const f = ctx.ficha(), t = travaDaEntrega(f, ctx.d().arquivos), feita = f.etapa === "Aceita", faltam = guia.comodos.filter((c) => !f.entrega?.conferidos?.[c.id]).map((c) => c.nome);
    const backup = () => botao("Fazer o backup", "primary", () => ctx.irPara("backup"));
    if (t && !feita) return h("section", { class: "in-situacao sem" }, h("h2", null, t.titulo), h("p", null, "Sem ele a entrega não é finalizada e o link do cliente não sai. Falta:"), h("ul", null, t.faltas.map((x) => h("li", null, frase(x)))), h("div", { class: "row" }, editar ? backup() : null));
    if (feita) {
      const em = h("input", { class: "input", type: "date", id: "en-data", value: f.entrega?.entregue_em ?? "", max: hoje(), disabled: !editar });
      em.addEventListener("change", () => { entrega().entregue_em = em.value; ctx.salvar(); desenhar(); });
      const ate = garantiaAte(f.entrega?.entregue_em);
      return h("section", { class: "in-situacao completo" }, h("h2", null, "Entrega finalizada"), field("en-data", "Entregue em", em, ate ? `Garantia até ${dataBR(ate)}` : "Informe o dia para a garantia"),
        t ? h("p", { class: "notice" }, `${t.titulo}: esta casa foi aceita antes da regra do backup.`) : null, t && editar ? h("div", { class: "row" }, backup()) : null);
    }
    const finalizar = botao("Finalizar entrega", "primary", async () => { finalizar.disabled = true; ctx.trocar(finalizarEntrega(ctx.ficha(), { hoje: hoje(), por: ctx.d().eu })); await ctx.salvar(true); desenhar(); });
    return h("section", { class: "in-situacao completo" }, h("h2", null, "Pronta para finalizar"),
      h("p", null, faltam.length ? `O backup está completo. Ainda sem conferir: ${faltam.slice(0, 6).join(", ")}${faltam.length > 6 ? ` e mais ${faltam.length - 6}` : ""}.` : "O backup está completo e os ambientes foram conferidos."), editar ? h("div", { class: "row" }, finalizar) : null);
  }

  // ---- ambiente por ambiente
  function verConferencia(guia) {
    const f = ctx.ficha(), feitos = guia.comodos.filter((c) => f.entrega?.conferidos?.[c.id]).length;
    return dobra("conferir", "Conferir cada ambiente", `${feitos} de ${guia.comodos.length}`,
      guia.comodos.length ? h("p", { class: "field-hint" }, CONFERIR_SEMPRE) : null,
      guia.comodos.map((c) => {
        const ja = f.entrega?.conferidos?.[c.id], m = h("input", { type: "checkbox", checked: Boolean(ja), disabled: !editar });
        m.addEventListener("change", () => { const e = entrega(); if (m.checked) e.conferidos[c.id] = { em: hoje(), por: ctx.d().eu }; else delete e.conferidos[c.id]; ctx.salvar(); desenhar(); });
        return h("label", { class: "in-marca" }, m, h("span", null, h("strong", null, c.nome), h("small", null, ja?.em ? `Conferido em ${dataBR(ja.em)}${ja.por ? ` por ${ja.por}` : ""}` : frase(conferirNoComodo(c).join(" · ")))));
      }),
      guia.comodos.length ? null : h("p", { class: "result-empty" }, "Nenhum ambiente ainda. Diga o ambiente de cada aparelho em Equipamentos."),
      guia.a_confirmar.length && feitos < guia.comodos.length ? h("p", { class: "field-hint" }, `${guia.a_confirmar.length} frases saíram do nome do aparelho na Alexa. Se alguma não funcionar na casa, escreva a certa em Equipamentos, no campo Frase que funciona.`) : null);
  }

  // ---- o guia que fica com o cliente
  function verGuia(guia) {
    const d = ctx.d(), ligado = d.guia?.ativo, travado = Boolean(travaDaEntrega(ctx.ficha(), d.arquivos)), saida = h("div", { class: "stack-s", role: "status" });
    const nome = h("input", { class: "input", type: "text", id: "en-titulo", maxlength: 80, autocomplete: "off", value: ctx.ficha().entrega?.titulo ?? "", placeholder: d.instalacao.imovel.nome, disabled: !editar });
    nome.addEventListener("change", () => { entrega().titulo = nome.value.trim(); ctx.salvar(); });
    const pedir = async (acao) => {
      clear(saida);
      try {
        const r = await api.instalacaoAcao(id, acao);
        d.guia = r.guia;
        if (acao === "guia/desligar") { desenhar(); ctx.dizer("Link desligado"); return; }
        const campo = h("input", { class: "input", type: "text", readonly: true, value: r.link, id: "en-link" });
        campo.addEventListener("focus", () => campo.select());
        const copiado = await navigator.clipboard?.writeText(r.link).then(() => true, () => false);
        saida.append(field("en-link", "Link do cliente", campo, copiado ? "Copiado. Cole na conversa com o cliente." : "Toque para selecionar e copie."));
      } catch (e) { saida.append(errorNotice(e.message)); }
    };
    const trocar = botao("Trocar o link", "ghost", () => { if (confirm("Trocar o link? O que está com o cliente para de abrir.")) pedir("guia/trocar"); });
    const desligar = botao("Desligar o link", "ghost", () => { if (confirm("Desligar o link? O cliente não abre mais o guia por ele.")) pedir("guia/desligar"); });
    return dobra("guia", "Guia do cliente", ligado ? `aberto ${d.guia.acessos} ${d.guia.acessos === 1 ? "vez" : "vezes"}` : `${totalDeFrases(guia)} frases`,
      h("p", null, "As frases de cada ambiente e a planta em que o cliente toca. Abre no celular dele, sem senha."),
      field("en-titulo", "Nome no guia", nome),
      h("div", { class: "row" }, h("a", { class: "btn btn-ghost", href: `#/instalacoes/${id}/guia` }, "Ver como o cliente vê"), editar && !travado ? botao(ligado ? "Copiar o link" : "Criar o link", "linha", () => pedir("guia")) : null, editar && ligado && !travado ? trocar : null, editar && ligado ? desligar : null), saida,
      travado ? h("p", { class: "field-hint" }, "O link sai depois do backup.") : null,
      ligado && d.guia.ultimo_acesso ? h("p", { class: "field-hint" }, `Aberto pela última vez em ${formatDateTime(d.guia.ultimo_acesso)}.`) : null,
      guia.fora.length ? h("p", { class: "field-hint" }, `Fora do guia, por segurança: ${guia.fora.join(", ")}. Explique pessoalmente.`) : null);
  }

  // ---- a planta em que ele toca
  function verPlanta() {
    const lista = plantaDaCasa(ctx.ficha()), quadro = h("div", { class: "en-quadro" }), lado = h("div", { class: "stack-s", "aria-live": "polite" });
    if (!lista.length) return dobra("planta", "Planta do guia", "sem ambientes", h("p", { class: "result-empty" }, "Os ambientes vêm de Equipamentos."));
    let botoes = new Map();
    const guardar = () => { entrega().comodos = lista.map(({ nome, x, y, w, h: a, oculto }) => ({ nome, x, y, w, h: a, ...(oculto ? { oculto: true } : {}) })); ctx.salvar(); };
    // encosta na parede vizinha quando chega perto
    const linhas = (c, eixo, tam) => [0, 100, ...lista.filter((o) => o !== c).flatMap((o) => [o[eixo], o[eixo] + o[tam]])];
    const ima = (v, ls) => ls.find((l) => Math.abs(l - v) <= 1.8) ?? Math.round(v);
    const mover = (c, x, y) => { const lx = linhas(c, "x", "w"), ly = linhas(c, "y", "h"), px = ima(x, lx), py = ima(y, ly), dx = ima(x + c.w, lx) - c.w, dy = ima(y + c.h, ly) - c.h; Object.assign(c, ajeitar({ ...c, x: lx.includes(px) ? px : dx, y: ly.includes(py) ? py : dy })); };
    const esticar = (c, w, a) => Object.assign(c, ajeitar({ ...c, w: Math.min(100 - c.x, ima(c.x + w, linhas(c, "x", "w")) - c.x), h: Math.min(100 - c.y, ima(c.y + a, linhas(c, "y", "h")) - c.y) }));
    const alca = h("span", { class: "en-alca", "aria-hidden": "true" });
    const marcar = () => {
      const c = lista.find((x) => x.id === tela.comodo) ?? null;
      for (const [k, b] of botoes) { const o = lista.find((x) => x.id === k); b.setAttribute("aria-pressed", String(k === c?.id)); b.classList.toggle("en-oculto", o.oculto); }
      alca.remove();
      if (!c) { clear(lado).append(h("p", { class: "field-hint" }, "Toque em um ambiente para mudar o lugar e o tamanho.")); return; }
      if (editar) botoes.get(c.id).append(alca);
      const esconder = h("input", { type: "checkbox", checked: c.oculto, disabled: !editar });
      esconder.addEventListener("change", () => { c.oculto = esconder.checked; guardar(); marcar(); });
      clear(lado).append(h("p", { class: "field-hint" }, h("strong", null, c.nome), ". Arraste para mudar de lugar e puxe o canto para o tamanho. No teclado: setas movem, Shift e setas mudam o tamanho."), h("label", { class: "in-marca" }, esconder, h("span", null, "Não mostrar no guia")));
    };
    function ligar(b, c) {
      b.addEventListener("click", () => { tela.comodo = c.id; marcar(); });
      if (!editar) return;
      b.addEventListener("pointerdown", (e) => {
        if (e.button || (e.pointerType !== "mouse" && tela.comodo !== c.id)) return; // no dedo, o primeiro toque escolhe; o segundo arrasta
        const r = b.parentElement.getBoundingClientRect(), puxa = e.target === alca, de = { ...c }, x0 = e.clientX, y0 = e.clientY;
        let andou = false;
        tela.comodo = c.id;
        const vai = (m) => { const dx = ((m.clientX - x0) / r.width) * 100, dy = ((m.clientY - y0) / r.height) * 100; if (!andou && Math.hypot(m.clientX - x0, m.clientY - y0) < 4) return; andou = true; if (puxa) esticar(c, de.w + dx, de.h + dy); else mover(c, de.x + dx, de.y + dy); posicionar(b, c); };
        const fim = () => { b.removeEventListener("pointermove", vai); b.removeEventListener("pointerup", fim); b.removeEventListener("pointercancel", fim); if (andou) guardar(); };
        b.setPointerCapture(e.pointerId); b.addEventListener("pointermove", vai); b.addEventListener("pointerup", fim); b.addEventListener("pointercancel", fim);
      });
      b.addEventListener("keydown", (e) => {
        const [dx, dy] = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key] ?? [];
        if (dx === undefined) return;
        e.preventDefault(); tela.comodo = c.id;
        Object.assign(c, ajeitar(e.shiftKey ? { ...c, w: Math.min(100 - c.x, c.w + dx), h: Math.min(100 - c.y, c.h + dy) } : { ...c, x: c.x + dx, y: c.y + dy }));
        posicionar(b, c); marcar(); guardar();
      });
    }
    const desenho = (fundo) => { const p = desenharPlanta(lista, { fundo, rotulo: "Planta do guia: arrume os ambientes" }); botoes = p.botoes; for (const c of lista) ligar(botoes.get(c.id), c); clear(quadro).append(p.el); marcar(); };
    const imagens = plantasDaCasa(ctx.d()), sha = ctx.ficha().entrega?.fundo ?? "";
    const fundo = h("select", { class: "select", id: "en-fundo", disabled: !editar }, h("option", { value: "", selected: !sha }, "Desenho simples"), imagens.map((a) => h("option", { value: a.sha256, selected: a.sha256 === sha }, a.nome)));
    const abrir = async () => { desenho(""); try { const u = await enderecoDoFundo(id, ctx.d(), ctx.ficha().entrega?.fundo); if (u) desenho(u); } catch (e) { lado.append(errorNotice(e.message)); } };
    fundo.addEventListener("change", () => { entrega().fundo = fundo.value; ctx.salvar(); abrir(); });
    const refazer = botao("Voltar ao desenho inicial", "ghost", () => { if (!confirm("Desfazer os lugares e tamanhos que foram ajustados?")) return; entrega().comodos = []; tela.comodo = null; ctx.salvar(); desenhar(); });
    abrir();
    return dobra("planta", "Planta do guia", ctx.ficha().entrega?.comodos?.length ? "ajustada" : "desenho inicial", h("p", { class: "field-hint" }, "É ilustrativa, sem medidas: ponha cada ambiente perto do lugar real."),
      imagens.length ? field("en-fundo", "Fundo", fundo) : null, h("div", { class: "gc en-folha" }, quadro), lado, editar && ctx.ficha().entrega?.comodos?.length ? h("div", { class: "row" }, refazer) : null);
  }

  // ---- a ordem do dia da entrega (o mesmo playbook que a IA segue)
  function verRoteiro() {
    const corpo = h("div", { class: "stack-s" }), el = dobra("roteiro", "Passo a passo da entrega", "quem faz e em que ordem", corpo);
    const encher = async () => {
      if (corpo.firstChild) return;
      corpo.append(h("p", { class: "field-hint" }, "Abrindo…"));
      try {
        const { PLAYBOOKS } = await import("../../domain/playbooks.js"), p = PLAYBOOKS.entrega_apartamento;
        clear(corpo).append(h("ol", { class: "en-roteiro" }, p.passos.map((x) => h("li", null, x.replace(/^\d+\. /, "")))), h("h3", null, "O que fica com o cliente"), h("ul", { class: "en-roteiro" }, p.fica_com_o_cliente.map((x) => h("li", null, x))), h("h3", null, "Está pronta quando"), h("p", null, p.pronto_quando));
      } catch { clear(corpo).append(errorNotice("Não abriu agora. Recarregue a página.")); }
    };
    el.addEventListener("toggle", () => { if (el.open) encher(); });
    if (el.open) encher();
    return el;
  }

  function desenhar() { const g = doGuia(); clear(raiz).append(verSituacao(g), verConferencia(g), verGuia(g), verPlanta(), verRoteiro()); }
  desenhar();
  return raiz;
}

/** O guia como o cliente vê, dentro do VEOS: conferir antes de mandar e salvar em PDF. */
export async function telaGuiaDaCasa(root, id) {
  const d = await api.instalacao(id), guia = guiaDaCasa({ titulo: d.instalacao.imovel.nome, ficha: d.ficha }), fundo = await enderecoDoFundo(id, d, guia.fundo).catch(() => "");
  root.append(h("div", { class: "in-previa nao-imprimir" }, h("a", { class: "in-volta", href: `#/instalacoes/${id}?aba=entrega` }, "‹ Voltar"), h("span", { class: "muted" }, "É isto que o cliente vê"), botao("Salvar em PDF", "ghost", () => print())),
    h("div", { class: "in-moldura" }, guiaInterativo(guia, { fundo })));
}
