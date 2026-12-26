// AGENDA (direcao, secretaria, vendas e pos-venda): compromissos da agenda do Google da VOICE (pela ponte do Gmail), por
// dia ou por semana, "Novo compromisso" e, em cada compromisso sem convidados, "Remarcar" e "Cancelar". Rotas em
// acoes.ts: GET/POST agenda/eventos e POST agenda/eventos/:id. A tela NUNCA manda convidados: o evento entra so na
// agenda da VOICE (o Google nao envia e-mail a ninguem). Compromisso com convidados muda so pelo Google Agenda. Convite
// para outras pessoas continua pela IA do VEOS, que mostra os dados e so cria com a confirmacao do dono.
import { api } from "../../data/api.js";
import { abreForm } from "../abre_form.js";
import { clear, errorNotice, field, h, panel, stamp } from "../dom.js";

const FUSO = "America/Sao_Paulo";
const DIA_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Dia (AAAA-MM-DD) de um instante no horario de Brasilia. */
export const diaSP = (d = new Date()) => new Date(d).toLocaleDateString("sv-SE", { timeZone: FUSO });
/** Hora HH:MM de um instante no horario de Brasilia. */
export const horaSP = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
/** Soma dias a um AAAA-MM-DD (sem fuso: conta no calendario). */
export function somarDias(dia, n) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Periodo da tela: o proprio dia, ou a semana de segunda a domingo que contem o dia. */
export function periodo(modo, dia) {
  if (modo !== "semana") return { de: dia, ate: dia };
  const dow = new Date(`${dia}T12:00:00Z`).getUTCDay(); // 0 = domingo
  const de = somarDias(dia, dow === 0 ? -6 : 1 - dow);
  return { de, ate: somarDias(de, 6) };
}
/** "segunda, 22 dez" */
export function rotuloDia(dia) {
  const d = new Date(`${dia}T12:00:00Z`);
  return `${DIA_SEMANA[d.getUTCDay()]}, ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`;
}
/** Eventos agrupados por dia de inicio (Brasilia), em ordem de horario; dias sem evento aparecem vazios. */
export function porDia(eventos, de, ate) {
  const dias = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) dias.push({ dia: d, eventos: [] });
  const mapa = new Map(dias.map((x) => [x.dia, x]));
  for (const ev of [...(eventos ?? [])].sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)))) {
    const d = diaSP(ev.inicio);
    (mapa.get(d) ?? (d < de ? dias[0] : null))?.eventos.push(ev); // comecou antes do periodo e ainda esta em curso: aparece no primeiro dia
  }
  return dias;
}
/** Evento de dia inteiro: comeca a 00:00 e dura multiplos de 24 h. */
export const diaInteiro = (ev) => horaSP(ev.inicio) === "00:00" && (Date.parse(ev.fim) - Date.parse(ev.inicio)) % 86_400_000 === 0 && Date.parse(ev.fim) > Date.parse(ev.inicio);

const criarEvento = (dados) => api.agendaCriarEvento(dados);
/** Papeis que usam a agenda (os mesmos que a rota agenda/eventos aceita). */
export const PAPEIS_AGENDA = ["direcao", "secretaria", "vendas", "posvenda"];
/** Compromisso que pode ser remarcado ou cancelado pelo VEOS: sem convidados (ninguem recebe aviso do Google). */
export const podeMudar = (ev) => Boolean(ev?.id) && !(ev.convidados?.length);
/** Duracao do compromisso em minutos (padrao 60). */
export const duracaoMin = (ev) => {
  const m = Math.round((Date.parse(ev?.fim) - Date.parse(ev?.inicio)) / 60_000);
  return Number.isFinite(m) && m > 0 ? m : 60;
};

/** Formulario curto de "Remarcar": novo dia e horario, mantendo a duracao. */
function formularioRemarcar(ev, aoMudar) {
  const sufixo = Math.random().toString(36).slice(2, 8);
  const data = h("input", { class: "input", id: `ag-rd-${sufixo}`, type: "date", value: diaSP(ev.inicio) });
  const hora = h("input", { class: "input", id: `ag-rh-${sufixo}`, type: "time", value: horaSP(ev.inicio), step: "300" });
  const erro = h("div", { role: "alert" });
  const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Remarcar");
  const form = h("form", { class: "stack-s agenda-remarcar", novalidate: true },
    h("div", { class: "form-grid" }, field(data.id, "Novo dia", data), field(hora.id, "Novo início", hora, `Horário de Brasília; mantém a duração (${duracaoMin(ev)} min).`)),
    h("div", { class: "row" }, botao), erro);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(erro);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.value) || !/^\d{2}:\d{2}$/.test(hora.value)) return erro.append(errorNotice("Informe o dia e o horário."));
    const inicio = new Date(`${data.value}T${hora.value}:00-03:00`);
    const fim = new Date(inicio.getTime() + duracaoMin(ev) * 60_000);
    botao.disabled = true;
    try {
      const r = await api.agendaRemarcarEvento(ev.id, { inicio: `${data.value}T${hora.value}`, fim: fim.toISOString() });
      aoMudar(r, r.simulado ? "Remarcação simulada (usuário de teste): nada mudou no Google." : "Compromisso remarcado na agenda do Google.", data.value);
    } catch (x) { erro.append(errorNotice(x.message)); } finally { botao.disabled = false; }
  });
  return form;
}

