// INDEPENDENCIA DO ZOHO (CIO-05): verificacoes tecnicas ao vivo, mapa por modulo, o que depende do que e o roteiro.
// So mostra e confere: desligar qualquer modulo e decisao do fundador (nada e desligado por esta tela).
import { api } from "../../data/api.js";
import { DEPENDENCIAS, MODULOS_ZOHO, resumoIndependencia, ROTEIRO_DESLIGAR, verificacoesIndependencia } from "../../domain/independencia.js";
import { clear, errorNotice, h, method, panel, stamp, stat, table } from "../dom.js";

const SIT = { coberto: ["Coberto", "ok"], parcial: ["Parcial", "warn"], nao: ["Depende do Zoho", "risk"], fora: ["Fora do espelho", "neutral"] };

export async function telaIndependencia(root) {
  const espelho = await api.zohoEspelho();
  const contagem = (p, m) => Number(espelho.contagens.find((c) => c.produto === p && c.modulo === m)?.total ?? 0);
  const r = resumoIndependencia(MODULOS_ZOHO, contagem);
  const verif = h("div", { "aria-live": "polite" }, h("p", { class: "muted" }, "Conferindo…"));
  const topo = h("div", { class: "grid-4" },
    stat("Módulos ainda em uso", String(r.usados), "produtos e orçamentos do Zoho Books"),
    stat("Cobertos pelo VEOS", String(r.coberto + r.fora), "inclui os que já saíram do espelho"),
    stat("Parciais", String(r.parcial), "o VEOS cobre parte"),
    stat("Verificações", "…", "conferindo"));
  root.append(
    h("p", { class: "notice", role: "note" }, "Nada é desligado por esta tela. Desligar a sincronização ou cancelar o Zoho é decisão do fundador; aqui ficam o caminho e o que falta."),
    topo,
    panel({ title: "Verificações técnicas", subtitle: "Conferidas agora, com os dados reais. O que não está ok é o que falta antes de qualquer desligamento." }, verif),
    panel({ title: "O que depende do quê", subtitle: "Funções do VEOS que ainda leem ou gravam algo do Zoho, e o efeito de desligar a sincronização (o espelho fica guardado como arquivo)." },
      table({ caption: "O que depende do quê", head: ["No VEOS", "Usa do Zoho", "Se desligar a sincronização"], rows: DEPENDENCIAS })),
    panel({ title: "Mapa por módulo do Zoho", subtitle: "Avaliação técnica de 22/12/2026. Desde 21/12 o espelho só lê produtos e orçamentos do Zoho Books." },
      table({ caption: "Módulos", head: ["Módulo", "Registros", "Situação", "No VEOS hoje", "Falta para desligar"], align: ["", "r", "", "", ""],
        rows: MODULOS_ZOHO.map((m) => [`${m.nome} (${m.produto === "books" ? "Books" : m.produto === "crm" ? "CRM" : "Projects"})`, m.situacao === "fora" ? "—" : String(contagem(m.produto, m.modulo)), stamp(...SIT[m.situacao]), m.veos, m.falta]) })),
    panel({ title: "Roteiro para desligar um módulo" },
      h("ol", { class: "stack-s" }, ROTEIRO_DESLIGAR.map((p) => h("li", null, p))),
      method("Por que o espelho continua", "Os orçamentos antigos do Zoho alimentam a base de preços, o diagnóstico do CFO e o faturamento de 12 meses.",
        "Desligar a sincronização não apaga nada: o espelho fica como arquivo somente leitura, e a cópia exportada fica com a VOICE.")),
  );
  try {
    const d = await api.sistemaIndependencia();
    const lista = verificacoesIndependencia(d);
    const ok = lista.filter((x) => x.ok).length;
    topo.lastChild.replaceWith(stat("Verificações", `${ok} de ${lista.length}`, ok === lista.length ? "tudo pronto para a decisão" : "o que falta está abaixo"));
    clear(verif).append(h("ul", { class: "list-plain stack-s" }, lista.map((x) => h("li", { class: "panel panel-tight" },
      h("div", { class: "row funil-linha" }, stamp(x.ok ? "ok" : "falta", x.ok ? "ok" : "warn"), h("strong", null, x.titulo)),
      h("p", { class: "field-hint" }, x.detalhe, x.acao && !x.ok ? [" ", h("a", { href: x.acao.href }, `${x.acao.rotulo} →`)] : null)))));
  } catch (e) {
    clear(verif).append(e.status === 403 ? h("p", { class: "field-hint" }, "As verificações são da direção.") : errorNotice(`Não foi possível conferir agora: ${e.message}`));
  }
}
