// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/fluxos.js - nao editar a mao.
// FUNCOES COMPOSTAS DO MCP/IA (uma frase do dono dispara a cadeia inteira). Sem E/S propria: recebem chamar(metodo, rota, corpo),
// que e a MESMA API do site com as permissoes de quem pediu. Nenhuma usa IA: sao passos fixos, entao custam zero token no
// servidor; quem raciocina e o modelo do dono. Regras: nao inventam dado (o que falta vira "pendencias"), nao enviam nada a
// terceiros, nao pagam, nao aceitam orcamento. Cada passo e independente: se um falha, os outros seguem e o resultado diz o que foi.
import { resumirChecklist } from "./cadastro_fluxos.js";
import { hojeSP } from "./dia.js";
import { destaquesDoFechamento, candidatosContaNoEmail, projetoAutomacao, situacaoDoContato, PLAYBOOKS } from "./playbooks.js";

const sem = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const qs = (o) => {
  const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v)]));
  const s = p.toString();
  return s ? `?${s}` : "";
};
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;
const soDia = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Executa um passo sem derrubar os outros: {ok, dados} ou {ok:false, erro}. */
async function tentar(fn) {
  try { return { ok: true, dados: await fn() }; } catch (e) { return { ok: false, erro: String(e?.message ?? e).slice(0, 300) }; }
}
const idDe = (r) => r?.id ?? r?.registro?.id ?? r?.cliente?.id ?? null;

// ---------------------------------------------------------------- tudo sobre um cliente / escritorio / contato
/** Pesquisa completa por nome, codigo, telefone ou e-mail: cliente (ficha unica), negocios e leads, pos-venda, tecnologia (Alexa), caixa de saida e Gmail. */
export async function tudoSobre({ busca, incluir_email = true }, chamar) {
  const termo = String(busca ?? "").trim();
  if (termo.length < 2) throw new Error("informe o que procurar (nome, código CLI-, telefone ou e-mail)");
  const [cli, vendas, posvenda, tecnologia, saida, enviadas] = await Promise.all([
    tentar(() => chamar("GET", `comercial/clientes${qs({ busca: termo })}`)),
    tentar(() => chamar("GET", `setor/vendas${qs({ busca: termo, limite: 30 })}`)),
    tentar(() => chamar("GET", `setor/posvenda${qs({ busca: termo, limite: 30 })}`)),
    tentar(() => chamar("GET", `setor/tecnologia${qs({ busca: termo, limite: 20 })}`)),
    tentar(() => chamar("GET", "mensagens?estado=rascunho")),
    tentar(() => chamar("GET", "mensagens?estado=enviada")),
  ]);
  const clientes = cli.ok ? (cli.dados.clientes ?? []) : [];
  const fichas = await Promise.all(clientes.slice(0, 2).map((c) => tentar(() => chamar("GET", `comercial/clientes/${encodeURIComponent(c.id)}`))));
  const ids = new Set(clientes.map((c) => c.id));
  const emails = clientes.map((c) => c.email).filter(Boolean);
  const mensagens = [...(saida.ok ? saida.dados.mensagens ?? [] : []), ...(enviadas.ok ? enviadas.dados.mensagens ?? [] : [])]
    .filter((m) => (m.cliente_id && ids.has(m.cliente_id)) || emails.includes(m.destinatario) || sem(`${m.assunto} ${m.destinatario}`).includes(sem(termo)))
    .slice(0, 20).map((m) => ({ id: m.id, estado: m.estado, canal: m.canal, tipo: m.tipo, assunto: m.assunto, para: m.destinatario, criado_em: m.criado_em, enviada_em: m.enviada_em, respondida_em: m.respondida_em }));
  let gmail = null;
  if (incluir_email && emails.length) {
    const r = await tentar(() => chamar("GET", `email/caixa${qs({ busca: `(${emails.map((e) => `from:${e} OR to:${e}`).join(" OR ")}) newer_than:365d`, max: 10 })}`));
    gmail = r.ok ? { conversas: r.dados.conversas ?? [] } : { indisponivel: r.erro };
  }
  const reg = (x) => (x.ok ? (x.dados.registros ?? []).map((r) => ({ id: r.id, tipo: r.tipo, titulo: r.titulo, estado: r.estado, valor: r.valor ?? null, prazo: r.prazo ?? null, atualizado_em: r.atualizado_em })) : []);
  const resultado = {
    busca: termo,
    clientes: fichas.map((f, i) => (f.ok ? { ...f.dados, ...(f.dados.checklist ? { checklist: resumirChecklist(f.dados.checklist) } : {}), pode: undefined } : { cliente: clientes[i], erro: f.erro })),
    outros_clientes_parecidos: clientes.slice(2).map((c) => ({ id: c.id, codigo: c.codigo, nome: c.nome })),
    funil_e_comercial: reg(vendas), posvenda: reg(posvenda), tecnologia_e_alexa: reg(tecnologia),
    mensagens, gmail,
    lacunas: [...[cli, vendas, posvenda, tecnologia].map((x, i) => (x.ok ? null : `${["clientes", "vendas", "pós-venda", "tecnologia"][i]}: ${x.erro}`)).filter(Boolean)],
  };
  const total = resultado.clientes.length + resultado.funil_e_comercial.length + resultado.posvenda.length + resultado.tecnologia_e_alexa.length;
  resultado.encontrou = total > 0;
  if (!total) resultado.dica = "Nada com esse termo. Tente outro nome, o código CLI- ou o telefone; para um escritório de arquitetura use veos_historico_contato.";
  return resultado;
}

