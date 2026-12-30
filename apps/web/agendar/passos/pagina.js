// Agendamento em passos (uma pergunta por tela). Mesma api e mesma agenda do formulario de uma pagina so.
import { anuncio, chamar, data, linkAgenda, linkWhatsApp, quandoPorExtenso } from "../comum.js";
import { medir } from "../pixel.js";

const form = document.getElementById("passo"), barra = document.getElementById("barra"), voltar = document.getElementById("voltar");
const TOPICOS = ["Automação e iluminação", "Som ambiente e caixas de som", "Rede e Wi-Fi", "Cortinas e persianas motorizadas", "Infraestrutura no projeto"];
// A casa acende conforme a pessoa responde: uma foto por passo, a ultima (dia claro) e a da reuniao marcada.
const CENAS = ["sala-calma", "suite-calma", "jantar-calma", "jantar-cheguei", "suite-cheguei", "sala-cheguei", "jantar-dia", "suite-dia", "sala-dia"];
const cena = document.getElementById("cena");
const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
const espera = (ms) => new Promise((ok) => setTimeout(ok, calmo ? 0 : ms));
let ocupado = false;
function acender(i) {
  const src = `/VEOS/planta/${CENAS[i]}.webp`;
  if (cena.lastChild?.getAttribute("src") !== src) {
    const foto = el("img", { src, alt: "" });
    cena.append(foto);
    foto.decode().catch(() => {}).then(() => {
      foto.classList.add("acesa");
      setTimeout(() => { while (foto.previousSibling) foto.previousSibling.remove(); }, 1300);
    });
  }
  if (CENAS[i + 1]) new Image().src = `/VEOS/planta/${CENAS[i + 1]}.webp`;
}
// Sai a pergunta atual e entra a outra: para frente sobe, para tras desce.
async function trocar(passo) {
  if (ocupado) return;
  ocupado = true;
  form.className = passo > 0 ? "sai" : "sai volta";
  await espera(260);
  n += passo;
  desenhar(passo < 0);
  ocupado = false;
}
const r = { topico: "", dia: "", hora: "", escritorio: "", nome: "", whatsapp: "", cidade: "", site: "" };
let livres = [], n = 0, aviso = "";

const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const opcoes = (lista, campo) => el("div", { className: "opcoes" }, ...lista.map(([valor, rotulo], i) => {
  const b = el("button", { type: "button" }, el("kbd", { ariaHidden: "true" }, "ABCDEFGH"[i]), el("span", {}, rotulo));
  b.setAttribute("aria-pressed", String(r[campo] === valor));
  b.addEventListener("click", async () => {
    if (ocupado) return;
    if (campo === "dia" && r.dia !== valor) r.hora = "";
    r[campo] = valor;
    for (const o of b.parentNode.children) o.setAttribute("aria-pressed", String(o === b));
    b.classList.add("pisca");
    await espera(420);
    trocar(1);
  });
  return b;
}));
const texto = (campo, titulo, attrs, valido, falta) => ({ titulo, campo, valido, falta, corpo: () => el("input", { name: campo, value: r[campo], ariaLabel: titulo, ...attrs }) });

const PASSOS = [
  { titulo: "Agende sua primeira reunião", nota: "Para escritórios de arquitetura e interiores. São três reuniões gratuitas de 1 hora no seu escritório, sobre automação, som, rede e Wi-Fi no projeto. Você marca a primeira agora (leva um minuto). Atendemos Balneário Camboriú, Itajaí, Itapema e Curitiba.", botao: "Começar" },
  { titulo: "Qual desses tópicos você acha mais relevante ou urgente?", campo: "topico", corpo: () => opcoes(TOPICOS.map((t) => [t, t]), "topico") },
  { titulo: "Qual dia fica melhor?", campo: "dia", corpo: () => opcoes(livres.map((x) => [x.dia, data(x.dia, { weekday: "long", day: "numeric", month: "long" })]), "dia") },
  { titulo: "Em qual horário?", campo: "hora", corpo: () => opcoes((livres.find((x) => x.dia === r.dia)?.horarios ?? []).map((h) => [h, h]), "hora") },
  texto("escritorio", "Qual o nome do escritório?", { autocomplete: "organization", maxLength: 100 }, (v) => v.length >= 2, "Escreva o nome do escritório."),
  texto("nome", "E o seu nome?", { autocomplete: "name", maxLength: 80 }, (v) => v.length >= 2, "Escreva o seu nome."),
  texto("whatsapp", "Seu WhatsApp, com DDD", { type: "tel", inputMode: "tel", autocomplete: "tel", maxLength: 20 }, (v) => v.replace(/\D/g, "").length >= 10, "Informe o número com DDD."),
  texto("cidade", "Em qual cidade fica o escritório?", { autocomplete: "address-level2", maxLength: 80 }, (v) => v.length >= 2, "Escreva a cidade."),
];

