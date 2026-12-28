// HOJE (#/hoje): "o que eu faco agora?". A primeira coisa do dia em destaque, o resto da lista e, ao lado, so os numeros que
// pedem acao (numero zerado nao aparece). "O que voce pediu" as IAs (28/12/2026): o que ficou pronto e o que ainda nao saiu.
// A conversa e a tela inicial (#/ia), a Orbita tem a propria tela e os atalhos de criar ficam em "+ Novo", no menu.
import { api } from "../../data/api.js";
import { CATALOGO } from "../../data/catalogo.js";
import { hojeSP } from "../../domain/dia.js";
import { formatBRL, formatDateTime } from "../../domain/format.js";
import { emPalavras } from "../componentes.js";
import { clear, errorNotice, h } from "../dom.js";
import { icone } from "../icones.js";
import { esqueleto } from "../esqueleto.js";
import { contarAte } from "../movimento.js";

const brl = (v) => formatBRL(String(Number(v ?? 0).toFixed(2)));
const SEV = { CRITICO: 0, ALTO: 1, MEDIO: 2, INFO: 3 };
const SEV_TXT = { CRITICO: "Crítico", ALTO: "Alto", MEDIO: "Atenção", INFO: "Info" };
const nomeSetor = (id) => CATALOGO.find((s) => s.id === id)?.nome ?? id;
const tentar = async (fn) => { try { return await fn(); } catch (e) { if (e.status === 401) throw e; return null; } }; // sessao vencida: o main.js leva ao login

/**
 * Prioridades do dia: alertas (mais graves primeiro) e tarefas vencidas ou de hoje. Sem DOM.
 * Com o papel (fora a direcao): so os alertas do setor do papel e as tarefas do setor ou com a pessoa responsavel,
 * as mesmas que o servidor deixa concluir (V9 de 23/12/2026).
 */
export function prioridades(radar, hoje = hojeSP(), limite = 7, euId = null, papel = null) {
  // direcao e secretaria (que faz a gestao de todos os setores, decisao do Fernando em 23/12/2026) veem tudo
  const recorte = papel && !["direcao", "secretaria"].includes(papel);
  const alertas = (radar?.alertas ?? []).filter((a) => a.severidade !== "INFO" && (!recorte || a.setor_id === papel))
    .map((a) => ({ tipo: "alerta", id: a.id, titulo: emPalavras(a.titulo), detalhe: emPalavras(a.mensagem), setor: a.setor_id, peso: SEV[a.severidade] ?? 3, sev: a.severidade, href: a.sentinela === "PED_ACESSO" ? "#/integracoes" : `#/setor/${a.setor_id}` }));
  const tarefas = (radar?.tarefas ?? []).filter((t) => (!t.prazo || t.prazo <= hoje) && (!recorte || t.setor_id === papel || (t.responsavel && t.responsavel === euId)))
    .map((t) => ({ tipo: "tarefa", id: t.id, titulo: emPalavras(t.titulo), detalhe: t.responsavel && t.responsavel === euId ? "Minha agenda" : t.prazo && t.prazo < hoje ? "Atrasada" : "Para hoje", setor: t.setor_id, peso: t.responsavel && t.responsavel === euId ? 1 : t.prazo && t.prazo < hoje ? 1.5 : 2.5, href: `#/setor/${t.setor_id}` }));
  const todas = [...alertas, ...tarefas].sort((a, b) => a.peso - b.peso);
  return { itens: todas.slice(0, limite), total: todas.length };
}

/** Nove luzes do nucleo, uma por setor: 1 = tem algo esperando pela pessoa, 0 = em dia. */
export function luzesDosSetores(radar, eu = {}) {
  const pedem = new Set(prioridades(radar, undefined, 999, eu.user_id, eu.papel).itens.map((i) => i.setor));
  return CATALOGO.map((s) => (pedem.has(s.id) ? 1 : 0));
}

