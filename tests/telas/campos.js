// Texto comprido aparece inteiro: o campo de frase (js/ui/frase.js) cresce e a caixa de escolha (css/orbital.css) usa duas linhas. O _kit.js mede.
import { field, h, panel } from "../js/ui/dom.js";
import { ligarEscolhas } from "../js/ui/escolha.js";
import { frase } from "../js/ui/frase.js";
import { ate, rodar } from "./_kit.js";

const CONDICAO = "40% de sinal na assinatura (cobre os equipamentos, comprados em até 48 h após o sinal); 40% no início da instalação; 20% na entrega técnica.";

rodar(async (v) => {
  ligarEscolhas();
  let salvos = 0;
  const campo = frase({ id: "cp-frase", value: CONDICAO.replaceAll("; ", ";\r\n") });
  const canal = h("select", { class: "select", id: "cp-canal" }, h("option", { value: "" }, "Não informado (conta o mais caro: 10%)"), h("option", { value: "direto" }, "Direto"));
  const form = h("form", { class: "stack-s" }, field("cp-frase", "Condição de pagamento", campo), field("cp-canal", "Canal de venda", canal), h("div", { class: "row" }, h("button", { class: "btn btn-linha", type: "submit" }, "Salvar")));
  form.addEventListener("submit", (e) => { e.preventDefault(); salvos += 1; });
  v.append(panel({ title: "Condições" }, h("div", { style: "max-width: 230px" }, form)));
  if (campo.value !== CONDICAO) throw new Error(`a frase guardada devia ficar numa linha só: ${JSON.stringify(campo.value)}`);
  const escrever = (inputType, data = null) => campo.dispatchEvent(new InputEvent("beforeinput", { inputType, data, bubbles: true, cancelable: true }));
  if (escrever("insertLineBreak") || salvos !== 1 || campo.value !== CONDICAO) throw new Error("o Enter devia salvar o formulário e não quebrar a linha");
  if (!escrever("insertText", "a")) throw new Error("escrever devia seguir normal");
  campo.focus(); campo.select(); escrever("insertFromPaste", "linha 1\r\nlinha 2\n\n  linha 3");
  if (campo.value !== "linha 1 linha 2 linha 3") throw new Error(`colar devia juntar as linhas: ${JSON.stringify(campo.value)}`);
  const curto = campo.offsetHeight;
  campo.value = CONDICAO;
  await ate(() => campo.offsetHeight > curto * 2);
  if (campo.offsetHeight <= curto * 2) throw new Error("o campo devia crescer com o texto");
  // a trava do teclado e so para a lista aberta (que o navegador so abre com o toque da pessoa): fechada, a tecla passa
  let passou = 0;
  document.addEventListener("keydown", () => { passou += 1; });
  canal.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  if (passou !== 1) throw new Error("com a lista fechada a tecla devia passar");
});
