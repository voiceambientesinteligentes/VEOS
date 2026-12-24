// Adaptador do VEOS: links para a bancada DESTE computador (127.0.0.1). Com "codigo" (gerado pelo VEOS, uso unico, 10 min) a
// bancada se conecta a instalacao; sem ele, abre a ficha local com os campos preenchidos.
export function linkBancada({clienteId, projetoId, imovel, codigo, texto="Abrir bancada de automação"}) {
  const url = new URL(codigo ? "http://127.0.0.1:8764/conectar" : "http://127.0.0.1:8764/");
  for (const [nome,valor] of Object.entries({cliente:clienteId, os:projetoId, imovel, codigo})) {
    if (valor) url.searchParams.set(nome,valor);
  }
  const link = document.createElement("a");
  link.href = url.href;
  link.textContent = texto;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}
