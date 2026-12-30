// CADASTRO COMPLETO DO CLIENTE (checklist, dados extras e arquivos), chamado por comercial.ts depois de achar o cliente:
//   GET  /comercial/clientes/:id/cadastro                 checklist, dados, arquivos, casas (com o estado do backup) e comparacao
//   POST /comercial/clientes/:id/cadastro                 {cadastro?: {campo: valor|null}, dispensar?: {item: true|false}}
//   POST /comercial/clientes/:id/arquivos[/confirmar]     {tipo, nome, tamanho, sha256, mime?, detalhe?} (envio direto em 2 passos)
//                                                         {tipo, link, nome?, detalhe?} ou {tipo: "Orçamento de terceiros", detalhe} (sem arquivo)
//   POST /comercial/clientes/:id/arquivos/:aid            {nome?, detalhe?, arquivado?}
//   POST /comercial/clientes/:id/arquivos/:aid/link       link de 5 minutos
// Arquivos (contrato, documento, orcamento de terceiros): direcao, financas, vendas e pos-venda. Nada e apagado: arquiva.
import { HttpError, type Membro, registrarAcesso, servico } from "../_shared/banco.ts";
import { anexarNaCasa, conferirEnvio, dadosDoArquivo, enderecoDeEnvio, jaGuardado, linkTemporario } from "../_shared/acervo.ts";
import { checklistDoCliente, compararTerceiros, normalizarCadastro, normalizarDetalhe, normalizarDispensados, TERCEIROS, TIPOS_ARQUIVO_CLIENTE } from "../_shared/dominio/cadastro_cliente.js";
import { LIMITE_NUVEM } from "../_shared/dominio/instalacao.js";
import { situacaoDoBackup, usaAlexa } from "../_shared/dominio/casa_backup.js";

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
const VER_ARQUIVOS = ["direcao", "financas", "vendas", "posvenda"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COLS = "id,tipo,nome,sha256,tamanho,mime,caminho,link,detalhe,arquivado,enviado_por,enviado_em";
const publico = ({ caminho, sha256: _s, enviado_por: _e, ...a }: Obj) => ({ ...a, tem_arquivo: Boolean(caminho) });
const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const exigirArquivos = (eu: Membro) => { if (!VER_ARQUIVOS.includes(eu.papel)) throw new HttpError(403, "seu perfil não vê os arquivos do cliente"); };

/** As casas do cliente, com o que o checklist precisa (nada de rede, notas ou orcamento). */
export async function casasDoCliente(id: string): Promise<Obj[]> {
  const l: Obj[] = await servico(`/rest/v1/instalacoes?cliente_id=eq.${id}&select=id,codigo,modo,etapa,ficha,imovel:imoveis!instalacoes_imovel_id_cliente_id_fkey(nome)&order=codigo&limit=50`);
  const arqs: Obj[] = l.length ? await servico(`/rest/v1/instalacao_arquivos?instalacao_id=in.(${l.map((k) => k.id).join(",")})&tipo=eq.Backup&select=instalacao_id,tipo,detalhe&limit=1000`) : [];
  return l.map(({ ficha, imovel, ...k }) => {
    const b = situacaoDoBackup(ficha, arqs.filter((a) => a.instalacao_id === k.id));
    return { ...k, imovel: imovel?.nome, equipamentos: ficha.itens?.length ?? 0, usa_alexa: usaAlexa(ficha), conta_alexa: ficha.backup?.conta || null, backup: { estado: b.estado, faltas: b.faltas, com_par: b.com_par, aparelhos: b.aparelhos, feito_em: b.feito_em } };
  });
}
const arquivosDe = (id: string): Promise<Obj[]> => servico(`/rest/v1/cliente_arquivos?cliente_id=eq.${id}&select=${COLS}&order=enviado_em.desc&limit=300`);

/** Tudo do checklist. Quem nao ve arquivos recebe arquivos = null e o checklist so diz "tem" ou "falta". */
export async function cadastroCompleto(eu: Membro, c: Obj, ja: { orcamentos?: Obj[]; pedidos?: Obj[]; contratos?: Obj[] | null } = {}) {
  const orcs: Obj[] = ja.orcamentos ?? await servico(`/rest/v1/comercial_orcamentos?cliente_id=eq.${c.id}&estado=not.in.(substituido,cancelado)&select=id,numero,estado,valor_total,pedido_id&order=atualizado_em.desc&limit=100`);
  const pids = orcs.map((o) => o.pedido_id).filter(Boolean);
  const [arquivos, instalacoes, pedidos, contratos] = await Promise.all([arquivosDe(c.id), casasDoCliente(c.id),
    ja.pedidos ?? (pids.length ? servico(`/rest/v1/pedidos?id=in.(${pids.join(",")})&select=id,numero,estado`) : []),
    ja.contratos ?? servico(`/rest/v1/contratos_suporte?cliente_id=eq.${c.id}&select=id,estado&limit=50`)]);
  const ve = VER_ARQUIVOS.includes(eu.papel);
  const checklist = checklistDoCliente({ cliente: c, arquivos, orcamentos: orcs, pedidos, instalacoes, contratos });
  if (!ve) for (const e of checklist.etapas) for (const i of e.itens) if (i.de === "arquivo" && i.valor) i.valor = "Anexado";
  return { checklist, cadastro: c.cadastro ?? {}, arquivos: ve ? arquivos.map(publico) : null, instalacoes, comparacao: ve ? compararTerceiros(arquivos, orcs) : [], pode: { arquivos: ve } };
}

/** A planta do cliente vai sozinha para a pasta da casa quando ele so tem uma. */
async function levarParaACasa(clienteId: string, a: Obj, usuario: string) {
  if (a.tipo !== "Planta" || !a.caminho) return false;
  const casas: Obj[] = await servico(`/rest/v1/instalacoes?cliente_id=eq.${clienteId}&select=id,revisao&limit=2`);
  return casas.length === 1 ? await anexarNaCasa(casas[0] as { id: string; revisao: number }, a, "Planta", usuario) : false;
}
async function registrar(clienteId: string, a: Obj, usuario: string) {
  await servico("/rest/v1/cliente_arquivos?on_conflict=cliente_id,tipo,sha256", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ cliente_id: clienteId, enviado_por: usuario, ...a }) });
  const [x] = await servico(`/rest/v1/cliente_arquivos?cliente_id=eq.${clienteId}&tipo=eq.${encodeURIComponent(a.tipo)}&sha256=eq.${a.sha256}&select=${COLS}`);
  // enviou de novo um arquivo que estava arquivado: volta a valer
  if (x.arquivado) { await servico(`/rest/v1/cliente_arquivos?id=eq.${x.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ arquivado: false }) }); x.arquivado = false; }
  return { arquivo: publico(x), na_casa: await levarParaACasa(clienteId, x, usuario) };
}

export async function rotearCadastroCliente(req: Request, partes: string[], eu: Membro, c: Obj, corpo: Obj) {
  const [, , , sub, d, acao] = partes, post = req.method === "POST";
  if (sub === "cadastro" && !d) {
    if (!post) { await registrarAcesso(eu.user_id, `cliente:${c.id}`); return await cadastroCompleto(eu, c); }
    const { dados, erros } = normalizarCadastro(corpo.cadastro ?? {}), dispensados = normalizarDispensados(corpo.dispensar ?? {}, { hoje: hoje(), por: eu.nome });
    if (erros.length) throw new HttpError(400, erros.slice(0, 5).join(" "));
    if (!Object.keys(dados).length && !Object.keys(dispensados).length) throw new HttpError(400, "nada para gravar");
    await registrarAcesso(eu.user_id, `cliente:${c.id}`, "edicao");
    const r = await servico("/rest/v1/rpc/cliente_cadastro_salvar", { method: "POST", body: JSON.stringify({ p: { id: c.id, usuario: eu.user_id, cadastro: dados, dispensados } }) });
    return { ok: true, mudou: r.mudou, cadastro: r.cadastro };
  }
  if (sub !== "arquivos" || !post) throw new HttpError(404, "rota inexistente");
  exigirArquivos(eu);
  if (!d || d === "confirmar") {
    if (!TIPOS_ARQUIVO_CLIENTE.includes(String(corpo.tipo))) throw new HttpError(400, `tipo do arquivo: ${TIPOS_ARQUIVO_CLIENTE.join(", ")}`);
    const detalhe = normalizarDetalhe(corpo.detalhe);
    if (!d && !corpo.sha256) {
      // so o link (Drive, OneDrive...) ou so o que ele contou do orcamento de outra empresa
      const link = typeof corpo.link === "string" ? corpo.link.trim() : "";
      if (link && !/^https:\/\/[^\s<>"']{4,990}$/.test(link)) throw new HttpError(400, "o link precisa começar com https://");
      if (!link && !(corpo.tipo === TERCEIROS && (detalhe.empresa || detalhe.valor))) throw new HttpError(400, corpo.tipo === TERCEIROS ? "diga a empresa ou o valor" : "mande o arquivo ou o link");
      const nome = String(corpo.nome ?? "").trim().slice(0, 200) || detalhe.empresa || corpo.tipo;
      const iguais: Obj[] = await servico(`/rest/v1/cliente_arquivos?cliente_id=eq.${c.id}&tipo=eq.${encodeURIComponent(corpo.tipo)}&caminho=is.null&arquivado=is.false&select=${COLS}&limit=100`);
      const igual = iguais.find((x) => link ? x.link === link : !x.link && String(x.detalhe.empresa ?? "").toLowerCase() === String(detalhe.empresa ?? "").toLowerCase());
      if (igual) {
        const novo = { ...igual.detalhe, ...detalhe };
        await servico(`/rest/v1/cliente_arquivos?id=eq.${igual.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ detalhe: novo }) });
        return { arquivo: publico({ ...igual, detalhe: novo }), repetido: true };
      }
      const [x] = await servico(`/rest/v1/cliente_arquivos?select=${COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ cliente_id: c.id, tipo: corpo.tipo, nome, link: link || null, detalhe, enviado_por: eu.user_id }) });
      return { arquivo: publico(x) };
    }
    const a = dadosDoArquivo(corpo, TIPOS_ARQUIVO_CLIENTE), caminho = `${c.id}/${a.sha256}`;
    const confirmar = async () => { await conferirEnvio(caminho, a); return await registrar(c.id, { ...a, caminho, detalhe }, eu.user_id); };
    if (d) return await confirmar();
    if (a.tamanho > LIMITE_NUVEM) throw new HttpError(413, "arquivo acima de 50 MB: cole o link dele (Drive, OneDrive ou WeTransfer)");
    if (await jaGuardado(caminho)) return { ...(await registrar(c.id, { ...a, caminho, detalhe }, eu.user_id)), reaproveitado: true };
    return await enderecoDeEnvio(caminho, confirmar);
  }
  const [x] = UUID_RE.test(d) ? await servico(`/rest/v1/cliente_arquivos?id=eq.${d}&cliente_id=eq.${c.id}&select=${COLS}`) : [];
  if (!x) throw new HttpError(404, "arquivo inexistente neste cliente");
  if (acao === "link") {
    await registrarAcesso(eu.user_id, `cliente-arquivo:${x.id}`);
    if (!x.caminho && !x.link) throw new HttpError(409, "este registro não tem arquivo");
    return { url: x.caminho ? await linkTemporario(x.caminho) : x.link, nome: x.nome };
  }
  if (acao) throw new HttpError(404, "rota inexistente");
  const v: Obj = {};
  if (corpo.detalhe !== undefined) v.detalhe = normalizarDetalhe(corpo.detalhe, x.detalhe);
  if (typeof corpo.nome === "string" && corpo.nome.trim()) v.nome = corpo.nome.trim().slice(0, 200);
  if (typeof corpo.arquivado === "boolean") v.arquivado = corpo.arquivado;
  if (!Object.keys(v).length) throw new HttpError(400, "nada para gravar");
  await servico(`/rest/v1/cliente_arquivos?id=eq.${x.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(v) });
  return { arquivo: publico({ ...x, ...v }) };
}
