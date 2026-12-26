// MANUAL DO DONO (#/manual-dono): uma pagina com todos os jeitos de comandar o VEOS, boa no celular.
// Conteudo em data/manual_dono.js (a mesma fonte gera docs/MANUAL_DO_DONO.md).
import { ATALHOS, JEITOS, REGRA_DE_OURO } from "../../data/manual_dono.js";
import { h, panel } from "../dom.js";

export function telaManualDono(root) {
  const linha = (rotulo, conteudo) => conteudo && (Array.isArray(conteudo) ? conteudo.length : true)
    ? h("p", null, h("strong", null, `${rotulo}: `), conteudo) : null;
  root.append(
    h("div", { class: "stack manual-dono" },
      h("p", { class: "notice notice-ok" }, h("strong", null, "Regra de ouro. "), REGRA_DE_OURO),
      panel({ title: "No dia a dia" }, h("ul", null, ATALHOS.map((a) => h("li", null, a)))),
      JEITOS.map((j, i) => h("details", { class: "manual-proc", open: i < 1, id: `md-${j.id}` },
        h("summary", null, h("strong", null, j.nome), h("span", { class: "field-hint" }, ` · ${j.onde}`)),
        h("div", { class: "stack-s" },
          linha("Para que serve", j.serve), linha("Como pedir", j.como),
          j.frases.length ? h("div", null, h("p", { class: "manual-rotulo" }, "Frases de exemplo:"), h("ul", null, j.frases.map((f) => h("li", null, f)))) : null,
          linha("O VEOS faz sozinho", j.sozinho), linha("Volta para você", j.volta),
          j.rota ? h("div", { class: "row" }, h("a", { class: "btn btn-linha", href: j.rota }, "Abrir")) : null)))));
}
