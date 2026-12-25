// ENTRADA do VEOS: o link por e-mail e, para a direcao, o codigo do app (MFA). O mesmo nucleo da tela inicial recebe a pessoa
// e mostra o andamento: parado, enviando (pensando) e enviado.
import { enviarLink } from "../auth.js";
import { errorNotice, field, h } from "./dom.js";
import { montarNucleo } from "./nucleo.js";

function palco(view, signal, frase, ...conteudo) {
  const orbe = h("div", { class: "entrar-orbe" });
  view.replaceChildren(h("section", { class: "entrar" }, orbe, h("p", { class: "entrar-nome" }, "VEOS"), h("p", { class: "entrar-frase" }, frase), conteudo));
  return montarNucleo(orbe, signal, { raio: 0.46 });
}

/** Pede o e-mail e envia o link de acesso. mensagem = por que a pessoa voltou para ca (sessao vencida, sem acesso...). */
export function telaEntrar(view, signal, mensagem) {
  const email = h("input", { class: "input", id: "login-email", type: "email", autocomplete: "email", inputmode: "email", required: true });
  const aviso = h("div", { role: "status" }, mensagem ? errorNotice(mensagem) : null);
  const botao = h("button", { class: "btn btn-primary", type: "submit" }, "Enviar link de acesso");
  const form = h("form", { class: "entrar-caixa" }, field("login-email", "Seu e-mail", email, "Você recebe um link para entrar. Só entra quem a direção cadastrou."), botao, aviso);
  const nucleo = palco(view, signal, "O sistema da VOICE Ambientes Inteligentes", form);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    botao.disabled = true;
    nucleo.estado("pensando");
    aviso.replaceChildren(h("p", { class: "muted" }, "Enviando…"));
    try {
      const para = email.value.trim();
      await enviarLink(para);
      aviso.replaceChildren(h("p", { class: "notice notice-ok" }, `Link enviado para ${para}. Abra o e-mail e toque no link para entrar (olhe também o spam).`));
      botao.textContent = "Enviar de novo";
    } catch (err) {
      aviso.replaceChildren(errorNotice(`Não foi possível enviar: ${err.message}`));
    } finally {
      nucleo.estado("repouso");
      botao.disabled = false;
    }
  });
  if (matchMedia("(pointer: fine)").matches) email.focus();
}

/** Direcao exige MFA: a sessao do link precisa do codigo do app antes de abrir o VEOS. */
export function telaCodigo(view, signal, { aoEntrar, aoSair }) {
  const caixa = h("div", { class: "entrar-caixa" }), sair = h("button", { class: "btn btn-ghost", type: "button" }, "Entrar com outro e-mail");
  sair.addEventListener("click", aoSair);
  palco(view, signal, "Falta o código do seu aplicativo", caixa, sair);
  import("./views/usuarios.js").then((m) => m.formCodigoMfa(caixa, aoEntrar)).then(() => caixa.querySelector("input")?.focus(), (e) => caixa.append(errorNotice(e.message)));
}
