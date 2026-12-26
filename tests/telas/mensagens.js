import { api } from "../js/data/api.js";
import { telaMensagens } from "../js/ui/views/mensagens.js";
import { telaRadar } from "../js/ui/views/radar.js";
import { telaConta } from "../js/ui/views/usuarios.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1);
const enviados = [];
const MSG = (estado) => [
  { id: "11111111-1111-1111-1111-111111111111", canal: "whatsapp", destinatario: "(47) 99999-0000", assunto: null, corpo: "Olá, Cliente TESTE! Lembrete da parcela.", setor_id: "financas", origem: "alerta:FLX_TESTE", estado, criado_em: "2026-10-01T10:00:00Z", autor: "Fernando TESTE", enviada_por_nome: estado === "enviada" ? "Fernando TESTE" : null, enviada_em: estado === "enviada" ? "2026-10-01T11:00:00Z" : null, motivo_descarte: null },
  { id: "22222222-2222-2222-2222-222222222222", canal: "email", destinatario: "cliente@teste.invalid", assunto: "Proposta EST-1 · VOICE", corpo: "Segue a proposta TESTE.", setor_id: null, origem: "proposta:1", estado, criado_em: "2026-10-01T09:00:00Z", autor: "Fernando TESTE", enviada_por_nome: null, enviada_em: null, motivo_descarte: null },
];
const RESUMOS = [{ setor: "financas", data: "2026-10-01", alertas_ativos: 2, alertas_por_severidade: { ALTO: 1 }, alertas_novos_24h: [{ titulo: "Parcela vencida TESTE", severidade: "ALTO" }], resolvidos_24h: 0, tarefas_abertas: 3, tarefas_atrasadas: [{ titulo: "Cobrar TESTE", prazo: "2026-09-29" }], tarefas_hoje: 1, mensagens_rascunho: 1 },
  { setor: "vendas", data: "2026-10-01", alertas_ativos: 0, alertas_por_severidade: {}, alertas_novos_24h: [], resolvidos_24h: 0, tarefas_abertas: 0, tarefas_atrasadas: [], tarefas_hoje: 0, mensagens_rascunho: 0 }];
// travas (V2/V6): custo, RT para quem nao e a direcao e campanha sem aprovacao/fechada escondem enviar, abrir e marcar
const TRAVADAS = [
  { id: "33333333-3333-3333-3333-333333333333", canal: "whatsapp", tipo: "interna", destinatario: "(47) 98888-0000", assunto: null, corpo: "Trabalhamos com margem de 30% TESTE.", setor_id: "vendas", origem: "manual", estado: "rascunho", criado_em: "2026-10-01T10:00:00Z", autor: "Ana TESTE" },
  { id: "44444444-4444-4444-4444-444444444444", canal: "email", tipo: "avulsa", destinatario: "arq@teste.invalid", assunto: "Parceria TESTE", corpo: "Pagamos 10% de RT TESTE.", setor_id: "vendas", origem: "manual", estado: "rascunho", criado_em: "2026-10-01T10:00:00Z", autor: "Ana TESTE" },
  { id: "55555555-5555-5555-5555-555555555555", canal: "email", tipo: "prospeccao", destinatario: "escritorio@teste.invalid", assunto: "Café técnico TESTE", corpo: "Olá TESTE.", setor_id: "vendas", origem: "manual", estado: "rascunho", criado_em: "2026-10-01T10:00:00Z", autor: "Ana TESTE",
    campanha: { id: "c1", titulo: "Campanha TESTE", estado: "ativa", aprovado: false, fechada: false, herdada: true } },
  { id: "66666666-6666-6666-6666-666666666666", canal: "email", tipo: "avulsa", destinatario: "cliente2@teste.invalid", assunto: "Convite TESTE", corpo: "Olá TESTE.", setor_id: "vendas", origem: "manual", estado: "rascunho", criado_em: "2026-10-01T10:00:00Z", autor: "Ana TESTE",
    campanha: { id: "c2", titulo: "Campanha antiga TESTE", estado: "cancelada", aprovado: true, fechada: true, herdada: false } },
];
Object.assign(api, {
  setor: async (id) => ({ registros: id === "marketing" ? [{ id: "77777777-7777-7777-7777-777777777777", tipo: "campanha", estado: "ativa", titulo: "Campanha TESTE", dados: {} },
    { id: "88888888-8888-8888-8888-888888888888", tipo: "campanha", estado: "cancelada", titulo: "Campanha cancelada TESTE", dados: {} }] : [] }),
  me: async () => ({ nome: "Ana TESTE", email: "ana@teste.invalid", papel: caso === "travas" ? "vendas" : "direcao" }),
  emailSituacao: async () => caso !== "travas" ? { conectado: false, envio: null } : ({ conectado: true, conta: "voice@teste.invalid", envio: { pelo: "pelo Gmail", conta: "voice@teste.invalid" }, enviados_hoje: 0 }),
  mensagens: async (estado) => ({ mensagens: caso === "travas" ? (estado === "rascunho" ? TRAVADAS : []) : MSG(estado) }),
  mensagemCriar: async (d) => { enviados.push(["criar", d]); return { id: "x" }; },
  mensagemMarcar: async (id, estado, d) => { enviados.push([estado, id, d]); return { estado }; },
  resumo: async () => ({ resumos: RESUMOS }),
  radar: async () => ({ setores: ["financas", "vendas"], ultima_varredura: { em: "2026-10-01T06:17:00Z", origem: "automatica" }, tarefas: [],
    alertas: [{ id: "a1", chave: "FLX_PARCELA_VENCIDA:1", setor_id: "financas", sentinela: "FLX_PARCELA_VENCIDA", severidade: "ALTO", titulo: "Parcela vencida TESTE", mensagem: "Cliente TESTE", fonte: "Fluxo", notificar: [],
      rascunhos: [{ tipo: "whatsapp", assunto: "", corpo: "Olá TESTE" }], atualizado_em: "2026-10-01T10:00:00Z" },
    // aviso de diretor-agente como o banco guarda: cita ferramenta, regra e cargo pelo codigo
    { id: "a2", chave: "agente:vendas:1", setor_id: "vendas", sentinela: "agente_ia", severidade: "MEDIO", titulo: "Diretora TESTE (IA): cliente criado CLI-00001 · ATENCAO", mensagem: "Conferi: funil_comercial. Regra COM_LEAD_SEM_RESPOSTA: falta o tipo_imovel.",
      fonte: "Parecer do agente de IA; opinião, não decisão", notificar: ["sdr", "financas"], rascunhos: [], atualizado_em: "2026-10-01T10:00:00Z" }] }),
});
window.confirm = () => true;
window.prompt = () => "TESTE motivo";
const espera = (ms = 120) => new Promise((r) => setTimeout(r, ms));

