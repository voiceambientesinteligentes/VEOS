// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/indicadores_setor.js - nao editar a mao.
// INDICADORES DOS SETORES CALCULADOS SOZINHOS (sem DOM): Marketing e Pos-venda (incl. satisfacao/NPS).
// Calcula a partir dos registros do setor (ultimos 90 dias) e devolve, por indicador, o valor + a fonte, ou
// LACUNA com o motivo quando o dado nao existe (nunca zero inventado). A meta continua sendo a do catalogo
// (PROPOSTA ate a direcao aprovar); aqui so se calcula o valor.
//   calcularIndicadoresSetor(setorId, registros, { hoje, mrr }) -> { [indicadorId]: { valor, texto, fonte } | { lacuna } }

const JANELA = 90;
const dias = (a, b) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 864e5);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
const brl = (v) => `R$ ${Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const lacuna = (motivo) => ({ lacuna: motivo });
const ok = (valor, texto, fonte) => ({ valor, texto, fonte });
const noPeriodo = (data, hoje) => Boolean(data) && dias(hoje, String(data).slice(0, 10)) >= 0 && dias(hoje, String(data).slice(0, 10)) <= JANELA;

function marketing(regs, hoje, vendas = null) {
  const tipo = (t) => regs.filter((r) => r.tipo === t);
  const camp = tipo("campanha").filter((r) => noPeriodo(r.dados?.data_fim ?? r.dados?.data_inicio, hoje) && r.estado !== "cancelada");
  const ev = tipo("evento").filter((r) => noPeriodo(r.dados?.data_evento, hoje) && r.estado !== "cancelado");
  const soma = (lista, c) => lista.reduce((s, r) => s + (num(r.dados?.[c]) ?? 0), 0);
  const tem = (lista, c) => lista.some((r) => num(r.dados?.[c]) !== null);
  const F = "Registros de Marketing (campanhas e eventos, últimos 90 dias)";
  const r = {};
  const leads = soma(camp, "leads_gerados") + soma(ev, "leads_gerados");
  const temLeads = tem(camp, "leads_gerados") || tem(ev, "leads_gerados");
  r.leads_gerados = temLeads ? ok(leads, `${leads} lead(s) em 90 dias`, F) : lacuna("nenhuma campanha ou evento com leads gerados registrado nos últimos 90 dias");
  const opp = soma(camp, "oportunidades_geradas");
  r.oportunidades_marketing = tem(camp, "oportunidades_geradas") ? ok(opp, `${opp} oportunidade(s) em 90 dias`, F) : lacuna("campanhas sem oportunidades geradas registradas");
  r.taxa_lead_oportunidade = temLeads && leads > 0 && tem(camp, "oportunidades_geradas") ? ok(pct(opp, leads), `${pct(opp, leads)}% (${opp} de ${leads})`, F) : lacuna("falta leads gerados e oportunidades geradas nas campanhas");
  const inv = soma(camp, "investimento_realizado");
  r.custo_por_lead = tem(camp, "investimento_realizado") && leads > 0 ? ok(Math.round((inv / leads) * 100) / 100, `${brl(inv / leads)} por lead (${brl(inv)} ÷ ${leads})`, F) : lacuna("falta investimento realizado ou leads gerados");
  const realizados = ev.filter((r2) => ["realizado", "follow_up_concluido"].includes(r2.estado) && num(r2.dados?.convidados) > 0 && num(r2.dados?.presentes) !== null);
  const conv = soma(realizados, "convidados"), pres = soma(realizados, "presentes");
  r.comparecimento_eventos = realizados.length ? ok(pct(pres, conv), `${pct(pres, conv)}% (${pres} de ${conv} convidados, ${realizados.length} evento(s))`, F) : lacuna("nenhum evento realizado com convidados e presentes registrados");
  // sem nenhum case/conteudo registrado ainda = lacuna (a empresa comeca zerada); com registros, zero publicado e um zero real
  const cases = tipo("case").filter((x) => x.estado === "publicado" && noPeriodo(x.atualizado_em, hoje));
  r.cases_publicados = tipo("case").length ? ok(cases.length, `${cases.length} case(s) publicado(s) em 90 dias`, "Registros de Marketing (cases)") : lacuna("nenhum case registrado ainda");
  const pub = tipo("conteudo").filter((x) => x.estado === "publicado" && noPeriodo(x.dados?.data_publicacao ?? x.atualizado_em, hoje));
  r.publicacoes_semana = tipo("conteudo").length ? ok(Math.round((pub.length / (JANELA / 7)) * 10) / 10, `${pub.length} publicação(ões) em 90 dias (≈ ${(pub.length / (JANELA / 7)).toFixed(1)} por semana)`, "Registros de Marketing (conteúdos publicados)") : lacuna("nenhum conteúdo registrado ainda");
  r.captacao_por_origem = captacaoPorOrigem(vendas, hoje);
  if (!vendas) r.receita_influenciada = lacuna("sem acesso às oportunidades do Comercial");
  else {
    const ganhas = vendas.filter((x) => x.tipo === "oportunidade" && x.dados?.data_ganho && noPeriodo(x.dados.data_ganho, hoje) && num(x.dados?.valor_estimado) > 0);
    const total = ganhas.reduce((s, x) => s + num(x.dados.valor_estimado), 0);
    const infl = ganhas.filter((x) => String(x.dados?.campanha_origem ?? "").trim()).reduce((s, x) => s + num(x.dados.valor_estimado), 0);
    r.receita_influenciada = total > 0 ? ok(pct(infl, total), `${pct(infl, total)}% (${brl(infl)} de ${brl(total)} vendidos em 90 dias com origem em Marketing)`, "Oportunidades ganhas do Comercial (campo \"origem de Marketing\", últimos 90 dias)") : lacuna("nenhuma oportunidade ganha com valor nos últimos 90 dias (e a origem de Marketing só conta se for preenchida na oportunidade)");
  }
  const evP = ev.filter((x) => num(x.dados?.escritorios_presentes) !== null), cpR = camp.filter((x) => num(x.dados?.escritorios_alcancados) !== null);
  const esc = evP.reduce((s, x) => s + num(x.dados.escritorios_presentes), 0) + cpR.reduce((s, x) => s + num(x.dados.escritorios_alcancados), 0);
  r.arquitetos_engajados = evP.length || cpR.length ? ok(esc, `${esc} escritório(s) em 90 dias (soma por evento/campanha; o mesmo escritório em dois eventos conta duas vezes)`, F) : lacuna("nenhum evento ou campanha com escritórios presentes/alcançados registrados nos últimos 90 dias");
  return r;
}

const ORIGEM_ROTULO = {
  indicacao_arquiteto: "indicação de arquiteto", indicacao_designer: "indicação de designer", indicacao_construtora: "indicação de construtora", indicacao_cliente: "indicação de cliente",
  cliente_antigo_reativacao: "cliente antigo", prospeccao_ativa: "prospecção ativa", site: "site", instagram: "Instagram", google: "Google", whatsapp: "WhatsApp", telefone: "telefone", showroom_evento: "showroom/evento", outro: "outra",
};

/** Captacao por origem (CMO-06): leads do Comercial nos ultimos 90 dias por origem e quantos viraram negocio. Sem lead: lacuna. */
export function captacaoPorOrigem(vendas, hoje) {
  if (!vendas) return lacuna("sem acesso aos leads do Comercial");
  const leads = vendas.filter((x) => x.tipo === "lead" && noPeriodo(x.criado_em ?? x.atualizado_em, hoje));
  if (!leads.length) return lacuna("nenhum lead registrado no Comercial nos últimos 90 dias");
  const grupos = new Map();
  for (const l of leads) {
    const k = l.dados?.origem || "sem_origem";
    const g = grupos.get(k) ?? { origem: k, rotulo: ORIGEM_ROTULO[k] ?? "sem origem informada", leads: 0, negocios: 0 };
    g.leads++;
    if (l.estado === "convertido") g.negocios++;
    grupos.set(k, g);
  }
  const lista = [...grupos.values()].sort((a, b) => b.leads - a.leads || a.rotulo.localeCompare(b.rotulo));
  const texto = lista.map((g) => `${g.rotulo}: ${g.leads}${g.negocios ? ` (${g.negocios} virou negócio)` : ""}`).join(" · ");
  return { valor: leads.length, texto: `${leads.length} lead(s) em 90 dias · ${texto}`, fonte: "Leads do Comercial (campo origem, últimos 90 dias)", grupos: lista };
}

function posvenda(regs, hoje, ctx) {
  const tipo = (t) => regs.filter((r) => r.tipo === t);
  const r = {};
  const pesq = tipo("pesquisa_satisfacao").filter((x) => num(x.dados?.nota_nps) !== null && noPeriodo(x.dados?.data_resposta ?? x.atualizado_em, hoje));
  const F = "Registros do Pós-venda (últimos 90 dias)";
  if (pesq.length) {
    const prom = pesq.filter((x) => num(x.dados.nota_nps) >= 9).length, det = pesq.filter((x) => num(x.dados.nota_nps) <= 6).length;
    const nps = Math.round(((prom - det) / pesq.length) * 100);
    r.nps = ok(nps, `NPS ${nps} (${prom} promotor(es), ${det} detrator(es), ${pesq.length} resposta(s))${pesq.length < 10 ? " · amostra pequena" : ""}`, `${F} · pesquisas respondidas`);
  } else r.nps = lacuna("nenhuma pesquisa de satisfação respondida nos últimos 90 dias");
  const fechados = tipo("chamado").filter((x) => ["resolvido", "fechado"].includes(x.estado) && noPeriodo(x.atualizado_em, hoje));
  if (fechados.length) {
    const reinc = fechados.filter((x) => x.dados?.reincidente === "sim").length;
    r.chamados_reincidentes = ok(pct(reinc, fechados.length), `${pct(reinc, fechados.length)}% (${reinc} de ${fechados.length} chamados fechados)`, `${F} · chamados`);
    const comCausa = fechados.filter((x) => x.dados?.causa_raiz);
    const retrab = comCausa.filter((x) => ["falha_instalacao", "configuracao_programacao"].includes(x.dados.causa_raiz)).length;
    r.retrabalho_instalacao = comCausa.length ? ok(pct(retrab, comCausa.length), `${pct(retrab, comCausa.length)}% (${retrab} de ${comCausa.length} chamados com causa raiz: falha de instalação ou configuração)`, `${F} · chamados`) : lacuna("nenhum chamado fechado com a causa raiz preenchida");
    const aval = fechados.filter((x) => x.dados?.data_limite_solucao && x.dados?.data_resolucao);
    const dentro = aval.filter((x) => String(x.dados.data_resolucao).slice(0, 10) <= String(x.dados.data_limite_solucao).slice(0, 10)).length;
    r.cumprimento_sla = aval.length ? ok(pct(dentro, aval.length), `${pct(dentro, aval.length)}% (${dentro} de ${aval.length} chamados com prazo e data de resolução)`, `${F} · chamados`) : lacuna("nenhum chamado fechado com prazo de solução e data em que foi resolvido preenchidos");
    const hs = fechados.map((x) => num(x.dados?.horas_primeira_resposta)).filter((v) => v !== null && v >= 0);
    r.tempo_primeira_resposta = hs.length ? ok(Math.round((hs.reduce((a, b) => a + b, 0) / hs.length) * 10) / 10, `${(hs.reduce((a, b) => a + b, 0) / hs.length).toFixed(1)} h em média (${hs.length} chamado(s))`, `${F} · chamados`) : lacuna("nenhum chamado fechado com as horas até a primeira resposta preenchidas");
    const at = fechados.filter((x) => ["remoto", "com_visita"].includes(x.dados?.atendimento));
    const rem = at.filter((x) => x.dados.atendimento === "remoto").length;
    r.resolucao_remota = at.length ? ok(pct(rem, at.length), `${pct(rem, at.length)}% (${rem} de ${at.length} chamados resolvidos sem visita)`, `${F} · chamados`) : lacuna("nenhum chamado fechado com \"como foi resolvido\" preenchido");
    const cg = fechados.filter((x) => num(x.dados?.custo_atendimento) !== null && ["garantia_instalacao", "garantia_fabricante"].includes(x.dados?.cobertura));
    const custoG = cg.reduce((s, x) => s + num(x.dados.custo_atendimento), 0);
    r.custo_garantia = cg.length ? ok(Math.round(custoG * 100) / 100, `${brl(custoG)} em ${cg.length} chamado(s) de garantia em 90 dias (o percentual sobre a receita do projeto exige ligar o chamado ao projeto: LACUNA)`, `${F} · chamados em garantia`) : lacuna("nenhum chamado de garantia fechado com o custo do atendimento preenchido");
  } else {
    r.chamados_reincidentes = lacuna("nenhum chamado fechado nos últimos 90 dias");
    r.retrabalho_instalacao = lacuna("nenhum chamado fechado nos últimos 90 dias");
    r.cumprimento_sla = lacuna("nenhum chamado fechado nos últimos 90 dias");
    r.tempo_primeira_resposta = lacuna("nenhum chamado fechado nos últimos 90 dias");
    r.resolucao_remota = lacuna("nenhum chamado fechado nos últimos 90 dias");
    r.custo_garantia = lacuna("nenhum chamado fechado nos últimos 90 dias");
  }
  const rep = tipo("pesquisa_satisfacao").filter((x) => x.dados?.data_repasse_comercial && noPeriodo(x.dados.data_repasse_comercial, hoje));
  const com = tipo("pesquisa_satisfacao").filter((x) => ["indicacao", "ampliacao", "ambas"].includes(x.dados?.indicacao_ou_ampliacao));
  r.indicacoes_repassadas = com.length || rep.length ? ok(rep.length, `${rep.length} repassada(s) ao Comercial em 90 dias (${com.length} pesquisa(s) com indicação ou ampliação)`, `${F} · pesquisas`) : lacuna("nenhuma pesquisa com indicação ou ampliação registrada");
  const vis = tipo("visita_manutencao").filter((x) => noPeriodo(x.dados?.data_prevista, hoje) && x.estado !== "cancelada");
  const prazo = vis.filter((x) => x.dados?.data_realizada && x.dados?.data_prevista);
  r.preventivas_no_prazo = prazo.length ? ok(pct(prazo.filter((x) => x.dados.data_realizada <= x.dados.data_prevista).length, vis.length), `${pct(prazo.filter((x) => x.dados.data_realizada <= x.dados.data_prevista).length, vis.length)}% (${prazo.filter((x) => x.dados.data_realizada <= x.dados.data_prevista).length} de ${vis.length} visita(s) prevista(s))`, `${F} · visitas`) : lacuna("nenhuma visita de manutenção realizada com data prevista e data realizada");
  r.receita_recorrente = ctx.mrr == null ? lacuna("sem acesso à tela de contratos de suporte")
    : ctx.contratosTotal === 0 ? lacuna("sem dados: nenhum contrato de suporte cadastrado (Financeiro → Contratos de suporte)")
      : ok(ctx.mrr, `${brl(ctx.mrr)} por mês (${ctx.contratosAtivos ?? 0} contrato(s) ativo(s))`, "Contratos de suporte do VEOS (Financeiro → Contratos de suporte)");
  const ofertas = tipo("contrato_suporte").filter((x) => x.dados?.data_oferta_continuidade && noPeriodo(x.dados.data_oferta_continuidade, hoje) && ["renovou", "converteu_em_contrato", "nao_renovou"].includes(x.dados?.resultado_continuidade));
  const ren = ofertas.filter((x) => x.dados.resultado_continuidade !== "nao_renovou").length;
  r.taxa_renovacao = ofertas.length ? ok(pct(ren, ofertas.length), `${pct(ren, ofertas.length)}% (${ren} de ${ofertas.length} ofertas de continuidade com resultado)`, `${F} · contratos de suporte`) : lacuna("nenhuma oferta de continuidade com resultado registrado nos últimos 90 dias");
  return r;
}

export function calcularIndicadoresSetor(setorId, registros = [], { hoje, mrr = null, contratosAtivos = null, contratosTotal = null, vendas = null } = {}) {
  if (setorId === "marketing") return marketing(registros, hoje, vendas);
  if (setorId === "posvenda") return posvenda(registros, hoje, { mrr, contratosAtivos, contratosTotal });
  return {};
}
