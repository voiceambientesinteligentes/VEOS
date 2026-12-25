// Kit das telas simuladas: roda a tela com a API substituida por dados TESTE e grava o
// resultado em <body data-*> para o scripts/testar-telas.mjs ler (Edge headless --dump-dom).
// Confere: tela pronta, erros de JS, rolagem lateral, textos "null"/"undefined"/"NaN" e palavra partida em botao.
const erros = [];
window.addEventListener("error", (e) => erros.push(String(e.message)));
window.addEventListener("unhandledrejection", (e) => erros.push(String(e.reason?.stack || e.reason)));

/** Palavra normal cortada ao meio num botao, rotulo ou etiqueta ("Ativida/de"): o espaco ficou apertado demais. */
function palavrasPartidas(raiz) {
  const achadas = new Set();
  for (const e of raiz.querySelectorAll("button, .btn, label, th, .stamp")) {
    if (!e.getClientRects().length) continue;
    const nos = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    while (nos.nextNode()) {
      for (const m of nos.currentNode.data.matchAll(/\p{L}{3,20}/gu)) {
        const r = document.createRange();
        r.setStart(nos.currentNode, m.index); r.setEnd(nos.currentNode, m.index + m[0].length);
        if (new Set([...r.getClientRects()].filter((c) => c.width > 0.5).map((c) => Math.round(c.top))).size > 1) achadas.add(m[0]);
      }
    }
  }
  return [...achadas];
}

export async function rodar(fn, { esperar = 0 } = {}) {
  const b = document.body;
  try {
    await fn(document.getElementById("view"));
    if (esperar) await new Promise((r) => setTimeout(r, esperar));
  } catch (e) {
    erros.push(String(e?.stack || e));
  }
  const texto = document.getElementById("view").innerText;
  const ruins = (texto.match(/\b(?:null|undefined|NaN)+\b/g) || []);
  b.dataset.largura = String(window.innerWidth);
  b.dataset.overflow = String(document.documentElement.scrollWidth > window.innerWidth + 1);
  if (b.dataset.overflow === "true") {
    // quem estoura a largura (fora das tabelas, que rolam dentro do proprio quadro)
    b.dataset.largos = [...document.querySelectorAll("#view *")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && !e.closest(".table-wrap"))
      .slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(" ")[0]} "${(e.textContent || "").trim().slice(0, 30)}"`).join("; ");
  }
  b.dataset.ruins = ruins.join(",");
  b.dataset.partidas = palavrasPartidas(document.getElementById("view")).slice(0, 5).join(", ");
  b.dataset.erros = erros.join(" | ").slice(0, 2000);
  b.dataset.pronto = "1";
}