// ---------------------------------------------------------------- historico de contato (prospeccao)
/** Ja falamos com este escritorio? Onde parou e qual modelo de e-mail usar agora (playbook prospeccao_arquiteto). */
export async function historicoContato({ nome, email }, chamar) {
  const n = String(nome ?? "").trim();
  const e = String(email ?? "").trim().toLowerCase();
  if (!n && !e) throw new Error("informe o nome do escritório/contato ou o e-mail");
  const [parceiros, enviadas, rascunhos, descartadas, gmail] = await Promise.all([
    tentar(() => chamar("GET", `setor/vendas${qs({ tipo: "parceiro", busca: n || e, limite: 20 })}`)),
    tentar(() => chamar("GET", "mensagens?estado=enviada")),
    tentar(() => chamar("GET", "mensagens?estado=rascunho")),
    tentar(() => chamar("GET", "mensagens?estado=descartada")),
    e ? tentar(() => chamar("GET", `email/caixa${qs({ busca: `from:${e} newer_than:730d`, max: 10 })}`)) : Promise.resolve({ ok: true, dados: { conversas: [] } }),
  ]);
  const lista = (x) => (x.ok ? x.dados.mensagens ?? [] : []);
  const out = situacaoDoContato({
    nome: n, email: e, hoje: hojeSP(),
    parceiros: parceiros.ok ? parceiros.dados.registros ?? [] : [],
    mensagens: [...lista(enviadas), ...lista(rascunhos), ...lista(descartadas)],
    recebidos: gmail.ok ? gmail.dados.conversas ?? [] : [],
  });
  const lacunas = [["cadastro de parceiros", parceiros], ["mensagens enviadas", enviadas], ["Gmail", gmail]].filter(([, x]) => !x.ok).map(([k, x]) => `${k}: ${x.erro}`);
  return { ...out, ...(lacunas.length ? { lacunas, aviso: "Alguma fonte não respondeu: a recomendação pode estar incompleta. Confirme com o dono antes de enviar." } : {}), playbook: "prospeccao_arquiteto (veos_playbook)" };
}

