// Prospeccao > Escritorios pelo CNPJ (CSO-17): vazio ate a primeira rodada, lista com contagem e cidades, "Virar parceiro",
// recusado sem telefone nem e-mail e a aba dentro de #/prospeccao. API simulada com dados TESTE (CNPJs inventados).
import { api } from "../js/data/api.js";
import { telaEscritoriosCnpj } from "../js/ui/views/escritorios_cnpj.js";
import { telaProspeccao } from "../js/ui/views/captacao.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "lista";
const E = (n, o = {}) => ({
  cnpj: `1234567${n}000190`.slice(0, 14), razao_social: `ESTUDIO TESTE ${n} ARQUITETURA E INTERIORES LTDA`, nome_fantasia: n === 1 ? "ATELIE TESTE COM UM NOME BEM COMPRIDO PARA QUEBRAR A LINHA NO CELULAR" : null,
  area: n === 2 ? "interiores" : "arquitetura", cnae_principal: "7111100", cnaes_secundarios: [], uf: "SC", municipio: "BALNEARIO CAMBORIU", bairro: "CENTRO",
  logradouro: "AVENIDA BRASIL, 1000, SALA 1501 TORRE COMERCIAL", cep: "88330-000", telefones: ["(47) 3333-4444", "(47) 99999-8888"], email: `contato${n}@estudioteste-exemplo-muito-longo.com.br`,
  data_inicio: "2015-03-12", situacao: "ativa", porte: "micro", competencia: "2026-12", lead_registro_id: null, ...o,
});
const itens = [E(1), E(2, { email: null }), E(3, { telefones: [], municipio: "ITAJAI" }), E(4, { lead_registro_id: "44444444-4444-4444-4444-444444444444" }), E(5, { telefones: [], email: null })];
const rodada = { competencia: "2026-12", regiao: { ufs: ["SC"], municipios: [] }, completa: true, encontrados: 1234, gravados: 1234, sairam: 3, concluida_em: "2026-12-15T09:00:00Z" };
const pedidos = [];
Object.assign(api, {
  prospeccaoEscritorios: async (f) => {
    pedidos.push(f);
    if (caso === "vazio") return { total: 0, itens: [], cidades: [], ultima_rodada: null, por_pagina: 30 };
    if (caso === "filtro-vazio" && f.municipio) return { total: 0, itens: [], cidades: [{ municipio: "BALNEARIO CAMBORIU", total: 812 }, { municipio: "ITAJAI", total: 3 }], ultima_rodada: rodada, por_pagina: 30 };
    return { total: 1234, itens, cidades: [{ municipio: "BALNEARIO CAMBORIU", total: 812 }, { municipio: "ITAJAI", total: 3 }], ultima_rodada: rodada, por_pagina: 30 };
  },
  escritorioVirarLead: async (cnpj) => {
    const e = itens.find((x) => x.cnpj === cnpj);
    if (!e?.telefones.length && !e?.email) throw new Error("Este escritório não tem telefone nem e-mail na Receita: não dá para fazer contato.");
    return { cnpj, registro_id: "55555555-5555-5555-5555-555555555555", repetido: false };
  },
  setor: async () => ({ registros: [], tarefas: [], alertas: [] }),
  me: async () => ({ papel: "vendas", nome: "TESTE" }),
});

rodar(async (v) => {
  const t = () => v.textContent;
  const exigir = (...xs) => { for (const x of xs) if (!t().includes(x)) throw new Error(`falta: ${x}`); };
  const esperar = (ms = 40) => new Promise((r) => setTimeout(r, ms));
  const botoes = (texto) => [...v.querySelectorAll("button")].filter((x) => x.textContent === texto);
  if (caso === "abas") {
    location.hash = "#/prospeccao?aba=cnpj";
    await telaProspeccao(v);
    exigir("Prospecção ativa", "Escritórios pelo CNPJ", "1.234 escritórios encontrados");
    [...v.querySelectorAll(".tab")].find((b) => b.textContent === "Prospecção ativa").click();
    await esperar(80);
    exigir("Onde encontrar");
    return;
  }
  await telaEscritoriosCnpj(v);
  if (caso === "vazio") {
    exigir("Escritórios pelo CNPJ", "A lista chega na primeira rodada mensal", "Não precisa fazer nada agora");
    if (botoes("Virar parceiro").length) throw new Error("vazio não deveria ter botão");
  } else if (caso === "lista") {
    exigir("1.234 escritórios encontrados", "dados da Receita de 12/2026", "Atelie Teste", "Balneario Camboriu (812)", "(47) 3333-4444", "sem e-mail", "Sem telefone na Receita",
      "CNPJ 12.345.671/0001-90", "Já é parceiro", "Página 1 de 42", "Próxima", "Design de interiores", "De onde vêm esses dados");
    if (pedidos[0].lead !== "sem") throw new Error("padrão deveria ser só quem ainda não é lead");
  } else if (caso === "lead") {
    botoes("Virar parceiro")[0].click();
    await esperar(80);
    exigir("Parceiro prospectado criado no Comercial", "Ver parceiros");
  } else if (caso === "marcar") {
    const barra = v.querySelector(".barra-marcados");
    if (barra.checkVisibility()) throw new Error("a barra da campanha só aparece com escritório marcado");
    for (const m of [...v.querySelectorAll('input[id^="esc-"]')].slice(0, 2)) m.click();
    await esperar();
    if (!botoes("Adicionar à campanha (2)").length) throw new Error("falta: Adicionar à campanha (2)");
    const { top, bottom } = barra.getBoundingClientRect();
    if (!barra.checkVisibility() || top < 0 || bottom > window.innerHeight) throw new Error("com escritório marcado, a barra da campanha precisa estar à vista");
  } else if (caso === "sem-telefone") {
    botoes("Virar parceiro")[3].click();
    await esperar(80);
    exigir("nem e-mail");
  } else if (caso === "filtro-vazio") {
    const sel = v.querySelector("#ec-cidade");
    sel.value = "ITAJAI";
    sel.dispatchEvent(new Event("change"));
    await esperar(80);
    exigir("Nenhum escritório com esses filtros");
    if (pedidos.at(-1).municipio !== "ITAJAI") throw new Error("filtro de cidade não foi enviado");
  }
});
