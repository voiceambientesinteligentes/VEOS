// IA VEOS + assistente: pergunta vai ao diretor certo pelo motor (perguntarDiretor), "analisando…",
// resposta formatada; continuação na mesma conversa; pedido de tela abre a tela; avisos do Radar no chat.
import { api } from "../js/data/api.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "pergunta";
localStorage.clear();
if (caso === "antiga") { localStorage.setItem("veos.assistente.msgs", JSON.stringify([{ id: "x", em: new Date(Date.now() - 86_400_000).toISOString(), de: "eu", texto: "pergunta de ontem" }])); }
const { renderIA } = await import("../js/ui/views/ia.js"), { enviar, estado, falar, iniciarAssistente, limparConversa } = await import("../js/ui/assistente.js"), ditas = [];
if (window.speechSynthesis) window.speechSynthesis.speak = (u) => ditas.push(u.text);
const enviados = [];
let respondida = false;
api.perguntarDiretor = async (d) => { enviados.push(d); return { id: `p${enviados.length}`, conversa_id: d.conversa_id ?? "c1", estado: "pendente", ia: "analisando" }; };
api.perguntasDiretores = async () => ({ perguntas: enviados.map((d, k) => ({ id: `p${k + 1}`, estado: "respondida", respostas: [{ resposta: "RESUMO\nComece pelos escritórios de arquitetura TESTE.\n• Café técnico\n• Caderno técnico", motor: "Mistral · teste", em: new Date().toISOString() }] })) });
api.radar = async () => ({ alertas: [{ id: "a1", chave: "TESTE_ALERTA", setor_id: "vendas", severidade: "CRITICO", titulo: "Lead TESTE sem resposta" }], tarefas: [], setores: ["vendas"] });
api.comercialOrcamentosAguardando = async () => ({ orcamentos: [{ id: "o1" }, { id: "o2" }] });
api.mensagens = async () => ({ mensagens: [{ id: "m1" }] });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

rodar(async (v) => {
  if (caso === "aviso") {
    iniciarAssistente({ nome: "Fernando TESTE", papel: "direcao" });
    await espera(300);
    const selo = document.querySelector(".as-selo");
    if (!selo || selo.hidden || selo.textContent !== "1") throw new Error("selo do aviso no botão");
    document.querySelector(".as-flutuante").click();
    if (!document.querySelector(".as-raiz.aberto") || !document.body.textContent.includes("Lead TESTE sem resposta")) throw new Error("aviso dentro do chat");
    if (!document.querySelector(".as-selo").hidden) throw new Error("abrir marca como lido");
    v.append(document.querySelector(".as-raiz")); // dentro do #view para o kit medir
    return;
  }
  renderIA(v, new AbortController().signal, { nome: "Fernando TESTE", papel: "direcao" });
  if (!/(Bom dia|Boa tarde|Boa noite), Fernando/.test(v.textContent)) throw new Error("saudação");
  if (!v.querySelector(".as-mic") || !v.querySelector(".ia2-exemplos").hidden || !v.querySelector(".ia2-opcoes").hidden) throw new Error("tela inicial: só o campo e o microfone");
  if (caso === "inicio") {
    await espera(60);
    if (v.querySelector(".ia2-agora").textContent !== "1 para fazer hoje2 orçamentos para aprovar1 mensagem para confirmar") throw new Error(`linha do agora: ${v.querySelector(".ia2-agora").textContent}`);
    v.querySelector(".ia2-mais").click();
    if (v.querySelector(".ia2-opcoes").hidden) throw new Error("opções");
    [...v.querySelectorAll(".ia2-item")].find((b) => b.textContent === "O que posso pedir").click();
    if (v.querySelector(".ia2-exemplos").hidden || !v.querySelector(".ia2-opcoes").hidden) throw new Error("exemplos");
    v.querySelector(".ia2-cap-item").click();
    if (!v.querySelector(".as-campo").value) throw new Error("exemplo vai para a caixa");
    return;
  }
  if (caso === "antiga") {
    if (v.textContent.includes("pergunta de ontem") || v.querySelector(".ia2-continuar").hidden) throw new Error("conversa parada: a tela abre limpa e a anterior fica a um toque");
    v.querySelector(".ia2-continuar").click();
    if (!v.textContent.includes("pergunta de ontem")) throw new Error("continuar a última conversa");
    return;
  }
  if (caso === "tela") {
    if (window.speechSynthesis) {
      falar("Você tem 3 pedido(s) atrasado(s) e 1 conta(s) a pagar.", { forcar: true });
      if (ditas.join(" ") !== "Você tem 3 pedidos atrasados e 1 conta a pagar.") throw new Error(`a voz disse: ${ditas.join(" ")}`);
    }
    await enviar("abrir o radar");
    if (!v.textContent.includes("Abrindo o radar")) throw new Error("pedido de tela");
    if (enviados.length) throw new Error("pedido de tela não vai ao motor");
    return;
  }
  const campo = v.querySelector(".as-campo");
  campo.value = "prepare uma campanha para arquitetos no instagram";
  campo.form.requestSubmit();
  await espera(50);
  if (enviados[0]?.setor_id !== "marketing") throw new Error(`vai ao CMO: ${JSON.stringify(enviados)}`);
  if (!v.querySelector(".as-pensando")) throw new Error("analisando…");
  await espera(4500);
  if (!v.textContent.includes("Comece pelos escritórios de arquitetura TESTE") || !v.querySelector(".as-texto ul li")) throw new Error("resposta formatada");
  if (v.textContent.includes("IA · ação") || v.querySelector(".as-autor")) throw new Error("regra do dono (23/12): sem rótulo nem nome de quem responde");
  // continuação: mesma conversa do CMO
  await enviar("detalhe a campanha de instagram");
  if (enviados[1]?.conversa_id !== "c1") throw new Error(`continuação na mesma conversa: ${JSON.stringify(enviados[1])}`);
  if (estado().msgs.length < 4) throw new Error("histórico no chat");
  limparConversa();
});
