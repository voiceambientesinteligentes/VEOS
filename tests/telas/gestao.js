// Gestao interna: abas (a escolhida e branca, nao de ouro), demandas com a ficha aberta e atas para revisar. API simulada (dados TESTE).
import { api } from "../js/data/api.js";
import { telaGestao } from "../js/ui/views/gestao.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "caixa";
history.replaceState(null, "", "#/gestao");
const D = { id: "11111111-1111-1111-1111-111111111111", codigo: "DEM-0001", titulo: "Demanda TESTE", tipo: "tarefa", setor_id: "marketing", estado: "andamento", prioridade: "normal", prazo: "2026-10-01", responsavel: "u1", responsavel_nome: "Pessoa TESTE",
  solicitante_nome: "Fernando TESTE", descricao: "Descrição TESTE", excecoes: ["vencida"] };
const ata = (n) => ({ id: `a${n}`, codigo: `ATA-000${n}`, titulo: `Reunião ${n} TESTE`, reuniao_em: "2026-10-05T13:00:00Z", estado: "rascunho", participantes: ["marketing"], ausentes: [], resumo: "Resumo TESTE", acoes: [{ tipo: "acao", texto: "Ação TESTE", setor_id: "marketing", prazo: "2026-10-20" }] });
const movidas = [];
Object.assign(api, {
  gestaoDemandas: async () => ({ hoje: "2026-10-10", demandas: [D, { ...D, id: "2", titulo: "Outra demanda TESTE", responsavel: null, responsavel_nome: null, excecoes: ["sem_responsavel"] }], membros: [{ user_id: "u1", nome: "Pessoa TESTE", papel: "marketing" }] }),
  gestaoDemanda: async () => ({ demanda: D, subtarefas: [], historico: [{ em: "2026-10-01T10:00:00Z", nome: "Pessoa TESTE", de_estado: null, para_estado: "andamento" }], comentarios: [] }),
  gestaoTransicao: async (id, d) => { movidas.push(JSON.stringify(d)); return { ok: true }; },
  gestaoAtas: async () => ({ atas: [ata(1), ata(2)] }),
});

rodar(async (v) => {
  await telaGestao(v, { papel: "direcao" }, caso);
  const abas = [...v.querySelectorAll('[role="tab"]')], escolhida = abas.filter((a) => a.getAttribute("aria-selected") === "true");
  if (abas.length !== 5 || escolhida.length !== 1 || escolhida[0].classList.contains("btn-primary")) throw new Error("a aba escolhida é branca: ouro é só para o que se faz");
  const botoes = (t) => [...v.querySelectorAll("button")].filter((b) => b.textContent === t);
  if (caso === "caixa" && !v.textContent.includes("Demanda TESTE")) throw new Error("caixa vazia");
  if (caso === "demandas") {
    botoes("Abrir")[0].click();
    await new Promise((r) => setTimeout(r, 80));
    if (!botoes("Mover demanda").length || !v.textContent.includes("Descrição TESTE")) throw new Error("a demanda não abriu");
    // aparece (e vai para o servidor) so o que a etapa escolhida pede
    const campos = () => [...v.querySelectorAll(".form-grid > .field")].filter((c) => c.offsetParent).map((c) => c.firstChild.textContent).join(", ");
    const etapa = (x, pede) => { const s = v.querySelector(".form-grid select"); s.value = x; s.dispatchEvent(new Event("change", { bubbles: true })); if (campos() !== pede) throw new Error(`${x} devia pedir "${pede}" e pede "${campos()}"`); };
    if (campos() !== "Para, Nota (opcional)") throw new Error(`campos ao abrir: ${campos()}`);
    etapa("cancelada", "Para, Motivo");
    etapa("bloqueada", "Para, Por que parou, Nota (opcional)");
    v.querySelector('.frase[placeholder^="O que impede"]').value = "Falta a senha do Wi-Fi TESTE";
    botoes("Mover demanda")[0].click();
    await new Promise((r) => setTimeout(r, 80));
    if (movidas.join() !== '{"para":"bloqueada","bloqueio_motivo":"Falta a senha do Wi-Fi TESTE"}') throw new Error(`foi para o servidor: ${movidas.join()}`);
    etapa("bloqueada", "Para, Por que parou, Nota (opcional)");
  }
  if (caso === "atas") {
    v.querySelectorAll("details.method").forEach((d) => { d.open = true; });
    if (botoes("Revisar e gerar demandas").length !== 2) throw new Error("atas sem o botão de revisar");
  }
});
