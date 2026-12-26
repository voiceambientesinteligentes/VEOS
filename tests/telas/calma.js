// Modo calmo: uma coisa por vez, sem esconder erro nem o que a pessoa acabou de abrir.
import { acalmar, revelar } from "../js/ui/calma.js";
import { clear, errorNotice, h, panel, table } from "../js/ui/dom.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "paineis";
// espera o modo calmo vestir todos os paineis. O navegador do teste usa relogio virtual: so tempo ou so quadro podem
// "passar" antes de a tela ser desenhada (visto no Linux do GitHub). Uma leitura de rede segura esse relogio.
const vestida = () => [...document.querySelectorAll("#view .panel")].every((p) => p.dataset.calmo || p.parentElement.closest(".panel"));
const folego = async () => { await fetch(location.pathname, { cache: "no-store" }).then((r) => r.text()); await new Promise((r) => setTimeout(r, 5)); };
const quadros = async () => { for (let i = 0; i < 400; i++) { await folego(); if (vestida()) return; } throw new Error("o modo calmo não vestiu os painéis"); };
localStorage.removeItem("veos.calma.abertos");
const P = (title, ...c) => panel({ title, subtitle: `Explicação longa do painel ${title}, que polui a leitura.` }, h("p", null, `conteúdo ${title}`), ...c);

rodar(async (v) => {
  const visivel = (t) => v.innerText.includes(`conteúdo ${t}`), exigir = (ok, m) => { if (!ok) throw new Error(m); };
  const root = h("div", { class: "stack" }), abort = new AbortController();
  v.append(root);
  acalmar(root, { rota: "#/teste", titulo: "Tela TESTE", signal: abort.signal });
  const novo = h("button", { class: "btn", type: "button" }, "+ Novo TESTE"), area = h("div");
  novo.addEventListener("click", () => clear(area).append(P("Formulário TESTE", h("form", null, h("input", { class: "input" })))));
  if (caso === "poucos") { root.append(P("A"), P("B")); await quadros(); exigir(visivel("A") && visivel("B"), "com dois painéis, os dois ficam abertos"); return; }
  root.append(panel({ title: "Tela TESTE", subtitle: "repete o topo", actions: novo }), area, P("A"), P("B", table({ caption: "B", head: ["x"], rows: [["1"]] }), table({ caption: "1 linha de B", head: ["x"], rows: [["1"]] })), caso === "alerta" ? panel({ title: "C" }, errorNotice("conteúdo C falhou")) : P("C"));
  await quadros();
  exigir(!v.innerText.includes("repete o topo") && v.innerText.includes("+ Novo TESTE"), "título repetido some, o botão fica");
  exigir(visivel("A") && !visivel("B"), "só o primeiro painel abre");
  exigir(!v.innerText.includes("Explicação longa"), "a explicação fica no ?");
  const [repetida, conta] = v.querySelectorAll("caption"); exigir(repetida.classList.contains("sr-only") && !conta.classList.contains("sr-only"), "a legenda que repete o título sai da vista; a contagem fica");
  v.querySelector(".calma-ajuda").click();
  exigir(v.innerText.includes("Explicação longa do painel A"), "o ? mostra a explicação");
  if (caso === "alerta") { exigir(visivel("C"), "erro nunca fica recolhido"); return; }
  if (caso === "formulario") {
    novo.click(); await quadros();
    exigir(visivel("Formulário TESTE"), "o que a pessoa abre aparece aberto");
    return;
  }
  exigir(!visivel("C"), "C recolhido");
  const abre = (t) => [...v.querySelectorAll(".calma-abre")].find((b) => b.textContent === t);
  abre("B").click(); exigir(visivel("B") && abre("B").getAttribute("aria-expanded") === "true", "tocar abre");
  clear(root).append(P("A"), P("B"), P("C")); await quadros();
  exigir(visivel("B") && !visivel("C"), "a tela redesenhada continua como estava");
  revelar([...v.querySelectorAll("p")].find((p) => p.textContent === "conteúdo C")); exigir(visivel("C"), "link para a seção abre o painel");
  abre("A").click(); abre("C").click(); await quadros();
  v.querySelector(".calma-tudo").click(); exigir(visivel("A") && visivel("C"), "Abrir tudo");
});
