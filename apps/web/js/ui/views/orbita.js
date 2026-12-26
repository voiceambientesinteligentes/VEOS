// ORBITA: o VEOS no centro e os setores em volta (refeita em 25/12/2026). Cada setor leva um disco de celulas: douradas =
// tem algo esperando por voce, cianas = em dia. De tempos em tempos uma luz sai de quem tem pendencia e chega ao nucleo.
// Arrastar gira, passar por cima para, tocar abre o que precisa ser feito naquele setor.
// Canvas para a luz; botoes de verdade para os setores (teclado e leitor de tela). Posicoes via el.style, por causa da CSP.
import { api } from "../../data/api.js";
import { atividadeDoRadar } from "../../domain/orbita_avisos.js";
import { abrirVoz, assinar, escrever, estado, pedir } from "../assistente.js";
import { emPalavras } from "../componentes.js";
import { h } from "../dom.js";
import { icone } from "../icones.js";
import { temVoz } from "../microfone.js";
import { reduzido } from "../movimento.js";
import { montarNucleo } from "../nucleo.js";

// quem entrega trabalho a quem (acende ao tocar no setor); Direcao e Secretaria falam com todos
const FLUXOS = {
  financas: ["vendas", "operacoes", "direcao", "pessoas"], vendas: ["financas", "marketing", "operacoes", "posvenda"], marketing: ["vendas", "posvenda", "direcao"],
  operacoes: ["vendas", "financas", "tecnologia", "posvenda"], tecnologia: ["operacoes", "posvenda", "direcao"], posvenda: ["operacoes", "tecnologia", "vendas", "marketing"], pessoas: ["financas", "operacoes", "direcao"],
  direcao: ["financas", "vendas", "marketing", "operacoes", "tecnologia", "posvenda", "pessoas", "secretaria"], secretaria: ["direcao", "financas", "vendas", "marketing", "operacoes", "tecnologia", "posvenda", "pessoas"],
};
const ORDEM = Object.keys({ direcao: 1, ...FLUXOS });
const ICONES = { financas: "financeiro", vendas: "vender", operacoes: "operacao" }; // os outros tem o icone com o proprio nome
const TAU = Math.PI * 2, OURO = "242, 197, 61", CIANO = "110, 200, 212", GRAVES = ["CRITICO", "ALTO"];
const suave = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 4;

