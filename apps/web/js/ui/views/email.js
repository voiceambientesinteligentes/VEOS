// GESTAO DE E-MAIL (#/email): tudo de e-mail num lugar. E-mails recebidos no Gmail da VOICE (o catch-all da Cloudflare entrega ali
// qualquer endereco do dominio), caixa de saida, modelos, conexao do envio e clientes. So leitura aqui; nada sai sem o OK da pessoa.
import { api } from "../../data/api.js";
import { formatDateTime } from "../../domain/format.js";
import { clear, errorNotice, h, panel, stamp } from "../dom.js";

const ATALHOS = [
  ["#/mensagens", "Mensagens a enviar", "Caixa de saída: revise e envie"],
  ["#/modelos", "Modelos de e-mail", "Chamadas prontas para arquitetos"],
  ["#/clientes", "Clientes", "Cadastro, contato e histórico"],
  ["#/integracoes", "Conexão do e-mail", "Brevo, Gmail e agenda"],
  ["#/alexa", "Alexa por cliente", "E-mail da VOICE de cada casa"],
];
const FILTROS = [["in:inbox newer_than:2d", "Últimos 2 dias"], ["in:inbox newer_than:7d", "7 dias"], ["in:inbox is:unread", "Não lidos"], ["in:inbox newer_than:30d", "30 dias"]];

export async function telaEmail(root) {
  const lista = h("div", { class: "stack-s", "aria-live": "polite" });
  const busca = h("input", { class: "input", type: "search", placeholder: "Buscar: nome@dominio.com, assunto, “código Amazon”…", "aria-label": "Buscar e-mails recebidos" });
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

  root.append(h("div", { class: "stack" },
    h("div", { class: "hj-atalhos" }, ATALHOS.map(([href, tit, sub]) => h("a", { class: "hj-atalho", href }, h("span", null, h("strong", null, tit), h("small", null, sub))))),
    panel({ title: "E-mails recebidos", subtitle: "Qualquer endereço @voiceambientesinteligentes.com chega no Gmail da VOICE (catch-all grátis da Cloudflare). Aqui é só leitura.", actions: h("div", { class: "row" }, busca, filtro) }, lista)));
  await carregar();
}
