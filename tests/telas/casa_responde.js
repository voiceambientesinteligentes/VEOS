// "A casa responde" (página pública planta/): a frase escolhida e o toque no comando trocam a luz da foto do ambiente.
import { casaResponde } from "../js/ui/casa_responde.js";
import { ate, rodar } from "./_kit.js";

rodar(async (v) => {
  let luz = null;
  const p = casaResponde({ pasta: "../planta/", aoMudar: (c) => { luz = c; } }); v.append(p);
  const aberta = (nome) => p.querySelector(".cr-foto.acesa")?.src.endsWith(`/${nome}.webp`);
  const foto = async (nome) => { await ate(() => aberta(nome), 400); if (!aberta(nome)) throw new Error(`a foto ${nome} não apareceu`); if (!p.querySelector(".cr-foto.acesa").alt) throw new Error(`${nome} sem descrição`); };
  const tocar = (grupo, texto) => [...p.querySelectorAll(`${grupo} button`)].find((b) => b.textContent.includes(texto)).click();
  await foto("sala-dia");
  tocar(".cr-cenas", "boa noite"); await foto("sala-noite");
  if (luz !== "noite") throw new Error("a página não soube que anoiteceu");
  tocar(".cr-salas", "Suíte"); await foto("suite-noite"); // trocar de ambiente mantém a cena
  p.querySelector(".cr-comando").click(); await foto("suite-dia"); // o comando da parede passa para a cena seguinte
  if (p.querySelectorAll('[aria-pressed="true"]').length !== 2) throw new Error("um ambiente e uma cena marcados por vez");
});
