// LISTA DA CAIXA DE ESCOLHA (26/12/2026): no computador ela abre dentro da pagina, no desenho do painel (css/orbital.css), e por isso as
// teclas e o mouse passariam para o que esta atras. Com a lista aberta o que se faz nela fica nela: Esc fecha so a lista (nao a gaveta com o
// que ja foi digitado), "/" nao abre a busca e o mouse nao arrasta o cartao do funil.
const lista = () => CSS.supports("selector(select:open)") && document.querySelector("select:open");

export function ligarEscolhas() {
  addEventListener("keydown", (e) => { if (lista()) e.stopPropagation(); }, true);
  addEventListener("dragstart", (e) => { if (lista()) e.preventDefault(); }, true);
}