export async function telaOrbita(root, signal) {
  const luz = h("canvas", { class: "orb-luz", "aria-hidden": "true" });
  const resumo = h("p", { role: "status" });
  const centro = h("button", { class: "orb-nucleo", type: "button", "aria-label": temVoz ? "Falar com o VEOS" : "Escrever para o VEOS" });
  const grupo = h("div", { class: "orb-setores", role: "group", "aria-label": "Setores" });
  const cartao = h("aside", { class: "orb-cartao", "aria-live": "polite", hidden: true });
  const palco = h("section", { class: "orb", "aria-label": "Órbita dos setores" }, luz, h("header", { class: "orb-titulo" }, h("h1", null, "Órbita"), resumo), centro, grupo, cartao);
  root.append(palco);
  const ctx = luz.getContext("2d"), movimento = !reduzido();
  const nucleo = montarNucleo(centro, signal, { raio: 0.62, orbitas: false });
  signal.addEventListener("abort", assinar(() => nucleo.estado(estado().pensando ? "pensando" : "repouso")));
  centro.addEventListener("click", () => { if (arrastou) return; if (temVoz) abrirVoz(); else escrever(); });

  // ---------------------------------------------------------------- geometria
  let W = 0, H = 0, nos = [], ativo = null, chegada = 0;
  const aqui = { x: 0, y: 0, rx: 0, ry: 0, k: 1 }, alvo = { ...aqui }; // a orbita desliza quando o cartao abre
  function medir() {
    const dpr = Math.min(1.5, devicePixelRatio || 1), folha = cartao.hidden ? 0 : 1, retrato = palco.clientWidth < 700;
    W = palco.clientWidth; H = palco.clientHeight;
    luz.width = Math.round(W * dpr); luz.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const lado = folha && !retrato ? cartao.offsetWidth + 24 : 0, baixo = 114 + (folha && retrato ? cartao.offsetHeight : 0), topo = retrato ? 92 : 64;
    alvo.x = (W - lado) / 2; alvo.y = topo + (H - baixo - topo) / 2 - 8;
    alvo.ry = Math.max(70, (H - baixo - topo) / 2 - 34);
    alvo.rx = Math.max(110, Math.min((W - lado) / 2 - (retrato ? 50 : 110), alvo.ry * 2.5, 640));
    alvo.ry = Math.min(alvo.ry, alvo.rx * 1.55);
    alvo.k = Math.max(100, Math.min(centro.offsetWidth, Math.min(alvo.rx, alvo.ry) * 1.12)) / centro.offsetWidth; // orbita pequena, nucleo pequeno
    if (!aqui.rx || !movimento) Object.assign(aqui, alvo);
  }
  const olho = new ResizeObserver(medir);
  olho.observe(palco);
  medir();

  // ---------------------------------------------------------------- girar: devagar sozinho, com o dedo, ou ate o setor tocado
  let rot = -Math.PI / 2, embalo = 0, destino = null, parados = 0, arrasto = null, arrastou = false;
  palco.addEventListener("pointerdown", (e) => { arrastou = false; if (e.button === 0 && !e.target.closest(".orb-cartao")) arrasto = { x: e.clientX, rot, antes: e.clientX, em: e.timeStamp }; });
  addEventListener("pointermove", (e) => {
    if (!arrasto) return;
    if (!arrastou && Math.abs(e.clientX - arrasto.x) < 7) return;
    arrastou = true; destino = null; palco.classList.add("girando");
    rot = arrasto.rot - (e.clientX - arrasto.x) / aqui.rx;
    embalo = -(e.clientX - arrasto.antes) / aqui.rx / Math.max(1, e.timeStamp - arrasto.em);
    arrasto.antes = e.clientX; arrasto.em = e.timeStamp;
  }, { signal, passive: true });
  for (const ev of ["pointerup", "pointercancel"]) addEventListener(ev, () => { arrasto = null; palco.classList.remove("girando"); setTimeout(() => { arrastou = false; }, 60); }, { signal }); // depois do clique que fecha o arrasto
  palco.addEventListener("click", (e) => { if (!arrastou && !e.target.closest("button, .orb-cartao")) ativar(null); });

  // ---------------------------------------------------------------- setores
  const ligados = (id) => FLUXOS[id] ?? [];
  const achar = (id) => nos.find((n) => n.id === id);
  function ativar(id) {
    ativo = id;
    for (const n of nos) {
      n.el.setAttribute("aria-pressed", String(n.id === id));
      n.el.classList.toggle("is-ativo", n.id === id);
      n.el.classList.toggle("is-apagado", Boolean(id) && n.id !== id && !ligados(id).includes(n.id));
    }
    cartao.hidden = !id;
    palco.classList.toggle("com-cartao", Boolean(id));
    if (id) { // traz o setor para a frente pelo caminho mais curto
      montarCartao(achar(id));
      const falta = Math.PI / 2 - (nos.indexOf(achar(id)) / nos.length) * TAU - rot;
      destino = rot + falta - TAU * Math.round(falta / TAU);
    } else destino = null;
    medir();
  }
  function montarCartao({ id, nome, diretor, acessivel, pendencias }) {
    const fechar = h("button", { class: "as-botao", type: "button", "aria-label": "Fechar" }, icone("fechar")), primeiro = h("button", { class: "btn", type: "button" }, icone("ia"), "O que fazer primeiro?");
    fechar.addEventListener("click", () => { ativar(null); achar(id).el.focus({ preventScroll: true }); });
    primeiro.addEventListener("click", () => pedir(`O que eu preciso fazer primeiro em ${nome}?`));
    cartao.replaceChildren(
      h("header", null, h("span", { class: "orb-ico", "aria-hidden": "true" }, icone(ICONES[id] ?? id)), h("div", null, h("h2", null, nome), diretor ? h("p", null, diretor) : null), fechar),
      !acessivel ? h("p", { class: "orb-nota" }, "Só quem cuida deste setor vê o que está pendente.")
        : pendencias.length ? h("ul", null, pendencias.slice(0, 4).map((p) => h("li", { class: GRAVES.includes(p.sev) ? "is-grave" : null }, h("strong", null, emPalavras(p.titulo)), p.detalhe ? h("small", null, emPalavras(p.detalhe)) : null)), pendencias.length > 4 ? h("li", { class: "orb-resto" }, `e mais ${pendencias.length - 4}`) : null)
          : h("p", { class: "orb-emdia" }, icone("feito"), "Em dia. Nada esperando por você."),
      h("div", { class: "orb-acoes" }, h("a", { class: "btn btn-primary", href: `#/setor/${id}` }, `Abrir ${nome}`), acessivel && pendencias.length ? primeiro : null),
      h("div", { class: "orb-liga" }, h("small", null, "Trabalha com"), ligados(id).filter(achar).map((r) => { const b = h("button", { type: "button" }, achar(r).nome); b.addEventListener("click", () => ativar(r)); return b; })));
  }
  document.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open], .as-raiz.aberto")) return;
    if (e.key === "Escape" && ativo) { const { el } = achar(ativo); ativar(null); el.focus({ preventScroll: true }); }
    const passo = { ArrowRight: -1, ArrowLeft: 1 }[e.key];
    if (passo && nos.length && (ativo || grupo.contains(document.activeElement))) {
      const i = nos.findIndex((n) => n.id === ativo || (!ativo && n.el === document.activeElement)), n = nos.at((i + passo) % nos.length);
      e.preventDefault(); ativar(n.id); n.el.focus({ preventScroll: true });
    }
  }, { signal });

  // ---------------------------------------------------------------- luz
  const poeira = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), r: 0.4 + Math.random() * 0.9, f: Math.random() * TAU }));
  const sinais = []; // luzes a caminho do nucleo
  let proximo = 2200, vezDe = 0;
  function brilho(x, y, r, cor, a = 1) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${a})`); g.addColorStop(0.18, `rgba(${cor}, ${a * 0.8})`); g.addColorStop(1, `rgba(${cor}, 0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  const naCurva = (a, m, b, t) => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * m[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * m[1] + t * t * b[1]];
  /** Caminho curvo entre dois pontos (sai de lado, como quem entra em orbita). */
  const curva = (a, b, torto = 0.22) => [(a[0] + b[0]) / 2 + (b[1] - a[1]) * torto, (a[1] + b[1]) / 2 - (b[0] - a[0]) * torto];
  function trilha(a, b, cor, forca) {
    const m = curva(a, b);
    ctx.strokeStyle = `rgba(${cor}, ${forca})`; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...m, ...b); ctx.stroke();
    return m;
  }

  function desenhar(agora, dt) {
    const { x: cx, y: cy, rx, ry } = aqui, tempo = movimento ? agora : 0, aberto = suave(chegada / 1100);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    for (const p of poeira) { ctx.fillStyle = `rgba(200, 200, 196, ${0.13 + 0.1 * Math.sin(tempo * 0.0012 + p.f)})`; ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.r, 0, TAU); ctx.fill(); }
    // aneis: a frente (embaixo) mais acesa que o fundo
    const anel = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
    anel.addColorStop(0, `rgba(${OURO}, ${0.1 * aberto})`); anel.addColorStop(1, `rgba(${OURO}, ${0.5 * aberto})`);
    for (const [k, cor, traco, largura] of [[1, anel, [], 1.1], [0.66, `rgba(${CIANO}, ${0.2 * aberto})`, [2, 9], 1], [1.24, `rgba(${OURO}, ${0.1 * aberto})`, [1, 11], 1]]) {
      ctx.strokeStyle = cor; ctx.lineWidth = largura; ctx.setLineDash(traco); ctx.lineDashOffset = -tempo * 0.006;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx * k * aberto, ry * k * aberto, 0, 0, TAU); ctx.stroke();
    }
    ctx.setLineDash([]);
    const raioNucleo = centro.offsetWidth * 0.36 * aqui.k, borda = (n) => { const d = Math.hypot(n.x - cx, n.y - cy) || 1; return [cx + ((n.x - cx) / d) * raioNucleo, cy + ((n.y - cy) / d) * raioNucleo]; };
    // setor tocado: ligado ao nucleo e a quem trabalha com ele
    const foco = ativo && achar(ativo);
    if (foco) {
      const de = [foco.x, foco.y], pulso = movimento ? 0.5 + 0.5 * Math.sin(agora * 0.004) : 0.5;
      trilha(de, borda(foco), foco.cor, 0.45 + 0.3 * pulso);
      for (const [k, r] of ligados(ativo).entries()) {
        const n = achar(r);
        if (!n) continue;
        const ate = [n.x, n.y], m = trilha(de, ate, CIANO, 0.3);
        if (movimento) brilho(...naCurva(de, m, ate, (agora * 0.00042 + k * 0.19) % 1), 9, CIANO, 0.9);
      }
    }
    // o que espera por voce chega ao nucleo
    if (movimento && !ativo && chegada > proximo) {
      const cheios = nos.filter((n) => n.pendencias.length);
      if (cheios.length) sinais.push({ no: cheios[vezDe++ % cheios.length], t: 0 });
      proximo = chegada + 2300;
    }
    for (const s of [...sinais]) {
      s.t += dt / 1500;
      if (s.t >= 1) { sinais.splice(sinais.indexOf(s), 1); nucleo.nivel(0.5); setTimeout(() => nucleo.nivel(null), 220); continue; }
      const de = [s.no.x, s.no.y], ate = borda(s.no), m = curva(de, ate), t = s.t * s.t * (3 - 2 * s.t);
      for (let k = 7; k >= 0; k--) { const u = Math.max(0, t - k * 0.022); ctx.fillStyle = `rgba(${OURO}, ${0.5 * (1 - k / 8)})`; ctx.beginPath(); ctx.arc(...naCurva(de, m, ate, u), 1.9 - k * 0.18, 0, TAU); ctx.fill(); }
      brilho(...naCurva(de, m, ate, t), 12, OURO, 0.95);
    }
    // celulas: um disco inclinado em volta de cada setor, com fios entre as vizinhas
    for (const n of nos) {
      const forca = n.brilho * n.vindo;
      if (forca < 0.02) continue;
      for (const c of n.celulas) {
        if (movimento) c.a += c.v * dt * (n.id === ativo ? 2.2 : 1);
        const r = c.r * n.escala * (n.id === ativo ? 1.16 : 1), u = Math.cos(c.a) * r, w = Math.sin(c.a) * r * 0.42;
        c.x = n.x + u * 0.94 + w * 0.34; c.y = n.y - u * 0.34 + w * 0.94; c.f = 0.55 + 0.45 * Math.sin(c.a);
      }
      ctx.lineWidth = 0.7;
      for (let i = 0; i < n.celulas.length; i++) for (let j = i + 1; j < n.celulas.length; j++) {
        const a = n.celulas[i], b = n.celulas[j], d2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
        if (d2 > 900) continue;
        ctx.strokeStyle = `rgba(${n.cor}, ${(1 - Math.sqrt(d2) / 30) * forca * 0.5 * Math.min(a.f, b.f)})`;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (const c of n.celulas) { ctx.fillStyle = `rgba(${n.cor}, ${forca * c.f})`; ctx.beginPath(); ctx.arc(c.x, c.y, c.t * n.escala, 0, TAU); ctx.fill(); }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function mover(dt) {
    const k = movimento ? Math.min(1, dt / 190) : 1;
    for (const p in aqui) aqui[p] += (alvo[p] - aqui[p]) * k;
    centro.style.transform = `translate(${aqui.x}px, ${aqui.y}px) translate(-50%, -50%) scale(${aqui.k})`;
    if (destino !== null) { rot += (destino - rot) * Math.min(1, movimento ? dt / 230 : 1); embalo = 0; }
    else if (!arrasto) {
      embalo *= 0.95 ** (dt / 16);
      rot += embalo * dt + (movimento && !parados ? dt * 0.00008 : 0);
    }
    nos.forEach((n, i) => {
      const a = (i / nos.length) * TAU + rot, perto = (Math.sin(a) + 1) / 2, on = n.id === ativo;
      n.vindo = movimento ? suave((chegada - i * 55) / 950) : 1; // sai do nucleo e entra em orbita
      n.x = aqui.x + aqui.rx * Math.cos(a) * n.vindo; n.y = aqui.y + aqui.ry * Math.sin(a) * n.vindo;
      n.escala = 0.78 + 0.22 * perto;
      n.brilho += ((ativo && !on && !ligados(ativo).includes(n.id) ? 0.12 : n.pendencias.length ? 0.95 : 0.55) - n.brilho) * k;
      n.el.style.transform = `translate(${n.x}px, ${n.y}px) translate(-50%, -32px) scale(${(on ? 1.12 : n.escala) * (0.4 + 0.6 * n.vindo)})`;
      n.el.style.opacity = String(n.vindo * (on ? 1 : 0.6 + 0.4 * perto));
      n.el.style.zIndex = String(on ? 30 : Math.round(perto * 20));
    });
  }
  let quadro = 0, antes = performance.now();
  function rodar(agora) {
    quadro = requestAnimationFrame(rodar);
    const dt = Math.min(50, agora - antes);
    antes = agora;
    if (document.body.classList.contains("voz-aberta")) return; // coberta pelo modo voz
    if (nos.length) chegada += dt;
    mover(dt); desenhar(agora, dt);
  }
  const seguir = () => { cancelAnimationFrame(quadro); if (!document.hidden) { antes = performance.now(); quadro = requestAnimationFrame(rodar); } };
  document.addEventListener("visibilitychange", seguir, { signal });
  signal.addEventListener("abort", () => { cancelAnimationFrame(quadro); olho.disconnect(); });
  mover(0); seguir();

  // ---------------------------------------------------------------- dados
  const [{ setores, diretores }, radar] = await Promise.all([api.setores(), api.radar()]);
  if (signal.aborted) return;
  const atividade = atividadeDoRadar(setores, radar), peso = (s) => (ORDEM.includes(s.id) ? ORDEM.indexOf(s.id) : 99);
  nos = [...setores].sort((a, b) => peso(a) - peso(b)).map((s) => {
    const { pendencias, acessivel } = atividade[s.id], n = pendencias.length, grave = pendencias.some((p) => GRAVES.includes(p.sev));
    const el = h("button", { class: `orb-no${n ? " tem-aviso" : ""}`, type: "button", "aria-pressed": "false", "aria-label": `${s.nome}${n ? `: ${n} ${n === 1 ? "pendência" : "pendências"}` : ", em dia"}` },
      h("span", { class: "orb-ico" }, icone(ICONES[s.id] ?? s.id), n ? h("b", { class: grave ? "is-grave" : null }, String(n)) : null), h("span", { class: "orb-nome" }, s.nome));
    el.addEventListener("click", () => { if (!arrastou) ativar(ativo === s.id ? null : s.id); });
    // parado enquanto a pessoa mira nele
    for (const [entra, sai] of [["pointerenter", "pointerleave"], ["focus", "blur"]]) { let dentro = 0; el.addEventListener(entra, () => { parados += 1 - dentro; dentro = 1; }); el.addEventListener(sai, () => { parados -= dentro; dentro = 0; }); }
    const celulas = Array.from({ length: 15 + Math.min(18, n * 5) }, () => ({ a: Math.random() * TAU, r: 45 + Math.random() * 25, v: (0.00022 + Math.random() * 0.0003), t: 0.8 + Math.random() * 1.3, x: 0, y: 0, f: 1 }));
    return { id: s.id, nome: s.nome, diretor: diretores.find((d) => d.setor_id === s.id)?.nome, acessivel, pendencias, celulas, cor: n ? OURO : CIANO, el, x: 0, y: 0, escala: 1, brilho: 0, vindo: 0 };
  });
  grupo.replaceChildren(...nos.map((n) => n.el));
  const cheios = nos.filter((n) => n.pendencias.length).length;
  resumo.textContent = cheios ? `${cheios} ${cheios === 1 ? "setor tem" : "setores têm"} algo para você` : "Todos os setores em dia";
  mover(0);
}