rodar(async (v) => {
  if (caso === "lista") {
    await telaMensagens(v);
    const wa = v.querySelector('a[href^="https://wa.me/5547999990000?text="]');
    const mail = v.querySelector('a[href^="mailto:cliente%40teste.invalid?subject="]');
    if (!wa || !mail) throw new Error("links de envio errados");
    [...v.querySelectorAll("button")].find((b) => b.textContent === "Marquei como enviada").click();
    await espera();
    if (enviados[0]?.[0] !== "enviada") throw new Error(JSON.stringify(enviados));
  }
  if (caso === "travas") {
    await telaMensagens(v);
    const cartoes = [...v.querySelectorAll("li.panel")];
    if (cartoes.length !== 4) throw new Error(`cartoes: ${cartoes.length}`);
    for (const c of cartoes) {
      const rotulos = [...c.querySelectorAll("a, button")].map((b) => b.textContent);
      if (rotulos.some((r) => /^(Enviar|Abrir no|Marquei como enviada)/.test(r))) throw new Error(`cartao travado com envio: ${rotulos.join(" | ")}`);
      if (!rotulos.includes("Descartar")) throw new Error("descartar sumiu");
    }
    const t = v.textContent;
    for (const s of ["custo interno", "BIB-0105", "ainda não foi aprovado pela direção", "está cancelada"]) if (!t.includes(s)) throw new Error(`aviso ausente: ${s}`);
  }
  if (caso === "nova") {
    await telaMensagens(v);
    v.querySelector("#ms-corpo").value = "Mensagem TESTE";
    v.querySelector("#ms-canal").value = "whatsapp";
    // V7: seletor so com campanhas em andamento, e a escolhida vai no campanha_id
    const opcoes = [...v.querySelectorAll("#ms-campanha option")].map((o) => o.textContent);
    if (opcoes.some((o) => o.includes("cancelada")) || !opcoes.some((o) => o.startsWith("Campanha TESTE"))) throw new Error(`campanhas: ${opcoes.join(" | ")}`);
    v.querySelector("#ms-campanha").value = "77777777-7777-7777-7777-777777777777";
    v.querySelector("form").requestSubmit();
    await espera();
    if (enviados[0]?.[1]?.canal !== "whatsapp" || enviados[0][1].corpo !== "Mensagem TESTE") throw new Error(JSON.stringify(enviados));
    if (enviados[0][1].campanha_id !== "77777777-7777-7777-7777-777777777777") throw new Error(`campanha_id: ${JSON.stringify(enviados[0][1])}`);
  }
  if (caso === "radar") {
    await telaRadar(v, new AbortController().signal);
    if (!v.textContent.includes("Resumo do dia") || !v.textContent.includes("1 atrasada")) throw new Error("resumo ausente");
    if (!v.textContent.includes("cliente criado CLI-00001Conferi: funil comercial. Regra lead novo sem resposta: falta o tipo de imóvel.") || !v.textContent.includes("Avisar: Pré-vendas / prospecção (SDR), Financeiro")) throw new Error(`aviso em palavras: ${[...v.querySelectorAll(".alerta")].at(-1)?.textContent}`);
    const b = [...v.querySelectorAll("button")].find((x) => x.textContent === "Levar à caixa de saída");
    b.click();
    await espera();
    if (enviados[0]?.[1]?.origem !== "alerta:FLX_PARCELA_VENCIDA:1" || enviados[0][1].canal !== "whatsapp") throw new Error(JSON.stringify(enviados));
  }
  if (caso === "conta") {
    await telaConta(v, { nome: "Fernando TESTE", email: "f@teste.invalid", papel: "direcao", aal: "aal1", exige_mfa: false }, { fatoresMfa: async () => [] });
    if (!v.textContent.includes("Avisos no navegador") || !v.textContent.includes("Acesso do Claude Code (MCP)")) throw new Error("paineis de avisos/MCP ausentes");
  }
});
