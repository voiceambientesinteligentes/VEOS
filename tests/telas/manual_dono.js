// Manual do dono: todos os jeitos de comandar o VEOS, em uma pagina.
import { JEITOS } from "../js/data/manual_dono.js";
import { telaManualDono } from "../js/ui/views/manual_dono.js";
import { rodar } from "./_kit.js";

rodar(async (v) => {
  telaManualDono(v);
  const t = v.textContent;
  for (const x of ["Regra de ouro", "Hoje", "Aguardando a direção", "IA VEOS (texto e voz)", "Caixa de saída", "MCP remoto", "Avisos no celular", "Painel do dono", "Biblioteca", "Volta para você"]) if (!t.includes(x)) throw new Error(`falta: ${x}`);
  if (v.querySelectorAll("details.manual-proc").length !== JEITOS.length) throw new Error("um bloco por jeito");
  if (JEITOS.some((j) => !j.serve || !j.como || !j.sozinho || !j.volta)) throw new Error("jeito incompleto");
});
