// FAIXA DE LEMBRETES (31/12/2026, pedido do Fernando): as atividades atrasadas e dos proximos 7 dias passam devagar no alto da tela.
// Tocar numa delas abre a propria atividade na agenda. Para com o mouse em cima; com "movimento reduzido", fica parada e rola com o dedo.
import { api } from "../data/api.js";
import { diaSP, horaSP, situacaoAtividade } from "../domain/funil.js";
import { h } from "./dom.js";

const PIXELS_POR_SEGUNDO = 40, DIAS = 7, VALE_MS = 30_000;
let caixa = null, timer = null, lidoEm = 0, desenhado = "";

const quando = (a, sit) => {
  const [, mes, dia] = diaSP(a.quando).split("-");
  if (sit === "atrasada") return `Atrasada · ${dia}/${mes}`;
  return `${sit === "hoje" ? "Hoje" : `${dia}/${mes}`} ${horaSP(a.quando)}`;
};

function item(a, copia) {
  const sit = situacaoAtividade(a);
  return h("a", { class: `fx-item fx-${sit}`, href: `#/funil?aba=agenda&atividade=${a.id}`, title: a.titulo, tabindex: copia ? "-1" : null },
    h("span", { class: "fx-ponto", "aria-hidden": "true" }), h("small", null, quando(a, sit)), h("span", { class: "fx-titulo" }, a.titulo));
}

function desenhar(lista) {
  const marca = lista.map((a) => `${a.id}|${a.quando}|${a.titulo}|${situacaoAtividade(a)}`).join();
  if (marca === desenhado) return; // nada mudou: a faixa segue de onde esta
  desenhado = marca;
  caixa.hidden = !lista.length;
  const grupo = (copia) => h("div", { class: `fx-grupo${copia ? " fx-copia" : ""}`, "aria-hidden": copia ? "true" : null }, lista.map((a) => item(a, copia)));
  const trilho = h("div", { class: "fx-trilho" }, grupo(false), grupo(true));
  caixa.replaceChildren(trilho);
  if (lista.length) trilho.style.animationDuration = `${Math.max(20, trilho.firstElementChild.offsetWidth / PIXELS_POR_SEGUNDO)}s`;
}

async function atualizar(forcar = false) {
  if (!caixa || (!forcar && Date.now() - lidoEm < VALE_MS)) return;
  lidoEm = Date.now();
  try {
    const { atividades } = await api.funilAtividades();
    if (!caixa) return;
    const limite = Date.now() + DIAS * 86_400_000;
    desenhar(atividades.filter((a) => a.estado === "agendada" && Date.parse(a.quando) <= limite).sort((a, b) => Date.parse(a.quando) - Date.parse(b.quando)).slice(0, 20));
  } catch { /* sem rede ou sem acesso ao funil: tenta na proxima */ }
}

const aoTrocar = () => atualizar();
const aoMudar = () => atualizar(true);

export function iniciarFaixa() {
  if (timer) return;
  caixa = document.getElementById("faixa");
  timer = setInterval(() => { if (!document.hidden) atualizar(true); }, 5 * 60_000);
  addEventListener("hashchange", aoTrocar);
  addEventListener("veos:atividades", aoMudar);
  atualizar(true);
}

export function pararFaixa() {
  clearInterval(timer);
  removeEventListener("hashchange", aoTrocar);
  removeEventListener("veos:atividades", aoMudar);
  if (caixa) { caixa.hidden = true; caixa.replaceChildren(); }
  caixa = null; timer = null; desenhado = ""; lidoEm = 0;
}
