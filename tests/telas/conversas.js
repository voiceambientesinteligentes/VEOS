// Conversas: lista, WhatsApp, Instagram, janela de 24 h, ficha e a voz gravada (webm vira ogg que o navegador abre), com dados TESTE.
import { api } from "../js/data/api.js";
import { webmParaOgg } from "../js/domain/voz_ogg.js";
import { telaConversas } from "../js/ui/views/conversas.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1).split("?")[0] || "lista", uid = (n) => `${String(n).padStart(8, "0")}-1111-4111-8111-111111111111`, ha = (min) => new Date(Date.now() - min * 60_000).toISOString();
const conversa = (n, x) => ({ id: uid(n), canal: "whatsapp", conta: "1", contato: "5547999990000", nome: null, apelido: null, usuario: null, cliente: null, cliente_id: null, foto: null, etiquetas: [], nota: null, fixada_em: null, arquivada: false, silenciada: false, marcada: false, nao_lidas: 0, ultima_em: ha(n), recebida_em: ha(n), atualizado_em: ha(n), ...x });
const cs = [
  conversa(1, { nome: "Arquiteta TESTE", nao_lidas: 2, etiquetas: ["Arquiteto"], ultima: { tipo: "audio", minha: false } }),
  conversa(2, { canal: "instagram", contato: "ig1", usuario: "estudio.teste", ultima: { tipo: "texto", texto: "Perfeito, obrigado (s) R$ 10", minha: true, situacao: "lida" } }),
  conversa(3, { nome: "Cliente antigo TESTE", fixada_em: ha(5), recebida_em: ha(3000), ultima: { tipo: "imagem", minha: true, situacao: "falhou" } }),
];
let seq = 0;
const msg = (min, x) => ({ id: uid(100 + ++seq), conversa_id: uid(1), chave: null, provedor_id: `p${seq}`, minha: false, tipo: "texto", texto: null, midia: [], extra: {}, resposta_a: null, situacao: x.minha ? "lida" : null, erro: null, reacoes: {}, favorita: false, ocorrido_em: ha(min), atualizado_em: ha(min), ...x });
const FOTO = "../icons/icone-192.png";
const ms = [
  msg(1500, { texto: "Bom dia! Vocês fazem automação para apartamento?" }), msg(1490, { minha: true, texto: "Bom dia! *Fazemos sim*, da planta à entrega. Veja em https://exemplo.invalid/voice", reacoes: { dele: "👍" } }),
  msg(60, { tipo: "imagem", texto: "Essa é a sala", midia: [{ tipo: "imagem", link: FOTO, caminho: "a" }] }), msg(58, { minha: true, resposta_a: "p1", texto: "Fica ótimo com cena de cinema", situacao: "entregue" }),
  msg(50, { tipo: "documento", midia: [{ tipo: "documento", nome: "planta-teste.pdf", tamanho: 2_500_000, link: FOTO, caminho: "b" }] }), msg(40, { tipo: "local", texto: "Rua TESTE, 10", extra: { latitude: -26.9, longitude: -48.6 } }),
  msg(30, { tipo: "contato", extra: { contatos: [{ nome: "Engenheiro TESTE", telefones: ["5547988880000"] }] } }), msg(20, { texto: "👏👏" }), msg(15, { minha: true, texto: "Não foi", situacao: "falhou", erro: "Telefone não autorizado no número de teste." }),
  msg(5, { tipo: "audio", midia: [{ tipo: "audio", voz: true, segundos: 7, link: null, caminho: null }] }), msg(1, { tipo: "apagada" }),
];
const enviados = [];
Object.assign(api, {
  conversas: async (desde) => ({ conversas: caso === "vazio" || desde ? [] : structuredClone(cs), mensagens: [], agora: new Date().toISOString(), canais: caso === "vazio" ? [] : ["whatsapp", "instagram"] }),
  conversa: async () => ({ mensagens: structuredClone(ms).reverse(), citadas: [], tem_mais: false }), conversaArquivos: async () => ({ mensagens: ms.filter((m) => m.midia[0]?.link) }), conversaMensagem: async (id) => ({ mensagem: ms.find((m) => m.id === id) }),
  conversaRespostas: async () => ({ respostas: [{ id: "r", atalho: "endereco", texto: "Rua TESTE, 10" }] }), conversaModelos: async () => ({ modelos: [{ nome: "retomar_conversa", idioma: "pt_BR", corpo: "Olá {{1}}, tudo bem?", campos: ["1"] }] }),
  conversaAcao: async (id, acao, d, chave) => { enviados.push([acao, d]); if (acao === "enviar") return { mensagem: msg(0, { chave, minha: true, situacao: "enviada", tipo: d.tipo, texto: d.texto }) }; return { conversa: { ...cs.find((c) => c.id === id), ...d } }; },
  clientes: async () => ({ clientes: [] }),
});
const espera = (t) => new Promise((r) => setTimeout(r, t));

