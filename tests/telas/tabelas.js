// Tabela que nao cabe vira cartoes sozinha e volta a ser tabela quando cabe (js/ui/tabelas.js), em qualquer largura de tela.
import { h, panel, stamp, table } from "../js/ui/dom.js";
import { ate, rodar } from "./_kit.js";

const linha = (nome) => [nome, "Tarefa", "Administrativo e Pessoas", "01/10/2026", "R$ 12.345,67", stamp("sem responsável", "risk"), h("button", { class: "btn btn-linha", type: "button" }, "Abrir")];

rodar(async (v) => {
  const caixa = h("div", null, table({ caption: "Demandas TESTE", head: ["Título", "Tipo", "Diretoria", "Prazo", "Valor", "Alertas", ""], align: ["", "", "", "", "r", "", ""], rows: [linha("Demanda TESTE"), linha("Outra demanda TESTE")] }));
  v.append(panel({ title: "Demandas" }, caixa));
  await document.fonts.ready;
  const quadro = caixa.querySelector(".table-wrap"), cartoes = () => quadro.classList.contains("em-cartoes"), cabe = () => quadro.scrollWidth <= quadro.clientWidth + 2;
  const conferir = async (nome, certo) => { await ate(certo); if (!certo()) throw new Error(`${nome} (quadro ${quadro.clientWidth} px, conteúdo ${quadro.scrollWidth} px, cartões: ${cartoes()})`); };
  if (innerWidth < 1200) return conferir("o conteúdo passa da largura", cabe); // celular (cartões pelo CSS) e tablet (não há espaço para alargar)
  await conferir("com espaço, devia ser tabela", () => !cartoes() && cabe());
  caixa.style.width = "560px";
  await conferir("apertada, devia virar cartões sem nada escondido", () => cartoes() && cabe());
  if (getComputedStyle(quadro.querySelector("tbody td:nth-child(4)"), "::before").content !== '"Prazo"') throw new Error("o cartão perdeu o nome do campo");
  // largura quase certa: fica em cartoes. Voltar ali faria a barra de rolagem aparecer e sumir, e a tela trocar sem parar
  const precisa = Number(quadro.dataset.precisa), borda = caixa.offsetWidth - quadro.clientWidth;
  caixa.style.width = `${precisa + borda + 10}px`;
  let voltas = 0;
  await ate(() => ++voltas > 8);
  if (!cartoes()) throw new Error("com 10 px de folga, devia continuar em cartões");
  caixa.style.width = `${precisa + borda + 30}px`;
  await conferir("com 30 px de folga, devia voltar a ser tabela", () => !cartoes() && cabe());
  caixa.style.width = "";
  await conferir("com espaço de novo, devia voltar a ser tabela", () => !cartoes() && cabe());
  quadro.querySelector("tbody td").append(h("p", null, "endereçocompridosemespaço".repeat(9)));
  await conferir("chegou um texto comprido: devia virar cartões", () => cartoes() && cabe());
  quadro.querySelector("tbody td p").remove();
});
