// Partes comuns dos formularios de agendamento: horarios livres e gravacao (api/agendar), datas e a mensagem do WhatsApp.
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../js/config.js";

export const chamar = async (corpo) => {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/api/agendar`, { method: corpo ? "POST" : "GET", headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, body: corpo && JSON.stringify(corpo) }).catch(() => { throw new Error("Sem conexão. Tente de novo."); });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erro || "Não consegui agora. Tente de novo."), { status: r.status });
  return d;
};
// qual anuncio trouxe a pessoa (vem no endereco)
export const anuncio = () => new URLSearchParams(location.search).get("utm_content") ?? "";
export const linkAgenda = (quando) => {
  const em = (ms) => new Date(Date.parse(`${quando}:00-03:00`) + ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: "Reunião com a VOICE", dates: `${em(0)}/${em(3_600_000)}` })}`;
};
// horarios nao carregaram: caminho direto para o WhatsApp e nova tentativa
export const falhou = (mensagem) => {
  const p = Object.assign(document.createElement("p"), { className: "erro" });
  const zap = Object.assign(document.createElement("a"), { href: "https://wa.me/554730561121", textContent: "Chame no WhatsApp (47) 3056-1121" });
  const de_novo = Object.assign(document.createElement("button"), { type: "button", textContent: "Tentar de novo" });
  de_novo.addEventListener("click", () => location.reload());
  p.append(`${mensagem} `, zap, " ", de_novo);
  return p;
};
export const data = (dia, opcoes) => new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC", ...opcoes });

export const quandoPorExtenso = (dia, hora) => `${data(dia, { weekday: "long", day: "numeric", month: "long" })}, às ${hora}`;
export const linkWhatsApp = (texto, c) => `https://wa.me/554730561121?text=${encodeURIComponent(`Olá! Marquei a primeira reunião para ${texto}. Escritório: ${c.escritorio}. Meu nome: ${c.nome}. Assunto mais urgente: ${c.topico}.`)}`;