rodar(async (v) => {
  const exigir = (...xs) => { for (const x of xs) if (!v.textContent.includes(x)) throw new Error(`falta: ${x}`); }, achar = (s) => v.querySelector(s) ?? (() => { throw new Error(`falta ${s}`); })();
  const abrir = async (n) => { achar(`.cvs-item[data-id="${uid(n)}"]`).click(); await espera(60); };
  if (caso === "voz") { // fora da lista de casos (gravar exige tempo real): abrir #voz no navegador. A voz do Chrome (webm) vira um ogg que ele abre
    const ctx = new AudioContext(), tom = ctx.createOscillator(), saida = ctx.createMediaStreamDestination();
    saida.channelCount = 1; tom.connect(saida); tom.start();
    const rec = new MediaRecorder(saida.stream, { mimeType: "audio/webm;codecs=opus" }), pedacos = [];
    rec.ondataavailable = (e) => pedacos.push(e.data);
    rec.start(200); await espera(1500); await new Promise((r) => { rec.onstop = r; rec.stop(); });
    const ogg = webmParaOgg(new Uint8Array(await new Blob(pedacos).arrayBuffer())), som = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(ogg.slice().buffer);
    if (!(som.duration > 0.8 && som.duration < 4) || som.numberOfChannels !== 1) throw new Error(`voz saiu com ${som.duration} s e ${som.numberOfChannels} canais`);
    v.append(`Voz TESTE convertida: ${som.duration.toFixed(2)} segundos`); return;
  }
  const root = document.createElement("div");
  root.className = "stack"; v.append(root);
  await telaConversas(root, { papel: "direcao" }, new AbortController().signal);
  if (caso === "vazio") { exigir("Quando alguém escrever"); return; }
  exigir("Arquiteta TESTE", "@estudio.teste", "Perfeito, obrigado (s) R$ 10");
  if (caso === "lista") return;
  if (caso === "fechada") { await abrir(3); exigir("Passaram 24 horas", "Enviar modelo"); return; }
  await abrir(caso === "insta" ? 2 : 1);
  exigir("Bom dia! Vocês fazem", "planta-teste.pdf", "Esta mensagem foi apagada", "Telefone não autorizado");
  if (caso === "ficha") { achar(".cvs-quem").click(); await espera(60); exigir("Dados do contato", "Arquiteto"); return; }
  const campo = achar(".cvs-escrever");
  campo.value = "Combinado para terça"; campo.dispatchEvent(new Event("input")); achar(".cvs-entrada-linha .cvs-mandar").click();
  await espera(120);
  exigir("Combinado para terça");
  if (enviados.filter(([a, d]) => a === "enviar" && d.texto === "Combinado para terça").length !== 1 || v.querySelectorAll(".cvs-visto-enviando").length) throw new Error("o envio não foi confirmado uma vez só");
});
