// Agendamento em passos (uma pergunta por tela). Mesma api e mesma agenda do formulario de uma pagina so.
import { chamar, data, linkWhatsApp, quandoPorExtenso } from "../comum.js";

const form = document.getElementById("passo"), barra = document.getElementById("barra"), voltar = document.getElementById("voltar");
const TOPICOS = ["Automação e iluminação", "Som ambiente e caixas de som", "Rede e Wi-Fi", "Cortinas e persianas motorizadas", "Infraestrutura no projeto"];
const r = { topico: "", dia: "", hora: "", escritorio: "", nome: "", whatsapp: "", cidade: "", site: "" };
let livres = [], n = 0, aviso = "";

const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const opcoes = (lista, campo) => el("div", { className: "opcoes" }, ...lista.map(([valor, rotulo]) => {
  const b = el("button", { type: "button" }, rotulo);
  b.setAttribute("aria-pressed", String(r[campo] === valor));
  b.addEventListener("click", () => { if (campo === "dia" && r.dia !== valor) r.hora = ""; r[campo] = valor; avancar(); });
  return b;
}));
const texto = (campo, titulo, attrs, valido, falta) => ({ titulo, campo, valido, falta, corpo: () => el("input", { name: campo, value: r[campo], ariaLabel: titulo, ...attrs }) });

const PASSOS = [
  { titulo: "Agende sua primeira reunião", nota: "São três reuniões gratuitas no seu escritório, sobre automação, som, rede e Wi-Fi no projeto. Leva um minuto.", botao: "Começar" },
  { titulo: "Qual desses tópicos você acha mais relevante ou urgente?", campo: "topico", corpo: () => opcoes(TOPICOS.map((t) => [t, t]), "topico") },
  { titulo: "Qual dia fica melhor?", campo: "dia", corpo: () => opcoes(livres.map((x) => [x.dia, data(x.dia, { weekday: "long", day: "numeric", month: "long" })]), "dia") },
  { titulo: "Em qual horário?", campo: "hora", corpo: () => opcoes((livres.find((x) => x.dia === r.dia)?.horarios ?? []).map((h) => [h, h]), "hora") },
  texto("escritorio", "Qual o nome do escritório?", { autocomplete: "organization", maxLength: 100 }, (v) => v.length >= 2, "Escreva o nome do escritório."),
  texto("nome", "E o seu nome?", { autocomplete: "name", maxLength: 80 }, (v) => v.length >= 2, "Escreva o seu nome."),
  texto("whatsapp", "Seu WhatsApp, com DDD", { type: "tel", inputMode: "tel", autocomplete: "tel", maxLength: 20 }, (v) => v.replace(/\D/g, "").length >= 10, "Informe o número com DDD."),
  texto("cidade", "Em qual cidade fica o escritório?", { autocomplete: "address-level2", maxLength: 80 }, (v) => v.length >= 2, "Escreva a cidade."),
];

function desenhar() {
  const p = PASSOS[n], ultimo = n === PASSOS.length - 1;
  barra.value = n / PASSOS.length;
  voltar.hidden = n === 0;
  const partes = [el("h1", {}, p.titulo)];
  if (p.nota) partes.push(el("p", { className: "nota" }, p.nota));
  if (p.corpo) partes.push(p.corpo());
  partes.push(el("p", { className: "erro", role: "alert" }, aviso));
  if (p.botao || p.valido) partes.push(el("button", { type: "submit", className: "chama" }, p.botao ?? (ultimo ? "Marcar a reunião" : "Continuar")));
  aviso = "";
  form.replaceChildren(...partes);
  form.querySelector("input")?.focus();
}
function avancar() { n += 1; desenhar(); }

async function carregar() {
  livres = (await chamar()).dias;
  if (!livres.length) throw new Error("Sem horário livre agora.");
}
async function enviar() {
  const botao = form.querySelector(".chama");
  botao.disabled = true;
  botao.textContent = "Marcando…";
  const corpo = { ...r, quando: `${r.dia}T${r.hora}` };
  try {
    await chamar(corpo);
  } catch (x) {
    aviso = x.message;
    if (x.status === 409) { await carregar().catch(() => {}); r.hora = ""; n = 2; }
    return desenhar();
  }
  const quando = quandoPorExtenso(r.dia, r.hora), zap = linkWhatsApp(quando, r);
  barra.value = 1;
  voltar.hidden = true;
  form.replaceChildren(el("h1", {}, "Reunião marcada"), el("p", { className: "nota" }, `${quando}. Abrindo o WhatsApp para você confirmar com a gente…`), el("a", { className: "chama", href: zap }, "Abrir o WhatsApp"));
  setTimeout(() => location.assign(zap), 1500);
}
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const p = PASSOS[n];
  if (p.valido) {
    r[p.campo] = form.querySelector("input").value.trim();
    if (!p.valido(r[p.campo])) { aviso = p.falta; return desenhar(); }
  }
  if (n === PASSOS.length - 1) return enviar();
  avancar();
});
voltar.addEventListener("click", () => { n -= 1; desenhar(); });
carregar().then(desenhar, (e) => form.replaceChildren(el("p", { className: "erro" }, `${e.message} Chame a gente no WhatsApp (47) 3056-1121.`)));
