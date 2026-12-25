// BACKUP DA CASA (aba da pasta do imovel): o que a Alexa tem, o que a central tem e o par de cada aparelho. Uma frase diz se esta
// completo e o que falta; o resto abre so quando a pessoa quer. "Refazer em outra conta" vira uma lista de passos para marcar.
import { ajustarPar, backupVazio, CAMPOS_BACKUP, concluirMigracao, documentoDoBackup, idadeDoBackup, BACKUP_VALE_DIAS, linhaVazia, naAlexa, parResolvido, PARTES, roteiroDeMigracao, situacaoDoBackup, usaAlexa } from "../../domain/casa_backup.js";
import { itemVazio, PARES } from "../../domain/instalacao.js";
import { clear, errorNotice, field, h } from "../dom.js";

const hoje = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const dataBR = (d) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "");
const botao = (texto, cls = "ghost", ao = null) => { const b = h("button", { class: `btn btn-${cls}`, type: "button" }, texto); if (ao) b.addEventListener("click", ao); return b; };
const NOME_PAR = { confirmado: "Confirmado", provavel: "Provável", sem_par: "Sem par", fora: "Só na origem" };
const TITULO = { sem: "Esta casa ainda não tem backup", incompleto: "Backup incompleto", completo: "Backup completo" };
const DATAS = new Set(["central_backup_em", "feito_em"]);
const frase = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** ctx: { ficha(): ficha atual, trocar(ficha), d(): dossie, editar, salvar(agora), irPara(aba), tela: estado que sobrevive ao redesenho } */
export function verBackupCasa(ctx) {
  const raiz = h("div", { class: "stack" }), { editar, tela } = ctx;
  tela.abertos ??= new Set();
  const copia = () => { const f = ctx.ficha(); f.backup ??= backupVazio(); return f.backup; };
  const guardar = () => { ctx.salvar(); desenhar(); };
  const dobra = (id, nome, lado, ...conteudo) => {
    const el = h("details", { class: "in-fase", open: tela.abertos.has(id) }, h("summary", null, h("strong", null, nome), h("span", { class: "muted" }, lado)), conteudo);
    el.addEventListener("toggle", () => { if (el.open) tela.abertos.add(id); else tela.abertos.delete(id); });
    return el;
  };
  const abrirEditor = (chave) => { tela.editando = tela.editando === chave ? null : chave; desenhar(); raiz.querySelector(".in-editor")?.querySelector("input,textarea,select")?.focus({ preventScroll: true }); raiz.querySelector(".in-editor")?.scrollIntoView({ block: "nearest" }); };

  /** Formulario curto dentro da lista: salva e fecha. campos = [chave, rotulo, elemento, dica]. */
  function editor(chave, campos, aoSalvar, aoTirar) {
    const saida = h("div", { role: "status" });
    for (const [, , el] of campos) el.disabled = !editar;
    const f = h("form", { class: "stack-s in-editor" }, h("div", { class: "form-grid" }, campos.map(([k, r, el, dica]) => { el.id = `bk-${k}`; const c = field(el.id, r, el, dica); if (el.tagName === "TEXTAREA") c.classList.add("in-largo"); return c; })),
      h("div", { class: "row" }, editar ? h("button", { class: "btn btn-primary", type: "submit" }, "Salvar") : null, botao("Fechar", "ghost", () => abrirEditor(chave)), editar && aoTirar ? botao("Retirar", "ghost", aoTirar) : null), saida);
    f.addEventListener("submit", async (e) => { e.preventDefault(); clear(saida); const erro = await aoSalvar(Object.fromEntries(campos.map(([k, , el]) => [k, el.value.trim()]))); if (erro) saida.append(errorNotice(erro)); });
    return f;
  }
  const texto = (v, linhas = 1, extra = {}) => linhas > 1 ? h("textarea", { class: "textarea", rows: linhas, value: v ?? "", ...extra }) : h("input", { class: "input", type: "text", autocomplete: "off", value: v ?? "", ...extra });

  // ---- situacao
  function verSituacao(s) {
    const f = ctx.ficha(), idade = idadeDoBackup(f, hoje()), k = ctx.d().instalacao;
    const documento = () => { const u = URL.createObjectURL(new Blob([documentoDoBackup({ titulo: k.imovel.nome, cliente: k.cliente.nome, ficha: f, arquivos: ctx.d().arquivos, hoje: hoje() })], { type: "text/html" })), a = h("a", { href: u, download: `backup-${k.codigo}.html` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
    return h("section", { class: `in-situacao ${s.estado}` }, h("h2", null, TITULO[s.estado]),
      s.faltas.length ? h("ul", null, s.faltas.map((x) => h("li", null, frase(x)))) : h("p", null, "Os dois lados estão guardados e cada aparelho tem par."),
      idade !== null && idade > BACKUP_VALE_DIAS ? h("p", { class: "notice" }, `A Alexa foi lida há ${idade} dias. Vale conferir de novo.`) : null,
      h("div", { class: "row" }, s.estado !== "sem" ? botao("Baixar documento", "ghost", documento) : null, s.usa_alexa && s.estado !== "sem" ? botao(f.migracao ? "Continuar a troca de conta" : "Refazer em outra conta", "ghost", () => { tela.migrar = true; desenhar(); }) : null,
        editar && s.faltas.some((x) => x.startsWith("anexar")) ? botao("Anexar arquivo da central", "ghost", () => ctx.irPara("arquivos")) : null));
  }

  // ---- conta e central
  function verConta() {
    const b = ctx.ficha().backup ?? backupVazio();
    return dobra("conta", "Conta e central", b.conta || "não anotada", h("div", { class: "form-grid" }, CAMPOS_BACKUP.map(([k, r, max, dica]) => {
      const el = texto(b[k], k === "faltou" ? 2 : 1, { id: `bk-c-${k}`, maxlength: max, ...(DATAS.has(k) ? { type: "date" } : k === "total_alexa" ? { inputmode: "numeric" } : {}) });
      el.disabled = !editar;
      el.addEventListener("change", () => { copia()[k] = el.value.trim(); guardar(); });
      return field(el.id, r, el, dica);
    })), b.contas_anteriores?.length ? h("p", { class: "field-hint" }, `Contas anteriores: ${b.contas_anteriores.map((c) => `${c.conta}${c.ate ? ` (até ${dataBR(c.ate)})` : ""}`).join("; ")}`) : null);
  }

  // ---- aparelhos: Alexa x central
  function verPares(s) {
    const itens = ctx.ficha().itens.filter((i) => naAlexa(i) || i.entidade), abertos = itens.filter((i) => naAlexa(i) && !parResolvido(i)), mostrar = tela.todos || !abertos.length ? itens : abertos;
    const linha = (i) => {
      const chave = `par:${i.uid}`, b = h("button", { class: "in-item", type: "button", "aria-expanded": String(tela.editando === chave) }, h("span", { class: `in-bola ${parResolvido(i) ? "ok" : i.par === "provavel" ? "" : "falha"}`, "aria-hidden": "true" }),
        h("span", null, h("strong", null, i.alexa_nome || i.nome), h("small", null, [i.entidade_nome || i.origem_nome, i.entidade, i.canal && `tecla ${i.canal}`, i.ambiente, i.origem].filter(Boolean).join(" · "))), h("span", { class: "in-item-lado" }, NOME_PAR[i.par] ?? "Não conferido"));
      b.addEventListener("click", () => abrirEditor(chave));
      return tela.editando === chave ? [b, editorPar(i, chave)] : [b];
    };
    return dobra("pares", "Aparelhos: Alexa e central", `${s.com_par} de ${s.aparelhos} com par`,
      itens.length && abertos.length ? h("div", { class: "row" }, botao(tela.todos ? "Ver só os que faltam" : `Ver todos (${itens.length})`, "ghost", () => { tela.todos = !tela.todos; desenhar(); })) : null,
      h("div", { class: "in-lista" }, mostrar.slice(0, tela.mais ? 400 : 60).flatMap(linha)), !tela.mais && mostrar.length > 60 ? botao(`Mostrar mais ${mostrar.length - 60}`, "ghost", () => { tela.mais = true; desenhar(); }) : null,
      itens.length ? null : h("p", { class: "result-empty" }, "Nenhum aparelho copiado ainda."),
      tela.editando === "par:novo" ? editorPar(null, "par:novo") : editar ? botao("Adicionar aparelho", "ghost", () => abrirEditor("par:novo")) : null);
  }
  function editorPar(i, chave) {
    const v = i ?? itemVazio({ ambiente: "" }), par = h("select", { class: "select" }, PARES.map(([k, r]) => h("option", { value: k, selected: k === v.par }, k ? r : "Ainda não conferido")));
    const campos = [["alexa_nome", "Nome na Alexa", texto(v.alexa_nome)], ["alexa_comando", "Frase que funciona", texto(v.alexa_comando)], ["ambiente", "Cômodo", texto(v.ambiente === "Definir ambiente" ? "" : v.ambiente)], ["canal", "Tecla ou canal", texto(v.canal, 1, { placeholder: "L2" })],
      ["entidade_nome", "Nome na central", texto(v.entidade_nome)], ["entidade", "Código na central", texto(v.entidade, 1, { placeholder: "light.sala", spellcheck: "false" })], ["origem", "Aplicativo ou skill de origem", texto(v.origem)], ["origem_nome", "Nome no aplicativo de origem", texto(v.origem_nome)], ["par", "Par", par, "Confirmado só depois de falar com a Alexa e ver o aparelho certo mudar."]];
    return editor(chave, campos, async (x) => {
      const f = ctx.ficha(), antes = structuredClone(f.itens);
      if (!x.alexa_nome && !v.nome) return "Diga o nome que aparece na Alexa.";
      let alvo = i && f.itens.find((y) => y.uid === i.uid);
      if (!alvo) { alvo = itemVazio({ nome: x.alexa_nome }); f.itens.push(alvo); }
      Object.assign(alvo, x, { ambiente: x.ambiente || "Definir ambiente" });
      const quis = alvo.par; alvo.par = ajustarPar(alvo);
      if (naAlexa(alvo)) copia().usa_alexa = true;
      if (!(await ctx.salvar(true))) { f.itens = antes; return ctx.erro() ?? "Não salvou."; }
      tela.editando = null; desenhar();
      if (quis !== alvo.par) ctx.dizer(quis === "fora" ? "Ficou sem par: falta o aplicativo de origem e o nome lá" : "Ficou sem confirmar: falta o código da central");
      return null;
    }, i ? () => { if (!confirm(`Retirar ${v.alexa_nome || v.nome}? As revisões anteriores continuam guardadas.`)) return; const f = ctx.ficha(); f.itens = f.itens.filter((y) => y.uid !== i.uid); tela.editando = null; guardar(); } : null);
  }

  // ---- rotinas, grupos, cenas, Echos, skills, central
  function verParte(p) {
    const b = ctx.ficha().backup ?? backupVazio(), linhas = b.partes[p.id], lida = b.lidas[p.id];
    const salvarLinha = (uid) => async (x) => {
      if (!x.nome) return "Diga o nome.";
      const l = copia().partes[p.id];
      if (uid) Object.assign(l.find((y) => y.uid === uid), x); else l.push({ ...linhaVazia(p.id), ...x });
      tela.editando = null; guardar(); return null;
    };
    const campos = (l) => p.campos.map(([k, r, max, n]) => [k, r, texto(l[k], n ?? 1, { maxlength: max })]);
    const marca = h("input", { type: "checkbox", checked: Boolean(lida), disabled: !editar });
    marca.addEventListener("change", () => { const c = copia(); if (marca.checked) { c.lidas[p.id] = hoje(); if (p.lado === "alexa") { c.usa_alexa = true; c.feito_em ||= hoje(); } } else delete c.lidas[p.id]; guardar(); });
    return dobra(p.id, p.nome, `${linhas.length}${lida ? ` · conferido em ${dataBR(lida)}` : " · falta conferir"}`,
      h("p", { class: "field-hint" }, p.onde),
      linhas.length ? h("div", { class: "in-lista" }, linhas.flatMap((l) => {
        const chave = `${p.id}:${l.uid}`, item = h("button", { class: "in-item in-item-simples", type: "button", "aria-expanded": String(tela.editando === chave) }, h("span", null, h("strong", null, l.nome), h("small", { class: "in-corta" }, p.campos.slice(1).map(([k]) => l[k]).filter(Boolean).join(" · ").replace(/\n/g, " "))));
        item.addEventListener("click", () => abrirEditor(chave));
        return tela.editando === chave ? [item, editor(chave, campos(l), salvarLinha(l.uid), () => { const c = copia(); c.partes[p.id] = c.partes[p.id].filter((y) => y.uid !== l.uid); tela.editando = null; guardar(); })] : [item];
      })) : null,
      tela.editando === `${p.id}:novo` ? editor(`${p.id}:novo`, campos({}), salvarLinha(null)) : editar ? botao("Adicionar", "ghost", () => abrirEditor(`${p.id}:novo`)) : null,
      h("label", { class: "in-marca" }, marca, h("span", null, linhas.length ? "Li até o fim: está tudo aqui" : "Conferi: esta casa não tem")));
  }

  // ---- refazer em outra conta
  function verMigracao(s) {
    const f = ctx.ficha(), r = roteiroDeMigracao(f), m = f.migracao, voltar = botao("‹ Voltar ao backup", "ghost", () => { tela.migrar = false; desenhar(); });
    const conta = texto(m?.conta_nova, 1, { id: "mg-conta", type: "email", placeholder: "E-mail da conta nova" });
    conta.disabled = !editar;
    const comecar = () => { const g = ctx.ficha(); g.migracao ??= { conta_nova: "", iniciada_em: hoje(), por: ctx.d().eu ?? "", feitos: {} }; return g.migracao; };
    conta.addEventListener("change", () => { comecar().conta_nova = conta.value.trim(); guardar(); });
    const concluir = () => {
      const g = ctx.ficha();
      if (!g.migracao?.conta_nova) { ctx.dizer("Escreva o e-mail da conta nova"); return conta.focus(); }
      if (!confirm(`${r.feitos < r.total ? `Ainda faltam ${r.total - r.feitos} passos. ` : ""}Concluir a troca? A conta ${g.migracao.conta_nova} passa a valer e a antiga fica no histórico.`)) return undefined;
      ctx.trocar(concluirMigracao(g, hoje())); tela.migrar = false; guardar(); return undefined;
    };
    return [h("div", { class: "row" }, voltar), h("section", { class: "in-situacao" }, h("h2", null, "Refazer em outra conta"), h("p", null, `${r.feitos} de ${r.total} passos feitos.${r.conta_atual ? ` Conta de hoje: ${r.conta_atual}.` : ""}`),
      s.faltas.length ? h("p", { class: "notice" }, `O backup está incompleto. Falta ${s.faltas.join("; ")}.`) : null, field("mg-conta", "Conta nova", conta)),
    ...r.fases.map((fase) => { const feitos = fase.passos.filter((p) => p.feito).length;
      return dobra(`mg-${fase.id}`, fase.nome, `${feitos} de ${fase.passos.length}`, fase.passos.map((p) => {
        const c = h("input", { type: "checkbox", checked: p.feito, disabled: !editar });
        c.addEventListener("change", () => { const x = comecar(); if (c.checked) x.feitos[p.id] = { em: hoje(), por: ctx.d().eu ?? "" }; else delete x.feitos[p.id]; guardar(); });
        return h("label", { class: "in-marca" }, c, h("span", null, p.texto, p.detalhe ? h("small", { class: "in-resposta" }, p.detalhe) : null));
      })); }),
    editar ? h("div", { class: "row" }, botao("Concluir a troca", "primary", concluir), m ? botao("Cancelar a troca", "ghost", () => { if (!confirm("Cancelar a troca de conta? O que foi marcado aqui será desmarcado; o backup continua igual.")) return; ctx.trocar({ ...ctx.ficha(), migracao: null }); tela.migrar = false; guardar(); }) : null) : null];
  }

  function desenhar() {
    const f = ctx.ficha(), s = situacaoDoBackup(f, ctx.d().arquivos);
    if (tela.migrar) { clear(raiz).append(...verMigracao(s).filter(Boolean)); return; }
    const alexa = usaAlexa(f);
    clear(raiz).append(...[verSituacao(s), alexa || f.backup ? verConta() : null, verPares(s), ...PARTES.filter((p) => alexa || p.lado === "central").map(verParte),
      !alexa && editar ? h("div", { class: "row" }, botao("Esta casa também usa Alexa", "ghost", () => { copia().usa_alexa = true; guardar(); })) : null].filter(Boolean));
  }
  desenhar();
  return raiz;
}
