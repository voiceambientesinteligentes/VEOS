// Orcamentos para a Negociacao ao Vivo: os do VEOS e os antigos do Zoho Books, no mesmo formato. O Zoho foi desligado em
// 23/12/2026 e a lista da tela dizia "Zoho nao conectado"; os 193 orcamentos dele estao no espelho do VEOS e sao lidos dali.
import { HttpError, type Membro, servico } from "./banco.ts";
import { filtroAutor } from "./teste.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SITUACOES = ["draft", "sent", "accepted", "declined", "expired", "invoiced"];
const DO_VEOS: Record<string, string> = { rascunho: "draft", enviado: "sent", aceito: "accepted", recusado: "declined", expirado: "expired" };
const reais = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v).toFixed(2));
// R$ 0 ou R$ 1,00 no cadastro do Zoho e o marcador de "sem custo", nao e custo
const custo = (v: unknown) => (Number(v) > 1 ? Number(v).toFixed(2) : null);
const diaSP = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10);

/** Lista (os mais novos primeiro): os do VEOS e os do Zoho, com busca por cliente ou numero. */
export async function orcamentosParaNegociar(eu: Membro, busca: string, status: string) {
  const b = busca.replace(/[%*,()."]/g, " ").trim().slice(0, 60), e = encodeURIComponent(b);
  const situacao = SITUACOES.includes(status) ? status : "";
  const estado = Object.keys(DO_VEOS).find((k) => DO_VEOS[k] === situacao);
  const [veos, zoho] = await Promise.all([
    situacao && !estado ? [] : servico(`/rest/v1/comercial_orcamentos?${estado ? `estado=eq.${estado}` : "estado=not.in.(substituido,cancelado)"}${b ? `&or=(cliente_nome.ilike.*${e}*,numero.ilike.*${e}*)` : ""}${await filtroAutor(eu)}&select=id,numero,cliente:cliente_nome,criado_em,total:valor_total,estado,referencia&order=criado_em.desc&limit=60`),
    servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&excluido=is.false${situacao ? `&dados->>status=eq.${situacao}` : ""}${b ? `&or=(dados->>customer_name.ilike.*${e}*,dados->>estimate_number.ilike.*${e}*)` : ""}&select=id:zoho_id,numero:dados->>estimate_number,cliente:dados->>customer_name,data:dados->>date,total:dados->>total,status:dados->>status,referencia:dados->>reference_number&order=dados->>date.desc,dados->>estimate_number.desc&limit=60`),
  ]);
  return [
    ...veos.map((o: Record<string, any>) => ({ id: o.id, numero: o.numero, cliente: o.cliente, data: diaSP(o.criado_em), total: reais(o.total), status: DO_VEOS[o.estado] ?? o.estado, referencia: o.referencia || null, origem: "veos" })),
    ...zoho.map((o: Record<string, any>) => ({ ...o, total: reais(o.total), referencia: o.referencia || null, origem: "zoho" })),
  ].sort((x, y) => String(y.data).localeCompare(String(x.data)));
}

/** Um orcamento com os itens e o custo de compra. Numero do Zoho = espelho; id do VEOS = orcamento proprio. */
export async function orcamentoParaNegociar(eu: Membro, id: string) {
  const cabeca = (x: Record<string, any>, itens: Record<string, any>[], fonte: string) => ({ ...x, itens, sem_custo: itens.filter((i) => i.custo_unit === null && Number(i.venda_total) > 0).length, fonte });
  if (UUID_RE.test(id)) {
    const [o] = await servico(`/rest/v1/comercial_orcamentos?id=eq.${id}${await filtroAutor(eu)}&select=id,numero,versao,cliente_nome,cliente_zoho_id,criado_em,estado,valor_total`);
    if (!o) throw new HttpError(404, "orçamento inexistente");
    const linhas = await servico(`/rest/v1/comercial_orcamento_itens?orcamento_id=eq.${id}&select=item_id,nome,tipo,quantidade,preco_unit,custo_unit&order=ordem`);
    const itens = linhas.map((l: Record<string, any>) => ({ item_id: l.item_id, nome: l.nome, quantidade: String(l.quantidade), tipo: l.tipo, venda_unit: reais(l.preco_unit), venda_total: reais(Number(l.quantidade) * Number(l.preco_unit)), custo_unit: custo(l.custo_unit) }));
    const subtotal = itens.reduce((s: number, i: Record<string, any>) => s + Number(i.venda_total), 0);
    return cabeca({ id: o.id, origem: "veos", numero: o.numero, versao: o.versao, cliente: o.cliente_nome, cliente_id: o.cliente_zoho_id, data: diaSP(o.criado_em), status: DO_VEOS[o.estado] ?? o.estado, subtotal: reais(subtotal), total: reais(o.valor_total) }, itens, "Orçamento do VEOS");
  }
  if (!/^\d{5,25}$/.test(id)) throw new HttpError(400, "orçamento inválido");
  const [r] = await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.estimates&zoho_id=eq.${id}&select=e:dados,detalhe_em`);
  if (!r) throw new HttpError(404, "orçamento não encontrado entre os do Zoho");
  if (!r.detalhe_em) throw new HttpError(409, "os itens deste orçamento não chegaram a ser copiados do Zoho");
  const e = r.e as Record<string, any>, linhas = (e.line_items ?? []) as Record<string, any>[];
  const ids = [...new Set(linhas.map((l) => String(l.item_id ?? "")).filter((x) => /^\d{1,40}$/.test(x)))];
  const cadastro = new Map((ids.length ? await servico(`/rest/v1/zoho_registros?produto=eq.books&modulo=eq.items&zoho_id=in.(${ids.join(",")})&select=zoho_id,tipo:dados->>product_type,compra:dados->>purchase_rate`) : []).map((x: Record<string, any>) => [x.zoho_id, x]));
  const itens = linhas.map((l) => {
    const c = cadastro.get(String(l.item_id ?? "")) as Record<string, any> | undefined;
    return {
      item_id: l.item_id ? String(l.item_id) : null, nome: l.name || l.description || "Item", quantidade: String(l.quantity ?? "1"),
      tipo: (l.product_type ?? c?.tipo) === "service" ? "servico" : "produto", venda_unit: reais(l.rate), venda_total: reais(l.item_total), custo_unit: custo(c?.compra),
    };
  });
  return cabeca({ id, origem: "zoho", numero: e.estimate_number, cliente: e.customer_name, cliente_id: e.customer_id ? String(e.customer_id) : null, data: e.date, status: e.status, subtotal: reais(e.sub_total), total: reais(e.total) }, itens, "Zoho Books, copiado no VEOS: orçamento e cadastro de itens (preço de compra)");
}
