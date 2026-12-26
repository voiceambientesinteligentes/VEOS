// Campo de uma frase (condicao de pagamento, proximo passo, nome comprido): cresce com o texto, e quem confere le tudo antes de mandar.
// No mais vale como um campo comum: nao tem quebra de linha (o que se cola vira uma linha so) e o Enter salva o formulario.
import { h } from "./dom.js";

const numaLinha = (t) => String(t ?? "").replace(/\s*[\r\n]+\s*/g, " ");

export function frase({ value, ...attrs } = {}) {
  const campo = h("textarea", { class: "input frase", rows: 1, autocomplete: "off", enterkeyhint: "done", ...attrs }, numaLinha(value));
  campo.addEventListener("beforeinput", (e) => {
    if (e.inputType === "insertLineBreak") { e.preventDefault(); campo.form?.querySelector('button[type="submit"]')?.click(); }
    else if (/[\r\n]/.test(e.data ?? "")) { e.preventDefault(); document.execCommand("insertText", false, numaLinha(e.data)); } // assim o Ctrl+Z desfaz o que foi colado
  });
  campo.addEventListener("input", () => { if (/[\r\n]/.test(campo.value)) campo.value = numaLinha(campo.value); }); // navegador que nao avisa antes
  return campo;
}