// ---------------------------------------------------------------- visita tecnica
/** Visita: compromisso na agenda do Google (sem convidados), atividade do funil com lembrete e tarefa de preparo no dia anterior. */
export async function agendarVisita(a, chamar) {
  if (!ISO.test(String(a.data ?? ""))) throw new Error("data inválida (AAAA-MM-DD)");
  const hora = a.hora ? String(a.hora) : "09:00";
  if (!HORA.test(hora)) throw new Error("hora inválida (HH:MM)");
  const nome = String(a.cliente_nome ?? "").trim();
  const titulo = String(a.titulo ?? `Visita técnica${nome ? ` — ${nome}` : ""}`).slice(0, 200);
  const feito = [], pendencias = [];
  let evento = null, atividade = null, tarefa = null;
  if (a.criar_evento !== false) {
    const inicio = `${a.data}T${hora}`;
    const fim = a.duracao_min ? new Date(Date.parse(`${inicio}:00Z`) + Number(a.duracao_min) * 60_000).toISOString().slice(0, 16) : undefined;
    const r = await tentar(() => chamar("POST", "agenda/eventos", { titulo, inicio, fim, local: a.local, descricao: a.descricao ?? (nome ? `Cliente: ${nome}` : undefined), convidados: [], confirmado: false }));
    if (r.ok) { evento = r.dados; feito.push(`Compromisso na agenda do Google: ${a.data} ${hora}`); } else pendencias.push(`Agenda do Google não recebeu o compromisso (${r.erro}). Crie na agenda ou tente de novo.`);
  }
  const at = await tentar(() => chamar("POST", "funil/atividades", { tipo: "visita", titulo, data: a.data, hora, registro_id: a.registro_id, cliente_id: a.cliente_id, lembrete_min: a.lembrete_min !== undefined ? (a.lembrete_min === "sem" ? null : Number(a.lembrete_min)) : 60, observacao: a.descricao ?? undefined, sem_agenda: Boolean(evento) || a.criar_evento === false }));
  if (at.ok) { atividade = at.dados; feito.push(`Atividade com lembrete no funil: ${titulo}`); } else pendencias.push(`Atividade do funil não criada (${at.erro}).`);
  const preparo = soDia(a.data, -1);
  const t = await tentar(() => chamar("POST", "tarefas", { setor: a.setor_id ?? "vendas", titulo: `Preparar a visita${nome ? ` de ${nome}` : ""}: planta, checklist e perguntas (veos_playbook visita_tecnica)`.slice(0, 200), prazo: preparo }));
  if (t.ok) { tarefa = t.dados; feito.push(`Tarefa de preparo para ${preparo}`); } else pendencias.push(`Tarefa de preparo não criada (${t.erro}).`);
  return { feito, pendencias, evento: idDe(evento), atividade: idDe(atividade), tarefa: idDe(tarefa), checklist_levar: PLAYBOOKS.visita_tecnica.checklist_levar, perguntas_na_visita: PLAYBOOKS.visita_tecnica.perguntas_na_visita, aviso: "Ninguém foi convidado nem avisado: o convite ao cliente é com o dono." };
}

// ---------------------------------------------------------------- projeto de automacao / implantacao
function textoAmbientes(entrada) {
  const pavs = entrada.pavimentos?.length ? entrada.pavimentos : [{ nome: "", ambientes: entrada.ambientes ?? [] }];
  return pavs.flatMap((p) => (p.ambientes ?? []).map((a) => `${p.nome ? `${p.nome} · ` : ""}${a.nome}: ${(a.dispositivos ?? []).join(", ") || "sem dispositivos"}`)).join("\n").slice(0, 3800);
}

