// IA VEOS + assistente: pergunta vai ao diretor certo pelo motor (perguntarDiretor), "analisando…",
// resposta formatada; continuação na mesma conversa; pedido de tela abre a tela; avisos do Radar no chat.
// A resposta chega CALADA: só o botão "Ouvir" (e a amostra da voz) fala; sem cota, quem fala é a voz do aparelho.
import { api } from "../js/data/api.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "pergunta";
localStorage.clear();
if (caso === "comprida") { localStorage.setItem("veos.assistente.msgs", JSON.stringify(Array.from({ length: 14 }, (_, i) => ({ id: `c${i}`, em: new Date(Date.now() - (15 - i) * 20_000).toISOString(), de: i % 2 ? "diretor" : "eu", setor: "direcao", texto: i % 2 ? "Três coisas pedem você TESTE:\n• Uma\n• Duas\n• Três" : `Pergunta TESTE ${i / 2 + 1}` })))); }
if (caso === "antiga") { localStorage.setItem("veos.assistente.msgs", JSON.stringify([{ id: "x", em: new Date(Date.now() - 86_400_000).toISOString(), de: "eu", texto: "pergunta de ontem" }])); }
const { renderIA } = await import("../js/ui/views/ia.js"), { enviar, estado, iniciarAssistente, limparConversa } = await import("../js/ui/assistente.js");
const { falar } = await import("../js/ui/fala.js"), ditas = [], pedidosDeVoz = [], temFala = "speechSynthesis" in window;
if (temFala) speechSynthesis.speak = (u) => { if (u.text.trim()) ditas.push(u.text); u.onstart?.(); };
api.voz = async (texto, voz) => { pedidosDeVoz.push({ texto, voz }); throw new Error("sem cota (teste)"); };
const enviados = [];
let respondida = false;
api.perguntarDiretor = async (d) => { enviados.push(d); return { id: `p${enviados.length}`, conversa_id: d.conversa_id ?? "c1", estado: "pendente", ia: "analisando" }; };
api.perguntasDiretores = async () => ({ perguntas: enviados.map((d, k) => ({ id: `p${k + 1}`, estado: "respondida", respostas: [{ resposta: "RESUMO\nComece pelos escritórios de arquitetura TESTE.\n• Café técnico\n• Caderno técnico", motor: "Mistral · teste", em: new Date().toISOString() }] })) });
api.radar = async () => ({ alertas: [{ id: "a1", chave: "TESTE_ALERTA", setor_id: "vendas", severidade: "CRITICO", titulo: "Lead TESTE sem resposta" }], tarefas: [], setores: ["vendas"] });
api.comercialOrcamentosAguardando = async () => ({ orcamentos: [{ id: "o1" }, { id: "o2" }] });
api.mensagens = async () => ({ mensagens: [{ id: "m1" }] });
api.gestaoPedidos = async () => ({ prontos: [{ id: "p1", visto: false }, { id: "p2", visto: true }], abertos: [{ id: "a1" }, { id: "a2" }] });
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
  if (caso !== "comprida") { // as outras abrem limpas
    if (!/(Bom dia|Boa tarde|Boa noite), Fernando/.test(v.textContent)) throw new Error("saudação");
    if (!v.querySelector(".as-mic") || !v.querySelector(".ia2-exemplos").hidden || !v.querySelector(".ia2-opcoes").hidden) throw new Error("tela inicial: só o campo e o microfone");
  }
  if (caso === "inicio") {
    await espera(60);
    const agora = [...v.querySelectorAll(".ia2-agora a")].map((a) => a.textContent).join(" | ");
    if (agora !== "1 pedido seu ficou pronto | 1 para fazer hoje | 2 orçamentos para aprovar | 1 mensagem para confirmar | 2 pedidos seus ainda não saíram") throw new Error(`linha do agora: ${agora}`);
    // aparelho sem aviso ligado: um toque liga (se o navegador deixar)
    if (Boolean(v.querySelector(".ia2-agora button")) !== ("PushManager" in window && Notification.permission !== "denied")) throw new Error("receber avisos neste aparelho");
    v.querySelector(".ia2-mais").click();
    if (v.querySelector(".ia2-opcoes").hidden) throw new Error("opções");
    const vozes = v.querySelector("#ia2-voz");
    if (vozes.options.length !== 7 || vozes.selectedOptions[0].text !== "1 · Acolhedora") throw new Error(`vozes: ${vozes.selectedOptions[0]?.text}`);
    vozes.value = "Charon"; vozes.dispatchEvent(new Event("change"));
    await espera(60);
    if (pedidosDeVoz[0]?.voz !== "Charon" || localStorage.getItem("veos.fala.voz") !== "Charon") throw new Error("escolher a voz já toca a amostra e fica guardado");
    [...v.querySelectorAll(".ia2-item")].find((b) => b.textContent === "O que posso pedir").click();
    if (v.querySelector(".ia2-exemplos").hidden || !v.querySelector(".ia2-opcoes").hidden) throw new Error("exemplos");
    v.querySelector(".ia2-cap-item").click();
    if (!v.querySelector(".as-campo").value) throw new Error("exemplo vai para a caixa");
    return;
  }
  if (caso === "comprida") {
    // regra da resposta calada (26/12): o que chega tem de aparecer sozinho na tela, com o menu e as opções à mão
    const aVista = (quando) => {
      const m = v.querySelector(".ia2-lista > :last-child").getBoundingClientRect(), rodape = v.querySelector(".ia2-rodape").getBoundingClientRect();
      if (m.top < 0 || m.bottom > rodape.top + 24) throw new Error(`${quando}: a última mensagem ficou fora da vista (${Math.round(m.top)} a ${Math.round(m.bottom)}, campo em ${Math.round(rodape.top)})`);
    };
    document.documentElement.style.scrollBehavior = "auto"; // sem animação: mede já no lugar final
    await espera(60);
    aVista("ao abrir");
    if (v.querySelector(".ia2-mais").getBoundingClientRect().top < 0) throw new Error("o botão das opções saiu da tela");
    const chega = enviar("prepare uma campanha para arquitetos no instagram");
    await espera(60);
    if (!v.querySelector(".ia2-lista > :last-child .as-pensando")) throw new Error("pensando…");
    aVista("ao enviar");
    await chega;
    await espera(60);
    aVista("na resposta");
    v.querySelector(".ia2-mais").click();
    [...v.querySelectorAll(".ia2-item")].find((b) => b.textContent === "O que posso pedir").click();
    if (!v.querySelector(".ia2-lista .ia2-exemplos")?.checkVisibility()) throw new Error("exemplos no meio de uma conversa");
    limparConversa();
    return;
  }
  if (caso === "antiga") {
    if (v.textContent.includes("pergunta de ontem") || v.querySelector(".ia2-continuar").hidden) throw new Error("conversa parada: a tela abre limpa e a anterior fica a um toque");
    v.querySelector(".ia2-continuar").click();
    if (!v.textContent.includes("pergunta de ontem")) throw new Error("continuar a última conversa");
    return;
  }
  if (caso === "tela") {
    falar("Você tem 3 pedido(s) atrasado(s) e 1 conta(s) a pagar.");
    await espera(60);
    const certo = "Você tem 3 pedidos atrasados e 1 conta a pagar.";
    if (pedidosDeVoz[0]?.texto !== certo || (temFala && ditas.join(" ") !== certo)) throw new Error(`a voz disse: ${pedidosDeVoz[0]?.texto} / ${ditas.join(" ")}`);
    await enviar("abrir o radar");
    if (!v.textContent.includes("Abrindo o radar") || pedidosDeVoz.length !== 1) throw new Error("pedido de tela abre calado");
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
  // regra do dono (26/12): a resposta não fala sozinha; "Ouvir" fala e o mesmo botão para
  if (pedidosDeVoz.length || ditas.length) throw new Error("a resposta falou sem ninguém pedir");
  const ouvir = v.querySelector(".as-msg:last-child .as-ouvir");
  if (ouvir?.textContent !== "Ouvir") throw new Error("botão Ouvir embaixo da resposta");
  ouvir.click();
  if (ouvir.textContent !== "Preparando") throw new Error(`tocou em Ouvir: ${ouvir.textContent}`);
  await espera(60);
  if (pedidosDeVoz[0]?.texto !== "Comece pelos escritórios de arquitetura TESTE. Café técnico. Caderno técnico.") throw new Error(`leu: ${pedidosDeVoz[0]?.texto}`);
  if (temFala && ouvir.textContent !== "Parar (voz do aparelho)") throw new Error(`falando: ${ouvir.textContent}`);
  ouvir.click();
  if (ouvir.textContent !== "Ouvir") throw new Error("o mesmo botão para");
  // continuação: mesma conversa do CMO
  await enviar("detalhe a campanha de instagram");
  if (enviados[1]?.conversa_id !== "c1") throw new Error(`continuação na mesma conversa: ${JSON.stringify(enviados[1])}`);
  if (estado().msgs.length < 4) throw new Error("histórico no chat");
  limparConversa();
});
