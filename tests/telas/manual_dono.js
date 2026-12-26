// Manual do dono: todos os jeitos de comandar o VEOS, em uma pagina.
import { JEITOS } from "../js/data/manual_dono.js";
import { menuDoPerfil } from "../js/data/navegacao.js";
import { telaManualDono } from "../js/ui/views/manual_dono.js";
import { rodar } from "./_kit.js";

rodar(async (v) => {
  telaManualDono(v);
  const t = v.textContent;
  for (const x of ["Regra de ouro", "Hoje", "Aguardando a direção", "IA VEOS (texto e voz)", "Caixa de saída", "MCP remoto", "Avisos no celular", "Painel do dono", "Biblioteca", "Volta para você"]) if (!t.includes(x)) throw new Error(`falta: ${x}`);
  if (v.querySelectorAll("details.manual-proc").length !== JEITOS.length) throw new Error("um bloco por jeito");
  // o botao "Abrir" leva a uma tela que existe no menu da direcao
  const telas = new Set(menuDoPerfil("direcao").flatMap((s) => s.itens.map((i) => i.href))), perdidos = JEITOS.filter((j) => j.rota && !telas.has(j.rota)).map((j) => j.rota);
  if (perdidos.length || [...v.querySelectorAll("details.manual-proc")].filter((d) => d.querySelector("a.btn")).length !== JEITOS.filter((j) => j.rota).length) throw new Error(`botão Abrir: ${perdidos}`);
  if (JEITOS.some((j) => !j.serve || !j.como || !j.sozinho || !j.volta)) throw new Error("jeito incompleto");
});
