// ABAS QUE ROLAM PARA O LADO (celular): a escolhida fica sempre a vista, tambem para quem abre a tela ja numa aba do fim
// (link, voz, voltar). So mexe quando a faixa e nova ou a escolha mudou: a pessoa continua livre para rolar as outras.
let vistas = new WeakMap(); // faixa -> aba que ja foi trazida

function trazer(raiz) {
  for (const aba of raiz.querySelectorAll('.tab[aria-selected="true"], .tab.ativo, .in-aba[aria-selected="true"], .zoho-modulo.ativo')) {
    const faixa = aba.parentElement, f = faixa.getBoundingClientRect(), a = aba.getBoundingClientRect();
    if (!f.width || vistas.get(faixa) === aba) continue;
    vistas.set(faixa, aba);
    if (faixa.scrollWidth > faixa.clientWidth) faixa.scrollLeft += a.left - f.left - (f.width - a.width) / 2;
  }
}

export function abasAVista(raiz) {
  let marcado = 0;
  const marcar = () => { marcado ||= requestAnimationFrame(() => { marcado = 0; trazer(raiz); }); };
  new MutationObserver(marcar).observe(raiz, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
  // a letra do site chegou ou o celular virou: as abas mudaram de largura, a conta e outra
  const refazer = () => { vistas = new WeakMap(); marcar(); };
  let largura = window.innerWidth;
  document.fonts?.addEventListener("loadingdone", refazer);
  window.addEventListener("resize", () => { if (window.innerWidth !== largura) { largura = window.innerWidth; refazer(); } });
}
