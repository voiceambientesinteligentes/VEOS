// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/instalacao_fluxos.js - nao editar a mao.
// Instalacoes pela conversa (IA do VEOS e MCP): uma frase acha a casa pelo nome, le, prepara e atualiza a ficha.
// Mesmas rotas e regras da tela; chamar(metodo, rota, corpo) devolve os dados ou lanca erro.
import { ajustarPar } from "./casa_backup.js";
import { hojeSP } from "./dia.js";
import { travaDaEntrega } from "./entrega_casa.js";
import { backupRecomendado, ETAPAS, itemVazio, localizar, MODOS, PERGUNTA_TECNICO } from "./instalacao.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const q = (v) => encodeURIComponent(String(v ?? "").trim());
const igual = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const resumo = (k) => ({ id: k.id, codigo: k.codigo, cliente: k.cliente?.nome, imovel: k.imovel?.nome, modalidade: k.modo, etapa: k.etapa, equipamentos: k.equipamentos, falta: k.pendencias?.lista, passos: k.pendencias ? `${k.pendencias.feitos} de ${k.pendencias.total}` : undefined, link: `#/instalacoes/${k.id}` });

export async function listarInstalacoes({ busca = "" }, chamar) {
  const r = await chamar("GET", `instalacoes?busca=${q(busca)}`);
  return { total: r.instalacoes.length, instalacoes: r.instalacoes.slice(0, 40).map(resumo) };
}

/** Uma instalacao pelo id, codigo ou nome. Mais de uma = devolve as opcoes para a pessoa escolher (nunca chuta). */
export async function achar(termo, chamar) {
  if (UUID_RE.test(String(termo ?? "").trim())) return { id: String(termo).trim() };
  if (String(termo ?? "").trim().length < 2) throw new Error("diga qual instalação (cliente, imóvel ou código INS-)");
  const { instalacoes } = await chamar("GET", `instalacoes?busca=${q(termo)}`);
  if (instalacoes.length === 1) return { id: instalacoes[0].id };
  const exata = instalacoes.filter((k) => igual(k.codigo, termo) || igual(k.imovel?.nome, termo));
  if (exata.length === 1) return { id: exata[0].id };
  return { escolher: instalacoes.length ? { precisa_escolher: true, pergunta: "Qual destas instalações?", opcoes: instalacoes.slice(0, 10).map(resumo) } : { nao_encontrada: true, dica: "nenhuma instalação com esse nome; para criar, use veos_preparar_instalacao" } };
}

export async function verInstalacao({ instalacao, equipamento }, chamar) {
  const a = await achar(instalacao, chamar);
  if (a.escolher) return a.escolher;
  const d = await chamar("GET", `instalacoes/${a.id}`), k = d.instalacao, nomePlanta = (s) => d.arquivos.find((x) => x.sha256 === s)?.nome ?? null;
  const item = (i, n) => ({ numero: i.numero ?? n + 1, nome: i.nome, ambiente: i.ambiente, etiqueta: i.identificador || undefined, modelo: i.modelo || undefined, circuito: i.ponto || undefined, entidade: i.entidade || undefined, orcamento: i.orc_item || undefined, faz: i.funcao || undefined, teste: i.situacao ? `${i.situacao === "ok" ? "funcionou" : "falhou"}${i.testado_em ? ` em ${i.testado_em}` : ""}` : "sem teste", resultado: i.teste || undefined, na_alexa: i.alexa_nome || undefined, comando: i.alexa_comando || undefined, canal: i.canal || undefined, origem: i.origem || undefined, par_alexa_central: i.par ? { confirmado: "confirmado", provavel: "provável, falta testar", sem_par: "sem par na central", fora: "só no aplicativo de origem" }[i.par] : undefined, na_planta: i.x !== "" ? `${nomePlanta(i.planta)}: ${i.x}% da esquerda, ${i.y}% do topo` : undefined });
  const cab = { id: k.id, codigo: k.codigo, cliente: k.cliente.nome, imovel: k.imovel.nome, endereco: k.imovel.endereco || undefined, modalidade: d.ficha.modo, etapa: d.ficha.etapa, revisao: k.revisao, link: `#/instalacoes/${k.id}` };
  if (equipamento) { const achados = localizar(d.ficha, equipamento); return { ...cab, equipamentos: achados.slice(0, 20).map(item), nota: achados.length ? undefined : "nenhum equipamento com esse nome nesta instalação" }; }
  const b = backupRecomendado(d.arquivos);
  return { ...cab, falta: d.pendencias.lista, passos: `${d.pendencias.feitos} de ${d.pendencias.total}`, backup_da_casa: d.pendencias.backup, entrega: d.ficha.etapa === "Aceita" ? "finalizada" : travaDaEntrega(d.ficha, d.arquivos)?.titulo ?? "liberada para finalizar", obra: d.obra && Object.keys(d.obra).length ? d.obra : undefined, observacoes: d.ficha.notas || undefined, equipamentos: d.ficha.itens.slice(0, 60).map(item), total_equipamentos: d.ficha.itens.length,
    backup_para_usar: b ? { nome: b.nome, enviado_em: b.enviado_em, versao: b.detalhe.versao || undefined, revisao_da_ficha: b.revisao, restauracao_testada: Boolean(b.detalhe.restauracao_testada), onde: b.na_nuvem ? "no VEOS (aba Arquivos)" : "só na bancada do escritório" } : "nenhum backup anexado",
    pedidos_de_protocolo: d.solicitacoes.filter((s) => s.estado === "aberta").map((s) => ({ equipamento: s.modelo, funcao: s.funcao, envio: s.envio })),
    protocolos_respondidos: d.solicitacoes.filter((s) => s.estado === "resolvida").slice(0, 20).map((s) => ({ equipamento: s.modelo, funcao: s.funcao, resposta: s.retorno })), bancada: d.bancada[0]?.revisao_sincronizada ? `revisão ${d.bancada[0].revisao_sincronizada} em ${d.bancada[0].sincronizado_em}` : undefined };
}