function formularioNovo(aoCriar, diaPadrao) {
  const inp = (id, attrs = {}) => h("input", { class: "input", id, autocomplete: "off", ...attrs });
  const titulo = inp("ag-titulo", { type: "text", maxlength: "200", placeholder: "ex.: Visita técnica na obra do cliente Lima" });
  const data = inp("ag-data", { type: "date", value: diaPadrao });
  const hora = inp("ag-hora", { type: "time", value: "09:00", step: "300" });
  const duracao = h("select", { class: "select", id: "ag-duracao" }, [["30", "30 min"], ["60", "1 hora"], ["90", "1 h 30"], ["120", "2 horas"], ["180", "3 horas"], ["240", "4 horas"]]
    .map(([v, r]) => h("option", { value: v, selected: v === "60" }, r)));
  const local = inp("ag-local", { type: "text", maxlength: "200", placeholder: "Endereço ou link da reunião (opcional)" });
  const descricao = h("textarea", { class: "input", id: "ag-desc", rows: 2, maxlength: "2000", placeholder: "Pauta ou observações (opcional)" });
  const erro = h("div", { role: "alert" });
  const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Criar compromisso");
  const form = h("form", { class: "stack-s", novalidate: true },
    h("div", { class: "form-grid" }, field(titulo.id, "Título *", titulo), field(data.id, "Dia *", data), field(hora.id, "Início *", hora, "Horário de Brasília."), field(duracao.id, "Duração", duracao),
      field(local.id, "Local", local)),
    field(descricao.id, "Descrição", descricao),
    h("p", { class: "field-hint" }, "Entra só na agenda da VOICE: ninguém recebe convite por aqui. Para convidar outra pessoa, peça à IA do VEOS, que mostra os dados e só cria depois da confirmação do dono."),
    h("div", { class: "row" }, botao), erro);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    clear(erro);
    const probs = [];
    if (titulo.value.trim().length < 2) probs.push("Informe o título.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.value)) probs.push("Informe o dia.");
    if (!/^\d{2}:\d{2}$/.test(hora.value)) probs.push("Informe o horário de início.");
    if (probs.length) return erro.append(h("ul", { class: "list-plain" }, probs.map((p) => h("li", { class: "field-error" }, p))));
    const inicio = new Date(`${data.value}T${hora.value}:00-03:00`);
    const fim = new Date(inicio.getTime() + Number(duracao.value) * 60_000);
    botao.disabled = true;
    try {
      const r = await criarEvento({ titulo: titulo.value.trim(), inicio: `${data.value}T${hora.value}`, fim: fim.toISOString(), local: local.value.trim() || undefined, descricao: descricao.value.trim() || undefined });
      aoCriar(r, data.value);
    } catch (e) { erro.append(errorNotice(e.message)); } finally { botao.disabled = false; }
  });
  return form;
}

