// PROSPECCAO na funcao "api": escritorios de arquitetura e design de interiores pelos dados abertos do CNPJ (CSO-17).
// Migracao: 20261222210000_escritorios_cnpj.sql. A lista e gravada pelo job mensal (scripts/cnpj-escritorios.mjs).
//   GET  /prospeccao/escritorios?municipio=&busca=&contato=email|telefone|algum&area=arquitetura|interiores&lead=sem|com&pagina=
//        lista paginada (30 por pagina) + total + cidades (com contagem) + ultima rodada do job
//   POST /prospeccao/escritorios/:cnpj/lead      "virar lead": cria o registro "lead" do Comercial pela MESMA logica de
//        POST /registros (validacao do catalogo, regras vivas e cadencia de primeiro contato) e anota o lead no escritorio.
// Papeis: direcao, vendas, marketing. Todo POST exige Idempotency-Key (repetir nao duplica).
// deno-lint-ignore-file no-explicit-any
import { HttpError, lerCorpo, type Membro, SERVICE, servico, URL_BASE } from "../_shared/banco.ts";
import { ehTeste } from "../_shared/teste.ts";
import { filtrosConsulta, montarLead, POR_PAGINA } from "../_shared/dominio/escritorios_cnpj.js";
import { rotearSetores } from "./setores.ts";

const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
export const PODE_PROSPECCAO = ["direcao", "vendas", "marketing"];
const COLS = "cnpj,razao_social,nome_fantasia,area,cnae_principal,cnaes_secundarios,uf,municipio,bairro,logradouro,cep,telefones,email,data_inicio,situacao,porte,competencia,atualizado_em,lead_registro_id,lead_em";

function exigir(eu: Membro) {
  if (!PODE_PROSPECCAO.includes(eu.papel)) throw new HttpError(403, "a prospecção é da direção e das equipes de vendas e marketing");
}

export async function rotearProspeccao(req: Request, partes: string[], eu: Membro) {
  const [, a, b, c] = partes;
  const post = req.method === "POST";
  exigir(eu);

  // ------------------------------------------------------------ lista
  if (!post && a === "escritorios" && !b) {
    const f = filtrosConsulta(new URL(req.url).searchParams);
    const filtros = [
      "situacao=eq.ativa",
      f.municipio ? `municipio=eq.${encodeURIComponent(f.municipio)}` : "",
      f.busca ? `busca=ilike.*${encodeURIComponent(f.busca.replace(/[%*,()."\\]/g, " ").trim().replace(/\s+/g, "*"))}*` : "",
      f.contato === "email" ? "tem_email=is.true" : f.contato === "telefone" ? "tem_telefone=is.true" : f.contato === "algum" ? "or=(tem_email.is.true,tem_telefone.is.true)" : "",
      f.area ? `area=in.(${f.area},ambos)` : "",
      f.lead === "sem" ? "lead_registro_id=is.null" : f.lead === "com" ? "lead_registro_id=not.is.null" : "",
    ].filter(Boolean).join("&");
    const r = await fetch(`${URL_BASE}/rest/v1/escritorios_cnpj?select=${COLS}&${filtros}&order=municipio.asc.nullslast,razao_social.asc.nullslast,cnpj&limit=${POR_PAGINA}&offset=${(f.pagina - 1) * POR_PAGINA}`, {
      headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, Prefer: "count=exact" },
    });
    if (!r.ok) {
      console.error("escritorios_cnpj", r.status, (await r.text()).slice(0, 300));
      throw new HttpError(502, "falha ao ler a lista de escritórios");
    }
    const total = Number((r.headers.get("content-range") ?? "*/0").split("/")[1]) || 0;
    const itens = await r.json();
    const [cidades, rodadas] = await Promise.all([
      servico("/rest/v1/rpc/escritorios_cnpj_municipios", { method: "POST", body: "{}" }),
      servico("/rest/v1/escritorios_cnpj_rodadas?select=competencia,regiao,completa,encontrados,gravados,sairam,concluida_em&order=id.desc&limit=1"),
    ]);
    return { filtros: f, por_pagina: POR_PAGINA, total, itens, cidades, ultima_rodada: rodadas[0] ?? null };
  }

  // ------------------------------------------------------------ virar lead
  if (post && a === "escritorios" && b && c === "lead") {
    const chave = req.headers.get("Idempotency-Key") ?? "";
    if (!CHAVE_RE.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio");
    await lerCorpo(req); // corpo {} (nada a escolher); so garante o limite de tamanho
    if (!/^\d{14}$/.test(b)) throw new HttpError(404, "escritório inexistente");
    const [e] = await servico(`/rest/v1/escritorios_cnpj?cnpj=eq.${b}&select=${COLS}`);
    if (!e) throw new HttpError(404, "escritório inexistente");
    const teste = ehTeste(eu);
    if (e.lead_registro_id && !teste) return { cnpj: b, registro_id: e.lead_registro_id, repetido: true, nota: "Este escritório já virou lead." };
    const { erros, registro } = montarLead(e);
    if (erros.length) throw new HttpError(400, erros.join(" "));
    // mesma logica de POST /registros (validacao, regras vivas, cadencia), com a mesma chave de idempotencia
    const interno = new Request(new URL("/functions/v1/api/registros", req.url), {
      method: "POST", headers: { "Idempotency-Key": chave, "Content-Type": "application/json" }, body: JSON.stringify(registro),
    });
    const reg: any = await rotearSetores(interno, ["registros"], eu);
    // robo de teste nao marca o escritorio real como "ja virou lead"
    if (!teste && reg?.id) {
      await servico(`/rest/v1/escritorios_cnpj?cnpj=eq.${b}&lead_registro_id=is.null`, {
        method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ lead_registro_id: reg.id, lead_em: new Date().toISOString(), lead_por: eu.user_id }),
      });
    }
    return { cnpj: b, registro_id: reg?.id ?? null, repetido: Boolean(reg?.repetido), cadencia: reg?.cadencia ?? null, alertas_do_registro: reg?.alertas_do_registro ?? [] };
  }
  throw new HttpError(404, "rota da prospecção inexistente");
}
