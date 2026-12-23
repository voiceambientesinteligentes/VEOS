// Gestao de e-mail: atalhos, lista de e-mails recebidos e abrir uma conversa.
import { api } from "../js/data/api.js";
import { telaEmail } from "../js/ui/views/email.js";
import { rodar } from "./_kit.js";

const buscas = [];
Object.assign(api, {
  emailCaixa: async (q) => { buscas.push(q); return { conversas: [{ thread_id: "t1", assunto: "Codigo da Amazon TESTE", de: "amazon@amazon.com.br", para: "joao@voiceambientesinteligentes.com", mensagens: 1, nao_lida: true, ultima_em: "2026-12-23T16:00:00Z", trecho: "Seu codigo e 123456" }] }; },
});

rodar(async (v) => {
  await telaEmail(v);
  const t = v.textContent;
  for (const x of ["E-mails recebidos", "Mensagens a enviar", "Modelos de e-mail", "Clientes", "Conexão do e-mail", "Codigo da Amazon TESTE", "novo"]) if (!t.includes(x)) throw new Error(`falta: ${x}`);
  if (!buscas[0]?.includes("in:inbox")) throw new Error("busca padrao da caixa");
  const d = v.querySelector("details");
  d.open = true;
  d.dispatchEvent(new Event("toggle"));
  await new Promise((r) => setTimeout(r, 30));
  if (!v.textContent.includes("Seu codigo e 123456") || !v.textContent.includes("joao@voiceambientesinteligentes.com")) throw new Error("abrir a conversa");
});
