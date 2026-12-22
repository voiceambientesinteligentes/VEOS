import { api } from "../js/data/api.js";
import { telaIndependencia } from "../js/ui/views/independencia.js";
import { rodar } from "./_kit.js";

api.zohoEspelho = async () => ({ produtos: ["books"], sync: [], ultima_rodada: null,
  contagens: [{ produto: "books", modulo: "items", total: 534 }, { produto: "books", modulo: "estimates", total: 199 }] });
api.sistemaIndependencia = async () => ({ catalogo: { pronto: false, itens_zoho: 534, novos: 470, a_ligar: 3, parecidos: 5 }, duplicados_a_revisar: 37, cadastro_pendente: 0, produtos_sem_item: 2,
  exportacoes: {}, sync: [{ produto: "books", modulo: "items", estado: "ok", ultima_execucao_em: "2026-12-22T12:00:00Z" }, { produto: "books", modulo: "estimates", estado: "ok", ultima_execucao_em: "2026-12-22T12:00:00Z" }],
  orcamentos_zoho_30d: 0, orcamentos_veos_30d: 2, escritas_zoho_30d: 0 });
rodar(async (v) => {
  await telaIndependencia(v);
  for (const x of ["Nada é desligado por esta tela", "Verificações técnicas", "3 de 7", "Catálogo único", "473 item(ns) para trazer", "Abrir o catálogo →", "falta exportar: produtos, orçamentos, itens dos orçamentos",
    "O que depende do quê", "Estoque, compras e pedidos", "Fora do espelho", "Roteiro para desligar"]) if (!v.textContent.includes(x)) throw new Error(`faltou: ${x}`);
});
