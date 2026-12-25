// TITULO DA FICHA (25/12/2026): o topo da pagina diz o NOME do que abriu ("Residencia Marina Costa"), nao o tipo ("Cliente"),
// com os botoes da ficha ao lado. Quem escreve no topo e o main.js. Sem o app em volta (telas de teste), o painel fica
// com o titulo e os botoes dele.
import { panel } from "./dom.js";

/** Leva titulo, linha de baixo e botoes para o topo da pagina. true = o main.js pegou (um botao so mora num lugar). */
export const noTopo = (root, { title, subtitle, actions }) => !root.dispatchEvent(new CustomEvent("veos:titulo", { bubbles: true, cancelable: true, detail: { nome: title, explica: subtitle, acoes: actions } }));

/** O painel principal de uma ficha, com o titulo no topo da pagina. root = o no que a tela recebeu. */
export const painelFicha = (root, topo, ...filhos) => panel({ ...topo, actions: noTopo(root, topo) ? null : topo.actions }, ...filhos);
