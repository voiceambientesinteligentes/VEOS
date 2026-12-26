// TABELA QUE NAO CABE (26/12/2026): em vez de esconder colunas para o lado, cada linha vira um cartao (o nome em cima, o resto
// em pares) e volta a ser tabela quando couber. No celular o CSS ja faz isso sempre; aqui e para tablet, janela pela metade e
// letra aumentada. Uma regra so, ligada na tela em js/main.js; vale para table() e tabelaAberta() (ui/dom.js).
function medir(quadro) {
  if (!quadro.clientWidth || !quadro.querySelector(":scope > .table td[data-rotulo]")) return; // painel fechado, ou tabela montada a mao
  // so volta com folga: a barra de rolagem que aparece e some (os cartoes sao mais altos) mudava a largura e a tela ficava trocando sem parar
  if (quadro.classList.contains("em-cartoes")) { if (quadro.clientWidth >= Number(quadro.dataset.precisa) + 20) quadro.classList.remove("em-cartoes"); return; }
  if (quadro.scrollWidth > quadro.clientWidth + 2) { quadro.dataset.precisa = quadro.scrollWidth; quadro.classList.add("em-cartoes"); }
}

export function tabelasQueCabem(raiz) {
  // mudou de tamanho (abriu o painel, girou o tablet, chegaram linhas): mede de novo no quadro seguinte
  const olho = new ResizeObserver((vistos) => requestAnimationFrame(() => { for (const q of new Set(vistos.map((v) => v.target.closest(".table-wrap")))) if (q) medir(q); }));
  const novas = () => { for (const q of raiz.querySelectorAll(".table-wrap:not([data-medida])")) { q.dataset.medida = "1"; medir(q); for (const e of [q, ...q.children]) olho.observe(e); } };
  new MutationObserver(novas).observe(raiz, { childList: true, subtree: true });
  novas();
  document.fonts?.ready.then(() => { for (const q of raiz.querySelectorAll(".table-wrap")) medir(q); }); // a letra do site chegou: as larguras mudam
}
