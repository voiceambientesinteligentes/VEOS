// ALERTAS E TAREFAS (#/radar): o que pede voce agora, em duas listas ja abertas. Um toque no setor filtra as duas.
// "Conferir agora" roda as regras vivas na hora (elas tambem rodam sozinhas todo dia).
import { api } from "../../data/api.js";
import { CATALOGO } from "../../data/catalogo.js";
import { formatDateTime } from "../../domain/format.js";
import { manterAberto } from "../calma.js";
import { cartaoAlerta, linhaTarefa, SEV_ROTULO, SEV_TOM } from "../componentes.js";
import { clear, errorNotice, h, panel, stamp } from "../dom.js";
import { icone } from "../icones.js";
import { painelResumoDia } from "./mensagens.js";

const ORDEM_SEV = ["CRITICO", "ALTO", "MEDIO", "INFO"];
const nome = (id) => CATALOGO.find((s) => s.id === id)?.nome ?? id;
const aberto = (p) => { manterAberto(p); return p; };

export async function telaRadar(root, signal) {
  const conteudo = h("div", { class: "stack" });
  root.append(conteudo);
  let setor = ""; // filtro por setor (vazio = todos)

  async function carregar(msg) {
    const [r, resumo] = await Promise.all([api.radar(), api.resumo().catch(() => null)]);
    if (signal.aborted) return;
    const alertas = [...r.alertas].sort((a, b) => ORDEM_SEV.indexOf(a.severidade) - ORDEM_SEV.indexOf(b.severidade));
    const tarefas = [...r.tarefas].sort((a, b) => String(a.prazo ?? "9").localeCompare(String(b.prazo ?? "9")));
    const comAlgo = CATALOGO.map((s) => s.id).filter((id) => r.setores.includes(id) && [...alertas, ...tarefas].some((x) => x.setor_id === id));
    if (setor && !comAlgo.includes(setor)) setor = "";

    const conferir = h("button", { class: "btn btn-ghost", type: "button" }, icone("repetir"), "Conferir agora");
    conferir.addEventListener("click", async () => {
      conferir.disabled = true;
      conferir.lastChild.textContent = "Conferindo…";
      try {
        const v = await api.varrer();
        await carregar(`Conferido agora: ${v.novos} novo(s), ${v.resolvidos} resolvido(s), ${v.ativos} ativo(s).`);
      } catch (e) {
        conferir.disabled = false;
        conferir.lastChild.textContent = "Conferir agora";
        conteudo.prepend(errorNotice(e.message));
      }
    });
    const u = r.ultima_varredura;
    const contagem = ORDEM_SEV.map((sv) => [sv, alertas.filter((a) => a.severidade === sv).length]).filter(([, n]) => n);

    const listas = h("div", { class: "radar-colunas" });
    const chips = h("div", { class: "rd-setores", role: "group", "aria-label": "Filtrar por setor" });
    function desenhar() {
      const do_ = (l) => (setor ? l.filter((x) => x.setor_id === setor) : l);
      clear(chips).append(...["", ...comAlgo].map((id) => {
        const n = [...alertas, ...tarefas].filter((x) => !id || x.setor_id === id).length;
        const b = h("button", { class: "btn btn-mini", type: "button", "aria-pressed": String(id === setor) }, id ? nome(id) : "Tudo", h("small", null, String(n)));
        b.addEventListener("click", () => { setor = id; desenhar(); });
        return b;
      }), ...(setor ? [h("a", { class: "btn btn-ghost btn-mini", href: `#/setor/${setor}` }, `Abrir ${nome(setor)}`, icone("seta"))] : []));
      const al = do_(alertas), ta = do_(tarefas);
      clear(listas).append(
        aberto(panel({ title: `Alertas (${al.length})` },
          al.length ? h("ul", { class: "list-plain rd-lista" }, al.map((a) => cartaoAlerta(a, { aoDispensar: () => carregar() })))
            : h("p", { class: "result-empty" }, "Nenhum alerta ativo."))),
        aberto(panel({ title: `Tarefas (${ta.length})` },
          ta.length ? h("ul", { class: "list-plain rd-lista" }, ta.map((t) => linhaTarefa(t, { aoConcluir: () => carregar() })))
            : h("p", { class: "result-empty" }, "Nenhuma tarefa aberta."))));
    }
    desenhar();
    clear(conteudo).append(
      h("div", { class: "barra-lista" },
        h("div", { class: "row radar-contagem" }, contagem.length ? contagem.map(([sv, n]) => stamp(`${n} ${SEV_ROTULO[sv].toLowerCase()}`, SEV_TOM[sv])) : stamp("Tudo em ordem", "ok")),
        h("div", { class: "row" }, h("span", { class: "field-hint", role: "status" }, msg ?? (u ? `Conferido em ${formatDateTime(u.em)}` : "Ainda não conferido")), conferir)),
      ...(comAlgo.length > 1 ? [chips] : []), listas, ...(resumo ? [painelResumoDia(resumo.resumos)] : []));
  }
  await carregar();
}
