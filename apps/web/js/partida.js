// PARTIDA: liga o VEOS e vigia ate a primeira tela aparecer. Se um arquivo do site falhar no caminho (a hospedagem as vezes
// devolve erro por um instante), tenta de novo sozinho em vez de deixar a tela preta (25/12/2026).
// Script comum, sem import: precisa funcionar mesmo quando os modulos nao carregam.
(() => {
  const CHAVE = "veos.partida", ESPERAS = [1200, 3000, 6000];
  const abertura = document.getElementById("abertura"), texto = document.getElementById("abertura-texto"), botao = document.getElementById("abertura-botao");
  let pronto = false, falhando = false;
  const vez = Number(sessionStorage.getItem(CHAVE) || 0);
  const dizer = (t, comBotao = false) => { if (pronto) return; texto.textContent = t; if (comBotao) abertura.classList.add("parou"); };

  function falhou() {
    if (pronto || falhando) return;
    falhando = true;
    if (vez >= ESPERAS.length) return dizer(navigator.onLine ? "O VEOS não conseguiu abrir agora." : "Sem internet. O VEOS abre quando ela voltar.", true);
    dizer("Abrindo de novo…");
    setTimeout(() => { sessionStorage.setItem(CHAVE, String(vez + 1)); location.reload(); }, ESPERAS[vez]);
  }

  const demora = setTimeout(() => dizer("Está demorando mais que o normal…", true), 9000);
  addEventListener("veos:pronto", () => { pronto = true; clearTimeout(demora); sessionStorage.removeItem(CHAVE); }, { once: true });
  addEventListener("veos:sem-servidor", () => dizer(navigator.onLine ? "O servidor não respondeu. Tentando de novo…" : "Sem internet. O VEOS abre quando ela voltar.", true));
  addEventListener("online", () => { if (!pronto) location.reload(); });
  // erro de codigo (arquivo novo misturado com arquivo velho) ou folha de estilo que nao veio: a recarga busca tudo de novo
  addEventListener("error", (e) => { if (/\/js\//.test(e.filename || "") || e.target?.rel === "stylesheet") falhou(); }, true);
  // folha que falhou antes de esta vigia comecar: fica sem regras (ou nem deixa ler)
  const semEstilo = (l) => { try { return !l.sheet?.cssRules.length; } catch { return true; } };
  addEventListener("load", () => { if ([...document.querySelectorAll("link[rel='stylesheet']")].some(semEstilo)) falhou(); });
  botao.addEventListener("click", (e) => { e.preventDefault(); sessionStorage.removeItem(CHAVE); location.reload(); });

  const veos = document.createElement("script");
  veos.type = "module";
  veos.src = "js/main.js";
  veos.addEventListener("error", falhou);
  const ligar = () => document.head.append(veos);
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", ligar, { once: true }); else ligar();
})();
