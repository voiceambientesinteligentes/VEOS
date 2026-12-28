// GESTAO DE E-MAIL (#/email): tudo de e-mail num lugar. E-mails recebidos no Gmail da VOICE (o catch-all da Cloudflare entrega ali
// qualquer endereco do dominio), caixa de saida, modelos, conexao do envio e clientes. So leitura aqui; nada sai sem o OK da pessoa.
// A caixa tecnologia@ (pedidos de melhoria do VEOS) e a unica que NAO passa pelo Gmail: fica guardada no proprio VEOS.
import { api } from "../../data/api.js";
import { formatDateTime } from "../../domain/format.js";
import { clear, errorNotice, h, panel, stamp } from "../dom.js";

const ATALHOS = [
  ["#/emails-clientes", "E-mails dos clientes", "A caixa de cada casa e o código da Amazon"],
  ["#/mensagens", "Mensagens a enviar", "Caixa de saída: revise e envie"],
  ["#/modelos", "Modelos de e-mail", "Chamadas prontas para arquitetos"],
  ["#/clientes", "Clientes", "Cadastro, contato e histórico"],
  ["#/integracoes", "Conexão do e-mail", "Brevo, Gmail e agenda"],
  ["#/alexa", "Alexa por cliente", "Roteiro com nomes e rotinas"],
];
const FILTROS = [["in:inbox newer_than:2d", "Últimos 2 dias"], ["in:inbox newer_than:7d", "7 dias"], ["in:inbox is:unread", "Não lidos"], ["in:inbox newer_than:30d", "30 dias"]];

const tamanho = (n) => n >= 1048576 ? `${(n / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

/** Pedidos de melhoria que chegaram em tecnologia@. Quem nao e da direcao nem da tecnologia nao ve o painel. */
async function caixaTecnologia() {
  const { mensagens } = await api.correio("todas");
  const novas = mensagens.filter((m) => m.estado === "nova").length;
  const itens = mensagens.map((m) => {
    const corpo = h("div", { class: "stack-s" });
    const d = h("details", { class: "manual-proc" },
      h("summary", null, h("strong", null, m.assunto || "(sem assunto)"), h("span", { class: "field-hint" }, ` · ${formatDateTime(m.recebido_em)}${m.anexos.length ? ` · ${m.anexos.length} anexo${m.anexos.length > 1 ? "s" : ""}` : ""}`), stamp(m.estado === "feita" ? "feito" : "novo", m.estado === "feita" ? "ok" : "warn")), corpo);
    d.addEventListener("toggle", async () => {
      if (!d.open || corpo.dataset.lido) return;
      corpo.dataset.lido = "1";
      try {
        const c = await api.correioMensagem(m.id);
        corpo.append(h("p", { class: "alexa-roteiro" }, c.texto || "(sem texto)"),
          ...c.anexos.filter((a) => a.link).map((a) => h("a", { class: "btn btn-ghost btn-mini", href: a.link, rel: "noopener" }, `Baixar ${a.nome} (${tamanho(a.tamanho)})`)),
          ...(c.resposta ? [h("p", { class: "field-hint" }, `Feito: ${c.resposta}`)] : []));
      } catch (e) { delete corpo.dataset.lido; clear(corpo).append(errorNotice(e.message)); }
    });
    return d;
  });
  return panel({ title: `Pedidos em tecnologia@${novas ? ` (${novas} por fazer)` : ""}`, subtitle: "Mande para tecnologia@voiceambientesinteligentes.com o que quer mudar no VEOS. Não passa pelo Gmail." },
    h("div", { class: "stack-s" }, itens.length ? itens : h("p", { class: "result-empty" }, "Nenhum pedido por aqui.")));
}

export async function telaEmail(root) {
  const lista = h("div", { class: "stack-s", "aria-live": "polite" });
  const busca = h("input", { class: "input", type: "search", placeholder: "Buscar por e-mail ou assunto", "aria-label": "Buscar e-mails recebidos" });
  const filtro = h("select", { class: "select", "aria-label": "Período" }, FILTROS.map(([v, t]) => h("option", { value: v }, t)));
  let t;

  async function carregar() {
    clear(lista).append(h("p", { class: "muted" }, "Carregando e-mails…"));
    const q = busca.value.trim() || filtro.value;
    try {
      const { conversas } = await api.emailCaixa(q, 25);
      clear(lista);
      if (!conversas.length) { lista.append(h("p", { class: "result-empty" }, "Nenhum e-mail com esse filtro.")); return; }
      for (const c of conversas) {
        const corpo = h("div", { class: "stack-s" });
        const d = h("details", { class: "manual-proc" },
          h("summary", null, h("strong", null, c.assunto || "(sem assunto)"), h("span", { class: "field-hint" }, ` · ${c.de ?? ""} · ${c.ultima_em ? formatDateTime(c.ultima_em) : ""}`), c.nao_lida ? stamp("novo", "warn") : null),
          corpo);
        d.addEventListener("toggle", async () => {
          if (!d.open || corpo.dataset.lido) return;
          corpo.dataset.lido = "1";
          corpo.append(h("p", { class: "field-hint" }, `Para: ${c.para ?? "—"}`), h("p", { class: "alexa-roteiro" }, c.trecho ?? ""));
          if ((c.mensagens ?? 1) > 1) corpo.append(h("p", { class: "field-hint" }, `${c.mensagens} mensagens na conversa.`));
          corpo.append(h("div", { class: "row" }, h("a", { class: "btn btn-ghost btn-mini", href: `#/ia?pedido=${encodeURIComponent(`Prepare a resposta para o e-mail "${c.assunto ?? ""}" de ${c.de ?? ""}`)}` }, "Pedir resposta à IA")));
        });
        lista.append(d);
      }
    } catch (e) { clear(lista).append(errorNotice(`${e.message}. O e-mail recebido depende do Gmail conectado em Integrações.`)); }
  }
  busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(carregar, 400); });
  filtro.addEventListener("change", () => { busca.value = ""; carregar(); });

  const tecnologia = h("div");
  root.append(h("div", { class: "stack" },
    h("div", { class: "hj-atalhos" }, ATALHOS.map(([href, tit, sub]) => h("a", { class: "hj-atalho", href }, h("span", null, h("strong", null, tit), h("small", null, sub))))),
    panel({ title: "E-mails recebidos", subtitle: "Qualquer endereço @voiceambientesinteligentes.com chega no Gmail da VOICE, menos tecnologia@. Aqui é só leitura.", actions: h("div", { class: "row" }, busca, filtro) }, lista), tecnologia));
  await Promise.all([carregar(), caixaTecnologia().then((p) => tecnologia.append(p), (e) => { if (e.status !== 403) tecnologia.append(errorNotice(e.message)); })]);
}
