// Partes comuns dos formularios de agendamento: horarios livres e gravacao (api/agendar), datas e a mensagem do WhatsApp.
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../js/config.js";

export const chamar = async (corpo) => {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/api/agendar`, { method: corpo ? "POST" : "GET", headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, body: corpo && JSON.stringify(corpo) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erro || "Não consegui agora. Tente de novo."), { status: r.status });
  return d;
};
export const data = (dia, opcoes) => new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC", ...opcoes });

export const quandoPorExtenso = (dia, hora) => `${data(dia, { weekday: "long", day: "numeric", month: "long" })}, às ${hora}`;
export const linkWhatsApp = (texto, c) => `https://wa.me/554730561121?text=${encodeURIComponent(`Olá! Marquei a primeira reunião para ${texto}. Escritório: ${c.escritorio}. Meu nome: ${c.nome}. Assunto mais urgente: ${c.topico}.`)}`;
