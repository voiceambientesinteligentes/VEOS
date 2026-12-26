// ENTREVISTA DA EMPRESA no proprio VEOS (21/12/2026): o Fernando responde aqui, sem depender da memoria do ChatGPT.
// Mesma tabela e mesma validacao do conector MCP: o que for respondido pelo ChatGPT ou aqui aparece junto, e nada se perde.
import { api } from "../../data/api.js";
import { ROTEIRO, progresso } from "../../domain/entrevista.js";
import { formatDateTime } from "../../domain/format.js";
import { clear, errorNotice, h, panel, stamp } from "../dom.js";

const ORIGEM = { chat: "ChatGPT (MCP)", portal: "VEOS (tela)", recuperada: "recuperada de conversa de voz" };
const CERTEZA_ROTULO = { confirmado: "Tenho certeza", estimado: "É uma estimativa", nao_sei: "Não sei (fica como lacuna)" };

export async function telaEntrevista(root) {
  const topo = h("div", { class: "stack" });
  const corpo = h("div", { class: "stack" });
  root.append(topo, corpo);

  async function desenhar() {
    let rs;
    try {
      rs = (await api.entrevistaRespostas()).respostas;
    } catch (e) {
      clear(corpo).append(errorNotice(`Não foi possível ler a entrevista: ${e.message}`));
      return;
    }
    const porId = new Map(rs.map((r) => [r.pergunta_id, r]));
    const p = progresso(rs);
    clear(topo).append(panel({ title: `Entrevista da empresa · ${p.respondidas} de ${p.total} perguntas (${p.porcentagem}%)`, subtitle: "Responda no seu ritmo, em qualquer dia: tudo fica salvo e você pode voltar e mudar uma resposta. Também vale o que foi respondido pelo ChatGPT. Não escreva senhas, chaves nem número de cartão." },
      h("p", { class: "field-hint" }, `${p.nao_sei} marcadas como "não sei" · ${p.faltam_obrigatorias.length} obrigatórias ainda sem resposta${p.faltam_obrigatorias.length ? ` (${p.faltam_obrigatorias.join(", ")})` : ""}.`)));

    const aceitar = (id) => { const b = h("button", { class: "btn btn-linha", type: "button" }, "Aceitar esta resposta"); b.addEventListener("click", async () => { b.disabled = true; try { await api.entrevistaAceitar(id); await desenhar(); } catch (e) { b.after(errorNotice(e.message)); b.disabled = false; } }); return b; };
    const todas = ROTEIRO.flatMap((s) => s.perguntas), daVez = todas.find((q) => q.obrigatoria && !porId.has(q.id)) ?? todas.find((q) => !porId.has(q.id));
    clear(corpo).append(...ROTEIRO.map((s) => {
      const ps = p.por_secao.find((x) => x.id === s.id);
      const itens = s.perguntas.map((q) => {
        const r = porId.get(q.id);
        const resposta = h("textarea", { class: "input", rows: "3", maxlength: "4000", placeholder: "Sua resposta, com as suas palavras" }, r?.resposta ?? "");
        const certeza = h("select", { class: "select" }, ...Object.entries(CERTEZA_ROTULO).map(([v, t]) => h("option", { value: v, selected: (r?.certeza ?? "confirmado") === v }, t)));
        const obs = h("input", { class: "input", type: "text", maxlength: "500", autocomplete: "off", placeholder: "Ressalva ou contexto (opcional)", value: r?.observacao ?? "" });
        const saida = h("div", { role: "status" });
        const salvar = h("button", { class: `btn ${q === daVez ? "btn-primary" : "btn-linha"}`, type: "button" }, r ? "Atualizar resposta" : "Salvar resposta");
        salvar.addEventListener("click", async () => {
          salvar.disabled = true;
          clear(saida);
          try {
            await api.entrevistaResponder({ pergunta_id: q.id, resposta: resposta.value, certeza: certeza.value, observacao: obs.value });
            await desenhar();
          } catch (e) {
            saida.append(errorNotice(e.message));
            salvar.disabled = false;
          }
        });
        return h("details", { class: "method", open: !r && q.obrigatoria ? "open" : null },
          h("summary", null, `${q.id} · ${q.pergunta} `, r ? stamp(r.certeza === "nao_sei" ? "Não sei" : "Respondida", r.certeza === "nao_sei" ? "neutral" : "ok") : stamp(q.obrigatoria ? "Obrigatória" : "Pendente", q.obrigatoria ? "warn" : "neutral")),
          q.por_que ? h("p", { class: "field-hint" }, `Por que perguntamos: ${q.por_que}`) : null,
          resposta, h("div", { class: "row" }, certeza, obs), salvar, saida,
          r ? h("p", { class: "field-hint" }, `Última atualização: ${formatDateTime(r.atualizado_em)} · destino: ${q.destino ?? "—"} · origem: ${ORIGEM[r.origem] ?? "ChatGPT"} · versão ${r.versao ?? 1}`) : null,
          r ? h("p", null, r.aceita_em ? stamp(`Aceita em ${formatDateTime(r.aceita_em)}: já pode alimentar os módulos liberados`, "ok") : stamp(r.certeza === "estimado" || r.origem === "recuperada" ? "Precisa do seu aceite antes de valer para os módulos" : "Ainda não aceita", "warn"), " ", r.aceita_em ? null : aceitar(q.id)) : null);
      });
      return panel({ title: `${s.titulo} · ${ps.respondidas}/${ps.total}`, subtitle: s.intro }, h("div", { class: "stack-s" }, itens));
    }));
  }
  await desenhar();
}
