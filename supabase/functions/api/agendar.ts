// AGENDAMENTO PUBLICO (sem login): o escritorio de arquitetura escolhe o dia da primeira reuniao (30/12/2026).
//   GET  /agendar  -> {dias:[{dia, horarios}]}: horarios livres, conforme a agenda do Google da VOICE (nada dos compromissos sai)
//   POST /agendar  -> grava a atividade (com lembrete), o lead e o compromisso no Google. Nao convida nem envia nada a ninguem.
// A agenda do Google e a unica: o que estiver nela bloqueia o horario aqui. A chave unica da atividade impede dois no mesmo horario.
// deno-lint-ignore-file no-explicit-any
import { HttpError, lerCorpo, servico } from "../_shared/banco.ts";
import { chamarPonte } from "../_shared/google.ts";
import { brevoPronta, enviarPelaBrevo } from "../_shared/brevo.ts";
import { idsTeste } from "../_shared/teste.ts";
import { feriados } from "../_shared/dominio/inicio.js";
import { lembreteEm } from "../_shared/dominio/funil.js";

const TOPICOS = ["Automação e iluminação", "Som ambiente e caixas de som", "Rede e Wi-Fi", "Cortinas e persianas motorizadas", "Infraestrutura no projeto"]; // iguais aos da pagina
const HORAS = ["14:00", "16:30", "19:00"]; // so a tarde; a ultima termina as 20h
const DIAS_NA_TELA = 5; // sempre os proximos 5 dias uteis com horario livre, a partir de amanha (pedido do dono)
const JANELA_DIAS = 30; // ate onde procurar quando a agenda esta cheia
const MAX_POR_DIA = 10; // pedidos por 24 h: a pagina e publica
const DURACAO = 60 * 60_000;
const minimo = { Prefer: "return=minimal" };

const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const somar = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const instante = (dia: string, hora: string) => Date.parse(`${dia}T${hora}:00-03:00`);

async function livres() {
  const de = somar(hojeSP(), 1);
  const ate = somar(hojeSP(), JANELA_DIAS);
  const r = await chamarPonte("agenda", { de: new Date(instante(de, "00:00")).toISOString(), ate: new Date(instante(ate, "23:59")).toISOString() });
  const ocupado = (r.eventos ?? []).map((e: any) => [Date.parse(e.inicio), Date.parse(e.fim)]);
  const dias: { dia: string; horarios: string[] }[] = [];
  for (let d = de; d <= ate && dias.length < DIAS_NA_TELA; d = somar(d, 1)) {
    if (!(new Date(`${d}T12:00:00Z`).getUTCDay() % 6) || feriados(Number(d.slice(0, 4))).has(d) || /-(12-24|12-31)$/.test(d)) continue; // vesperas de Natal e Ano Novo
    const horarios = HORAS.filter((h) => !ocupado.some(([i, f]: number[]) => instante(d, h) < f && instante(d, h) + DURACAO > i));
    if (horarios.length) dias.push({ dia: d, horarios });
  }
  return dias;
}

const limpo = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

