// TELAS AVULSAS: pequenas demais para um arquivo proprio (sairam do main.js em 25/12/2026, quando as telas passaram a
// carregar so ao abrir).
import { api } from "../../data/api.js";
import { formatBRL, formatDateTime } from "../../domain/format.js";
import { noMeio } from "../../domain/texto.js";
import { SEV_ROTULO } from "../componentes.js";
import { h, panel, stamp, table } from "../dom.js";
import { renderVigia } from "./cfo_vigia.js";
import { telaPainel } from "./painel.js";

/** Visao geral: painel executivo para a direcao e o financeiro; para os outros, os setores e quem responde por eles. */
export async function telaVisao(root, eu, periodo = {}) {
  if (["direcao", "financas"].includes(eu.papel)) return telaPainel(root, periodo);
  const { setores, diretores } = await api.setores();
  const porSetor = Object.fromEntries(diretores.map((d) => [d.setor_id, d]));
  root.append(panel({ title: "Setores e diretores", subtitle: "Quem responde por cada setor da VOICE." },
    table({ caption: "Setores ativos", head: ["Setor", "Diretor", "O que faz"], rows: setores.map((s) => [s.nome, porSetor[s.id]?.nome ?? "—", s.descricao]) })));
}

export function telaAvisos(root, signal) {
  renderVigia(root, {
    signal,
    subtitulo: "Sistema vivo: ao salvar, o CFO confere soma, custos, margem, alçada e ticket pela Política V1, e o orçamento TESTE fica registrado com os avisos. Nada é aprovado.",
  });
}

const SITUACAO = { OK: ["OK", "ok"], REVISAR: ["Revisar", "warn"], BLOQUEAR_ENVIO: ["Não enviar", "risk"] };
export async function telaHistorico(root) {
  const { orcamentos } = await api.orcamentos();
  const linhas = orcamentos.map((o) => {
    const [rotulo, tom] = SITUACAO[o.avisos[0]?.situacao] || ["—", "neutral"];
    const pior = ["CRITICO", "ALTO", "MEDIO", "INFO"].find((s) => o.avisos.some((a) => a.severidade === s));
    return [formatDateTime(o.criado_em), o.codigo, formatBRL(String(o.valor_total_informado)), stamp(rotulo, tom), `${o.avisos.length}${pior ? ` (pior: ${noMeio(SEV_ROTULO[pior])})` : ""}`];
  });
  root.append(panel({ title: "Orçamentos registrados", subtitle: "Últimos 20. O histórico de avisos não pode ser alterado nem apagado." },
    linhas.length
      ? table({ caption: "Orçamentos TESTE", head: ["Quando", "Código", "Total informado", "Situação", "Avisos"], rows: linhas })
      : h("p", { class: "result-empty" }, "Nenhum orçamento salvo ainda. Use a tela Avisos do CFO.")));
}
