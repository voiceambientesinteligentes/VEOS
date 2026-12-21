// TOUR GUIADO do primeiro acesso: um passo por vez, com andamento "12/83". Um passo pode ser uma pergunta (grava na entrevista),
// uma ação (configurar algo numa tela; o sistema percebe quando está feito) ou um "+ adicionar" opcional (nada é cadastrado por nós).
import { api } from "../../data/api.js";
import { montarPassos, resumoDoTour, statusDosPassos } from "../../domain/tour.js";
import { clear, errorNotice, h, panel, stamp } from "../dom.js";

const CERTEZAS = [["confirmado", "Tenho certeza"], ["estimado", "É uma estimativa"], ["nao_sei", "Não sei ainda"]];
const botao = (t, tom = "ghost") => h("button", { class: `btn btn-${tom}`, type: "button" }, t);
const ICONE = { feito: "✓", pulado: "↷", pendente: "○" };

export async function telaTour(root, eu) {
  const passos = montarPassos();
  const caixa = h("div", { class: "stack" });
  root.append(caixa);
  let foco = null; // índice escolhido na lista; senão, o primeiro pendente
  let respostas = new Map();

  async function carregar() {
    const [t, r] = await Promise.all([api.tourEstado(), api.entrevistaRespostas()]);
    respostas = new Map(r.respostas.map((x) => [x.pergunta_id, x]));
    return { t, status: statusDosPassos(passos, { respondidas: [...respostas.keys()], progresso: t.progresso, sinais: t.sinais }) };
  }

  async function desenhar() {
    let estado;
    try { estado = await carregar(); } catch (e) { clear(caixa).append(errorNotice(`Não foi possível carregar o tour: ${e.message}`)); return; }
    const { status } = estado;
    const res = resumoDoTour(status);
    const idx = foco ?? res.atual;
    clear(caixa);
    const feitosNum = res.feitos;
    caixa.append(h("div", { class: "stack-s" },
      h("div", { class: "row" }, h("strong", null, `${feitosNum}/${res.total}`), h("span", { class: "field-hint" }, ` passos feitos${res.pulados ? ` · ${res.pulados} pulados para depois` : ""}${res.opcionaisAbertos ? ` · ${res.opcionaisAbertos} opcionais (+ quando precisar)` : ""}`)),
      h("progress", { max: String(res.total), value: String(feitosNum), "aria-label": `${feitosNum} de ${res.total} passos` })));

    const depois = botao("Continuar depois");
    depois.addEventListener("click", async () => { try { await api.tourDispensar(1); sessionStorage.setItem("tour_checado", "1"); location.hash = "#/hoje"; } catch (e) { caixa.append(errorNotice(e.message)); } });
    caixa.append(h("div", { class: "row" }, depois, h("span", { class: "field-hint" }, "Tudo o que você fez fica salvo. O tour volta amanhã e fica sempre em Hoje → Tour guiado.")));

    if (idx === null || idx === undefined) {
      const fim = botao("Concluir e entrar no VEOS", "primary");
      fim.addEventListener("click", async () => { fim.disabled = true; try { await api.tourConcluir(); sessionStorage.setItem("tour_checado", "1"); location.hash = "#/hoje"; } catch (e) { caixa.append(errorNotice(e.message)); fim.disabled = false; } });
      caixa.append(panel({ title: "Tudo preenchido", subtitle: "Os passos obrigatórios estão feitos." }, h("p", null, "O VEOS já tem o que precisa para funcionar. Os \"+ adicionar\" ficam para quando você precisar, em Financeiro e Operação."), fim));
      caixa.append(lista(status, res));
      return;
    }

    const p = status[idx];
    const saida = h("div", { role: "status" });
    const proximo = async () => { foco = null; await desenhar(); };
    const registrar = async (estadoPasso) => { await api.tourPasso(p.id, estadoPasso); await proximo(); };
    const ir = (nova) => { foco = Math.max(0, Math.min(status.length - 1, nova)); desenhar(); };
    const nav = h("div", { class: "row" });
    const voltar = botao("← Voltar");
    voltar.addEventListener("click", () => ir(idx - 1));
    nav.append(voltar);

    let corpo;
    if (p.tipo === "inicio") {
      const ok = botao("Começar", "primary");
      ok.addEventListener("click", async () => { try { await registrar("concluido"); } catch (e) { saida.append(errorNotice(e.message)); } });
      corpo = h("div", { class: "stack-s" }, h("p", null, p.texto), ok);
    } else if (p.tipo === "pergunta") {
      const r = respostas.get(p.pergunta_id);
      const resposta = h("textarea", { class: "input", rows: "4", maxlength: "4000", placeholder: "Responda com as suas palavras" }, r?.resposta ?? "");
      const certeza = h("select", { class: "select" }, ...CERTEZAS.map(([v, t]) => h("option", { value: v, selected: (r?.certeza ?? "confirmado") === v ? "selected" : null }, t)));
      const salvar = botao("Salvar e continuar", "primary");
      salvar.addEventListener("click", async () => {
        salvar.disabled = true; clear(saida);
        try { await api.entrevistaResponder({ pergunta_id: p.pergunta_id, resposta: resposta.value, certeza: certeza.value, observacao: "" }); await proximo(); } catch (e) { saida.append(errorNotice(e.message)); salvar.disabled = false; }
      });
      const pular = botao("Pular por agora");
      pular.addEventListener("click", async () => { try { await registrar("pulado"); } catch (e) { saida.append(errorNotice(e.message)); } });
      corpo = h("div", { class: "stack-s" }, p.texto ? h("p", { class: "field-hint" }, `Por que perguntamos: ${p.texto}`) : null, resposta, h("label", { class: "field" }, h("span", { class: "field-label" }, "Quanta certeza"), certeza), h("div", { class: "row" }, salvar, pular));
    } else {
      const abrir = botao(p.tipo === "mais" ? "+ Adicionar agora" : "Abrir a tela", "primary");
      abrir.addEventListener("click", () => { location.hash = p.rota; });
      const feito = botao("Já fiz");
      feito.addEventListener("click", async () => { try { await registrar("concluido"); } catch (e) { saida.append(errorNotice(e.message)); } });
      const depois = botao(p.opcional ? "Deixar para depois" : "Pular por agora");
      depois.addEventListener("click", async () => { try { await registrar("pulado"); } catch (e) { saida.append(errorNotice(e.message)); } });
      corpo = h("div", { class: "stack-s" }, h("p", null, p.texto), p.opcional ? h("p", { class: "field-hint" }, "Opcional: o VEOS funciona sem isto. Você pode voltar aqui quando precisar.") : h("p", { class: "field-hint" }, "O VEOS percebe sozinho quando isto estiver feito."), h("div", { class: "row" }, abrir, feito, depois));
    }

    caixa.append(panel({ title: `${p.bloco}`, subtitle: `Passo ${idx + 1} de ${res.total}${p.opcional ? " · opcional" : ""}` }, h("h3", null, p.tipo === "pergunta" ? p.titulo : p.titulo), corpo, saida, nav));
    caixa.append(lista(status, res, idx));
  }

  function lista(status, res, atual = -1) {
    const grupos = new Map();
    status.forEach((s, i) => { (grupos.get(s.bloco) ?? grupos.set(s.bloco, []).get(s.bloco)).push([s, i]); });
    return h("details", { class: "method" }, h("summary", null, "Ver todos os passos"),
      ...[...grupos.entries()].map(([bloco, xs]) => h("div", { class: "stack-s" }, h("h3", null, `${bloco} (${xs.filter(([s]) => s.estado === "feito").length}/${xs.length})`),
        h("ul", { class: "list-plain" }, xs.map(([s, i]) => { const b = h("button", { class: "btn btn-ghost", type: "button" }, `${ICONE[s.estado]} ${s.titulo.slice(0, 90)}`); b.addEventListener("click", () => { foco = i; desenhar(); }); return h("li", null, b, i === atual ? stamp("agora", "live") : null); })))));
  }

  await desenhar();
}
