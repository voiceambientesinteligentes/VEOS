// A planta que responde ao toque (página pública e capa da proposta). Sem placa de vídeo fica a foto parada: aí só ela é conferida.
import { plantaViva } from "../js/ui/planta_viva.js";
import { rodar } from "./_kit.js";

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
rodar(async (v) => {
  const p = plantaViva(); v.append(p);
  const foto = p.querySelector(".pv-foto");
  for (let i = 0; i < 40 && !(foto.complete && p.classList.contains("viva")); i++) await espera(100);
  if (!foto.naturalWidth) throw new Error("a foto da planta não abriu");
  if (!p.classList.contains("viva")) return;
  const luz = (nome) => p.querySelector(`.pv-luz[aria-label^="${nome}"]`), acesa = (nome) => luz(nome).getAttribute("aria-pressed") === "true";
  const cena = (fala) => [...p.querySelectorAll(".pv-cena")].find((b) => b.textContent.includes(fala)).click();
  if (!acesa("Cozinha")) throw new Error("a casa devia começar acesa");
  cena("boa noite");
  if (acesa("Cozinha") || !acesa("Suíte")) throw new Error("boa noite: só a suíte fica acesa");
  luz("Cozinha").click();
  if (!acesa("Cozinha") || !acesa("Suíte")) throw new Error("tocar num ambiente não pode mudar os outros");
  cena("cinema");
  if (!acesa("TV")) throw new Error("cinema: a TV liga");
});
