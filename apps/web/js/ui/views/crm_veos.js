// CRM VEOS (#/crm-veos): porta para o CRM novo e explicacao da ligacao com o VEOS. Sem dados de cliente aqui.
import { h, panel } from "../dom.js";

export const ENDERECO_CRM = "https://crm.voiceambientesinteligentes.com";

export function telaCrmVeos(root) {
  root.append(h("div", { class: "stack" },
    h("p", { class: "notice notice-ok" }, "O CRM VEOS substitui o Zoho (Books, CRM e Projects). VEOS e CRM usam o mesmo banco e conversam sozinhos."),
    panel({ title: "Abrir o CRM VEOS" },
      h("p", null, h("a", { class: "btn btn-primary", href: ENDERECO_CRM, target: "_blank", rel: "noopener" }, "Abrir o CRM VEOS"))),
    panel({ title: "O que passa sozinho de um para o outro" }, h("ul", null,
      h("li", null, "Cliente cadastrado no VEOS: aparece no CRM como Conta, Contato e Cliente do Books."),
      h("li", null, "Orçamento criado no VEOS (e cada mudança: enviado, aceito, recusado): aparece no CRM como Orçamento e como Negócio na etapa certa."),
      h("li", null, "Cliente ou orçamento criado na tela do CRM: aparece no VEOS (orçamento do CRM entra como rascunho para conferir a alçada)."),
      h("li", null, "O número do orçamento do VEOS (ORV-…) fica guardado no CRM como referência."),
      h("li", null, "Se a ligação falhar, o VEOS continua funcionando normalmente; o erro fica registrado e a próxima gravação tenta de novo."))),
    panel({ title: "O que ainda vem do Zoho" }, h("p", null, "O catálogo de produtos e preços e as telas antigas “Zoho (antigo)” continuam lendo a cópia do Zoho até a data de cancelamento. Nada novo precisa ser feito no Zoho."))));
}
