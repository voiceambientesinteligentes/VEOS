// ENTREGA DA CASA: a unica trava (sem o backup a entrega nao finaliza; pedido do Fernando, 29/12/2026) e o guia do cliente.
//   POST /instalacoes/:id/guia            -> {codigo, link}  cria, ou devolve o mesmo link; exige o backup completo
//   POST /instalacoes/:id/guia/trocar     -> outro codigo (o link antigo para de abrir)
//   POST /instalacoes/:id/guia/desligar   -> ninguem mais abre pelo link
//   POST /guia-da-casa {codigo}           -> publica (sem login): so nomes, comodos e frases da casa daquele codigo
// A trava vale nos quatro lugares em que uma entrega se encerra: a ficha da casa (tela, IA e bancada), o aceite do pedido e os
// registros "implantacao da Alexa" e "obra". Casa que ja estava aceita nao e afetada.
import { createHash } from "node:crypto";
import { HttpError, lerCorpo, type Membro, servico } from "../_shared/banco.ts";
import { cifrar, decifrar, segredoAleatorio } from "../_shared/cifra.ts";
import { linkTemporario } from "../_shared/acervo.ts";
import { estaFinalizando, finalizarEntrega, guiaDaCasa, guiaPublico, linkDoGuia, travaDaEntrega } from "../_shared/dominio/entrega_casa.js";
import { visivel } from "./comercial.ts";

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
const CODIGO_RE = /^[A-Za-z0-9_-]{40,60}$/;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Confere e completa uma gravacao da ficha que encerra a entrega. 422 = falta o backup (409 e so para revisao trocada). */
export function aoFinalizar(antes: Obj, depois: Obj, arquivos: Obj[], por: string): Obj {
  if (!estaFinalizando(antes, depois)) return depois;
  const t = travaDaEntrega(depois, arquivos);
  if (t) throw new HttpError(422, t.texto);
  return finalizarEntrega(depois, { hoje: hojeSP(), por });
}

// ---- as casas de um pedido ou de um cliente, com a trava de cada uma
async function comTrava(casas: Obj[]) {
  if (!casas.length) return [];
  const arqs: Obj[] = await servico(`/rest/v1/instalacao_arquivos?instalacao_id=in.(${casas.map((k) => k.id).join(",")})&tipo=eq.Backup&select=instalacao_id,tipo,detalhe,enviado_em&limit=2000`);
  return casas.map((k) => ({ id: k.id, codigo: k.codigo, imovel: k.imovel?.nome ?? "", etapa: k.etapa, trava: travaDaEntrega(k.ficha, arqs.filter((a) => a.instalacao_id === k.id)) }));
}
const CASA = "id,codigo,etapa,ficha,criado_por,imovel:imoveis!instalacoes_imovel_id_cliente_id_fkey(nome)";
export const casasDoPedido = async (pedido: string) => await comTrava(await servico(`/rest/v1/instalacoes?pedido_id=eq.${pedido}&select=${CASA}&order=codigo&limit=20`));

/** Aceite do pedido: a casa ligada a ele precisa do backup. Pedido sem casa ligada passa (nem toda venda tem automacao). */
export async function travarAceiteDoPedido(pedido: string) {
  const falta = (await casasDoPedido(pedido)).find((k) => k.trava);
  if (falta) throw new HttpError(422, `${falta.imovel}: ${falta.trava!.texto}`);
}

