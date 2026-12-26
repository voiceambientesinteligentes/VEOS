// Biblioteca: a lista, "+ Novo registro" (abre embaixo do botao) e a ficha de uma decisao com a revisao aberta. API simulada (dados TESTE).
import { api } from "../js/data/api.js";
import { telaBiblioteca, telaRegistroBiblioteca } from "../js/ui/views/biblioteca.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "lista";
history.replaceState(null, "", "#/biblioteca");
const R = { id: "11111111-1111-1111-1111-111111111111", codigo: "BIB-0001", tipo: "decisao", titulo: "Decisão TESTE", conteudo: "Conteúdo TESTE", estado: "vigente", autoridade: "fundador", setores: [], assuntos: ["margem"], versao: 1,
  registrado_em: "2026-10-01T10:00:00Z", autor_nome: "Fernando TESTE", aprovado_em: "2026-10-01T10:00:00Z", vigente_desde: "2026-10-01", dados: {} };
Object.assign(api, {
  bibListar: async () => ({ registros: [R, { ...R, id: "2", codigo: "BIB-0002", titulo: "Outra decisão TESTE", restrito: true }], pareceres_pendentes: [] }),
  bibRegistro: async () => ({ registro: R, fontes: [], vinculos: [], pareceres: [], versoes: [R], historico: [{ acao: "criado", em: "2026-10-01T10:00:00Z", membro: { nome: "Fernando TESTE" }, detalhe: {} }], eu: { papel: "direcao", tem_autoridade: true } }),
});

rodar(async (v) => {
  const eu = { papel: "direcao" }, botao = (t) => [...v.querySelectorAll("button")].find((b) => b.textContent === t);
  if (caso === "ficha") {
    await telaRegistroBiblioteca(v, R.id, eu);
    botao("Revisar (nova versão)").click();
    if (!botao("Criar nova versão") || v.querySelector("#rv-tit").value !== R.titulo) throw new Error("a revisão não abriu com o texto atual");
    return;
  }
  await telaBiblioteca(v, "decisoes", eu);
  if (!v.textContent.includes("Outra decisão TESTE") || !v.textContent.includes("2 registros")) throw new Error("lista incompleta");
  if (caso === "novo") {
    const novo = botao("+ Novo registro");
    novo.click();
    if (document.activeElement?.id !== "nv-tit") throw new Error("não abriu com o cursor no título");
    if (v.querySelector("#nv-tit").getBoundingClientRect().top > v.querySelector("#bib-busca").getBoundingClientRect().top) throw new Error("o formulário tem de abrir embaixo do botão, antes da lista");
    novo.click();
    if (v.querySelector("#nv-tit")) throw new Error("tocar de novo não fecha");
    novo.click();
  }
});
