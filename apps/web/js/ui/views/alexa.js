// ALEXA POR CLIENTE (#/alexa): a implantacao da Alexa de cada casa. Digita o cliente e os ambientes, o VEOS cria o e-mail da
// VOICE (guardado na ficha do cliente), o link do cadastro e o roteiro com os nomes e rotinas padrao; "Salvar" guarda
// a implantacao no setor Tecnologia (registro implantacao_alexa, sem senha). A conta na Amazon (captcha e SMS) e do Fernando.
import { api } from "../../data/api.js";
import { AMBIENTES_PADRAO, roteiroAlexa, TIPOS_DISPOSITIVO } from "../../domain/alexa_padrao.js";
import { clear, errorNotice, field, h, panel, stamp } from "../dom.js";

const ESTADOS = [["planejada", "Planejada"], ["roteiro_pronto", "Roteiro pronto"], ["instalada", "Instalada"], ["conferida", "Conferida"], ["entregue", "Entregue"]];
const EXEMPLO = "Sala: luz, cortina, tv, som\nCozinha: luz\nSuíte: luz, cortina, ar";

/** "Sala: luz, tv" por linha -> [{nome, dispositivos}] (sem DOM, testavel). */
export function lerAmbientes(texto) {
  return String(texto ?? "").split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const [nome, resto = ""] = l.split(":");
    return { nome: nome.trim(), dispositivos: resto.split(/[,;]/).map((x) => x.trim()).filter(Boolean) };
  }).filter((a) => a.nome);
}

