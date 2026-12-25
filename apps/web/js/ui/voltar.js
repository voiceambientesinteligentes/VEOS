// BOTAO VOLTAR DO ANDROID: com algo aberto por cima da tela (menu, conversa, ficha ao lado), ele fecha isso em vez de trocar
// de tela. A busca e o modo voz sao <dialog>: o navegador ja faz sozinho. No iPhone e no computador nada muda.

/** el: quem abre e fecha por classe ou "hidden"; aberto(): esta aberto agora?; signal: a tela dona dele foi embora. */
export function voltarFecha(el, aberto, fechar, signal) {
  if (!("CloseWatcher" in globalThis) || !matchMedia("(pointer: coarse)").matches) return;
  let vigia = null;
  const soltar = () => { vigia?.destroy(); vigia = null; };
  const olho = new MutationObserver(() => {
    if (!aberto()) return soltar();
    if (vigia) return;
    vigia = new CloseWatcher();
    vigia.addEventListener("close", () => { vigia = null; if (aberto()) fechar(); });
  });
  olho.observe(el, { attributes: true, attributeFilter: ["class", "hidden"] });
  signal?.addEventListener("abort", () => { olho.disconnect(); soltar(); });
}
