// Aba Equipe da pagina do setor (organograma + cartoes de cargo com a agenda) e aba Registros ainda sem nenhum registro (e a meta com numero grande).
import { api } from "../js/data/api.js";
import { CATALOGO } from "../js/data/catalogo.js";
import { telaSetor } from "../js/ui/views/setor.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1);
api.setor = async () => ({ registros: [], alertas: [], tarefas: [], historico: [] });

rodar(async (v) => {
  if (caso === "registros") {
    await telaSetor(v, "vendas", new AbortController().signal, "registros");
    const tipo = CATALOGO.find((x) => x.id === "vendas").registros[0].nome;
    if (!v.textContent.includes(`Novo registro: ${tipo}`)) throw new Error("sem o formulário do primeiro tipo de registro");
    return;
  }
  if (caso === "meta") {
    // "500.000" na meta e quinhentos mil (o campo type="number" do navegador lia 500); alteracao mostra a virgula
    const enviados = [];
    api.criarRegistro = async (r) => { enviados.push(r); return { id: "r1", ...r }; };
    await telaSetor(v, "direcao", new AbortController().signal, "registros");
    const campo = (id) => v.querySelector(`#f-meta-${id}`), por = (id, x) => { campo(id).value = x; };
    por("titulo", "Faturar mais TESTE"); por("tipo_meta", "Meta anual"); por("setor", "Comercial"); por("perspectiva", "Financeira"); por("periodo", "2027"); por("medida", "Faturamento"); por("data_limite", "2027-12-31"); por("status_politica", "PROPOSTA");
    por("valor_alvo", "quinhentos");
    const enviar = async () => { campo("titulo").form.dispatchEvent(new Event("submit", { cancelable: true })); await new Promise((r) => setTimeout(r, 40)); };
    await enviar();
    if (enviados.length || !v.textContent.includes("Valor-alvo: número")) throw new Error("texto no campo de número deveria avisar");
    por("valor_alvo", "500.000"); por("valor_atual", "-12,5");
    await enviar();
    if (enviados[0]?.dados.valor_alvo !== "500000" || enviados[0].dados.valor_atual !== "-12.5") throw new Error(`meta gravada como ${JSON.stringify(enviados[0]?.dados)}`);
    return;
  }
  await telaSetor(v, caso, new AbortController().signal, "equipe");
  const s = CATALOGO.find((x) => x.id === caso);
  const t = v.textContent;
  for (const x of ["Organograma do setor", "Cargos e atividades", "Todo dia", "Toda semana", "Todo mês", "estrutura da empresa inteira"]) if (!t.includes(x)) throw new Error(`faltou: ${x}`);
  if (v.querySelectorAll(".eo-arvore .eo-no").length !== s.equipe.length + 1) throw new Error("organograma incompleto");
  for (const p of s.equipe) if (!t.includes(p.nome)) throw new Error(`cargo ausente: ${p.nome}`);
});
