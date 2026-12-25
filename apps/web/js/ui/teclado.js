// TECLADO DO CELULAR: quanto da tela sobra quando ele abre. O navegador nao encolhe a pagina; quem e fixo ficaria atras dele.
/** Teclado aberto: a conversa e a busca ocupam so a parte da tela que sobrou (css .teclado), em vez de ficar atras dele. */
export function vigiarTeclado(vv = window.visualViewport) {
  if (!vv || !matchMedia("(pointer: coarse)").matches) return;
  const raiz = document.documentElement;
  let cheia = 0, largura = 0;
  const medir = () => {
    if (vv.scale > 1.05) return raiz.classList.remove("teclado"); // aproximou com os dedos: nao e teclado
    if (Math.abs(vv.width - largura) > 1) { largura = vv.width; cheia = 0; } // virou o aparelho
    cheia = Math.max(cheia, vv.height);
    const aberto = cheia - vv.height > 150;
    raiz.classList.toggle("teclado", aberto);
    if (aberto) { raiz.style.setProperty("--vv-topo", `${Math.round(vv.offsetTop)}px`); raiz.style.setProperty("--vv-alto", `${Math.round(vv.height)}px`); }
  };
  vv.addEventListener("resize", medir);
  vv.addEventListener("scroll", medir);
  medir();
}