/** Pre-programacao a partir da planta. Com registrar=true cria/atualiza a implantacao (Tecnologia) e abre a tarefa das perguntas do tecnico. */
export async function projetoDeAutomacao(a, chamar) {
  const plano = projetoAutomacao(a);
  if (a.registrar !== true) return { ...plano, registrado: false, proximo_passo: "Mostre o plano ao dono. Com o OK, chame de novo com registrar=true para criar a implantação e a tarefa do técnico." };
  const titulo = `Implantação — ${String(a.cliente ?? "cliente").slice(0, 150)}`;
  const feito = [], pendencias = [];
  const obs = [
    a.planta_ref ? `Planta: ${a.planta_ref}` : "Planta: (não informada: anexar a referência)",
    a.negocio_id ? `Negócio: ${a.negocio_id}` : null,
    `Infraestrutura: ${plano.infraestrutura.hub}. ${plano.infraestrutura.malha}`,
    "PERGUNTAS PARA O TÉCNICO RESPONDER:", ...plano.perguntas_ao_tecnico.map((p) => `- [ ] ${p}`),
  ].filter(Boolean).join("\n").slice(0, 3800);
  const dados = {
    cliente: String(a.cliente ?? "").slice(0, 200), conta_dona: a.conta === "voice" ? "VOICE" : "Cliente", ...(a.email ? { email_conta: a.email } : {}),
    ambientes: textoAmbientes(a), rotinas_aplicadas: plano.rotinas.map((r) => r.nome).join(", ").slice(0, 1500),
    observacoes: `${a.conta ? "" : "Dono da conta Amazon provisório (Cliente): confirmar.\n"}${obs}`.slice(0, 3900),
    ...(a.extras?.length ? { rotinas_extras: a.extras.map((e) => e.nome).join(", ").slice(0, 1500) } : {}),
  };
  const existente = await tentar(() => chamar("GET", `setor/tecnologia${qs({ tipo: "implantacao_alexa", busca: a.cliente, limite: 10 })}`));
  const ja = existente.ok ? (existente.dados.registros ?? []).find((r) => sem(r.titulo) === sem(titulo)) : null;
  let registroId = null;
  const r = ja
    ? await tentar(() => chamar("POST", `registros/${ja.id}`, { setor: "tecnologia", dados }))
    : await tentar(() => chamar("POST", "registros", { setor: "tecnologia", tipo: "implantacao_alexa", titulo, dados }));
  if (r.ok) { registroId = ja ? ja.id : idDe(r.dados); feito.push(ja ? "Implantação atualizada" : "Implantação criada (estado: planejada)"); } else pendencias.push(`Implantação não registrada: ${r.erro}`);
  let tarefaId = null;
  const t = await tentar(() => chamar("POST", "tarefas", { setor: "tecnologia", titulo: `Responder as ${plano.perguntas_ao_tecnico.length} perguntas do projeto de ${String(a.cliente ?? "cliente").slice(0, 80)} e conferir a pré-programação`.slice(0, 200) }));
  if (t.ok) { tarefaId = idDe(t.dados); feito.push("Tarefa do técnico aberta"); } else pendencias.push(`Tarefa do técnico não criada: ${t.erro}`);
  return { ...plano, registrado: true, implantacao_id: registroId, tarefa_tecnico_id: tarefaId, feito, pendencias };
}

