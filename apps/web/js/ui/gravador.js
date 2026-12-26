// GRAVADOR DE VOZ e preparo de fotos das Conversas. O som so sai do aparelho quando a pessoa toca em enviar.
import { wav, webmParaOgg } from "../domain/voz_ogg.js";

/** Comeca a gravar. Devolve {pausar, continuar, parar, cancelar, volume, segundos}. */
export async function gravar() {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("Este navegador não grava áudio.");
  let fonte;
  try { fonte = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); } catch (e) {
    throw new Error(e.name === "NotFoundError" ? "Não encontrei um microfone neste aparelho." : "O microfone está bloqueado. Libere no cadeado ao lado do endereço do site.");
  }
  // o WhatsApp so aceita voz em um canal: a mistura garante, mesmo com microfone estereo
  const ctx = new AudioContext(), mono = ctx.createMediaStreamDestination(), medidor = ctx.createAnalyser(), entrada = ctx.createMediaStreamSource(fonte);
  mono.channelCount = 1; mono.channelCountMode = "explicit"; medidor.fftSize = 256;
  entrada.connect(medidor); entrada.connect(mono);
  const mime = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
  const rec = new MediaRecorder(mono.stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32_000 }), pedacos = [], onda = new Uint8Array(medidor.frequencyBinCount);
  rec.addEventListener("dataavailable", (e) => { if (e.data.size) pedacos.push(e.data); });
  let ini = performance.now(), somado = 0;
  const soltar = () => { fonte.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); };
  const segundos = () => (somado + (rec.state === "recording" ? performance.now() - ini : 0)) / 1000;
  rec.start(500);
  return {
    segundos,
    volume: () => { medidor.getByteTimeDomainData(onda); return Math.min(1, onda.reduce((m, x) => Math.max(m, Math.abs(x - 128)), 0) / 64); },
    pausar: () => { if (rec.state === "recording") { somado += performance.now() - ini; rec.pause(); } },
    continuar: () => { if (rec.state === "paused") { ini = performance.now(); rec.resume(); } },
    parar: () => new Promise((ok, erro) => { const s = segundos(); rec.addEventListener("stop", () => { soltar(); const b = new Blob(pedacos, { type: rec.mimeType || mime }); if (b.size && s >= 0.6) ok({ som: b, segundos: s }); else erro(new Error("Ficou curto demais. Grave de novo.")); }, { once: true }); rec.stop(); }),
    cancelar: () => { try { rec.stop(); } catch { /* ja parou */ } soltar(); },
  };
}

/** O som gravado no formato que cada canal aceita. */
export async function vozParaCanal(som, canal) {
  const tipo = som.type.split(";")[0], bytes = async () => new Uint8Array(await som.arrayBuffer());
  if (canal === "whatsapp") {
    if (tipo === "audio/webm") return new File([webmParaOgg(await bytes())], "voz.ogg", { type: "audio/ogg" });
    return new File([som], tipo === "audio/ogg" ? "voz.ogg" : "voz.m4a", { type: tipo });
  }
  if (tipo === "audio/mp4") return new File([som], "voz.m4a", { type: tipo });
  const taxa = 16_000, leitor = new OfflineAudioContext(1, 1, taxa), a = await leitor.decodeAudioData(await som.arrayBuffer()), canais = Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i));
  const mono = canais.length === 1 ? canais[0] : canais[0].map((_, i) => canais.reduce((s, c) => s + c[i], 0) / canais.length);
  return new File([wav(mono, taxa)], "voz.wav", { type: "audio/wav" });
}

async function desenhar(arquivo, max, tipo, qualidade, quadrado = false) {
  const img = await createImageBitmap(arquivo), k = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * k), alt = Math.round(img.height * k);
  const tela = document.createElement("canvas");
  tela.width = quadrado ? max : w; tela.height = quadrado ? max : alt;
  const t = tela.getContext("2d");
  if (tipo === "image/jpeg") { t.fillStyle = "#fff"; t.fillRect(0, 0, tela.width, tela.height); }
  t.drawImage(img, (tela.width - w) / 2, (tela.height - alt) / 2, w, alt);
  img.close();
  return await new Promise((ok, erro) => tela.toBlob((b) => (b ? ok(b) : erro(new Error("Não consegui abrir essa imagem."))), tipo, qualidade));
}
const semExt = (n) => n.replace(/\.[^.]+$/, "") || "foto";
/** Foto pronta para enviar: JPEG ou PNG pequeno passa como esta; o resto vira JPEG no tamanho que os dois canais aceitam. */
export async function prepararFoto(f) {
  if (["image/jpeg", "image/png"].includes(f.type) && f.size <= 4.5 * 1024 * 1024) return f;
  try { return new File([await desenhar(f, 2560, "image/jpeg", 0.86)], `${semExt(f.name)}.jpg`, { type: "image/jpeg" }); } catch { return f; } // formato que o navegador nao abre: vai como documento
}
export async function virarFigurinha(f) {
  for (const q of [0.85, 0.6, 0.35, 0.15]) {
    const b = await desenhar(f, 512, "image/webp", q, true);
    if (b.type !== "image/webp") throw new Error("Este navegador não cria figurinhas.");
    if (b.size <= 100 * 1024) return new File([b], "figurinha.webp", { type: "image/webp" });
  }
  throw new Error("Essa imagem tem detalhe demais para virar figurinha.");
}