export async function prepararInstalacao({ cliente, imovel, modalidade, endereco, luzes, equipamentos }, chamar) {
  if (!String(imovel ?? "").trim()) throw new Error("diga o nome do imóvel (ex.: Casa da praia)");
  if (!MODOS.includes(modalidade)) return { precisa_escolher: true, pergunta: "Como a casa vai funcionar?", opcoes: MODOS };
  let cliente_id = String(cliente ?? "").trim();
  if (!UUID_RE.test(cliente_id)) {
    if (cliente_id.length < 2) throw new Error("diga o cliente");
    const { clientes } = await chamar("GET", `instalacoes/clientes?busca=${q(cliente_id)}`), exatos = clientes.filter((c) => igual(c.nome, cliente) || igual(c.codigo, cliente)), certo = exatos.length === 1 ? exatos[0] : clientes.length === 1 ? clientes[0] : null;
    if (!certo) return clientes.length ? { precisa_escolher: true, pergunta: "Qual cliente?", opcoes: clientes.slice(0, 10) } : { nao_encontrado: true, dica: "cliente não cadastrado: cadastre primeiro com veos_criar_cliente" };
    cliente_id = certo.id;
  }
  const itens = (equipamentos ?? []).map((e) => itemVazio({ nome: e.nome, ambiente: e.ambiente || "Definir ambiente", modelo: e.modelo ?? "", funcao: e.funcao ?? "", alexa_nome: e.na_alexa ?? "", alexa_comando: e.comando ?? "", canal: e.canal ?? "", origem: e.origem ?? "", entidade_nome: e.nome_na_central ?? "", origem_nome: e.nome_na_origem ?? "", par: e.par ?? "" }));
  const r = await chamar("POST", "instalacoes", { cliente_id, imovel_nome: String(imovel).trim(), imovel_endereco: endereco, modo: modalidade, luzes: itens.length ? 0 : Number(luzes) || 0, itens });
  return { ...r, link: `#/instalacoes/${r.id}`, resultado: r.repetido ? "Este imóvel já tinha instalação: abri a existente." : "Instalação preparada." };
}

