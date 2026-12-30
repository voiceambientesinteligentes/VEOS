// Envia os videos de uma pasta para a Meta e monta uma campanha PAUSADA com verba total.
// Uso: node scripts/meta/campanha-videos.mjs <pasta> <plano.json>
// O andamento fica em <pasta>/campanha-andamento.json: rodar de novo continua de onde parou.
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chamar } from "./api.mjs";

const [pasta, arqPlano] = process.argv.slice(2);
const plano = JSON.parse(readFileSync(arqPlano, "utf8"));
const arqEstado = join(pasta, "campanha-andamento.json");
const e = existsSync(arqEstado) ? JSON.parse(readFileSync(arqEstado, "utf8")) : { videos: {}, anuncios: {} };
const salvar = () => writeFileSync(arqEstado, JSON.stringify(e, null, 1));
const espera = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
const PEDACO = 4 * 1024 * 1024;

async function enviar(arquivo) {
  const caminho = join(pasta, arquivo), tamanho = statSync(caminho).size;
  const s = await chamar("anuncios/video", { fase: "iniciar", tamanho });
  const fd = openSync(caminho, "r");
  let inicio = Number(s.start_offset), fim = Number(s.end_offset);
  while (inicio < fim) {
    const b = Buffer.alloc(Math.min(PEDACO, fim - inicio));
    readSync(fd, b, 0, b.length, inicio);
    const r = await chamar("anuncios/video", { fase: "parte", sessao: s.upload_session_id, inicio: String(inicio), dados: b.toString("base64") });
    inicio = Number(r.start_offset);
    fim = Number(r.end_offset);
  }
  closeSync(fd);
  await chamar("anuncios/video", { fase: "fim", sessao: s.upload_session_id, titulo: arquivo.replace(/\.mp4$/i, "") });
  return s.video_id;
}

const arquivos = readdirSync(pasta).filter((f) => /\.mp4$/i.test(f) && statSync(join(pasta, f)).size > 0);
for (const f of arquivos) {
  if (e.videos[f]) continue;
  for (let t = 1; t <= 3 && !e.videos[f]; t++) try { e.videos[f] = await enviar(f); salvar(); console.log("enviado:", f); }
  catch (x) { console.log("falhou o envio:", f, x.message); if (/too many|limit/i.test(x.message)) await espera(900); } // a Meta pede para esperar
}

if (!e.campanha) { e.campanha = await chamar("anuncios/teste", plano.campanha); salvar(); console.log("campanha criada (pausada)"); }

let parar = false;
for (const f of arquivos.filter((a) => e.videos[a])) {
  for (const c of e.campanha.conjuntos) {
    const chave = `${f}|${c.nome}`;
    if (e.anuncios[chave] || parar) continue;
    const d = plano.anuncios[c.nome];
    for (let tentativa = 1; tentativa <= 20; tentativa++) {
      try {
        const r = await chamar("anuncios/anuncio-video", { conjunto_id: c.id, video_id: e.videos[f], nome: `${f.replace(/\.mp4$/i, "").slice(0, 80)} · ${c.nome}`, tipo: c.tipo, link: d.link, texto: d.texto, titulo: d.titulo });
        if (r.pronto) { e.anuncios[chave] = r.anuncio_id; salvar(); console.log("anúncio:", chave); break; }
        await espera(20);
      } catch (x) {
        console.log("falhou:", chave, x.message);
        if (/limit|limite|too many|reduce/i.test(x.message)) { await espera(300); continue; }
        if (Object.keys(e.anuncios).length === 0) parar = true; // o primeiro ja falhou: nao repetir 80 vezes
        break;
      }
    }
  }
}
console.log(`fim: ${Object.keys(e.videos).length} vídeos, ${Object.keys(e.anuncios).length} anúncios`);