// A barra corre nas duas primeiras respostas e anda devagar depois, para parecer rapido.
const ANDAMENTO = [0, 0.35, 0.65, 0.73, 0.8, 0.87, 0.92, 0.96];
function desenhar(voltando = false) {
  const p = PASSOS[n], ultimo = n === PASSOS.length - 1;
  barra.value = ANDAMENTO[n];
  voltar.hidden = n === 0;
  acender(n);
  const partes = [];
  if (n) partes.push(el("p", { className: "numero" }, `${n} de ${PASSOS.length - 1}`));
  partes.push(el("h1", {}, p.titulo));
  if (p.nota) partes.push(el("p", { className: "nota" }, p.nota));
  if (p.corpo) partes.push(p.corpo());
  partes.push(el("p", { className: "erro", role: "alert" }, aviso));
  if (p.botao || p.valido) partes.push(el("div", { className: "acao" }, el("button", { type: "submit", className: "chama" }, p.botao ?? (ultimo ? "Marcar a reunião" : "OK ✓")), el("span", { className: "dica" }, "ou aperte Enter ↵")));
  aviso = "";
  form.replaceChildren(...partes);
  form.className = voltando ? "entra volta" : "entra";
  (form.querySelector("input") ?? form.querySelector(".chama"))?.focus({ preventScroll: true });
  scrollTo(0, 0);
}

async function carregar() {
  livres = (await chamar()).dias;
  if (!livres.length) throw new Error("Sem horário livre agora.");
}
async function enviar() {
  const botao = form.querySelector(".chama");
  botao.disabled = true;
  botao.textContent = "Marcando…";
  const corpo = { ...r, quando: `${r.dia}T${r.hora}`, formulario: "em passos", anuncio: anuncio() };
  try {
    await chamar(corpo);
  } catch (x) {
    aviso = x.message;
    if (x.status === 409) { await carregar().catch(() => {}); r.hora = ""; n = 2; }
    return desenhar();
  }
  medir("Lead");
  medir("Schedule");
  const quando = quandoPorExtenso(r.dia, r.hora), zap = linkWhatsApp(quando, r);
  barra.value = 1;
  voltar.hidden = true;
  acender(CENAS.length - 1);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), risco = document.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("viewBox", "0 0 52 52");
  svg.setAttribute("class", "feito");
  risco.setAttribute("d", "M14 27l8 8 17-18");
  svg.append(risco);
  form.className = "entra";
  form.replaceChildren(svg, el("h1", {}, "Reunião marcada"), el("p", { className: "nota" }, `${quando}. Seu horário está reservado. Abrindo o WhatsApp para combinarmos o endereço…`), el("a", { className: "chama", href: zap }, "Abrir o WhatsApp"), el("p", { className: "nota" }, el("a", { href: linkAgenda(corpo.quando), target: "_blank", rel: "noopener" }, "Colocar na minha agenda")));
  setTimeout(() => location.assign(zap), 1500);
}
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const p = PASSOS[n];
  if (ocupado) return;
  if (p.valido) {
    r[p.campo] = form.querySelector("input").value.trim();
    if (!p.valido(r[p.campo])) { aviso = p.falta; return desenhar(); }
  }
  if (n === PASSOS.length - 1) return enviar();
  trocar(1);
});
addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === "INPUT") return;
  form.querySelectorAll(".opcoes button")["abcdefgh".indexOf(e.key.toLowerCase())]?.click();
});
voltar.addEventListener("click", () => trocar(-1));
carregar().then(desenhar, (e) => form.replaceChildren(el("p", { className: "erro" }, `${e.message} Chame a gente no WhatsApp (47) 3056-1121.`)));
