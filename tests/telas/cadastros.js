// Cadastros internos: lista vazia (começa zerada) e lista com o histórico aberto (quem mudou o quê e quando). API simulada (dados TESTE).
import { api } from "../js/data/api.js";
import { descreverTipo, TIPOS_POR_ID } from "../js/domain/cadastros.js";
import { telaCadastros } from "../js/ui/views/cadastros.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "lista";
const vazio = caso === "vazio";
const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const T = TIPOS_POR_ID.integracao_inventario;
const C = { id: "11111111-1111-1111-1111-111111111111", tipo: T.id, titulo: "Integração TESTE", dados: Object.fromEntries(T.campos.filter((f) => f.obrigatorio).map((f) => [f.id, f.tipo === "data" ? hoje : f.tipo === "opcoes" ? f.opcoes[0][0] : f.tipo === "sim_nao" ? "sim" : f.tipo === "numero" ? 1 : "Valor TESTE"])),
  estado: "ativo", atualizado_em: `${hoje}T12:00:00Z`, validade_situacao: { situacao: "sem_validade", dias: null, data: null } };
Object.assign(api, {
  cadastrosTipos: async () => ({ hoje, tipos: [{ ...descreverTipo(T), total: vazio ? 0 : 1 }] }),
  cadastrosLista: async () => ({ hoje, cadastros: vazio ? [] : [C] }),
  cadastrosHistorico: async () => ({ cadastro: C.titulo, historico: [
    { acao: "atualizado", dados_antes: { [T.campos[0].id]: "Antes TESTE" }, dados_depois: { [T.campos[0].id]: "Depois TESTE" }, usuario: "Pessoa TESTE", em: `${hoje}T13:00:00Z` },
    { acao: "criado", dados_antes: null, dados_depois: C.dados, usuario: "Pessoa TESTE", em: `${hoje}T12:00:00Z` }] }),
});

rodar(async (v) => {
  await telaCadastros(v, { papel: "direcao" });
  const t = () => v.textContent;
  if (vazio) {
    const mais = [...v.querySelectorAll("button")].find((b) => b.textContent === "+ Adicionar");
    if (!mais) throw new Error("sem + Adicionar");
    mais.click();
    if (!t().includes("Adicionar em") || !document.activeElement?.closest(".da-vez")) throw new Error("o formulário não abriu com o cursor no primeiro campo");
    return;
  }
  if (!t().includes("Integração TESTE")) throw new Error("lista sem o cadastro");
  const hist = [...v.querySelectorAll("details")].find((d) => d.querySelector("summary")?.textContent === "Histórico");
  if (!hist) throw new Error("sem o histórico do cadastro");
  hist.open = true;
  hist.dispatchEvent(new Event("toggle"));
  await new Promise((r) => setTimeout(r, 60));
  const [editar, cancelar] = ["Editar", "Cancelar"].map((n) => () => [...v.querySelectorAll("button")].find((b) => b.textContent === n));
  editar().click();
  if (!t().includes("Editar: Integração TESTE") || editar().getAttribute("aria-expanded") !== "true") throw new Error("Editar não abriu o formulário");
  cancelar().click();
  if (t().includes("Editar: Integração TESTE") || editar().getAttribute("aria-expanded") !== "false") throw new Error("Cancelar não fechou o formulário");
  for (const x of ["Pessoa TESTE · alterou", `${T.campos[0].rotulo}: Antes TESTE → Depois TESTE`, "Pessoa TESTE · criou"]) if (!t().includes(x)) throw new Error(`faltou: ${x}`);
});
