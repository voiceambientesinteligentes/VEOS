// Agendamento publico dos escritorios. Os horarios livres vem da agenda do Google da VOICE (api/agendar).
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../js/config.js";

const $ = (id) => document.getElementById(id);
const form = $("form"), dias = $("dias"), horas = $("horas"), erro = $("erro"), enviar = $("enviar");
let escolhido = { dia: "", hora: "" }, livres = [];

const chamar = async (corpo) => {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/api/agendar`, { method: corpo ? "POST" : "GET", headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, body: corpo && JSON.stringify(corpo) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erro || "Não consegui agora. Tente de novo."), { status: r.status });
  return d;
};
const data = (dia, opcoes) => new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC", ...opcoes });

function botao(rotulo, marcado, aoTocar) {
  const b = document.createElement("button");
  b.type = "button";
  b.setAttribute("aria-pressed", String(marcado));
  b.append(...rotulo.map((t) => Object.assign(document.createElement("span"), { textContent: t })));
  b.addEventListener("click", aoTocar);
  return b;
}
function desenhar() {
  dias.replaceChildren(...livres.map((x) => botao([data(x.dia, { weekday: "short" }).replace(".", ""), data(x.dia, { day: "numeric" }), data(x.dia, { month: "short" }).replace(".", "")], x.dia === escolhido.dia, () => { escolhido = { dia: x.dia, hora: "" }; desenhar(); })));
  const dia = livres.find((x) => x.dia === escolhido.dia);
  horas.replaceChildren(...(dia?.horarios ?? []).map((h) => botao([h], h === escolhido.hora, () => { escolhido.hora = h; erro.textContent = ""; desenhar(); })));
}
async function carregar() {
  try {
    livres = (await chamar()).dias;
    if (!livres.length) throw new Error("Sem horário livre agora.");
    if (!livres.some((x) => x.dia === escolhido.dia && x.horarios.includes(escolhido.hora))) escolhido = { dia: livres[0].dia, hora: "" };
    desenhar();
  } catch (e) {
    dias.replaceChildren(Object.assign(document.createElement("p"), { className: "erro", textContent: `${e.message} Chame a gente no WhatsApp (47) 3056-1121.` }));
    horas.replaceChildren();
  }
}
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  erro.textContent = "";
  if (!escolhido.hora) { erro.textContent = "Escolha o dia e o horário."; return; }
  if (!form.topico.value) { erro.textContent = "Escolha o tópico mais relevante para vocês."; return; }
  const corpo = { ...Object.fromEntries(new FormData(form)), quando: `${escolhido.dia}T${escolhido.hora}` };
  enviar.disabled = true;
  enviar.textContent = "Marcando…";
  try {
    await chamar(corpo);
    const texto = `${data(escolhido.dia, { weekday: "long", day: "numeric", month: "long" })}, às ${escolhido.hora}`;
    const em = (ms) => new Date(Date.parse(`${corpo.quando}:00-03:00`) + ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
    $("resumo").textContent = `${texto}. Abrindo o WhatsApp para você confirmar com a gente…`;
    const mensagem = `Olá! Marquei a primeira reunião para ${texto}. Escritório: ${corpo.escritorio}. Meu nome: ${corpo.nome}. Assunto mais urgente: ${corpo.topico}.`;
    $("zap").href = `https://wa.me/554730561121?text=${encodeURIComponent(mensagem)}`;
    $("minha").href = `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: "Reunião com a VOICE", dates: `${em(0)}/${em(3_600_000)}` })}`;
    form.hidden = true;
    $("feito").hidden = false;
    $("feito").focus();
    setTimeout(() => location.assign($("zap").href), 1500);
  } catch (x) {
    erro.textContent = x.message;
    if (x.status === 409) await carregar();
  } finally {
    enviar.disabled = false;
    enviar.textContent = "Marcar a reunião";
  }
});
carregar();
