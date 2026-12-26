// MOVIMENTO (25/12/2026): as animacoes do VEOS num lugar so. Tudo some com "movimento reduzido" ligado no aparelho.
// Tecnicas estudadas no Magic UI e no 21st.dev (licenca MIT), refeitas em JavaScript puro: a CSP do site nao aceita React nem CDN.
export const reduzido = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Troca o que esta na tela com uma passagem suave: o que tem o mesmo view-transition-name nos dois lados (o nucleo, a
 * aba atual) desliza de um lugar para o outro. Sem suporte no navegador, troca na hora. Resolve quando o DOM ja mudou.
 */
export async function transicao(mudar, tipo = "tela") {
  if (!document.startViewTransition || reduzido() || document.hidden) return void (await mudar());
  document.documentElement.dataset.passagem = tipo;
  const t = document.startViewTransition(mudar);
  t.ready.catch(() => {}); // interrompida por outra troca: o DOM muda do mesmo jeito
  t.finished.catch(() => {}).finally(() => { if (document.documentElement.dataset.passagem === tipo) delete document.documentElement.dataset.passagem; });
  await t.updateCallbackDone;
}

/** Numero que conta de um valor (0) ate o outro, uma vez, rapido. O texto final e escrito exatamente como veio. */
export function contarAte(el, valor, escrever = String, de = 0) {
  const fim = Number(valor), vez = el.contagem = (el.contagem ?? 0) + 1; // valor novo no meio da contagem: vale o ultimo
  el.textContent = escrever(fim);
  if (reduzido() || document.hidden || !Number.isFinite(fim) || fim === de) return el;
  const inicio = performance.now(), dur = 700;
  const passo = (agora) => {
    const t = Math.min(1, Math.max(0, (agora - inicio) / dur)), k = 1 - (1 - t) ** 4;
    if (el.contagem !== vez) return;
    el.textContent = escrever(t < 1 ? de + (fim - de) * k : fim);
    if (t < 1 && el.isConnected !== false) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
  return el;
}

/** Boa noticia (ex.: negocio ganho): faixa no alto com a luz correndo na borda e o valor contando. Some sozinha. */
export function comemorar(texto, valor = null, escrever = String) {
  const no = (tag, classe, t = "") => { const e = document.createElement(tag); if (classe) e.className = classe; e.textContent = t; return e; };
  const faixa = no("div", "boa-nova");
  faixa.setAttribute("role", "status");
  faixa.append(no("span", "nucleo-mini"), no("span", "", texto));
  if (Number.isFinite(valor) && valor > 0) faixa.append(contarAte(no("strong"), valor, escrever));
  document.body.append(faixa);
  setTimeout(() => { faixa.classList.add("saindo"); setTimeout(() => faixa.remove(), 300); }, 4600);
}

/** Luz que segue o cursor nos cartoes (CSS usa --mx e --my). Um ouvinte so, e nada em tela de toque. */
export function ligarLuz(seletor) {
  if (!matchMedia("(pointer: fine)").matches || reduzido()) return;
  let quadro = 0;
  addEventListener("pointermove", (e) => {
    if (quadro) return;
    quadro = requestAnimationFrame(() => {
      quadro = 0;
      const alvo = e.target instanceof Element && e.target.closest(seletor);
      if (!alvo) return;
      const r = alvo.getBoundingClientRect();
      alvo.style.setProperty("--mx", `${Math.round(e.clientX - r.left)}px`);
      alvo.style.setProperty("--my", `${Math.round(e.clientY - r.top)}px`);
    });
  }, { passive: true });
}
