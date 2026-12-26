// Agenda: a semana, "Novo compromisso" aberto e "Remarcar" aberto (um botao de ouro por vez). API simulada (dados TESTE).
import { api } from "../js/data/api.js";
import { diaSP, periodo, telaAgenda } from "../js/ui/views/agenda.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1);
history.replaceState(null, "", "#/agenda");
const { ate } = periodo("semana", diaSP()); // domingo desta semana, a noite: ainda nao terminou, seja qual for o dia do teste
const evento = (id, h1, h2, mais = {}) => ({ id, titulo: `Visita ${id} TESTE`, inicio: `${ate}T${h1}:00-03:00`, fim: `${ate}T${h2}:00-03:00`, local: "Rua TESTE, 100", convidados: [], ...mais });
const enviados = [];
Object.assign(api, {
  agendaEventos: async () => ({ eventos: [evento("um", "23:30", "23:58"), evento("dois", "23:40", "23:59"), evento("tres", "23:45", "23:59", { convidados: ["pessoa@veos-teste.invalid"] })] }),
  agendaRemarcarEvento: async (id, d) => { enviados.push([id, d]); return { simulado: true }; },
});

rodar(async (v) => {
  await telaAgenda(v, { papel: "direcao" });
  const botoes = (t) => [...v.querySelectorAll("button")].filter((b) => b.textContent === t);
  if (!v.textContent.includes("Visita tres TESTE") || !v.textContent.includes("1 convidado")) throw new Error("semana incompleta");
  if (botoes("Remarcar").length !== 2) throw new Error("só o compromisso sem convidados pode ser remarcado por aqui");
  if (caso === "novo") {
    const novo = botoes("Novo compromisso")[0];
    novo.click();
    if (document.activeElement?.id !== "ag-titulo" || !v.textContent.includes("ninguém recebe convite por aqui")) throw new Error("Novo compromisso não abriu com o cursor no título");
    novo.click();
    if (v.querySelector("#ag-titulo")) throw new Error("tocar de novo não fecha");
    novo.click();
  }
  if (caso === "remarcar") {
    botoes("Remarcar")[0].click();
    const form = v.querySelector(".agenda-remarcar");
    if (!form || form.querySelector("input[type=time]").value !== "23:30") throw new Error("Remarcar não abriu com o horário atual");
    form.requestSubmit();
    await new Promise((r) => setTimeout(r, 80));
    if (enviados[0]?.[0] !== "um" || enviados[0][1].inicio !== `${ate}T23:30`) throw new Error(JSON.stringify(enviados));
    if (!v.textContent.includes("Remarcação simulada")) throw new Error("sem o aviso de remarcado");
    botoes("Remarcar")[0].click();
  }
});
