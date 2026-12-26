// MICROFONE: um so jeito de ouvir no VEOS inteiro (modo voz). Reconhecimento de fala do proprio navegador, em portugues.
//   - No computador, espera a pessoa terminar: so envia depois de uma pausa (PAUSA). Pedido comprido, com respiro no
//     meio, nao e mais cortado na primeira virgula. No celular o navegador ja encerra sozinho (o modo continuo repete frases).
//   - O volume (para o desenho seguir a voz) vem do microfone no computador, e so com a permissao ja dada. No celular
//     abrir o microfone duas vezes derruba o reconhecimento: la o volume e deduzido de quando chegam palavras.
//   - Nada e gravado nem guardado: o som so mede o volume e a fala vira texto no navegador.
const Reconhecimento = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
export const temVoz = Boolean(Reconhecimento);
const PAUSA = 1700; // silencio depois da ultima palavra que encerra o pedido
const celular = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

const MOTIVOS = {
  "not-allowed": "O microfone está bloqueado. Libere no cadeado ao lado do endereço do site.",
  "service-not-allowed": "O microfone está bloqueado. Libere no cadeado ao lado do endereço do site.",
  "audio-capture": "Não encontrei um microfone neste aparelho.",
  "no-speech": "Não ouvi nada.",
  network: "Sem internet para entender a voz. Você pode escrever o pedido.",
};
export const motivoDoErro = (codigo) => MOTIVOS[codigo] ?? "Não consegui ouvir agora.";

/** Volume (0..1) do som que passa por um AnalyserNode: a fala da pessoa aqui, a do VEOS em ui/fala.js. */
export function volumeDe(ouvido, amostra) {
  ouvido.getByteTimeDomainData(amostra);
  let soma = 0;
  for (const a of amostra) soma += ((a - 128) / 128) ** 2;
  return Math.min(1, Math.max(0, Math.sqrt(soma / amostra.length) * 5.5 - 0.04));
}

/** Volume da fala em 0..1. Devolve a funcao que desliga (e solta o microfone). */
async function medirVolume(aoNivel) {
  if (celular() || !navigator.mediaDevices?.getUserMedia) return null;
  const permissao = await navigator.permissions?.query({ name: "microphone" }).catch(() => null);
  if (permissao?.state !== "granted") return null; // nao pede permissao duas vezes
  const fluxo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const audio = new AudioContext(), ouvido = audio.createAnalyser(), amostra = new Uint8Array(512);
  ouvido.fftSize = 512;
  audio.createMediaStreamSource(fluxo).connect(ouvido);
  let quadro = 0;
  const ler = () => { aoNivel(volumeDe(ouvido, amostra)); quadro = requestAnimationFrame(ler); };
  ler();
  return () => { cancelAnimationFrame(quadro); fluxo.getTracks().forEach((t) => t.stop()); audio.close().catch(() => {}); };
}

let atual = null;
export const ouvindo = () => Boolean(atual);

/**
 * Comeca a ouvir. aoInicio() quando o microfone abre; aoTexto(texto) a cada palavra; aoNivel(0..1);
 * aoFim({ texto, erro }) uma unica vez (texto vazio = nada dito ou cancelado).
 * Devolve { concluir() envia o que ja foi dito, cancelar() descarta }.
 */
export function ouvir({ aoInicio, aoTexto, aoNivel, aoFim } = {}) {
  atual?.cancelar();
  const rec = new Reconhecimento(), longo = !celular();
  let texto = "", erro = null, fim = false, cancelado = false, relogio = 0, desligarVolume = null, pulso = 0;
  rec.lang = "pt-BR"; rec.interimResults = true; rec.continuous = longo; rec.maxAlternatives = 1;

  const acabar = () => {
    if (fim) return;
    fim = true;
    clearTimeout(relogio); clearInterval(pulso);
    desligarVolume?.(); desligarVolume = null;
    if (atual === controle) atual = null;
    aoNivel?.(0);
    aoFim?.({ texto: cancelado ? "" : texto.trim(), erro: cancelado || texto.trim() ? null : erro, cancelado });
  };
  const controle = {
    concluir() { try { rec.stop(); } catch { acabar(); } setTimeout(acabar, 1500); },
    cancelar() { cancelado = true; try { rec.abort(); } catch { /* ja parou */ } acabar(); },
  };
  atual = controle;

  rec.onstart = () => {
    if (fim) return;
    aoInicio?.();
    medirVolume((n) => aoNivel?.(n)).then((desligar) => {
      if (fim) return desligar?.();
      if (desligar) { desligarVolume = desligar; return; }
      // sem o volume real: um sopro leve, que sobe quando chegam palavras
      let forca = 0.15;
      pulso = setInterval(() => { forca = Math.max(0.12, forca * 0.82); aoNivel?.(forca * (0.7 + Math.random() * 0.5)); }, 90);
      controle.palavra = () => { forca = 0.85; };
    }).catch(() => {});
  };
  rec.onresult = (ev) => {
    texto = [...ev.results].map((r) => r[0].transcript.trim()).join(" ").replace(/\s+/g, " ");
    controle.palavra?.();
    aoTexto?.(texto.trim());
    clearTimeout(relogio);
    if (longo && texto.trim()) relogio = setTimeout(() => controle.concluir(), PAUSA);
  };
  rec.onerror = (ev) => { if (ev.error !== "aborted") erro = ev.error; };
  rec.onend = acabar;
  try { rec.start(); } catch { erro = "audio-capture"; setTimeout(acabar, 0); }
  return controle;
}

/** Sinal curto de "pode falar" / "entendi", como nos alto-falantes inteligentes. Gerado na hora, sem arquivo de som. */
export function sinal(tipo) {
  if (celular()) return; // o proprio celular ja toca o som dele
  try {
    const a = new AudioContext(), g = a.createGain(), t = a.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    g.connect(a.destination);
    for (const [k, f] of (tipo === "abrir" ? [523.25, 783.99] : [783.99, 587.33]).entries()) {
      const o = a.createOscillator();
      o.type = "sine"; o.frequency.value = f; o.connect(g); o.start(t + k * 0.07); o.stop(t + 0.1 + k * 0.1);
    }
    setTimeout(() => a.close().catch(() => {}), 500);
  } catch { /* sem som */ }
}
