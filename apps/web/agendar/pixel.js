// Pixel da Meta (mede Facebook e Instagram). So carrega depois que a pessoa aceita (LGPD) e so no dominio da VOICE.
// Nenhum dado digitado no formulario vai para a Meta: a coleta automatica fica desligada.
const PIXEL = "498996515391161", CHAVE = "voice-medicao";
const noDominio = location.hostname.endsWith("voiceambientesinteligentes.com");
const fila = [];
let ligado = false;

const lido = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
const guardar = (v) => { try { localStorage.setItem(CHAVE, v); } catch { /* navegacao privada */ } };

function ligar() {
  const f = (window.fbq = function (...a) { f.callMethod ? f.callMethod(...a) : f.queue.push(a); });
  Object.assign(f, { push: f, loaded: true, version: "2.0", queue: [] });
  window._fbq = f;
  document.head.append(Object.assign(document.createElement("script"), { async: true, src: "https://connect.facebook.net/en_US/fbevents.js" }));
  f("set", "autoConfig", false, PIXEL);
  f("init", PIXEL);
  f("track", "PageView");
  ligado = true;
  for (const e of fila.splice(0)) f("track", e);
}

export function medir(evento) {
  if (ligado) window.fbq("track", evento);
  else fila.push(evento);
}

function perguntar() {
  const caixa = document.createElement("aside");
  caixa.id = "cookies";
  caixa.setAttribute("aria-label", "Aviso de cookies");
  const texto = document.createElement("p");
  texto.textContent = "Usamos um cookie da Meta só para medir os anúncios. ";
  texto.append(Object.assign(document.createElement("a"), { href: "/VEOS/privacidade.html", textContent: "Saiba mais" }));
  const botao = (rotulo, valor) => {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: rotulo, className: valor });
    b.addEventListener("click", () => { guardar(valor); caixa.remove(); if (valor === "sim") ligar(); });
    return b;
  };
  caixa.append(texto, botao("Recusar", "nao"), botao("Aceitar", "sim"));
  document.body.append(caixa);
}

if (noDominio) {
  if (lido() === "sim") ligar();
  else if (lido() !== "nao") perguntar();
}
