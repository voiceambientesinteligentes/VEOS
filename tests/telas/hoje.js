// Pagina Hoje: prioridades do dia (alertas graves + tarefas vencidas/de hoje) e so os numeros que pedem acao; "O que voce pediu"
// as IAs: o pronto vem no alto ate a pessoa tocar em "Certo", e o que nao saiu diz com quem esta.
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
const feitas = [], vistos = [];
const PEDIDOS = caso === "vazio" ? { prontos: [], abertos: [] } : {
  prontos: [{ id: "p1", pedido: "Lançar conta que se repete todo mês TESTE", pronto_em: "2026-12-28T12:00:00Z", o_que_foi_feito: "Agora aceita despesa mensal.", visto: false, vezes: 1 }, { id: "p0", pedido: "Pedido TESTE já visto", pronto_em: "2026-12-27T12:00:00Z", visto: true, vezes: 1 }],
  abertos: Array.from({ length: 5 }, (_, i) => ({ id: `a${i}`, pedido: `Guardar as contas da Alexa TESTE ${i}`, situacao: "Claude Code avisado em 28/12 às 09:02", vezes: i ? 1 : 2 })),
};
Object.assign(api, {
  radar: async () => RADAR, concluirTarefa: async (id) => { feitas.push(id); return { id }; },
  comercialOrcamentos: async () => ({ orcamentos: caso === "vazio" ? [] : [{ estado: "enviado", valor_total: "12000" }, { estado: "rascunho", valor_total: "8000" }, { estado: "aceito", valor_total: "5000" }] }),
  comercialOrcamentosAguardando: async () => ({ orcamentos: caso === "vazio" ? [] : [{ id: "o1" }, { id: "o2" }] }),
  mensagens: async () => ({ mensagens: caso === "vazio" ? [] : [{ id: "m1" }] }),
  gestaoPedidos: async () => PEDIDOS, gestaoPedidoVisto: async (id) => { vistos.push(id); return { ok: true }; },
  fluxoPedidos: async () => ({ pedidos: caso === "vazio" ? [] : [{ estado: "confirmado", valor_total: "5000" }] }),
});

rodar(async (v) => {
  await telaHoje(v, { nome: "Fernando TESTE", papel: "direcao" });
  const t = v.textContent;
  for (const x of ["Fernando", "Para fazer hoje"]) if (!t.includes(x)) throw new Error(`falta: ${x}`);
  if (v.querySelector(".as-campo, .orbita-no")) throw new Error("Hoje so com o dia: a conversa e a Orbita tem a propria tela");
  if (caso === "vazio") { if (!t.includes("Tudo em dia.") || v.querySelector(".hj-num, .hj-pedidos")) throw new Error("vazio: sem numeros zerados nem pedidos"); return; }
  // o que ele pediu as IAs
  const pedidos = v.querySelector(".hj-pedidos"), linhas = () => [...pedidos.querySelectorAll(".hj-pedido")];
  if (pedidos !== v.querySelector(".hj-coluna").firstElementChild) throw new Error("com algo pronto, o retorno vem no alto");
  if (linhas().length !== 4 || !linhas()[0].textContent.includes("Ficou pronto em") || !linhas()[0].textContent.includes("Agora aceita despesa mensal.")) throw new Error(`pronto primeiro, 4 por vez: ${linhas()[0]?.textContent}`);
  if (!/Ainda não saiu · Claude Code avisado .* · pedido 2 vezes/.test(linhas()[1].textContent) || t.includes("Pedido TESTE já visto")) throw new Error(`o que não saiu: ${linhas()[1].textContent}`);
  if (!pedidos.textContent.includes("diga “veja os pedidos”")) throw new Error("como fazer andar");
  pedidos.querySelector(".calma-tudo").click();
  if (linhas().length !== 6) throw new Error("ver o resto");
  linhas()[0].querySelector("button").click();
  await new Promise((r) => setTimeout(r, 20));
  if (vistos.join() !== "p1" || linhas().length !== 5) throw new Error("Certo tira da lista");
  const itens = [...v.querySelectorAll(".hj-item:not(.hj-pedido) strong")].map((e) => e.textContent);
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
  if (prioridades({ alertas: [{ id: "x", setor_id: "direcao", sentinela: "PED_ACESSO", severidade: "ALTO", titulo: "O acesso do Muse vence" }], tarefas: [] }).itens[0].href !== "#/integracoes") throw new Error("o aviso do acesso abre onde se resolve");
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
