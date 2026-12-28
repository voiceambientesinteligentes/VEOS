// E-MAILS DOS CLIENTES (#/emails-clientes, 28/12/2026, pedido do Fernando): a caixa unica. Uma linha por casa, com o endereco da
// VOICE, o que chegou nele e o codigo da Amazon a vista. "+ Novo e-mail" pede so o nome OU o predio e o numero: o VEOS acha (ou
// cadastra) o cliente, cria o endereco e guarda na ficha, sem confirmar. So pergunta quando ja existe um cliente parecido.
// So leitura: as mensagens continuam no Gmail da VOICE. Senha da conta nunca entra aqui.
import { api } from "../../data/api.js";
import { formatDateTime } from "../../domain/format.js";
import { abreForm } from "../abre_form.js";
import { clear, errorNotice, field, h, panel, por, stamp } from "../dom.js";
import { icone } from "../icones.js";

const PERIODOS = [["2", "2 dias"], ["7", "7 dias"], ["30", "30 dias"], ["90", "90 dias"]];
const ESPERA = 15_000, TENTATIVAS = 12; // procurar o codigo: de 15 em 15 segundos, por ate 3 minutos

function botaoCopiar(texto, rotulo, classe = "btn btn-ghost btn-mini") {
  const b = h("button", { class: classe, type: "button" }, rotulo);
  b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(texto); b.textContent = "Copiado ✓"; } catch { b.textContent = "Selecione e copie"; } setTimeout(() => { b.textContent = rotulo; }, 2000); });
  return b;
}
/** O endereco so quebra no "@": no celular nenhuma palavra parte ao meio. */
const endereco = (e) => { const [antes, depois] = String(e).split("@"); return [antes, h("wbr"), `@${depois}`]; };
const quem = (de) => String(de ?? "").replace(/<[^>]*>/g, "").replace(/"/g, "").trim() || String(de ?? "");

function mensagem(m) {
  const corpo = h("p", { class: "alexa-roteiro" }, String(m.trecho ?? "").trim() || "(sem texto)");
  const ler = h("button", { class: "btn btn-linha btn-mini", type: "button" }, "Ler inteiro");
  ler.addEventListener("click", async () => {
    ler.disabled = true;
    try {
      const { mensagens = [] } = await api.emailConversa(m.thread_id);
      corpo.textContent = String(mensagens.at(-1)?.texto ?? m.trecho ?? "").trim() || "(sem texto)";
      ler.remove();
    } catch (e) { ler.disabled = false; ler.after(errorNotice(e.message)); }
  });
  return h("li", { class: "caixa-cli-msg" }, h("p", null, h("strong", null, m.assunto), m.nao_lida ? stamp("novo", "warn") : null), h("p", { class: "field-hint" }, `${quem(m.de)} · ${formatDateTime(m.em)}`), corpo, /^simulada/.test(m.thread_id) ? null : h("div", { class: "row" }, ler));
}

function linhaDoCodigo(c) {
  return h("p", { class: `caixa-cli-codigo${c.vale ? "" : " vencido"}` }, h("span", null, "Código"), h("strong", { class: "mono" }, c.valor), h("span", { class: "field-hint" }, c.vale ? `chegou ${formatDateTime(c.em)}` : `de ${formatDateTime(c.em)}, já deve ter vencido`), botaoCopiar(c.valor, "Copiar"));
}

function linhaDaCaixa(k) {
  const dentro = h("div", { class: "stack-s caixa-cli-dentro", hidden: true },
    h("div", { class: "row" }, botaoCopiar(k.endereco, "Copiar o e-mail"), k.cliente ? h("a", { class: "btn btn-ghost btn-mini", href: `#/clientes/${k.cliente.id}` }, "Abrir a ficha") : null),
    k.mensagens.length ? h("ul", { class: "list-plain caixa-cli-msgs" }, k.mensagens.map(mensagem)) : h("p", { class: "result-empty" }, "Nada chegou neste endereço no período."));
  const topo = h("button", { class: "caixa-cli-topo", type: "button", "aria-expanded": "false" },
    h("strong", null, k.cliente?.nome ?? "Sem cadastro"), h("small", { class: "caixa-cli-end" }, endereco(k.endereco)),
    h("span", { class: "caixa-cli-lado" }, k.nao_lidas ? stamp(`${k.nao_lidas} novo${k.nao_lidas > 1 ? "s" : ""}`, "warn") : null, h("small", null, k.ultima_em ? formatDateTime(k.ultima_em) : "nada no período")), icone("seta"));
  topo.addEventListener("click", () => { dentro.hidden = !dentro.hidden; topo.setAttribute("aria-expanded", String(!dentro.hidden)); });
  return h("li", { class: "caixa-cli" }, topo, k.codigo ? linhaDoCodigo(k.codigo) : null, dentro); // o codigo fica sempre logo abaixo do nome
}

/** "+ Novo e-mail": pergunta so quando ha um cliente parecido. aoCriar(r) atualiza a lista; aoProcurar(endereco, saida) espera o codigo. */
function formularioNovo(aoCriar, aoProcurar) {
  const inp = (id, dica, extra = {}) => h("input", { class: "input", id, type: "text", autocomplete: "off", placeholder: dica, ...extra });
  const c = { nome: inp("ec-nome", "João Silva"), imovel: inp("ec-imovel", "Costa Azul 1201"), telefone: inp("ec-tel", "(47) 99999-0000", { inputmode: "tel" }) };
  const criar = h("button", { class: "btn btn-primary", type: "submit" }, "Criar e-mail"), saida = h("div", { class: "stack-s", "aria-live": "polite" });
  const form = h("form", { class: "stack-s", novalidate: true },
    h("div", { class: "form-grid" }, field("ec-nome", "Nome do cliente", c.nome), field("ec-imovel", "Prédio e apartamento", c.imovel), field("ec-tel", "Telefone", c.telefone, "Se já tiver. Pode completar depois.")), h("div", { class: "row" }, criar));

  async function enviar(extra = {}) {
    clear(saida);
    const d = { ...Object.fromEntries(Object.entries(c).map(([k, el]) => [k, el.value.trim()]).filter(([, v]) => v)), ...extra };
    if (!d.nome && !d.imovel) return saida.append(errorNotice("Escreva o nome do cliente ou o prédio e o número do apartamento."));
    criar.disabled = true; criar.textContent = "Criando…";
    try {
      const r = await api.emailContaCriar(d);
      if (r.precisa_escolher) return perguntar(r);
      form.hidden = true;
      pronto(r);
      aoCriar(r);
    } catch (e) { saida.append(errorNotice(e.message)); } finally { criar.disabled = false; criar.textContent = "Criar e-mail"; }
  }
  function perguntar(r) {
    saida.append(h("p", null, h("strong", null, r.pergunta)),
      h("div", { class: "row" }, r.opcoes.map((o) => h("button", { class: "btn btn-ghost", type: "button", onclick: () => enviar({ cliente_id: o.cliente_id }) }, `É ${o.nome}${o.cidade ? `, de ${o.cidade}` : ""}`)),
        h("button", { class: "btn btn-ghost", type: "button", onclick: () => enviar({ cadastrar_novo: true }) }, "É outro cliente")),
      h("p", { class: "field-hint" }, `Por que perguntei: ${[...new Set(r.opcoes.map((o) => o.motivo).filter(Boolean))].join("; ") || "o nome já está no cadastro"}.`));
  }
  function pronto(r) {
    const espera = h("div", { "aria-live": "polite" });
    const procurar = h("button", { class: "btn btn-ghost", type: "button" }, "Esperar o código");
    procurar.addEventListener("click", async () => { procurar.disabled = true; try { await aoProcurar(r.email_da_voice, espera); } finally { procurar.disabled = false; } });
    const outro = h("button", { class: "btn btn-ghost", type: "button", onclick: () => { clear(saida); for (const el of Object.values(c)) el.value = ""; form.hidden = false; c.nome.focus(); } }, "Criar outro");
    por(saida, h("p", { class: "caixa-cli-pronto" }, h("strong", null, endereco(r.email_da_voice)), botaoCopiar(r.email_da_voice, "Copiar o e-mail", "btn btn-primary")),
      h("p", null, r.ja_existia ? "Já existia, na ficha de " : r.cliente_novo ? "Cliente novo cadastrado: " : "Guardado na ficha de ", h("a", { href: r.link }, r.cliente.nome), ". Tudo que chegar nesse endereço aparece aqui."),
      r.falta?.length ? h("p", { class: "field-hint" }, `Falta no cadastro: ${r.falta.join(", ")}.`) : null, ...(r.avisos ?? []).map((a) => h("p", { class: "field-hint" }, `Atenção: ${a}.`)),
      h("div", { class: "row" }, h("a", { class: "btn btn-ghost", href: r.cadastro_amazon, target: "_blank", rel: "noopener noreferrer" }, "Abrir a Amazon"), procurar, outro), espera);
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); enviar(); });
  return h("div", { class: "stack-s" }, form, saida);
}

