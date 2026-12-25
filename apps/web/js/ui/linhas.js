// LINHA QUE ABRE (25/12/2026): tocar em qualquer parte da linha de uma tabela abre a ficha dela (o link da primeira coluna).
// Botao, campo, outro link e texto selecionado continuam funcionando como sao. Quem usa teclado segue pelo proprio link.
const SOLTOS = "a, button, input, select, textarea, label, summary, [role='button']";

export function ligarLinhas(raiz) {
  raiz.addEventListener("click", (e) => {
    if (!(e.target instanceof Element) || e.target.closest(SOLTOS) || String(getSelection() ?? "").trim()) return;
    e.target.closest(".table tbody tr")?.querySelector("td:first-child a[href^='#/']")?.click();
  });
}
