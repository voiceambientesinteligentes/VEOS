// Pagina Hoje: prioridades do dia (alertas graves + tarefas vencidas/de hoje), atalhos e numeros.
import { api } from "../js/data/api.js";
import { prioridades, telaHoje } from "../js/ui/views/hoje.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "cheio";
const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const RADAR = caso === "vazio" ? { alertas: [], tarefas: [], setores: [] } : {
  alertas: [{ id: "a1", setor_id: "financas", severidade: "MEDIO", titulo: "Formulário do CFO: 10 valores estimados para ajustar", mensagem: "TESTE" },
    { id: "a2", setor_id: "vendas", severidade: "CRITICO", titulo: "Lead TESTE sem resposta há 2 horas", mensagem: "TESTE" },
    { id: "a3", setor_id: "marketing", severidade: "INFO", titulo: "Info TESTE que não aparece", mensagem: "TESTE" }],
  tarefas: [{ id: "t1", setor_id: "financas", titulo: "Revisar a produtividade TESTE", prazo: hoje }, { id: "t2", setor_id: "vendas", titulo: "Tarefa TESTE futura", prazo: "2099-01-01" },
    { id: "t3", setor_id: "vendas", titulo: "Ligar para o cliente TESTE", prazo: "2020-01-01" }],
  setores: ["financas", "vendas", "marketing"],
};
const feitas = [];
Object.assign(api, {
  radar: async () => RADAR, concluirTarefa: async (id) => { feitas.push(id); return { id }; },
  comercialOrcamentos: async () => ({ orcamentos: caso === "vazio" ? [] : [{ estado: "enviado", valor_total: "12000" }, { estado: "rascunho", valor_total: "8000" }, { estado: "aceito", valor_total: "5000" }] }),
  setores: async () => ({ setores: [{ id: "vendas", sigla: "CSO", nome: "Comercial", descricao: "TESTE" }, { id: "financas", sigla: "CFO", nome: "Finanças", descricao: "TESTE" }], diretores: [{ setor_id: "vendas", sigla: "CSO", nome: "Diretor TESTE" }] }),
  comercialOrcamentosAguardando: async () => ({ orcamentos: caso === "vazio" ? [] : [{ id: "o1" }, { id: "o2" }] }),
  mensagens: async () => ({ mensagens: caso === "vazio" ? [] : [{ id: "m1" }] }),
  fluxoPedidos: async () => ({ pedidos: caso === "vazio" ? [] : [{ estado: "confirmado", valor_total: "5000" }] }),
});

rodar(async (v) => {
  await telaHoje(v, { nome: "Fernando TESTE", papel: "direcao" });
  const t = v.textContent;
  for (const x of ["Fernando", "Para fazer hoje", "Agora na VOICE", "Contato que chegou", "Orçamento", "Começar a operar"]) if (!t.includes(x)) throw new Error(`falta: ${x}`);
  if (v.querySelectorAll(".hj-orbita .orbita-no").length !== 2) throw new Error("orbita na pagina inicial com os setores");
  if (!v.querySelector(".hj-ia .as-mic") || !v.querySelector(".hj-ia .as-campo")) throw new Error("IA VEOS na pagina inicial");
  if (caso === "vazio") { if (!t.includes("Tudo em dia.")) throw new Error("vazio"); return; }
  const itens = [...v.querySelectorAll(".hj-item strong")].map((e) => e.textContent);
  if (itens[0] !== "Lead TESTE sem resposta há 2 horas") throw new Error(`crítico primeiro: ${itens}`);
  if (itens.includes("Info TESTE que não aparece") || itens.includes("Tarefa TESTE futura")) throw new Error("info e tarefa futura não entram");
  if (itens.length !== 4) throw new Error(`4 prioridades: ${itens}`);
  if (!t.includes("Aguardando a direção") || !t.includes("Mensagens a enviar")) throw new Error("fila da direção e caixa de saída no Hoje");
  if (!t.includes("R$ 20.000,00")) throw new Error("valor em aberto (rascunho + enviado)");
  v.querySelector(".hj-tarefa button").click();
  await new Promise((r) => setTimeout(r, 20));
  if (!feitas.length || !v.querySelector(".hj-feito")) throw new Error("marcar feita");
  if (prioridades({ alertas: [], tarefas: [] }).total !== 0) throw new Error("dominio");
  // agenda por pessoa: a tarefa da minha agenda vem antes das demais
  const pr = prioridades({ alertas: [], tarefas: [{ id: "a", titulo: "Atrasada", prazo: "2026-11-01", setor_id: "vendas" }, { id: "b", titulo: "Hoje: responder leads", prazo: "2026-11-05", setor_id: "vendas", responsavel: "eu1", origem: "agenda" }, { id: "c", titulo: "De outra pessoa", prazo: "2026-11-05", setor_id: "vendas", responsavel: "outro" }] }, "2026-11-05", 7, "eu1");
  if (pr.itens[0].id !== "b" || pr.itens[0].detalhe !== "Minha agenda" || pr.itens.find((x) => x.id === "c").detalhe !== "Para hoje") throw new Error(`minha agenda primeiro: ${JSON.stringify(pr.itens.map((x) => [x.id, x.detalhe]))}`);
  // V9: fora a direcao e a secretaria (que faz a gestao de todos os setores), so o setor do papel e as tarefas da pessoa
  const radarSec = { alertas: [{ id: "x", setor_id: "vendas", severidade: "ALTO", titulo: "x" }, { id: "y", setor_id: "secretaria", severidade: "ALTO", titulo: "y" }],
    tarefas: [{ id: "a", setor_id: "vendas", prazo: "2026-11-01" }, { id: "b", setor_id: "vendas", prazo: "2026-11-01", responsavel: "eu1" }, { id: "c", setor_id: "secretaria", prazo: "2026-11-01" }] };
  const ops = prioridades(radarSec, "2026-11-05", 7, "eu1", "operacoes");
  if (ops.itens.map((x) => x.id).sort().join() !== "b") throw new Error(`recorte de operacoes: ${ops.itens.map((x) => x.id)}`);
  const sec = prioridades(radarSec, "2026-11-05", 7, "eu1", "secretaria");
  if (sec.itens.map((x) => x.id).sort().join() !== "a,b,c,x,y") throw new Error(`secretaria ve tudo: ${sec.itens.map((x) => x.id)}`);
});