const curto = (t, n) => { const s = String(t ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
/** "O que voce pediu": o que ficou pronto fica ate a pessoa tocar em "Certo"; o que nao saiu diz com quem esta. Nada = nada na tela. */
function oQueVocePediu({ prontos, abertos }) {
  const lista = h("div", { class: "hj-lista" }), secao = h("section", { class: "hj-prioridades hj-pedidos" }, h("div", { class: "hj-card-topo" }, h("h2", null, "O que você pediu")), lista,
    abertos.some((p) => !p.esperando) ? h("p", { class: "field-hint" }, "O Claude Code faz o que falta quando você o abre: diga “veja os pedidos”.") : null);
  const linha = (p) => {
    const certo = p.pronto_em ? h("button", { class: "btn btn-linha btn-mini", type: "button", title: "Já vi" }, "Certo") : null;
    const item = h("div", { class: `hj-item hj-pedido${certo ? " hj-pronto" : ""}` }, h("span", { class: "hj-marca", "aria-hidden": "true" }),
      h("div", { class: "hj-texto" }, h("strong", null, curto(p.pedido, 150)), h("small", null, certo ? [`Ficou pronto em ${formatDateTime(p.pronto_em)}`, curto(p.o_que_foi_feito, 180)].filter(Boolean).join(" · ")
        : ["Ainda não saiu", p.situacao, p.vezes > 1 ? `pedido ${p.vezes} vezes` : ""].filter(Boolean).join(" · "))),
      certo ? h("div", { class: "hj-acoes" }, certo) : null);
    certo?.addEventListener("click", async () => { certo.disabled = true; try { await api.gestaoPedidoVisto(p.id); item.remove(); if (!lista.childElementCount) secao.remove(); } catch (e) { certo.disabled = false; certo.title = e.message; } });
    return item;
  };
  const itens = [...prontos, ...abertos].map(linha), resto = itens.slice(4), mais = resto.length ? h("button", { class: "calma-tudo", type: "button" }, `Ver mais ${resto.length}`) : null;
  mais?.addEventListener("click", () => mais.replaceWith(...resto));
  lista.append(...itens.slice(0, 4), ...(mais ? [mais] : []));
  return secao;
}

export async function telaHoje(root, eu = {}, signal = new AbortController().signal) {
  const agora = new Date();
  const hora = agora.getHours();
  const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const dataBruta = agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const dataTxt = dataBruta.charAt(0).toUpperCase() + dataBruta.slice(1);
  const nome = String(eu.nome ?? "").split(" ")[0];

  const lista = h("div", { class: "hj-lista", "aria-live": "polite" }, esqueleto(4, "Carregando o seu dia…"));
  const numeros = h("div", { class: "hj-numeros" });
  const conta = h("span", { class: "hj-conta", hidden: true });
  const coluna = h("div", { class: "hj-coluna" }, h("section", { class: "hj-prioridades" }, h("div", { class: "hj-card-topo" }, h("h2", null, "Para fazer hoje", conta), h("a", { href: "#/radar", class: "hj-link" }, "Ver tudo")), lista));
  root.append(
    h("section", { class: "hj-topo" }, h("p", { class: "hj-data" }, dataTxt), h("h1", null, `${saudacao}${nome ? `, ${nome}` : ""}`)),
    h("div", { class: "hj-grade" }, coluna, numeros));

  const [radar, orcs, peds, fila, caixa, pedidos] = await Promise.all([tentar(() => api.radar()), tentar(() => api.comercialOrcamentos()), tentar(() => api.fluxoPedidos()),
    tentar(() => api.comercialOrcamentosAguardando()), tentar(() => api.mensagens("rascunho")), tentar(() => api.gestaoPedidos())]);
  // o que ele pediu as IAs: o que ficou pronto vem no alto; o que ainda nao saiu, embaixo da lista do dia
  const prontos = (pedidos?.prontos ?? []).filter((p) => !p.visto), abertos = pedidos?.abertos ?? [];
  if (prontos.length) coluna.prepend(oQueVocePediu({ prontos, abertos }));
  else if (abertos.length) coluna.append(oQueVocePediu({ prontos, abertos }));
  // prioridades
  clear(lista);
  if (!radar) lista.append(errorNotice("Não deu para ler o Radar agora."));
  else {
    const { itens, total } = prioridades(radar, undefined, undefined, eu.user_id, eu.papel);
    conta.textContent = String(total);
    conta.hidden = !total;
    if (!itens.length) lista.append(h("div", { class: "hj-vazio" }, h("span", { class: "hj-vazio-icone", "aria-hidden": "true" }, icone("feito")), h("strong", null, "Tudo em dia."), h("span", null, "Nenhum alerta importante nem tarefa vencida.")));
    itens.forEach((i, n) => {
      // o primeiro item e o foco do dia: maior, com a explicacao e o atalho para resolver conversando
      const foco = n === 0, botao = foco ? "btn btn-primary" : "btn btn-ghost btn-mini";
      const acao = i.tipo === "tarefa"
        ? (() => { const b = h("button", { class: botao, type: "button", title: "Marcar como feita" }, "Feito"); b.addEventListener("click", async () => { b.disabled = true; try { await api.concluirTarefa(i.id, "feita"); b.closest(".hj-item")?.classList.add("hj-feito"); b.replaceChildren(icone("feito")); b.setAttribute("aria-label", "Feita"); } catch (e) { b.disabled = false; b.title = e.message; } }); return b; })()
        : h("a", { class: botao, href: i.href }, "Abrir");
      const onde = [i.tipo === "alerta" ? SEV_TXT[i.sev] : i.detalhe, nomeSetor(i.setor)].join(" · ");
      lista.append(h("div", { class: `hj-item hj-${i.tipo}${i.sev ? ` sev-${i.sev.toLowerCase()}` : ""}${foco ? " hj-foco" : ""}` },
        h("span", { class: "hj-marca", "aria-hidden": "true" }),
        h("div", { class: "hj-texto" }, h("strong", null, i.titulo), foco && i.tipo === "alerta" && i.detalhe ? h("p", null, i.detalhe) : null, h("small", null, onde)),
        h("div", { class: "hj-acoes" }, acao, foco ? h("a", { class: "btn", href: `#/ia?pedido=${encodeURIComponent(`Me ajude a resolver: ${i.titulo}`)}` }, icone("ia"), "Resolver com o VEOS") : null)));
    });
    if (total > itens.length) lista.append(h("a", { class: "hj-mais", href: "#/radar" }, `+ ${total - itens.length} outra(s) no Radar`));
  }
  // numeros do momento
  const o = orcs?.orcamentos ?? [];
  const aberto = o.filter((x) => ["rascunho", "enviado"].includes(x.estado));
  const enviados = o.filter((x) => x.estado === "enviado");
  const ativos = (peds?.pedidos ?? []).filter((p) => !["concluido", "cancelado"].includes(p.estado));
  const num = (rotulo, valor, sub, href) => h("a", { class: "hj-num", href }, h("span", null, rotulo), contarAte(h("strong"), valor, (x) => String(Math.round(x))), sub ? h("small", null, sub) : null);
  // o que espera pelo dono: orcamento fora da alcada (aprovar/devolver) e mensagens preparadas (nada sai sem o OK dele)
  const naFila = fila?.orcamentos?.length ?? 0, naCaixa = caixa?.mensagens?.length ?? 0, soma = (l) => brl(l.reduce((a, x) => a + Number(x.valor_total), 0));
  numeros.append(...[
    naFila && num("Aguardando a direção", naFila, "aprovar ou devolver", "#/orcamentos"),
    naCaixa && num("Mensagens a enviar", naCaixa, "confirme o envio", "#/mensagens"),
    enviados.length && num("Aguardando o cliente", enviados.length, "ligue em 2 dias", "#/orcamentos?estado=enviado"),
    aberto.length && num("Orçamentos em aberto", aberto.length, soma(aberto), "#/orcamentos"),
    ativos.length && num("Pedidos em andamento", ativos.length, soma(ativos), "#/pedidos"),
  ].filter(Boolean));
}
