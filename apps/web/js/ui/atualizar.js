// BOTAO ATUALIZAR (02/01/2027, pedido do Fernando): gira enquanto busca e a energia percorre a placa por cima da tela,
// sem fundo. Quando algo e modificado no VEOS (aviso AVISO_FEITO), o botao PULSA ate ser tocado (pedido dele).
// Video: Pixabay 140578 ("Glowing blue circuit board"), licenca de conteudo do Pixabay (uso livre).
import { h } from "./dom.js";

const OLHAR_A_CADA = 60_000, MINIMO = 2200;
const parado = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** O aviso mais novo de coisa feita que veio no radar ("" se nenhum). */
export const ultimaMudanca = (radar) => (radar?.alertas ?? [])
  .filter((a) => a.sentinela === "AVISO_FEITO").reduce((maior, a) => {
    const em = String(a.atualizado_em ?? a.criado_em ?? "");
    return em > maior ? em : maior;
  }, "");

function raio() {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
  p.setAttribute("d", "M13 2 4 14h6l-1 8 9-12h-6z"); svg.append(p);
  return svg;
}

/** A versao publicada: o nome do cache em sw.js, que muda a cada mudanca de tela ("" se nao deu para ler). */
const versaoNoAr = () => fetch("sw.js", { cache: "no-store" }).then((r) => (r.ok ? r.text() : "")).then((t) => /veos-v\d+/.exec(t)?.[0] ?? "").catch(() => "");
let minhaVersao = null; // a desta aba: lida uma vez, quando o painel abre pela primeira vez
const telaNova = async () => { const [minha, noAr] = await Promise.all([minhaVersao, versaoNoAr()]); return Boolean(minha && noAr && minha !== noAr); };

/**
 * atualizar(): busca tudo e redesenha. radar(): le os avisos. desde: ultimaMudanca() do que ja esta na tela.
 * Devolve { el, viu(radar) }.
 */
export function botaoAtualizar({ atualizar, radar, signal }) {
  let ocupado = false, visto = null, video = null;
  minhaVersao ??= versaoNoAr();
  const texto = h("span", { role: "status" }, "Atualizar");
  const el = h("button", { type: "button", class: "at-botao", onclick: () => rodar() },
    h("i", { class: "at-roda" }, raio()), texto);

  function energia() {
    if (parado()) return () => {};
    if (!video) {
      video = h("video", { class: "at-energia", src: "media/energia.mp4", loop: "", playsinline: "", preload: "auto", "aria-hidden": "true" });
      video.muted = true;
    }
    document.body.append(video);
    video.currentTime = 0;
    video.play().catch(() => {});
    requestAnimationFrame(() => video.classList.add("at-ligada"));
    return () => {
      video.classList.remove("at-ligada");
      setTimeout(() => { if (!video.classList.contains("at-ligada")) { video.pause(); video.remove(); } }, 600);
    };
  }

  async function rodar() {
    if (ocupado || signal?.aborted) return;
    ocupado = true; el.disabled = true; el.classList.remove("at-novo"); el.classList.add("at-rodando");
    texto.textContent = "Atualizando…";
    const desligar = energia();
    // saiu tela nova: buscar so os numeros deixaria a tela velha, entao recarrega
    if (await telaNova()) { await espera(parado() ? 0 : MINIMO); location.reload(); return; }
    try {
      await Promise.all([atualizar(), parado() ? null : espera(MINIMO)]);
      texto.textContent = "Atualizado";
    } catch {
      el.classList.add("at-novo");
      texto.textContent = "Não atualizou. Toque de novo";
    }
    desligar();
    ocupado = false; el.disabled = false; el.classList.remove("at-rodando");
    setTimeout(() => { if (!ocupado) texto.textContent = el.classList.contains("at-novo") ? "Há novidade" : "Atualizar"; }, 3000);
  }

  async function olhar() {
    if (ocupado || visto === null || document.hidden || !navigator.onLine) return;
    const [avisos, outraTela] = await Promise.all([radar().catch(() => null), telaNova()]);
    const novo = ultimaMudanca(avisos);
    if (novo > visto || outraTela) { if (novo > visto) visto = novo; el.classList.add("at-novo"); texto.textContent = "Há novidade"; }
  }

  const relogio = setInterval(olhar, OLHAR_A_CADA);
  const aoVoltar = () => { if (!document.hidden) olhar(); };
  document.addEventListener("visibilitychange", aoVoltar);
  signal?.addEventListener("abort", () => {
    clearInterval(relogio);
    document.removeEventListener("visibilitychange", aoVoltar);
    video?.remove();
  });

  return { el, viu: (r) => { const u = ultimaMudanca(r); if (visto === null || u > visto) visto = u; } };
}
