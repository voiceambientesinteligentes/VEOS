import { api } from "../js/data/api.js";
import { telaPendentesProdutos, telaProduto, telaProdutos, telaRevisaoProdutos } from "../js/ui/views/produtos.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1);
const FOTO = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'><rect width='10' height='10' fill='%23ccc'/></svg>";
const ID = "11111111-1111-1111-1111-111111111111";
const enviados = [];
const P = { id: ID, codigo: "PRD-0001", nome: "Abridor de Portão de Garagem ESP32C3 (adaptador EU) - IoTorero TESTE", marca: "IoTorero", modelo: null, unidade: "un", tipo: "produto", situacao: "revisar",
  custo_ultimo: 124.59, custo_data: "2026-04-13", custo_min: 120, custo_max: 130.5, preco_venda: null, zoho_item_id: null, origem: "aliexpress", imagem: "PRD-0001.jpg", foto: FOTO, descricao: null, categoria: null };
Object.assign(api, {
  produtos: async () => ({ total: 2, pagina: 1, produtos: [{ ...P, duplicados_a_revisar: 1 }, { ...P, id: "22222222-2222-2222-2222-222222222222", codigo: "PRD-0002", nome: "Sensor TESTE", situacao: "ativo", foto: null, preco_venda: 300, duplicados_a_revisar: 0 }] }),
  produto: async () => ({ produto: P, pode: { custo: true, preco: true, editar: true, duplicados: true },
    fontes: [{ sku_interno: "AE-1005008477848028-01", variante: "EU Adaptor", fornecedor: "Loja oficial TESTE", nome_fornecedor: "O abridor de porta de garagem IoTorero Homekit ESP32C3 funciona com assistente doméstico TESTE", situacao_anuncio: "Anúncio removido do AliExpress (página não encontrada)",
      ultimo_preco: 124.59, ultima_compra: "2026-04-13", qtd_total: 1, n_pedidos: 1, link: "https://pt.aliexpress.com/item/1.html", agrupamento_a_confirmar: true, foto: FOTO, descricao: "Descrição TESTE",
      ficha: [{ atributo: "Método de comunicação", valor: "Wi-Fi" }, { atributo: "Tensão", valor: "5V" }] }],
    compras: [{ data: "2026-04-13", pedido: "8210135306873314", loja: "Loja TESTE", variante: "EU Adaptor", quantidade: 1, preco_unit: 124.59, status: "Concluído" }],
    vinculos: [{ id: 7, relacao: "possivel_duplicado", situacao: "a_revisar", preferencia: null, zoho_item_id: "4823000000999", evidencia: "Só o nome parece (35% das palavras em comum).", zoho: { nome: "ABRIDOR PORTAO TESTE", sku: "ABR.1", compra: "120", venda: null } }],
    historico: [{ campo: "custo_ultimo", de: null, para: 124.59, motivo: "Importação AliExpress", origem: "importacao_aliexpress", em: "2026-10-01T12:00:00Z", quem: "importação" }] }),
  produtosRevisao: async () => ({ vinculos: [{ id: 7, relacao: "possivel_duplicado", evidencia: "Só o nome parece.", zoho_item_id: "4823000000999", zoho: { nome: "ABRIDOR TESTE" }, produto: { id: ID, codigo: "PRD-0001", nome: "Abridor TESTE" }, foto: FOTO }],
    agrupamentos: [{ id: ID, codigo: "PRD-0014", nome: "Controle Remoto IR TESTE", foto: FOTO }] }),
  produtoPreco: async (id, d) => { enviados.push(["preco", d]); return { ok: true }; },
  produtoVinculo: async (id, d) => { enviados.push(["vinculo", id, d]); return { ok: true }; },
  produtoEditar: async (id, d) => { enviados.push(["editar", d]); return { ok: true }; },
  produtosPendentes: async (situacao = "pendente") => ({ situacao, desde: "2026-10-06", pode_resolver: true, totais: { pendente: 2, cadastrado: 0, dispensado: 0 }, leitura: {},
    itens: situacao !== "pendente" ? [] : [
      { id: 31, chave: "zoho:TESTE1", zoho_item_id: "TESTE1", nome: "Sensor de presença TESTE", unidade: "un", motivo: "sem_produto_veos", primeiro_orcamento: "EST-T001", primeiro_em: "2026-10-06", orcamentos: ["EST-T001", "EST-T002"], ocorrencias: 2, ultimo_preco_venda: 120, situacao: "pendente", produto: null },
      { id: 32, chave: "texto:kit teste", zoho_item_id: null, nome: "Kit de componentes TESTE", unidade: null, motivo: "sem_item_zoho", primeiro_orcamento: "EST-T002", primeiro_em: "2026-10-07", orcamentos: ["EST-T002"], ocorrencias: 1, ultimo_preco_venda: 450, situacao: "pendente", produto: null }] }),
  produtoPendenteResolver: async (id, d) => { enviados.push(["pendente", id, d]); return { ok: true }; },
  catalogoMesclagem: async () => ({ pode_mesclar: true, resumo: { itens_zoho: 534, produtos_veos: 139, ja_ligados: 19, a_ligar: 3, a_revisar: 37, parecidos: 5, novos: 470, repetidos_no_zoho: 2, pronto: false },
    novos: [{ nome: "Cabo HDMI TESTE", tipo: "produto", situacao: "ativo", repetidos: 1 }, { nome: "Instalação TESTE", tipo: "servico", situacao: "inativo", repetidos: 0 }], parecidos: [{ nome: "PROJETOR TESTE", codigo: "PRD-0003", evidencia: "mesmo nome no Zoho e no VEOS" }], ligar: [] }),
  catalogoMesclar: async () => { enviados.push(["mesclar"]); return { criados: 470, ligados: 3, vinculos_a_revisar: 7, pulados: 0 }; },
});
window.prompt = (m, padrao) => padrao ?? "TESTE";
const espera = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const set = (v, id, val) => { const el = v.querySelector(`#${id}`); el.value = val; el.dispatchEvent(new Event("input", { bubbles: true })); };