export async function telaEmailsClientes(root, signal, consulta = new URLSearchParams()) {
  const lista = h("div", { "aria-live": "polite" }), novo = h("div");
  const busca = h("input", { class: "input", id: "ec-busca", type: "search", autocomplete: "off", placeholder: "Cliente, endereço ou assunto", "aria-label": "Buscar nos e-mails dos clientes", value: consulta.get("busca") ?? "" });
  const dias = h("select", { class: "select", "aria-label": "Período" }, PERIODOS.map(([v, t]) => h("option", { value: v, selected: v === "30" }, t)));
  const botaoNovo = h("button", { class: "btn btn-primary", type: "button" }, "+ Novo e-mail");
  let t, vez = 0;

  async function carregar(antes = null) {
    const minha = ++vez;
    if (!antes) clear(lista).append(h("p", { class: "muted" }, "Abrindo a caixa…"));
    try {
      const d = await api.emailContas({ busca: busca.value.trim(), dias: dias.value, ...(antes ? { antes } : {}) });
      if (minha !== vez || signal?.aborted) return;
      if (!antes) clear(lista);
      else lista.querySelector(".caixa-cli-mais")?.remove();
      if (d.caixas.length) lista.append(h("ul", { class: "list-plain caixa-clis" }, d.caixas.map(linhaDaCaixa)));
      else if (!antes) lista.append(h("p", { class: "result-empty" }, busca.value.trim() ? "Nada encontrado com essa busca." : "Nenhum e-mail de cliente ainda. Toque em + Novo e-mail e diga o nome ou o prédio."));
      if (d.mais) {
        const mais = h("button", { class: "btn btn-ghost", type: "button" }, "Ver mais antigos");
        mais.addEventListener("click", () => { mais.disabled = true; carregar(d.mais); });
        lista.append(h("div", { class: "row caixa-cli-mais" }, mais));
      }
    } catch (e) { if (minha === vez) clear(lista).append(errorNotice(`${e.message}. A caixa depende do Gmail conectado em Integrações.`)); }
  }
  /** Fica olhando a caixa ate chegar um codigo novo para o endereco (a Amazon leva alguns minutos). */
  async function esperarCodigo(endereco, saida) {
    const desde = Date.now() - 5 * 60_000;
    clear(saida).append(h("p", { class: "muted" }, "Esperando o código chegar. Pode deixar esta tela aberta."));
    for (let k = 0; k < TENTATIVAS && !signal?.aborted && saida.isConnected; k++) {
      const d = await api.emailContas({ busca: endereco, dias: 1 }).catch(() => null), c = d?.caixas.find((x) => x.endereco === endereco)?.codigo;
      if (c && (c.vale || Date.parse(c.em) > desde)) { clear(saida).append(linhaDoCodigo(c)); return; }
      await new Promise((r) => setTimeout(r, ESPERA));
    }
    if (!signal?.aborted) clear(saida).append(h("p", { class: "field-hint" }, "Ainda não chegou. Confira se pediu o código na Amazon e toque de novo em Esperar o código."));
  }

  abreForm(botaoNovo, novo, () => panel({ title: "Novo e-mail", subtitle: "Basta o nome ou o prédio com o número. O cliente que ainda não existe é cadastrado junto." }, formularioNovo(() => carregar(), esperarCodigo)), "ec-nome");
  busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => carregar(), 450); });
  dias.addEventListener("change", () => carregar());
  root.append(panel({ title: "E-mails dos clientes", subtitle: "O que chega no endereço da VOICE de cada casa, separado por cliente.", actions: h("div", { class: "row caixa-cli-filtro" }, busca, dias, botaoNovo) }, novo, lista));
  if (consulta.get("novo")) botaoNovo.click();
  await carregar();
}
