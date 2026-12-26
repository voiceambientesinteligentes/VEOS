// FORMULARIO QUE ABRE NO LUGAR ("+ Novo cliente", "Editar dados"): tocar no botao abre o formulario na area; tocar de novo fecha.
// A area leva a classe "da-vez": enquanto ha um botao de ouro dentro dela, os de fora ficam cinza (css/orbital.css), porque o
// ouro e sempre um so (docs/DESENHO.md, regra 2). Dois botoes podem usar a mesma area: abrir um fecha o outro.
import { clear } from "./dom.js";

const donos = new WeakMap(); // area -> botao que esta com ela aberta

/** montar(): devolve o formulario; campo: id do primeiro campo a preencher. Devolve fechar(). */
export function abreForm(botao, area, montar, campo) {
  const fechar = () => { clear(area); donos.delete(area); botao.setAttribute("aria-expanded", "false"); };
  area.classList.add("da-vez");
  botao.setAttribute("aria-expanded", "false");
  botao.addEventListener("click", () => {
    const antes = donos.get(area);
    if (antes === botao) return fechar();
    antes?.setAttribute("aria-expanded", "false");
    clear(area).append(montar());
    donos.set(area, botao);
    botao.setAttribute("aria-expanded", "true");
    (campo ? document.getElementById(campo) : area.querySelector("input:not([hidden]), select, textarea"))?.focus();
  });
  return fechar;
}