// ---------------------------------------------------------------- cliente novo, ponta a ponta
export async function onboardingCliente(a, chamar) {
  const nome = String(a.nome ?? "").trim();
  if (nome.length < 2) throw new Error("informe o nome do cliente");
  const feito = [], pendencias = [], proximos = [];
  const dados = {};

  // 1. cliente (acha o que ja existe antes de criar)
  const busca = await tentar(() => chamar("GET", `comercial/clientes${qs({ busca: nome })}`));
  const igual = busca.ok ? (busca.dados.clientes ?? []).find((c) => sem(c.nome) === sem(nome)) : null;
  if (igual) { dados.cliente_id = igual.id; dados.cliente_codigo = igual.codigo; feito.push(`Cliente já existia: ${igual.codigo} (${igual.nome}); nada foi duplicado`); }
  else {
    // sem telefone nem e-mail cadastra do mesmo jeito (pela rota do e-mail da casa, que aceita): a falta vira aviso, nao trava
    const semContato = !a.telefone && !a.email, corpo = Object.fromEntries(Object.entries({ nome, imovel: semContato ? a.imovel : null, tipo: a.tipo, telefone: a.telefone, email: a.email, documento: a.documento, cidade: a.cidade, uf: a.uf, endereco_obra: a.endereco_obra, origem: a.origem, parceiro: a.parceiro, observacao: a.observacao }).filter(([, v]) => v));
    const r = await tentar(() => chamar("POST", semContato ? "email/contas" : "comercial/clientes", corpo));
    if (!r.ok) return { feito, pendencias: [`Cliente não cadastrado: ${r.erro}`], dados, proximos_passos: ["Corrija o dado indicado e chame de novo."] };
    if (r.dados.precisa_escolher) return { feito, pendencias: [r.dados.pergunta], opcoes: r.dados.opcoes, dados, proximos_passos: ["Pergunte ao dono qual é e chame de novo com o nome exato dele, ou crie antes com email_conta_alexa (cadastrar_novo=true)."] };
    if (semContato) { r.dados = { ...r.dados.cliente, email_da_voice: r.dados.email_da_voice }; dados.email_alexa = r.dados.email_da_voice; pendencias.push("Falta o telefone ou o e-mail do cliente."); }
    dados.cliente_id = r.dados.id; dados.cliente_codigo = r.dados.codigo;
    feito.push(`Cliente cadastrado: ${r.dados.codigo}${r.dados.repetido ? " (já existia)" : ""}`);
  }

  // 2. negocio (so com os dados que o dono deu; nada inventado)
  const faltaNegocio = ["tipo_imovel", "fase_obra", "valor_estimado"].filter((k) => !a[k]);
  const dataVisita = ISO.test(String(a.visita_data ?? "")) ? a.visita_data : null;
  if (faltaNegocio.length) pendencias.push(`Negócio NÃO aberto: faltam ${faltaNegocio.join(", ")}. (tipo_imovel: casa_alto_padrao, apartamento_alto_padrao, casa_campo_praia, escritorio_corporativo, comercial_varejo, hotelaria_restaurante ou outro; fase_obra: projeto_arquitetonico, fundacao_estrutura, alvenaria_infraestrutura, acabamento ou pronto_reforma)`);
  else if (!dataVisita && !a.data_proximo_passo) pendencias.push("Negócio NÃO aberto: falta a data do próximo passo (ou da visita).");
  else {
    const ex = await tentar(() => chamar("GET", `setor/vendas${qs({ tipo: "oportunidade", busca: nome, limite: 10 })}`));
    const aberto = ex.ok ? (ex.dados.registros ?? []).find((r) => !["ganha", "perdida"].includes(r.estado) && sem(r.titulo).includes(sem(nome))) : null;
    if (aberto) { dados.negocio_id = aberto.id; feito.push(`Negócio aberto já existia: ${aberto.titulo} (${aberto.estado})`); }
    else {
      const proximo = a.proximo_passo ?? (dataVisita ? "Visita técnica" : null);
      if (!proximo) pendencias.push("Negócio NÃO aberto: falta o próximo passo.");
      else {
        const r = await tentar(() => chamar("POST", "registros", { setor: "vendas", tipo: "oportunidade", titulo: `Projeto ${nome}`.slice(0, 200), valor: a.valor_estimado, dados: Object.fromEntries(Object.entries({ cliente_nome: nome, cliente_ref: dados.cliente_codigo, tipo_imovel: a.tipo_imovel, fase_obra: a.fase_obra, valor_estimado: a.valor_estimado, proximo_passo: proximo, data_proximo_passo: a.data_proximo_passo ?? dataVisita, parceiro_indicador: a.parceiro, escopo_sistemas: a.escopo }).filter(([, v]) => v)) }));
        if (r.ok) { dados.negocio_id = idDe(r.dados); feito.push("Negócio aberto no funil (qualificação)"); } else pendencias.push(`Negócio não aberto: ${r.erro}`);
      }
    }
  }

  // 3. visita
  if (dataVisita) {
    const v = await tentar(() => agendarVisita({ cliente_nome: nome, cliente_id: dados.cliente_id, registro_id: dados.negocio_id, data: dataVisita, hora: a.visita_hora, local: a.endereco_obra, criar_evento: a.criar_evento }, chamar));
    if (v.ok) { feito.push(...v.dados.feito); pendencias.push(...v.dados.pendencias); dados.atividade_id = v.dados.atividade; } else pendencias.push(`Visita não agendada: ${v.erro}`);
  } else proximos.push("Sem data de visita: pergunte ao dono quando marcar (veos_agendar_visita).");

  // 4. Alexa: e-mail da conta (criado e guardado na ficha) + pre-programacao
  if (!dados.email_alexa) {
    const e = await tentar(() => chamar("POST", "email/contas", { cliente_id: dados.cliente_id, ...(a.imovel ? { imovel: a.imovel } : {}) }));
    if (e.ok) dados.email_alexa = e.dados.email_da_voice; else pendencias.push(`E-mail da Alexa: ${e.erro}`);
  }
  const emailConta = dados.email_alexa ?? null;
  if (emailConta) { feito.push(`E-mail da conta Alexa criado e guardado na ficha: ${emailConta}`); proximos.push("Alguém abre o cadastro da Amazon (https://www.amazon.com.br/ap/register) com esse e-mail, resolve o captcha e digita o código do SMS; o código do e-mail sai em veos_emails_dos_clientes."); }
  const ambientes = Array.isArray(a.ambientes) && a.ambientes.length ? a.ambientes : null;
  if (ambientes || a.pavimentos?.length) {
    const p = await tentar(() => projetoDeAutomacao({ cliente: nome, pavimentos: a.pavimentos, ambientes, conta: a.conta, email: emailConta ?? undefined, planta_ref: a.planta_ref, negocio_id: dados.negocio_id, registrar: true }, chamar));
    if (p.ok) { feito.push(...p.dados.feito); pendencias.push(...p.dados.pendencias); dados.implantacao_id = p.dados.implantacao_id; dados.perguntas_ao_tecnico = p.dados.perguntas_ao_tecnico; dados.resumo_projeto = p.dados.resumo; } else pendencias.push(`Pré-programação não gerada: ${p.erro}`);
  } else proximos.push("Sem ambientes/planta ainda: quando chegar, use veos_projeto_automacao (playbook orcamento_da_planta).");

  // 5. o que ainda falta no cadastro completo (dados, planta, orcamento de terceiros...), com as perguntas prontas
  const falta = await tentar(() => chamar("GET", `comercial/clientes/${dados.cliente_id}/cadastro`));
  if (falta.ok && falta.dados?.checklist) { dados.cadastro = resumirChecklist(falta.dados.checklist, 5); proximos.push("Complete o cadastro: faça as perguntas de dados.cadastro.perguntar_agora e guarde com veos_guardar_cadastro_cliente (planta e projetos: link ou anexo na ficha)."); }
  proximos.push("Orçamento: veos_buscar_produtos + veos_criar_orcamento_rascunho (enviar é com o dono).");
  return { feito, pendencias, proximos_passos: proximos, dados, playbooks: ["onboarding_cliente", "visita_tecnica", "orcamento_da_planta", "implantacao_zigbee"] };
}

