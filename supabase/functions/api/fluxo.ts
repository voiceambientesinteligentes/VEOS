// Fluxo vivo na funcao "api": pedido (a partir do orcamento aceito no Zoho) -> estoque ->
// parcelas -> nota fiscal (manual) -> recebimento. As regras ficam no banco (funcoes atomicas);
// aqui: permissao por papel, validacao de entrada e a vigia que atualiza os alertas FLX_*.
//   GET  /fluxo/resumo                    indicadores (a receber, vencido, faturado, previsao)
//   GET  /fluxo/orcamentos-aceitos        orcamentos aceitos no Zoho ainda sem pedido
//   GET  /fluxo/pedidos[?estado=]         lista
//   GET  /fluxo/pedidos/:id               pedido completo
//   POST /fluxo/pedidos                   {orcamento_zoho_id, condicao?, observacao?}
//   POST /fluxo/pedidos/:id/parcelas      {parcelas:[{vencimento, valor, descricao?}]}
//   POST /fluxo/pedidos/:id/(confirmar|reservar|entregar|cancelar|faturar)
//   POST /fluxo/parcelas/:id/receber      {data, valor, modo?, motivo?}: valor diferente exige modo (quitar | parcial) e motivo
//   POST /fluxo/parcelas/:id/estorno      {motivo}: reabre a parcela recebida (direcao e financas), desfaz a conciliacao
//   GET  /fluxo/estoque[?busca=&pagina=]  produtos com saldo
//   GET  /fluxo/estoque/modelo            produtos fisicos (codigo PRD, nome, marca, modelo, custo) para o modelo de planilha do inventario (direcao/operacoes)
//   GET  /fluxo/estoque/:item             movimentos do item
//   POST /fluxo/estoque                   {item_id, tipo: entrada|ajuste, quantidade, custo_unit?, observacao?}
//   POST /fluxo/estoque/lote              {linhas:[{codigo|item_id, quantidade, custo?}], motivo?}: inventario inicial (ajustes; direcao/operacoes)
//   POST /fluxo/pedidos {orcamento_veos_id} respeita a alcada do orcamento (comercial.ts: exigirAlcada) e move o negocio do funil para "ganha"
//   GET  /fluxo/projetos                  projetos do Zoho Projects (para ligar ao pedido)
//   POST /fluxo/pedidos/:id/(projeto|horas|aceite)  obra: projeto, horas lancadas, aceite e garantia
//   POST /fluxo/pedidos/:id/rt            {rt_pct, comissao_pct, rt_favorecido?, comissao_favorecido?, rt_quando?}
//   GET  /fluxo/rt-padrao                 RT/comissao padrao do Formulario do CFO (canais)
//   /fluxo/compras, /fluxo/contas-pagar, /fluxo/caixa -> compras, contas a pagar e previsao (ver compras.ts)
import { comQuem, HttpError, lerCorpo, type Membro, registrarAcesso, SERVICE, servico, URL_BASE } from "../_shared/banco.ts";
import { ehTeste, filtroAutor, idsTeste } from "../_shared/teste.ts";
import { alcadaConferida, exigirAlcada, parametrosPolitica, visivel } from "./comercial.ts";
import { CATALOGO } from "../_shared/setores/catalogo.ts";
import type { Setor } from "../_shared/setores/motor.ts";
import { RegistroInvalido, tipoDoSetor, validarRegistro } from "../_shared/setores/registros.ts";

const semAcento = (t: unknown) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Movimentos de estoque do "mundo" de quem pede (real ou robo de teste); movimento sem usuario (sistema) e do mundo real. */
async function movimentosDoMundo(eu: Membro) {
  const ids = await idsTeste();
  if (ehTeste(eu)) return ids.length ? `&usuario=in.(${ids.join(",")})` : "&usuario=is.null&id=lt.0";
  return ids.length ? `&or=(usuario.is.null,usuario.not.in.(${ids.join(",")}))` : "";
}
/** View de saldos do mundo (migracao 20261223020100): o robo de teste ve o saldo dos movimentos dele; o real, o real. */
const viewSaldos = (teste: boolean) => (teste ? "estoque_saldos_teste" : "estoque_saldos");

/**
 * Cliente aceitou: o negocio do funil ligado ao orcamento vai para "ganha" com a data do ganho e o valor do pedido.
 * Falha aqui nao desfaz o pedido: volta como aviso para a tela.
 */
async function ganharNegocio(registroId: string, valor: string, eu: Membro, chave: string): Promise<string | null> {
  try {
    const vendas = (CATALOGO as unknown as Setor[]).find((s) => s.id === "vendas");
    const [r] = await servico(`/rest/v1/registros?id=eq.${registroId}&setor_id=eq.vendas&select=id,tipo,estado,dados`);
    if (!vendas || !r || r.tipo !== "oportunidade") return "negócio do funil não encontrado";
    if (["ganha", "perdida"].includes(r.estado)) return r.estado === "perdida" ? "o negócio do funil estava como perdido: confira no funil" : null;
    const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
    const entrada = { estado: "ganha", valor, dados: { data_ganho: hoje } };
    let campos: Record<string, unknown>;
    try {
      campos = validarRegistro(vendas, tipoDoSetor(vendas, "oportunidade"), entrada, r);
    } catch (e) {
      // negocio antigo sem algum campo obrigatorio: o ganho vale assim mesmo (so estado, valor e data do ganho mudam)
      if (!(e instanceof RegistroInvalido)) throw e;
      campos = { ...entrada, dados: { ...(r.dados ?? {}), data_ganho: hoje } };
    }
    await servico("/rest/v1/rpc/salvar_registro", { method: "POST", body: JSON.stringify({ p: { chave: `${eu.user_id}:${chave}:negocio`, usuario_id: eu.user_id, modo: "alterar", registro_id: registroId, setor: "vendas", tipo: "oportunidade", campos } }) });
    return null;
  } catch (e) {
    console.error("negocio ganho", e);
    return `o pedido foi criado, mas o negócio do funil não mudou para ganho (${e instanceof Error ? e.message : "erro"}): mude à mão no funil`;
  }
}

