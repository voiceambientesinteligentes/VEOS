// Biblioteca: a lista, "+ Novo registro" (abre embaixo do botao) e a ficha de uma decisao com a revisao aberta. API simulada (dados TESTE).
import { api } from "../js/data/api.js";
import { telaBiblioteca, telaRegistroBiblioteca } from "../js/ui/views/biblioteca.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "lista";
history.replaceState(null, "", "#/biblioteca");
const R = { id: "11111111-1111-1111-1111-111111111111", codigo: "BIB-0001", tipo: "decisao", titulo: "Decisão TESTE", conteudo: "Conteúdo TESTE", estado: "vigente", autoridade: "fundador", setores: [], assuntos: ["margem"], versao: 1,
  registrado_em: "2026-10-01T10:00:00Z", autor_nome: "Fernando TESTE", aprovado_em: "2026-10-01T10:00:00Z", vigente_desde: "2026-10-01", dados: {} };
// a API da Biblioteca manda do primeiro passo para o ultimo
const HISTORICO = [["criado", null, "vigente", { tipo: "decisao" }], ["parecer_pedido", null, null, { setor: "financas", participacao: "aprovador", encaminhamento: null }],
  ["parecer_respondido", null, null, { setor: "financas", posicao: "concorda_com_ressalvas" }], ["questionado", "vigente", "vigente", { por: "BIB-0111", hipotese: "a margem TESTE pode ser menor" }],
  ["estado", "vigente", "revogada", { motivo: "a regra TESTE mudou", verificacao: null }]].map(([acao, de_estado, para_estado, detalhe], i) => ({ acao, de_estado, para_estado, detalhe, em: `2026-10-0${i + 1}T10:00:00Z`, membro: { nome: "Fernando TESTE" } }));
Object.assign(api, {
  bibListar: async () => ({ registros: [R, { ...R, id: "2", codigo: "BIB-0002", titulo: "Outra decisão TESTE", restrito: true }], pareceres_pendentes: [] }),
  bibRegistro: async () => ({ registro: R, fontes: [], vinculos: [], pareceres: [], versoes: [R], historico: HISTORICO, eu: { papel: "direcao", tem_autoridade: true } }),
});

rodar(async (v) => {
  const eu = { papel: "direcao" }, botao = (t) => [...v.querySelectorAll("button")].find((b) => b.textContent === t);
  if (caso === "ficha") {
    await telaRegistroBiblioteca(v, R.id, eu);
    const passos = [...v.querySelectorAll(".trilha li")].map((x) => x.textContent);
    if (passos.length !== 5 || !passos[0].startsWith("Situação mudou") || !passos[0].includes("Vigente → Revogada · motivo: a regra TESTE mudou") || !passos[3].includes("Financeiro · para aprovar") || !passos[4].includes("decisão · vigente")) throw new Error(`histórico: ${JSON.stringify(passos)}`);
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