export async function telaAgenda(root, eu) {
  const consulta = new URLSearchParams(location.hash.split("?")[1] ?? "");
  let modo = consulta.get("modo") === "dia" ? "dia" : "semana";
  let dia = /^\d{4}-\d{2}-\d{2}$/.test(consulta.get("dia") ?? "") ? consulta.get("dia") : diaSP();
  const conteudo = h("div", { class: "stack", "aria-live": "polite" });
  const novoArea = h("div");
  const aviso = h("div", { role: "status" });
  const btn = (t, fn, tom = "ghost") => { const b = h("button", { class: `btn btn-${tom}`, type: "button" }, t); b.addEventListener("click", fn); return b; };
  const modoSel = h("select", { class: "select", "aria-label": "Ver por" }, h("option", { value: "dia", selected: modo === "dia" }, "Dia"), h("option", { value: "semana", selected: modo === "semana" }, "Semana"));
  modoSel.addEventListener("change", () => { modo = modoSel.value; desenhar(); });
  const passo = () => (modo === "semana" ? 7 : 1);
  const novo = h("button", { class: "btn btn-primary", type: "button" }, "Novo compromisso");
  const fecharNovo = abreForm(novo, novoArea, () => panel({ title: "Novo compromisso", subtitle: "Na agenda do Google da VOICE." }, formularioNovo((r, d) => {
      fecharNovo();
      clear(aviso).append(h("p", { class: "notice notice-ok" }, r.simulado ? "Compromisso simulado (usuário de teste): nada foi criado no Google." : "Compromisso criado na agenda do Google."));
      dia = d;
      desenhar();
    }, dia)), "ag-titulo");
  const acoes = h("div", { class: "row agenda-acoes" },
    btn("‹", () => { dia = somarDias(dia, -passo()); desenhar(); }), btn("Hoje", () => { dia = diaSP(); desenhar(); }), btn("›", () => { dia = somarDias(dia, passo()); desenhar(); }),
    modoSel, PAPEIS_AGENDA.includes(eu?.papel) ? novo : null);

  const aposMudar = (msg, d) => { clear(aviso).append(h("p", { class: "notice notice-ok" }, msg)); if (d) dia = d; desenhar(); };
  function botoesDoEvento(ev) {
    if (!PAPEIS_AGENDA.includes(eu?.papel) || !podeMudar(ev) || Date.parse(ev.fim) < Date.now()) return null;
    const area = h("div", { class: "da-vez" });
    const remarcar = btn("Remarcar", () => {
      if (area.firstChild) return clear(area);
      area.append(formularioRemarcar(ev, (_r, msg, d) => aposMudar(msg, d)));
    });
    const cancelar = btn("Cancelar", async () => {
      if (!confirm(`Cancelar "${ev.titulo || "(sem título)"}" na agenda do Google? Ninguém é avisado por aqui.`)) return;
      cancelar.disabled = true;
      try {
        const r = await api.agendaCancelarEvento(ev.id);
        aposMudar(r.simulado ? "Cancelamento simulado (usuário de teste): nada mudou no Google." : "Compromisso cancelado na agenda do Google.");
      } catch (x) { clear(area).append(errorNotice(x.message)); cancelar.disabled = false; }
    });
    return [h("div", { class: "row" }, remarcar, cancelar), area];
  }

  async function desenhar() {
    const { de, ate } = periodo(modo, dia);
    clear(conteudo).append(h("p", { class: "muted" }, "Lendo a agenda…"));
    let d;
    try {
      d = await api.agendaEventos(de, ate);
    } catch (e) {
      const semPonte = e.status === 409;
      clear(conteudo).append(semPonte
        ? h("p", { class: "notice notice-warn" }, "A agenda do Google ainda não está ligada ao VEOS. ", h("a", { href: "#/integracoes" }, "Ligar em Integrações (E-mail e agenda)"), ".")
        : errorNotice(`Não foi possível ler a agenda: ${e.message}`));
      return;
    }
    const hoje = diaSP();
    const dias = porDia(d.eventos, de, ate);
    const total = dias.reduce((s, x) => s + x.eventos.length, 0);
    clear(conteudo).append(
      h("p", { class: "field-hint" }, modo === "semana" ? `Semana de ${rotuloDia(de)} a ${rotuloDia(ate)} · ${total} compromisso(s)` : `${rotuloDia(de)} · ${total} compromisso(s)`),
      h("ul", { class: "list-plain agenda-dias" }, dias.map((x) => h("li", { class: `agenda-dia${x.dia === hoje ? " agenda-hoje" : ""}` },
        h("h3", { class: "agenda-dia-titulo" }, rotuloDia(x.dia), x.dia === hoje ? " " : null, x.dia === hoje ? stamp("hoje", "live") : null),
        x.eventos.length
          ? h("ul", { class: "list-plain stack-s" }, x.eventos.map((ev) => h("li", { class: "agenda-evento" },
            h("span", { class: "agenda-hora" }, diaInteiro(ev) ? "dia inteiro" : `${horaSP(ev.inicio)}–${horaSP(ev.fim)}`),
            h("div", { class: "agenda-texto" }, h("strong", null, ev.titulo || "(sem título)"),
              ev.local ? h("span", { class: "field-hint" }, ev.local) : null,
              ev.convidados?.length ? h("span", { class: "field-hint" }, `${ev.convidados.length} convidado(s) · remarque ou cancele pelo Google Agenda`) : null),
            botoesDoEvento(ev))))
          : h("p", { class: "field-hint agenda-livre" }, "Livre.")))));
  }

  root.append(panel({ title: "Agenda", subtitle: "Compromissos da agenda do Google da VOICE (horário de Brasília).", actions: acoes }, aviso, novoArea, conteudo));
  await desenhar();
  if (consulta.get("novo")) novo.click();
}