rodar(async (v) => {
  if (caso === "lista") {
    await telaProdutos(v);
    if (!v.textContent.includes("1 duplicado(s) a revisar") || !v.textContent.includes("Venda: não definido") || !v.querySelector(".produto-sem-foto")) throw new Error("lista incompleta");
    await espera();
    if (!v.textContent.includes("2 produto(s) entraram em orçamentos sem cadastro") || !v.querySelector('a[href="#/produtos/pendentes"]')) throw new Error("aviso de cadastro pendente ausente");
    for (const x of ["Catálogo único com o Zoho", "Itens no Zoho", "534", "Para trazer", "473", "Para revisar", "42", "Cabo HDMI TESTE · +1 repetido(s)", "Instalação TESTE (serviço) (inativo no Zoho)", "PROJETOR TESTE ↔ PRD-0003"]) if (!v.textContent.includes(x)) throw new Error(`catálogo único: faltou ${x}`);
    [...v.querySelectorAll("button")].find((b) => b.textContent.startsWith("Trazer para o catálogo")).click();
    await espera();
    if (!enviados.some((e) => e[0] === "mesclar") || !v.textContent.includes("Pronto: 470 produto(s) novo(s), 3 ligado(s)")) throw new Error("mesclar não chamou a API ou não confirmou");
  }
  if (caso === "pendentes") {
    await telaPendentesProdutos(v);
    const t = v.textContent;
    for (const x of ["Sensor de presença TESTE", "Item do Zoho sem produto no VEOS", "2 vez(es) em 2 orçamento(s): EST-T001, EST-T002", "R$ 120,00/un", "Digitado no orçamento, sem item no Zoho", "Pendentes (2)"]) if (!t.includes(x)) throw new Error(`faltou: ${x}`);
    set(v, "pend-31-marca", "Marca TESTE");
    [...v.querySelectorAll("button")].find((b) => b.textContent === "Cadastrar produto").click();
    await espera();
    const c = enviados.find((e) => e[0] === "pendente" && e[1] === 31)?.[2];
    if (!c || c.acao !== "cadastrar" || c.nome !== "Sensor de presença TESTE" || c.marca !== "Marca TESTE" || c.unidade !== "un") throw new Error("cadastrar errado: " + JSON.stringify(enviados));
    const motivo = v.querySelector('input[aria-label="Motivo para dispensar Kit de componentes TESTE"]');
    motivo.value = "Item genérico TESTE";
    [...v.querySelectorAll("button")].filter((b) => b.textContent === "Dispensar").at(-1).click();
    await espera();
    const d = enviados.find((e) => e[0] === "pendente" && e[1] === 32)?.[2];
    if (!d || d.acao !== "dispensar" || d.motivo !== "Item genérico TESTE") throw new Error("dispensar errado: " + JSON.stringify(enviados));
  }
  if (caso === "ficha" || caso === "preco") {
    await telaProduto(v, ID);
    const t = v.textContent;
    for (const x of ["AE-1005008477848028-01", "Anúncio removido", "Conferir foto", "Método de comunicação", "Possível duplicado", "8210135306873314", "não definido"]) if (!t.includes(x)) throw new Error(`faltou: ${x}`);
    if (caso === "preco") {
      set(v, "pr-frete", "10,00"); set(v, "pr-imp", "50,00"); set(v, "pr-dv", "15"); set(v, "pr-df", "12"); set(v, "pr-ml", "18");
      if (!v.textContent.includes("R$ 184,59") || !v.textContent.includes("R$ 335,62")) throw new Error("simulacao errada: " + v.querySelector(".stack-s")?.textContent);
      [...v.querySelectorAll("button")].find((b) => b.textContent === "Registrar como preço de venda").click();
      await espera();
      if (enviados[0]?.[1]?.valor !== "335.62" || enviados[0][1].campo !== "preco_venda") throw new Error(JSON.stringify(enviados));
    }
  }
  if (caso === "revisao") {
    await telaRevisaoProdutos(v);
    [...v.querySelectorAll("button")].find((b) => b.textContent === "Não é o mesmo").click();
    await espera();
    if (JSON.stringify(enviados[0]) !== JSON.stringify(["vinculo", 7, { situacao: "descartado", preferencia: null }])) throw new Error(JSON.stringify(enviados));
    if (!v.textContent.includes("PRD-0014")) throw new Error("agrupamento ausente");
  }
});