// ---------------------------------------------------------------- fechamento do dia/semana
export async function fechamento({ periodo }, chamar) {
  const per = periodo === "semana" ? "semana" : "dia";
  const hoje = hojeSP();
  const ate = soDia(hoje, per === "semana" ? 7 : 1);
  const [resumos, funil, contas, rascunhos, naoLidos, agenda] = await Promise.all([
    tentar(() => chamar("GET", "resumo")),
    tentar(() => chamar("GET", "funil")),
    tentar(() => chamar("GET", "fluxo/contas-pagar")),
    tentar(() => chamar("GET", "mensagens?estado=rascunho")),
    tentar(() => chamar("GET", `email/caixa${qs({ busca: "is:unread in:inbox newer_than:3d", max: 15 })}`)),
    tentar(() => chamar("GET", `agenda/eventos${qs({ de: hoje, ate })}`)),
  ]);
  const ok = (x) => (x.ok ? x.dados : undefined);
  const r = destaquesDoFechamento({ periodo: per, hoje, resumos: ok(resumos), funil: ok(funil), contas: ok(contas), rascunhos: ok(rascunhos), naoLidos: ok(naoLidos), agenda: ok(agenda) });
  const fontes = { resumo: resumos, funil, contas_a_pagar: contas, caixa_de_saida: rascunhos, gmail: naoLidos, agenda };
  const fora = Object.entries(fontes).filter(([, x]) => !x.ok).map(([k, x]) => `${k}: ${x.erro}`);
  return { ...r, ...(fora.length ? { fontes_indisponiveis: fora } : {}), como_responder: "Diga ao dono as 3 a 5 coisas mais importantes (prioridade 1 primeiro) e o que já está pronto para ele aprovar. Seja curto." };
}

// ---------------------------------------------------------------- contas a pagar no e-mail
export async function contasNoEmail({ dias = 14, max = 20 }, chamar) {
  const d = Math.min(60, Math.max(1, Number(dias) || 14));
  const busca = `(boleto OR fatura OR vencimento OR "segunda via" OR cobrança OR "nota fiscal" OR duplicata) newer_than:${d}d -in:sent`;
  const [mail, contas] = await Promise.all([
    chamar("GET", `email/caixa${qs({ busca, max: Math.min(40, Number(max) || 20) })}`),
    tentar(() => chamar("GET", "fluxo/contas-pagar?estado=aberta")),
  ]);
  const candidatos = candidatosContaNoEmail(mail.conversas ?? [], { lancadas: contas.ok ? contas.dados.contas ?? [] : [], hoje: hojeSP() });
  return { busca, total: candidatos.length, candidatos, ...(contas.ok ? {} : { aviso: `Não consegui conferir as contas já lançadas (${contas.erro}).` }), playbook: "conta_a_pagar_do_email", aviso_geral: "Valor e vencimento são DICAS tiradas do trecho: confirme lendo a conversa antes de lançar. Pagar é com o dono." };
}