async function casasDoCliente(eu: Membro, nome: unknown) {
  const alvo = norm(nome);
  if (alvo.length < 2) return [];
  const termo = String(nome).trim().split(/\s+/)[0].replace(/[%*,()."\\]/g, "").slice(0, 40);
  const l: Obj[] = await servico(`/rest/v1/clientes?or=(nome.ilike.*${encodeURIComponent(termo)}*,codigo.ilike.${encodeURIComponent(termo)})&select=id,codigo,nome,criado_por&limit=500`);
  const ids: string[] = [];
  for (const c of l) if ((norm(c.nome) === alvo || norm(c.codigo) === alvo) && await visivel(eu, c.criado_por)) ids.push(c.id);
  return ids.length ? await comTrava(await servico(`/rest/v1/instalacoes?cliente_id=in.(${ids.join(",")})&select=${CASA}&order=codigo&limit=50`)) : [];
}

/** Registros que dizem "entregue". A implantacao da Alexa exige a casa com backup; a obra, so quando o cliente tem casa no VEOS. */
export async function travarRegistro(eu: Membro, tipo: string, antes: string | null, depois: unknown, dados: Obj) {
  const alexa = tipo === "implantacao_alexa" && depois === "entregue" && antes !== "entregue";
  const obra = tipo === "obra" && depois === "concluida" && antes !== "concluida";
  if (!alexa && !obra) return;
  let casas: Obj[] = [];
  if (obra && dados.pedido_ref) {
    const [p] = await servico(`/rest/v1/pedidos?numero=eq.${encodeURIComponent(String(dados.pedido_ref))}&select=id,criado_por&limit=1`);
    if (p && await visivel(eu, p.criado_por)) casas = await casasDoPedido(p.id);
  }
  if (!casas.length) casas = await casasDoCliente(eu, dados.cliente);
  if (casas.some((k) => !k.trava)) return;
  if (casas.length) throw new HttpError(422, `${casas[0].imovel}: ${casas[0].trava.texto}`);
  if (alexa) throw new HttpError(422, "Entrega não finalizada: falta o backup da Alexa. Este cliente ainda não tem a pasta da casa: abra Instalações, prepare a casa com o mesmo nome de cliente e faça o backup.");
}

// ---- o guia do cliente
export async function guiaDaInstalacao(id: string) {
  const [g] = await servico(`/rest/v1/instalacao_guias?instalacao_id=eq.${id}&select=criado_em,desligado_em,acessos,ultimo_acesso`);
  return g ? { ativo: !g.desligado_em, criado_em: g.criado_em, acessos: g.acessos, ultimo_acesso: g.ultimo_acesso } : null;
}
export async function acaoDoGuia(k: Obj, acao: string | undefined, arquivos: Obj[], eu: Membro, evento: (texto: string) => Promise<unknown>) {
  const filtro = `/rest/v1/instalacao_guias?instalacao_id=eq.${k.id}`;
  const [g] = await servico(`${filtro}&select=codigo_cifrado,desligado_em`);
  if (acao === "desligar") {
    if (g && !g.desligado_em) { await servico(filtro, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ desligado_em: new Date().toISOString() }) }); await evento("Link do guia do cliente desligado"); }
    return { guia: await guiaDaInstalacao(k.id) };
  }
  if (acao && acao !== "trocar") throw new HttpError(404, "rota inexistente");
  const t = travaDaEntrega(k.ficha, arquivos);
  if (t) throw new HttpError(422, `O guia do cliente sai depois do backup. Falta ${t.faltas.join("; ")}.`);
  let codigo = "";
  if (g && !g.desligado_em && acao !== "trocar") codigo = await decifrar(g.codigo_cifrado);
  else {
    codigo = segredoAleatorio(32);
    await servico("/rest/v1/instalacao_guias?on_conflict=instalacao_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ instalacao_id: k.id, codigo_hash: sha256(codigo), codigo_cifrado: await cifrar(codigo), criado_por: eu.user_id, criado_em: new Date().toISOString(), desligado_em: null, acessos: 0, ultimo_acesso: null }) });
    await evento(g ? "Link do guia do cliente trocado" : "Link do guia do cliente criado");
  }
  return { link: linkDoGuia(codigo), guia: await guiaDaInstalacao(k.id) };
}

/** Sem login: quem tem o codigo ve o guia. Nada de cliente, endereco, conta, rede, notas, central ou o que ficou de fora. */
export async function abrirGuia(req: Request) {
  if (req.method !== "POST") throw new HttpError(404, "rota inexistente");
  const { codigo } = await lerCorpo(req) as { codigo?: unknown };
  if (typeof codigo !== "string" || !CODIGO_RE.test(codigo)) throw new HttpError(404, "este link não abre mais");
  const id = await servico("/rest/v1/rpc/guia_abrir", { method: "POST", body: JSON.stringify({ p_hash: sha256(codigo) }) });
  if (!id) throw new HttpError(404, "este link não abre mais");
  const [k] = await servico(`/rest/v1/instalacoes?id=eq.${id}&select=id,ficha,imovel:imoveis!instalacoes_imovel_id_cliente_id_fkey(nome)`);
  if (!k) throw new HttpError(404, "este link não abre mais");
  const guia = guiaPublico(guiaDaCasa({ titulo: k.imovel?.nome ?? "", ficha: k.ficha })) as Obj;
  let fundo = "";
  if (guia.fundo) {
    const [a] = await servico(`/rest/v1/instalacao_arquivos?instalacao_id=eq.${k.id}&tipo=eq.Planta&sha256=eq.${guia.fundo}&caminho=not.is.null&select=caminho,mime`);
    if (a && /^image\/(png|jpeg|webp)$/.test(a.mime)) fundo = await linkTemporario(a.caminho).catch(() => "");
  }
  return { guia: { ...guia, fundo: Boolean(fundo) }, fundo };
}
