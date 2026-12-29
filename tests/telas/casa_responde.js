// "A casa responde" (página pública planta/): a frase escolhida e o toque no comando trocam a luz da foto do ambiente.
import { casaResponde } from "../js/ui/casa_responde.js";
import { rodar } from "./_kit.js";

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
rodar(async (v) => {
  let luz = null;
  const p = casaResponde({ pasta: "../planta/", aoMudar: (c) => { luz = c; } }); v.append(p);
  const ate = async (nome) => { for (let i = 0; i < 60; i++) { const f = p.querySelector(".cr-foto.acesa"); if (f?.src.endsWith(`/${nome}.webp`)) { if (!f.alt) throw new Error(`${nome} sem descrição`); return; } await espera(50); } throw new Error(`a foto ${nome} não apareceu`); };
  const tocar = (grupo, texto) => [...p.querySelectorAll(`${grupo} button`)].find((b) => b.textContent.includes(texto)).click();
  await ate("sala-dia");
  tocar(".cr-cenas", "boa noite"); await ate("sala-noite");
  if (luz !== "noite") throw new Error("a página não soube que anoiteceu");
  tocar(".cr-salas", "Suíte"); await ate("suite-noite"); // trocar de ambiente mantém a cena
  p.querySelector(".cr-comando").click(); await ate("suite-dia"); // o comando da parede passa para a cena seguinte
  if (p.querySelectorAll('[aria-pressed="true"]').length !== 2) throw new Error("um ambiente e uma cena marcados por vez");
});
