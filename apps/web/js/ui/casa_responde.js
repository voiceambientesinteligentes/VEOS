// A CASA RESPONDE: a pessoa escolhe uma frase (ou toca no comando da parede) e a foto do ambiente muda de luz. Página pública planta/.
// As fotos nascem em scripts/ambiente/: o mesmo ambiente, com as luzes acesas e apagadas de verdade.
import { h } from "./dom.js";

const AMBIENTES = [
  { id: "sala", nome: "Sala", alt: "Sala com sofá claro, painel de nogueira e um único comando na parede", comando: [59.2, 50.6] },
  { id: "jantar", nome: "Jantar", alt: "Mesa de jantar de pedra, três globos de luz e um único comando na parede", comando: [59.2, 50.6] },
  { id: "suite", nome: "Suíte", alt: "Suíte com cabeceira de nogueira, abajures e um único comando na parede", comando: [59.2, 45.6] },
];
const CENAS = [
  { id: "dia", fala: "Alexa, bom dia", conta: "O sol entra e as luzes ficam apagadas." },
  { id: "cheguei", fala: "Alexa, cheguei", conta: "Um pedido e todas as luzes acendem juntas." },
  { id: "calma", fala: "Alexa, hora de relaxar", conta: "Fica só a luz baixa, perto de você." },
  { id: "noite", fala: "Alexa, boa noite", conta: "Tudo apaga de uma vez." },
];

/** aoMudar(cena): a página acompanha a luz da foto. passeio: mostra sozinha a primeira troca, se a pessoa ainda não tocou em nada. */
export function casaResponde({ pasta = "", aoMudar = () => {}, passeio = false } = {}) {
  let ambiente = AMBIENTES[0], cena = CENAS[0], tocou = false;
  const palco = h("div", { class: "cr-palco" }), conta = h("p", { class: "cr-conta", "aria-live": "polite" });
  const comando = h("button", { class: "cr-comando", type: "button", "aria-label": "Tocar no comando da parede" });
  const fotos = new Map(); // "sala-dia" -> img: cada foto baixa uma vez só
  const foto = (a, c) => {
    const nome = `${a.id}-${c.id}`;
    if (!fotos.has(nome)) { const i = h("img", { class: "cr-foto", src: `${pasta}${nome}.webp`, width: 1400, height: 1000, alt: "", decoding: "async" }); fotos.set(nome, i); palco.insertBefore(i, comando); }
    return fotos.get(nome);
  };
  const pilha = (itens, classe, rotulo, tocar) => { const g = h("div", { class: classe, role: "group", "aria-label": rotulo }, itens.map((x) => { const b = h("button", { type: "button", "data-id": x.id }, x.fala ? `“${x.fala}”` : x.nome); b.addEventListener("click", () => { tocou = true; tocar(x); }); return b; })); return g; };
  palco.append(comando);
  const salas = pilha(AMBIENTES, "cr-salas", "Ambiente", (a) => mostrar(a, cena)), cenas = pilha(CENAS, "cr-cenas", "O que dizer", (c) => mostrar(ambiente, c));
  const marcar = (g, id) => { for (const b of g.children) b.setAttribute("aria-pressed", String(b.dataset.id === id)); };
  async function mostrar(a, c) {
    ambiente = a; cena = c; marcar(salas, a.id); marcar(cenas, c.id);
    const nova = foto(a, c);
    try { await nova.decode(); } catch { /* sem a foto, fica a anterior */ }
    if (ambiente !== a || cena !== c) return; // a pessoa ja pediu outra
    if (nova.naturalWidth) for (const i of fotos.values()) { i.classList.toggle("acesa", i === nova); i.alt = i === nova ? `${a.alt}. ${c.conta}` : ""; }
    comando.style.setProperty("--x", `${a.comando[0]}%`); comando.style.setProperty("--y", `${a.comando[1]}%`);
    conta.textContent = c.conta; aoMudar(c.id);
    for (const o of CENAS) foto(a, o); // as outras cenas deste ambiente ja vao chegando
  }
  comando.addEventListener("click", () => { tocou = true; mostrar(ambiente, CENAS[(CENAS.indexOf(cena) + 1) % CENAS.length]); });
  mostrar(ambiente, cena).then(() => { if (passeio && !matchMedia("(prefers-reduced-motion: reduce)").matches) setTimeout(() => { if (!tocou) mostrar(ambiente, CENAS[1]); }, 2600); });
  return h("div", { class: "cr" }, salas, palco, conta, cenas);
}
