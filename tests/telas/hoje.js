// Pagina Hoje: prioridades do dia (alertas graves + tarefas vencidas/de hoje) e so os numeros que pedem acao.
import { api } from "../js/data/api.js";
import { prioridades, telaHoje } from "../js/ui/views/hoje.js";
import { hojeSP } from "../js/domain/dia.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "cheio";
const hoje = hojeSP();
const RADAR = caso === "vazio" ? { alertas: [], tarefas: [], setores: [] } : {
  alertas: [{ id: "a1", setor_id: "tecnologia", severidade: "MEDIO", titulo: "Agendamento veos-ia-fila com falhas", mensagem: "3 falha(s) nas últimas 24 h. Última mensagem: 1 row" }, // como a vigia grava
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
  comercialOrcamentosAguardando: async () => ({ orcamentos: caso === "vazio" ? [] : [{ id: "o1" }, { id: "o2" }] }),
  mensagens: async () => ({ mensagens: caso === "vazio" ? [] : [{ id: "m1" }] }),
  fluxoPedidos: async () => ({ pedidos: caso === "vazio" ? [] : [{ estado: "confirmado", valor_total: "5000" }] }),
});

rodar(async (v) => {
  await telaHoje(v, { nome: "Fernando TESTE", papel: "direcao" });
  const t = v.textContent;
  for (const x of ["Fernando", "Para fazer hoje"]) if (!t.includes(x)) throw new Error(`falta: ${x}`);
  if (v.querySelector(".as-campo, .orbita-no")) throw new Error("Hoje so com o dia: a conversa e a Orbita tem a propria tela");
  if (caso === "vazio") { if (!t.includes("Tudo em dia.") || v.querySelector(".hj-num")) throw new Error("vazio: sem numeros zerados"); return; }
  const itens = [...v.querySelectorAll(".hj-item strong")].map((e) => e.textContent);
  if (itens[0] !== "Lead TESTE sem resposta há 2 horas") throw new Error(`crítico primeiro: ${itens}`);
  if (!itens.includes("Tarefa automática “Respostas da IA na fila” com falhas")) throw new Error(`aviso em palavras: ${itens}`);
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