// Storage privado (bucket "anexos"): URLs assinadas de curta duracao, emitidas so pelo servidor.
async function storage(caminho: string, corpo: unknown) {
  const r = await fetch(`${URL_BASE}/storage/v1${caminho}`, { method: "POST", headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("storage", caminho, r.status, JSON.stringify(d).slice(0, 200)); throw new HttpError(502, "falha no armazenamento de arquivos"); }
  return d as Record<string, string>;
}
import { vigiarFluxo } from "../_shared/fluxo_vigia.ts";
import { rtPadrao } from "../_shared/caixa_dados.ts";
import { caixaPedido, completarReservas, dataReal, hojeSP, modoBaixa, rotearCompras } from "./compras.ts";
import { rotearContratos } from "./contratos.ts";
import { casasDoPedido, travarAceiteDoPedido } from "./entrega.ts";
import { chaveDeEstoque, itensPorChave } from "../_shared/itens_catalogo.ts";

const VER = ["direcao", "vendas", "operacoes", "financas"];
const COMERCIAL = ["direcao", "vendas", "financas"];
const OPERACAO = ["direcao", "operacoes"];
const FINANCEIRO = ["direcao", "financas"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ZID_RE = /^[0-9A-Za-z_-]{1,40}$/;
const MONEY_RE = /^\d{1,12}(\.\d{1,2})?$/;
const QTD_RE = /^-?\d{1,9}(\.\d{1,3})?$/;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;

function exigir(eu: Membro, papeis: string[]) {
  if (!papeis.includes(eu.papel)) throw new HttpError(403, "seu perfil não pode fazer esta operação do fluxo");
}
const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const num = (v: unknown) => Number(v ?? 0);

async function vigiar() {
  try { await vigiarFluxo(); } catch (e) { console.error("vigia do fluxo", e); }
}

const pct = (v: unknown) => (v === null || v === undefined ? "—" : `${String(v).replace(".", ",")}%`);
const reais = (v: unknown) => `R$ ${Number(v ?? 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;

/** Aprendizado (hipotese) na Biblioteca com a margem orcada x realizada do pedido. Uma vez por pedido. */
export async function registrarAprendizadoMargem(id: string, eu: Membro) {
  const [ja] = await servico(`/rest/v1/biblioteca_vinculos?para_externo=eq.pedido:${id}&relacao=eq.aprendizado_de&select=de_id,registro:biblioteca_registros!biblioteca_vinculos_de_id_fkey(codigo)&limit=1`);
  if (ja) return { codigo: ja.registro?.codigo, repetido: true };
  const [p] = await servico(`/rest/v1/pedidos?id=eq.${id}&select=numero,cliente_nome,estado`);
  if (!p) throw new HttpError(404, "pedido inexistente");
  const m = await servico("/rest/v1/rpc/pedido_margem", { method: "POST", body: JSON.stringify({ p_pedido: id }) });
  const c = m.custo_real;
  const desvio = m.desvio_pp === null ? "não calculado (custo real incompleto)" : `${Number(m.desvio_pp) > 0 ? "+" : ""}${String(m.desvio_pp).replace(".", ",")} p.p.`;
  const conteudo = [
    `Pedido ${p.numero} (${p.cliente_nome}), situação ${p.estado}. Margem BRUTA (preço − custo direto); não é a margem de contribuição oficial da Política V1.`,
    `Receita ${reais(m.receita)} · custo orçado ${m.custo_orcado === null ? "incompleto" : reais(m.custo_orcado)} (margem ${pct(m.margem_orcada_pct)}).`,
    `Custo real ${reais(c.total)}: materiais comprados ${reais(c.materiais_comprados)}, do estoque ${reais(c.materiais_estoque)}, outras despesas ${reais(c.outras_despesas)}, mão de obra ${reais(c.mao_de_obra)}.`,
    `Margem realizada ${pct(m.margem_realizada_pct)}; desvio ${desvio}.`,
    m.lacunas.length ? `Lacunas: ${m.lacunas.join("; ")}.` : "Custo real completo.",
    "Hipótese a validar: as causas do desvio (preço de compra, perdas, horas, frete) ainda não foram analisadas. Valide com a equipe antes de virar regra.",
  ].join("\n");
  const r = await servico("/rest/v1/rpc/bib_criar", { method: "POST", body: JSON.stringify({ p: {
    usuario: eu.user_id, tipo: "aprendizado", estado: "hipotese", titulo: `Margem realizada do pedido ${p.numero}: ${pct(m.margem_orcada_pct)} orçada × ${pct(m.margem_realizada_pct)} realizada`.slice(0, 200),
    conteudo, assuntos: ["margem", "custo", "pedido"], setores: ["financas", "operacoes"], resultado_observado: `desvio ${desvio}`,
    dados: { origem: "margem_realizada", pedido_id: id, margem: m },
    fontes: [{ tipo: "interna", natureza: m.completo ? "fato_verificado" : "inferencia", titulo: `Pedido ${p.numero}: compras, estoque, contas e horas registrados no VEOS`, data_fonte: hojeSP(), acessada: true }],
  } }) });
  await servico("/rest/v1/biblioteca_vinculos", { method: "POST", body: JSON.stringify({ de_id: r.id, para_externo: `pedido:${id}`, relacao: "aprendizado_de", criado_por: eu.user_id }) });
  return { codigo: r.codigo, id: r.id, repetido: false };
}

async function pedidoCompleto(id: string) {
  const [[pedido], itens, parcelas, notas, historico, anexos] = await Promise.all([
    servico(`/rest/v1/pedidos?id=eq.${id}&select=*`),
    servico(`/rest/v1/pedido_itens?pedido_id=eq.${id}&select=*&order=ordem`),
    servico(`/rest/v1/parcelas?pedido_id=eq.${id}&select=*&order=numero`),
    servico(`/rest/v1/notas_fiscais?pedido_id=eq.${id}&select=*&order=emitida_em`),
    servico(`/rest/v1/pedidos_historico?pedido_id=eq.${id}&select=acao,detalhe,em,usuario&order=id`).then(comQuem),
    servico(`/rest/v1/pedido_anexos?pedido_id=eq.${id}&select=id,nome,tipo,tamanho,enviado_em&order=enviado_em`),
  ]);
  if (!pedido) throw new HttpError(404, "pedido inexistente");
  const ids = [...new Set(itens.filter((i: { tipo: string; item_id: string | null }) => i.tipo === "produto" && i.item_id).map((i: { item_id: string }) => i.item_id))];
  const [saldos, reservas] = ids.length
    ? await Promise.all([
        // saldo do mundo do dono do pedido (o mesmo que reserva e entrega usam)
        servico(`/rest/v1/${viewSaldos((await idsTeste()).includes(pedido.criado_por))}?item_id=in.(${ids.map((x) => `"${x}"`).join(",")})&select=*`),
        servico(`/rest/v1/estoque_movimentos?pedido_id=eq.${id}&tipo=in.(reserva,liberacao)&select=item_id,tipo,quantidade`),
      ])
    : [[], []];
  const reservado = new Map<string, number>();
  for (const r of reservas) reservado.set(r.item_id, (reservado.get(r.item_id) ?? 0) + (r.tipo === "reserva" ? num(r.quantidade) : -num(r.quantidade)));
  const saldo = new Map(saldos.map((s: { item_id: string }) => [s.item_id, s]));
  const pid = pedido.projeto_zoho_id;
  const [caixa, compras, horas, projeto, tarefas, margem, aprendizado, casas] = await Promise.all([
    caixaPedido(id, pedido.valor_total),
    servico(`/rest/v1/compras?pedido_id=eq.${id}&select=id,numero,fornecedor_nome,estado,valor_total,previsao_entrega&order=criado_em`),
    servico(`/rest/v1/pedido_horas?pedido_id=eq.${id}&select=id,data,pessoa,horas,custo_hora,descricao,criado_em&order=data.desc,id.desc`),
    pid ? servico(`/rest/v1/zoho_registros?produto=eq.projects&modulo=eq.projects&zoho_id=eq.${encodeURIComponent(pid)}&select=zoho_id,nome,status:dados->status,pct:dados->>percent_complete,fim:dados->>end_date`) : [],
    servico("/rest/v1/rpc/pedido_margem", { method: "POST", body: JSON.stringify({ p_pedido: id }) }),
    servico(`/rest/v1/biblioteca_vinculos?para_externo=eq.pedido:${id}&relacao=eq.aprendizado_de&select=registro:biblioteca_registros!biblioteca_vinculos_de_id_fkey(id,codigo,estado)&limit=1`),
    pid ? servico(`/rest/v1/zoho_registros?produto=eq.projects&modulo=eq.tasks&excluido=is.false&or=(dados->project->>id.eq.${encodeURIComponent(pid)},dados->>projeto.eq.${encodeURIComponent(pid)})&select=zoho_id,nome,status:dados->status,pct:dados->>completion_percentage,concluida:dados->>is_completed,fim:dados->>end_date,lista:dados->tasklist->>name,horas:dados->log_hours&order=nome&limit=300`) : [],
    casasDoPedido(id),
  ]);
  return {
    pedido, parcelas, notas, historico, anexos, caixa, compras, horas, margem, aprendizado: aprendizado[0]?.registro ?? null, obra: pid ? { projeto: projeto[0] ?? null, tarefas } : null, casas,
    itens: itens.map((i: Record<string, any>) => ({ ...i, reservado_pedido: i.item_id ? reservado.get(i.item_id) ?? 0 : null, estoque: i.item_id ? saldo.get(i.item_id) ?? { fisico: 0, reservado: 0 } : null })),
  };
}

/** RT/comissao do pedido: o que veio no corpo ou o padrao do Formulario do CFO (RT em todos os pedidos). */
async function aplicarRt(id: string, corpo: Record<string, any>, usuario: string) {
  const pad = await rtPadrao();
  const pct = (v: unknown, d: number) => (v === undefined || v === null || v === "" ? d : Number(v));
  const rt = pct(corpo.rt_pct, pad.rt_pct), com = pct(corpo.comissao_pct, pad.comissao_pct);
  if (![rt, com].every((x) => Number.isFinite(x) && x >= 0 && x <= 50)) throw new HttpError(400, "RT/comissão entre 0% e 50%");
  await servico("/rest/v1/rpc/pedido_definir_rt", { method: "POST", body: JSON.stringify({ p: { usuario, pedido_id: id, rt_pct: rt, comissao_pct: com, rt_favorecido: texto(corpo.rt_favorecido, 200), comissao_favorecido: texto(corpo.comissao_favorecido, 200), rt_quando: ["assinatura", "parcelas", "fim"].includes(String(corpo.rt_quando)) ? corpo.rt_quando : pad.rt_quando } }) });
}

export async function rotearFluxo(req: Request, partes: string[], eu: Membro) {
  const [, a, b, c] = partes; // fluxo/:a/:b/:c
  const q = new URL(req.url).searchParams;
  const post = req.method === "POST";
  const corpo = post ? ((await lerCorpo(req)) ?? {}) : {};
  const chave = req.headers.get("Idempotency-Key") ?? "";
  if (post && !CHAVE_RE.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio (16-64 caracteres)");
  if (a === "contratos-suporte") return await rotearContratos(req, partes, eu, corpo, chave);
  if (a === "compras" || a === "contas-pagar" || a === "contas-receber" || a === "avulsos" || a === "caixa" || a === "fornecedores") return await rotearCompras(req, partes, eu, corpo, chave, vigiar);

  // ---------------------------------------------------------------- leitura
  if (!post && a === "resumo") {
    exigir(eu, VER);
    const hoje = hojeSP();
    const mes = hoje.slice(0, 7);
    // ultimo dia do mes (recebido no mes nao conta data de outro mes, nem futura digitada errada)
    const [ano_, mes_n] = mes.split("-").map(Number);
    const fimMes = new Date(Date.UTC(ano_, mes_n, 0)).toISOString().slice(0, 10);
    // robos de teste fora dos numeros reais: parcelas e notas pelo autor do pedido
    const doPedido = await filtroAutor(eu, "pedido.criado_por");
    const [pedidos, abertas, notasMes, recebidasMes, saldos, avulsas] = await Promise.all([
      servico(`/rest/v1/pedidos?select=estado,valor_total${await filtroAutor(eu)}&limit=10000`),
      servico(`/rest/v1/parcelas?estado=eq.aberta&select=vencimento,valor,pedido:pedidos!inner(estado,criado_por)${doPedido}&limit=10000`),
      servico(`/rest/v1/notas_fiscais?emitida_em=gte.${mes}-01&emitida_em=lte.${fimMes}&select=valor,pedido:pedidos!inner(criado_por)${doPedido}&limit=10000`),
      servico(`/rest/v1/parcelas?estado=eq.recebida&recebido_em=gte.${mes}-01&recebido_em=lte.${fimMes}&select=valor_recebido,pedido:pedidos!inner(criado_por)${doPedido}&limit=10000`),
      servico(`/rest/v1/${viewSaldos(ehTeste(eu))}?select=fisico,reservado,custo_medio&limit=10000`),
      // receitas avulsas (sem pedido): a receber e recebidas no mes
      servico(`/rest/v1/contas_receber?or=(estado.eq.aberta,and(estado.eq.recebida,recebido_em.gte.${mes}-01,recebido_em.lte.${fimMes}))${await filtroAutor(eu)}&select=estado,vencimento,valor,valor_recebido&limit=10000`),
    ]);
    const porEstado: Record<string, { quantidade: number; valor: number }> = {};
    for (const p of pedidos) { const e = (porEstado[p.estado] ??= { quantidade: 0, valor: 0 }); e.quantidade++; e.valor += num(p.valor_total); }
    const doAvulso = (est: string) => avulsas.filter((x: { estado: string }) => x.estado === est);
    const validas = [...abertas.filter((x: { pedido: { estado: string } | null }) => x.pedido && x.pedido.estado !== "cancelado"), ...doAvulso("aberta")];
    const previsao: Record<string, number> = {};
    for (const x of validas) previsao[x.vencimento.slice(0, 7)] = (previsao[x.vencimento.slice(0, 7)] ?? 0) + num(x.valor);
    return {
      pedidos: porEstado,
      a_receber: validas.reduce((s: number, x: { valor: string }) => s + num(x.valor), 0).toFixed(2),
      vencido: validas.filter((x: { vencimento: string }) => x.vencimento < hoje).reduce((s: number, x: { valor: string }) => s + num(x.valor), 0).toFixed(2),
      faturado_mes: notasMes.reduce((s: number, x: { valor: string }) => s + num(x.valor), 0).toFixed(2),
      recebido_mes: [...recebidasMes, ...doAvulso("recebida")].reduce((s: number, x: { valor_recebido: string }) => s + num(x.valor_recebido), 0).toFixed(2),
      estoque_valor: saldos.reduce((s: number, x: { fisico: string; custo_medio: string | null }) => s + num(x.fisico) * num(x.custo_medio), 0).toFixed(2),
      previsao: Object.entries(previsao).sort().map(([mes_, valor]) => ({ mes: mes_, valor: valor.toFixed(2) })),
      mes,
    };
  }
  if (!post && a === "orcamentos-aceitos") {
    exigir(eu, COMERCIAL);
    const [orcs, usados] = await Promise.all([
      servico("/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false&dados->>status=eq.accepted&select=zoho_id,nome,data:dados->>date,cliente:dados->>customer_name,total:dados->>total&order=modificado_em.desc.nullslast&limit=300"),
      servico("/rest/v1/pedidos?orcamento_zoho_id=not.is.null&estado=neq.cancelado&select=orcamento_zoho_id&limit=5000"),
    ]);
    const u = new Set(usados.map((x: { orcamento_zoho_id: string }) => x.orcamento_zoho_id));
    return { orcamentos: orcs.filter((o: { zoho_id: string }) => !u.has(o.zoho_id)) };
  }
  if (!post && a === "pedidos" && !b) {
    exigir(eu, VER);
    const est = q.get("estado");
    const filtro = est && /^[a-z]{3,12}$/.test(est) ? `&estado=eq.${est}` : "";
    return { pedidos: await servico(`/rest/v1/pedidos?select=id,numero,cliente_nome,orcamento_numero,estado,valor_total,custo_total,criado_em,atualizado_em${filtro}${await filtroAutor(eu)}&order=criado_em.desc&limit=300`) };
  }
  if (!post && a === "rt-padrao") return await rtPadrao();
  if (!post && a === "pedidos" && b) {
    exigir(eu, VER);
    if (!UUID_RE.test(b)) throw new HttpError(400, "pedido inválido");
    // pedido do outro mundo (robo x real) nao aparece
    const [dono] = await servico(`/rest/v1/pedidos?id=eq.${b}&select=criado_por`);
    if (!dono || !(await visivel(eu, dono.criado_por))) throw new HttpError(404, "pedido inexistente");
    const completo = await pedidoCompleto(b);
    await registrarAcesso(eu.user_id, `pedido:${b}`);
    return completo;
  }
  if (!post && a === "projetos") {
    exigir(eu, VER);
    return { projetos: await servico("/rest/v1/zoho_registros?produto=eq.projects&modulo=eq.projects&excluido=is.false&select=zoho_id,nome,status:dados->status->>name,arquivado:dados->>arquivado&order=nome&limit=500") };
  }
  if (!post && a === "parcelas") {
    exigir(eu, VER);
    const est = ["aberta", "recebida", "cancelada"].includes(q.get("estado") ?? "") ? q.get("estado") : "aberta";
    const ordem = est === "recebida" ? "recebido_em.desc" : "vencimento";
    const parcelas = await servico(`/rest/v1/parcelas?estado=eq.${est}&select=id,numero,descricao,vencimento,valor,estado,recebido_em,valor_recebido,pedido:pedidos!inner(id,numero,cliente_nome,estado,criado_por)${await filtroAutor(eu, "pedido.criado_por")}&order=${ordem}&limit=500`);
    return { parcelas: parcelas.map((p: Record<string, any>) => { const { criado_por: _c, ...pedido } = p.pedido ?? {}; return { ...p, pedido }; }) };
  }
  if (!post && a === "estoque" && !b) {
    exigir(eu, VER);
    const pagina = Math.max(1, Math.min(200, Number(q.get("pagina") ?? 1) || 1));
    const busca = (q.get("busca") ?? "").replace(/[%*,()."]/g, " ").trim().slice(0, 60);
    // catalogo do VEOS (produtos fisicos): a chave de estoque e o item do Zoho ligado ou o codigo do VEOS (PRD-xxxx).
    // Busca sem acento e por palavra (nome, marca, modelo, codigo, categoria) na coluna busca_norm (migracao 20261223001100);
    // enquanto a coluna nao existir no banco, cai no filtro antigo (com marca).
    const base = `/rest/v1/produtos?tipo=eq.produto&situacao=in.(ativo,revisar)`;
    const resto = `&select=codigo,nome,marca,modelo,unidade,custo_ultimo,preco_venda,zoho_item_id&order=nome&limit=50&offset=${(pagina - 1) * 50}`;
    const palavras = semAcento(busca).split(/\s+/).filter(Boolean).slice(0, 6);
    const antigo = busca ? `&or=(${["nome", "codigo", "modelo", "marca"].map((c) => `${c}.ilike.*${encodeURIComponent(busca)}*`).join(",")})` : "";
    // produto cadastrado por robo de teste nao aparece para quem usa de verdade
    const idsR = ehTeste(eu) ? [] : await idsTeste();
    const semRobo = idsR.length ? `or(criado_por.is.null,criado_por.not.in.(${idsR.join(",")}))` : "";
    const soReal = semRobo ? `&and=(${semRobo})` : "";
    const prods = !palavras.length ? await servico(base + soReal + resto)
      : await servico(`${base}&and=(${[...palavras.map((w) => `busca_norm.ilike.*${encodeURIComponent(w)}*`), ...(semRobo ? [semRobo] : [])].join(",")})${resto}`).catch(() => servico(base + antigo + soReal + resto));
    const itens = prods.map((p: Record<string, any>) => ({ zoho_id: chaveDeEstoque(p), codigo: p.codigo, nome: p.nome, marca: p.marca ?? null, sku: p.modelo, unidade: p.unidade, compra: p.custo_ultimo, venda: p.preco_venda }));
    const ids = itens.map((i: { zoho_id: string }) => i.zoho_id);
    const saldos = ids.length ? await servico(`/rest/v1/${viewSaldos(ehTeste(eu))}?item_id=in.(${ids.map((x: string) => `"${x}"`).join(",")})&select=*`) : [];
    const s = new Map(saldos.map((x: { item_id: string }) => [x.item_id, x]));
    return { pagina, itens: itens.map((i: Record<string, any>) => ({ ...i, saldo: s.get(i.zoho_id) ?? null })) };
  }
  if (!post && a === "estoque" && b === "modelo") {
    // modelo da planilha do inventario inicial (a tela gera o CSV): todos os produtos fisicos do catalogo com o codigo PRD
    exigir(eu, OPERACAO);
    const idsR = ehTeste(eu) ? [] : await idsTeste();
    const soReal = idsR.length ? `&or=(criado_por.is.null,criado_por.not.in.(${idsR.join(",")}))` : "";
    const prods = await servico(`/rest/v1/produtos?tipo=eq.produto&situacao=in.(ativo,revisar)${soReal}&select=codigo,nome,marca,modelo,custo_ultimo&order=codigo&limit=5000`);
    return { itens: prods.map((p: Record<string, any>) => ({ codigo: p.codigo, nome: p.nome, marca: p.marca ?? null, modelo: p.modelo ?? null, custo: p.custo_ultimo ?? null })) };
  }
  if (!post && a === "estoque" && b) {
    exigir(eu, VER);
    if (!ZID_RE.test(b)) throw new HttpError(400, "item inválido");
    const item = (await itensPorChave([b])).get(b);
    if (!item) throw new HttpError(404, "item não encontrado no catálogo");
    // ficha pelo codigo PRD de um produto ligado ao Zoho: movimentos e saldo pela chave canonica (a que pedidos e compras usam)
    const k = encodeURIComponent(item.chave);
    const [movimentos, [saldo]] = await Promise.all([
      servico(`/rest/v1/estoque_movimentos?item_id=eq.${k}${await movimentosDoMundo(eu)}&select=id,tipo,quantidade,custo_unit,observacao,criado_em,pedido:pedidos(numero)&order=id.desc&limit=200`),
      servico(`/rest/v1/${viewSaldos(ehTeste(eu))}?item_id=eq.${k}&select=*`),
    ]);
    return { item: { id: item.chave, codigo: item.codigo, nome: item.nome, sku: item.sku, unidade: item.unidade, compra: item.compra, venda: item.venda }, saldo: saldo ?? null, movimentos };
  }

  // ---------------------------------------------------------------- escrita
  if (post && a === "pedidos" && !b && corpo.orcamento_veos_id) {
    // Cliente aceitou o orcamento proprio do VEOS: o pedido nasce com os itens e o preco do orcamento,
    // e o orcamento passa a "aceito" ligado ao pedido (historico nos dois).
    exigir(eu, COMERCIAL);
    const oid = String(corpo.orcamento_veos_id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(oid)) throw new HttpError(400, "orçamento inválido");
    const [[o], linhas] = await Promise.all([
      servico(`/rest/v1/comercial_orcamentos?id=eq.${oid}&select=*`),
      servico(`/rest/v1/comercial_orcamento_itens?orcamento_id=eq.${oid}&select=*&order=ordem`),
    ]);
    if (!o || !(await visivel(eu, o.criado_por))) throw new HttpError(404, "orçamento inexistente");
    if (o.estado === "aceito" && o.pedido_id) return { id: o.pedido_id, repetido: true };
    if (!["rascunho", "enviado", "expirado"].includes(o.estado)) throw new HttpError(400, `orçamento ${o.estado} não vira pedido`);
    await exigirAlcada(eu, o, "gerar o pedido");
    // orcamento antigo com produto do catalogo e sem item_id: a chave de estoque vem do produto (para reservar e baixar)
    const semChave = [...new Set(linhas.filter((l: Record<string, any>) => !l.item_id && l.produto_id).map((l: Record<string, any>) => l.produto_id))];
    if (semChave.length) {
      const prods = await servico(`/rest/v1/produtos?id=in.(${semChave.join(",")})&select=id,codigo,zoho_item_id`);
      const chaveDe = new Map(prods.map((p: { id: string; codigo: string; zoho_item_id: string | null }) => [p.id, chaveDeEstoque(p)]));
      for (const l of linhas) if (!l.item_id && l.produto_id) l.item_id = chaveDe.get(l.produto_id) ?? null;
    }
    const r = await servico("/rest/v1/rpc/pedido_criar", { method: "POST", body: JSON.stringify({ p: {
      chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, orcamento_zoho_id: null, orcamento_numero: o.numero, cliente_zoho_id: o.cliente_zoho_id,
      cliente_nome: o.cliente_nome, valor_total: num(o.valor_total).toFixed(2), condicao: texto(corpo.condicao, 300) ?? o.condicao,
      observacao: [texto(corpo.observacao, 1500), `Orçamento ${o.numero} v${o.versao} aceito pelo cliente.`, o.prazo_execucao ? `Prazo: ${o.prazo_execucao}` : null].filter(Boolean).join(" | "),
      itens: linhas.filter((l: Record<string, any>) => Number(l.quantidade) > 0).map((l: Record<string, any>) => ({ item_id: l.item_id ?? null, nome: String(l.nome).slice(0, 300), tipo: l.tipo, quantidade: String(l.quantidade), preco_unit: num(l.preco_unit).toFixed(2), custo_unit: l.custo_unit === null ? null : String(l.custo_unit) })),
    } }) });
    await servico("/rest/v1/rpc/orcamento_veos_situacao", { method: "POST", body: JSON.stringify({ p: { id: oid, estado: "aceito", pedido_id: r.id, usuario: eu.user_id } }) });
    if (!r.repetido) await aplicarRt(r.id, corpo, eu.user_id);
    const aviso = o.registro_id ? await ganharNegocio(o.registro_id, num(o.valor_total).toFixed(2), eu, chave) : null;
    await vigiar();
    return aviso ? { ...r, aviso_negocio: aviso } : r;
  }
  if (post && a === "pedidos" && !b && corpo.negociacao) {
    // Fechar negociacao: o pedido nasce com o preco negociado e os custos da Negociacao ao Vivo.
    exigir(eu, COMERCIAL);
    const n = corpo.negociacao as Record<string, any>;
    const cliente = texto(n.cliente, 200);
    if (!cliente) throw new HttpError(400, "informe o cliente");
    if (!MONEY_RE.test(String(n.valor_total)) || num(n.valor_total) <= 0) throw new HttpError(400, "preço negociado inválido");
    const itens = (Array.isArray(n.itens) ? n.itens : []).map((i: Record<string, any>, k: number) => {
      if (!["produto", "servico"].includes(i.tipo)) throw new HttpError(400, `item ${k + 1}: tipo inválido`);
      if (!QTD_RE.test(String(i.quantidade)) || num(i.quantidade) <= 0) throw new HttpError(400, `item ${k + 1}: quantidade inválida`);
      if (!MONEY_RE.test(String(i.preco_unit ?? "0"))) throw new HttpError(400, `item ${k + 1}: preço inválido`);
      if (i.custo_unit !== null && i.custo_unit !== undefined && !/^\d{1,12}(\.\d{1,4})?$/.test(String(i.custo_unit))) throw new HttpError(400, `item ${k + 1}: custo inválido`);
      if (i.item_id && !ZID_RE.test(String(i.item_id))) throw new HttpError(400, `item ${k + 1}: item inválido`);
      return { item_id: i.item_id ?? null, nome: String(i.nome ?? "Item").slice(0, 300), tipo: i.tipo, quantidade: String(i.quantidade), preco_unit: String(i.preco_unit ?? "0"), custo_unit: i.custo_unit ?? null };
    });
    if (!itens.length || itens.length > 300) throw new HttpError(400, "o pedido precisa de 1 a 300 itens");
    const oid = texto(n.orcamento_zoho_id, 40);
    if (oid && !ZID_RE.test(oid)) throw new HttpError(400, "orçamento inválido");
    // preco de tabela da negociacao (as linhas lancadas a mao vem sem preco): o desconto e tabela - negociado
    const tabelaBruta = n.tabela ?? n.resumo?.tabela ?? null;
    if (tabelaBruta !== null && tabelaBruta !== "" && !MONEY_RE.test(String(tabelaBruta))) throw new HttpError(400, "preço de tabela inválido");
    const somaItens = Math.round(itens.reduce((t: number, i: Record<string, any>) => t + num(i.quantidade) * num(i.preco_unit), 0) * 100) / 100;
    const tabelaInf = tabelaBruta !== null && tabelaBruta !== "" ? num(tabelaBruta) : null;
    if (tabelaInf !== null && tabelaInf + 0.005 < num(n.valor_total)) throw new HttpError(400, "o preço de tabela não pode ser menor que o preço negociado");
    if (tabelaInf === null && somaItens + 0.005 < num(n.valor_total)) throw new HttpError(400, "informe o preço de tabela (os itens sem preço não mostram o desconto concedido)");
    const tabela = Math.max(somaItens, tabelaInf ?? 0);
    // alcada da Politica V1 conferida aqui (nao no "resumo" que a tela manda): fora da alcada comercial, so a direcao fecha
    if (eu.papel !== "direcao") {
      // custo conferido com o catalogo (o custo digitado na negociacao nao vale sozinho)
      // canal: sem canal conta o mais caro; RT, comissao e custos adicionais em % informados nunca baixam o % sobre o preco
      const params = await parametrosPolitica(texto(n.canal, 120), { rt_pct: n.rt_pct ?? null, comissao_pct: n.comissao_pct ?? null, extras_pct: n.extras_pct ?? null });
      const conf = await alcadaConferida(itens, num(n.valor_total), params, { tabela });
      if (conf.precisa_direcao) throw new HttpError(403, `Pela Política V1 este fechamento precisa da direção (alçada: ${String(conf.alcada).toLowerCase()}). Salve como orçamento do VEOS e peça a aprovação na ficha, ou peça a um diretor para fechar.`);
    }
    const resumo = n.resumo && typeof n.resumo === "object" ? JSON.stringify(n.resumo).slice(0, 1500) : "";
    const r = await servico("/rest/v1/rpc/pedido_criar", { method: "POST", body: JSON.stringify({ p: {
      chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, orcamento_zoho_id: oid, orcamento_numero: texto(n.orcamento_numero, 40), cliente_zoho_id: texto(n.cliente_zoho_id, 40),
      cliente_nome: cliente, valor_total: num(n.valor_total).toFixed(2), condicao: texto(n.condicao, 300),
      observacao: [texto(n.observacao, 1500), resumo ? `Negociação ao Vivo: ${resumo}` : null].filter(Boolean).join(" | "), itens,
    } }) });
    if (!r.repetido) await aplicarRt(r.id, n, eu.user_id);
    await vigiar();
    return r;
  }
  if (post && a === "pedidos" && !b) {
    exigir(eu, COMERCIAL);
    const oid = texto(corpo.orcamento_zoho_id, 40);
    if (!oid || !ZID_RE.test(oid)) throw new HttpError(400, "escolha o orçamento aceito");
    const [orc] = await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&zoho_id=eq.${oid}&select=dados,detalhe_em`);
    if (!orc) throw new HttpError(404, "orçamento não encontrado no espelho do Zoho");
    if (!orc.detalhe_em) throw new HttpError(409, "a ficha completa deste orçamento ainda não foi copiada do Zoho; tente em alguns minutos");
    const e = orc.dados;
    if (e.status !== "accepted") throw new HttpError(400, "só orçamentos aceitos viram pedido");
    const linhas = (e.line_items ?? []) as Record<string, any>[];
    if (!linhas.length) throw new HttpError(400, "orçamento sem itens");
    const ids = [...new Set(linhas.map((l) => l.item_id).filter(Boolean))] as string[];
    const cad = ids.length ? await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&zoho_id=in.(${ids.map((x) => `"${x}"`).join(",")})&select=zoho_id,tipo:dados->>product_type,compra:dados->>purchase_rate`) : [];
    const porId = new Map(cad.map((x: { zoho_id: string }) => [x.zoho_id, x]));
    const itens = linhas.map((l) => {
      const c = l.item_id ? porId.get(l.item_id) as { tipo: string; compra: string } | undefined : undefined;
      const tipo = (l.product_type ?? c?.tipo) === "service" ? "servico" : "produto";
      const compra = c && num(c.compra) > 0 ? num(c.compra).toFixed(2) : null;
      return { item_id: l.item_id ?? null, nome: String(l.name || l.description || "Item").slice(0, 300), tipo, quantidade: num(l.quantity || 1), preco_unit: num(l.rate).toFixed(2), custo_unit: compra };
    });
    const r = await servico("/rest/v1/rpc/pedido_criar", { method: "POST", body: JSON.stringify({ p: {
      chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, orcamento_zoho_id: oid, orcamento_numero: e.estimate_number, cliente_zoho_id: e.customer_id,
      cliente_nome: e.customer_name || "Cliente", valor_total: num(e.total).toFixed(2), condicao: texto(corpo.condicao, 300), observacao: texto(corpo.observacao, 2000), itens,
    } }) });
    if (!r.repetido) await aplicarRt(r.id, corpo, eu.user_id);
    await vigiar();
    return r;
  }
  if (post && a === "pedidos" && b && c === "anexos") {
    exigir(eu, VER);
    if (!UUID_RE.test(b)) throw new HttpError(400, "pedido inválido");
    // pedido do outro mundo (robo x real) nao existe para quem anexa (conferido antes de qualquer outra validacao)
    const [ped] = await servico(`/rest/v1/pedidos?id=eq.${b}&select=id,criado_por`);
    if (!ped || !(await visivel(eu, ped.criado_por))) throw new HttpError(404, "pedido inexistente");
    const tipo = ["orcamento", "proposta", "contrato", "aceite", "outro"].includes(String(corpo.tipo)) ? String(corpo.tipo) : "outro";
    const nome = texto(corpo.nome, 200);
    const tamanho = num(corpo.tamanho);
    if (!nome || !/\.pdf$/i.test(nome)) throw new HttpError(400, "envie um arquivo PDF");
    if (!(tamanho > 0 && tamanho <= 16 * 1024 * 1024)) throw new HttpError(400, "o PDF deve ter até 16 MB");
    if (corpo.confirmar === true) {
      // depois do envio: confere que o arquivo existe e registra
      const caminho = String(corpo.caminho ?? "");
      if (!new RegExp(`^${b}/[0-9a-f-]{36}\\.pdf$`).test(caminho)) throw new HttpError(400, "caminho inválido");
      const info = await fetch(`${URL_BASE}/storage/v1/object/info/anexos/${caminho}`, { headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` } });
      if (!info.ok) throw new HttpError(409, "o arquivo não chegou ao armazenamento; envie de novo");
      await servico("/rest/v1/pedido_anexos", { method: "POST", body: JSON.stringify({ pedido_id: b, caminho, nome, tipo, tamanho, enviado_por: eu.user_id }) });
      await servico("/rest/v1/pedidos_historico", { method: "POST", body: JSON.stringify({ pedido_id: b, acao: "anexo", detalhe: { nome, tipo }, usuario: eu.user_id }) });
      return { ok: true };
    }
    const caminho = `${b}/${crypto.randomUUID()}.pdf`;
    const s = await storage(`/object/upload/sign/anexos/${caminho}`, {});
    return { caminho, url: `${URL_BASE}/storage/v1${s.url}` };
  }
  if (post && a === "anexos" && b && c === "link") {
    exigir(eu, VER);
    if (!UUID_RE.test(b)) throw new HttpError(400, "anexo inválido");
    const [x] = await servico(`/rest/v1/pedido_anexos?id=eq.${b}&select=caminho,nome,pedido:pedidos(criado_por)`);
    // anexo de pedido do outro mundo (robo x real) nao abre
    if (!x || !x.pedido || !(await visivel(eu, x.pedido.criado_por))) throw new HttpError(404, "anexo inexistente");
    const s = await storage(`/object/sign/anexos/${x.caminho}`, { expiresIn: 300 });
    return { url: `${URL_BASE}/storage/v1${s.signedURL}`, nome: x.nome };
  }
  if (post && a === "pedidos" && b) {
    if (!UUID_RE.test(b)) throw new HttpError(400, "pedido inválido");
    const [donoP] = await servico(`/rest/v1/pedidos?id=eq.${b}&select=criado_por,aceite_em`);
    if (!donoP || !(await visivel(eu, donoP.criado_por))) throw new HttpError(404, "pedido inexistente");
    let r: unknown;
    if (c === "rt") {
      exigir(eu, [...COMERCIAL, "financas"]);
      await aplicarRt(b, corpo, eu.user_id);
      r = { ok: true };
    } else if (c === "parcelas") {
      exigir(eu, COMERCIAL);
      const lista = Array.isArray(corpo.parcelas) ? corpo.parcelas : [];
      if (!lista.length || lista.length > 60) throw new HttpError(400, "informe de 1 a 60 parcelas");
      const parcelas = lista.map((x: Record<string, unknown>, i: number) => {
        if (!dataReal(String(x.vencimento))) throw new HttpError(400, `parcela ${i + 1}: vencimento inválido`);
        if (!MONEY_RE.test(String(x.valor)) || num(x.valor) <= 0) throw new HttpError(400, `parcela ${i + 1}: valor inválido`);
        return { vencimento: x.vencimento, valor: x.valor, descricao: texto(x.descricao, 120) };
      });
      r = await servico("/rest/v1/rpc/pedido_parcelas", { method: "POST", body: JSON.stringify({ p_pedido: b, p_parcelas: parcelas, p_usuario: eu.user_id }) });
    } else if (c === "confirmar" || c === "reservar") {
      exigir(eu, c === "confirmar" ? COMERCIAL : [...OPERACAO, "vendas"]);
      r = await servico(`/rest/v1/rpc/pedido_${c}`, { method: "POST", body: JSON.stringify({ p_pedido: b, p_usuario: eu.user_id }) });
    } else if (c === "projeto") {
      exigir(eu, OPERACAO);
      const proj = texto(corpo.projeto_zoho_id, 40);
      if (proj && !ZID_RE.test(proj)) throw new HttpError(400, "projeto inválido");
      r = await servico("/rest/v1/rpc/pedido_vincular_projeto", { method: "POST", body: JSON.stringify({ p_pedido: b, p_projeto: proj, p_usuario: eu.user_id }) });
    } else if (c === "horas") {
      exigir(eu, OPERACAO);
      if (!dataReal(String(corpo.data))) throw new HttpError(400, "data inválida");
      if (!/^-?\d{1,2}(\.\d{1,2})?$/.test(String(corpo.horas)) || num(corpo.horas) === 0 || Math.abs(num(corpo.horas)) > 24) throw new HttpError(400, "horas inválidas (até 24 por lançamento)");
      if (corpo.custo_hora !== undefined && corpo.custo_hora !== null && corpo.custo_hora !== "" && !MONEY_RE.test(String(corpo.custo_hora))) throw new HttpError(400, "custo/hora inválido");
      const pessoa = texto(corpo.pessoa, 120);
      if (!pessoa) throw new HttpError(400, "informe quem trabalhou");
      const descricao = texto(corpo.descricao, 300);
      if (num(corpo.horas) < 0 && !descricao) throw new HttpError(400, "correção (horas negativas) exige descrição");
      r = await servico("/rest/v1/rpc/pedido_lancar_horas", { method: "POST", body: JSON.stringify({ p: { chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, pedido_id: b, data: corpo.data, pessoa, horas: corpo.horas, custo_hora: corpo.custo_hora || null, descricao } }) });
    } else if (c === "aprendizado") {
      exigir(eu, FINANCEIRO);
      return await registrarAprendizadoMargem(b, eu);
    } else if (c === "aceite") {
      exigir(eu, OPERACAO);
      if (!dataReal(String(corpo.data))) throw new HttpError(400, "data do aceite inválida");
      if (corpo.garantia_ate && !dataReal(String(corpo.garantia_ate))) throw new HttpError(400, "data de fim da garantia inválida");
      if (!donoP.aceite_em) await travarAceiteDoPedido(b); // sem o backup da casa a entrega nao finaliza (corrigir um aceite ja dado, pode)
      r = await servico("/rest/v1/rpc/pedido_aceite", { method: "POST", body: JSON.stringify({ p_pedido: b, p_data: corpo.data, p_garantia_ate: corpo.garantia_ate || null, p_usuario: eu.user_id }) });
    } else if (c === "entregar") {
      exigir(eu, OPERACAO);
      r = await servico("/rest/v1/rpc/pedido_entregar", { method: "POST", body: JSON.stringify({ p_pedido: b, p_usuario: eu.user_id }) });
    } else if (c === "cancelar") {
      exigir(eu, ["direcao"]);
      const motivo = texto(corpo.motivo, 500);
      if (!motivo) throw new HttpError(400, "informe o motivo do cancelamento");
      r = await servico("/rest/v1/rpc/pedido_cancelar", { method: "POST", body: JSON.stringify({ p_pedido: b, p_usuario: eu.user_id, p_motivo: motivo }) });
    } else if (c === "faturar") {
      exigir(eu, FINANCEIRO);
      if (!["NF-e", "NFS-e"].includes(String(corpo.tipo))) throw new HttpError(400, "tipo de nota: NF-e ou NFS-e");
      if (!/^[0-9A-Za-z./-]{1,30}$/.test(String(corpo.numero ?? ""))) throw new HttpError(400, "número da nota inválido");
      if (!dataReal(String(corpo.emitida_em))) throw new HttpError(400, "data de emissão inválida");
      if (!MONEY_RE.test(String(corpo.valor)) || num(corpo.valor) <= 0) throw new HttpError(400, "valor da nota inválido");
      const chaveAcesso = texto(corpo.chave_acesso, 60)?.replace(/\D/g, "") ?? null;
      if (chaveAcesso && chaveAcesso.length !== 44) throw new HttpError(400, "chave de acesso deve ter 44 dígitos");
      r = await servico("/rest/v1/rpc/pedido_faturar", { method: "POST", body: JSON.stringify({ p: {
        pedido_id: b, tipo: corpo.tipo, numero: corpo.numero, serie: texto(corpo.serie, 10) ?? "", emitida_em: corpo.emitida_em, valor: corpo.valor,
        chave_acesso: chaveAcesso, observacao: texto(corpo.observacao, 500), usuario: eu.user_id } }) });
    } else throw new HttpError(404, "ação inexistente");
    await vigiar();
    return { resultado: r, ...(await pedidoCompleto(b)) };
  }
  if (post && a === "parcelas" && b && (c === "receber" || c === "estorno")) {
    exigir(eu, FINANCEIRO);
    if (!UUID_RE.test(b)) throw new HttpError(400, "parcela inválida");
    // parcela de pedido do outro mundo (robo x real) nao existe para quem pede
    const [dono] = await servico(`/rest/v1/parcelas?id=eq.${b}&select=pedido:pedidos(criado_por)`);
    if (!dono?.pedido || !(await visivel(eu, dono.pedido.criado_por))) throw new HttpError(404, "parcela inexistente");
    if (c === "estorno") {
      // estorno do recebimento (digitado errado, cheque devolvido...): reabre a parcela, desfaz a conciliacao e fica no historico
      const motivo = texto(corpo.motivo, 500);
      if (!motivo) throw new HttpError(400, "informe o motivo do estorno");
      const r = await servico("/rest/v1/rpc/parcela_estornar", { method: "POST", body: JSON.stringify({ p_parcela: b, p_usuario: eu.user_id, p_motivo: motivo }) });
      await vigiar();
      return r;
    }
    if (!dataReal(String(corpo.data))) throw new HttpError(400, "data do recebimento inválida");
    if (String(corpo.data) > hojeSP()) throw new HttpError(400, "a data do recebimento não pode ser no futuro");
    if (!MONEY_RE.test(String(corpo.valor)) || num(corpo.valor) <= 0) throw new HttpError(400, "valor recebido inválido");
    const r = await servico("/rest/v1/rpc/parcela_receber", { method: "POST", body: JSON.stringify({ p_parcela: b, p_data: corpo.data, p_valor: corpo.valor, p_usuario: eu.user_id, ...modoBaixa(corpo) }) });
    await vigiar();
    // ultima parcela concluiu o pedido: margem orcada x realizada vira aprendizado (hipotese) na Biblioteca
    const [x] = await servico(`/rest/v1/parcelas?id=eq.${b}&select=pedido:pedidos(id,estado)`);
    if (x?.pedido?.estado === "concluido") {
      try { return { ...r, aprendizado: await registrarAprendizadoMargem(x.pedido.id, eu) }; } catch (e) { console.error("aprendizado da margem", e); }
    }
    return r;
  }
  if (post && a === "estoque" && b === "lote") {
    // Inventario inicial em lote: cada linha vira um AJUSTE positivo com o motivo (e o custo, que entra no custo medio).
    // Idempotente: a mesma Idempotency-Key nao duplica nenhuma linha (chave por linha).
    exigir(eu, OPERACAO);
    const lista = Array.isArray(corpo.linhas) ? corpo.linhas as Record<string, unknown>[] : [];
    if (!lista.length || lista.length > 500) throw new HttpError(400, "informe de 1 a 500 linhas (código; quantidade; custo)");
    const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
    const motivo = texto(corpo.motivo, 200) ?? `Inventário inicial ${hoje.slice(5, 7)}/${hoje.slice(0, 4)}`;
    const linhas = lista.map((x, i) => {
      const bruto = texto(x.item_id, 40) ?? texto(x.codigo, 40);
      // codigo do VEOS digitado em minusculas na planilha (prd-0001) vale como PRD-0001
      const ref = bruto && /^[a-z]{2,5}-/i.test(bruto) ? bruto.toUpperCase() : bruto;
      if (!ref || !ZID_RE.test(ref)) throw new HttpError(400, `linha ${i + 1}: código inválido`);
      const quantidade = String(x.quantidade ?? "").trim();
      // "1.500" e milhar no padrao brasileiro: ambiguo (1500 ou 1,5?) numa planilha de inventario; pede o numero sem ponto
      if (/^\d{1,3}(\.\d{3})+$/.test(quantidade)) throw new HttpError(400, `linha ${i + 1} (${ref}): quantidade "${quantidade}" ambígua; envie 1500 (mil e quinhentos) ou 1.5 (um e meio)`);
      if (!QTD_RE.test(quantidade) || num(quantidade) <= 0) throw new HttpError(400, `linha ${i + 1} (${ref}): quantidade inválida (positiva, até 3 casas)`);
      const custo = x.custo === undefined || x.custo === null || String(x.custo).trim() === "" ? null : String(x.custo).trim();
      if (custo !== null && !MONEY_RE.test(custo)) throw new HttpError(400, `linha ${i + 1} (${ref}): custo inválido (use 123.45)`);
      return { ref, quantidade, custo };
    });
    // codigo do VEOS (PRD-xxxx) -> chave de estoque do produto (item do Zoho ligado ou o proprio codigo); o resto e id do item
    const refs = [...new Set(linhas.map((l) => l.ref))];
    const prods = await servico(`/rest/v1/produtos?codigo=in.(${refs.map((x) => `"${x}"`).join(",")})&situacao=neq.excluido&select=codigo,zoho_item_id,criado_por`);
    // produto cadastrado por robo de teste nao entra no inventario real (a mesma regra de GET /produtos)
    const robos = ehTeste(eu) ? [] : await idsTeste();
    const deRobo = new Set(prods.filter((p: { criado_por: string | null }) => p.criado_por && robos.includes(p.criado_por)).map((p: { codigo: string }) => p.codigo));
    const porCodigo = new Map(prods.filter((p: { codigo: string }) => !deRobo.has(p.codigo)).map((p: { codigo: string; zoho_item_id: string | null }) => [p.codigo, chaveDeEstoque(p)]));
    const chaves = linhas.map((l) => String(porCodigo.get(l.ref) ?? l.ref));
    const existentes = await itensPorChave(chaves);
    const faltam = linhas.filter((l, i) => deRobo.has(l.ref) || !existentes.has(chaves[i])).map((l) => l.ref);
    if (faltam.length) throw new HttpError(400, `não estão no catálogo: ${[...new Set(faltam)].slice(0, 20).join(", ")}${faltam.length > 20 ? "…" : ""}`);
    const movimentos = linhas.map((l, i) => ({ item_id: chaves[i], tipo: "ajuste", quantidade: l.quantidade, custo_unit: l.custo, observacao: motivo, usuario: eu.user_id, chave: `${eu.user_id}:${chave}:${i}` }));
    await servico("/rest/v1/estoque_movimentos?on_conflict=chave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify(movimentos) });
    // entrada de saldo completa sozinha as reservas dos pedidos confirmados (do mesmo mundo: robo x real) que esperavam estes itens
    const lancados = new Set(chaves);
    const completados = await completarReservas([...lancados], eu);
    await vigiar();
    return { ok: true, linhas: movimentos.length, itens: lancados.size, motivo, reservas_completadas: completados };
  }
  if (post && a === "estoque" && !b) {
    exigir(eu, OPERACAO);
    const ref = texto(corpo.item_id, 40);
    if (!ref || !ZID_RE.test(ref)) throw new HttpError(400, "item inválido");
    const cat = (await itensPorChave([ref])).get(ref);
    if (!cat) throw new HttpError(404, "item não está no catálogo");
    // codigo PRD de produto ligado ao Zoho -> chave canonica (o item do Zoho), a mesma que pedidos reservam
    const item = cat.chave;
    if (!["entrada", "ajuste"].includes(String(corpo.tipo))) throw new HttpError(400, "tipo: entrada ou ajuste");
    if (!QTD_RE.test(String(corpo.quantidade)) || num(corpo.quantidade) === 0) throw new HttpError(400, "quantidade inválida");
    if (corpo.tipo === "entrada" && num(corpo.quantidade) < 0) throw new HttpError(400, "entrada deve ser positiva (use ajuste para corrigir)");
    if (corpo.custo_unit !== undefined && corpo.custo_unit !== null && corpo.custo_unit !== "" && !MONEY_RE.test(String(corpo.custo_unit))) throw new HttpError(400, "custo unitário inválido");
    const obs = texto(corpo.observacao, 300);
    if (corpo.tipo === "ajuste" && !obs) throw new HttpError(400, "ajuste exige o motivo na observação");
    if (corpo.tipo === "ajuste" && num(corpo.quantidade) < 0) {
      // saldo do mundo de quem lanca (o movimento sera desse mundo)
      const [s] = await servico("/rest/v1/rpc/saldo_item", { method: "POST", body: JSON.stringify({ p_item: item, p_teste: ehTeste(eu) }) });
      if (num(s?.fisico) + num(corpo.quantidade) < num(s?.reservado)) throw new HttpError(400, "o ajuste deixaria o físico abaixo do reservado para pedidos");
    }
    await servico("/rest/v1/estoque_movimentos?on_conflict=chave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({
      item_id: item, tipo: corpo.tipo, quantidade: corpo.quantidade, custo_unit: corpo.custo_unit || null, observacao: obs, usuario: eu.user_id, chave: `${eu.user_id}:${chave}` }) });
    // sistema vivo: entrada completa sozinha as reservas dos pedidos confirmados (do mesmo mundo) que esperavam este item
    const completados = num(corpo.quantidade) > 0 ? await completarReservas([item], eu) : [];
    await vigiar();
    return { ok: true, reservas_completadas: completados };
  }
  throw new HttpError(404, "rota inexistente");
}
