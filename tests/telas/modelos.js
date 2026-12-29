// Modelos de e-mail para arquitetos: cada um abre no estilo pensado para ele e a pessoa troca entre Revista, Prancha e Noite.
import { telaModelos } from "../js/ui/views/captacao.js";
import { rodar } from "./_kit.js";

rodar(async (v) => {
  await telaModelos(v);
  const grupos = [...v.querySelectorAll('[aria-label^="Estilo do e-mail"]')];
  if (grupos.length !== 7) throw new Error(`${grupos.length} modelos com estilo; eram 7`);
  const marcado = (g) => [...g.querySelectorAll('[aria-pressed="true"]')].map((b) => b.textContent).join();
  if (grupos.some((g) => !["Revista", "Prancha", "Noite"].includes(marcado(g)))) throw new Error("um estilo marcado por modelo");
  const link = grupos[0].nextElementSibling.querySelector('a[href^="email/previa.html#"]'), antes = link.href;
  [...grupos[0].children].find((b) => b.textContent === "Noite").click();
  if (marcado(grupos[0]) !== "Noite" || link.href === antes) throw new Error("trocar o estilo não trocou o e-mail");
  const nome = v.querySelector("#mo-con"); nome.value = "Marina TESTE"; nome.dispatchEvent(new Event("input", { bubbles: true }));
  if (marcado(v.querySelector('[aria-label="Estilo do e-mail 1"]')) !== "Noite") throw new Error("digitar o nome desfez o estilo escolhido");
});