/** Muda so o que foi dito. Equipamento e achado pelo nome ou etiqueta exatos; se nao existe, so cria com criar=true. */
export async function atualizarInstalacao({ instalacao, etapa, observacao, equipamentos }, chamar) {
  if (etapa && !ETAPAS.includes(etapa)) throw new Error(`etapa: ${ETAPAS.join(", ")}`);
  const a = await achar(instalacao, chamar);
  if (a.escolher) return a.escolher;
  const d = await chamar("GET", `instalacoes/${a.id}`), f = d.ficha, feito = [], naoAchados = [], hoje = hojeSP();
  // "Aceita" encerra a entrega: sem o backup a etapa nao muda (o resto que a pessoa disse e gravado)
  const trava = etapa === "Aceita" && f.etapa !== etapa ? travaDaEntrega(f, d.arquivos) : null, falta = trava ? { entrega_nao_finalizada: trava.texto, abrir_o_backup: `#/instalacoes/${a.id}?aba=backup` } : {};
  if (etapa && etapa !== f.etapa && !trava) { feito.push(`etapa: ${f.etapa} → ${etapa}`); f.etapa = etapa; }
  if (String(observacao ?? "").trim()) { f.notas = `${f.notas ? `${f.notas}\n` : ""}${hoje.split("-").reverse().join("/")}: ${String(observacao).trim()}`; feito.push("observação registrada"); }
  for (const e of equipamentos ?? []) {
    let i = f.itens.find((x) => igual(x.identificador, e.qual ?? e.nome) || igual(x.nome, e.qual ?? e.nome));
    if (!i) { if (!e.criar) { naoAchados.push(e.qual ?? e.nome); continue; } i = itemVazio({ nome: e.nome, ambiente: e.ambiente || "Definir ambiente" }); f.itens.push(i); feito.push(`novo: ${e.nome}`); }
    for (const [de, para] of [["nome", "nome"], ["ambiente", "ambiente"], ["modelo", "modelo"], ["etiqueta", "identificador"], ["circuito", "ponto"], ["entidade", "entidade"], ["resultado", "teste"], ["na_alexa", "alexa_nome"], ["comando", "alexa_comando"], ["canal", "canal"], ["origem", "origem"], ["nome_na_central", "entidade_nome"], ["nome_na_origem", "origem_nome"]]) if (typeof e[de] === "string" && e[de].trim() && i[para] !== e[de].trim()) { i[para] = e[de].trim(); feito.push(`${i.nome}: ${de}`); }
    if (["confirmado", "provavel", "sem_par", "fora"].includes(e.par) && i.par !== e.par) { i.par = ajustarPar({ ...i, par: e.par }); feito.push(`${i.nome}: par ${{ confirmado: "confirmado", provavel: "provável", sem_par: "sem par", fora: "só no aplicativo de origem" }[i.par]}${i.par === e.par ? "" : e.par === "fora" ? " (para marcar como fora da central, informe a origem e o nome lá)" : " (para confirmar, informe o nome na Alexa e a entidade)"}`); }
    if (["funcionou", "falhou"].includes(e.teste)) { i.situacao = e.teste === "funcionou" ? "ok" : "falha"; i.testado_em = hoje; feito.push(`${i.nome}: teste ${e.teste}`); }
  }
  if (!feito.length) return { ...(trava ? { ok: false, ...falta } : {}), nada_mudou: true, nao_encontrados: naoAchados.length ? naoAchados : undefined };
  const r = await chamar("POST", `instalacoes/${a.id}`, { base: d.instalacao.revisao, ficha: f });
  return { ok: true, ...falta, revisao: r.revisao, feito, nao_encontrados: naoAchados.length ? naoAchados : undefined, link: `#/instalacoes/${a.id}` };
}

/** Falta o passo a passo: se outra casa ja tem, devolve na hora; se nao, o e-mail vai ao Claude (interno, sem confirmacao). */
export async function solicitarProtocolo({ instalacao, equipamento, funcao, testado }, chamar) {
  const a = await achar(instalacao, chamar);
  if (a.escolher) return a.escolher;
  const r = await chamar("POST", `instalacoes/${a.id}/solicitacoes`, { modelo: equipamento, funcao, detalhe: testado }), link = `#/instalacoes/${a.id}?aba=suporte`;
  if (r.reaproveitado) return { id: r.id, situacao: "O VEOS já tinha este passo a passo.", passo_a_passo: r.retorno, link };
  if (r.envio === "enviado") return { id: r.id, repetido: r.repetido, situacao: r.repetido ? "Já estava pedido: o Claude vai criar." : "Pedido enviado ao Claude. A resposta aparece na pasta da casa.", link };
  return { id: r.id, repetido: r.repetido, situacao: "Pedido registrado, mas o e-mail não saiu.", aviso: r.aviso ?? r.erro_envio ?? undefined, link };
}

/** O que ainda falta criar, de todas as casas (sem nome de cliente). */
export async function protocolosPendentes(chamar) {
  const { solicitacoes } = await chamar("GET", "instalacoes/solicitacoes");
  return { total: solicitacoes.length, pendentes: solicitacoes.map((s) => ({ pedido: s.id, equipamento: s.modelo, falta: s.funcao, testado: s.detalhe || undefined, instalacao: s.instalacao.codigo, modalidade: s.instalacao.modo, pedido_em: s.criado_em, email: s.envio === "enviado" ? undefined : "não saiu" })) };
}

/** Resposta do Claude: passo a passo com teste e fonte, ou uma pergunta quando nao ha fonte segura. */
export async function responderProtocolo({ pedido, passo_a_passo, teste, fonte, pergunta }, chamar) {
  const t = (v) => String(v ?? "").trim();
  if (!t(pergunta) && !(t(passo_a_passo) && t(teste) && t(fonte))) throw new Error("mande passo_a_passo, teste e fonte; sem fonte segura, mande só a pergunta ao técnico");
  const { solicitacoes } = await chamar("GET", "instalacoes/solicitacoes"), s = solicitacoes.find((x) => x.id === t(pedido));
  if (!s) throw new Error("pedido não encontrado entre os pendentes (veja veos_protocolos_pendentes)");
  const retorno = t(pergunta) ? PERGUNTA_TECNICO + t(pergunta) : `${t(passo_a_passo)}\n\nTeste: ${t(teste)}\nFonte: ${t(fonte)}`;
  await chamar("POST", `instalacoes/${s.instalacao.id}/solicitacoes/${s.id}/resolver`, { retorno });
  return { ok: true, situacao: t(pergunta) ? "Pergunta registrada na pasta da casa." : "Passo a passo registrado na pasta da casa.", link: `#/instalacoes/${s.instalacao.id}?aba=suporte` };
}
