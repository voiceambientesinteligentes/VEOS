// ESQUELETO: o desenho da tela enquanto os dados chegam (no lugar de "Carregando..."). Quem usa leitor de tela ouve o texto.
import { h } from "./dom.js";

export const esqueleto = (linhas = 3, texto = "Carregando…") => h("div", { class: "esqueleto", role: "status" }, h("span", { class: "sr-only" }, texto),
  Array.from({ length: linhas }, () => h("span", { class: "esq-linha", "aria-hidden": "true" }, h("i"), h("i"))));