export async function telaAlexa(root) {
  const lista = h("div", { class: "stack-s", "aria-live": "polite" });
  const saida = h("div", { class: "stack-s", "aria-live": "polite" });

  const cliente = h("input", { class: "input", id: "alx-cliente", placeholder: "Nome do cliente (ex.: João Silva)", autocomplete: "off" });
  const dona = h("select", { class: "select", id: "alx-dona" }, h("option", { value: "Cliente" }, "Cliente"), h("option", { value: "VOICE" }, "VOICE"));
  const amb = h("textarea", { class: "input", id: "alx-amb", rows: "5", placeholder: EXEMPLO });
  const gerar = h("button", { class: "btn btn-primary", type: "button" }, "Gerar e-mail e roteiro");
  const salvar = h("button", { class: "btn btn-ghost", type: "button", disabled: true }, "Salvar implantação");
  let ultimo = null;

  async function carregar() {
    let existentes;
    try {
      const r = await api.setorFiltrado("tecnologia", { tipo: "implantacao_alexa", limite: 100 });
      existentes = r.registros ?? [];
    } catch (e) { clear(lista).append(errorNotice(e.message)); return; }
    clear(lista);
    if (!existentes.length) { lista.append(h("p", { class: "result-empty" }, "Nenhuma implantação ainda. Preencha acima e gere a primeira.")); return; }
    for (const r of existentes) {
      const sel = h("select", { class: "select", "aria-label": `Situação de ${r.dados?.cliente ?? r.titulo}` }, ESTADOS.map(([v, t]) => h("option", { value: v, selected: v === r.estado }, t)));
      sel.addEventListener("change", async () => { sel.disabled = true; try { await api.alterarRegistro(r.id, { setor: "tecnologia", estado: sel.value }); } catch (e) { sel.value = r.estado; lista.prepend(errorNotice(e.message)); } finally { sel.disabled = false; } });
      lista.append(h("div", { class: "row" }, h("strong", null, r.dados?.cliente ?? r.titulo), h("span", { class: "field-hint" }, r.dados?.email_conta ?? "sem e-mail"), stamp(`conta: ${r.dados?.conta_dona ?? "—"}`, "neutral"), sel));
    }
  }

  // o e-mail nasce no servidor: acha o cliente (ou cadastra) e guarda o endereco na ficha; so pergunta se ha um parecido
  async function fazer(extra = {}) {
    clear(saida);
    const nome = cliente.value.trim(), ambientes = lerAmbientes(amb.value);
    if (!nome) return saida.append(errorNotice("Informe o nome do cliente."));
    gerar.disabled = true;
    try {
      const mail = await api.emailContaCriar({ nome, ...extra });
      if (mail.precisa_escolher) {
        return saida.append(h("p", null, h("strong", null, mail.pergunta)), h("div", { class: "row" },
          mail.opcoes.map((o) => h("button", { class: "btn btn-ghost", type: "button", onclick: () => fazer({ cliente_id: o.cliente_id }) }, `É ${o.nome}${o.cidade ? `, de ${o.cidade}` : ""}`)),
          h("button", { class: "btn btn-ghost", type: "button", onclick: () => fazer({ cadastrar_novo: true }) }, "É outro cliente")));
      }
      const rot = roteiroAlexa({ cliente: mail.cliente.nome, ambientes, conta: dona.value === "VOICE" ? "voice" : "cliente", email: mail.email_da_voice });
      ultimo = { nome: mail.cliente.nome, mail, rot, ambientes };
      salvar.disabled = false;
      const copiar = h("button", { class: "btn btn-ghost btn-mini", type: "button" }, "Copiar roteiro");
      copiar.addEventListener("click", async () => { try { await navigator.clipboard.writeText(rot.markdown); copiar.textContent = "Copiado ✓"; } catch { copiar.textContent = "Não consegui copiar"; } });
      saida.append(panel({ title: "E-mail da conta Amazon" },
        h("p", null, h("strong", null, mail.email_da_voice), " ", h("a", { class: "btn btn-ghost btn-mini", href: mail.cadastro_amazon, target: "_blank", rel: "noopener noreferrer" }, "Abrir cadastro da Amazon")),
        h("p", { class: "field-hint" }, mail.ja_existia ? "Já existia, na ficha de " : mail.cliente_novo ? "Cliente novo cadastrado: " : "Guardado na ficha de ", h("a", { href: mail.link }, mail.cliente.nome), "."),
        h("p", { class: "field-hint" }, "O código da Amazon aparece em ", h("a", { href: `#/emails-clientes?busca=${encodeURIComponent(mail.email_da_voice)}` }, "E-mails dos clientes"), " em alguns minutos. O captcha e o código do SMS são seus.")),
        panel({ title: `Roteiro: ${rot.dispositivos.length} dispositivos e ${rot.rotinas.length} rotinas`, actions: copiar },
          h("pre", { class: "mono alexa-roteiro" }, rot.markdown)));
    } catch (e) { saida.append(errorNotice(e.message)); } finally { gerar.disabled = false; }
  }
  gerar.addEventListener("click", () => fazer());

  salvar.addEventListener("click", async () => {
    if (!ultimo) return;
    salvar.disabled = true;
    try {
      const { nome, mail, rot, ambientes } = ultimo;
      await api.criarRegistro({ setor: "tecnologia", tipo: "implantacao_alexa", titulo: `Alexa · ${nome}`.slice(0, 200), estado: "roteiro_pronto", responsavel: "programador_automacao",
        dados: { cliente: nome, conta_dona: dona.value, email_conta: mail.email_da_voice, ambientes: ambientes.map((a) => `${a.nome}: ${a.dispositivos.join(", ")}`).join("\n"), rotinas_aplicadas: rot.rotinas.map((r) => r.nome).join(", ") } });
      salvar.textContent = "Salvo ✓";
      await carregar();
    } catch (e) { salvar.disabled = false; saida.prepend(errorNotice(e.message)); }
  });

  root.append(h("div", { class: "stack" },
    panel({ title: "Nova implantação", subtitle: "Nomes e rotinas padrão da VOICE: o roteiro sai pronto para montar a casa." },
      h("div", { class: "stack-s" },
        field("alx-cliente", "Cliente", cliente), field("alx-dona", "Dona da conta Amazon", dona),
        field("alx-amb", "Ambientes e dispositivos (um ambiente por linha)", amb, `Dispositivos aceitos: ${Object.keys(TIPOS_DISPOSITIVO).join(", ")}. Ambientes comuns: ${AMBIENTES_PADRAO.slice(0, 6).join(", ")}…`),
        h("div", { class: "row" }, gerar, salvar)), saida),
    panel({ title: "Implantações", subtitle: "Uma por casa. Nunca guarde senha aqui." }, lista)));
  await carregar();
}