async function marcar(corpo: any) {
  if (corpo.site) return { ok: true }; // campo escondido preenchido = robo: nada e gravado
  const d = { escritorio: limpo(corpo.escritorio, 100), nome: limpo(corpo.nome, 80), telefone: String(corpo.whatsapp ?? "").replace(/\D/g, "").slice(0, 13),
    email: limpo(corpo.email, 120).toLowerCase(), cidade: limpo(corpo.cidade, 80), pessoas: limpo(corpo.pessoas, 10), topico: TOPICOS.includes(corpo.topico) ? String(corpo.topico) : "" };
  if (d.escritorio.length < 2 || d.nome.length < 2 || d.cidade.length < 2) throw new HttpError(400, "Preencha o escritório, o seu nome e a cidade.");
  if (d.telefone.length < 10) throw new HttpError(400, "Informe o WhatsApp com DDD.");
  if (d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) throw new HttpError(400, "Confira o e-mail.");
  if (!d.topico) throw new HttpError(400, "Escolha o tópico mais relevante para vocês.");
  const [dia, hora] = String(corpo.quando ?? "").split("T");
  if (!(await livres()).some((x) => x.dia === dia && x.horarios.includes(hora))) throw new HttpError(409, "Esse horário acabou de ser ocupado. Escolha outro.");

  const desde = encodeURIComponent(new Date(Date.now() - 86_400_000).toISOString());
  if ((await servico(`/rest/v1/atividades_comerciais?chave=like.agendar:*&criado_em=gt.${desde}&select=id&limit=${MAX_POR_DIA}`)).length >= MAX_POR_DIA) {
    throw new HttpError(429, "Recebemos muitos pedidos hoje. Chame a gente no WhatsApp (47) 3056-1121.");
  }
  if ((await servico(`/rest/v1/atividades_comerciais?chave=like.agendar:*&estado=eq.agendada&observacao=ilike.*${d.telefone}*&select=id&limit=1`)).length) {
    throw new HttpError(422, "Já existe uma reunião marcada com este WhatsApp. Para trocar o dia, chame (47) 3056-1121.");
  }
  const testes = await idsTeste();
  const dono = ((await servico("/rest/v1/membros?papel=eq.direcao&ativo=is.true&select=user_id&order=nome&limit=20")) as any[]).find((m) => !testes.includes(m.user_id))?.user_id;
  if (!dono) throw new HttpError(503, "Agendamento indisponível agora. Chame (47) 3056-1121.");

  const quando = new Date(instante(dia, hora)).toISOString();
  const usadas = (await servico(`/rest/v1/atividades_comerciais?chave=like.agendar:${dia}T${hora.replace(":", "")}:*&estado=eq.cancelada&select=id`)).length;
  const chave = `agendar:${dia}T${hora.replace(":", "")}:${usadas}`;
  const titulo = `Reunião com ${d.escritorio}`.slice(0, 200);
  const observacao = [`Contato: ${d.nome}`, `WhatsApp: ${d.telefone}`, d.email && `E-mail: ${d.email}`, `Cidade: ${d.cidade}`, d.pessoas && `Pessoas: ${d.pessoas}`, corpo.anuncio && `Anúncio: ${limpo(corpo.anuncio, 120)}`, corpo.formulario && `Formulário: ${limpo(corpo.formulario, 30)}`, `Assunto mais urgente: ${d.topico}`, "Pedido feito na página pública de agendamento."].filter(Boolean).join("\n");
  const linha = { chave, tipo: "reuniao", titulo, quando, duracao_min: 60, responsavel: dono, criado_por: dono, lembrete_min: 1440, lembrete_em: lembreteEm(quando, 1440), observacao };
  const [nova] = await servico("/rest/v1/atividades_comerciais?on_conflict=chave", { method: "POST", headers: { Prefer: "return=representation,resolution=ignore-duplicates" }, body: JSON.stringify(linha) });
  if (!nova) throw new HttpError(409, "Esse horário acabou de ser ocupado. Escolha outro.");

  let evento = "";
  try {
    evento = (await chamarPonte("evento", { titulo, inicio: quando, fim: new Date(instante(dia, hora) + DURACAO).toISOString(), local: `${d.escritorio}, ${d.cidade}`, descricao: observacao, convidados: [] })).id;
  } catch (e) {
    await servico(`/rest/v1/atividades_comerciais?id=eq.${nova.id}`, { method: "DELETE", headers: minimo });
    console.error("agendar: google", e);
    throw new HttpError(503, "Não consegui reservar o horário agora. Tente de novo ou chame (47) 3056-1121.");
  }
  try {
    const lead = await servico("/rest/v1/rpc/salvar_registro", { method: "POST", body: JSON.stringify({ p: { chave: `lead:${chave}:${nova.id}`, usuario_id: dono, modo: "criar", registro_id: crypto.randomUUID(), setor: "vendas", tipo: "lead",
      campos: { titulo: `${d.escritorio} — ${d.nome}`.slice(0, 200), estado: "novo", dados: Object.fromEntries(Object.entries({ nome_contato: d.nome, telefone: d.telefone, email: d.email, cidade: d.cidade, origem: "instagram", tipo_imovel: "outro", campanha_origem: "Reuniões para escritórios", interesse: `${d.topico} (escritório ${d.escritorio}, três reuniões)` }).filter(([, v]) => v)) } } }) });
    await servico(`/rest/v1/atividades_comerciais?id=eq.${nova.id}`, { method: "PATCH", headers: minimo, body: JSON.stringify({ registro_id: lead.id }) });
  } catch (e) { console.error("agendar: lead", e); }
  await servico("/rest/v1/atividades_comerciais_historico", { method: "POST", headers: minimo, body: JSON.stringify({ atividade_id: nova.id, acao: "criada", depois: { quando, google_evento: evento }, usuario: null }) });
  try { // aviso para a VOICE: o pedido nunca fica so no banco
    const b = await brevoPronta();
    if (b) await enviarPelaBrevo(b, { id: nova.id, para: "contato@voiceambientesinteligentes.com", assunto: `Novo pedido de reunião: ${d.escritorio}, ${dia.split("-").reverse().join("/")} às ${hora}`,
      texto: `${titulo}\n${dia.split("-").reverse().join("/")} às ${hora}\n\n${observacao}\n\nChamar no WhatsApp: https://wa.me/${d.telefone.length <= 11 ? "55" : ""}${d.telefone}` });
  } catch (e) { console.error("agendar: aviso", e); }
  return { ok: true, quando };
}

export async function agendar(req: Request) {
  if (req.method === "GET") return { dias: await livres() };
  if (req.method === "POST") return await marcar((await lerCorpo(req)) ?? {});
  throw new HttpError(405, "método não aceito");
}
